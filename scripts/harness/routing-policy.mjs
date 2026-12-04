#!/usr/bin/env node
// Política declarativa de roteamento entre provedores do harness: validação e resolvedor determinístico.
// Uso: node scripts/harness/routing-policy.mjs check [--root <dir>]
//      node scripts/harness/routing-policy.mjs resolve --class <low|medium|high> --available <runtime[,runtime]> [--json] [--root <dir>]
// Saída: 0 ok, 1 política inválida ou nenhum perfil escolhível, 2 uso incorreto.
// Só lê arquivos e não abre sessão, não chama `claude` nem `codex` e não verifica autenticação: a disponibilidade é
// entrada do chamador. O formato está em docs/implemented/processo/harness-mult-runtime-atualizavel.md
// (seção "Política declarativa de roteamento").

import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const POLICY_FILE = 'harness/routing/policy.json';
const CORE_FILE = 'harness/core/contract.json';
const MODEL_ROUTING_FILE = '.claude/model-routing.json';
const CLASSES = ['low', 'medium', 'high'];
const STATUSES = ['draft', 'approved'];
const TOP_KEYS = ['policyVersion', 'contractVersion', 'status', 'profiles', 'roles', 'classes', 'fallback', 'pending'];
// runtime → provedor e chaves aceitas no perfil.
const RUNTIMES = {
  'claude-code': { provider: 'anthropic', keys: ['provider', 'runtime', 'level'] },
  codex: { provider: 'openai', keys: ['provider', 'runtime', 'model', 'effort'] },
};
const PROFILE_NAME = /^[a-z0-9-]+$/;
const SECRET_KEYS = new Set(['token', 'secret', 'password', 'apikey']);
const SECRET_VALUE = /^(sk-|ghp_|xoxb-)|-----BEGIN/;
// Nome de modelo é específico do provedor: o alias de um não pode aparecer no perfil do outro.
const CLAUDE_ALIAS = /\b(fable|opus|sonnet|haiku)\b/i;
const OPENAI_PREFIX = /^gpt-/i;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';

const UNREADABLE = Symbol('unreadable');
// Valores de `model_reasoning_effort` que o Codex CLI conhece (enum `ReasoningEffort`, codex-rs/protocol). O Codex
// aceita outros como valor do modelo; a política recusa, porque um valor fora da lista é quase sempre digitação.
const CODEX_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent'];

/**
 * Presença pelo próprio caminho, sem seguir link: um link quebrado está presente e é recusado pelo `readJson`, em vez
 * de passar como arquivo ausente. Um erro que não seja de ausência também conta como presente e vira violação lá.
 */
function isPresent(abs) {
  try {
    lstatSync(abs);
    return true;
  } catch (e) {
    return !(e.code === 'ENOENT' || e.code === 'ENOTDIR');
  }
}

/** Lê um JSON dentro da raiz. Devolve UNREADABLE (e registra a violação) quando não dá para ler. */
function readJson(root, rel, violations) {
  const abs = path.resolve(root, rel);
  if (!existsSync(abs) || !statSync(abs).isFile() || !realpathSync(abs).startsWith(root + path.sep)) {
    violations.push(`${rel}: ${existsSync(abs) ? 'arquivo fora da raiz ou não é um arquivo regular' : 'arquivo ausente'}`);
    return UNREADABLE;
  }
  try {
    return JSON.parse(readFileSync(abs, 'utf8'));
  } catch {
    // A mensagem do parser cita trechos do conteúdo; o conteúdo não deve ir para o log.
    violations.push(`${rel}: JSON ilegível`);
    return UNREADABLE;
  }
}

/** Percorre o JSON e acusa chave com nome de segredo ou valor com forma de credencial (mesma regra da fase 1). */
function scanSecrets(node, trail, violations) {
  if (Array.isArray(node)) {
    node.forEach((item, i) => scanSecrets(item, `${trail}[${i}]`, violations));
  } else if (isObject(node)) {
    for (const [key, value] of Object.entries(node)) {
      const where = trail ? `${trail}.${key}` : key;
      if (SECRET_KEYS.has(key.toLowerCase())) violations.push(`${POLICY_FILE}: ${where}: chave com nome de segredo`);
      scanSecrets(value, where, violations);
    }
  } else if (typeof node === 'string' && SECRET_VALUE.test(node)) {
    violations.push(`${POLICY_FILE}: ${trail}: valor com forma de credencial`);
  }
}

/** Um perfil Codex só está completo com model e effort; `null` é a escolha pendente do usuário. */
const isIncomplete = (profile) => profile.runtime === 'codex' && (profile.model === null || profile.effort === null);

/**
 * `roles` liga cada papel de contexto limpo a um perfil Codex que só fixa o esforço: o modelo é o da sessão (decisão da
 * pessoa, spec de paridade do Codex). Um papel sem esforço fixado deixaria a independência do revisor só no contexto.
 */
function validateRoles(policy, profiles, v) {
  if (!('roles' in policy)) return;
  if (!isObject(policy.roles)) {
    v('roles: precisa ser um objeto (papel -> perfil)');
    return;
  }
  for (const [role, id] of Object.entries(policy.roles)) {
    const where = `roles.${role}`;
    if (!PROFILE_NAME.test(role)) v(`${where}: nome de papel deve casar ${PROFILE_NAME}`);
    const profile = isText(id) && profiles && Object.hasOwn(profiles, id) ? profiles[id] : null;
    if (!isObject(profile)) v(`${where}: ${JSON.stringify(id)} não é um perfil existente`);
    else if (profile.runtime !== 'codex') v(`${where}: o perfil '${id}' é do runtime ${profile.runtime}, não do codex`);
    else if (typeof profile.effort !== 'string') v(`${where}: o perfil '${id}' precisa fixar o effort`);
    else if (profile.model !== null) v(`${where}: o perfil '${id}' deve deixar o model null (o papel herda o da sessão)`);
  }
}

/** Valida a política e devolve `{ violations, policy }`; `policy` só vem preenchida quando é um objeto. */
function validate(root) {
  const violations = [];
  const policy = readJson(root, POLICY_FILE, violations);
  if (policy === UNREADABLE) return { violations, policy: null };
  const v = (msg) => violations.push(`${POLICY_FILE}: ${msg}`);
  if (!isObject(policy)) {
    v('o conteúdo precisa ser um objeto');
    return { violations, policy: null };
  }
  scanSecrets(policy, '', violations);
  for (const key of Object.keys(policy)) if (!TOP_KEYS.includes(key)) v(`chave desconhecida '${key}'`);

  if (policy.policyVersion !== 1) v(`policyVersion deve ser 1 (inteiro), não ${JSON.stringify(policy.policyVersion)}`);
  const core = readJson(root, CORE_FILE, violations);
  if (!Number.isInteger(policy.contractVersion)) v('contractVersion ausente ou inválido');
  else if (core !== UNREADABLE) {
    if (!isObject(core) || core.contractVersion !== policy.contractVersion) {
      v(`contractVersion ${policy.contractVersion} difere do core (${isObject(core) ? core.contractVersion : 'ilegível'})`);
    }
  }
  if (!STATUSES.includes(policy.status)) v(`status deve ser ${STATUSES.join(' ou ')}, não ${JSON.stringify(policy.status)}`);

  // O arquivo de níveis só é exigido quando há perfil Claude que precise dele.
  const profiles = isObject(policy.profiles) ? policy.profiles : null;
  if (!profiles) v('profiles: precisa ser um objeto');
  let niveis = null;
  const notices = [];
  if (profiles && Object.values(profiles).some((p) => isObject(p) && p.runtime === 'claude-code')) {
    // Num projeto que só instalou o harness, o arquivo de níveis não existe: os níveis ficam sem conferência, e a
    // saída diz isso, em vez de o portão nunca passar.
    const present = isPresent(path.resolve(root, MODEL_ROUTING_FILE));
    const routing = present ? readJson(root, MODEL_ROUTING_FILE, violations) : UNREADABLE;
    if (!present) notices.push(`routing-policy: aviso: ${MODEL_ROUTING_FILE} ausente; os níveis dos perfis Claude não foram conferidos`);
    if (routing !== UNREADABLE) {
      if (isObject(routing) && isObject(routing.niveis)) niveis = routing.niveis;
      else violations.push(`${MODEL_ROUTING_FILE}: niveis ausente`);
    }
  }
  for (const [name, profile] of Object.entries(profiles ?? {})) {
    const where = `profiles.${name}`;
    if (!PROFILE_NAME.test(name)) v(`${where}: nome de perfil deve casar ${PROFILE_NAME}`);
    if (!isObject(profile)) {
      v(`${where}: precisa ser um objeto`);
      continue;
    }
    const spec = Object.hasOwn(RUNTIMES, profile.runtime) ? RUNTIMES[profile.runtime] : undefined;
    if (!spec) {
      v(`${where}: runtime ${JSON.stringify(profile.runtime)} desconhecido (use ${Object.keys(RUNTIMES).join(' ou ')})`);
      continue;
    }
    if (profile.provider !== spec.provider) v(`${where}: provider deve ser '${spec.provider}' para o runtime ${profile.runtime}`);
    for (const key of Object.keys(profile)) {
      if (!spec.keys.includes(key)) v(`${where}: chave '${key}' não é aceita no runtime ${profile.runtime}`);
    }
    if (profile.runtime === 'claude-code') {
      if (!isText(profile.level)) v(`${where}: level ausente`);
      else if (niveis && !Object.hasOwn(niveis, profile.level)) v(`${where}: level '${profile.level}' não existe em niveis de ${MODEL_ROUTING_FILE}`);
      for (const value of Object.values(profile)) {
        if (typeof value === 'string' && OPENAI_PREFIX.test(value)) v(`${where}: valor '${value}' é nome de modelo de outro provedor`);
      }
    } else {
      for (const key of ['model', 'effort']) {
        if (!(key in profile)) v(`${where}: ${key} ausente (use null para escolha pendente)`);
        else if (profile[key] !== null && !isText(profile[key])) v(`${where}: ${key} deve ser texto não vazio ou null`);
        else if (typeof profile[key] === 'string' && CLAUDE_ALIAS.test(profile[key])) v(`${where}: ${key} '${profile[key]}' é nome de modelo de outro provedor`);
        else if (key === 'effort' && typeof profile.effort === 'string' && !CODEX_EFFORTS.includes(profile.effort)) {
          v(`${where}: effort '${profile.effort}' não é um esforço do Codex (use ${CODEX_EFFORTS.join(', ')} ou null)`);
        }
      }
    }
  }

  validateRoles(policy, profiles, v);

  const fallbackCfg = policy.fallback;
  if (!isObject(fallbackCfg)) v('fallback: precisa ser um objeto');
  else {
    if ('crossProvider' in fallbackCfg && typeof fallbackCfg.crossProvider !== 'boolean') v('fallback.crossProvider deve ser true ou false');
    for (const key of Object.keys(fallbackCfg)) if (key !== 'crossProvider') v(`fallback: chave desconhecida '${key}'`);
  }
  const crossProvider = isObject(fallbackCfg) && fallbackCfg.crossProvider === true;

  if (!Array.isArray(policy.pending) || !policy.pending.every(isText)) v('pending: precisa ser uma lista de textos (pode ser vazia)');

  const classes = isObject(policy.classes) ? policy.classes : null;
  if (!classes) v('classes: precisa ser um objeto');
  const used = new Set();
  for (const cls of CLASSES) if (classes && !(cls in classes)) v(`classes: classe '${cls}' faltando`);
  for (const [cls, entry] of Object.entries(classes ?? {})) {
    const where = `classes.${cls}`;
    if (!CLASSES.includes(cls)) {
      v(`${where}: classe desconhecida (use ${CLASSES.join(', ')})`);
      continue;
    }
    if (!isObject(entry)) {
      v(`${where}: precisa ser um objeto`);
      continue;
    }
    const known = (id) => isText(id) && profiles && Object.hasOwn(profiles, id) && isObject(profiles[id]);
    if (!known(entry.primary)) v(`${where}: primary ${JSON.stringify(entry.primary)} não é um perfil existente`);
    else used.add(entry.primary);
    if (!Array.isArray(entry.fallback)) {
      v(`${where}: fallback precisa ser uma lista de perfis`);
      continue;
    }
    const seen = new Set();
    for (const id of entry.fallback) {
      if (!known(id)) v(`${where}: fallback '${id}' não é um perfil existente`);
      else used.add(id);
      if (seen.has(id)) v(`${where}: fallback repete o perfil '${id}'`);
      seen.add(id);
      if (id === entry.primary) v(`${where}: o primary '${id}' não pode estar no fallback`);
      if (known(id) && known(entry.primary) && !crossProvider) {
        const from = profiles[entry.primary].provider;
        const to = profiles[id].provider;
        if (from !== to) v(`${where}: fallback '${id}' é de outro provedor (${to}) que o primary (${from}); isso exige fallback.crossProvider true`);
      }
    }
  }

  if (policy.status === 'approved') {
    for (const id of used) {
      if (isObject(profiles?.[id]) && isIncomplete(profiles[id])) v(`profiles.${id}: perfil Codex incompleto (model ou effort null) numa política approved`);
    }
  }
  return { violations, policy, notices };
}

function usage(msg) {
  process.stderr.write(`${msg}\nUso: routing-policy.mjs check [--root <dir>]\n     routing-policy.mjs resolve --class <${CLASSES.join('|')}> --available <${Object.keys(RUNTIMES).join('|')}[,...]> [--json] [--root <dir>]\n`);
  return 2;
}

function parseArgs(argv, flags) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const name = arg.startsWith('--') ? arg.slice(2) : null;
    if (!name || !(name in flags)) return { error: `argumento desconhecido: ${arg}` };
    if (flags[name] === 'boolean') {
      opts[name] = true;
      continue;
    }
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) return { error: `--${name} exige um valor` };
    opts[name] = value;
  }
  return { opts };
}

function resolveRoot(given) {
  const root = given ? path.resolve(given) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  if (!existsSync(root) || !statSync(root).isDirectory()) return { error: `--root não é um diretório: ${root}` };
  return { root: realpathSync(root) };
}

function fail(violations) {
  process.stderr.write(`${violations.join('\n')}\nrouting-policy: ${violations.length} violação(ões)\n`);
  return 1;
}

function cmdCheck(argv) {
  const { opts, error } = parseArgs(argv, { root: 'value' });
  if (error) return usage(error);
  const r = resolveRoot(opts.root);
  if (r.error) return usage(r.error);
  const { violations, policy, notices } = validate(r.root);
  if (violations.length) return fail(violations);
  for (const n of notices) process.stdout.write(`${n}\n`);
  process.stdout.write(`routing-policy: ok (política v${policy.policyVersion}, status ${policy.status}, perfis: ${Object.keys(policy.profiles).sort().join(', ')})\n`);
  return 0;
}

function cmdResolve(argv) {
  const { opts, error } = parseArgs(argv, { class: 'value', available: 'value', json: 'boolean', root: 'value' });
  if (error) return usage(error);
  if (!opts.class) return usage('--class é obrigatório');
  if (!CLASSES.includes(opts.class)) return usage(`classe desconhecida: ${opts.class} (use ${CLASSES.join(', ')})`);
  if (!opts.available) return usage('--available é obrigatório');
  const available = opts.available.split(',').map((s) => s.trim());
  const unknown = available.find((rt) => !Object.hasOwn(RUNTIMES, rt));
  if (unknown !== undefined) return usage(`runtime desconhecido em --available: '${unknown}' (use ${Object.keys(RUNTIMES).join(', ')})`);
  const r = resolveRoot(opts.root);
  if (r.error) return usage(r.error);

  const { violations, policy, notices } = validate(r.root);
  if (violations.length) return fail(violations);
  // No stderr: o stdout do `--json` é uma linha só de JSON.
  for (const n of notices) process.stderr.write(`${n}\n`);

  const entry = policy.classes[opts.class];
  const skipped = [];
  let selected = null;
  for (const id of [entry.primary, ...entry.fallback]) {
    const profile = policy.profiles[id];
    if (!available.includes(profile.runtime)) skipped.push({ profile: id, reason: 'unavailable' });
    else if (isIncomplete(profile)) skipped.push({ profile: id, reason: 'model-pending' });
    else {
      selected = id;
      break;
    }
  }
  const skippedText = skipped.map((s) => `${s.profile} (${s.reason})`).join(', ');
  const result = {
    ok: selected !== null,
    class: opts.class,
    selected,
    runtime: selected ? policy.profiles[selected].runtime : null,
    fallbackUsed: selected !== null && selected !== entry.primary,
    policyStatus: policy.status,
    reason: selected === null
      ? `nenhum perfil escolhível para a classe ${opts.class}: ${skippedText}`
      : selected === entry.primary
        ? `primary '${selected}' disponível e completo`
        : `fallback '${selected}' escolhido; pulados antes dele: ${skippedText}`,
    skipped,
  };
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return result.ok ? 0 : 1;
  }
  if (!result.ok) {
    process.stderr.write(`routing-policy: ${result.reason}\n`);
    return 1;
  }
  process.stdout.write(`routing-policy: classe ${result.class} → ${result.selected} (${result.runtime}), política ${result.policyStatus}\n`);
  process.stdout.write(`motivo: ${result.reason}\n`);
  if (skipped.length) process.stdout.write(`pulados: ${skippedText}\n`);
  return 0;
}

function main(argv) {
  const [command, ...rest] = argv;
  if (command === 'check') return cmdCheck(rest);
  if (command === 'resolve') return cmdResolve(rest);
  return usage(command ? `subcomando desconhecido: ${command}` : 'subcomando ausente');
}

process.exitCode = main(process.argv.slice(2));
