import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { docsMessage, docsLine } from './docs-staleness.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'docs-staleness.mjs');
const SCRIPTS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function gitRepo(files, date) {
  const root = mkdtempSync(path.join(tmpdir(), 'staleness-docs-'));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_COMMITTER_DATE: `${date}T12:00:00Z`, GIT_AUTHOR_DATE: `${date}T12:00:00Z` };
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

const NEVER_CHECKED = { 'src/a.js': 'v1\n', 'docs/implemented/never.md': '# Never\n\nDescribes `src/a.js`.\n' };
const DOCS_LINE = 'docs: 0 com código alterado desde a última conferência, 1 nunca conferidos (k-audit-docs)';

test('docsMessage is one line with both counts, and null when there is nothing to say', () => {
  assert.equal(docsMessage({ stale: 2, never: 3 }), 'docs: 2 com código alterado desde a última conferência, 3 nunca conferidos (k-audit-docs)');
  assert.equal(docsMessage({ stale: 0, never: 0 }), null);
  assert.equal(docsMessage(null), null);
});

test('the hook prints only the docs line, and nothing for docs that are current', () => {
  const root = gitRepo(NEVER_CHECKED, '2026-01-01');
  // execFileSync lança se o código de saída não for 0: chegar ao retorno já prova o exit 0.
  const out = execFileSync(process.execPath, [SCRIPT], { env: { ...process.env, CLAUDE_PROJECT_DIR: root }, encoding: 'utf8' });
  assert.deepEqual(out.split('\n').filter(Boolean), [DOCS_LINE]);

  const current = gitRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/ok.md': '---\nconferido-em: 2026-01-01\n---\n# Ok\n\n`src/a.js`\n',
  }, '2026-01-01');
  assert.equal(docsLine(current), null);
  assert.equal(execFileSync(process.execPath, [SCRIPT], { env: { ...process.env, CLAUDE_PROJECT_DIR: current }, encoding: 'utf8' }), '');
});

test('the docs line never breaks the session: no git, an error or a slow count print nothing', () => {
  assert.equal(docsLine(mkdtempSync(path.join(tmpdir(), 'no-git-'))), null, 'not a git repository');
  assert.equal(docsLine('/x', 2000, () => { throw new Error('boom'); }), null, 'error');
  const slow = () => { const end = Date.now() + 30; while (Date.now() < end); return { stale: 1, never: 1 }; };
  assert.equal(docsLine('/x', 10, slow), null, 'over the time budget');
  assert.match(docsLine('/x', 1000, () => ({ stale: 1, never: 0 })), /^docs: 1 com código/);
});

// --- Guarda de entrada (spec guarda-de-entrada-dos-scripts.md) ------------------------------------------

test('docs-staleness chamado por link simbólico imprime a linha de docs e sai com 0', () => {
  const project = gitRepo(NEVER_CHECKED, '2026-01-01');
  const tmp = mkdtempSync(path.join(tmpdir(), 'guarda-link-'));
  const link = path.join(tmp, 'scripts-link');
  symlinkSync(SCRIPTS_DIR, link, 'dir');
  const call = (base) => spawnSync(process.execPath, [path.join(base, 'hooks/docs-staleness.mjs')], {
    encoding: 'utf8', timeout: 20000, env: { ...process.env, CLAUDE_PROJECT_DIR: project },
  });
  const real = call(SCRIPTS_DIR);
  const linked = call(link);
  rmSync(tmp, { recursive: true, force: true });
  rmSync(project, { recursive: true, force: true });
  assert.equal(real.status, 0, 'controle (caminho real) tem de dar 0');
  assert.equal(real.stdout, `${DOCS_LINE}\n`);
  assert.equal(linked.status, 0);
  assert.equal(linked.stdout, real.stdout);
});

test('docs-staleness.mjs só importado, com a linha de comando apontando para um caminho que não existe, não roda', () => {
  // `node -e`, `node -` e um glob no `--test` deixam em process.argv[1] algo que não é arquivo.
  const code = `import(${JSON.stringify(pathToFileURL(SCRIPT).href)}).then(() => process.stdout.write('RETORNOU'))`;
  const r = spawnSync(process.execPath, ['-e', code, '/caminho/que/nao/existe.mjs'], { encoding: 'utf8', input: '', timeout: 20000 });
  assert.equal(r.stderr, '', 'o main() do módulo importado não pode ter escrito nada');
  assert.equal(r.stdout, 'RETORNOU', 'o import tem de voltar sem o main() encerrar o processo');
  assert.equal(r.status, 0);
});
