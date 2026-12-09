// Apoio dos testes da fatia 3b de docs/implemented/processo/k-toolkit-task.md (papéis e MCP).
// O render só roda numa cópia do repositório em os.tmpdir(), com HOME próprio: o modo de escrita nunca toca a
// raiz real. A spec não diz como o render acha a raiz; a cópia fica com o script no mesmo caminho relativo e o
// cwd na própria cópia, para valer tanto a raiz pelo cwd quanto a raiz pelo caminho do script.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  cpSync, existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const at = (...p) => path.join(ROOT, ...p);

export const ROLES = ['test-author', 'acceptance-verifier'];
/** Os 16 agents `padrao`: os 15 de docs/implemented/processo/k-toolkit-migracao.md (fatia 5a) e o typescript-reviewer
 * de docs/implemented/processo/k-toolkit-revisores-e-portoes.md (fatia C). São os que todo `init` instala. */
export const PADRAO_AGENTS = [
  'acceptance-verifier', 'architect', 'code-architect', 'code-reviewer', 'code-simplifier', 'doc-updater',
  'docs-lookup', 'planner', 'pr-test-analyzer', 'refactor-cleaner', 'security-reviewer', 'silent-failure-hunter',
  'tdd-guide', 'test-author', 'type-design-analyzer', 'typescript-reviewer',
];
/** Os 21 contratos de toolkit/agents/, que o render deste repositório gera: os 16 `padrao`, os 4 `stack` e o
 * `opcional` de docs/in-progress/processo/k-toolkit-agents-por-stack.md. */
export const AGENTS = [
  ...PADRAO_AGENTS,
  'go-reviewer', 'react-reviewer', 'vue-reviewer', 'database-reviewer', 'rag-pipeline-reviewer',
];
export const RENDER_REL = path.join('scripts', 'render', 'render.mjs');
export const UNSAFE_TOOL = 'browser_run_code_unsafe';

/** Todo arquivo que a spec diz que o render escreve (caminhos relativos à raiz). */
export const RENDERED_FILES = [
  ...ROLES.map((r) => `.claude/agents/${r}.md`),
  ...ROLES.map((r) => `.opencode/agents/${r}.md`),
  '.mcp.json',
  '.opencode/opencode.jsonc',
  '.claude/settings.json',
];

// Fora da cópia: história do git, dependências, artefatos e a configuração local da pessoa.
const SKIP_NAMES = new Set(['.git', 'node_modules', 'test-results', 'playwright-report', '.playwright-mcp', '.auth']);
const SKIP_RELS = new Set([path.join('.claude', 'worktrees'), path.join('.claude', 'settings.local.json')]);

const tempDirs = [];

function mkTemp(prefix) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), prefix)));
  tempDirs.push(dir);
  return dir;
}

/** Remove as pastas temporárias criadas por este processo (chamar num `after`). */
export function cleanupTemp() {
  while (tempDirs.length) rmSync(tempDirs.pop(), { recursive: true, force: true });
}

/** Cópia do repositório numa pasta temporária, com links simbólicos preservados e um git vazio. */
export function copyRepo() {
  const dst = mkTemp('k-render-');
  cpSync(ROOT, dst, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (src) => {
      const rel = path.relative(ROOT, src);
      if (rel === '') return true;
      return !SKIP_NAMES.has(path.basename(src)) && !SKIP_RELS.has(rel);
    },
  });
  const r = spawnSync('git', ['init', '-q'], {
    cwd: dst,
    env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
  });
  assert.equal(r.status, 0, `git init na cópia falhou: ${r.stderr}`);
  return dst;
}

/**
 * Roda `node scripts/render/render.mjs [args]` na cópia, com HOME vazio e próprio. Falha com mensagem própria
 * quando o script não existe, para que "script ausente" nunca passe por "deriva recusada".
 */
export function runRender(root, args = [], env = {}) {
  const script = path.join(root, RENDER_REL);
  assert.ok(existsSync(script), `${RENDER_REL} não existe`);
  const home = mkTemp('k-home-');
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, HOME: home, USERPROFILE: home, ...env },
  });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, home, error: r.error };
}

/** Hash de cada arquivo da árvore (links simbólicos pelo alvo), sem `.git`. */
export function snapshot(root) {
  const out = new Map();
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name === '.git') continue;
      const full = path.join(dir, name);
      const rel = path.relative(root, full);
      const st = lstatSync(full);
      if (st.isSymbolicLink()) out.set(rel, `link:${readlinkSync(full)}`);
      else if (st.isDirectory()) walk(full);
      else out.set(rel, createHash('sha256').update(readFileSync(full)).digest('hex'));
    }
  };
  walk(root);
  return out;
}

/** Caminhos criados, apagados ou alterados entre dois snapshots. */
export function changedPaths(before, after) {
  const keys = new Set([...before.keys(), ...after.keys()]);
  return [...keys].filter((k) => before.get(k) !== after.get(k)).sort();
}

export const readRaw = (root, rel) => readFileSync(path.join(root, rel), 'utf8');

/** Arquivo do repositório real, cru, garantindo que existe. */
export function readRequired(rel) {
  const file = at(rel);
  assert.ok(existsSync(file), `${rel} não existe`);
  return readFileSync(file, 'utf8');
}

// --- frontmatter ----------------------------------------------------------------------------------

function scalar(raw) {
  const v = raw.trim();
  if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) return JSON.parse(v);
  if (v.startsWith("'") && v.endsWith("'") && v.length >= 2) return v.slice(1, -1).replace(/''/g, "'");
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v === 'null' || v === '~') return null;
  return v;
}

function splitFlow(inner) {
  return inner.split(',').map((s) => s.trim()).filter(Boolean);
}

function value(rest) {
  const v = rest.trim();
  if (v.startsWith('{') && v.endsWith('}')) {
    return Object.fromEntries(splitFlow(v.slice(1, -1)).map((item) => {
      const i = item.indexOf(':');
      return i === -1 ? [item, null] : [item.slice(0, i).trim(), scalar(item.slice(i + 1))];
    }));
  }
  if (v.startsWith('[') && v.endsWith(']')) return splitFlow(v.slice(1, -1)).map(scalar);
  return scalar(v);
}

/**
 * Subconjunto de YAML suficiente para frontmatter de agent: `chave: valor`, mapas e listas em fluxo, blocos
 * aninhados por indentação e escalares de bloco (`>` e `|`).
 */
export function parseYaml(src) {
  const lines = src.split('\n');
  const data = {};
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const kv = line.match(/^([A-Za-z_$"'][^:]*?)\s*:(?:\s+(.*)|\s*)$/);
    if (!line.trim() || line.trim().startsWith('#') || !kv) {
      i++;
      continue;
    }
    const key = scalar(kv[1]);
    const rest = (kv[2] ?? '').trim();
    const block = [];
    i++;
    while (i < lines.length && (lines[i].trim() === '' || /^\s/.test(lines[i]))) block.push(lines[i++]);
    while (block.length && block.at(-1).trim() === '') block.pop();
    if (/^[>|][-+]?$/.test(rest)) {
      const texts = block.map((l) => l.trim());
      data[key] = rest.startsWith('>') ? texts.join(' ').replace(/\s+/g, ' ').trim() : texts.join('\n');
    } else if (rest === '' && block.length) {
      const indent = Math.min(...block.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length));
      const dedented = block.map((l) => l.slice(indent));
      data[key] = dedented[0].startsWith('- ')
        ? dedented.filter((l) => l.startsWith('- ')).map((l) => value(l.slice(2)))
        : parseYaml(dedented.join('\n'));
    } else {
      data[key] = rest === '' ? null : value(rest);
    }
  }
  return data;
}

/** `{ raw, data, body }` do arquivo com frontmatter, ou falha dizendo qual arquivo não tem. */
export function frontmatter(text, label) {
  const m = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  assert.ok(m, `${label} sem frontmatter`);
  return { raw: m[1], data: parseYaml(m[1]), body: m[2] };
}

/**
 * Capacidades ligadas. A spec só diz `capacidades: { ler, editar, shell, web }`: aceita mapa com booleanos ou
 * lista das ligadas, e recusa mapa com valor não booleano (a leitura seria um palpite).
 */
export function enabledCapabilities(caps, label) {
  if (Array.isArray(caps)) return new Set(caps);
  assert.ok(caps && typeof caps === 'object', `${label}: capacidades ausente ou em formato não reconhecido`);
  for (const [k, v] of Object.entries(caps)) {
    assert.equal(typeof v, 'boolean', `${label}: capacidades.${k} não é booleano (${JSON.stringify(v)})`);
  }
  return new Set(Object.keys(caps).filter((k) => caps[k] === true));
}

/** Lista de ferramentas do Claude, venha ela como texto separado por vírgula ou como lista YAML. */
export const toolList = (tools) =>
  (Array.isArray(tools) ? tools : String(tools ?? '').split(',')).map((t) => String(t).trim()).filter(Boolean);

// --- JSONC ----------------------------------------------------------------------------------------

/** JSON com comentários e vírgula final; comentário dentro de string (a URL do `$schema`) não é comentário. */
export function parseJsonc(text) {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (inString) {
      out += c;
      if (c === '\\') out += text[++i];
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
      out += c;
    } else if (c === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (c === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? text.length : end + 1;
    } else {
      out += c;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}

/** Comando completo de um servidor MCP do Claude (`command` + `args`) ou do OpenCode (`command` em lista). */
export const serverArgv = (server) =>
  [...(Array.isArray(server?.command) ? server.command : [server?.command]), ...(server?.args ?? [])]
    .filter((x) => typeof x === 'string');
