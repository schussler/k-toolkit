// Apoio dos testes da fatia 4a de docs/implemented/processo/k-toolkit-instalador.md (instalador k-toolkit).
// O instalador roda sempre a partir de uma cópia do pacote em os.tmpdir() (com o node_modules real por link, para
// o jsonc-parser), sobre um projeto descartável próprio, com HOME, XDG_* e PATH falsos. No começo do PATH ficam
// stubs de `node`, `claude`, `opencode` e `pnpm`: as versões que o doctor lê vêm do teste, não da máquina de
// quem roda.
// O cwd do processo é uma pasta neutra, nem o alvo nem o pacote, para que só o `--target` diga onde escrever.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync,
  realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser';
import { ROOT, changedPaths, parseJsonc, snapshot } from '../adapters/helpers.mjs';

export { ROOT, changedPaths, parseJsonc, snapshot };

export const INSTALLER_REL = path.join('scripts', 'install', 'k-toolkit.mjs');
export const STACK_TRACE = /^\s+at .+:\d+:\d+\)?$/m;
export const MARK_BEGIN = '<!-- k-toolkit:begin -->';
export const MARK_END = '<!-- k-toolkit:end -->';
export const MANIFEST_REL = path.join('toolkit', 'manifest.json');
export const PENDING_REL = path.join('toolkit', 'manifest.pending.json');
export const UNSAFE_DENY = 'mcp__playwright__browser_run_code_unsafe';

// --- pastas temporárias ---------------------------------------------------------------------------------

const temps = [];

export function mkTemp(prefix) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), prefix)));
  temps.push(dir);
  return dir;
}

/** Remove as pastas temporárias criadas por este processo (chamar num `after`). */
export function cleanup() {
  while (temps.length) rmSync(temps.pop(), { recursive: true, force: true });
}

export function writeRel(root, rel, content) {
  const file = path.join(root, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}

export const readRel = (root, rel) => readFileSync(path.join(root, rel), 'utf8');
export const existsRel = (root, rel) => existsSync(path.join(root, rel));

/** true se há algo no caminho, inclusive um link quebrado. */
export function presentRel(root, rel) {
  try {
    lstatSync(path.join(root, rel));
    return true;
  } catch {
    return false;
  }
}

// --- pacote de origem -----------------------------------------------------------------------------------

const SKIP_NAMES = new Set(['.git', 'node_modules', 'test-results', 'playwright-report', '.playwright-mcp', '.auth']);
const SKIP_RELS = new Set([path.join('.claude', 'worktrees'), path.join('.claude', 'settings.local.json')]);

/** Cópia do repositório (o pacote), com os links preservados e o node_modules real ligado por link. */
export function makePackage() {
  const dst = mkTemp('k-pkg-');
  cpSync(ROOT, dst, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (src) => {
      const rel = path.relative(ROOT, src);
      if (rel === '') return true;
      return !SKIP_NAMES.has(path.basename(src)) && !SKIP_RELS.has(rel);
    },
  });
  symlinkSync(path.join(ROOT, 'node_modules'), path.join(dst, 'node_modules'));
  return dst;
}

export const readPkgJson = (pkg) => JSON.parse(readFileSync(path.join(pkg, 'package.json'), 'utf8'));

// --- ambiente falso -------------------------------------------------------------------------------------

function stub(bin, name, body) {
  const file = path.join(bin, name);
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, 0o755);
}

/**
 * HOME falso povoado com configuração global dos dois harnesses (que o instalador não lê para decidir nem
 * escreve), XDG_* e cache do npm dentro dele, e stubs no começo do PATH. `node` sem versão passa tudo ao Node
 * real; com versão, responde só ao `--version`. `pnpm: false` deixa o PATH mínimo (só os stubs e o Node real),
 * para provar que o doctor vê a ausência mesmo numa máquina que tem pnpm instalado.
 */
export function makeEnv({ node, claude = '2.1.3 (Claude Code)', opencode = '2.2.7', codex, pnpm = '11.10.0' } = {}) {
  const home = mkTemp('k-home-');
  writeRel(home, '.claude/settings.json', `${JSON.stringify({
    permissions: { deny: ['Bash(curl *)'] },
    advisorModel: 'opus',
  }, null, 2)}\n`);
  writeRel(home, '.claude/CLAUDE.md', '# Instruções globais de mentira\n');
  writeRel(home, '.claude/skills/skill-global/SKILL.md', '---\nname: skill-global\ndescription: global\n---\n');
  writeRel(home, '.config/opencode/opencode.json', `${JSON.stringify({
    $schema: 'https://opencode.ai/config.json',
    mcp: { global: { type: 'local', command: ['npx', '-y', 'servidor-global'] } },
  }, null, 2)}\n`);
  for (const d of ['.local/share', '.cache', '.local/state', '.npm']) mkdirSync(path.join(home, d), { recursive: true });

  const bin = mkTemp('k-bin-');
  stub(bin, 'claude', `echo "${claude}"`);
  // O opencode real grava um log no diretório de dados XDG a cada chamada, até no `--version` (visto no 2.2.7
  // em 2026-12-07); o stub faz o mesmo, para o teste de contenção ver essa escrita.
  stub(bin, 'opencode', `d="\${XDG_DATA_HOME:-$HOME/.local/share}/opencode/log"; mkdir -p "$d" && echo chamada >> "$d/opencode.log"\necho "${opencode}"`);
  // Só existe com a opção: as suítes anteriores não ganham um Codex de mentira no PATH sem pedir.
  if (codex !== undefined) stub(bin, 'codex', `echo "${codex}"`);
  stub(bin, 'node', node
    ? `if [ "$1" = "--version" ] || [ "$1" = "-v" ]; then echo "${node}"; exit 0; fi\nexec "${process.execPath}" "$@"`
    : `exec "${process.execPath}" "$@"`);
  if (pnpm !== false) stub(bin, 'pnpm', `echo "${pnpm}"`);

  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: path.join(home, '.config'),
    XDG_DATA_HOME: path.join(home, '.local', 'share'),
    XDG_CACHE_HOME: path.join(home, '.cache'),
    XDG_STATE_HOME: path.join(home, '.local', 'state'),
    npm_config_cache: path.join(home, '.npm'),
    // Sem pnpm, o PATH fica mínimo: o pnpm real da máquina não pode responder no lugar do que o teste quer ausente.
    PATH: [bin, path.dirname(process.execPath), pnpm === false ? null : process.env.PATH]
      .filter((p) => p !== null && p !== undefined).join(path.delimiter),
  };
  delete env.K_TOOLKIT_FAIL_AFTER;
  delete env.CLAUDE_PROJECT_DIR;
  return { home, bin, env };
}

/** Saída de `<stub> --version` com o PATH do ambiente: confere o fixture antes de culpar o instalador. */
export function stubVersion(envBundle, name) {
  const r = spawnSync(name, ['--version'], { env: envBundle.env, encoding: 'utf8' });
  return `${r.stdout ?? ''}`.trim();
}

// --- projeto descartável --------------------------------------------------------------------------------

/**
 * Projeto descartável em `<pasta temporária>/projeto`, com um arquivo vizinho fora do alvo e um git vazio
 * (o `docs-check` usa `git ls-files`). `files` acrescenta arquivos do projeto antes de qualquer comando.
 */
export function makeProject(files = {}) {
  const parent = mkTemp('k-alvo-');
  const root = path.join(parent, 'projeto');
  mkdirSync(root);
  writeFileSync(path.join(parent, 'vizinho.txt'), 'arquivo vizinho do alvo\n');
  writeRel(root, 'package.json', `${JSON.stringify({ name: 'projeto-descartavel', version: '1.0.0', private: true }, null, 2)}\n`);
  writeRel(root, 'README.md', '# Projeto descartável\n\nUm projeto qualquer, de antes do K Toolkit.\n');
  for (const [rel, content] of Object.entries(files)) writeRel(root, rel, content);
  gitInit(root);
  return root;
}

function gitInit(root) {
  const r = spawnSync('git', ['init', '-q'], {
    cwd: root,
    env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, `git init falhou: ${r.stderr}`);
}

/** Cópia de um projeto (já instalado ou não) numa pasta temporária nova, com o mesmo vizinho. */
export function cloneProject(root) {
  const parent = mkTemp('k-alvo-');
  const dst = path.join(parent, 'projeto');
  cpSync(root, dst, { recursive: true, verbatimSymlinks: true });
  writeFileSync(path.join(parent, 'vizinho.txt'), 'arquivo vizinho do alvo\n');
  return dst;
}

// --- rodar o instalador ---------------------------------------------------------------------------------

let neutral;
const neutralCwd = () => (neutral && existsSync(neutral) ? neutral : (neutral = mkTemp('k-cwd-')));

/**
 * `node <pacote>/scripts/install/k-toolkit.mjs <args>`, com a entrada dada (fechada por padrão). Falha com
 * mensagem própria quando o script não existe, para que "script ausente" nunca passe por recusa.
 */
export function run(pkg, args, { input = '', env, cwd, extraEnv = {} } = {}) {
  const script = path.join(pkg, INSTALLER_REL);
  assert.ok(existsSync(script), `${INSTALLER_REL} não existe no pacote`);
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd: cwd ?? neutralCwd(),
    input,
    encoding: 'utf8',
    env: { ...(env ?? makeEnv().env), ...extraEnv },
    timeout: 120_000,
  });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, stdout: r.stdout ?? '', error: r.error };
}

/** Atalho: `k(cmd, target, ['--yes'], { input })` com pacote e ambiente fixos. */
export function installer(pkg, envBundle) {
  return (cmd, target, extra = [], opts = {}) =>
    run(pkg, [cmd, '--target', target, ...extra], { env: envBundle.env, ...opts });
}

export function assertExit(r, code, label) {
  assert.notEqual(r.status, null, `${label}: o processo não terminou (${r.error})`);
  assert.equal(r.status, code, `${label}: saiu com ${r.status}, esperado ${code}\n${r.out}`);
  assert.doesNotMatch(r.out, STACK_TRACE, `${label}: a saída tem stack trace\n${r.out}`);
}

// --- manifesto e posse ----------------------------------------------------------------------------------

export function readManifest(root) {
  const file = path.join(root, MANIFEST_REL);
  assert.ok(existsSync(file), `${MANIFEST_REL} não existe no alvo`);
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function writeManifest(root, manifest) {
  writeFileSync(path.join(root, MANIFEST_REL), `${JSON.stringify(manifest, null, 2)}\n`);
}

/** JSON canônico da spec: chaves ordenadas, sem espaço. */
export function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

const digest = (data) => createHash('sha256').update(data).digest();

/** A spec diz "sha256" sem dizer a codificação: aceita hex, base64 e os prefixos usuais. */
export function hashMatches(stored, data) {
  const d = digest(data);
  const hex = d.toString('hex');
  const b64 = d.toString('base64');
  return [hex, b64, `sha256:${hex}`, `sha256-${b64}`].includes(stored);
}

/** Hash de `data` na mesma codificação de `like` (um sha256 que o instalador gravou). */
export function hashLike(like, data) {
  const d = digest(data);
  const hex = d.toString('hex');
  const b64 = d.toString('base64');
  if (like === hex || /^[0-9a-f]{64}$/.test(like)) return hex;
  if (like.startsWith('sha256:')) return `sha256:${hex}`;
  if (like.startsWith('sha256-')) return `sha256-${b64}`;
  return b64;
}

export const sha256Hex = (data) => digest(data).toString('hex');

export const itemPath = (item) => item.caminho ?? item.arquivo;

export function getAt(obj, keys) {
  let cur = obj;
  for (const k of keys) {
    if (cur === null || typeof cur !== 'object' || !(k in cur)) return undefined;
    cur = cur[k];
  }
  return cur;
}

export const readConfig = (root, rel) => (rel.endsWith('.toml')
  ? getStaticTOMLValue(parseTOML(readRel(root, rel)))
  : parseJsonc(readRel(root, rel)));

/** Por que o item do manifesto não confere com o disco, ou null se confere. */
export function itemMismatch(root, item) {
  const rel = itemPath(item);
  if (typeof rel !== 'string') return `item sem caminho: ${JSON.stringify(item)}`;
  const file = path.join(root, rel);
  switch (item.tipo) {
    case 'arquivo': {
      if (!existsSync(file) || !lstatSync(file).isFile()) return `${rel}: arquivo ausente`;
      return hashMatches(item.sha256, readFileSync(file)) ? null : `${rel}: sha256 diferente`;
    }
    case 'link': {
      if (!presentRel(root, rel) || !lstatSync(file).isSymbolicLink()) return `${rel}: não é link`;
      return readlinkSync(file) === item.alvo ? null : `${rel}: alvo ${readlinkSync(file)} ≠ ${item.alvo}`;
    }
    case 'chave': {
      if (!existsSync(file)) return `${rel}: arquivo de configuração ausente`;
      const value = getAt(readConfig(root, rel), item.chave);
      if ('entrada' in item) {
        const key = canonical(item.entrada);
        if (!Array.isArray(value) || !value.some((x) => canonical(x) === key)) return `${rel} ${item.chave}: entrada ausente`;
        return hashMatches(item.sha256, key) ? null : `${rel} ${item.chave}: sha256 da entrada diferente`;
      }
      if (value === undefined) return `${rel} ${item.chave}: chave ausente`;
      return hashMatches(item.sha256, canonical(value)) ? null : `${rel} ${item.chave}: sha256 do valor diferente`;
    }
    case 'bloco': {
      if (!existsSync(file)) return `${rel}: ausente`;
      const text = readFileSync(file, 'utf8');
      return text.includes(MARK_BEGIN) && text.includes(MARK_END) ? null : `${rel}: sem os marcadores do bloco`;
    }
    default:
      return `tipo desconhecido: ${JSON.stringify(item)}`;
  }
}

export function assertItemsConfirmed(root, items, label) {
  assert.ok(Array.isArray(items), `${label}: itens não é uma lista`);
  const bad = items.map((i) => itemMismatch(root, i)).filter(Boolean);
  assert.deepEqual(bad, [], `${label}: itens registrados que não conferem com o disco`);
}

/** Itens do manifesto ordenados pela forma canônica, para comparar dois manifestos sem depender da ordem. */
export const sortedItems = (items) => items.map(canonical).sort();

// --- conteúdo do projeto --------------------------------------------------------------------------------

/**
 * Cada valor do projeto continua lá: chaves de objeto com o mesmo valor, elementos de lista presentes e na
 * mesma ordem relativa (o instalador acrescenta elementos; não mexe nos do projeto).
 */
export function assertContains(orig, now, where = '$') {
  if (Array.isArray(orig)) {
    assert.ok(Array.isArray(now), `${where}: deixou de ser lista`);
    let idx = -1;
    for (const el of orig) {
      const key = canonical(el);
      const found = now.findIndex((x, i) => i > idx && canonical(x) === key);
      assert.ok(found !== -1, `${where}: o elemento ${key} do projeto sumiu, mudou ou trocou de ordem`);
      idx = found;
    }
  } else if (orig && typeof orig === 'object') {
    assert.ok(now && typeof now === 'object' && !Array.isArray(now), `${where}: deixou de ser objeto`);
    for (const key of Object.keys(orig)) {
      assert.ok(key in now, `${where}.${key}: sumiu`);
      assertContains(orig[key], now[key], `${where}.${key}`);
    }
  } else {
    assert.deepEqual(now, orig, `${where}: o valor do projeto mudou`);
  }
}

/**
 * Tira objetos e listas que ficaram vazios. A spec não diz se o remove apaga o contêiner vazio que sobra de
 * uma chave removida; as fixtures do projeto não têm contêiner vazio, então a comparação não perde nada.
 */
export function pruneEmpty(v) {
  if (Array.isArray(v)) return v.map(pruneEmpty);
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      const p = pruneEmpty(x);
      const empty = p && typeof p === 'object' && (Array.isArray(p) ? p.length === 0 : Object.keys(p).length === 0);
      if (!empty) out[k] = p;
    }
    return out;
  }
  return v;
}

// --- payload --------------------------------------------------------------------------------------------

export const catalog = () => JSON.parse(readFileSync(path.join(ROOT, 'toolkit', 'catalog.json'), 'utf8'));
export const padraoSkills = () => catalog().filter((i) => i.tipo === 'skill' && i.estado === 'padrao').map((i) => i.id);
export const stackSkills = () => catalog().filter((i) => i.tipo === 'skill' && i.estado === 'stack').map((i) => i.id);
export const ruleFiles = () => readdirSync(path.join(ROOT, 'toolkit', 'rules')).filter((f) => f.endsWith('.md')).sort();

/** Arquivos (relativos a `base`) sob `base/rel`, recursivo, sem seguir link. */
export function filesUnder(base, rel) {
  const out = [];
  const walk = (r) => {
    for (const name of readdirSync(path.join(base, r))) {
      const child = path.join(r, name);
      const st = lstatSync(path.join(base, child));
      if (st.isDirectory()) walk(child);
      else out.push(child);
    }
  };
  walk(rel);
  return out.sort();
}

/** Cada arquivo de `rel` no repositório existe no alvo com os mesmos bytes. */
export function assertSameTree(target, rel, source = ROOT) {
  const files = filesUnder(source, rel);
  assert.ok(files.length > 0, `${rel} vazio na origem`);
  for (const f of files) {
    assert.ok(existsSync(path.join(target, f)), `${f} não foi instalado`);
    assert.ok(readFileSync(path.join(target, f)).equals(readFileSync(path.join(source, f))), `${f} difere da origem`);
  }
}

/** Snapshot de `dir` sem a subpasta `projeto/` (o alvo): o que fica ao lado do alvo. */
export function snapshotBeside(parent) {
  const snap = snapshot(parent);
  for (const k of [...snap.keys()]) if (k === 'projeto' || k.startsWith(`projeto${path.sep}`)) snap.delete(k);
  return snap;
}

/** Diretórios sob `root` (sem seguir link, sem .git): o `snapshot` só vê arquivos e não pega um mkdir. */
export function treeDirs(root) {
  const out = [];
  const walk = (rel) => {
    for (const name of readdirSync(path.join(root, rel))) {
      if (name === '.git') continue;
      const child = path.join(rel, name);
      if (lstatSync(path.join(root, child)).isDirectory()) {
        out.push(child);
        walk(child);
      }
    }
  };
  walk('');
  return out.sort();
}
