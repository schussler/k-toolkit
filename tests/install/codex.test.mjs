// Metade do critério 4 de docs/in-progress/processo/k-toolkit-codex.md (fatia "2 — Adaptadores e lifecycle") que
// vive no payload, e as partes estáticas dos critérios 5 e 6: os artefatos Codex saem do mesmo contrato que o
// render, o bloco do AGENTS.md manda ler `toolkit/rules/` explicitamente, o manifesto aceita `codex` como harness
// e o doctor lê o CLI do Codex e declara a limitação instrucional dos papéis. O instalador roda a partir de uma
// cópia do pacote (helpers.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser';
import { PADRAO_AGENTS, readRequired } from '../adapters/helpers.mjs';
import {
  MANIFEST_REL, ROOT, assertExit, cleanup, installer, makeEnv, makePackage, makeProject, stubVersion, writeRel,
} from './helpers.mjs';
import { desiredArtifacts } from '../../scripts/install/payload.mjs';
import { readManifest } from '../../scripts/install/state.mjs';
import { InstallError } from '../../scripts/install/fsutil.mjs';

let pkg;
let env;
let k;

before(() => {
  pkg = makePackage();
  env = makeEnv({ codex: '0.173.0' });
  k = installer(pkg, env);
});
after(cleanup);

const CONFIG = '.codex/config.toml';

function tomlOf(text, label) {
  try {
    return getStaticTOMLValue(parseTOML(text));
  } catch (err) {
    assert.fail(`${label} não é TOML válido: ${err.message}`);
  }
}

const manifestFor = (harness) => ({
  versao: 1,
  pacote: { nome: 'k-toolkit', versao: '0.1.0' },
  harness,
  stack: [],
  itens: [],
  diretoriosCriados: [],
});

const writeManifest = (target, harness) =>
  writeRel(target, MANIFEST_REL, `${JSON.stringify(manifestFor(harness), null, 2)}\n`);

const codexOnly = () => desiredArtifacts(ROOT, { harness: ['codex'], stack: [] }).artifacts;

// --- critério 4: payload ------------------------------------------------------------------------------

test('criterio 4: o payload do harness codex produz os 16 agents como arquivo e o config.toml por servidor como chave, iguais ao render', () => {
  const artifacts = codexOnly();
  const agents = artifacts.filter((a) => a.tipo === 'arquivo' && a.caminho.startsWith('.codex/agents/'));
  assert.deepEqual(
    agents.map((a) => path.posix.basename(a.caminho, '.toml')).sort(),
    [...PADRAO_AGENTS].sort(),
    'payload sem os 16 agents Codex',
  );
  const differ = agents.filter((a) => a.conteudo.toString('utf8') !== readRequired(a.caminho));
  assert.deepEqual(differ.map((a) => a.caminho), [], 'payload e render não concordam nos agents Codex');

  const servers = Object.keys(JSON.parse(readRequired('toolkit/mcp.json')).servers).sort();
  const keys = artifacts.filter((a) => a.tipo === 'chave' && a.arquivo === CONFIG);
  assert.deepEqual(
    keys.map((a) => a.chave.join('.')).sort(),
    servers.map((name) => `mcp_servers.${name}`),
    'payload sem a chave de cada servidor MCP do Codex',
  );

  const rendered = tomlOf(readRequired(CONFIG), CONFIG);
  const problems = keys.filter((a) => JSON.stringify(a.valor) !== JSON.stringify(rendered.mcp_servers[a.chave[1]]))
    .map((a) => `${a.chave.join('.')}: payload difere do ${CONFIG} versionado`);
  assert.deepEqual(problems, []);
});

test('criterio 5 (parte estática): o payload só com codex não traz adaptador do Claude nem do OpenCode e mantém o bloco do AGENTS.md', () => {
  const artifacts = codexOnly();
  assert.ok(artifacts.some((a) => a.caminho === '.codex/agents/test-author.toml'), 'payload sem os agents Codex');
  const foreign = artifacts
    .filter((a) => [a.caminho, a.arquivo].some((v) => typeof v === 'string' && /^\.(?:claude|opencode)\//.test(v)))
    .map((a) => a.caminho ?? a.arquivo);
  assert.deepEqual(foreign, [], 'o payload do Codex escreve artefato de outro harness');
  const parallelSkills = artifacts.filter((a) => typeof a.caminho === 'string' && a.caminho.startsWith('.codex/skills/'));
  assert.deepEqual(parallelSkills.map((a) => a.caminho), [], 'o Codex ganhou cópia paralela das skills em .codex/skills');
  assert.ok(artifacts.some((a) => a.tipo === 'bloco' && a.arquivo === 'AGENTS.md'), 'payload sem o bloco do AGENTS.md');
});

test('criterio 5 (parte estática): o bloco do AGENTS.md do Codex manda ler toolkit/rules/ explicitamente', () => {
  const block = codexOnly().find((a) => a.tipo === 'bloco' && a.arquivo === 'AGENTS.md');
  assert.ok(block, 'payload sem bloco no AGENTS.md');
  const sentences = block.conteudo.replace(/\s+/g, ' ').split(/(?<=[.!?;])\s+/);
  const aboutRules = sentences.filter((s) => s.includes('toolkit/rules/'));
  assert.ok(aboutRules.length >= 1, `o bloco não cita toolkit/rules/:\n${block.conteudo}`);
  assert.ok(aboutRules.some((s) => /\b(leia|ler|leitura)\b/i.test(s)),
    `o bloco cita toolkit/rules/ sem mandar lê-las, supondo importação automática:\n${block.conteudo}`);
});

// --- critério 5 (parte estática): manifesto e doctor --------------------------------------------------

test('criterio 5 (parte estática): o manifesto aceita codex como harness e continua recusando um nome fora da lista', () => {
  const accepted = makeProject();
  writeManifest(accepted, ['codex']);
  assert.doesNotThrow(() => readManifest(accepted), 'o manifesto recusou codex como harness');
  assert.deepEqual(readManifest(accepted).harness, ['codex']);

  const refused = makeProject();
  writeManifest(refused, ['codex', 'gemini']);
  assert.throws(
    () => readManifest(refused),
    (err) => err instanceof InstallError && /harness inválido/.test(err.message),
    'o manifesto aceitou um harness fora da lista',
  );
});

test('criterio 5 (parte estática): o doctor lê o CLI do Codex e mostra a versão do harness', () => {
  assert.equal(stubVersion(env, 'codex'), '0.173.0', 'fixture: o stub do codex não responde 0.173.0');
  const target = makeProject();
  writeManifest(target, ['codex']);

  const r = k('doctor', target);

  assertExit(r, 1, 'doctor de manifesto codex sem instalação');
  assert.match(r.out, /codex/i, `o doctor não fala do Codex:\n${r.out}`);
  assert.ok(r.out.includes('0.173.0'), `o doctor não mostra a versão do CLI do Codex:\n${r.out}`);
  assert.match(r.out, /nenhum servidor foi iniciado/i, `o doctor não deixa claro que só leu a declaração dos MCPs:\n${r.out}`);
  assert.doesNotMatch(r.out, /harness inválido/, `o doctor recusou o manifesto com codex:\n${r.out}`);
});

// --- critério 6 (parte estática): limitação no doctor --------------------------------------------------

test('criterio 6 (parte estática): o doctor declara que a proibição de editar por papel no Codex é instrucional', () => {
  const target = makeProject();
  writeManifest(target, ['codex']);

  const r = k('doctor', target);

  assert.match(r.out, /(instru(?:cional|ç(?:ão|ões)|cion)|bloqueio t[eé]cnico)/i,
    `o doctor não declara a limitação instrucional dos papéis Codex:\n${r.out}`);
});
