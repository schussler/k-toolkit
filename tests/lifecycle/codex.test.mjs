// Partes estáticas dos critérios 2 e 6 de docs/in-progress/processo/k-toolkit-codex.md (fatia "2 — Adaptadores e
// lifecycle"): a referência Codex da k-task documenta a descoberta da skill em `.agents/skills`, a invocação
// candidata `$k-task` sem prometer `/k-task`, a chamada do papel com contexto novo (`fork_turns none`), brief
// mínimo, espera e leitura do diff; e o contrato de papéis declara que a proibição de editar no Codex é
// instrucional, não imposta pelo harness. Lê só o repositório real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);

/** O arquivo cru, garantindo que existe e não está vazio (uma negativa sobre arquivo ausente não vale). */
function readRequired(rel) {
  const file = at(rel);
  assert.ok(existsSync(file), `${rel} não existe`);
  const text = readFileSync(file, 'utf8');
  assert.ok(text.trim().length > 0, `${rel} vazio`);
  return text;
}

const REF = '.agents/skills/k-task/references/codex.md';
const SKILL = '.agents/skills/k-task/SKILL.md';
const PACTO = 'toolkit/lifecycle/papeis.md';
const flat = (text) => text.replace(/\s+/g, ' ');

test('criterio 2 (parte estática): a k-task tem referência Codex e o SKILL.md manda lê-la', () => {
  readRequired(REF);
  const skill = readRequired(SKILL);
  assert.ok(skill.includes('references/codex.md'), `o ${SKILL} não aponta para references/codex.md`);
});

test('criterio 2 (parte estática): a referência Codex documenta a descoberta em .agents/skills e a invocação por $k-task, sem prometer /k-task', () => {
  const text = readRequired(REF);
  assert.match(text, /\.agents\/skills/, 'a referência não diz onde o Codex descobre a skill');
  assert.ok(text.includes('$k-task'), 'a referência não documenta a invocação candidata $k-task');
  const promised = text.split('\n').filter((line) => /\/k-task/.test(line) && !/(não|sem|nem|nunca)/i.test(line));
  assert.deepEqual(promised.map((l) => l.trim()), [], 'promete /k-task, que não foi validado no Codex');
});

test('criterio 2 (parte estática): a referência Codex manda chamar o papel com contexto novo (fork_turns none), brief mínimo, espera e leitura do diff', () => {
  const text = flat(readRequired(REF));
  assert.match(text, /fork_turns[^.;]{0,60}\bnone\b/i, 'a referência não manda fork_turns none, e o padrão herda a conversa da mãe');
  for (const [what, re] of [
    ['o papel test-author', /test-author/],
    ['o papel acceptance-verifier', /acceptance-verifier/],
    ['brief mínimo', /brief[^.;]{0,60}m[íi]nimo|m[íi]nimo[^.;]{0,60}brief/i],
    ['espera pelo resultado', /esper/i],
    ['leitura do diff', /\bdiff\b/i],
    ['bloqueio quando o papel não responde', /bloque/i],
  ]) {
    assert.match(text, re, `a referência não trata de ${what}`);
  }
});

test('criterio 6 (parte estática): o contrato de papéis declara que a proibição de editar no Codex é instrucional', () => {
  const text = readRequired(PACTO);
  const withCodex = text.split(/\n\s*\n/).map(flat).filter((p) => /codex/i.test(p));
  assert.ok(withCodex.length >= 1, `${PACTO} não fala do Codex`);
  assert.ok(withCodex.some((p) => /instru(?:cional|ç(?:ão|ões)|cion)/i.test(p)),
    `${PACTO}: nenhum parágrafo do Codex diz que a restrição é por instrução, sem bloqueio técnico`);
  assert.ok(withCodex.some((p) => /edit|\bedi[çc]|altera|modific/i.test(p)),
    `${PACTO}: não diz qual restrição é instrucional`);
});
