#!/usr/bin/env node
// k-toolkit: instala, atualiza e remove o toolkit docs-first num projeto.
// Uso: k-toolkit init [--with <id>]... | update | remove [--yes]
import { createHash } from 'node:crypto';
import {
  existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, rmdirSync, symlinkSync,
  unlinkSync, writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const PKG_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PKG = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8'));
const TEMPLATE = join(PKG_ROOT, 'template');
const CATALOG_DIR = join(PKG_ROOT, 'catalog');
const STATE_DIR = '.agents/k-toolkit';
const MANIFEST = `${STATE_DIR}/manifest.json`;
const SETTINGS = '.claude/settings.json';
const OPENCODE_CONFIG = '.opencode/opencode.jsonc';
const OPENCODE_OTHERS = ['opencode.json', 'opencode.jsonc', '.opencode/opencode.json'];
// Do projeto: escritos só quando não existem, e nunca apagados.
const PROJECT_OWNED = ['AGENTS.md', 'CLAUDE.md'];
const PROTECTED = ['docs', 'AGENTS.md', 'CLAUDE.md'];

class UserError extends Error {}

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const exists = (p) => { try { lstatSync(p); return true; } catch { return false; } };

function walk(root, base = root) {
  const out = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const full = join(root, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, base));
    else if (entry.isFile()) out.push(relative(base, full).split(sep).join('/'));
  }
  return out.sort();
}

function loadCatalog() {
  return JSON.parse(readFileSync(join(CATALOG_DIR, 'catalog.json'), 'utf8'));
}

function resolveWith(ids, catalog) {
  const byId = new Map(catalog.itens.map((i) => [i.id, i]));
  const result = [];
  const visit = (id, chain) => {
    const item = byId.get(id);
    if (!item) throw new UserError(`Item desconhecido no catálogo: ${id}`);
    if (item.estado !== 'opcional') {
      throw new UserError(`O item ${id} tem estado "${item.estado}"; só itens "opcional" são instaláveis com --with.`);
    }
    if (chain.includes(id) || result.includes(id)) return;
    for (const dep of item.dependencias || []) visit(dep, [...chain, id]);
    result.push(id);
  };
  for (const id of ids) visit(id, []);
  return result;
}

function installCommand() {
  return `npx ${PKG.name}@${PKG.version}`;
}

function sugeriveis(catalog) {
  const lines = [
    '# Itens sugeríveis do catálogo',
    '',
    'Gerado pelo k-toolkit; não edite. A `k-discover` lista na spec os que ajudam na tarefa, e a `k-task` instala os',
    'aprovados com o comando abaixo, trocando `<id>`:',
    '',
    '```sh',
    `${installCommand()} init --with <id>`,
    '```',
    '',
    '| Id | Tipo | Quando usar |',
    '| --- | --- | --- |',
  ];
  for (const i of catalog.itens.filter((x) => x.estado === 'opcional')) {
    lines.push(`| \`${i.id}\` | ${i.tipo} | ${i.quando} |`);
  }
  return `${lines.join('\n')}\n`;
}

// Fontes do que o toolkit instala: arquivo do projeto → conteúdo.
function sources(withIds, catalog) {
  const files = new Map();
  for (const rel of walk(TEMPLATE)) files.set(rel, readFileSync(join(TEMPLATE, rel)));
  for (const id of withIds) {
    const dir = join(CATALOG_DIR, id);
    for (const rel of walk(dir)) files.set(rel, readFileSync(join(dir, rel)));
  }
  files.set(`${STATE_DIR}/catalog.json`, readFileSync(join(CATALOG_DIR, 'catalog.json')));
  files.set(`${STATE_DIR}/sugeriveis.md`, Buffer.from(sugeriveis(catalog)));
  return files;
}

function skillIds(files) {
  const ids = new Set();
  for (const rel of files.keys()) {
    const m = rel.match(/^\.agents\/skills\/([^/]+)\//);
    if (m) ids.add(m[1]);
  }
  return [...ids].sort();
}

function readManifest(cwd) {
  const p = join(cwd, MANIFEST);
  if (!existsSync(p)) return null;
  const m = JSON.parse(readFileSync(p, 'utf8'));
  for (const rel of [...Object.keys(m.arquivos || {}), ...(m.links || [])]) assertSafe(cwd, rel);
  return m;
}

// O manifesto é um arquivo do repositório e pode ter sido editado: nada fora do projeto nem protegido.
function assertSafe(cwd, rel) {
  const full = resolve(cwd, rel);
  const inside = relative(cwd, full);
  if (!inside || inside.startsWith('..') || resolve(cwd, inside) !== full) {
    throw new UserError(`Caminho fora do projeto no manifesto: ${rel}`);
  }
  const top = inside.split(sep)[0];
  if (PROTECTED.includes(top)) throw new UserError(`Caminho protegido no manifesto: ${rel}`);
}

function writeFile(cwd, rel, buf) {
  const full = join(cwd, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, buf);
}

function mergeSettings(cwd, templateBuf, manifest) {
  const full = join(cwd, SETTINGS);
  const wanted = JSON.parse(templateBuf.toString('utf8')).permissions.deny;
  if (!existsSync(full) || manifest.arquivos[SETTINGS]) return null; // arquivo do toolkit: cópia normal
  let current;
  try {
    current = JSON.parse(readFileSync(full, 'utf8'));
  } catch {
    throw new UserError(`${SETTINGS} existe e não é JSON válido; corrija-o ou apague-o e rode de novo.`);
  }
  current.permissions ??= {};
  current.permissions.deny ??= [];
  const added = wanted.filter((d) => !current.permissions.deny.includes(d));
  if (added.length) {
    current.permissions.deny.push(...added);
    writeFileSync(full, `${JSON.stringify(current, null, 2)}\n`);
  }
  manifest.settingsDeny = [...new Set([...(manifest.settingsDeny || []), ...added])];
  return added;
}

function ensureGitignore(cwd) {
  const full = join(cwd, '.gitignore');
  const text = existsSync(full) ? readFileSync(full, 'utf8') : '';
  if (text.split(/\r?\n/).some((l) => l.trim() === '.env')) return false;
  writeFileSync(full, `${text}${text && !text.endsWith('\n') ? '\n' : ''}.env\n`);
  return true;
}

function linkSkills(cwd, ids, manifest, report) {
  for (const id of ids) {
    const rel = `.claude/skills/${id}`;
    const full = join(cwd, rel);
    const target = `../../.agents/skills/${id}`;
    if (exists(full)) {
      const ours = lstatSync(full).isSymbolicLink() && readlinkSync(full) === target;
      if (ours) { if (!manifest.links.includes(rel)) manifest.links.push(rel); }
      else report.push(`aviso: ${rel} já existe e não é o link do toolkit; mantido.`);
      continue;
    }
    mkdirSync(dirname(full), { recursive: true });
    symlinkSync(target, full);
    manifest.links.push(rel);
  }
}

// Aplica o núcleo e os itens opcionais. Em `update`, arquivos do toolkit que o projeto não editou são
// trocados pela versão do pacote; editados são mantidos e listados.
function apply(cwd, { withIds, mode }) {
  const catalog = loadCatalog();
  const old = readManifest(cwd);
  const manifest = old
    ? { ...old, arquivos: { ...old.arquivos }, links: [...(old.links || [])] }
    : { arquivos: {}, links: [], opcionais: [], settingsDeny: [] };
  const allWith = resolveWith([...new Set([...(manifest.opcionais || []), ...withIds])], catalog);
  const files = sources(allWith, catalog);
  const report = [];
  const docsExisted = existsSync(join(cwd, 'docs'));

  // Conflitos primeiro: nada é escrito se um arquivo do projeto seria sobrescrito.
  const conflicts = [];
  for (const [rel, buf] of files) {
    if (PROJECT_OWNED.includes(rel) || rel.startsWith('docs/') || rel === SETTINGS || rel === OPENCODE_CONFIG) continue;
    const full = join(cwd, rel);
    if (!existsSync(full) || manifest.arquivos[rel]) continue;
    if (sha(readFileSync(full)) !== sha(buf)) conflicts.push(rel);
  }
  if (conflicts.length) {
    throw new UserError(`Estes arquivos já existem no projeto e não são do toolkit; nada foi escrito:\n  ${conflicts.join('\n  ')}`);
  }
  if (files.has(SETTINGS)) mergeSettings(cwd, files.get(SETTINGS), manifest);

  for (const [rel, buf] of files) {
    const full = join(cwd, rel);
    if (PROJECT_OWNED.includes(rel)) {
      if (!existsSync(full)) { writeFile(cwd, rel, buf); report.push(`criado: ${rel}`); }
      continue;
    }
    if (rel.startsWith('docs/')) {
      if (!docsExisted) writeFile(cwd, rel, buf);
      continue;
    }
    if (rel === SETTINGS && !manifest.arquivos[rel] && existsSync(full)) continue; // já mesclado
    if (rel === OPENCODE_CONFIG && !manifest.arquivos[rel]) {
      const other = [OPENCODE_CONFIG, ...OPENCODE_OTHERS].find((p) => existsSync(join(cwd, p)));
      if (other) {
        report.push(`AVISO: ${other} já existe; o bloqueio de comandos do OpenCode NÃO foi instalado. ` +
          `Copie o vetor "permissions" de ${join(TEMPLATE, OPENCODE_CONFIG)} para ele.`);
        continue;
      }
    }
    const recorded = manifest.arquivos[rel];
    if (recorded && existsSync(full)) {
      const current = sha(readFileSync(full));
      if (current === sha(buf)) continue;
      if (current !== recorded) { report.push(`editado no projeto, mantido: ${rel}`); continue; }
      if (mode !== 'update') continue;
    }
    writeFile(cwd, rel, buf);
    manifest.arquivos[rel] = sha(buf);
  }

  // `update`: o que saiu do pacote sai do projeto, se não foi editado.
  for (const rel of Object.keys(manifest.arquivos)) {
    if (files.has(rel)) continue;
    const full = join(cwd, rel);
    if (existsSync(full) && sha(readFileSync(full)) !== manifest.arquivos[rel]) {
      report.push(`saiu do pacote, mas foi editado no projeto; mantido: ${rel}`);
    } else if (existsSync(full)) {
      unlinkSync(full);
      pruneEmpty(cwd, dirname(full));
    }
    delete manifest.arquivos[rel];
  }

  const ids = skillIds(files);
  for (const rel of [...manifest.links]) {
    const id = rel.split('/').pop();
    if (!ids.includes(id)) {
      if (exists(join(cwd, rel))) unlinkSync(join(cwd, rel));
      manifest.links = manifest.links.filter((l) => l !== rel);
    }
  }
  linkSkills(cwd, ids, manifest, report);
  if (ensureGitignore(cwd)) report.push('acrescentado: .env no .gitignore');

  manifest.versao = PKG.version;
  manifest.opcionais = allWith;
  manifest.links.sort();
  writeFile(cwd, MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  return { report, withIds: allWith };
}

function pruneEmpty(cwd, dir) {
  let d = dir;
  while (d.startsWith(cwd + sep) && d !== cwd) {
    try {
      if (readdirSync(d).length) return;
      rmdirSync(d);
    } catch { return; }
    d = dirname(d);
  }
}

async function confirm(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: false });
  process.stdout.write(question);
  const answer = await new Promise((res) => {
    let done = false;
    rl.once('line', (l) => { done = true; res(l); rl.close(); });
    rl.once('close', () => { if (!done) res(''); });
  });
  return /^(s|sim|y|yes)$/i.test(answer.trim());
}

async function remove(cwd, { yes }) {
  const manifest = readManifest(cwd);
  if (!manifest) throw new UserError(`Nenhuma instalação do k-toolkit aqui (falta ${MANIFEST}).`);
  const lines = [];
  for (const [rel, hash] of Object.entries(manifest.arquivos)) {
    const full = join(cwd, rel);
    if (!existsSync(full)) continue;
    const edited = sha(readFileSync(full)) !== hash;
    lines.push(`  ${rel}${edited ? '  (editado no projeto)' : ''}`);
  }
  for (const rel of manifest.links) if (exists(join(cwd, rel))) lines.push(`  ${rel}  (link)`);
  for (const d of manifest.settingsDeny || []) lines.push(`  ${SETTINGS}: deny ${d}`);
  lines.push(`  ${MANIFEST}`);
  console.log(`O k-toolkit vai apagar:\n${lines.join('\n')}\n` +
    'Ficam: docs/, AGENTS.md, CLAUDE.md e a linha .env do .gitignore.');
  if (!yes && !(await confirm('Apagar tudo isso? [s/N] '))) {
    console.log('Cancelado; nada foi apagado.');
    return 1;
  }
  for (const rel of manifest.links) {
    const full = join(cwd, rel);
    if (exists(full) && lstatSync(full).isSymbolicLink()) { unlinkSync(full); pruneEmpty(cwd, dirname(full)); }
  }
  for (const rel of Object.keys(manifest.arquivos)) {
    const full = join(cwd, rel);
    if (exists(full)) { unlinkSync(full); pruneEmpty(cwd, dirname(full)); }
  }
  const settings = join(cwd, SETTINGS);
  if (manifest.settingsDeny?.length && existsSync(settings)) {
    try {
      const s = JSON.parse(readFileSync(settings, 'utf8'));
      s.permissions.deny = s.permissions.deny.filter((d) => !manifest.settingsDeny.includes(d));
      if (!s.permissions.deny.length) delete s.permissions.deny;
      if (!Object.keys(s.permissions).length) delete s.permissions;
      writeFileSync(settings, `${JSON.stringify(s, null, 2)}\n`);
    } catch {
      console.log(`aviso: ${SETTINGS} não é JSON válido; tire à mão as entradas de deny listadas acima.`);
    }
  }
  unlinkSync(join(cwd, MANIFEST));
  pruneEmpty(cwd, join(cwd, STATE_DIR));
  console.log('k-toolkit removido.');
  return 0;
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const opts = { command, withIds: [], yes: false };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--with') {
      const id = rest[++i];
      if (!id) throw new UserError('--with pede um id do catálogo.');
      opts.withIds.push(...id.split(','));
    } else if (a.startsWith('--with=')) opts.withIds.push(...a.slice(7).split(','));
    else if (a === '--yes' || a === '-y') opts.yes = true;
    else throw new UserError(`Opção desconhecida: ${a}`);
  }
  return opts;
}

const USAGE = `Uso:
  k-toolkit init [--with <id>]...   instala no diretório atual (e itens opcionais do catálogo)
  k-toolkit update                  atualiza para a versão ${PKG.version}
  k-toolkit remove [--yes]          desinstala tudo; mantém docs/, AGENTS.md e CLAUDE.md`;

async function main() {
  const cwd = process.cwd();
  const opts = parseArgs(process.argv.slice(2));
  if (opts.command === 'init' || opts.command === 'update') {
    if (opts.command === 'update' && !readManifest(cwd)) {
      throw new UserError(`Nenhuma instalação do k-toolkit aqui (falta ${MANIFEST}); rode init.`);
    }
    if (opts.command === 'update' && opts.withIds.length) throw new UserError('Use init --with para itens novos.');
    const { report, withIds } = apply(cwd, { withIds: opts.withIds, mode: opts.command });
    for (const line of report) console.log(line);
    console.log(`k-toolkit ${PKG.version} ${opts.command === 'init' ? 'instalado' : 'atualizado'}` +
      `${withIds.length ? ` com ${withIds.join(', ')}` : ''}.`);
    return 0;
  }
  if (opts.command === 'remove') return remove(cwd, opts);
  console.log(USAGE);
  return opts.command ? 2 : 0;
}

main().then((code) => { process.exitCode = code; }, (err) => {
  if (err instanceof UserError) { console.error(`erro: ${err.message}`); process.exitCode = 1; }
  else { console.error(err); process.exitCode = 1; }
});
