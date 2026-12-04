#!/usr/bin/env node
// CLI local do harness k0d3r: instala e atualiza o conjunto gerenciado num projeto, com manifesto de release e de
// instalação, merge de três vias, backup e rollback. Só módulos `node:*`, sem dependências.
// Uso: node scripts/k0d3r/k0d3r.mjs <release|install|update|status|resolve|rollback> [opções]
// O contrato (arquivos gerenciados, regras por arquivo, códigos de saída) está em
// docs/implemented/processo/harness-mult-runtime-atualizavel.md, seção "CLI local `k0d3r`".
// Ganchos de teste, lidos só se definidos: K0D3R_FAIL_AFTER_WRITES=<n> (lança erro) e
// K0D3R_CRASH_AFTER_WRITES=<n> (encerra com 137 sem limpeza) depois da n-ésima gravação ou remoção.

import { createHash, randomBytes } from 'node:crypto';
import {
  closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync,
  renameSync, rmSync, rmdirSync, statSync, unlinkSync, writeSync,
} from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { merge3 } from './merge3.mjs';

const STATE_DIR = '.k0d3r';
const MANIFEST = `${STATE_DIR}/install.json`;
const RELEASE = 'harness/release.json';
const SECTION_HEADING = '## Contrato do harness';
const SECTION_FILE = 'CLAUDE.md';
const SKILL_DIR = '.agents/skills/k0d3r-task';
const EXTRA_FILES = ['AGENTS.md', 'scripts/harness/harness-contract.mjs', 'scripts/harness/routing-policy.mjs', 'scripts/harness/codex-roles.mjs', 'scripts/harness/shell-rules.mjs', 'scripts/harness/codex-guard.mjs'];
const GITIGNORE = `${STATE_DIR}/.gitignore`;
const GITIGNORE_BODY = 'backups/\nconflicts/\n';
const SEMVER = /^\d+\.\d+\.\d+$/;
// O nome do pacote vai para o terminal no `status`: só caracteres de nome, nenhum de controle.
const PACKAGE_NAME = /^[a-z0-9][a-z0-9._-]*$/;
const OPERATIONS = ['install', 'update', 'resolve'];
const JOURNAL_STATES = ['in-progress', 'complete', 'rolled-back'];
const SCRIPT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Erro com código de saída: a CLI responde com a mensagem em vez de despejar um stack trace. */
class Fail extends Error {
  constructor(message, code = 1) {
    super(message);
    this.code = code;
  }
}

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
// Toda saída passa por aqui: um caminho ou campo plantado num manifesto, journal ou pacote não manda sequência de
// escape ao terminal (apagar linha, mover o cursor) para esconder uma linha do plano. A quebra de linha fica.
const CONTROL_CHARS = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g;
const printable = (text) => String(text).replace(CONTROL_CHARS, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const out = (line = '') => process.stdout.write(`${printable(line)}\n`);
const err = (line) => process.stderr.write(`${printable(line)}\n`);
const cmpPath = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// --- caminhos e arquivos ---------------------------------------------------------------------------------

// Lista de permitidos, não de proibidos: um pacote, um manifesto ou um journal plantado não alcança hooks do git,
// settings do Claude nem CI. Exceção consciente: `.codex/hooks.json` e `scripts/harness/shell-rules.mjs` são código que
// os guards executam a cada comando de shell; o `update` os mostra no plano e mescla, mas um pacote confiável é premissa.
// A comparação ignora caixa porque o FS do macOS e do Windows também ignora (`.GIT` é `.git`).
// `.codex/` entra só por nome: o `hooks.json` e um `.toml` direto em `agents/`. O `config.toml` guarda modelo, aprovação e
// sandbox da pessoa, então nenhuma regra por diretório o alcança.
const MANAGED_FILES = new Set(['agents.md', 'claude.md', '.codex/hooks.json']);
const CODEX_ROLE_FILE = /^\.codex\/agents\/[^/.][^/]*\.toml$/;
const MANAGED_DIRS = ['harness/', '.agents/skills/k0d3r-task/', 'scripts/harness/', '.claude/commands/', '.claude/rules/'];
const FORBIDDEN_SEGMENTS = new Set(['.git', STATE_DIR]);
const CONFLICT_SUFFIX = /\.(incoming|merge)$/;

function isManagedPath(p) {
  const low = p.toLowerCase();
  if (low.split('/').some((s) => FORBIDDEN_SEGMENTS.has(s))) return false;
  return MANAGED_FILES.has(low) || CODEX_ROLE_FILE.test(low) || MANAGED_DIRS.some((d) => low.startsWith(d) && low.length > d.length);
}

/** O estado que a própria CLI grava: manifesto, `.gitignore`, base e conflitos de um caminho gerenciado. */
function isStatePath(p) {
  if (p === MANIFEST || p === GITIGNORE) return true;
  const base = `${STATE_DIR}/base/`;
  const conflicts = `${STATE_DIR}/conflicts/`;
  if (p.startsWith(base)) return isManagedPath(p.slice(base.length));
  if (p.startsWith(conflicts)) return CONFLICT_SUFFIX.test(p) && isManagedPath(p.slice(conflicts.length).replace(CONFLICT_SUFFIX, ''));
  return false;
}

/**
 * Valida o conjunto de caminhos de um manifesto ou release. Como a lista de permitidos ignora caixa e o FS do macOS
 * também, `claude.md` e `CLAUDE.md` são o mesmo arquivo: dois caminhos que só diferem na caixa, ou uma variação de
 * caixa do arquivo da seção, fariam um item apagar ou sobrescrever o outro.
 */
const foldPath = (p) => p.normalize('NFC').toLowerCase();

function assertPathSet(entries, fail) {
  const seen = new Map();
  for (const { path: p, kind } of entries) {
    const low = foldPath(p);
    if (seen.has(low)) throw fail(`caminhos que só diferem na caixa ou na forma Unicode: ${seen.get(low)} e ${p}`);
    seen.set(low, p);
    const isSection = low === SECTION_FILE.toLowerCase();
    if (isSection && (p !== SECTION_FILE || kind !== 'section')) throw fail(`${p}: o ${SECTION_FILE} só entra como seção, com essa grafia`);
    if (!isSection && kind === 'section') throw fail(`${p}: só o ${SECTION_FILE} é do tipo section`);
  }
}

/** Valida um caminho vindo de pacote, manifesto ou journal: relativo, normalizado e dentro do conjunto permitido. */
function safeRel(p, { allowState = false } = {}) {
  if (typeof p !== 'string' || p === '' || p.includes('\\') || /[\u0000-\u001f\u007f-\u009f]/.test(p) || path.posix.isAbsolute(p)) return false;
  if (path.posix.normalize(p) !== p || p.split('/').includes('..') || p === '.') return false;
  if (isManagedPath(p)) return true;
  // O journal também lista o estado da CLI, que o manifesto e o pacote não podem listar.
  return allowState && isStatePath(p);
}

function readIfFile(abs) {
  let st;
  try {
    st = lstatSync(abs);
  } catch {
    return null;
  }
  if (st.isSymbolicLink()) throw new Fail(`caminho com link simbólico: ${abs}`);
  if (!st.isFile()) throw new Fail(`não é um arquivo regular: ${abs}`);
  return readFileSync(abs);
}

function walkFiles(root, dir) {
  const abs = path.join(root, dir);
  if (!existsSync(abs)) return [];
  const found = [];
  for (const e of readdirSync(abs, { withFileTypes: true })) {
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) found.push(...walkFiles(root, rel));
    else if (e.isFile()) found.push(rel);
  }
  return found;
}

/** Cada componente existente do caminho, dentro da raiz, não pode ser link simbólico. */
function assertNoSymlinks(root, rel) {
  let cur = root;
  for (const part of rel.split('/')) {
    cur = path.join(cur, part);
    let st;
    try {
      st = lstatSync(cur);
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return;
      throw new Fail(`${rel}: não foi possível conferir o caminho (${e.code ?? e.message})`);
    }
    if (st.isSymbolicLink()) throw new Fail(`caminho com link simbólico: ${rel}`);
  }
}

// --- a seção do CLAUDE.md ----------------------------------------------------------------------------------

// Fim de linha: a CLI compara e faz merge em LF e grava no estilo do arquivo local. Só um arquivo inteiro em CRLF
// conta como CRLF; um arquivo misto é tratado como está, byte a byte.
const isCrlf = (text) => text.includes('\r\n') && !/(^|[^\r])\n/.test(text);
const toLf = (text) => text.replace(/\r\n/g, '\n');
const toCrlf = (text) => text.replace(/\r?\n/g, '\r\n');
const bare = (line) => line.replace(/\r$/, '');

function sectionBounds(lines) {
  const start = lines.findIndex((l) => bare(l) === SECTION_HEADING);
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && bare(l).startsWith('## '));
  if (end < 0) end = lines.length;
  return { start, end };
}

/** Texto da seção em LF: do título até a linha anterior ao próximo `## `, com as quebras finais reduzidas a uma. */
function extractSection(text) {
  const lines = text.split('\n');
  const b = sectionBounds(lines);
  if (!b) return null;
  return `${lines.slice(b.start, b.end).map(bare).join('\n').replace(/\n+$/, '')}\n`;
}

/** Devolve o arquivo inteiro com a seção trocada (ou anexada), no fim de linha do arquivo, sem mexer nas outras linhas. */
function writeSection(fileText, section) {
  if (fileText === null) return `# CLAUDE.md\n\n${section}`;
  const crlf = isCrlf(fileText);
  const nl = crlf ? '\r\n' : '\n';
  const lines = fileText.split('\n');
  const b = sectionBounds(lines);
  if (!b) {
    let base = fileText.endsWith('\n') ? fileText : `${fileText}${nl}`;
    if (!base.endsWith(nl + nl)) base += nl;
    return `${base}${crlf ? toCrlf(section) : section}`;
  }
  const sectionLines = section.replace(/\n+$/, '').split('\n').map((l) => (crlf ? `${l}\r` : l));
  const region = lines.slice(b.start, b.end);
  let tail = 0;
  while (tail < region.length - 1 && bare(region[region.length - 1 - tail]) === '') tail++;
  // As linhas em branco do fim da região ficam como estavam: a última, quando a seção fecha o arquivo, é o vazio
  // depois do `\n` final, e trocá-la por `\r` deixaria um `\r` solto no fim de um arquivo CRLF.
  return [...lines.slice(0, b.start), ...sectionLines, ...region.slice(region.length - tail), ...lines.slice(b.end)].join('\n');
}

// --- o pacote --------------------------------------------------------------------------------------------

function readJsonFile(abs, what) {
  let text;
  try {
    text = readFileSync(abs, 'utf8');
  } catch {
    throw new Fail(`${what}: arquivo ausente`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Fail(`${what}: JSON ilegível`);
  }
}

/** Conjunto gerenciado derivado do pacote, sem os checksums: [{ path, kind, heading? }]. */
function deriveSet(source) {
  const files = new Set();
  for (const f of walkFiles(source, 'harness')) if (f !== RELEASE) files.add(f);
  for (const f of walkFiles(source, SKILL_DIR)) files.add(f);
  for (const f of EXTRA_FILES) if (existsSync(path.join(source, f))) files.add(f);
  const adapters = [];
  const dir = path.join(source, 'harness/adapters');
  const names = existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.json')).sort() : [];
  for (const n of names) {
    const m = readJsonFile(path.join(dir, n), `harness/adapters/${n}`);
    adapters.push(m.adapter);
    const refs = [m.entry?.file];
    for (const g of Object.values(m.coverage ?? {})) for (const c of Object.values(g)) for (const e of [c?.evidence].flat()) refs.push(e?.file);
    for (const r of refs) {
      if (!safeRel(r)) throw new Fail(`harness/adapters/${n}: caminho inseguro ou ausente em entry/evidence: ${r}`);
      files.add(r);
    }
  }
  files.delete(SECTION_FILE);
  const set = [...files].sort(cmpPath).map((p) => ({ path: p, kind: 'file' }));
  set.push({ path: SECTION_FILE, kind: 'section', heading: SECTION_HEADING });
  set.sort((a, b) => cmpPath(a.path, b.path));
  return { set, adapters };
}

/** Conteúdo do pacote para um item: bytes de arquivo, ou o texto da seção. Null se não existe. */
function sourceContent(source, entry) {
  const abs = path.join(source, entry.path);
  if (!existsSync(abs)) return null;
  const buf = readIfFile(abs);
  if (entry.kind === 'file') return buf;
  const section = extractSection(buf.toString('latin1'));
  return section === null ? null : Buffer.from(section, 'latin1');
}

function buildRelease(source, previous) {
  const { set, adapters } = deriveSet(source);
  const core = readJsonFile(path.join(source, 'harness/core/contract.json'), 'harness/core/contract.json');
  const files = set.map((e) => {
    const content = sourceContent(source, e);
    if (content === null) throw new Fail(`${e.path}: arquivo ausente no pacote (ou sem a seção ${SECTION_HEADING})`);
    return e.kind === 'file'
      ? { path: e.path, kind: 'file', sha256: sha(content) }
      : { path: e.path, kind: 'section', heading: e.heading, sha256: sha(content) };
  });
  const keep = (v) => (typeof v === 'string' && SEMVER.test(v) ? v : '0.1.0');
  const version = keep(previous?.version);
  return {
    name: 'k0d3r-harness',
    version,
    contractVersion: core.contractVersion,
    compatibleFrom: previous && typeof previous.compatibleFrom === 'string' && SEMVER.test(previous.compatibleFrom) ? previous.compatibleFrom : version,
    requires: { node: '>=20' },
    adapters,
    files,
  };
}

const serialize = (obj) => `${JSON.stringify(obj, null, 2)}\n`;

/** Cópia com as chaves de todos os objetos em ordem alfabética: o manifesto de instalação é estável byte a byte. */
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort(cmpPath).map((k) => [k, sortKeys(v[k])]));
  return v;
}

function readPreviousRelease(source) {
  const abs = path.join(source, RELEASE);
  if (!existsSync(abs)) return null;
  try {
    return JSON.parse(readFileSync(abs, 'utf8'));
  } catch {
    // Assumir "sem release anterior" faria a versão voltar a 0.1.0 e apagaria a barreira de compatibilidade.
    throw new Fail(`${RELEASE}: JSON ilegível; corrija o arquivo (ou apague-o para recomeçar a versão em 0.1.0)`);
  }
}

function cmdRelease(opts) {
  const source = opts.source;
  const next = buildRelease(source, readPreviousRelease(source));
  const text = serialize(next);
  const abs = path.join(source, RELEASE);
  if (!opts.check) {
    mkdirSync(path.dirname(abs), { recursive: true });
    writeAtomic(abs, Buffer.from(text));
    out(`release: ${next.files.length} arquivo(s) gerenciado(s), versão ${next.version}`);
    return 0;
  }
  const prev = readPreviousRelease(source);
  if (!prev) throw new Fail(`${RELEASE}: ausente ou ilegível; rode release`);
  if (serialize(prev) === text) {
    out(`release --check: ok (versão ${next.version})`);
    return 0;
  }
  const old = new Map((prev.files ?? []).map((f) => [f.path, f.sha256]));
  const stale = [];
  for (const f of next.files) {
    if (!old.has(f.path)) stale.push(`${f.path}: acrescentado ao conjunto gerenciado`);
    else if (old.get(f.path) !== f.sha256) stale.push(`${f.path}: conteúdo mudou depois do release`);
    old.delete(f.path);
  }
  for (const p of old.keys()) stale.push(`${p}: saiu do conjunto gerenciado`);
  if (!stale.length) stale.push(`${RELEASE}: campos fora de data (versão, contrato ou adaptadores)`);
  throw new Fail(`${RELEASE} desatualizado:\n${stale.map((s) => `  ${s}`).join('\n')}`);
}

/** Lê o release.json do pacote e confere a integridade antes de qualquer escrita. */
function loadPackage(source) {
  const rel = readJsonFile(path.join(source, RELEASE), RELEASE);
  const bad = (msg) => new Fail(`pacote corrompido ou release.json desatualizado: ${msg}`);
  if (typeof rel !== 'object' || rel === null || !SEMVER.test(rel.version ?? '') || !SEMVER.test(rel.compatibleFrom ?? '')
    || !Array.isArray(rel.files) || !Array.isArray(rel.adapters) || !Number.isInteger(rel.contractVersion) || !PACKAGE_NAME.test(rel.name ?? '')
    || !rel.adapters.every((a) => typeof a === 'string' && PACKAGE_NAME.test(a))) {
    throw bad(`${RELEASE} com formato inválido`);
  }
  const seenPaths = new Set();
  for (const f of rel.files) {
    if (!f || !safeRel(f.path)) throw bad(`caminho inseguro: ${f?.path}`);
    if (!['file', 'section'].includes(f.kind) || typeof f.sha256 !== 'string') throw bad(`item inválido: ${f.path}`);
    if (seenPaths.has(f.path)) throw bad(`${f.path} aparece mais de uma vez no release.json`);
    seenPaths.add(f.path);
  }
  const match = /^>=(\d+)$/.exec(rel.requires?.node ?? '');
  if (!match) throw bad('requires.node inválido');
  const { set } = deriveSet(source);
  // kind e heading vêm do conjunto derivado do próprio pacote: um release.json não decide como o arquivo é aplicado.
  for (const f of rel.files) {
    const e = set.find((x) => x.path === f.path);
    if (e && (f.kind !== e.kind || (e.kind === 'section' && f.heading !== e.heading))) {
      throw bad(`${f.path}: kind ou heading diferem do conjunto gerenciado (${e.kind}${e.heading ? ` '${e.heading}'` : ''})`);
    }
  }
  assertPathSet(rel.files, bad);
  const contents = new Map();
  for (const f of rel.files) {
    const content = sourceContent(source, f);
    if (content === null) throw bad(`${f.path} ausente no pacote`);
    if (sha(content) !== f.sha256) throw bad(`${f.path} foi alterado depois do release`);
    contents.set(f.path, content);
  }
  const listed = new Set(rel.files.map((f) => f.path));
  for (const e of set) if (!listed.has(e.path)) throw bad(`${e.path} é gerenciado mas não consta no release.json`);
  const derived = new Set(set.map((e) => e.path));
  for (const p of listed) if (!derived.has(p)) throw bad(`${p} consta no release.json mas não é gerenciado`);
  if (Number(process.versions.node.split('.')[0]) < Number(match[1])) {
    throw new Fail(`Node ${process.versions.node} é mais antigo que o exigido pelo pacote (${rel.requires.node})`);
  }
  return { release: rel, contents };
}

// --- estado da instalação -------------------------------------------------------------------------------

function readManifest(root) {
  const abs = path.join(root, MANIFEST);
  if (!existsSync(abs)) return null;
  let m;
  try {
    m = JSON.parse(readFileSync(abs, 'utf8'));
  } catch {
    throw new Fail(`${MANIFEST}: JSON ilegível`);
  }
  if (!m || m.manifestVersion !== 1 || typeof m.files !== 'object' || m.files === null || !m.package || !SEMVER.test(m.package.version ?? '')) {
    throw new Fail(`${MANIFEST}: formato inválido`);
  }
  if (m.target !== 'local') throw new Fail(`${MANIFEST}: alvo '${m.target}' não é 'local'; local e OpenBot não se misturam sem declaração explícita`);
  for (const [p, entry] of Object.entries(m.files)) {
    if (!safeRel(p)) throw new Fail(`${MANIFEST}: caminho inseguro: ${p}`);
    const okBase = entry?.base === undefined || (typeof entry.base === 'string' && /^[0-9a-f]{64}$/.test(entry.base));
    if (!entry || typeof entry !== 'object' || !['file', 'section'].includes(entry.kind) || !okBase) {
      throw new Fail(`${MANIFEST}: entrada inválida para ${p} (kind deve ser file ou section; base, um sha256)`);
    }
  }
  assertPathSet(Object.entries(m.files).map(([p, e]) => ({ path: p, kind: e.kind })), (msg) => new Fail(`${MANIFEST}: ${msg}`));
  if (typeof m.package.name !== 'string' || !PACKAGE_NAME.test(m.package.name)) throw new Fail(`${MANIFEST}: nome de pacote inválido`);
  if (!Number.isInteger(m.package.contractVersion)) throw new Fail(`${MANIFEST}: contractVersion inválido`);
  if (!Array.isArray(m.adapters ?? []) || !(m.adapters ?? []).every((a) => typeof a === 'string' && PACKAGE_NAME.test(a))) throw new Fail(`${MANIFEST}: adapters inválidos`);
  return m;
}

/**
 * O rollback não usa o manifesto, e um manifesto ilegível pode ser justamente o que ele vai desfazer. Por isso
 * aqui só se recusa o manifesto legível que lista um caminho fora do conjunto gerenciado (plantado).
 */
function assertManifestPathsSafe(root) {
  let m;
  try {
    m = JSON.parse(readFileSync(path.join(root, MANIFEST), 'utf8'));
  } catch {
    return;
  }
  const files = m && typeof m.files === 'object' && m.files !== null ? Object.keys(m.files) : [];
  for (const p of files) if (!safeRel(p)) throw new Fail(`${MANIFEST}: caminho inseguro: ${p}`);
}

const backupsDir = (root) => path.join(root, STATE_DIR, 'backups');

/**
 * Nenhum componente do estado pode ser link simbólico, em qualquer profundidade: o backup (`files/`, `discarded/`),
 * a base e os conflitos seriam lidos e gravados no destino do link, fora da raiz. Vale para todo comando que toca o
 * projeto, inclusive o `status`, que lê os journals, e roda de novo logo antes de gravar, depois da confirmação.
 */
function assertStateNotLinked(root) {
  const walk = (rel) => {
    let st;
    try {
      st = lstatSync(path.join(root, rel));
    } catch (e) {
      if (e.code === 'ENOENT') return;
      throw new Fail(`${rel}: não foi possível ler o estado da CLI (${e.code ?? e.message})`);
    }
    if (st.isSymbolicLink()) throw new Fail(`caminho com link simbólico: ${rel}; o estado da CLI precisa ficar dentro do projeto`);
    if (st.isFile()) return;
    if (!st.isDirectory()) throw new Fail(`${rel}: não é arquivo nem diretório; o estado da CLI só guarda esses dois`);
    let names;
    try {
      names = readdirSync(path.join(root, rel)).sort();
    } catch (e) {
      throw new Fail(`${rel}: não foi possível ler o estado da CLI (${e.code ?? e.message})`);
    }
    for (const name of names) walk(`${rel}/${name}`);
  };
  walk(STATE_DIR);
  for (const rel of [STATE_DIR, `${STATE_DIR}/backups`, `${STATE_DIR}/base`, `${STATE_DIR}/conflicts`]) {
    const abs = path.join(root, rel);
    if (existsSync(abs) && !statSync(abs).isDirectory()) throw new Fail(`${rel}: precisa ser um diretório`);
  }
}

// Ids de quatro a nove dígitos, em ordem numérica: `10000` vem depois de `9999`. O teto mantém o id exato num
// Number e com o mesmo formato do filtro; um diretório plantado no teto trava os comandos em vez de esconder o backup.
const BACKUP_ID = /^\d{4,9}$/;
const MAX_BACKUP_ID = 999999999;
const backupIds = (root) => (existsSync(backupsDir(root))
  ? readdirSync(backupsDir(root)).filter((n) => BACKUP_ID.test(n)).sort((a, b) => Number(a) - Number(b) || cmpPath(a, b))
  : []);

/** Os backups com journal. Um diretório sem `journal.json` é sobra de uma falha antes de qualquer gravação no projeto: não há o que desfazer e ele é ignorado. */
function listJournals(root) {
  return backupIds(root).flatMap((id) => {
    const file = path.join(backupsDir(root), id, 'journal.json');
    if (!existsSync(file)) return [];
    let journal = null;
    try {
      journal = JSON.parse(readFileSync(file, 'utf8'));
    } catch { /* journal ilegível: tratado como interrompido abaixo */ }
    return [{ id, journal }];
  });
}

const isInterrupted = (j) => !j.journal || j.journal.state === 'in-progress';

function assertNotInterrupted(root) {
  const bad = listJournals(root).filter(isInterrupted).at(-1);
  if (bad) throw new Fail(`a operação anterior (backup ${bad.id}) foi interrompida; rode \`rollback\` para voltar ao estado anterior`);
}

const cmpVersion = (a, b) => {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
};

// --- leitura do estado local ---------------------------------------------------------------------------

/** Conteúdo local de um item: bytes do arquivo, ou o texto da seção. Null se ausente. */
function localContent(root, entry) {
  // Um diretório gerenciado trocado por link levaria o conteúdo de fora para o merge e para conflicts/.
  assertNoSymlinks(root, entry.path);
  const buf = readIfFile(path.join(root, entry.path));
  if (buf === null) return null;
  if (entry.kind === 'file') return buf;
  const section = extractSection(buf.toString('latin1'));
  return section === null ? null : Buffer.from(section, 'latin1');
}

/** O conteúdo a gravar num arquivo gerenciado, no fim de linha do arquivo local quando ele é todo CRLF. */
function inLocalEol(root, rel, buf) {
  const cur = readIfFile(path.join(root, rel));
  return cur !== null && isCrlf(cur.toString('latin1')) ? Buffer.from(toCrlf(buf.toString('latin1')), 'latin1') : buf;
}

const eq = (a, b) => a !== null && b !== null && Buffer.compare(a, b) === 0;

// Um arquivo local que só mudou de fim de linha (checkout com autocrlf) não conta como editado: ele bate com um
// conteúdo ou um hash se bater cru ou na forma LF.
const lfOf = (buf) => (buf !== null && isCrlf(buf.toString('latin1')) ? Buffer.from(toLf(buf.toString('latin1')), 'latin1') : null);
const sameContent = (local, other) => eq(local, other) || eq(lfOf(local), other);
const matchesSha = (local, hash) => local !== null && (sha(local) === hash || (lfOf(local) !== null && sha(lfOf(local)) === hash));

function baseContent(root, rel) {
  try {
    return readIfFile(path.join(root, STATE_DIR, 'base', rel));
  } catch {
    return null;
  }
}

// --- o plano ---------------------------------------------------------------------------------------------

/**
 * Para cada item do pacote e cada item gerenciado que saiu dele, decide a ação. `desired` diz o conteúdo final de
 * cada caminho tocado (null = apagar), e `manifestFiles` o novo estado do manifesto.
 */
function computePlan(root, pkg, manifest) {
  const lines = [];
  const desired = new Map(); // caminho relativo à raiz -> Buffer | null
  const files = {};
  let conflicts = 0;
  const oldFiles = manifest?.files ?? {};
  const claude = { text: undefined };
  const readClaude = () => {
    if (claude.text === undefined) {
      const buf = readIfFile(path.join(root, SECTION_FILE));
      claude.text = buf === null ? null : buf.toString('latin1');
    }
    return claude.text;
  };
  const setLocal = (entry, content) => {
    if (entry.kind === 'file') {
      desired.set(entry.path, inLocalEol(root, entry.path, content));
      return;
    }
    claude.text = writeSection(readClaude(), content.toString('latin1'));
    desired.set(SECTION_FILE, Buffer.from(claude.text, 'latin1'));
  };
  const setBase = (rel, content) => desired.set(`${STATE_DIR}/base/${rel}`, content);
  const conflictPath = (rel, ext) => `${STATE_DIR}/conflicts/${rel}.${ext}`;

  for (const f of pkg.release.files) {
    const entry = { path: f.path, kind: f.kind };
    const N = pkg.contents.get(f.path);
    const old = oldFiles[f.path];
    const B = old ? baseContent(root, f.path) : null;
    const baseSha = old?.base ?? null;
    const L = localContent(root, entry);
    const hasBase = Boolean(old?.base);
    let action;
    let newBase = baseSha;
    let conflict = null;
    let merged = null;

    if (L === null) {
      if (!hasBase) {
        action = 'create';
        setLocal(entry, N);
        newBase = sha(N);
      } else if (baseSha === sha(N)) {
        action = 'keep';
      } else {
        action = 'conflict';
        conflict = 'deleted-locally';
      }
    } else if (sameContent(L, N)) {
      action = baseSha === sha(N) ? 'unchanged' : 'adopt';
      newBase = sha(N);
    } else if (!hasBase) {
      action = 'conflict';
      conflict = 'existing-file';
    } else if (matchesSha(L, baseSha)) {
      action = 'update';
      setLocal(entry, N);
      newBase = sha(N);
    } else if (baseSha === sha(N)) {
      action = 'keep';
    } else if (B === null) {
      action = 'conflict';
      conflict = 'local-edit';
    } else {
      const Lm = lfOf(L) !== null && lfOf(B) === null ? lfOf(L) : L;
      const m = merge3(B.toString('latin1').split('\n'), Lm.toString('latin1').split('\n'), N.toString('latin1').split('\n'));
      if (m.ok) {
        action = 'merge';
        setLocal(entry, Buffer.from(m.lines.join('\n'), 'latin1'));
        newBase = sha(N);
      } else {
        action = 'conflict';
        conflict = 'local-edit';
        merged = Buffer.from(m.lines.join('\n'), 'latin1');
      }
    }

    // Base e artefatos de conflito.
    if (conflict) {
      conflicts++;
      desired.set(conflictPath(f.path, 'incoming'), N);
      desired.set(conflictPath(f.path, 'merge'), merged);
    } else {
      desired.set(conflictPath(f.path, 'incoming'), null);
      desired.set(conflictPath(f.path, 'merge'), null);
    }
    if (newBase !== null) {
      if (newBase === sha(N) && (newBase !== baseSha || B === null)) setBase(f.path, N);
      files[f.path] = conflict ? { kind: f.kind, base: newBase, conflict: true } : { kind: f.kind, base: newBase };
    } else if (conflict) {
      files[f.path] = { kind: f.kind, conflict: true };
    }
    lines.push(conflict ? `conflict ${f.path} (${conflict})` : `${action} ${f.path}`);
  }

  // Itens gerenciados que saíram do pacote.
  const current = new Set(pkg.release.files.map((f) => f.path));
  const currentLow = new Map(pkg.release.files.map((f) => [foldPath(f.path), f.path]));
  for (const [rel, old] of Object.entries(oldFiles)) {
    if (current.has(rel)) continue;
    // Num FS que ignora caixa e normaliza Unicode, remover `HARNESS/x` (ou `café` em outra forma) apagaria o
    // arquivo que o pacote acabou de gravar.
    const twin = currentLow.get(foldPath(rel));
    if (twin) throw new Fail(`${MANIFEST}: ${rel} e ${twin}, do pacote, só diferem na caixa ou na forma Unicode; nada foi gravado`);
    const entry = { path: rel, kind: old.kind };
    const L = localContent(root, entry);
    const unmodified = L === null || matchesSha(L, old.base);
    if (old.kind === 'file' && unmodified) {
      lines.push(`remove ${rel}`);
      desired.set(rel, null);
    } else {
      lines.push(`keep ${rel} (saiu do pacote; deixa de ser gerenciado)`);
    }
    desired.set(`${STATE_DIR}/base/${rel}`, null);
    desired.set(conflictPath(rel, 'incoming'), null);
    desired.set(conflictPath(rel, 'merge'), null);
  }

  return { lines: lines.sort((a, b) => cmpPath(a.split(' ')[1], b.split(' ')[1])), desired, files, conflicts };
}

function newManifest(pkg, files) {
  const sorted = {};
  for (const k of Object.keys(files).sort(cmpPath)) sorted[k] = files[k];
  return {
    manifestVersion: 1,
    target: 'local',
    package: { name: pkg.release.name, version: pkg.release.version, contractVersion: pkg.release.contractVersion },
    adapters: pkg.release.adapters,
    files: sorted,
  };
}

// --- aplicar com backup e journal -----------------------------------------------------------------------

function writeAtomic(abs, buf) {
  mkdirSync(path.dirname(abs), { recursive: true });
  // Nome imprevisível e criação exclusiva (`wx` não segue link simbólico nem reaproveita arquivo existente): um link
  // plantado no projeto com o nome do temporário não redireciona a gravação para fora da raiz.
  const tmp = `${abs}.k0d3r-tmp-${process.pid}-${randomBytes(8).toString('hex')}`;
  const fd = openSync(tmp, 'wx');
  try {
    try {
      writeSync(fd, buf);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(tmp, abs);
  } catch (e) {
    try {
      unlinkSync(tmp);
    } catch { /* o temporário já não existe */ }
    throw e;
  }
}

function removeFile(root, rel) {
  const abs = path.join(root, rel);
  if (existsSync(abs)) unlinkSync(abs);
  // Só sobe por diretórios que ficaram vazios; um diretório com conteúdo nunca é tocado.
  let dir = path.dirname(abs);
  while (dir !== root && dir.startsWith(root + path.sep)) {
    try {
      rmdirSync(dir);
    } catch {
      break;
    }
    dir = path.dirname(dir);
  }
}

/** Operações que de fato mudam algo: o conteúdo desejado difere do que está no disco. */
function effectiveOps(root, desired, extra) {
  const ordered = [];
  const rank = (p) => (p === MANIFEST ? 3 : p.startsWith(`${STATE_DIR}/conflicts/`) ? 2 : p.startsWith(`${STATE_DIR}/`) ? 1 : 0);
  const all = new Map([...desired, ...extra]);
  for (const [rel, want] of all) {
    const have = readIfFile(path.join(root, rel));
    if (want === null ? have === null : eq(have, want)) continue;
    ordered.push({ rel, want, have });
  }
  return ordered.sort((a, b) => rank(a.rel) - rank(b.rel) || cmpPath(a.rel, b.rel));
}

function nextBackupId(root) {
  const ids = backupIds(root).map(Number);
  const next = (ids.length ? Math.max(...ids) : 0) + 1;
  if (next > MAX_BACKUP_ID) throw new Fail(`não há id de backup livre (o último é ${MAX_BACKUP_ID}); nada foi gravado`);
  return String(next).padStart(4, '0');
}

const writeJournal = (root, id, journal) => writeAtomic(path.join(backupsDir(root), id, 'journal.json'), Buffer.from(serialize(journal)));

/** Lê o backup de cada entrada e confere com o `before` do journal; nada é gravado no projeto antes de tudo conferir. */
function loadBackupFiles(root, id, journal) {
  const files = new Map();
  for (const e of journal.entries) {
    if (e.before === null) continue;
    let buf;
    try {
      buf = readFileSync(path.join(backupsDir(root), id, 'files', e.path));
    } catch {
      throw new Fail(`backup ${id}: falta a cópia de ${e.path}; não é possível desfazer com segurança`);
    }
    if (sha(buf) !== e.before) throw new Fail(`backup ${id}: a cópia de ${e.path} não confere com o journal (alterada depois do backup); não é possível desfazer com segurança`);
    files.set(e.path, buf);
  }
  return files;
}

function restoreFromBackup(root, id, journal) {
  const saved = loadBackupFiles(root, id, journal);
  for (const e of journal.entries) {
    if (e.before === null) removeFile(root, e.path);
    else writeAtomic(path.join(root, e.path), saved.get(e.path));
  }
}

function applyOps(root, ops, meta) {
  const id = nextBackupId(root);
  const dir = path.join(backupsDir(root), id);
  const journal = {
    id,
    operation: meta.operation,
    from: meta.from,
    to: meta.to,
    state: 'in-progress',
    entries: ops.map((o) => ({ path: o.rel, before: o.have === null ? null : sha(o.have), after: o.want === null ? null : sha(o.want) })),
  };
  // Confere de novo depois da confirmação: entre a pergunta e a resposta, alguém pode ter trocado um diretório por link.
  assertStateNotLinked(root);
  for (const o of ops) assertNoSymlinks(root, o.rel);
  // O diretório do backup é criado com exclusividade: um diretório plantado com o id seguinte não é reaproveitado.
  try {
    mkdirSync(backupsDir(root), { recursive: true });
    mkdirSync(dir);
  } catch (e) {
    throw new Fail(`não foi possível criar o backup ${id} (${e.code ?? e.message}); nada foi gravado no projeto`);
  }
  try {
    for (const o of ops) if (o.have !== null) writeAtomic(path.join(dir, 'files', o.rel), o.have);
    writeJournal(root, id, journal);
  } catch (e) {
    // Nada do projeto foi tocado ainda: remove o backup incompleto para não deixar a CLI travada.
    rmSync(dir, { recursive: true, force: true });
    throw new Fail(`não foi possível guardar o backup (${e.message}); nada foi gravado no projeto`);
  }

  const failAfter = Number(process.env.K0D3R_FAIL_AFTER_WRITES) || 0;
  const crashAfter = Number(process.env.K0D3R_CRASH_AFTER_WRITES) || 0;
  let done = 0;
  try {
    for (const o of ops) {
      if (o.want === null) removeFile(root, o.rel);
      else writeAtomic(path.join(root, o.rel), o.want);
      done++;
      if (crashAfter && done === crashAfter) process.exit(137);
      if (failAfter && done === failAfter) throw new Error('falha injetada pelo gancho de teste');
    }
  } catch (e) {
    try {
      restoreFromBackup(root, id, journal);
      writeJournal(root, id, { ...journal, state: 'rolled-back' });
    } catch (inner) {
      throw new Fail(`falha ao gravar (${e.message}) e a restauração também falhou (${inner.message}); ${done} operação(ões) aplicada(s). Rode \`rollback\` para tentar de novo`);
    }
    throw new Fail(`falha ao gravar (${e.message}); ${done} operação(ões) aplicada(s) e depois revertida(s). O projeto voltou ao estado anterior`);
  }
  writeJournal(root, id, { ...journal, state: 'complete' });
  return id;
}

async function confirm(opts, message) {
  if (opts.yes) return true;
  if (!process.stdin.isTTY) throw new Fail('confirmação necessária: use --yes', 2);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((resolve) => rl.question(`${message} [s/N] `, resolve));
  rl.close();
  return /^(s|sim|y|yes)$/i.test(answer.trim());
}

function printPlan(lines) {
  for (const l of lines) out(`  ${l}`);
}

const MANUAL_STEPS = [
  'Passos manuais restantes:',
  '  - confira a instalação: node scripts/harness/harness-contract.mjs check',
  '  - o `.claude/` do projeto (agents, skills, hooks, settings) não é instalado por esta CLI, exceto os poucos arquivos que os manifestos dos adapters citam; o /k0d3r-task usa os demais',
  '  - acrescente a linha do portão "Contrato do harness" na tabela de portões do CLAUDE.md e `harness-contract` em VERIFY_GATES de scripts/harness/shell-rules.mjs',
];

// --- install e update --------------------------------------------------------------------------------------

async function cmdInstallUpdate(command, opts) {
  const root = opts.root;
  assertNotInterrupted(root);
  const pkg = loadPackage(opts.source);
  const manifest = readManifest(root);
  const S = pkg.release.version;
  if (command === 'update' && !manifest) throw new Fail('o projeto não tem instalação do harness; use `install`');
  if (manifest) {
    const I = manifest.package.version;
    if (command === 'install' && S !== I) throw new Fail(`o projeto já tem o harness ${I}; use \`update\` para ir para ${S}`);
    if (cmpVersion(I, pkg.release.compatibleFrom) < 0) {
      throw new Fail(`instalação antiga demais (${I}): este pacote só atualiza a partir de ${pkg.release.compatibleFrom}; atualize em etapas`);
    }
    if (cmpVersion(S, I) < 0 && !opts.allowDowngrade) throw new Fail(`o pacote (${S}) é mais antigo que a instalação (${I}); use --allow-downgrade para voltar`);
  }

  const plan = computePlan(root, pkg, manifest);
  const manifestOut = Buffer.from(serialize(sortKeys(newManifest(pkg, plan.files))));
  const extra = new Map([[MANIFEST, manifestOut]]);
  if (!existsSync(path.join(root, GITIGNORE))) extra.set(GITIGNORE, Buffer.from(GITIGNORE_BODY));
  const ops = effectiveOps(root, plan.desired, extra);
  for (const o of ops) assertNoSymlinks(root, o.rel);

  out(`k0d3r ${command}: ${pkg.release.name} ${S}${manifest ? ` (instalado: ${manifest.package.version})` : ''}, alvo local`);
  printPlan(plan.lines);
  if (opts.dryRun) {
    out(ops.length ? `--dry-run: ${ops.length} gravação(ões) seriam feitas; nada foi gravado` : '--dry-run: nada a fazer');
    return 0;
  }
  if (!ops.length) {
    out('nada a fazer');
    return plan.conflicts ? 3 : 0;
  }
  if (!(await confirm(opts, 'Aplicar?'))) throw new Fail('cancelado; nada foi gravado', 2);
  const id = applyOps(root, ops, { operation: command, from: manifest?.package.version ?? null, to: S });
  out(`aplicado (backup ${id}); versão ${S}, adaptadores: ${pkg.release.adapters.join(', ')}`);
  if (plan.conflicts) {
    out(`${plan.conflicts} conflito(s) pendente(s); veja .k0d3r/conflicts/ e use \`resolve <path> --keep-local|--take-incoming\``);
  }
  for (const l of MANUAL_STEPS) out(l);
  return plan.conflicts ? 3 : 0;
}

// --- status ------------------------------------------------------------------------------------------------

function cmdStatus(opts) {
  const root = opts.root;
  const interrupted = listJournals(root).some(isInterrupted);
  const manifest = readManifestOrNull(root);
  if (!manifest) {
    if (interrupted) err('há uma operação interrompida; rode `rollback`');
    throw new Fail(`${MANIFEST}: o projeto não tem instalação do harness`);
  }
  const files = {};
  for (const [rel, info] of Object.entries(manifest.files)) {
    let state;
    if (info.conflict) state = 'conflict';
    else {
      const L = localContent(root, { path: rel, kind: info.kind });
      state = L === null ? 'missing' : matchesSha(L, info.base) ? 'clean' : 'modified';
    }
    files[rel] = state;
  }
  let available;
  try {
    const pkg = loadPackage(opts.source);
    const I = manifest.package.version;
    const compatible = cmpVersion(I, pkg.release.compatibleFrom) >= 0 && cmpVersion(pkg.release.version, I) >= 0;
    available = { version: pkg.release.version, compatible };
  } catch { /* sem pacote legível: `available` não aparece */ }
  if (opts.json) {
    out(JSON.stringify({
      installed: true, version: manifest.package.version, contractVersion: manifest.package.contractVersion,
      target: manifest.target, interrupted, files, ...(available ? { available } : {}),
    }));
    return 0;
  }
  out(`${manifest.package.name} ${manifest.package.version} (contrato ${manifest.package.contractVersion}, alvo ${manifest.target})`);
  for (const [rel, state] of Object.entries(files)) out(`${state} ${rel}`);
  if (available) out(`disponível: ${available.version}${available.compatible ? '' : ' (incompatível com a instalação)'}`);
  if (interrupted) out('operação interrompida: rode `rollback`');
  return 0;
}

function readManifestOrNull(root) {
  return readManifest(root);
}

// --- resolve -----------------------------------------------------------------------------------------------

async function cmdResolve(opts) {
  const root = opts.root;
  assertNotInterrupted(root);
  const manifest = readManifest(root);
  if (!manifest) throw new Fail('o projeto não tem instalação do harness');
  const rel = opts.args[0];
  const info = rel && manifest.files[rel];
  if (!info?.conflict) throw new Fail(`${rel ?? '(sem caminho)'}: não há conflito pendente neste caminho`);
  const incoming = readIfFile(path.join(root, STATE_DIR, 'conflicts', `${rel}.incoming`));
  if (incoming === null) throw new Fail(`${rel}: o arquivo .incoming do conflito não existe`);
  const entry = { path: rel, kind: info.kind };

  const desired = new Map();
  const files = { ...manifest.files, [rel]: { kind: info.kind, base: sha(incoming) } };
  if (opts.takeIncoming) {
    if (info.kind === 'file') desired.set(rel, inLocalEol(root, rel, incoming));
    else {
      const buf = readIfFile(path.join(root, SECTION_FILE));
      desired.set(SECTION_FILE, Buffer.from(writeSection(buf === null ? null : buf.toString('latin1'), incoming.toString('latin1')), 'latin1'));
    }
  }
  desired.set(`${STATE_DIR}/base/${rel}`, incoming);
  desired.set(`${STATE_DIR}/conflicts/${rel}.incoming`, null);
  desired.set(`${STATE_DIR}/conflicts/${rel}.merge`, null);
  const extra = new Map([[MANIFEST, Buffer.from(serialize(sortKeys({ ...manifest, files })))]]);
  const ops = effectiveOps(root, desired, extra);
  for (const o of ops) assertNoSymlinks(root, o.rel);

  out(`k0d3r resolve: ${rel} (${opts.takeIncoming ? '--take-incoming' : '--keep-local'})`);
  out(`  ${opts.takeIncoming ? 'update' : 'keep'} ${entry.path}`);
  if (opts.dryRun) {
    out('--dry-run: nada foi gravado');
    return 0;
  }
  if (!(await confirm(opts, 'Aplicar?'))) throw new Fail('cancelado; nada foi gravado', 2);
  const id = applyOps(root, ops, { operation: 'resolve', from: manifest.package.version, to: manifest.package.version });
  out(`conflito de ${rel} encerrado (backup ${id})`);
  return 0;
}

// --- rollback ----------------------------------------------------------------------------------------------

async function cmdRollback(opts) {
  const root = opts.root;
  const target = listJournals(root).filter((j) => !j.journal || j.journal.state !== 'rolled-back').at(-1);
  if (!target) throw new Fail('não há operação gravada para desfazer');
  if (!target.journal) throw new Fail(`backup ${target.id}: journal ilegível; não é possível desfazer com segurança`);
  const { id, journal } = target;
  // O manifesto também vale aqui: um install.json plantado não pode esperar o próximo update para ser recusado.
  assertManifestPathsSafe(root);
  const shaOrNull = (v) => v === null || (typeof v === 'string' && /^[0-9a-f]{64}$/.test(v));
  const versionOrNull = (v) => v === null || v === undefined || (typeof v === 'string' && SEMVER.test(v));
  // Esses campos vão para o terminal: fora do formato, o journal não é da CLI.
  if (!OPERATIONS.includes(journal.operation) || !JOURNAL_STATES.includes(journal.state) || !versionOrNull(journal.from) || !versionOrNull(journal.to)) {
    throw new Fail(`backup ${id}: journal com operação, estado ou versão fora do formato; não é possível desfazer com segurança`);
  }
  if (!Array.isArray(journal.entries)) throw new Fail(`backup ${id}: journal sem lista de entradas; não é possível desfazer com segurança`);
  for (const e of journal.entries) {
    if (!e || !safeRel(e.path, { allowState: true })) {
      throw new Fail(`backup ${id}: journal com caminho fora do conjunto gerenciado: ${e?.path}; não é possível desfazer com segurança`);
    }
    if (!shaOrNull(e.before) || !shaOrNull(e.after)) throw new Fail(`backup ${id}: journal com checksum inválido em ${e.path}; não é possível desfazer com segurança`);
  }
  for (const e of journal.entries) assertNoSymlinks(root, e.path);
  loadBackupFiles(root, id, journal);

  const changed = [];
  for (const e of journal.entries) {
    const cur = readIfFile(path.join(root, e.path));
    const curSha = cur === null ? null : sha(cur);
    // Numa operação concluída o esperado é o "depois"; só numa interrompida o "antes" também vale.
    // Um arquivo criado pela operação e depois apagado não volta ao "antes": foi apagado por alguém.
    const expected = journal.state === 'complete' ? [e.after, ...(e.before === null ? [] : [e.before])] : [e.before, e.after];
    if (!expected.includes(curSha)) changed.push(e.path);
  }
  // Com edição posterior, a recusa nomeia só os caminhos editados (sem listar o plano inteiro).
  if (changed.length && !opts.force) {
    throw new Fail(`edição posterior à operação; o rollback a descartaria: ${changed.join(', ')}. Use --force para guardar uma cópia em discarded/ e restaurar`);
  }
  out(`k0d3r rollback: backup ${id} (${journal.operation}${journal.from ? `, ${journal.from} → ${journal.to}` : ''}, ${journal.state})`);
  for (const e of journal.entries) out(`  ${e.before === null ? 'remove' : 'restore'} ${e.path}`);
  if (opts.dryRun) {
    out('--dry-run: nada foi gravado');
    return 0;
  }
  if (!(await confirm(opts, 'Desfazer?'))) throw new Fail('cancelado; nada foi gravado', 2);
  assertStateNotLinked(root);
  for (const e of journal.entries) assertNoSymlinks(root, e.path);
  for (const rel of changed) {
    const cur = readIfFile(path.join(root, rel));
    if (cur !== null) writeAtomic(path.join(backupsDir(root), id, 'discarded', rel), cur);
  }
  restoreFromBackup(root, id, journal);
  writeJournal(root, id, { ...journal, state: 'rolled-back' });
  out(`desfeito (backup ${id})${changed.length ? `; versões editadas guardadas em .k0d3r/backups/${id}/discarded/` : ''}`);
  return 0;
}

// --- linha de comando ----------------------------------------------------------------------------------------

const FLAGS = {
  '--dry-run': 'dryRun', '--yes': 'yes', '--allow-downgrade': 'allowDowngrade', '--json': 'json', '--check': 'check',
  '--keep-local': 'keepLocal', '--take-incoming': 'takeIncoming', '--force': 'force',
};
const VALUES = { '--root': 'root', '--source': 'source', '--target': 'target' };
const ALLOWED = {
  release: ['source', 'check'],
  install: ['root', 'source', 'target', 'dryRun', 'yes'],
  update: ['root', 'source', 'target', 'dryRun', 'yes', 'allowDowngrade'],
  status: ['root', 'source', 'target', 'json'],
  resolve: ['root', 'source', 'target', 'dryRun', 'yes', 'keepLocal', 'takeIncoming'],
  rollback: ['root', 'source', 'target', 'dryRun', 'yes', 'force'],
};
const USAGE = 'Uso: k0d3r.mjs <release|install|update|status|resolve|rollback> [--root <dir>] [--source <dir>] [--target local] [--dry-run] [--yes]';

function parse(argv) {
  const [command, ...rest] = argv;
  if (!command) throw new Fail(`comando ausente\n${USAGE}`, 2);
  if (!ALLOWED[command]) throw new Fail(`comando desconhecido: ${command}\n${USAGE}`, 2);
  const opts = { args: [] };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (VALUES[a]) {
      const v = rest[++i];
      if (!v || v.startsWith('--')) throw new Fail(`${a} exige um valor`, 2);
      opts[VALUES[a]] = v;
    } else if (FLAGS[a]) {
      opts[FLAGS[a]] = true;
    } else if (a.startsWith('--')) {
      throw new Fail(`opção desconhecida: ${a}\n${USAGE}`, 2);
    } else {
      opts.args.push(a);
    }
  }
  for (const k of Object.keys(opts)) {
    if (k !== 'args' && !ALLOWED[command].includes(k)) throw new Fail(`a opção --${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)} não vale para ${command}`, 2);
  }
  if (opts.target !== undefined && opts.target !== 'local') {
    throw new Fail(opts.target === 'openbot'
      ? '--target openbot não é suportado: o alvo OpenBot é a fase 3 (bundle guiado, não provisionado por esta CLI)'
      : `--target inválido: ${opts.target}`, 2);
  }
  if (command === 'resolve') {
    if (opts.args.length !== 1) throw new Fail(`resolve exige um caminho\n${USAGE}`, 2);
    if (Boolean(opts.keepLocal) === Boolean(opts.takeIncoming)) throw new Fail('resolve exige exatamente uma opção: --keep-local ou --take-incoming', 2);
  } else if (opts.args.length) {
    throw new Fail(`argumento inesperado: ${opts.args[0]}`, 2);
  }
  opts.source = path.resolve(opts.source ?? SCRIPT_ROOT);
  if (command !== 'release') {
    const root = path.resolve(opts.root ?? process.cwd());
    if (!existsSync(root) || !statSync(root).isDirectory()) throw new Fail(`--root não é um diretório: ${root}`, 2);
    opts.root = realpathSync(root);
  }
  if (!existsSync(opts.source) || !statSync(opts.source).isDirectory()) throw new Fail(`--source não é um diretório: ${opts.source}`, 2);
  return { command, opts };
}

async function main(argv) {
  try {
    const { command, opts } = parse(argv);
    if (command === 'release') return cmdRelease(opts);
    assertStateNotLinked(opts.root);
    if (command === 'status') return cmdStatus(opts);
    if (command === 'resolve') return await cmdResolve(opts);
    if (command === 'rollback') return await cmdRollback(opts);
    return await cmdInstallUpdate(command, opts);
  } catch (e) {
    if (!(e instanceof Fail)) throw e;
    err(e.message);
    return e.code;
  }
}

process.exitCode = await main(process.argv.slice(2));
