#!/usr/bin/env node
// Render dos adaptadores por harness (spec docs/in-progress/processo/k-toolkit-task.md, fatia 3b): lê o
// contrato neutro (toolkit/agents/, toolkit/mcp.json, toolkit/rules/) e escreve o que cada harness lê.
// `--check` não escreve: lista o que difere e sai com 1. Só módulos node:*, para rodar antes de qualquer
// `npm install`. A saída não depende de fuso, locale nem ordem do readdir: tudo é ordenado explicitamente.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const CAPABILITIES = ['ler', 'editar', 'shell', 'web'];
// Ordem decidida na spec, seção "Desvios técnicos decididos antes dos testes da 3b".
const CLAUDE_TOOLS = { ler: ['Read', 'Grep', 'Glob'], editar: ['Write', 'Edit'], shell: ['Bash'], web: ['WebFetch', 'WebSearch'] };
// `ler` não tem permissão no OpenCode: ler é sempre permitido lá.
const OPENCODE_PERMISSIONS = { editar: 'edit', shell: 'bash', web: 'webfetch' };
const EXACT_VERSION = /^\d+\.\d+\.\d+$/;
const GENERATED = 'gerado por scripts/render/render.mjs; edite a fonte em toolkit/ e rode o render';
const SETTINGS_REL = '.claude/settings.json';

class RenderError extends Error {}

const sortedNames = (dir) => readdirSync(dir).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

function readSource(rel) {
  const file = path.join(ROOT, rel);
  if (!existsSync(file)) throw new RenderError(`${rel} não existe`);
  return readFileSync(file, 'utf8');
}

function parseJson(text, rel) {
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new RenderError(`${rel} não é JSON válido: ${err.message}`);
  }
}

// --- contrato dos papéis ---------------------------------------------------------------------------

function scalar(raw, where) {
  const v = raw.trim();
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v.startsWith('"')) {
    try {
      return JSON.parse(v);
    } catch (err) {
      throw new RenderError(`${where}: texto entre aspas inválido (${err.message})`);
    }
  }
  return v;
}

/** Frontmatter do contrato: `chave: valor` e um nível de mapa indentado (o de `capacidades`). */
function parseContract(text, rel) {
  const m = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new RenderError(`${rel}: sem frontmatter`);
  const data = {};
  let map = null;
  for (const line of m[1].split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const kv = line.match(/^(\s*)([A-Za-z_-]+):\s*(.*)$/);
    if (!kv) throw new RenderError(`${rel}: linha de frontmatter não reconhecida: ${line}`);
    const [, indent, key, rest] = kv;
    if (indent && map) map[key] = scalar(rest, `${rel} › ${key}`);
    else if (indent) throw new RenderError(`${rel}: ${key} indentado fora de um mapa`);
    else if (rest === '') map = data[key] = {};
    else {
      map = null;
      data[key] = scalar(rest, `${rel} › ${key}`);
    }
  }
  return { data, body: m[2] };
}

function validateRole(role, { data, body }, rel) {
  for (const key of Object.keys(data)) {
    if (!['name', 'description', 'capacidades'].includes(key)) {
      throw new RenderError(`${rel}: campo ${key} fora do contrato (só name, description e capacidades)`);
    }
  }
  if (data.name !== role) throw new RenderError(`${rel}: name "${data.name}" difere do nome do arquivo`);
  if (typeof data.description !== 'string' || !data.description) throw new RenderError(`${rel}: sem description`);
  const caps = data.capacidades;
  if (!caps || typeof caps !== 'object') throw new RenderError(`${rel}: sem capacidades`);
  for (const [cap, on] of Object.entries(caps)) {
    if (!CAPABILITIES.includes(cap)) throw new RenderError(`${rel}: capacidade ${cap} fora de ${CAPABILITIES.join(', ')}`);
    if (typeof on !== 'boolean') throw new RenderError(`${rel}: capacidades.${cap} não é true nem false`);
  }
  if (!body.trim()) throw new RenderError(`${rel}: sem corpo de instruções`);
  return { role, description: data.description, caps: new Set(CAPABILITIES.filter((c) => caps[c] === true)), body };
}

function loadRoles() {
  const dir = path.join(ROOT, 'toolkit', 'agents');
  if (!existsSync(dir)) throw new RenderError('toolkit/agents/ não existe');
  return sortedNames(dir)
    .filter((f) => f.endsWith('.md') && f !== 'README.md')
    .map((f) => {
      const rel = `toolkit/agents/${f}`;
      return validateRole(f.slice(0, -3), parseContract(readSource(rel), rel), rel);
    });
}

/** Texto YAML de uma linha: aspas só quando o texto puro seria lido de outro jeito. */
const yamlText = (s) => (/^[\s"'#&*!|>%@`{[-]|: | #|\s$/.test(s) ? JSON.stringify(s) : s);

function claudeAgent({ role, description, caps, body }) {
  const tools = CAPABILITIES.filter((c) => caps.has(c)).flatMap((c) => CLAUDE_TOOLS[c]);
  if (!tools.length) throw new RenderError(`toolkit/agents/${role}.md: nenhuma capacidade ligada`);
  return `---\n# ${GENERATED}\nname: ${role}\ndescription: ${yamlText(description)}\ntools: ${tools.join(', ')}\n---\n${body}`;
}

function opencodeAgent({ description, caps, body }) {
  const perms = Object.entries(OPENCODE_PERMISSIONS)
    .map(([cap, perm]) => `  ${perm}: ${caps.has(cap) ? 'allow' : 'deny'}`)
    .join('\n');
  return `---\n# ${GENERATED}\ndescription: ${yamlText(description)}\nmode: subagent\npermission:\n${perms}\n---\n${body}`;
}

// --- MCP e regras ----------------------------------------------------------------------------------

function loadMcp() {
  const rel = 'toolkit/mcp.json';
  const mcp = parseJson(readSource(rel), rel);
  const servers = mcp?.servers;
  if (!servers || typeof servers !== 'object' || Array.isArray(servers)) throw new RenderError(`${rel}: sem o mapa servers`);
  return Object.keys(servers).sort().map((name) => {
    const s = servers[name];
    const where = `${rel} › servers.${name}`;
    if (typeof s?.package !== 'string' || !s.package) throw new RenderError(`${where}: sem package`);
    if (!EXACT_VERSION.test(String(s.version))) {
      throw new RenderError(`${where}: versão "${s.version}" não é exata (x.y.z, sem latest nem faixa)`);
    }
    for (const key of ['args', 'deny']) {
      if (!Array.isArray(s[key] ?? []) || !(s[key] ?? []).every((x) => typeof x === 'string')) {
        throw new RenderError(`${where}: ${key} não é lista de textos`);
      }
    }
    return { name, argv: ['-y', `${s.package}@${s.version}`, ...(s.args ?? [])], deny: s.deny ?? [] };
  });
}

function loadRules() {
  const dir = path.join(ROOT, 'toolkit', 'rules');
  if (!existsSync(dir)) throw new RenderError('toolkit/rules/ não existe');
  return sortedNames(dir).filter((f) => f.endsWith('.md')).map((f) => `toolkit/rules/${f}`);
}

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

function claudeMcp(servers) {
  return json({ mcpServers: Object.fromEntries(servers.map((s) => [s.name, { command: 'npx', args: s.argv }])) });
}

function opencodeConfig(servers, rules) {
  const permission = Object.fromEntries(servers.flatMap((s) => s.deny.map((tool) => [`${s.name}_${tool}`, 'deny'])));
  const config = {
    $schema: 'https://opencode.ai/config.json',
    instructions: rules,
    mcp: Object.fromEntries(servers.map((s) => [s.name, { type: 'local', command: ['npx', ...s.argv] }])),
    // O OpenCode lê e edita fora do projeto sem perguntar, salvo esta regra.
    permission: { ...permission, external_directory: 'deny' },
  };
  return `// ${GENERATED}\n${json(config)}`;
}

const claudeDeny = (servers) => servers.flatMap((s) => s.deny.map((tool) => `mcp__${s.name}__${tool}`));

// --- settings.json: só permissions.deny ------------------------------------------------------------

/**
 * O `settings.json` é da pessoa; o render só garante as negações. Entradas de `deny` que a pessoa acrescentou
 * ficam: quem decide remover uma negação que o toolkit deixou de pedir é o instalador (spec 4), pelo manifesto.
 */
function settingsPlan(required) {
  const file = path.join(ROOT, SETTINGS_REL);
  const settings = existsSync(file) ? parseJson(readFileSync(file, 'utf8'), SETTINGS_REL) : {};
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) throw new RenderError(`${SETTINGS_REL} não é um objeto`);
  const permissions = settings.permissions ?? {};
  const deny = permissions.deny ?? [];
  if (!Array.isArray(deny)) throw new RenderError(`${SETTINGS_REL}: permissions.deny não é lista`);
  const missing = required.filter((d) => !deny.includes(d));
  if (!missing.length) return null;
  return json({ ...settings, permissions: { ...permissions, deny: [...deny, ...missing] } });
}

// --- execução --------------------------------------------------------------------------------------

function renderAll() {
  const roles = loadRoles();
  const servers = loadMcp();
  const files = new Map();
  for (const r of roles) {
    files.set(`.claude/agents/${r.role}.md`, claudeAgent(r));
    files.set(`.opencode/agents/${r.role}.md`, opencodeAgent(r));
  }
  files.set('.mcp.json', claudeMcp(servers));
  files.set('.opencode/opencode.jsonc', opencodeConfig(servers, loadRules()));
  return { files, settings: settingsPlan(claudeDeny(servers)) };
}

function drift({ files, settings }) {
  const out = [];
  for (const [rel, content] of files) {
    const file = path.join(ROOT, rel);
    if (!existsSync(file)) out.push(`${rel} (ausente)`);
    else if (readFileSync(file, 'utf8') !== content) out.push(`${rel} (difere do render)`);
  }
  if (settings !== null) out.push(`${SETTINGS_REL} (falta negação em permissions.deny)`);
  return out;
}

function write({ files, settings }) {
  const written = [];
  const put = (rel, content) => {
    const file = path.join(ROOT, rel);
    if (existsSync(file) && readFileSync(file, 'utf8') === content) return;
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
    written.push(rel);
  };
  for (const [rel, content] of files) put(rel, content);
  if (settings !== null) put(SETTINGS_REL, settings);
  return written;
}

function main(argv) {
  const unknown = argv.filter((a) => a !== '--check');
  if (unknown.length) throw new RenderError(`argumento desconhecido: ${unknown.join(' ')} (uso: render.mjs [--check])`);
  const plan = renderAll();
  if (argv.includes('--check')) {
    const diffs = drift(plan);
    if (!diffs.length) return void console.log('render --check: adaptadores iguais ao render.');
    console.error('render --check: adaptadores fora do render (rode node scripts/render/render.mjs):');
    for (const d of diffs) console.error(`  - ${d}`);
    process.exitCode = 1;
    return;
  }
  const written = write(plan);
  console.log(written.length ? `render: escrito ${written.join(', ')}` : 'render: nada a escrever.');
}

try {
  main(process.argv.slice(2));
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  console.error(`render: ${err.message}`);
  process.exitCode = 2;
}
