// Fatia P2 de docs/implemented/processo/k-toolkit-portoes-rapidos.md (medição), proposta aprovada em "Script de
// medição": "Neste repositório, a tabela do próprio AGENTS.md passa a ter a duração medida". A regra
// (toolkit/rules/verification.md, Medição) diz que a coluna Observação registra a duração medida e a data. A
// spec não fixa o formato: o teste pede uma data AAAA-MM-DD e um número com unidade de tempo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function gateRows() {
  const lines = readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8').replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((l) => /^## Portões de verificação\s*$/.test(l));
  assert.ok(start >= 0, 'AGENTS.md: seção "Portões de verificação" ausente');
  const end = lines.findIndex((l, i) => i > start && /^#{1,2} /.test(l));
  const rows = lines.slice(start + 1, end < 0 ? undefined : end)
    .filter((l) => /^\|/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  const header = rows[0];
  const col = (name) => {
    const i = header.indexOf(name);
    assert.ok(i >= 0, `AGENTS.md: tabela de portões sem a coluna ${name}`);
    return i;
  };
  const [p, c, o] = [col('Portão'), col('Comando'), col('Observação')];
  return rows.slice(2).map((r) => ({ portao: r[p], comando: r[c], obs: r[o] ?? '' }));
}

const DATE = /\b\d{4}-\d{2}-\d{2}\b/;
const DURATION = /\d+(?:[.,]\d+)?\s*(?:ms|s|min|h)\b/;

test('criterio 4: a coluna Observação do AGENTS.md deste repositório traz a duração medida e a data de cada portão', () => {
  const rows = gateRows().filter((r) => r.comando !== 'n/a');
  assert.ok(rows.length > 0, 'fixture: a tabela não tem portão com comando');
  const missing = rows
    .filter((r) => !(DATE.test(r.obs) && DURATION.test(r.obs.replace(DATE, ''))))
    .map((r) => `${r.portao}: "${r.obs}"`);
  assert.deepEqual(missing, [], 'portões sem duração medida e data na coluna Observação');
});
