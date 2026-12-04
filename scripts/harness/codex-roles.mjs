#!/usr/bin/env node
// Gera e confere os papéis de contexto limpo do Codex (`.codex/agents/<papel>.toml`) a partir dos agents do Claude
// (`.claude/agents/<papel>.md`, só o corpo e a descrição) e do esforço de `harness/routing/policy.json` (`roles`).
// Uso: node scripts/harness/codex-roles.mjs check [--root <dir>]
//      node scripts/harness/codex-roles.mjs apply [--root <dir>]
// A raiz padrão é o diretório atual. Saída: 0 ok, 1 deriva ou fonte inválida, 2 uso incorreto.
// O papel não fixa `model` (herda o da sessão) nem `sandbox_mode` (o Codex não deixa um papel fixá-lo).
// Spec: docs/in-progress/processo/harness-codex-paridade.md (Fatia C).

import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const POLICY_FILE = 'harness/routing/policy.json';
const AGENT_DIR = '.claude/agents';
const ROLE_DIR = '.codex/agents';
const ROLE_NAME = /^[a-z0-9-]+$/;
// Sem isto, o texto do Claude manda o papel ler `/k0d3r-task` e `CLAUDE.md` como se estivesse no Claude.
const CODEX_NOTE = [
  'Este papel roda no Codex, chamado pela skill `$k0d3r-task`. Onde o texto abaixo diz `/k0d3r-task`, leia',
  '`$k0d3r-task`; as ferramentas citadas são as do Codex, e o papel não fixa sandbox: a restrição de escrita',
  'abaixo vale como instrução e a sessão confere `git status` depois da chamada.',
].join('\n');

class Fail extends Error {}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const rolePath = (role) => `${ROLE_DIR}/${role}.toml`;
const agentPath = (role) => `${AGENT_DIR}/${role}.md`;

/** Nenhum componente do caminho, da raiz até o alvo, pode ser link simbólico: um `.codex` linkado levaria a escrita para fora. */
function assertNoLinks(root, rel) {
  let current = root;
  for (const part of rel.split('/')) {
    current = path.join(current, part);
    let st;
    try {
      st = lstatSync(current);
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return false;
      throw new Fail(`${rel}: não foi possível ler (${e.code ?? 'erro'})`);
    }
    if (st.isSymbolicLink()) throw new Fail(`${rel}: o caminho passa por um link simbólico`);
  }
  return true;
}

/** Lê um arquivo da raiz sem seguir link simbólico em nenhum componente; `null` quando não existe. */
function readOptional(root, rel) {
  if (!assertNoLinks(root, rel)) return null;
  const abs = path.join(root, rel);
  if (!lstatSync(abs).isFile()) throw new Fail(`${rel}: precisa ser um arquivo regular`);
  return readFileSync(abs, 'utf8');
}

/** Papel → esforço, lido de `roles` e do perfil que cada papel usa. */
function loadRoleEfforts(root) {
  const raw = readOptional(root, POLICY_FILE);
  if (raw === null) throw new Fail(`${POLICY_FILE}: arquivo ausente`);
  let policy;
  try {
    policy = JSON.parse(raw);
  } catch {
    throw new Fail(`${POLICY_FILE}: JSON ilegível`);
  }
  if (!isObject(policy?.roles) || Object.keys(policy.roles).length === 0) throw new Fail(`${POLICY_FILE}: roles ausente ou vazio`);
  const efforts = new Map();
  for (const [role, profileId] of Object.entries(policy.roles)) {
    if (!ROLE_NAME.test(role)) throw new Fail(`${POLICY_FILE}: roles.${role}: nome de papel inválido`);
    const effort = isObject(policy.profiles) && isObject(policy.profiles[profileId]) ? policy.profiles[profileId].effort : undefined;
    if (typeof effort !== 'string' || effort === '') throw new Fail(`${POLICY_FILE}: roles.${role}: o perfil não fixa o effort`);
    efforts.set(role, effort);
  }
  return efforts;
}

/** Separa o frontmatter do agent do Claude; devolve `{ description, body }` com o corpo em LF. */
function parseAgent(role, text) {
  const norm = text.replace(/\r\n/g, '\n');
  const m = norm.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Fail(`${agentPath(role)}: sem frontmatter`);
  const field = (key) => m[1].match(new RegExp(`^${key}:[ \\t]*(.+)$`, 'm'))?.[1].trim();
  if (field('name') !== role) throw new Fail(`${agentPath(role)}: o name do frontmatter não é '${role}'`);
  const description = field('description');
  if (!description) throw new Fail(`${agentPath(role)}: description ausente`);
  // O leitor de frontmatter é de uma linha só: um bloco YAML (`>`, `|`) ou um valor entre aspas viraria texto errado, sem erro.
  if (/^[>|"']/.test(description)) throw new Fail(`${agentPath(role)}: description precisa ser texto simples em uma linha`);
  if (/[\u0000-\u001f\u007f]/.test(description)) throw new Fail(`${agentPath(role)}: a description tem caractere de controle`);
  const body = m[2].replace(/^\n+/, '').replace(/\n+$/, '');
  if (body === '') throw new Fail(`${agentPath(role)}: corpo vazio`);
  return { description, body };
}

/** O TOML do papel. Literal multilinha (`'''`) mantém o corpo sem escapes; o que ele não aceita é recusado. */
function renderRole(role, effort, agent) {
  const instructions = `${CODEX_NOTE}\n\n${agent.body}`;
  if (instructions.includes("'''")) throw new Fail(`${agentPath(role)}: o corpo tem ''', que um literal TOML não aceita`);
  if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(instructions)) throw new Fail(`${agentPath(role)}: o corpo tem caractere de controle`);
  return [
    `# Gerado por scripts/harness/codex-roles.mjs a partir de ${agentPath(role)} e de ${POLICY_FILE}. Não edite: rode \`apply\`.`,
    `name = ${JSON.stringify(role)}`,
    `description = ${JSON.stringify(agent.description)}`,
    `model_reasoning_effort = ${JSON.stringify(effort)}`,
    `developer_instructions = '''`,
    instructions,
    `'''`,
    '',
  ].join('\n');
}

const ROLE_KEYS = new Set(['name', 'description', 'model_reasoning_effort', 'developer_instructions']);

/**
 * Sem a fonte (projeto instalado), só o que a política decide é conferido: o esforço e as chaves de nível superior, que
 * só podem ser as do papel (nada de `model`, `sandbox_mode`, nem uma chave entre aspas ou com ponto para escondê-las).
 */
function partialProblems(role, toml, effort) {
  const problems = [];
  const top = toml.replace(/'''[\s\S]*?'''/g, "''");
  const keys = [...top.matchAll(/^([^\s#=[][^=\n]*?)\s*=/gm)].map((m) => m[1]);
  for (const key of keys) {
    if (!ROLE_KEYS.has(key)) problems.push(`${rolePath(role)}: a chave '${key}' não é de um papel gerado (o papel herda modelo e sandbox)`);
  }
  const found = top.match(/^model_reasoning_effort\s*=\s*"([^"\n]*)"/m)?.[1];
  if (found !== effort) problems.push(`${rolePath(role)}: model_reasoning_effort é ${JSON.stringify(found)}, a política diz '${effort}'`);
  return problems;
}

function checkRole(root, role, effort) {
  const current = readOptional(root, rolePath(role));
  const source = readOptional(root, agentPath(role));
  if (current === null) return { problems: [`${rolePath(role)}: arquivo ausente (rode apply)`] };
  if (source === null) {
    // Num projeto instalado o `.claude/agents/` não vem junto: só o que a política decide é conferido.
    const notice = `codex-roles: aviso: ${agentPath(role)} ausente; ${rolePath(role)} não foi conferido contra o corpo do agent`;
    return { problems: partialProblems(role, current, effort), notice };
  }
  if (renderRole(role, effort, parseAgent(role, source)) !== current) {
    return { problems: [`${rolePath(role)}: difere do gerado de ${agentPath(role)} e de ${POLICY_FILE} (rode apply)`] };
  }
  return { problems: [] };
}

function check(root) {
  const problems = [];
  const notices = [];
  for (const [role, effort] of loadRoleEfforts(root)) {
    try {
      const result = checkRole(root, role, effort);
      problems.push(...result.problems);
      if (result.notice) notices.push(result.notice);
    } catch (e) {
      // Um papel inválido não esconde o problema dos outros.
      if (!(e instanceof Fail)) throw e;
      problems.push(e.message);
    }
  }
  return { problems, notices };
}

function apply(root) {
  const efforts = loadRoleEfforts(root);
  const planned = [];
  for (const [role, effort] of efforts) {
    const source = readOptional(root, agentPath(role));
    if (source === null) throw new Fail(`${agentPath(role)}: arquivo ausente; sem ele não há como gerar ${rolePath(role)}`);
    planned.push({ rel: rolePath(role), content: renderRole(role, effort, parseAgent(role, source)) });
  }
  // Todos os papéis são gerados antes de qualquer gravação: uma fonte inválida não deixa metade escrita.
  for (const { rel, content } of planned) {
    readOptional(root, rel);
    const abs = path.join(root, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    // O mkdir segue links: confere de novo, agora que o diretório existe, antes de gravar.
    assertNoLinks(root, path.posix.dirname(rel));
    const tmp = `${abs}.tmp-${process.pid}`;
    try {
      writeFileSync(tmp, content, { flag: 'wx' });
      renameSync(tmp, abs);
    } finally {
      rmSync(tmp, { force: true });
    }
  }
  return planned.map((p) => p.rel);
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (command !== 'check' && command !== 'apply') return null;
  let root = process.cwd();
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] !== '--root' || !rest[i + 1]) return null;
    root = path.resolve(rest[i + 1]);
    i += 1;
  }
  return { command, root };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args) {
    process.stderr.write('uso: codex-roles.mjs <check|apply> [--root <dir>]\n');
    return 2;
  }
  try {
    if (args.command === 'apply') {
      for (const rel of apply(args.root)) process.stdout.write(`gerado ${rel}\n`);
      return 0;
    }
    const { problems, notices } = check(args.root);
    for (const n of notices) process.stderr.write(`${n}\n`);
    if (problems.length > 0) {
      process.stderr.write(`codex-roles check: ${problems.length} problema(s)\n`);
      for (const p of problems) process.stderr.write(`- ${p}\n`);
      return 1;
    }
    process.stdout.write('codex-roles check: ok\n');
    return 0;
  } catch (e) {
    if (!(e instanceof Fail)) throw e;
    process.stderr.write(`codex-roles: ${e.message}\n`);
    return 1;
  }
}

process.exitCode = main();
