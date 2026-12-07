// Critério 5 de docs/in-progress/processo/k-toolkit-scaffolder.md (fatia A): uma instalação antiga, com os MCPs
// em `npx -y`, vira deriva no doctor e é migrada pelo `update` para `pnpm dlx` nos três harnesses, sem perder a
// configuração que é do projeto (servidor e comentário fora das chaves gerenciadas).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertExit, cleanup, cloneProject, getAt, installer, makeEnv, makePackage, makeProject, readConfig, readRel,
} from './helpers.mjs';
import {
  MCP_FILES, addProjectMcpConfig, mcpKeys, mcpNames, refreshManifestMcpHashes, rewriteMcpToLegacy,
} from './pnpm-fixtures.mjs';

let pkg;
let env;
let k;
let template;

before(() => {
  pkg = makePackage();
  env = makeEnv({ codex: '0.173.0' });
  k = installer(pkg, env);
  template = makeProject();
  assertExit(k('init', template, ['--harness', 'claude,opencode,codex', '--yes']), 0, 'init do projeto modelo');
});
after(cleanup);

const commandAndArgs = (server) => (Array.isArray(server.command)
  ? { command: server.command[0], args: server.command.slice(1) }
  : { command: server.command, args: server.args ?? [] });

function pins(target) {
  const source = JSON.parse(readRel(target, 'toolkit/mcp.json'));
  return Object.fromEntries(Object.entries(source.servers).map(([name, s]) => [name, `${s.package}@${s.version}`]));
}

test('criterio 5: update migra npx → pnpm dlx nos três harnesses e preserva a configuração do projeto', () => {
  const target = cloneProject(template);
  const names = mcpNames(target);
  for (const rel of MCP_FILES) rewriteMcpToLegacy(target, rel, names);
  addProjectMcpConfig(target);
  refreshManifestMcpHashes(target, names);

  // Controle: o alvo montado está mesmo na forma antiga.
  for (const rel of MCP_FILES) {
    for (const name of names) {
      const { command } = commandAndArgs(getAt(readConfig(target, rel), mcpKeys(rel, name)));
      assert.equal(command, 'npx', `fixture: ${rel} ${name} não está com npx`);
    }
  }

  const update = k('update', target, ['--yes']);

  assertExit(update, 0, 'update');
  assert.doesNotMatch(update.out, /conflito/i, `o update viu conflito na migração:\n${update.out}`);
  const expectedPins = pins(target);
  for (const rel of MCP_FILES) {
    for (const name of names) {
      const server = getAt(readConfig(target, rel), mcpKeys(rel, name));
      assert.ok(server, `${rel} sem ${name} depois do update`);
      const { command, args } = commandAndArgs(server);
      assert.equal(command, 'pnpm', `${rel} ${name}: comando não migrou para pnpm`);
      assert.equal(args[0], 'dlx', `${rel} ${name}: args sem dlx (${JSON.stringify(args)})`);
      assert.ok(args.includes(expectedPins[name]), `${rel} ${name}: args sem a versão exata ${expectedPins[name]}`);
      assert.ok(!args.includes('-y'), `${rel} ${name}: args ainda têm -y`);
    }
  }

  const claude = readConfig(target, '.mcp.json');
  assert.equal(claude.mcpServers.projeto?.command, 'meu-mcp', 'o update apagou o servidor do projeto no .mcp.json');
  const opencode = readConfig(target, '.opencode/opencode.jsonc');
  assert.equal(opencode.mcp.projeto?.command?.[0], 'meu-mcp', 'o update apagou o servidor do projeto no opencode.jsonc');
  assert.match(readRel(target, '.opencode/opencode.jsonc'), /\/\/ comentário do projeto/,
    'o update apagou o comentário do projeto no opencode.jsonc');
  const codex = readConfig(target, '.codex/config.toml');
  assert.equal(codex.mcp_servers.projeto?.command, 'meu-mcp', 'o update apagou o servidor do projeto no config.toml');
  assert.match(readRel(target, '.codex/config.toml'), /# comentário do projeto/,
    'o update apagou o comentário do projeto no config.toml');

  assertExit(k('doctor', target), 0, 'doctor depois do update');
});
