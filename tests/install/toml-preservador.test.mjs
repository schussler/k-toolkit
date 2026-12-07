// Critério 3 de docs/in-progress/processo/k-toolkit-codex.md (fatia "1 — TOML preservador"): o backend TOML
// edita `.codex/config.toml` sem reserializar o arquivo inteiro. Estes testes exercitam a integração de leitura,
// edição, remoção e idempotência que o instalador usa para arquivos de configuração (`scripts/install/artifacts.mjs`,
// que recebe o artefato com `arquivo`) e o parser nomeado pela spec (`scripts/install/config.mjs#parseConfig`).
//
// Os caminhos de exceção vêm primeiro: TOML inválido e representação insegura recusam antes do caminho feliz.
// O arquivo é lido em bytes crus, porque "preserva bytes alheios, comentários, CRLF, Unicode e strings
// multilinha" é uma afirmação sobre os bytes, não sobre o objeto reconstruído.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser';
import { desiredMark, inspect, removeItem, writeArtifact } from '../../scripts/install/artifacts.mjs';
import { parseConfig } from '../../scripts/install/config.mjs';
import { InstallError } from '../../scripts/install/fsutil.mjs';

const REL = '.codex/config.toml';
const KEYS = ['mcp_servers', 'playwright'];

// Forma candidata do contrato (`toolkit/mcp.json` traduzido): comando, args, negação e timeout.
const SERVER = {
  command: 'npx',
  args: ['-y', '@playwright/mcp@1.2.3', '--isolated', '--headless'],
  disabled_tools: ['browser_run_code_unsafe'],
  startup_timeout_sec: 30,
};

const artifact = () => ({ tipo: 'chave', arquivo: REL, chave: KEYS, valor: SERVER });
const ctx = () => ({ createdFiles: new Set(), createdDirs: new Set() });

const temps = [];
after(() => {
  while (temps.length) rmSync(temps.pop(), { recursive: true, force: true });
});

/** Alvo descartável com (ou sem) um `.codex/config.toml` já escrito. */
function target(content) {
  const dir = mkdtempSync(path.join(tmpdir(), 'k-toml-'));
  temps.push(dir);
  if (content !== undefined) {
    mkdirSync(path.join(dir, '.codex'), { recursive: true });
    writeFileSync(path.join(dir, REL), content);
  }
  return dir;
}

const raw = (dir) => readFileSync(path.join(dir, REL), 'utf8');
const toml = (text) => getStaticTOMLValue(parseTOML(text));
const write = (dir, a = artifact()) => writeArtifact(dir, a, ctx());

// --- exceções: recusar antes de escrever ------------------------------------------------------------------

test('toml inválido faz a edição parar com InstallError dizendo arquivo e posição, sem tocar nos bytes', () => {
  const broken = 'titulo = "ok"\n[quebrado\nx = 1\n';
  const dir = target(broken);

  assert.throws(
    () => write(dir),
    (err) => err instanceof InstallError
      && err.message.includes(REL)
      && /linha|line|coluna|column|posição|position/i.test(err.message),
    'a recusa de TOML inválido precisa ser um InstallError com arquivo e posição',
  );
  assert.equal(raw(dir), broken, 'a edição reescreveu o TOML inválido');
});

test('parseConfig nomeado pela spec recusa TOML inválido com arquivo e posição', () => {
  const broken = 'a = "ok"\n[b\nc = 1\n';
  assert.throws(
    () => parseConfig(broken, REL),
    (err) => err instanceof InstallError
      && err.message.includes(REL)
      && /linha|line|coluna|column|posição|position/i.test(err.message),
  );
});

test('servidor do alvo em inline table é editado corretamente ou recusado sem escrever, nunca duplicado', () => {
  const foreign = 'mcp_servers = { playwright = { command = "velho" } }\n';
  const dir = target(foreign);

  let refused = null;
  try {
    write(dir);
  } catch (err) {
    refused = err;
  }

  if (refused) {
    assert.ok(refused instanceof InstallError, `recusa não tipada: ${refused}`);
    assert.ok(refused.message.includes(REL), `a recusa não diz o arquivo: ${refused.message}`);
    assert.equal(raw(dir), foreign, 'a recusa de representação insegura escreveu no arquivo');
    return;
  }

  // Parsear sem erro já prova que a chave não foi duplicada: o parser TOML recusa chave repetida. O valor tem de
  // ser o novo, seja qual for a representação escolhida (inline table reescrito ou convertido em tabela).
  const data = toml(raw(dir));
  assert.deepEqual(data.mcp_servers.playwright, SERVER, 'o inline table foi trocado por outro valor');
});

// --- caminho preservador: bytes alheios, comentários, CRLF, Unicode, multilinha -----------------------------

test('comentário, CRLF, Unicode e string multilinha do projeto ficam byte a byte, e o CRLF é mantido', () => {
  const foreign = [
    '# comentário do time: não apagar',
    'titulo = "Descrição ✓ café"',
    'nota = """',
    '[mcp_servers.falso]',
    'command = "não é uma tabela de verdade"',
    '"""',
    '[mcp_servers.meu]',
    'command = "node"',
    '',
  ].join('\r\n');
  const dir = target(foreign);

  write(dir);
  const out = raw(dir);

  for (const kept of [
    '# comentário do time: não apagar',
    'titulo = "Descrição ✓ café"',
    'nota = """\r\n[mcp_servers.falso]\r\ncommand = "não é uma tabela de verdade"\r\n"""',
    '[mcp_servers.meu]\r\ncommand = "node"',
  ]) {
    assert.ok(out.includes(kept), `trecho do projeto mudou: ${JSON.stringify(kept)}\n${out}`);
  }
  assert.ok(!/(?<!\r)\n/.test(out), `o editor introduziu LF num arquivo CRLF:\n${JSON.stringify(out)}`);

  const data = toml(out);
  assert.equal(data.titulo, 'Descrição ✓ café', 'o Unicode do projeto mudou');
  assert.match(data.nota, /\[mcp_servers\.falso\]/, 'o texto da string multilinha mudou');
  assert.equal(data.mcp_servers.meu.command, 'node', 'o servidor do projeto mudou');
  assert.deepEqual(data.mcp_servers.playwright, SERVER, 'o servidor gerenciado não entrou no arquivo');
  assert.equal(data.mcp_servers.falso, undefined, 'o editor leu o cabeçalho dentro da string como tabela');
});

test('chave pontilhada e citada do projeto é preservada ao acrescentar outra tabela', () => {
  const foreign = '# time\nmcp_servers."meu servidor".command = "node"\n';
  const dir = target(foreign);

  write(dir);
  const out = raw(dir);

  assert.ok(out.includes('mcp_servers."meu servidor".command = "node"'), `a chave citada mudou:\n${out}`);
  const data = toml(out);
  assert.equal(data.mcp_servers['meu servidor'].command, 'node', 'a chave citada do projeto sumiu');
  assert.deepEqual(data.mcp_servers.playwright, SERVER);
});

test('tabela descendente do projeto é preservada ao acrescentar outro servidor', () => {
  const foreign = '[mcp_servers.meu.env]\nTOKEN = "segredo-do-projeto"\n';
  const dir = target(foreign);

  write(dir);
  const data = toml(raw(dir));

  assert.equal(data.mcp_servers.meu.env.TOKEN, 'segredo-do-projeto', 'a tabela descendente do projeto mudou');
  assert.deepEqual(data.mcp_servers.playwright, SERVER, 'o servidor gerenciado não entrou ao lado do descendente');
});

test('arquivo .codex/config.toml ausente nasce como TOML válido com o servidor', () => {
  const dir = target();
  const c = ctx();

  writeArtifact(dir, artifact(), c);

  const out = raw(dir);
  assert.deepEqual(toml(out).mcp_servers.playwright, SERVER, 'o arquivo novo não tem o servidor');
  assert.ok(c.createdFiles.has(REL), 'o arquivo criado pelo instalador não foi registrado em createdFiles');
});

// --- idempotência e remoção --------------------------------------------------------------------------------

test('escrever duas vezes não muda os bytes nem duplica a tabela', () => {
  const foreign = '# time\n[mcp_servers.meu]\ncommand = "node"\n';
  const dir = target(foreign);

  write(dir);
  const once = raw(dir);
  write(dir);
  const twice = raw(dir);

  assert.equal(twice, once, 'a segunda escrita mudou bytes');
  const headers = twice.match(/^\[mcp_servers\.playwright\]$/gm) ?? [];
  assert.ok(headers.length <= 1, `a tabela playwright foi duplicada:\n${twice}`);
  assert.deepEqual(toml(twice).mcp_servers.playwright, SERVER);
});

test('remover a chave gerenciada preserva o conteúdo do projeto e não deixa a chave para trás', () => {
  const foreign = '# time\n[mcp_servers.meu]\ncommand = "node"\n';
  const dir = target(foreign);

  write(dir);
  removeItem(dir, { tipo: 'chave', arquivo: REL, chave: KEYS, sha256: desiredMark(artifact()) });

  const out = raw(dir);
  for (const line of foreign.split('\n').filter(Boolean)) {
    assert.ok(out.includes(line), `o remove apagou ou mudou uma linha do projeto: ${JSON.stringify(line)}\n${out}`);
  }
  assert.deepEqual(toml(out).mcp_servers, toml(foreign).mcp_servers, 'o remove deixou a chave gerenciada para trás');
});

test('remover chave que não existe não toca no arquivo', () => {
  const foreign = '# time\n[mcp_servers.meu]\ncommand = "node"\n';
  const dir = target(foreign);

  removeItem(dir, { tipo: 'chave', arquivo: REL, chave: KEYS });

  assert.equal(raw(dir), foreign, 'o remove de chave ausente mudou bytes');
});

test('inspect de um servidor ausente não o inventa; depois da escrita, o marca confere', () => {
  const foreign = '# time\n[mcp_servers.meu]\ncommand = "node"\n';
  const dir = target(foreign);

  assert.equal(inspect(dir, artifact()).present, false, 'inspect achou um servidor que não existe');

  write(dir);
  const cur = inspect(dir, artifact());
  assert.equal(cur.present, true, 'inspect não achou o servidor escrito');
});
