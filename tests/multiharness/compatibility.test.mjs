// Critérios 3, 5 e 6 de docs/implemented/processo/k-toolkit-spike.md, lidos do artefato cru toolkit/compatibility.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILE = path.join(ROOT, 'toolkit', 'compatibility.md');
const RESULTS = ['passou', 'falhou', 'não testado'];

const rows = () =>
  readFileSync(FILE, 'utf8')
    .split('\n')
    .filter((l) => l.trim().startsWith('|'))
    .map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));

test('toolkit/compatibility.md existe com cabeçalho de tabela (data, SO, harness, Node, comando, resultado, evidência)', () => {
  assert.ok(existsSync(FILE), 'toolkit/compatibility.md não existe');
  const header = rows()[0].join(' ').toLowerCase();
  for (const col of ['data', 'so', 'harness', 'node', 'comando', 'resultado', 'evidência']) {
    assert.ok(header.includes(col), `cabeçalho sem a coluna "${col}": ${header}`);
  }
});

for (const harness of ['Claude Code', 'OpenCode']) {
  for (const t of ['T1', 'T2', 'T3', 'T4', 'T5', 'T7']) {
    test(`uma linha ${t} de ${harness}, marcada spike, com data, versões e resultado`, () => {
      assert.ok(existsSync(FILE), 'toolkit/compatibility.md não existe');
      const hits = rows().filter(
        (r) => r.some((c) => new RegExp(`^${t}\\b`).test(c) || c.includes(`${t} `)) && r.join(' ').includes(harness),
      );
      assert.equal(hits.length >= 1, true, `sem linha ${t} para ${harness}`);
      const line = hits[0].join(' | ');
      assert.match(line, /\bspike\b/);
      assert.match(line, /\d{4}-\d{2}-\d{2}/);
      assert.match(line, /macOS|Darwin|Linux|Windows/);
      assert.match(line, /\d+\.\d+\.\d+/);
      // A coluna Resultado, achada pelo cabeçalho: "falhou" na Evidência não conta como resultado.
      const col = rows()[0].findIndex((c) => c.toLowerCase() === 'resultado');
      const result = hits[0][col] ?? '';
      assert.ok(RESULTS.some((r) => result.startsWith(r)), `resultado fora de ${RESULTS}: ${result}`);
    });
  }

  test(`${harness}: as linhas T1 e T2 registram canário e controle`, () => {
    assert.ok(existsSync(FILE), 'toolkit/compatibility.md não existe');
    for (const t of ['T1', 'T2']) {
      const line = rows().find((r) => r.join(' ').includes(harness) && r.some((c) => c.startsWith(t)))?.join(' | ');
      assert.ok(line, `sem linha ${t} de ${harness}`);
      assert.match(line, /can[aá]rio|canary/i);
      assert.match(line, /controle/i);
    }
  });
}

test('T6 aparece como não testado, com o motivo (instalador)', () => {
  assert.ok(existsSync(FILE), 'toolkit/compatibility.md não existe');
  const line = rows().find((r) => r.some((c) => c.startsWith('T6')))?.join(' | ');
  assert.ok(line, 'sem linha T6');
  assert.match(line, /não testado/);
  assert.match(line, /instalador/i);
});

test('nenhum arquivo versionado contém token, cookie ou storage state; .gitignore cobre os artefatos do Playwright', () => {
  const ls = spawnSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(ls.status, 0);
  const tracked = ls.stdout.split('\n').filter(Boolean);
  for (const f of tracked) {
    assert.doesNotMatch(f, /(^|\/)(\.auth|test-results|playwright-report)\//, f);
    assert.doesNotMatch(f, /storage-?state/i, f);
  }
  const SECRET = /(sk-[A-Za-z0-9_-]{20,}|ctx7sk-[A-Za-z0-9-]{10,}|ghp_[A-Za-z0-9]{30,}|"cookies"\s*:\s*\[\s*\{|Bearer\s+[A-Za-z0-9._-]{30,})/;
  for (const f of tracked) {
    if (/\.(png|jpg|lock)$/.test(f) || f === 'package-lock.json') continue;
    const p = path.join(ROOT, f);
    // Symlink (a biblioteca dá ao Claude links para .agents/skills) não é conteúdo: o alvo já está na lista.
    if (!existsSync(p) || !lstatSync(p).isFile()) continue;
    assert.doesNotMatch(readFileSync(p, 'utf8'), SECRET, `possível segredo em ${f}`);
  }
  const gi = readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  for (const entry of ['test-results/', 'playwright-report/', '.auth/']) assert.ok(gi.includes(entry), entry);
});

// A parte transitória do critério 7 (o comando antigo presente "até a fase 5c") deixou de valer com a fatia 5c
// de k-toolkit-migracao.md; a regra que a substitui está em tests/migracao/saidas.test.mjs (critério 4).
test('o portão docs-check links sai com 0 (critério 7)', () => {
  const r = spawnSync('node', ['scripts/docs-check/docs-check.mjs', 'links'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
