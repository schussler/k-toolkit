// Tests da Fatia E de docs/in-progress/processo/harness-codex-paridade.md (E1 e E3). E2 é [Codex real] e não roda aqui.
// Run: node --test scripts/harness/skill-discovery.test.mjs
// Sem parser de YAML no projeto (só node:*): o cabeçalho e o openai.yaml são lidos por um leitor mínimo de chaves
// em bloco, o formato que a spec descreve (`policy.allow_implicit_invocation: true`).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKILL_DIR = path.join(REPO, '.agents', 'skills', 'k0d3r-task');
const SKILL = path.join(SKILL_DIR, 'SKILL.md');
const OPENAI_YAML = path.join(SKILL_DIR, 'agents', 'openai.yaml');

const unquote = (v) => {
  const t = v.trim();
  return /^(["']).*\1$/.test(t) ? t.slice(1, -1) : t;
};

// Valor de uma chave de topo do cabeçalho, com continuação por indentação e escalares em bloco (`>` e `|`).
function frontmatterValue(text, key) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(m, 'SKILL.md sem cabeçalho entre ---');
  const lines = m[1].split(/\r?\n/);
  const i = lines.findIndex((l) => l.startsWith(`${key}:`));
  assert.ok(i >= 0, `cabeçalho sem a chave ${key}`);
  const first = lines[i].slice(key.length + 1).trim();
  const rest = [];
  for (let j = i + 1; j < lines.length && /^\s+\S/.test(lines[j]); j++) rest.push(lines[j].trim());
  const parts = /^[>|][+-]?$/.test(first) ? rest : [unquote(first), ...rest];
  return parts.join(' ').trim();
}

// Filhos diretos (indentados) de uma chave de topo, como pares chave -> texto.
function yamlChildren(text, key) {
  const lines = text.split(/\r?\n/);
  const i = lines.findIndex((l) => new RegExp(`^${key}:\\s*$`).test(l));
  if (i < 0) return null;
  const out = {};
  for (let j = i + 1; j < lines.length && (/^\s+\S/.test(lines[j]) || lines[j].trim() === ''); j++) {
    const m = lines[j].match(/^\s+([\w-]+):\s*(.*?)\s*(#.*)?$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

const description = () => frontmatterValue(readFileSync(SKILL, 'utf8'), 'description');

test('E1: o cabeçalho da skill continua com name k0d3r-task e uma description não vazia', () => {
  const text = readFileSync(SKILL, 'utf8');
  assert.equal(frontmatterValue(text, 'name'), 'k0d3r-task');
  assert.ok(description().length > 0);
});

test('E1: a description nomeia, em português, mudar código, corrigir defeito e escrever spec', () => {
  const d = description();
  assert.match(d, /mudar|alterar|modificar|implementar/i, `sem "mudar código": ${d}`);
  assert.match(d, /corrigir|defeito/i, `sem "corrigir defeito": ${d}`);
  assert.match(d, /escrever[^.]*spec|spec/i, `sem "escrever spec": ${d}`);
});

test('E1: a description nomeia, em inglês, change code, fix a bug e write a spec', () => {
  const d = description();
  assert.match(d, /\b(change|changing|modify|edit|implement)\b/i, `sem "change code" em inglês: ${d}`);
  assert.match(d, /\b(fix|fixing|bug|defect)\b/i, `sem "fix a bug" em inglês: ${d}`);
  assert.match(d, /\bwrit(e|ing)\b[^.]*\bspec/i, `sem "write a spec" em inglês: ${d}`);
});

test('E1: existe .agents/skills/k0d3r-task/agents/openai.yaml', () => {
  assert.ok(existsSync(OPENAI_YAML), `falta ${OPENAI_YAML}`);
});

test('E1: openai.yaml traz policy.allow_implicit_invocation: true', () => {
  assert.ok(existsSync(OPENAI_YAML), `falta ${OPENAI_YAML}`);
  const policy = yamlChildren(readFileSync(OPENAI_YAML, 'utf8'), 'policy');
  assert.ok(policy, 'openai.yaml sem a chave policy de topo');
  assert.equal(policy.allow_implicit_invocation, 'true');
});

// Sem a evidência do E2 (Codex real, não conferido), o README segue dizendo que a descoberta sem invocação não foi
// demonstrada. Este teste passa hoje; deve ser trocado junto com o texto se uma sessão real demonstrar o contrário.
test('E3: sem a evidência de E2, o README ("Usando o Codex") mantém "não foi demonstrado" para a descoberta sem invocação', () => {
  const readme = readFileSync(path.join(REPO, 'README.md'), 'utf8');
  const start = readme.indexOf('## Usando o Codex');
  assert.ok(start >= 0, 'README sem a seção "Usando o Codex"');
  const next = readme.indexOf('\n## ', start + 1);
  const section = readme.slice(start, next < 0 ? undefined : next).replace(/\s+/g, ' ');
  assert.match(section, /não foi demonstrado/);
});
