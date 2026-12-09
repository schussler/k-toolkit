// init, update e remove (spec docs/implemented/processo/k-toolkit-instalador.md): classificam cada artefato
// contra o manifesto, o diário e o disco, mostram a prévia, pedem confirmação e só então escrevem. Toda leitura
// e conferência de caminho acontece antes da primeira escrita; a escrita segue a ordem do payload, e cada
// artefato é conferido de novo logo antes de ser escrito.
import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import {
  desiredMark, editTexts, identity, inspect, itemPath, label, readText, recordedMark, removeItem, toItem, writeArtifact,
} from './artifacts.mjs';
import { configIsEmpty, parseConfig, pathIsFree } from './config.mjs';
import { lineDiff } from './diff.mjs';
import { InstallError, confirm, lexists, readLine, safePath, show } from './fsutil.mjs';
import { HARNESSES, desiredArtifacts } from './payload.mjs';
import { GENERATED } from '../render/plan.mjs';
import {
  MANIFEST_REL, PENDING_REL, manifestText, readJournal, readManifest, removeFile, writeJournal, writeJson,
} from './state.mjs';

/** Cancelado na prévia: nada foi escrito (saída 3). */
export class Cancelled extends Error {}

const WRITES = new Set(['novo', 'atualizar', 'reinstalar', 'substituir', 'semente']);
const REMOVALS = new Set(['retirar', 'remover']);
const KEEP_ITEM = new Set(['ok', 'editado', 'adotar', 'retirado-editado', 'retirado-mantido', 'retirado-chamado', 'novo', 'atualizar', 'reinstalar', 'substituir']);

const out = (line = '') => process.stdout.write(`${line}\n`);

// --- classificação ---------------------------------------------------------------------------------

/** Um diretório no caminho até o artefato existe e não é diretório de verdade (arquivo ou link). */
function ancestorBlocked(target, rel) {
  let cur = '';
  for (const part of path.posix.dirname(rel).split('/').filter((p) => p && p !== '.')) {
    cur = cur ? `${cur}/${part}` : part;
    const full = path.join(target, cur);
    // Link no caminho conta: escrever através dele mudaria outro lugar do projeto do que a prévia diz.
    if (lexists(full) && !lstatSync(full).isDirectory()) return true;
  }
  return false;
}

/** O artefato ausente não cabe no alvo sem trocar algo do projeto. */
function blocked(target, a) {
  if (ancestorBlocked(target, itemPath(a))) return true;
  if (a.tipo !== 'chave') return false;
  const text = readText(target, a.arquivo);
  return text !== null && !pathIsFree(parseConfig(text, a.arquivo), a.chave, { list: Object.hasOwn(a, 'entrada') });
}

const seenOf = (cur) => ({ present: cur.present, mark: cur.mark ?? null });

function classifyDesired(target, a, { managed, fromJournal, mode, createdFiles }) {
  const cur = inspect(target, a);
  const seen = seenOf(cur);
  if (a.semente) {
    if (cur.present || mode !== 'init') return { kind: 'semente-existe', a };
    return blocked(target, a) ? { kind: 'conflito', a } : { kind: 'semente', a, seen };
  }
  const id = identity(a);
  const m = managed.get(id);
  const want = desiredMark(a);
  if (m) {
    if (!cur.present) return blocked(target, a) ? { kind: 'conflito', a } : { kind: 'reinstalar', a, seen };
    const okKind = fromJournal.has(id) ? 'adotar' : 'ok';
    if (cur.mark === recordedMark(m)) return want === cur.mark ? { kind: okKind, a, item: m } : { kind: 'atualizar', a, seen };
    if (cur.mark === want) return { kind: okKind, a, item: toItem(a, createdFiles) };
    return { kind: 'editado', a, item: m, seen };
  }
  if (!cur.present) return blocked(target, a) ? { kind: 'conflito', a } : { kind: 'novo', a, seen };
  // Valor ou entrada igual ao que o projeto já declara: é do projeto, e o remove nunca o tira.
  if (a.tipo === 'chave' && cur.mark === want) return { kind: 'do-projeto', a };
  return { kind: 'conflito', a };
}

function classifyRetired(target, m, mode) {
  const cur = inspect(target, m);
  if (!cur.present) return { kind: 'sumiu', a: m };
  if (cur.mark !== recordedMark(m)) return { kind: 'retirado-editado', a: m, item: m };
  return mode === 'update' ? { kind: 'retirar', a: m, seen: seenOf(cur) } : { kind: 'retirado-mantido', a: m, item: m };
}

/**
 * Arquivo que saiu do pacote e que uma entrada de configuração mantida (editada no projeto) ainda cita, como o
 * script de um hook renomeado: apagá-lo deixaria a entrada apontando para nada. Fica enquanto ela ficar.
 */
function keepCalled(actions) {
  const kept = actions.filter((x) => x.kind === 'retirado-editado' && x.a.tipo === 'chave' && Object.hasOwn(x.a, 'entrada'))
    .map((x) => JSON.stringify(x.a.entrada));
  return actions.map((x) => (x.kind === 'retirar' && x.a.tipo === 'arquivo' && kept.some((t) => t.includes(itemPath(x.a)))
    ? { kind: 'retirado-chamado', a: x.a, item: x.a }
    : x));
}

/**
 * Itens do diário que ainda conferem com o disco e que o manifesto não tem: são prova de posse de uma execução
 * que falhou no meio. O que não confere mais cai fora e, se o pacote ainda o quer, vira conflito.
 */
function journalOwned(target, journal, manifestIds) {
  const owned = new Map();
  for (const item of journal?.itens ?? []) {
    const id = identity(item);
    if (manifestIds.has(id)) continue;
    const cur = inspect(target, item);
    if (cur.present && cur.mark === recordedMark(item)) owned.set(id, item);
  }
  return owned;
}

// --- prévia e relatório ----------------------------------------------------------------------------

/** Nome do grupo na prévia: a skill, a pasta de primeiro ou segundo nível, a chave do arquivo de configuração. */
function groupOf(a) {
  if (a.tipo === 'chave') return show(`${a.arquivo} › ${a.chave.join('.')}`);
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

const GROUPED = new Set(['semente', 'novo', 'atualizar', 'adotar', 'remover']);

function sections(mode) {
  return [
    ['semente', 'Criar (esqueleto de docs/; passa a ser do projeto, fora do manifesto)'],
    ['novo', 'Escrever'],
    ['atualizar', 'Atualizar para a versão do pacote'],
    ['reinstalar', 'Reinstalar (gerenciado e ausente)'],
    ['adotar', 'Adotar (escrito por uma execução que falhou no meio)'],
    ['retirar', 'Remover (saiu do pacote, sem edição)'],
    ['remover', 'Remover'],
    ['editado', mode === 'update'
      ? 'Editado no projeto (pergunta item a item, com a diferença; --yes e fim da entrada pulam)'
      : 'Editado no projeto: mantido'],
    ['retirado-editado', 'Saiu do pacote, mas foi editado no projeto: mantido'],
    ['retirado-mantido', 'Saiu do pacote: mantido até o próximo update'],
    ['retirado-chamado', 'Saiu do pacote, mas uma entrada mantida acima ainda o chama: mantido'],
    ['sumiu', 'Já ausente no projeto: sai do manifesto'],
    ['conflito', 'Conflito: já existe no projeto e não é escrito nem registrado'],
  ];
}

function printActions(actions, mode) {
  for (const [kind, title] of sections(mode)) {
    const list = actions.filter((x) => x.kind === kind);
    if (!list.length) continue;
    out(`${title}:`);
    const names = GROUPED.has(kind) ? summarize(list) : list.map((x) => label(x.a));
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
  const mcps = desired.servers.map((s) => `${s.name} pnpm dlx ${s.argv.slice(1).join(' ')}`).join('; ');
  out(`MCPs (versão exata, pnpm dlx): ${mcps}`);
  const deny = desired.servers.flatMap((s) => s.deny.map((t) => `${s.name}/${t}`));
  if (deny.length) out(`Ferramentas que pedem aprovação no OpenCode e são negadas no Claude (${harness.join(', ')}): ${deny.join(', ')}; no OpenCode, o diretório externo é liberado`);
  out('Requisitos: Node >= 22 e pnpm >= 9 no PATH (os MCPs rodam pnpm dlx); para o E2E, @playwright/test no projeto (pnpm add -D @playwright/test) e navegadores (pnpm exec playwright install chromium).');
}

function printHeaderChange(manifest, header) {
  if (!manifest) return;
  for (const key of ['harness', 'stack']) {
    const before = manifest[key].join(', ') || '(nenhuma)';
    const after = header[key].join(', ') || '(nenhuma)';
    if (before !== after) out(`Manifesto: ${key} ${before} → ${after}`);
  }
}

function report(actions) {
  const count = (k) => actions.filter((x) => x.kind === k).length;
  const removed = actions.filter((x) => REMOVALS.has(x.kind)).length;
  out(`Feito: ${actions.filter((x) => WRITES.has(x.kind)).length} escrito(s), ${count('adotar')} adotado(s), ${removed} removido(s).`);
  for (const x of actions.filter((y) => y.kind === 'reinstalar')) out(`  reinstalado: ${label(x.a)}`);
  for (const x of actions.filter((y) => y.kind === 'editado')) out(`  editado no projeto, mantido: ${label(x.a)}`);
  for (const x of actions.filter((y) => y.kind === 'manter')) out(`  editado no projeto, mantido e agora do projeto: ${label(x.a)}`);
  for (const x of actions.filter((y) => y.kind === 'retirado-editado')) out(`  saiu do pacote, editado no projeto, mantido: ${label(x.a)}`);
  for (const x of actions.filter((y) => y.kind === 'retirado-chamado')) out(`  saiu do pacote, mantido porque uma entrada mantida o chama: ${label(x.a)}`);
  for (const x of actions.filter((y) => y.kind === 'conflito')) out(`  conflito, não escrito: ${label(x.a)}`);
}

// --- execução --------------------------------------------------------------------------------------

function decideEdited(target, actions, yes) {
  return actions.map((x) => {
    if (x.kind !== 'editado') return x;
    if (yes) return x;
    const { atual, pacote } = editTexts(target, x.a);
    out(`${label(x.a)} foi editado no projeto. Diferença (- projeto, + pacote):`);
    for (const line of lineDiff(atual, pacote)) out(`    ${line}`);
    process.stdout.write('manter, substituir ou pular? [pular] ');
    const answer = (readLine() ?? '').trim().toLowerCase();
    out();
    if (answer === 'substituir') return { kind: 'substituir', a: x.a, seen: x.seen };
    if (answer === 'manter') return { kind: 'manter', a: x.a };
    return x;
  });
}

function failAfter() {
  const raw = process.env.K_TOOLKIT_FAIL_AFTER;
  if (raw === undefined || raw === '') return Infinity;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new InstallError(`K_TOOLKIT_FAIL_AFTER=${raw} não é inteiro`);
  return n;
}

/** Cria a pasta do projeto novo e o repositório git; falha é recusa explícita, não continuação silenciosa. */
function createTarget(target) {
  try {
    mkdirSync(target, { recursive: true });
  } catch (err) {
    throw new InstallError(`não deu para criar ${target} (${err.code ?? 'erro'}): ${err.message}`);
  }
  const r = spawnSync('git', ['init', '-q'], { cwd: target, encoding: 'utf8' });
  if (r.error?.code === 'ENOENT') {
    throw new InstallError(`git não encontrado no PATH: ${target} foi criada, mas o repositório não; instale git e rode o init de novo`);
  }
  if (r.status !== 0) throw new InstallError(`git init falhou em ${target}: ${(r.stderr ?? '').trim() || `saída ${r.status}`}`);
}

/** O artefato continua como estava na prévia; senão, para antes de escrever (a pessoa confirmou outra coisa). */
function recheck(target, x) {
  const now = seenOf(inspect(target, x.a));
  if (now.present !== x.seen.present || now.mark !== x.seen.mark) {
    throw new InstallError(`${label(x.a)} mudou depois da prévia; parei antes de escrevê-lo (rode o comando de novo)`);
  }
}

/** Escreve e remove na ordem do payload; o diário guarda cada item confirmado, inclusive os de antes. */
function execute(target, actions, ctx, owned) {
  const limit = failAfter();
  const journal = new Map(owned);
  let written = 0;
  for (const x of actions) {
    if (REMOVALS.has(x.kind)) {
      recheck(target, x);
      removeItem(target, x.a);
      continue;
    }
    if (!WRITES.has(x.kind)) continue;
    recheck(target, x);
    writeArtifact(target, x.a, ctx);
    if (x.kind !== 'semente') {
      x.item = toItem(x.a, ctx.createdFiles);
      journal.set(identity(x.item), x.item);
      writeJournal(target, [...journal.values()], ctx.createdDirs);
    }
    written += 1;
    if (written >= limit) throw new InstallError(`falha simulada depois de ${written} artefato(s) (K_TOOLKIT_FAIL_AFTER); rode o init de novo para retomar`);
  }
  deleteEmptyCreated(target, actions.filter((x) => REMOVALS.has(x.kind)).map((x) => x.a));
  removeCreatedDirs(target, ctx.createdDirs);
}

const union = (all, ...lists) => all.filter((x) => lists.some((l) => l.includes(x)));
const unionIds = (...lists) => [...new Set(lists.flat())].sort();

/** init e update. No init sobre instalação existente, harness e stack somam aos do manifesto: nunca encolhem. */
export function sync(pkg, pkgInfo, target, { mode, harness: argHarness, stack: argStack, yes, create = false }) {
  const manifest = readManifest(target);
  const journal = readJournal(target);
  if (mode === 'update' && !manifest) throw new InstallError(`${MANIFEST_REL} não existe no alvo: nada instalado para atualizar (rode o init)`);
  const harness = mode === 'update' ? manifest.harness : union(HARNESSES, argHarness, manifest?.harness ?? []);
  const stack = mode === 'update' ? manifest.stack : unionIds(argStack, manifest?.stack ?? []);
  const desired = desiredArtifacts(pkg, { harness, stack, typed: mode === 'update' ? [] : argStack });
  for (const a of desired.artifacts) safePath(target, itemPath(a));

  const manifestIds = new Set((manifest?.itens ?? []).map(identity));
  const owned = journalOwned(target, journal, manifestIds);
  const managed = new Map([...(manifest?.itens ?? []).map((i) => [identity(i), i]), ...owned]);
  const prior = [...managed.values()];
  const ctx = {
    createdFiles: new Set(prior.filter((i) => i.criouArquivo).map((i) => i.arquivo)),
    createdDirs: new Set([...(manifest?.diretoriosCriados ?? []), ...(journal?.diretoriosCriados ?? [])]),
  };
  const wanted = new Set(desired.artifacts.map(identity));
  const state = { managed, fromJournal: owned, mode, createdFiles: ctx.createdFiles };
  let actions = keepCalled([
    ...desired.artifacts.map((a) => classifyDesired(target, a, state)),
    ...[...managed].filter(([id]) => !wanted.has(id)).map(([, m]) => classifyRetired(target, m, mode)),
  ]);

  const header = { pacote: pkgInfo, harness, stack: desired.stack };
  const work = actions.some((x) => WRITES.has(x.kind) || x.kind === 'adotar' || REMOVALS.has(x.kind) || x.kind === 'sumiu');
  const previewItems = actions.filter((x) => KEEP_ITEM.has(x.kind) && x.item).map((x) => x.item);
  const manifestChanged = !manifest || manifestText({ ...header, itens: previewItems, diretoriosCriados: [...ctx.createdDirs] })
    !== manifestText(manifest);
  const asks = mode === 'update' && actions.some((x) => x.kind === 'editado');

  out(`k-toolkit ${mode} em ${target} (pacote ${pkgInfo.nome} ${pkgInfo.versao}; harness: ${harness.join(', ')})`);
  for (const d of desired.dropped) out(`Aviso: ${d.id} sai do manifesto, porque o pacote não o instala mais por --with (${d.reason})`);
  if (create) {
    out(`Criar pasta: ${target}`);
    out(`git init: ${target}`);
  }
  printActions(actions, mode);
  printHeaderChange(manifest, header);
  if (!work && !manifestChanged && !asks) {
    const conflicts = actions.filter((x) => x.kind === 'conflito').length;
    out(conflicts
      ? `Nada a escrever; ${conflicts} conflito(s) acima seguem sem resolver (o doctor os aponta).`
      : 'Nada a fazer: a instalação já confere com o pacote.');
    return;
  }
  printBlocks(actions);
  printContext(desired, harness);
  if ((work || manifestChanged) && !yes && !confirm('Aplicar?')) throw new Cancelled();
  if (mode === 'update') actions = decideEdited(target, actions, yes);

  if (create) createTarget(target);
  execute(target, actions, ctx, owned);
  const itens = actions.filter((x) => KEEP_ITEM.has(x.kind) && x.item).map((x) => x.item);
  writeJson(target, MANIFEST_REL, manifestText({ ...header, itens, diretoriosCriados: [...ctx.createdDirs] }), ctx.createdDirs);
  removeFile(target, PENDING_REL);
  report(actions);
}

// --- remove ----------------------------------------------------------------------------------------

/** Arquivo de configuração ou de bloco criado pelo instalador e que ficou vazio sai junto. */
/**
 * Arquivo criado pelo toolkit só é apagado se ficou sem nada além do que o toolkit escreveu. Em TOML, um
 * comentário da pessoa não muda o parse, mas é conteúdo dela: o arquivo fica.
 */
function deleteEmptyCreated(target, items) {
  const files = new Set(items.filter((i) => i.criouArquivo).map((i) => i.arquivo));
  for (const rel of files) {
    const text = readText(target, rel);
    if (text === null) continue;
    const empty = rel.endsWith('.md') ? text.trim() === ''
      : rel.endsWith('.toml') ? configIsEmpty(text, rel) && text.split('\n').every((l) => !l.trim() || l.trim() === `# ${GENERATED}`)
        : configIsEmpty(text, rel);
    if (empty) unlinkSync(safePath(target, rel));
  }
}

/** Diretórios criados pelo instalador que ficaram vazios saem, do mais fundo ao mais raso, e deixam o registro. */
function removeCreatedDirs(target, dirs) {
  const byDepth = [...dirs].sort((a, b) => b.split('/').length - a.split('/').length || (a < b ? 1 : -1));
  for (const rel of byDepth) {
    const full = safePath(target, rel);
    if (!lexists(full)) {
      dirs.delete(rel);
      continue;
    }
    if (lstatSync(full).isDirectory() && readdirSync(full).length === 0) {
      rmdirSync(full);
      dirs.delete(rel);
    }
  }
}

/** Tira o que o manifesto e o diário provam ser do instalador; o editado fica e é relatado. */
export function remove(target, { yes }) {
  const manifest = readManifest(target);
  const journal = readJournal(target);
  if (!manifest && !journal) {
    out(`Nada instalado: ${MANIFEST_REL} e ${PENDING_REL} não existem no alvo.`);
    return;
  }
  const items = new Map((manifest?.itens ?? []).map((i) => [identity(i), i]));
  for (const i of journal?.itens ?? []) if (!items.has(identity(i))) items.set(identity(i), i);
  const dirs = new Set([...(manifest?.diretoriosCriados ?? []), ...(journal?.diretoriosCriados ?? [])]);
  const actions = [...items.values()].map((item) => {
    const cur = inspect(target, item);
    if (!cur.present) return { kind: 'sumiu', a: item };
    return cur.mark === recordedMark(item) ? { kind: 'remover', a: item, seen: seenOf(cur) } : { kind: 'editado', a: item, item };
  });

  out(`k-toolkit remove em ${target}${manifest ? '' : ` (sem manifesto: itens de ${PENDING_REL}, de um init que falhou no meio)`}`);
  printActions(actions, 'remove');
  if (!yes && !confirm('Remover?')) throw new Cancelled();

  const removed = actions.filter((x) => x.kind === 'remover');
  for (const x of removed) {
    recheck(target, x);
    removeItem(target, x.a);
  }
  deleteEmptyCreated(target, removed.map((x) => x.a));
  const kept = actions.filter((x) => x.kind === 'editado').map((x) => x.item);
  removeFile(target, MANIFEST_REL);
  removeFile(target, PENDING_REL);
  // O editado continua com prova de posse: no manifesto, ou no diário quando só havia diário.
  if (kept.length && manifest) writeJson(target, MANIFEST_REL, manifestText({ ...manifest, itens: kept, diretoriosCriados: [...dirs] }), new Set());
  if (kept.length && !manifest) writeJournal(target, kept, dirs);
  removeCreatedDirs(target, dirs);
  out(`Feito: ${removed.length} removido(s).`);
  for (const x of actions.filter((y) => y.kind === 'editado')) out(`  editado no projeto, mantido: ${label(x.a)}`);
}
