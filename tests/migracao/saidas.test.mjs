// Fatia 5c de docs/implemented/processo/k-toolkit-migracao.md (saídas e README): critérios 3, 4 e 5, lidos do
// artefato cru (árvore de arquivos, bytes de cada linha, tabela de toolkit/compatibility.md).
//
// Os nomes procurados são montados por concatenação: a varredura dos critérios 3 e 4 cobre tests/, e um literal
// aqui casaria com o próprio teste, que então nunca ficaria verde.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HARNESSES, RESULTS, allPassed, parseTable, realRows } from '../multiharness/compat-rows.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);

const ECC_SYNC = 'ecc' + '-sync';
const SYNC_CMD = 'sync-ecc' + '-tools';
const OLD_TASK = 'k0d3r' + '-task';
const NEW_TASK = '/k-task';
// Nota que a spec manda pôr nas linhas históricas de tabela de docs/implemented/.
const HISTORY_NOTE = 'removido em 2026-12 (`k-toolkit-migracao.md`)';
// Os caminhos da busca do critério 3, que o critério 4 repete.
const SEARCH_PATHS = ['.claude', '.agents', 'scripts', 'tests', 'toolkit', 'AGENTS.md', 'CLAUDE.md', 'README.md'];

const COMPAT = at('toolkit', 'compatibility.md');
const OLD_TASK_CMD = at('.claude', 'commands', `${OLD_TASK}.md`);

/** Arquivos regulares versionados ou não ignorados sob os caminhos dados (links simbólicos e ausentes ficam fora). */
function listFiles(paths) {
  const r = spawnSync('git', ['ls-files', '-z', '-co', '--exclude-standard', '--', ...paths], {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  assert.equal(r.status, 0, `git ls-files saiu com ${r.status}: ${r.stderr}`);
  const files = [...new Set(r.stdout.split('\0').filter(Boolean))].filter((rel) => {
    const abs = at(rel);
    return existsSync(abs) && lstatSync(abs).isFile();
  });
  // Uma busca sobre zero arquivos responde "nada achado" para qualquer pergunta.
  for (const p of paths) {
    assert.ok(files.some((f) => f === p || f.startsWith(`${p}/`)), `a busca não achou nenhum arquivo em ${p}`);
  }
  return files;
}

/** Cada linha que contém uma das agulhas: [arquivo relativo, número da linha, texto da linha]. */
function hits(files, needles) {
  const out = [];
  for (const rel of files) {
    const text = readFileSync(at(rel), 'utf8');
    text.split('\n').forEach((line, i) => {
      if (needles.some((n) => line.includes(n))) out.push([rel, i + 1, line]);
    });
  }
  return out;
}

const show = (list) => list.map(([f, n, line]) => `${f}:${n}: ${line.trim().slice(0, 160)}`);

function compatRows() {
  assert.ok(existsSync(COMPAT), 'toolkit/compatibility.md não existe');
  const t = parseTable(readFileSync(COMPAT, 'utf8'));
  for (const col of ['ensaio', 'data', 'so', 'harness', 'node', 'comando', 'resultado']) {
    assert.ok(t.header.includes(col), `tabela de toolkit/compatibility.md sem a coluna "${col}": ${t.header.join(' | ')}`);
  }
  return t.rows;
}

// --- critério 3: saída do ECC -------------------------------------------------------------------------------

test(`critério 3: o comando /${SYNC_CMD} não existe mais`, () => {
  const cmd = at('.claude', 'commands', `${SYNC_CMD}.md`);
  assert.equal(existsSync(cmd), false, `${path.relative(ROOT, cmd)} ainda existe`);
});

test(`critério 3: scripts/${ECC_SYNC}/ não existe mais (script e testes)`, () => {
  const dir = at('scripts', ECC_SYNC);
  assert.equal(existsSync(dir), false, `scripts/${ECC_SYNC}/ ainda existe`);
});

test(`critério 3: .claude/${ECC_SYNC}/ não existe mais (catálogo e manifesto)`, () => {
  const dir = at('.claude', ECC_SYNC);
  assert.equal(existsSync(dir), false, `.claude/${ECC_SYNC}/ ainda existe`);
});

test(`critério 3: nenhum ${ECC_SYNC}.md no repositório (nem em docs/implemented/processo/)`, () => {
  assert.equal(existsSync(at('docs', 'implemented', 'processo', `${ECC_SYNC}.md`)), false,
    `docs/implemented/processo/${ECC_SYNC}.md ainda existe`);
  const r = spawnSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, 0, r.stderr);
  const all = r.stdout.split('\0').filter(Boolean);
  assert.ok(all.length > 0, 'git ls-files não listou nenhum arquivo');
  assert.deepEqual(all.filter((f) => path.posix.basename(f) === `${ECC_SYNC}.md` && existsSync(at(f))), []);
});

test(`critério 3: a busca por ${ECC_SYNC} e ${SYNC_CMD} nos arquivos não ignorados de ${SEARCH_PATHS.join(', ')} não acha nada`, () => {
  const found = hits(listFiles(SEARCH_PATHS), [ECC_SYNC, SYNC_CMD]);
  assert.deepEqual(show(found), []);
});

test(`critério 3: em docs/implemented/, ${ECC_SYNC} e ${SYNC_CMD} só aparecem em linhas históricas de tabela com a nota de remoção`, () => {
  // As specs do K Toolkit descrevem a remoção e ficam fora desde a graduação (2026-12-07).
  const found = hits(listFiles(['docs/implemented']), [ECC_SYNC, SYNC_CMD]).filter(([f]) => !/k-toolkit-[^/]*\.md$/.test(f));
  const unmarked = found.filter(([, , line]) => !(line.trim().startsWith('|') && line.includes(HISTORY_NOTE)));
  assert.deepEqual(show(unmarked), [], `linha fora de tabela ou sem a nota "${HISTORY_NOTE}"`);
});

// A spec (› Saída do ECC): o hook de abertura passa a se chamar scripts/hooks/docs-staleness.mjs e só avisa dos
// docs desatualizados. Rodado como o Claude Code roda: processo próprio, raiz em CLAUDE_PROJECT_DIR.
function gitProject(files) {
  const root = mkdtempSync(path.join(tmpdir(), 'docs-staleness-'));
  const date = '2026-01-01T12:00:00Z';
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date };
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { env, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    writeFileSync(path.join(root, rel), text);
  }
  git('add', '-A');
  git('-c', 'user.email=t@example.com', '-c', 'user.name=T', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init');
  return root;
}

test('critério 3: o hook de abertura é scripts/hooks/docs-staleness.mjs, e o nome antigo saiu', () => {
  assert.ok(existsSync(at('scripts', 'hooks', 'docs-staleness.mjs')), 'scripts/hooks/docs-staleness.mjs não existe');
  assert.equal(existsSync(at('scripts', 'hooks', 'toolset-staleness.mjs')), false, 'scripts/hooks/toolset-staleness.mjs ainda existe');
  const settings = readFileSync(at('.claude', 'settings.json'), 'utf8');
  assert.match(settings, /scripts\/hooks\/docs-staleness\.mjs/, '.claude/settings.json não chama o hook renomeado');
  assert.doesNotMatch(settings, /toolset-staleness/, '.claude/settings.json ainda chama o hook pelo nome antigo');
});

test('critério 3: com um manifesto de sync velho no projeto, o hook não fala de sync, sai com 0 e ainda avisa dos docs', () => {
  const script = at('scripts', 'hooks', 'docs-staleness.mjs');
  assert.ok(existsSync(script), 'scripts/hooks/docs-staleness.mjs não existe');
  // O manifesto velho é a entrada que o hook antigo transformava em aviso de sync; o doc nunca conferido é a
  // entrada do aviso que fica.
  const root = gitProject({
    'src/a.js': 'v1\n',
    'docs/implemented/nunca.md': '# Nunca\n\nDescreve `src/a.js`.\n',
    [`.claude/${ECC_SYNC}/manifest.json`]: JSON.stringify({ syncedAt: '2020-01-01', syncStaleDays: 30 }),
  });
  try {
    const r = spawnSync(process.execPath, [script], {
      env: { ...process.env, CLAUDE_PROJECT_DIR: root }, encoding: 'utf8', timeout: 20000,
    });
    assert.equal(r.status, 0, `saiu com ${r.status}: ${r.stderr}`);
    const lines = r.stdout.split('\n').filter(Boolean);
    assert.deepEqual(lines.filter((l) => /sync|ECC/i.test(l) || l.includes(SYNC_CMD)), [], 'o hook ainda fala do sync com o ECC');
    assert.ok(lines.some((l) => /\bdocs?\b/i.test(l) && /\b1 nunca conferidos?\b/.test(l)),
      `o hook não avisou do doc nunca conferido: ${JSON.stringify(r.stdout)}`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// --- critério 4: saída do comando antigo ---------------------------------------------------------------------

// A spec (› Saída do comando antigo): se algum ensaio não passou, a remoção não roda e a sessão pergunta. Nesse
// ramo, o comando fica, e o teste do portão (abaixo) é quem confere isso.
const allTrialsPassed = () => {
  const rows = compatRows();
  return HARNESSES.every((h) => allPassed(rows, h));
};

test(`critério 4: com T1–T7 "passou" nos dois harnesses, .claude/commands/${OLD_TASK}.md não existe mais`, () => {
  if (!allTrialsPassed()) return;
  assert.equal(existsSync(OLD_TASK_CMD), false, `.claude/commands/${OLD_TASK}.md ainda existe`);
});

test(`critério 4: sem /${OLD_TASK}, compatibility.md tem T1–T7 sem spike com "passou" nos dois harnesses`, () => {
  const rows = compatRows();
  // Controle: com uma linha T3 sem spike de cada harness trocada para "falhou", a regra deixa de ler "passou".
  for (const harness of HARNESSES) {
    const target = realRows(rows, 'T3', harness).at(-1);
    assert.ok(target, `controle: sem linha T3 sem spike de ${harness}`);
    const mutated = rows.map((r) => (r === target ? { ...r, resultado: 'falhou' } : r));
    assert.equal(allPassed(mutated, harness), false, `controle: ${harness} com T3 "falhou" ainda lê tudo "passou"`);
  }

  if (existsSync(OLD_TASK_CMD)) return;
  for (const harness of HARNESSES) {
    assert.equal(allPassed(rows, harness), true, `/${OLD_TASK} saiu, mas ${harness} não tem T1–T7 sem spike todos com "passou"`);
  }
});

test(`critério 4: com T1–T7 "passou" nos dois harnesses, a busca por ${OLD_TASK} nos arquivos não ignorados de ${SEARCH_PATHS.join(', ')} só acha a nota de troca do README e a procedência da k-task`, () => {
  if (!allTrialsPassed()) return;
  const found = hits(listFiles(SEARCH_PATHS), [OLD_TASK]);
  // Exceção do critério 4 (decisão da pessoa, 2026-12-07): a procedência da k-task em toolkit/catalog.json
  // (origem.nomeOriginal) e o teste da spec 3 que a confere.
  const provenance = ([f, , line]) => line.includes('nomeOriginal')
    && (f === 'toolkit/catalog.json' || f === 'tests/lifecycle/k-task.test.mjs');
  const note = ([f, , line]) => f === 'README.md' && line.includes(NEW_TASK);
  assert.deepEqual(show(found.filter((h) => !provenance(h) && !note(h))), []);
  assert.ok(found.some(note), `o README não tem a nota de troca /${OLD_TASK} → ${NEW_TASK}`);
});

// --- critério 5: reconferência T1, T2 e T6 -------------------------------------------------------------------

// Linhas sem spike de cada ensaio e harness na tabela ao fim da fatia 5b (commit 78d990c). A spec diz que as
// linhas de reconferência "entram" no compatibility.md: são as que passam desta contagem, na ordem da tabela.
const BEFORE_5C = {
  T1: { 'Claude Code': 2, OpenCode: 2 },
  // A falha do T2 do OpenCode com o executor a6eacac é de antes da 5c: era prosa ao fim da 5b e entrou na tabela,
  // no lugar dela, em 272b153.
  T2: { 'Claude Code': 2, OpenCode: 2 },
  T6: { 'Claude Code': 2, OpenCode: 2 },
};

for (const trial of Object.keys(BEFORE_5C)) {
  test(`critério 5: compatibility.md tem linha nova de reconferência ${trial}, de projeto instalado, com data e versões`, () => {
    const rows = compatRows();
    const fresh = HARNESSES.flatMap((h) => realRows(rows, trial, h).slice(BEFORE_5C[trial][h]));
    assert.ok(fresh.length > 0, `nenhuma linha ${trial} sem spike além das que já existiam ao fim da fatia 5b`);
    for (const row of fresh) {
      const where = `${trial} ${row.harness}`;
      assert.match(row.data, /^\d{4}-\d{2}-\d{2}$/, `${where}: Data fora de AAAA-MM-DD: "${row.data}"`);
      assert.match(row.so, /\b(macOS|Linux)\b/, `${where}: SO sem macOS ou Linux: "${row.so}"`);
      assert.match(row.harness, /\d+\.\d+\.\d+/, `${where}: Harness sem versão x.y.z: "${row.harness}"`);
      assert.match(row.node, /\d+\.\d+\.\d+/, `${where}: Node sem versão x.y.z: "${row.node}"`);
      assert.match(row.comando, new RegExp(`real/trials\\.mjs\\b.*--trial ${trial}\\b`), `${where}: Comando não é o executor da instalação real: "${row.comando}"`);
      assert.ok(RESULTS.some((r) => row.resultado.startsWith(r)), `${where}: Resultado fora de ${RESULTS}: "${row.resultado}"`);
    }
  });
}
