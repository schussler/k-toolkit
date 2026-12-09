// Fatia D de docs/implemented/processo/k-toolkit-revisores-e-portoes.md: proposição no dia zero (critério 8).
// Os quatro textos que mandam propor e adotar itens do catálogo citam os estados `opcional` e `stack` e não
// mandam adotar `candidato` no projeto consumidor. A k-retro continua podendo falar de candidatos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);
const readText = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
// Os docs quebram a prosa por volta da coluna 115: uma expressão pode cruzar a linha.
const flat = (text) => text.replace(/\s+/g, ' ');

const AGENTS_TEMPLATE = at('toolkit', 'templates', 'AGENTS.md');
const LIFECYCLE = at('toolkit', 'rules', 'feature-lifecycle.md');
const SPEC_REF = at('.agents', 'skills', 'k-task', 'references', 'spec.md');
const CONSTRUIR_REF = at('.agents', 'skills', 'k-task', 'references', 'construir.md');

/** Corpo da seção `heading` (linha exata, sem o `#`), até o próximo título de nível igual ou maior. */
function section(file, headingRe, level) {
  const text = readText(file);
  const lines = text.split('\n');
  const start = lines.findIndex((l) => headingRe.test(l));
  assert.ok(start >= 0, `${path.relative(ROOT, file)}: seção ${headingRe} ausente`);
  const stop = new RegExp(`^#{1,${level}} `);
  const end = lines.findIndex((l, i) => i > start && stop.test(l));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
}

/** O blockquote do gatilho da `## Stack` no template do AGENTS.md. */
function gatilho() {
  const lines = readText(AGENTS_TEMPLATE).split('\n');
  const start = lines.findIndex((l) => /^>\s*\*\*Gatilho:?\*\*/.test(l));
  assert.ok(start >= 0, 'toolkit/templates/AGENTS.md: blockquote "Gatilho" ausente');
  const out = [];
  for (let i = start; i < lines.length && lines[i].startsWith('>'); i++) out.push(lines[i].replace(/^>\s?/, ''));
  return out.join('\n');
}

const STATE_ENUM_WITH_CANDIDATO =
  /`candidato`\s*(?:,|\bou\b|\be\b|\/)\s*`(?:stack|opcional)`|`(?:stack|opcional)`\s*(?:,|\bou\b|\be\b|\/)\s*`candidato`/;
const ADOPTION_VERB = /\b(?:adot\w*|adotá\w*|entra\w*|instal\w*|propo\w*|propõ\w*|propost\w*)\b/i;
const NEGATION = /\b(?:não|nunca|nem)\b/i;

/**
 * Frases que põem `candidato` no conjunto proponível ou mandam adotá-lo: as que juntam candidato a um verbo de
 * propor/adotar/instalar sem negação. Frase que cita a k-retro fica fora: a spec mantém a k-retro como o
 * lugar de propor fontes externas e promover candidato.
 */
function candidatoAdoptionSentences(body) {
  return flat(body)
    .split(/(?<=[.;:])\s+/)
    .filter((s) => /\bcandidato/i.test(s) && ADOPTION_VERB.test(s) && !NEGATION.test(s) && !/k-retro/.test(s));
}

const TEXTS = [
  ['template do AGENTS.md, gatilho da ## Stack', () => gatilho()],
  ['feature-lifecycle, seção "0. Dia zero"', () => section(LIFECYCLE, /^## 0\. Dia zero\s*$/, 2)],
  ['k-task spec.md, seção "Ferramentas do catálogo para esta tarefa"',
    () => section(SPEC_REF, /^## Ferramentas do catálogo para esta tarefa\s*$/, 2)],
  ['k-task construir.md, seção "Adote as ferramentas aprovadas"',
    () => section(CONSTRUIR_REF, /^## Adote as ferramentas aprovadas\s*$/, 2)],
];

// --- caminhos de exceção: candidato fora do conjunto proponível ---------------------------------------

for (const [name, body] of TEXTS) {
  test(`criterio 8: ${name} não enumera \`candidato\` junto de \`stack\`/\`opcional\``, () => {
    const hit = flat(body()).match(STATE_ENUM_WITH_CANDIDATO);
    assert.equal(hit, null, `ainda enumera candidato como estado proponível: "${hit?.[0]}"`);
  });

  test(`criterio 8: ${name} não manda propor nem adotar \`candidato\` no projeto`, () => {
    assert.deepEqual(candidatoAdoptionSentences(body()), []);
  });
}

test('criterio 8: nenhum dos quatro arquivos enumera `candidato` com `stack`/`opcional` em parte alguma', () => {
  const hits = [AGENTS_TEMPLATE, LIFECYCLE, SPEC_REF, CONSTRUIR_REF]
    .map((f) => [path.relative(ROOT, f), flat(readText(f)).match(STATE_ENUM_WITH_CANDIDATO)?.[0]])
    .filter(([, m]) => m);
  assert.deepEqual(hits, []);
});

// --- o conjunto proponível é `opcional` e `stack` -----------------------------------------------------

for (const [name, body] of TEXTS) {
  test(`criterio 8: ${name} cita os estados \`opcional\` e \`stack\``, () => {
    const text = body();
    assert.match(text, /`opcional`/, 'não cita `opcional`');
    assert.match(text, /`stack`/, 'não cita `stack`');
  });
}

test('criterio 8: construir.md diz que a adoção de `opcional` é `k-toolkit init --with <id>`', () => {
  const text = flat(section(CONSTRUIR_REF, /^## Adote as ferramentas aprovadas\s*$/, 2));
  assert.match(text, /k-toolkit init --with/, 'a adoção não usa `k-toolkit init --with`');
  assert.match(text, /chore\(toolset\): adota/, 'o commit de adoção sumiu');
});
