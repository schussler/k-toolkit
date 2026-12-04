#!/usr/bin/env node
// Conformidade dos adapters do harness com o contrato do core.
// Uso: node scripts/harness/harness-contract.mjs check [--root <dir>]
// Saída: 0 conforme, 1 violação (uma linha por violação, todas listadas), 2 uso incorreto.
// Só lê arquivos. O contrato e o formato dos manifestos estão em
// docs/implemented/processo/harness-mult-runtime-atualizavel.md (seções "Contrato do core" e "Pacote OpenBot guiado").
// Fase 3: o adapter `openbot` e o bundle de harness/openbot/ são opcionais, mas andam juntos: existindo um, o outro e
// a validação do bundle passam a ser exigidos.

import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CORE_FILE = 'harness/core/contract.json';
const ADAPTERS_DIR = 'harness/adapters';
const REQUIRED_ADAPTERS = ['claude', 'codex'];
const REQUIRED_ROLES = ['triage', 'plan', 'builder', 'reviewer', 'ops'];
const REQUIRED_IDS = {
  artifacts: ['classification', 'plan', 'diff', 'gate-results', 'review-verdict', 'delivery-report', 'ops-findings'],
  approvals: ['plan-acceptance', 'scope-change', 'graduation', 'pull-request', 'production-action'],
  invariants: [
    'isolated-branch', 'no-main-push', 'fix-cycle-limit', 'gates-from-repo', 'reviewer-read-only',
    'ops-read-only', 'no-implicit-release', 'no-local-session-channels', 'no-secrets-in-artifacts',
  ],
};
// Relações fixas do contrato aprovado (spec, "Formato do contrato"): quem produz cada artefato e qual papel só age
// depois de cada aprovação. Existir como papel não basta: `production-action.before = builder` seria um contrato
// que deixa o Builder agir em produção sem a pausa do Ops.
const ARTIFACT_PRODUCER = {
  classification: 'triage', plan: 'plan', diff: 'builder', 'gate-results': 'builder',
  'review-verdict': 'reviewer', 'delivery-report': 'builder', 'ops-findings': 'ops',
};
const APPROVAL_BEFORE = {
  'plan-acceptance': 'builder', 'scope-change': 'builder', graduation: 'reviewer',
  'pull-request': 'reviewer', 'production-action': 'ops',
};
const GROUPS = ['roles', 'artifacts', 'approvals', 'invariants'];
const RESUME_ON = 'explicit-human-response';
const MAX_FIX_CYCLES = 3;
const REALIZED_AS = ['stage', 'subagent'];
const OPENBOT = 'openbot';
const OPENBOT_DIR = 'harness/openbot/';
const BUNDLE_FILE = 'harness/openbot/bundle.json';
const SEMVER = /^\d+\.\d+\.\d+$/;
const BLOCK_BEGIN = /<!-- k0d3r-harness:begin key=(\S+) -->/g;
const BLOCK_END = /<!-- k0d3r-harness:end -->/g;
// Política de customização do bundle (spec, fase 3): o que a reconciliação sobrescreve e o que é de quem usa o bot.
const MANAGED_FIELDS = ['title', 'summary', 'instructions-block'];
const LOCAL_FIELDS = ['name', 'provider', 'model', 'effort', 'integrations', 'schedule', 'memory', 'files', 'instructions-outside-block'];
const MODEL_FIELDS = ['provider', 'model', 'effort'];
const RECONCILE = {
  match: 'marker', onMissing: 'create-after-approval', onFound: 'update-managed-fields', onDuplicate: 'stop-and-ask',
  onRemovedFromBundle: 'keep', delete: 'never', approval: 'required', secrets: 'never',
};
// Regras que a skill do coordenador tem de impor (spec, fase 3, critério 9). O bloco `skillRules` do adapter openbot é
// opcional (os fixtures da fase 3 não o têm), mas, existindo, traz uma evidência de texto para cada regra, nem mais nem menos.
const SKILL_RULES = [
  'human-approval', 'managed-fields-only', 'never-delete', 'no-internal-api', 'no-secrets', 'marker-lookup',
  'stop-on-duplicate', 'record-result',
];
const IDENTITY = { scheme: 'marker', marker: 'k0d3r-harness:key=<key>', where: 'description' };
const COORDINATOR_KEY = 'k0d3r.coordinator';
// O bundle também não cita modelo nem arquivo de outro provedor: o provedor e o modelo de cada bot são campos locais.
const MODEL_NAME = /\b(fable|opus|sonnet|haiku)\b|\bgpt-/i;
const FOREIGN_PATH = /\.(claude|codex|agents)\//;
const SECRET_KEYS = new Set(['token', 'secret', 'password', 'apikey']);
const SECRET_VALUE = /^(sk-|ghp_|xoxb-)|-----BEGIN/;
// Um adapter só pode citar o toolset do seu próprio provedor: sem isso, o perfil de um provedor passa a
// depender, às escondidas, do nome de modelo ou do arquivo do outro.
const PROVIDER_FORBIDDEN = {
  codex: [/\.claude\//, /\b(fable|opus|sonnet|haiku)\b/i],
  claude: [/\.codex\//, /\.agents\//],
  [OPENBOT]: [FOREIGN_PATH, MODEL_NAME],
};

/** Caminho normalizado, sem `..`, dentro de harness/openbot/: `harness/openbot/../x` não vale. */
const inOpenbotDir = (p) => typeof p === 'string' && p.startsWith(OPENBOT_DIR) && path.posix.normalize(p) === p && !p.split('/').includes('..');
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const collapse = (s) => s.replace(/\s+/g, ' ').trim();

const UNREADABLE = Symbol('unreadable');

/** Lê um JSON do harness. Devolve UNREADABLE (e registra a violação) quando não dá para ler; `null` é um conteúdo válido de JSON e segue para a validação de tipo. */
function readJson(root, rel, violations) {
  const abs = insideRoot(root, rel);
  if (!abs) {
    violations.push(`${rel}: ${existsSync(path.join(root, rel)) ? 'arquivo fora da raiz ou não é um arquivo regular' : 'arquivo ausente'}`);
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

/** Percorre o JSON e acusa chave com nome de segredo ou valor com forma de credencial. */
function scanSecrets(node, file, trail, violations) {
  if (Array.isArray(node)) {
    node.forEach((item, i) => scanSecrets(item, file, `${trail}[${i}]`, violations));
  } else if (isObject(node)) {
    for (const [key, value] of Object.entries(node)) {
      const where = trail ? `${trail}.${key}` : key;
      if (SECRET_KEYS.has(key.toLowerCase())) violations.push(`${file}: ${where}: chave com nome de segredo`);
      scanSecrets(value, file, where, violations);
    }
  } else if (typeof node === 'string' && SECRET_VALUE.test(node)) {
    violations.push(`${file}: ${trail}: valor com forma de credencial`);
  }
}

function validateCore(core, file, violations) {
  const v = (msg) => violations.push(`${file}: ${msg}`);
  if (!isObject(core)) return v('o conteúdo precisa ser um objeto');
  if (!Number.isInteger(core.contractVersion) || core.contractVersion < 1) v('contractVersion ausente ou inválido');

  const idsOf = (group) => (Array.isArray(core[group]) ? core[group] : []).map((x) => (isObject(x) ? x.id : undefined));
  for (const group of GROUPS) {
    if (!Array.isArray(core[group])) {
      v(`${group}: precisa ser uma lista`);
      continue;
    }
    const seen = new Set();
    for (const id of idsOf(group)) {
      if (!isText(id)) v(`${group}: item sem id`);
      else if (seen.has(id)) v(`${group}: id repetido '${id}'`);
      else seen.add(id);
    }
  }

  const roleIds = new Set(idsOf('roles'));
  for (const id of REQUIRED_ROLES) if (!roleIds.has(id)) v(`roles: papel '${id}' faltando`);
  for (const id of roleIds) if (isText(id) && !REQUIRED_ROLES.includes(id)) v(`roles: papel '${id}' não faz parte do contrato`);
  for (const role of Array.isArray(core.roles) ? core.roles : []) {
    if (!isObject(role) || !isText(role.id)) continue;
    if (!isText(role.title)) v(`roles.${role.id}: title ausente`);
    // Só o Builder altera código: o Reviewer e os demais papéis são leitura.
    if (role.mutatesCode !== (role.id === 'builder')) v(`roles.${role.id}: mutatesCode deve ser ${role.id === 'builder'}`);
  }

  for (const group of Object.keys(REQUIRED_IDS)) {
    const present = new Set(idsOf(group));
    for (const id of REQUIRED_IDS[group]) if (!present.has(id)) v(`${group}: '${id}' faltando`);
  }
  for (const a of Array.isArray(core.artifacts) ? core.artifacts : []) {
    if (!isObject(a) || !isText(a.id)) continue;
    if (!roleIds.has(a.producedBy)) v(`artifacts.${a.id}: producedBy '${a.producedBy}' não é um papel do contrato`);
    else if (a.id in ARTIFACT_PRODUCER && a.producedBy !== ARTIFACT_PRODUCER[a.id]) v(`artifacts.${a.id}: producedBy deve ser '${ARTIFACT_PRODUCER[a.id]}', não '${a.producedBy}'`);
    if (!Array.isArray(a.fields) || a.fields.length === 0 || !a.fields.every(isText)) v(`artifacts.${a.id}: fields precisa ser uma lista não vazia`);
  }
  for (const a of Array.isArray(core.approvals) ? core.approvals : []) {
    if (!isObject(a) || !isText(a.id)) continue;
    if (!roleIds.has(a.before)) v(`approvals.${a.id}: before '${a.before}' não é um papel do contrato`);
    else if (a.id in APPROVAL_BEFORE && a.before !== APPROVAL_BEFORE[a.id]) v(`approvals.${a.id}: before deve ser '${APPROVAL_BEFORE[a.id]}', não '${a.before}'`);
    if (a.resumeOn !== RESUME_ON) v(`approvals.${a.id}: resumeOn deve ser '${RESUME_ON}'`);
  }
  for (const inv of Array.isArray(core.invariants) ? core.invariants : []) {
    if (isObject(inv) && isText(inv.id) && !isText(inv.text)) v(`invariants.${inv.id}: text ausente`);
  }

  if (!isObject(core.limits)) v('limits: ausente');
  else {
    if (core.limits.maxFixCycles !== MAX_FIX_CYCLES) v(`limits.maxFixCycles deve ser ${MAX_FIX_CYCLES}`);
    if (core.limits.onExceeded !== 'stop-and-report') v("limits.onExceeded deve ser 'stop-and-report'");
  }
  if (!isObject(core.gates) || !isText(core.gates.source) || core.gates.discovery !== 'repository') {
    v("gates: precisa de source e discovery 'repository' (os gates vêm do repositório, não do harness)");
  }
}

/** Resolve um caminho de evidência para um arquivo existente dentro da raiz; fora dela, o manifesto não pode apontar. */
function insideRoot(root, rel) {
  if (!isText(rel) || path.isAbsolute(rel)) return null;
  const abs = path.resolve(root, rel);
  if (!existsSync(abs) || !statSync(abs).isFile()) return null;
  const real = realpathSync(abs);
  return real.startsWith(root + path.sep) ? real : null;
}

function validateAdapter(name, adapter, file, core, root, texts, violations) {
  const v = (msg) => violations.push(`${file}: ${msg}`);
  if (!isObject(adapter)) return v('o conteúdo precisa ser um objeto');
  if (adapter.adapter !== name) v(`adapter deve ser '${name}', como o nome do arquivo`);

  const isOpenbot = name === OPENBOT;
  if (!isObject(adapter.runtime) || !isText(adapter.runtime.name)) v('runtime.name ausente');
  else if (isOpenbot) {
    if (adapter.runtime.kind !== 'openbot') v("runtime.kind deve ser 'openbot'");
    if (adapter.runtime.crossSessionMessaging !== true) v('runtime.crossSessionMessaging deve ser true: no OpenBot as mensagens passam pelo coordenador');
    if (adapter.runtime.coordinatorMediated !== true) v('runtime.coordinatorMediated deve ser true: só o coordenador envia mensagens aos bots');
  } else {
    if (adapter.runtime.kind !== 'local') v("runtime.kind deve ser 'local' (só o adapter openbot usa 'openbot')");
    if (adapter.runtime.crossSessionMessaging !== false) v('runtime.crossSessionMessaging deve ser false: o fluxo local não usa canais entre sessões');
  }
  if (!Number.isInteger(adapter.contractVersion) || (core && adapter.contractVersion !== core.contractVersion)) {
    v(`contractVersion ${adapter.contractVersion ?? 'ausente'} difere do core${core ? ` (${core.contractVersion})` : ''}`);
  }
  if (!isObject(adapter.pause) || !isText(adapter.pause.mechanism)) v('pause.mechanism ausente');
  else if (adapter.pause.resumeOn !== RESUME_ON) v(`pause.resumeOn deve ser '${RESUME_ON}'`);
  if (adapter.limits !== undefined) {
    const limit = isObject(adapter.limits) ? adapter.limits.maxFixCycles : undefined;
    const ceiling = core?.limits?.maxFixCycles ?? MAX_FIX_CYCLES;
    if (!Number.isInteger(limit) || limit < 1 || limit > ceiling) v(`limits.maxFixCycles deve ser inteiro de 1 a ${ceiling}: um adapter não relaxa o limite do core`);
  }
  if (!isObject(adapter.routing) || !isText(adapter.routing.source)) v('routing.source ausente');
  else if (isOpenbot && adapter.routing.source !== 'openbot-bot-config') v("routing.source deve ser 'openbot-bot-config'");
  if (!isObject(adapter.entry) || !isText(adapter.entry.invocation)) v('entry.invocation ausente');
  else if (isOpenbot && isText(adapter.entry.file) && !inOpenbotDir(adapter.entry.file)) {
    v(`entry.file '${adapter.entry.file}' fica fora de ${OPENBOT_DIR}`);
  } else {
    const abs = insideRoot(root, adapter.entry.file);
    if (!abs) v(isText(adapter.entry.file) ? `entry.file '${adapter.entry.file}' não existe` : 'entry.file ausente');
  }

  for (const pattern of PROVIDER_FORBIDDEN[name] ?? []) {
    const hit = JSON.stringify(adapter).match(pattern);
    if (hit) v(`isolamento de provedor: o manifesto cita '${hit[0]}'`);
  }

  if (isOpenbot && adapter.skillRules !== undefined) {
    if (!isObject(adapter.skillRules)) v('skillRules: precisa ser um objeto');
    else {
      for (const id of SKILL_RULES) if (!(id in adapter.skillRules)) v(`skillRules.${id}: faltando no adapter ${name}`);
      for (const [id, item] of Object.entries(adapter.skillRules)) {
        const where = `skillRules.${id}`;
        if (!SKILL_RULES.includes(id)) {
          v(`${where}: regra desconhecida (adapter ${name})`);
          continue;
        }
        const ev = item?.evidence;
        if (!isObject(ev) || !isText(ev.file) || !isText(ev.text)) {
          v(`${where}: evidence precisa de file e text`);
          continue;
        }
        const abs = inOpenbotDir(ev.file) ? insideRoot(root, ev.file) : null;
        if (!abs) {
          v(`${where}: arquivo de evidência '${ev.file}' não existe em ${OPENBOT_DIR} (adapter ${name})`);
          continue;
        }
        if (!texts.has(abs)) texts.set(abs, collapse(readFileSync(abs, 'utf8')));
        if (!texts.get(abs).includes(collapse(ev.text))) v(`${where}: o texto de evidência não aparece em '${ev.file}' (adapter ${name})`);
      }
    }
  }

  if (!isObject(adapter.coverage)) return v('coverage ausente');
  for (const group of GROUPS) {
    const covered = adapter.coverage[group];
    if (!isObject(covered)) {
      v(`coverage.${group}: ausente`);
      continue;
    }
    if (core && Array.isArray(core[group])) {
      const expected = core[group].map((x) => x?.id).filter(isText);
      for (const id of expected) if (!(id in covered)) v(`coverage.${group}.${id}: faltando no adapter ${name}`);
      for (const id of Object.keys(covered)) if (!expected.includes(id)) v(`coverage.${group}.${id}: id desconhecido no core (adapter ${name})`);
    }
    for (const [id, item] of Object.entries(covered)) {
      const where = `coverage.${group}.${id}`;
      const allowed = isOpenbot ? ['persistent-bot'] : REALIZED_AS;
      if (group === 'roles' && !allowed.includes(item?.realizedAs)) v(`${where}: realizedAs deve ser ${allowed.join(' ou ')}`);
      // Uma lista exige o texto em cada arquivo: a instrução que o runtime carrega sozinho e a da entrada.
      const evidences = Array.isArray(item?.evidence) && item.evidence.length ? item.evidence : [item?.evidence];
      for (const ev of evidences) {
        if (!isObject(ev) || !isText(ev.file) || !isText(ev.text)) {
          v(`${where}: evidence precisa de file e text`);
          continue;
        }
        if (isOpenbot && !inOpenbotDir(ev.file)) {
          v(`${where}: arquivo de evidência '${ev.file}' fica fora de ${OPENBOT_DIR} (adapter ${name})`);
          continue;
        }
        const abs = insideRoot(root, ev.file);
        if (!abs) {
          v(`${where}: arquivo de evidência '${ev.file}' não existe (adapter ${name})`);
          continue;
        }
        if (!texts.has(abs)) texts.set(abs, collapse(readFileSync(abs, 'utf8')));
        if (!texts.get(abs).includes(collapse(ev.text))) v(`${where}: o texto de evidência não aparece em '${ev.file}' (adapter ${name})`);
      }
    }
  }
}

/** Acusa nome de modelo e caminho de outro adapter num texto do bundle. */
function scanProviderText(text, file, violations) {
  const model = text.match(MODEL_NAME);
  if (model) violations.push(`${file}: cita nome de modelo '${model[0]}': o bundle não escolhe modelo`);
  const foreign = text.match(FOREIGN_PATH);
  if (foreign) violations.push(`${file}: cita '${foreign[0]}', caminho de outro adapter`);
}

const sameSet = (a, expected) => Array.isArray(a) && a.length === expected.length && new Set(a).size === a.length && expected.every((x) => a.includes(x));

/** Bloco gerenciado: exatamente um par begin/end, com a key do bot. */
function validateBlock(text, file, key, violations) {
  const begins = [...text.matchAll(BLOCK_BEGIN)];
  const ends = [...text.matchAll(BLOCK_END)];
  if (begins.length !== 1 || ends.length !== 1) {
    violations.push(`${file}: precisa de exatamente um bloco gerenciado (begin/end), há ${begins.length} begin e ${ends.length} end`);
    return;
  }
  if (begins[0][1] !== key) violations.push(`${file}: a key do bloco gerenciado é '${begins[0][1]}', deve ser '${key}'`);
  if (begins[0].index > ends[0].index) violations.push(`${file}: o end do bloco gerenciado vem antes do begin`);
}

function validateBundle(bundle, core, root, violations) {
  const file = BUNDLE_FILE;
  const v = (msg) => violations.push(`${file}: ${msg}`);
  if (!isObject(bundle)) return v('o conteúdo precisa ser um objeto');
  if (typeof bundle.bundleVersion !== 'string' || !SEMVER.test(bundle.bundleVersion)) v(`bundleVersion ${JSON.stringify(bundle.bundleVersion)} fora de semver X.Y.Z`);
  if (!Number.isInteger(bundle.contractVersion) || (core && bundle.contractVersion !== core.contractVersion)) {
    v(`contractVersion ${bundle.contractVersion ?? 'ausente'} difere do core${core ? ` (${core.contractVersion})` : ''}`);
  }
  if (JSON.stringify(bundle.identity) !== JSON.stringify(IDENTITY)) v(`identity deve ser ${JSON.stringify(IDENTITY)}`);

  if (!isObject(bundle.coordinator) || bundle.coordinator.key !== COORDINATOR_KEY) v(`coordinator.key deve ser '${COORDINATOR_KEY}'`);
  else {
    const skill = bundle.coordinator.skill;
    const abs = inOpenbotDir(skill) ? insideRoot(root, skill) : null;
    if (!abs) v(`coordinator.skill '${skill}' não existe em ${OPENBOT_DIR}`);
    else {
      const text = readFileSync(abs, 'utf8');
      scanProviderText(text, skill, violations);
      const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (!fm || !/^name:\s*k0d3r-openbot-coordinator\s*$/m.test(fm[1]) || !/^description:\s*\S/m.test(fm[1])) {
        violations.push(`${skill}: frontmatter precisa de name: k0d3r-openbot-coordinator e description não vazia`);
      }
    }
  }

  const coreRoles = new Map((core?.roles ?? REQUIRED_ROLES.map((id) => ({ id }))).filter((r) => isObject(r) && isText(r.id)).map((r) => [r.id, r]));
  if (!Array.isArray(bundle.bots)) v('bots: precisa ser uma lista');
  else {
    if (bundle.bots.length !== coreRoles.size) v(`bots: devem ser exatamente ${coreRoles.size} (um por papel do core), há ${bundle.bots.length}`);
    const roles = new Set();
    const keys = new Set();
    bundle.bots.forEach((bot, i) => {
      if (!isObject(bot)) return v(`bots[${i}]: precisa ser um objeto`);
      const role = bot.role;
      const label = isText(role) ? `bots.${role}` : `bots[${i}]`;
      const coreRole = coreRoles.get(role);
      if (!coreRole) v(`${label}: papel '${role}' desconhecido no core`);
      else if (roles.has(role)) v(`${label}: papel '${role}' repetido`);
      roles.add(role);
      if (isText(role) && bot.key !== `k0d3r.${role}`) v(`${label}: key '${bot.key}' deve ser 'k0d3r.${role}'`);
      if (isText(bot.key)) {
        if (keys.has(bot.key)) v(`${label}: key '${bot.key}' repetida`);
        keys.add(bot.key);
      }
      if (coreRole?.title !== undefined && bot.title !== coreRole.title) v(`${label}: title deve ser '${coreRole.title}', como o papel no core`);
      if (coreRole?.mutatesCode !== undefined && bot.mutatesCode !== coreRole.mutatesCode) v(`${label}: mutatesCode deve ser ${coreRole.mutatesCode}, como o papel no core`);
      if (!isText(bot.summary)) v(`${label}: summary ausente`);
      const abs = inOpenbotDir(bot.instructions) ? insideRoot(root, bot.instructions) : null;
      if (!abs) return v(`${label}: instrução '${bot.instructions}' não existe em ${OPENBOT_DIR}`);
      const text = readFileSync(abs, 'utf8');
      validateBlock(text, bot.instructions, bot.key, violations);
      scanProviderText(text, bot.instructions, violations);
    });
    for (const id of coreRoles.keys()) if (!roles.has(id)) v(`bots: papel '${id}' faltando`);
  }

  if (!sameSet(bundle.managedFields, MANAGED_FIELDS)) v(`managedFields deve ser exatamente [${MANAGED_FIELDS.join(', ')}]`);
  if (!sameSet(bundle.localFields, LOCAL_FIELDS)) v(`localFields deve ser exatamente [${LOCAL_FIELDS.join(', ')}]`);
  if (Array.isArray(bundle.managedFields) && Array.isArray(bundle.localFields)) {
    const both = bundle.managedFields.filter((f) => bundle.localFields.includes(f));
    if (both.length) v(`campos em comum entre managedFields e localFields: ${both.join(', ')}`);
    for (const f of MODEL_FIELDS) if (!bundle.localFields.includes(f)) v(`'${f}' precisa estar em localFields: o bundle não escolhe provedor, modelo nem esforço`);
  }
  if (!isObject(bundle.reconcile)) v('reconcile: ausente');
  else {
    for (const [k, expected] of Object.entries(RECONCILE)) if (bundle.reconcile[k] !== expected) v(`reconcile.${k} deve ser '${expected}'`);
    for (const k of Object.keys(bundle.reconcile)) if (!(k in RECONCILE)) v(`reconcile.${k}: chave desconhecida`);
  }

  scanProviderText(readFileSync(path.join(root, file), 'utf8'), file, violations);
  scanSecrets(bundle, file, '', violations);
}

function runCheck(root) {
  const violations = [];
  const core = readJson(root, CORE_FILE, violations);
  if (core !== UNREADABLE) {
    validateCore(core, CORE_FILE, violations);
    scanSecrets(core, CORE_FILE, '', violations);
  }
  const validCore = isObject(core) ? core : null;

  const dir = path.join(root, ADAPTERS_DIR);
  const present = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : [];
  for (const required of REQUIRED_ADAPTERS) {
    if (!present.includes(required)) violations.push(`${ADAPTERS_DIR}/${required}.json: adapter obrigatório ausente (${required})`);
  }
  const texts = new Map();
  for (const name of present.sort()) {
    const file = `${ADAPTERS_DIR}/${name}.json`;
    const adapter = readJson(root, file, violations);
    if (adapter === UNREADABLE) continue;
    validateAdapter(name, adapter, file, validCore, root, texts, violations);
    scanSecrets(adapter, file, '', violations);
  }

  const hasBundle = existsSync(path.join(root, BUNDLE_FILE));
  const hasOpenbot = present.includes(OPENBOT);
  if (hasOpenbot && !hasBundle) violations.push(`${BUNDLE_FILE}: arquivo ausente (existe ${ADAPTERS_DIR}/${OPENBOT}.json)`);
  if (hasBundle && !hasOpenbot) violations.push(`${ADAPTERS_DIR}/${OPENBOT}.json: adapter ausente (existe ${BUNDLE_FILE})`);
  let bundleVersion = null;
  if (hasBundle) {
    const bundle = readJson(root, BUNDLE_FILE, violations);
    if (bundle !== UNREADABLE) {
      validateBundle(bundle, validCore, root, violations);
      if (isObject(bundle) && typeof bundle.bundleVersion === 'string') bundleVersion = bundle.bundleVersion;
    }
  }

  if (violations.length) {
    process.stderr.write(`${violations.join('\n')}\nharness-contract: ${violations.length} violação(ões)\n`);
    return 1;
  }
  process.stdout.write(`harness-contract: ok (contrato v${validCore?.contractVersion}, adapters: ${present.sort().join(', ')}${bundleVersion ? `, bundle v${bundleVersion}` : ''})\n`);
  return 0;
}

function usage(msg) {
  process.stderr.write(`${msg}\nUso: harness-contract.mjs check [--root <dir>]\n`);
  return 2;
}

function main(argv) {
  const [command, ...rest] = argv;
  if (command !== 'check') return usage(command ? `subcomando desconhecido: ${command}` : 'subcomando ausente');
  let root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] !== '--root') return usage(`argumento desconhecido: ${rest[i]}`);
    if (!rest[i + 1] || rest[i + 1].startsWith('--')) return usage('--root exige um diretório');
    root = path.resolve(rest[++i]);
  }
  if (!existsSync(root) || !statSync(root).isDirectory()) return usage(`--root não é um diretório: ${root}`);
  return runCheck(realpathSync(root));
}

process.exitCode = main(process.argv.slice(2));
