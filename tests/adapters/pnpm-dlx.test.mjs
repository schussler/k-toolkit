// Critério 5 de docs/in-progress/processo/k-toolkit-scaffolder.md (fatia A): os três harnesses geram MCP com
// `pnpm dlx <pacote>@<versão exata>`, sem `-y`, tanto nos arquivos versionados (render) quanto no que o init
// escreve no projeto. A versão esperada vem de toolkit/mcp.json, a fonte única.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { cleanupTemp, copyRepo, runRender } from './helpers.mjs';
import {
  ROOT, assertExit, cleanup, getAt, installer, makeEnv, makePackage, makeProject, readConfig,
} from '../install/helpers.mjs';

after(() => {
  cleanup();
  cleanupTemp();
});

const FILES = {
  '.mcp.json': 'mcpServers',
  '.opencode/opencode.jsonc': 'mcp',
  '.codex/config.toml': 'mcp_servers',
};

function servers() {
  const source = readConfig(ROOT, 'toolkit/mcp.json');
  return Object.entries(source.servers).map(([name, s]) => ({ name, pin: `${s.package}@${s.version}` }));
}

function serverOf(root, rel, name) {
  return getAt(readConfig(root, rel), [FILES[rel], name]);
}

function commandAndArgs(server) {
  return Array.isArray(server.command)
    ? { command: server.command[0], args: server.command.slice(1) }
    : { command: server.command, args: server.args ?? [] };
}

function assertPnpm(root, rel, name, pin, where) {
  const server = serverOf(root, rel, name);
  assert.ok(server, `${where}: ${rel} sem ${name}`);
  const { command, args } = commandAndArgs(server);
  assert.equal(command, 'pnpm', `${where}: ${rel} ${name} usa ${JSON.stringify(command)}, não pnpm`);
  assert.equal(args[0], 'dlx', `${where}: ${rel} ${name} sem dlx (${JSON.stringify(args)})`);
  assert.ok(args.includes(pin), `${where}: ${rel} ${name} sem a versão exata ${pin}`);
  assert.ok(!args.includes('-y'), `${where}: ${rel} ${name} ainda tem -y`);
}

test('criterio 5: os três arquivos versionados usam pnpm dlx com a versão exata do contrato', () => {
  for (const { name, pin } of servers()) {
    for (const rel of Object.keys(FILES)) assertPnpm(ROOT, rel, name, pin, 'versionado');
  }
});

test('criterio 5: init nos três harnesses escreve pnpm dlx e não manda instalar com npm ou npx', () => {
  const pkg = makePackage();
  const env = makeEnv({ codex: '0.173.0' });
  const k = installer(pkg, env);
  const target = makeProject();

  const r = k('init', target, ['--harness', 'claude,opencode,codex', '--yes']);

  assertExit(r, 0, 'init nos três harnesses');
  for (const { name, pin } of servers()) {
    for (const rel of Object.keys(FILES)) assertPnpm(target, rel, name, pin, 'init');
  }
  const requirements = r.out.split('\n').find((l) => /Requisitos/i.test(l));
  assert.ok(requirements, `o init não mostrou os requisitos:\n${r.out}`);
  assert.doesNotMatch(requirements, /\bnpm\b|\bnpx\b/, `os requisitos ainda mandam usar npm/npx:\n${requirements}`);
  assert.match(requirements, /\bpnpm\b/, `os requisitos não mandam usar pnpm:\n${requirements}`);
});

test('criterio 5: o render segue a versão de toolkit/mcp.json e mantém pnpm dlx nos três arquivos', () => {
  const root = copyRepo();
  const source = readConfig(root, 'toolkit/mcp.json');
  const next = Object.entries(source.servers).map(([name, s], i) => ({ name, version: `9.9.${900 + i}` }));
  for (const { name, version } of next) source.servers[name].version = version;
  writeFileSync(`${root}/toolkit/mcp.json`, `${JSON.stringify(source, null, 2)}\n`);

  const r = runRender(root);
  assert.equal(r.status, 0, r.out);
  for (const { name, version } of next) {
    for (const rel of Object.keys(FILES)) assertPnpm(root, rel, name, `${source.servers[name].package}@${version}`, 'render');
  }
});
