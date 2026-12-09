// Contrato neutro do K Toolkit lido de uma raiz (spec docs/implemented/processo/k-toolkit-task.md, fatia 3b, e
// docs/implemented/processo/k-toolkit-instalador.md): papéis de toolkit/agents/, MCPs de toolkit/mcp.json e regras de toolkit/rules/, mais
// a tradução para cada harness. Sem efeito ao importar; o render e o instalador montam o que escrevem daqui. A
// saída não depende de fuso, locale nem ordem do readdir: tudo é ordenado explicitamente.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const CAPABILITIES = ['ler', 'editar', 'shell', 'web'];
// Ordem decidida na spec, seção "Desvios técnicos decididos antes dos testes da 3b".
const CLAUDE_TOOLS = { ler: ['Read', 'Grep', 'Glob'], editar: ['Write', 'Edit'], shell: ['Bash'], web: ['WebFetch', 'WebSearch'] };
// `ler` não tem permissão no OpenCode: ler é sempre permitido lá.
const OPENCODE_PERMISSIONS = { editar: ['edit'], shell: ['bash'], web: ['webfetch', 'websearch'] };
const EXACT_VERSION = /^\d+\.\d+\.\d+$/;
const NODE_VERSION = /^\d+(\.\d+){0,2}$/;
const NAME = /^[a-z0-9][a-z0-9_-]*$/;
const MCP_TOP_KEYS = ['node', 'servers'];
const MCP_SERVER_KEYS = ['package', 'version', 'args', 'deny'];
const ROLE_KEYS = ['name', 'description', 'capacidades', 'mcp'];
export const GENERATED = 'gerado pelo K Toolkit a partir de toolkit/; não edite à mão';
export const OPENCODE_SCHEMA = 'https://opencode.ai/config.json';

/** Fonte inválida: quem chama mostra a mensagem, sem stack trace. */
export class PlanError extends Error {}

export const sortedNames = (dir) => readdirSync(dir).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
export const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function readSource(root, rel) {
  const file = path.join(root, rel);
  if (!existsSync(file)) throw new PlanError(`${rel} não existe`);
  return readFileSync(file, 'utf8');
}

export function parseJson(text, rel) {
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new PlanError(`${rel} não é JSON válido: ${err.message}`);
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
      throw new PlanError(`${where}: texto entre aspas inválido (${err.message})`);
    }
  }
  if (v.startsWith("'")) {
    if (v.length < 2 || !v.endsWith("'")) throw new PlanError(`${where}: aspas simples sem fechar`);
    return v.slice(1, -1).replace(/''/g, "'");
  }
  // Sem aspas, ` #` começa comentário em YAML: o render não adivinha se era parte do texto.
  if (/\s#/.test(v)) throw new PlanError(`${where}: comentário no fim da linha; ponha o texto entre aspas`);
  return v;
}

/** Frontmatter do contrato: `chave: valor` e um nível de mapa indentado (o de `capacidades`). */
function parseContract(text, rel) {
  const m = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new PlanError(`${rel}: sem frontmatter`);
  const data = {};
  let map = null;
  for (const line of m[1].split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const kv = line.match(/^(\s*)([A-Za-z_-]+):\s*(.*)$/);
    if (!kv) throw new PlanError(`${rel}: linha de frontmatter não reconhecida: ${line}`);
    const [, indent, key, rest] = kv;
    const target = indent ? map : data;
    if (!target) throw new PlanError(`${rel}: ${key} indentado fora de um mapa`);
    if (Object.hasOwn(target, key)) throw new PlanError(`${rel}: chave ${key} repetida`);
    if (indent) map[key] = scalar(rest, `${rel} › ${key}`);
    else if (rest === '') map = data[key] = {};
    else {
      map = null;
      data[key] = scalar(rest, `${rel} › ${key}`);
    }
  }
  return { data, body: m[2] };
}

/**
 * Campo opcional `mcp` (spec docs/implemented/processo/k-toolkit-migracao.md, "Desvios técnicos decididos antes dos
 * testes da 5a"): servidores de toolkit/mcp.json separados por vírgula, devolvidos em ordem alfabética.
 */
function roleMcp(value, serverNames, rel) {
  if (value === undefined) return [];
  if (typeof value !== 'string') throw new PlanError(`${rel}: mcp não é texto (servidores separados por vírgula)`);
  const names = value.split(',').map((s) => s.trim());
  if (names.some((n) => !n)) throw new PlanError(`${rel}: mcp com servidor vazio`);
  const repeated = names.filter((n, i) => names.indexOf(n) !== i);
  if (repeated.length) throw new PlanError(`${rel}: mcp com servidor repetido: ${repeated.join(', ')}`);
  const unknown = names.filter((n) => !serverNames.includes(n));
  if (unknown.length) throw new PlanError(`${rel}: mcp com servidor fora de toolkit/mcp.json: ${unknown.join(', ')}`);
  return [...names].sort();
}

function validateRole(role, { data, body }, rel, serverNames) {
  for (const key of Object.keys(data)) {
    if (!ROLE_KEYS.includes(key)) {
      throw new PlanError(`${rel}: campo ${key} fora do contrato (só ${ROLE_KEYS.join(', ')})`);
    }
  }
  if (data.name !== role) throw new PlanError(`${rel}: name "${data.name}" difere do nome do arquivo`);
  if (typeof data.description !== 'string' || !data.description) throw new PlanError(`${rel}: sem description`);
  const caps = data.capacidades;
  if (!caps || typeof caps !== 'object') throw new PlanError(`${rel}: sem capacidades`);
  for (const [cap, on] of Object.entries(caps)) {
    if (!CAPABILITIES.includes(cap)) throw new PlanError(`${rel}: capacidade ${cap} fora de ${CAPABILITIES.join(', ')}`);
    if (typeof on !== 'boolean') throw new PlanError(`${rel}: capacidades.${cap} não é true nem false`);
  }
  if (!body.trim()) throw new PlanError(`${rel}: sem corpo de instruções`);
  const mcp = roleMcp(data.mcp, serverNames, rel);
  return { role, description: data.description, caps: new Set(CAPABILITIES.filter((c) => caps[c] === true)), mcp, body };
}

function loadRoles(root, serverNames) {
  const dir = path.join(root, 'toolkit', 'agents');
  if (!existsSync(dir)) throw new PlanError('toolkit/agents/ não existe');
  const roles = sortedNames(dir)
    .filter((f) => f.endsWith('.md') && f !== 'README.md')
    .map((f) => {
      const rel = `toolkit/agents/${f}`;
      return validateRole(f.slice(0, -3), parseContract(readSource(root, rel), rel), rel, serverNames);
    });
  if (!roles.length) throw new PlanError('toolkit/agents/ não tem nenhum papel');
  return roles;
}

// Sempre entre aspas duplas: texto JSON é YAML válido, e nenhum indicador do YAML muda o sentido dele.
const yamlText = (s) => JSON.stringify(s);

export function claudeAgent({ role, description, caps, mcp = [], body }) {
  const fromCaps = CAPABILITIES.filter((c) => caps.has(c)).flatMap((c) => CLAUDE_TOOLS[c]);
  if (!fromCaps.length) throw new PlanError(`toolkit/agents/${role}.md: nenhuma capacidade ligada`);
  // O OpenCode alcança os MCPs pelo `execute` sem permissão por agent: só o Claude ganha ferramenta a mais.
  const tools = [...fromCaps, ...mcp.map((s) => `mcp__${s}__*`)];
  return `---\n# ${GENERATED}\nname: ${role}\ndescription: ${yamlText(description)}\ntools: ${tools.join(', ')}\n---\n${body}`;
}

export function opencodeAgent({ description, caps, body }) {
  const perms = Object.entries(OPENCODE_PERMISSIONS)
    .flatMap(([cap, names]) => names.map((perm) => `  ${perm}: ${caps.has(cap) ? 'allow' : 'deny'}`))
    .join('\n');
  return `---\n# ${GENERATED}\ndescription: ${yamlText(description)}\nmode: subagent\npermission:\n${perms}\n---\n${body}`;
}

// `ler` não vira ferramenta: no Codex o shell e o leitor de arquivos do harness são do próprio modelo. Só a
// recusa a editar, que o harness não impõe por papel, precisa de instrução explícita.
const CODEX_NO_EDIT = 'Não edite arquivos neste papel: o harness não bloqueia a edição, então esta proibição é instrucional.';

/** Texto básico de TOML: os escapes do JSON são válidos em TOML; U+007F o TOML proíbe e o JSON não escapa. */
const tomlString = (s) => JSON.stringify(s).replace(/\u007f/g, '\\u007f');

const TOML_BARE = /^[A-Za-z0-9_-]+$/;
const tomlKey = (k) => (TOML_BARE.test(k) ? k : tomlString(k));

/** `.codex/agents/<papel>.toml` (spec do adaptador Codex, fatia 2): name, description e developer_instructions. */
export function codexAgent({ role, description, caps, body }) {
  const instructions = caps.has('editar') ? body : `${body.trimEnd()}\n\n${CODEX_NO_EDIT}\n`;
  return [
    `# ${GENERATED}`,
    `name = ${tomlString(role)}`,
    `description = ${tomlString(description)}`,
    `developer_instructions = ${tomlString(instructions)}`,
    '',
  ].join('\n');
}

// --- MCP e regras ----------------------------------------------------------------------------------

function loadMcp(root) {
  const rel = 'toolkit/mcp.json';
  const mcp = parseJson(readSource(root, rel), rel);
  if (!isPlainObject(mcp)) throw new PlanError(`${rel}: não é um objeto`);
  refuseUnknownKeys(mcp, MCP_TOP_KEYS, rel);
  if (!NODE_VERSION.test(String(mcp.node))) throw new PlanError(`${rel}: node "${mcp.node}" não é versão (ex.: 22)`);
  const servers = mcp.servers;
  if (!isPlainObject(servers) || !Object.keys(servers).length) throw new PlanError(`${rel}: sem servidores em servers`);
  return Object.keys(servers).sort().map((name) => {
    const s = servers[name];
    const where = `${rel} › servers.${name}`;
    if (!NAME.test(name)) throw new PlanError(`${where}: nome fora de [a-z0-9_-]`);
    if (!isPlainObject(s)) throw new PlanError(`${where}: não é um objeto`);
    refuseUnknownKeys(s, MCP_SERVER_KEYS, where);
    if (typeof s.package !== 'string' || !s.package) throw new PlanError(`${where}: sem package`);
    if (!EXACT_VERSION.test(String(s.version))) {
      throw new PlanError(`${where}: versão "${s.version}" não é exata (x.y.z, sem latest nem faixa)`);
    }
    for (const key of ['args', 'deny']) {
      if (!Array.isArray(s[key] ?? []) || !(s[key] ?? []).every((x) => typeof x === 'string')) {
        throw new PlanError(`${where}: ${key} não é lista de textos`);
      }
    }
    for (const tool of s.deny ?? []) {
      if (!NAME.test(tool) || tool.startsWith(`mcp__`)) throw new PlanError(`${where}: deny "${tool}" não é nome de ferramenta (sem prefixo mcp__)`);
    }
    return { name, argv: ['-y', `${s.package}@${s.version}`, ...(s.args ?? [])], deny: s.deny ?? [] };
  });
}

function refuseUnknownKeys(obj, allowed, where) {
  const unknown = Object.keys(obj).filter((k) => !allowed.includes(k));
  if (unknown.length) throw new PlanError(`${where}: chave ${unknown.join(', ')} fora de ${allowed.join(', ')}`);
}

function loadRules(root) {
  const dir = path.join(root, 'toolkit', 'rules');
  if (!existsSync(dir)) throw new PlanError('toolkit/rules/ não existe');
  const rules = sortedNames(dir).filter((f) => f.endsWith('.md')).map((f) => `toolkit/rules/${f}`);
  if (!rules.length) throw new PlanError('toolkit/rules/ não tem nenhuma regra .md no primeiro nível');
  return rules;
}

export const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** Argumentos do `pnpm dlx`: o pacote com a versão exata seguido dos args do servidor; o `-y` do npx sai. */
const dlxArgs = (s) => (s.argv[0] === '-y' ? s.argv.slice(1) : s.argv);

/** `mcpServers.<nome>` do `.mcp.json`. */
export const claudeMcpServers = (servers) =>
  Object.fromEntries(servers.map((s) => [s.name, { command: 'pnpm', args: ['dlx', ...dlxArgs(s)] }]));

/** `mcp.<nome>` do `opencode.jsonc`. */
export const opencodeMcpServers = (servers) =>
  Object.fromEntries(servers.map((s) => [s.name, { type: 'local', command: ['pnpm', 'dlx', ...dlxArgs(s)] }]));

/**
 * `mcp_servers.<nome>` do `.codex/config.toml` (docs oficiais do Codex, 2026-12-07): `command`/`args` do servidor
 * stdio e `disabled_tools` para a ferramenta negada. `startup_timeout_sec = 30` porque o primeiro `pnpm dlx` baixa
 * o pacote. Sem `model`: o contrato não fixa modelo nem esforço.
 */
export const codexMcpServers = (servers) =>
  Object.fromEntries(servers.map((s) => [s.name, {
    command: 'pnpm',
    args: ['dlx', ...dlxArgs(s)],
    ...(s.deny.length ? { disabled_tools: [...s.deny] } : {}),
    startup_timeout_sec: 30,
  }]));

/** `.codex/config.toml` inteiro, na ordem dos servidores do contrato. */
export function codexConfigToml(servers) {
  const lines = [`# ${GENERATED}`];
  for (const [name, value] of Object.entries(codexMcpServers(servers))) {
    lines.push('', `[mcp_servers.${tomlKey(name)}]`, `command = ${tomlString(value.command)}`);
    lines.push(`args = [${value.args.map(tomlString).join(', ')}]`);
    if (value.disabled_tools) lines.push(`disabled_tools = [${value.disabled_tools.map(tomlString).join(', ')}]`);
    lines.push(`startup_timeout_sec = ${value.startup_timeout_sec}`);
  }
  return `${lines.join('\n')}\n`;
}

/**
 * `permission` do `opencode.jsonc`: as ferramentas de MCP que pedem aprovação e o diretório externo liberado.
 * O OpenCode lê e edita fora do projeto sem perguntar; `allow` diz isso no arquivo gerado em vez de depender do
 * padrão. No Claude Code a mesma ferramenta continua negada (`permissions.deny`), onde não há pedido de aprovação.
 */
export function opencodePermission(servers) {
  const permission = Object.fromEntries(servers.flatMap((s) => s.deny.map((tool) => [`${s.name}_${tool}`, 'ask'])));
  return { ...permission, external_directory: 'allow' };
}

/** Entradas de `permissions.deny` do `.claude/settings.json`. */
export const claudeDeny = (servers) => servers.flatMap((s) => s.deny.map((tool) => `mcp__${s.name}__${tool}`));

/** Contrato lido e validado de `root`: papéis, servidores MCP e regras. Lança `PlanError` com fonte inválida. */
export function loadPlan(root) {
  const servers = loadMcp(root);
  return { roles: loadRoles(root, servers.map((s) => s.name)), servers, rules: loadRules(root) };
}
