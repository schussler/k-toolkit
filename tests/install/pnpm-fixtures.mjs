// Fixtures da fatia A de docs/in-progress/processo/k-toolkit-scaffolder.md (critérios 5 e 6): monta uma
// instalação antiga, com os MCPs em `npx -y`, para o doctor acusar a deriva e o update migrar para `pnpm dlx`
// sem perder configuração do projeto. Nada aqui é implementação: só reescreve o alvo descartável e o manifesto.
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setKey } from '../../scripts/install/config.mjs';
import { canonical, getAt, hashLike, readConfig, readManifest, readRel, writeManifest, writeRel } from './helpers.mjs';

const PREFIX = {
  '.mcp.json': 'mcpServers',
  '.opencode/opencode.jsonc': 'mcp',
  '.codex/config.toml': 'mcp_servers',
};

export const MCP_FILES = Object.keys(PREFIX);

/** Nomes dos servidores do contrato, lidos do toolkit/mcp.json que o init deixou no alvo. */
export function mcpNames(target) {
  const source = JSON.parse(readRel(target, 'toolkit/mcp.json'));
  return Object.keys(source.servers);
}

export const mcpKeys = (rel, name) => [PREFIX[rel], name];

function setAt(obj, keys, value) {
  let cur = obj;
  for (const key of keys.slice(0, -1)) {
    assert.ok(cur && typeof cur === 'object' && key in cur, `fixture: sem ${keys.join('.')} no arquivo`);
    cur = cur[key];
  }
  cur[keys.at(-1)] = value;
}

/** O mesmo servidor na forma antiga: `command: npx`, `args: [-y, pacote@versão, ...]`. */
export function legacyServer(server) {
  const list = Array.isArray(server.command) ? [...server.command] : [server.command, ...(server.args ?? [])];
  const [command, ...args] = list;
  const afterCommand = command === 'pnpm' && args[0] === 'dlx' ? args.slice(1) : args;
  const rest = afterCommand[0] === '-y' ? afterCommand.slice(1) : afterCommand;
  return Array.isArray(server.command)
    ? { ...server, command: ['npx', '-y', ...rest] }
    : { ...server, command: 'npx', args: ['-y', ...rest] };
}

function commandOf(server) {
  return Array.isArray(server.command) ? server.command[0] : server.command;
}

function argsOf(server) {
  return Array.isArray(server.command) ? server.command.slice(1) : server.args ?? [];
}

/** Troca os valores de MCP no arquivo; no TOML, o editor preservador mantém comentários e formatação. */
function rewriteServers(target, rel, names, transform) {
  if (rel.endsWith('.toml')) {
    for (const name of names) {
      const keys = mcpKeys(rel, name);
      const server = getAt(readConfig(target, rel), keys);
      assert.ok(server, `fixture: ${rel} sem ${keys.join('.')}`);
      writeRel(target, rel, setKey(readRel(target, rel), keys, transform(server), rel));
    }
    return;
  }
  const data = readConfig(target, rel);
  for (const name of names) {
    const keys = mcpKeys(rel, name);
    const server = getAt(data, keys);
    assert.ok(server, `fixture: ${rel} sem ${keys.join('.')}`);
    setAt(data, keys, transform(server));
  }
  writeFileSync(path.join(target, rel), `${JSON.stringify(data, null, 2)}\n`);
}

/** Reescreve os MCPs gerenciados de `target` para a forma antiga e confere que a condição ficou montada. */
export function rewriteMcpToLegacy(target, rel, names) {
  rewriteServers(target, rel, names, legacyServer);
  for (const name of names) {
    const server = getAt(readConfig(target, rel), mcpKeys(rel, name));
    assert.ok(server, `fixture: ${rel} sem ${name} depois da reescrita`);
    assert.equal(commandOf(server), 'npx', `fixture: ${rel} ${name} não ficou com npx`);
    assert.equal(argsOf(server)[0], '-y', `fixture: ${rel} ${name} não ficou com -y`);
    assert.ok(argsOf(server).some((a) => a.includes('@')), `fixture: ${rel} ${name} perdeu o pacote@versão`);
  }
}

function pnpmServerWithoutDlx(server) {
  const list = Array.isArray(server.command) ? [...server.command] : [server.command, ...(server.args ?? [])];
  const args = list.slice(1).filter((a) => a !== 'dlx' && a !== '-y');
  return Array.isArray(server.command)
    ? { ...server, command: ['pnpm', ...args] }
    : { ...server, command: 'pnpm', args };
}

/** MCP com `pnpm`, versão exata, mas sem o `dlx`: o caso que o doctor precisa distinguir do comando certo. */
export function rewriteMcpWithoutDlx(target, rel, names) {
  rewriteServers(target, rel, names, pnpmServerWithoutDlx);
  for (const name of names) {
    const server = getAt(readConfig(target, rel), mcpKeys(rel, name));
    assert.equal(commandOf(server), 'pnpm', `fixture: ${rel} ${name} não ficou com pnpm`);
    assert.notEqual(argsOf(server)[0], 'dlx', `fixture: ${rel} ${name} ainda tem dlx`);
    assert.ok(argsOf(server).some((a) => a.includes('@')), `fixture: ${rel} ${name} perdeu o pacote@versão`);
  }
}

/** O manifesto volta a descrever os MCPs antigos: a deriva é do formato, não de uma edição local. */
export function refreshManifestMcpHashes(target, names) {
  const manifest = readManifest(target);
  for (const rel of MCP_FILES) {
    if (!existsSync(path.join(target, rel))) continue;
    const data = readConfig(target, rel);
    for (const name of names) {
      const keys = mcpKeys(rel, name);
      const item = manifest.itens.find((i) => i.tipo === 'chave' && (i.arquivo ?? i.caminho) === rel
        && canonical(i.chave) === canonical(keys));
      assert.ok(item, `fixture: o manifesto não tem ${rel} ${keys.join('.')}`);
      item.sha256 = hashLike(item.sha256, canonical(getAt(data, keys)));
    }
  }
  writeManifest(target, manifest);
}

/** Acrescenta um servidor e um comentário do projeto, que o update não pode tocar. */
export function addProjectMcpConfig(target) {
  const claude = readConfig(target, '.mcp.json');
  claude.mcpServers = { ...claude.mcpServers, projeto: { command: 'meu-mcp', args: [] } };
  writeFileSync(path.join(target, '.mcp.json'), `${JSON.stringify(claude, null, 2)}\n`);

  const opencode = readRel(target, '.opencode/opencode.jsonc');
  const injected = opencode.replace('"mcp": {',
    '"mcp": {\n    "projeto": { "type": "local", "command": ["meu-mcp"] },');
  assert.notEqual(injected, opencode, 'fixture: o opencode.jsonc não tem o bloco mcp para receber o servidor do projeto');
  writeRel(target, '.opencode/opencode.jsonc', `${injected}\n// comentário do projeto\n`);

  writeRel(target, '.codex/config.toml',
    `${readRel(target, '.codex/config.toml')}\n# comentário do projeto\n[mcp_servers.projeto]\ncommand = "meu-mcp"\nargs = []\n`);
}
