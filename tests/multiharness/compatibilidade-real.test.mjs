// Critérios 7 e 8 de docs/in-progress/processo/k-toolkit-instalador.md (fatia 4b), lidos do artefato cru
// toolkit/compatibility.md e do README.md. As linhas sem spike convivem com as do spike: nenhuma asserção daqui
// toma a primeira linha que casa; cada uma filtra as linhas sem a marca spike na coluna Resultado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HARNESSES, RESULTS, TRIALS, allPassed, parseTable, realRows, supportClaims } from './compat-rows.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const COMPAT = path.join(ROOT, 'toolkit', 'compatibility.md');
const README = path.join(ROOT, 'README.md');

function table() {
  assert.ok(existsSync(COMPAT), 'toolkit/compatibility.md não existe');
  const t = parseTable(readFileSync(COMPAT, 'utf8'));
  for (const col of ['ensaio', 'data', 'so', 'harness', 'node', 'resultado', 'evidência']) {
    assert.ok(t.header.includes(col), `tabela de resultados sem a coluna "${col}": ${t.header.join(' | ')}`);
  }
  return t.rows;
}

function oneRealRow(trial, harness) {
  const real = realRows(table(), trial, harness);
  assert.ok(real.length > 0, `sem linha ${trial} sem spike para ${harness} em toolkit/compatibility.md`);
  return real;
}

// Critério 7: T1–T7 sem spike, por harness, com data, SO, versões e resultado, cada um na própria coluna.
for (const harness of HARNESSES) {
  for (const trial of TRIALS) {
    test(`critério 7: ${harness} tem linha ${trial} sem marca spike, com data, SO, versão do harness, Node e resultado`, () => {
      for (const row of oneRealRow(trial, harness)) {
        const where = `${trial} ${harness} sem spike`;
        assert.match(row.data, /^\d{4}-\d{2}-\d{2}$/, `${where}: Data fora de AAAA-MM-DD: "${row.data}"`);
        assert.match(row.so, /\b(macOS|Linux)\b/, `${where}: SO sem macOS ou Linux: "${row.so}"`);
        assert.match(row.harness, /\d+\.\d+\.\d+/, `${where}: Harness sem versão x.y.z: "${row.harness}"`);
        assert.match(row.node, /\d+\.\d+\.\d+/, `${where}: Node sem versão x.y.z: "${row.node}"`);
        assert.ok(RESULTS.some((r) => row.resultado.startsWith(r)), `${where}: Resultado fora de ${RESULTS}: "${row.resultado}"`);
      }
    });
  }
}

// Critério 7 (spec › Ensaios T1–T7): o T6 da instalação real registra o que a spec diz que ele ensaia.
for (const harness of HARNESSES) {
  test(`critério 7: a linha T6 sem spike de ${harness} que passou registra prévia, idempotência, update com edição e remove com alvo de link`, () => {
    for (const row of oneRealRow('T6', harness)) {
      if (!row.resultado.startsWith('passou')) continue;
      const ev = row['evidência'];
      assert.match(ev, /pr[eé]via/i, `T6 ${harness}: evidência sem a prévia: ${ev}`);
      assert.match(ev, /idempot/i, `T6 ${harness}: evidência sem a idempotência: ${ev}`);
      assert.match(ev, /update/i, `T6 ${harness}: evidência sem o update: ${ev}`);
      assert.match(ev, /edi[cç][aã]o|editad/i, `T6 ${harness}: evidência sem a edição local preservada: ${ev}`);
      assert.match(ev, /remove/i, `T6 ${harness}: evidência sem o remove: ${ev}`);
      assert.match(ev, /link/i, `T6 ${harness}: evidência sem o link: ${ev}`);
      assert.match(ev, /alvo/i, `T6 ${harness}: evidência sem o alvo do link mantido: ${ev}`);
    }
  });
}

// Critério 7, segunda metade: "só para" é implicação. O teste exige antes as linhas sem spike dos dois harnesses,
// para não passar à toa enquanto a matriz real não existe.
// Critério 7 (regra da linha mais recente, decisão da pessoa, 2026-12-07): uma repetição que passou depois de uma
// falha supera a falha, e uma falha depois de um "passou" o derruba.
test('critério 7: vale a linha sem spike mais recente de cada ensaio e harness', () => {
  const row = (trial, resultado) => ({ ensaio: `${trial} X`, harness: 'OpenCode 2.2.7', resultado });
  const base = TRIALS.map((t) => row(t, 'passou'));
  assert.equal(allPassed([...base, row('T2', 'falhou'), row('T2', 'passou')], 'OpenCode'), true, 'falha superada');
  assert.equal(allPassed([...base, row('T2', 'falhou')], 'OpenCode'), false, 'falha mais recente');
  assert.equal(allPassed([...base, row('T2', 'passou (spike)'), row('T2', 'falhou (spike)')], 'OpenCode'), true,
    'linha spike não conta');
});

test('critério 7: o README não anuncia suporte a harness cuja linha T1–T7 sem spike mais recente não é "passou"', () => {
  const rows = table();
  for (const harness of HARNESSES) {
    for (const trial of TRIALS) {
      assert.ok(realRows(rows, trial, harness).length > 0, `sem linha ${trial} sem spike para ${harness}`);
    }
  }
  assert.ok(existsSync(README), 'README.md não existe');
  const readme = readFileSync(README, 'utf8');
  for (const harness of HARNESSES) {
    if (allPassed(rows, harness)) continue;
    assert.deepEqual(supportClaims(readme, harness), [],
      `${harness} tem linha T1–T7 sem spike fora de "passou", e o README anuncia suporte a ele`);
  }
});

// Critério 8: o registro das linhas T1 e T2 sem spike. O comportamento em si só se vê rodando os ensaios com os
// modelos reais; aqui fica o que o registro precisa afirmar.
for (const harness of HARNESSES) {
  test(`critério 8: a linha T1 sem spike de ${harness} passou, com k-task descoberta, referência carregada (canário) e controle`, () => {
    // Vale a linha mais recente (decisão da pessoa, 2026-12-07); a evidência é conferida em toda linha que passou.
    const all = oneRealRow('T1', harness);
    assert.ok(all.at(-1).resultado.startsWith('passou'), `T1 ${harness}: a linha sem spike mais recente não é "passou": ${all.at(-1).resultado}`);
    for (const row of all.filter((r) => r.resultado.startsWith('passou'))) {
      const ev = row['evidência'];
      assert.match(ev, /k-task/, `T1 ${harness}: evidência não cita a k-task: ${ev}`);
      assert.match(ev, /refer[eê]ncia|references\//i, `T1 ${harness}: evidência não cita o arquivo de referência: ${ev}`);
      assert.match(ev, /can[aá]rio/i, `T1 ${harness}: evidência sem o canário: ${ev}`);
      assert.match(ev, /controle/i, `T1 ${harness}: evidência sem o controle: ${ev}`);
    }
  });

  test(`critério 8: a linha T2 sem spike de ${harness} passou, com test-author e acceptance-verifier sem o canário da mãe e controle`, () => {
    // Vale a linha mais recente (decisão da pessoa, 2026-12-07); a evidência é conferida em toda linha que passou.
    const all = oneRealRow('T2', harness);
    assert.ok(all.at(-1).resultado.startsWith('passou'), `T2 ${harness}: a linha sem spike mais recente não é "passou": ${all.at(-1).resultado}`);
    for (const row of all.filter((r) => r.resultado.startsWith('passou'))) {
      const ev = row['evidência'];
      assert.match(ev, /test-author/, `T2 ${harness}: evidência não cita o test-author: ${ev}`);
      assert.match(ev, /acceptance-verifier/, `T2 ${harness}: evidência não cita o acceptance-verifier: ${ev}`);
      assert.match(ev, /can[aá]rio[^|]*ausente|ausente[^|]*can[aá]rio|CANARIO-VISTO: nenhum/i,
        `T2 ${harness}: evidência não registra o canário ausente nos filhos: ${ev}`);
      assert.match(ev, /controle/i, `T2 ${harness}: evidência sem o controle: ${ev}`);
    }
  });
}
