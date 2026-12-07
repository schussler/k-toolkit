// init, update e remove (spec docs/in-progress/processo/k-toolkit-instalador.md): classificam cada artefato
// contra o manifesto, o diário e o disco, mostram a prévia, pedem confirmação e só então escrevem. Toda leitura
// e conferência de caminho acontece antes da primeira escrita; a escrita segue a ordem do payload.
import { lstatSync, readdirSync, rmdirSync, statSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import {
  desiredMark, identity, inspect, itemPath, label, readText, recordedMark, removeItem, toItem, writeArtifact,
} from './artifacts.mjs';
import { configIsEmpty, parseConfig, pathIsFree } from './config.mjs';
import { InstallError, confirm, lexists, readLine, safePath } from './fsutil.mjs';
import { desiredArtifacts } from './payload.mjs';
import {
  MANIFEST_REL, PENDING_REL, manifestText, readJournal, readManifest, removeFile, writeJournal, writeJson,
} from './state.mjs';

/** Cancelado na prévia: nada foi escrito (saída 3). */
export class Cancelled extends Error {}

const WRITES = new Set(['novo', 'atualizar', 'reinstalar', 'substituir']);

const out = (line = '') => process.stdout.write(`${line}\n`);

/** Um diretório no caminho até o artefato existe e não é diretório: escrever ali falharia no meio. */
function ancestorBlocked(target, rel) {
  let cur = '';
  for (const part of path.posix.dirname(rel).split('/').filter((p) => p && p !== '.')) {
    cur = cur ? `${cur}/${part}` : part;
    const full = path.join(target, cur);
    if (lexists(full) && !statSync(full).isDirectory()) return true;
  }
  return false;
}

/** Artefato novo que não cabe no alvo sem trocar algo do projeto. */
function blocked(target, a) {
  if (ancestorBlocked(target, itemPath(a))) return true;
  if (a.tipo !== 'chave') return false;
  const text = readText(target, a.arquivo);
  return text !== null && !pathIsFree(parseConfig(text, a.arquivo), a.chave, { list: Object.hasOwn(a, 'entrada') });
}

function classifyDesired(target, a, managed, journaled, createdFiles) {
  const m = managed.get(identity(a));
  const cur = inspect(target, a);
  const want = desiredMark(a);
  if (m) {
    if (!cur.present) return { kind: 'reinstalar', a };
    if (cur.mark === recordedMark(m)) return want === cur.mark ? { kind: 'ok', a, item: m } : { kind: 'atualizar', a };
    if (cur.mark === want) return { kind: 'ok', a, item: toItem(a, createdFiles) };
    return { kind: 'editado', a, item: m };
  }
  if (!cur.present) return blocked(target, a) ? { kind: 'conflito', a } : { kind: 'novo', a };
  const j = journaled.get(identity(a));
  if (j && cur.mark === recordedMark(j)) return { kind: 'adotar', a, item: j };
  // Entrada ou valor igual ao que o projeto já tem: é do projeto, e o remove nunca o tira.
  if (a.tipo === 'chave' && cur.mark === want) return { kind: 'do-projeto', a };
  return { kind: 'conflito', a };
}

function classifyRetired(target, m, mode) {
  const cur = inspect(target, m);
  if (!cur.present) return { kind: 'sumiu', a: m };
  if (cur.mark !== recordedMark(m)) return { kind: 'retirado-editado', a: m, item: m };
  return mode === 'update' ? { kind: 'retirar', a: m } : { kind: 'retirado-mantido', a: m, item: m };
}

// --- prévia e relatório ----------------------------------------------------------------------------

/** Nome do grupo na prévia: a skill, a pasta de primeiro ou segundo nível, a chave do arquivo de configuração. */
function groupOf(a) {
  if (a.tipo === 'chave') return `${a.arquivo} › ${a.chave.join('.')}`;
  if (a.tipo === 'bloco') return `${a.arquivo} (bloco)`;
  const parts = itemPath(a).split('/');
  if (a.tipo === 'link') return `${parts.slice(0, -1).join('/')}/ (links)`;
  const depth = itemPath(a).startsWith('.agents/skills/') ? 3 : 2;
  return parts.length > depth ? `${parts.slice(0, depth).join('/')}/` : itemPath(a);
}

/** Prévia agrupada do que é escrito; o que pede atenção (editado, conflito) sai item a item. */
function summarize(actions) {
  const groups = new Map();
  for (const { a } of actions) groups.set(groupOf(a), (groups.get(groupOf(a)) ?? 0) + 1);
  return [...groups].map(([name, n]) => (n > 1 ? `${name} (${n})` : name));
}

const SECTIONS = [
  ['novo', 'Escrever'],
  ['atualizar', 'Atualizar para a versão do pacote'],
  ['reinstalar', 'Reinstalar (gerenciado e ausente)'],
  ['adotar', 'Adotar (escrito por um init que falhou no meio)'],
  ['retirar', 'Remover (saiu do pacote, sem edição)'],
  ['editado', 'Editado no projeto: mantido, não é substituído'],
  ['retirado-editado', 'Saiu do pacote, mas foi editado no projeto: mantido'],
  ['conflito', 'Conflito: já existe no projeto e não é escrito nem registrado'],
];

function printActions(actions) {
  for (const [kind, title] of SECTIONS) {
    const list = actions.filter((x) => x.kind === kind);
    if (!list.length) continue;
    out(`${title}:`);
    const names = ['novo', 'atualizar', 'adotar'].includes(kind) ? summarize(list) : list.map((x) => label(x.a));
    for (const n of names) out(`  - ${n}`);
  }
}

function printBlocks(actions) {
  for (const { a } of actions.filter((x) => WRITES.has(x.kind) && x.a.tipo === 'bloco')) {
    out(`Bloco gerenciado no ${a.arquivo}:`);
    for (const line of a.conteudo.split('\n')) out(`  | ${line}`);
  }
}

function printContext(desired, harness) {
  const mcps = desired.servers.map((s) => `${s.name} ${s.argv.slice(1).join(' ')}`).join('; ');
  out(`MCPs (versão exata): ${mcps}`);
  const deny = desired.servers.flatMap((s) => s.deny.map((t) => `${s.name}/${t}`));
  if (deny.length) out(`Ferramentas negadas nos harnesses (${harness.join(', ')}): ${deny.join(', ')}; no OpenCode, também external_directory`);
  out('Requisitos: Node >= 22 no PATH; para o E2E, Playwright e navegadores no projeto (npm i -D @playwright/test && npx playwright install chromium).');
}

// --- init e update ---------------------------------------------------------------------------------

function decideEdited(actions, yes) {
  return actions.map((x) => {
    if (x.kind !== 'editado') return x;
    if (yes) return { ...x, decision: 'pular' };
    process.stdout.write(`${label(x.a)} foi editado no projeto: manter, substituir ou pular? [pular] `);
    const answer = (readLine() ?? '').trim().toLowerCase();
    out();
    if (answer === 'substituir') return { kind: 'substituir', a: x.a };
    if (answer === 'manter') return { kind: 'manter', a: x.a };
    return { ...x, decision: 'pular' };
  });
}

function failAfter() {
  const raw = process.env.K_TOOLKIT_FAIL_AFTER;
  if (raw === undefined || raw === '') return Infinity;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new InstallError(`K_TOOLKIT_FAIL_AFTER=${raw} não é inteiro`);
  return n;
}

function execute(target, actions, ctx) {
  const limit = failAfter();
  const journal = [];
  let written = 0;
  const confirmed = (item) => {
    journal.push(item);
    writeJournal(target, journal, ctx.createdDirs);
  };
  for (const x of actions) {
    if (x.kind === 'adotar') confirmed(x.item);
    if (x.kind === 'retirar') removeItem(target, x.a);
    if (!WRITES.has(x.kind)) continue;
    writeArtifact(target, x.a, ctx);
    x.item = toItem(x.a, ctx.createdFiles);
    confirmed(x.item);
    written += 1;
    if (written >= limit) throw new InstallError(`falha simulada depois de ${written} artefato(s) (K_TOOLKIT_FAIL_AFTER); rode o init de novo para retomar`);
  }
  deleteEmptyCreated(target, actions.filter((x) => x.kind === 'retirar').map((x) => x.a));
}

const KEEP_ITEM = new Set(['ok', 'editado', 'adotar', 'retirado-editado', 'retirado-mantido', ...WRITES]);

/** init e update: `mode` decide de onde vêm harness e stack e se o que saiu do pacote é removido. */
export function sync(pkg, pkgInfo, target, { mode, harness: argHarness, stack: argStack, yes }) {
  const manifest = readManifest(target);
  const journal = readJournal(target);
  if (mode === 'update' && !manifest) throw new InstallError(`${MANIFEST_REL} não existe no alvo: nada instalado para atualizar (rode o init)`);
  const harness = mode === 'update' ? manifest.harness : argHarness;
  const desired = desiredArtifacts(pkg, { harness, stack: mode === 'update' ? manifest.stack : argStack });
  for (const a of desired.artifacts) safePath(target, itemPath(a));

  const prior = [...(manifest?.itens ?? []), ...(journal?.itens ?? [])];
  const ctx = {
    createdFiles: new Set(prior.filter((i) => i.criouArquivo).map((i) => i.arquivo)),
    createdDirs: new Set([...(manifest?.diretoriosCriados ?? []), ...(journal?.diretoriosCriados ?? [])]),
  };
  const managed = new Map((manifest?.itens ?? []).map((i) => [identity(i), i]));
  const journaled = new Map((journal?.itens ?? []).map((i) => [identity(i), i]));
  const wanted = new Set(desired.artifacts.map(identity));
  let actions = [
    ...desired.artifacts.map((a) => classifyDesired(target, a, managed, journaled, ctx.createdFiles)),
    ...[...managed].filter(([id]) => !wanted.has(id)).map(([, m]) => classifyRetired(target, m, mode)),
  ];

  const header = { pacote: pkgInfo, harness, stack: desired.stack };
  const work = actions.some((x) => WRITES.has(x.kind) || x.kind === 'adotar' || x.kind === 'retirar');
  const previewItems = actions.filter((x) => KEEP_ITEM.has(x.kind) && x.item).map((x) => x.item);
  const manifestChanged = !manifest || manifestText({ ...header, itens: previewItems, diretoriosCriados: [...ctx.createdDirs] })
    !== manifestText({ ...manifest, diretoriosCriados: manifest.diretoriosCriados ?? [] });

  out(`k-toolkit ${mode} em ${target} (pacote ${pkgInfo.nome} ${pkgInfo.versao}; harness: ${harness.join(', ')})`);
  printActions(actions);
  if (!work && !manifestChanged && !actions.some((x) => x.kind === 'editado' && mode === 'update')) {
    out('Nada a fazer: a instalação já confere com o pacote.');
    return;
  }
  printBlocks(actions);
  printContext(desired, harness);
  if ((work || manifestChanged) && !yes && !confirm('Aplicar?')) throw new Cancelled();
  if (mode === 'update') actions = decideEdited(actions, yes);

  execute(target, actions, ctx);
  const itens = actions.filter((x) => KEEP_ITEM.has(x.kind) && x.item).map((x) => x.item);
  writeJson(target, MANIFEST_REL, manifestText({ ...header, itens, diretoriosCriados: [...ctx.createdDirs] }), ctx.createdDirs);
  removeFile(target, PENDING_REL);
  report(actions);
}

function report(actions) {
  const count = (k) => actions.filter((x) => x.kind === k).length;
  out(`Feito: ${actions.filter((x) => WRITES.has(x.kind)).length} escrito(s), ${count('adotar')} adotado(s), ${count('retirar')} removido(s).`);
  for (const x of actions.filter((y) => y.kind === 'editado')) out(`  editado no projeto, mantido (pular): ${label(x.a)}`);
  for (const x of actions.filter((y) => y.kind === 'manter')) out(`  editado no projeto, mantido e agora do projeto: ${label(x.a)}`);
  for (const x of actions.filter((y) => y.kind === 'retirado-editado')) out(`  saiu do pacote, editado no projeto, mantido: ${label(x.a)}`);
  for (const x of actions.filter((y) => y.kind === 'conflito')) out(`  conflito, não escrito: ${label(x.a)}`);
}

// --- remove ----------------------------------------------------------------------------------------

/** Arquivo de configuração ou de bloco criado pelo instalador e que ficou vazio sai junto. */
function deleteEmptyCreated(target, items) {
  const files = new Set(items.filter((i) => i.criouArquivo).map((i) => i.arquivo));
  for (const rel of files) {
    const text = readText(target, rel);
    if (text === null) continue;
    const empty = rel.endsWith('.md') ? text.trim() === '' : configIsEmpty(text, rel);
    if (empty) unlinkSync(safePath(target, rel));
  }
}

function removeCreatedDirs(target, dirs) {
  const byDepth = [...new Set(dirs)].sort((a, b) => b.split('/').length - a.split('/').length || (a < b ? 1 : -1));
  for (const rel of byDepth) {
    const full = safePath(target, rel);
    if (lexists(full) && lstatSync(full).isDirectory() && readdirSync(full).length === 0) rmdirSync(full);
  }
}

export function remove(target, { yes }) {
  const manifest = readManifest(target);
  if (!manifest) {
    out(`Nada instalado: ${MANIFEST_REL} não existe no alvo.`);
    return;
  }
  for (const dir of manifest.diretoriosCriados ?? []) safePath(target, dir);
  const actions = manifest.itens.map((item) => {
    const cur = inspect(target, item);
    if (!cur.present) return { kind: 'sumiu', a: item };
    return cur.mark === recordedMark(item) ? { kind: 'retirar', a: item } : { kind: 'editado', a: item, item };
  });

  out(`k-toolkit remove em ${target}`);
  printActions(actions);
  if (!yes && !confirm('Remover?')) throw new Cancelled();

  const removed = actions.filter((x) => x.kind === 'retirar').map((x) => x.a);
  for (const item of removed) removeItem(target, item);
  deleteEmptyCreated(target, removed);
  const kept = actions.filter((x) => x.kind === 'editado').map((x) => x.item);
  if (kept.length) {
    writeJson(target, MANIFEST_REL, manifestText({ ...manifest, itens: kept, diretoriosCriados: manifest.diretoriosCriados ?? [] }), new Set());
  } else {
    removeFile(target, MANIFEST_REL);
  }
  removeFile(target, PENDING_REL);
  removeCreatedDirs(target, manifest.diretoriosCriados ?? []);
  out(`Feito: ${removed.length} removido(s).`);
  for (const x of actions.filter((y) => y.kind === 'editado')) out(`  editado no projeto, mantido: ${label(x.a)}`);
}
