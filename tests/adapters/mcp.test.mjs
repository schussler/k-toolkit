// Critério 4 da fatia 3b de docs/implemented/processo/k-toolkit-task.md: toolkit/mcp.json como fonte única dos
// MCPs, com versão exata; Playwright isolado e headless nos dois harnesses; browser_run_code_unsafe negado nos
// dois. As versões esperadas são as que a spec fixa (`VERSIONS` do spike). A spec não nomeia as chaves de
// toolkit/mcp.json, então ele é lido como texto cru.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { VERSIONS } from '../multiharness/spike/setup.mjs';
import {
  UNSAFE_TOOL, cleanupTemp, copyRepo, parseJsonc, readRaw, readRequired, runRender, serverArgv,
} from './helpers.mjs';

after(cleanupTemp);

const CONTEXT7 = `@upstash/context7-mcp@${VERSIONS.context7Mcp}`;
const PLAYWRIGHT = `@playwright/mcp@${VERSIONS.playwrightMcp}`;
// Perfil persistente, extensão, CDP e estado autenticado nunca são padrão.
const FORBIDDEN_FLAGS = ['--extension', '--cdp-endpoint', '--user-data-dir', '--storage-state'];

const claudeServers = () => JSON.parse(readRequired('.mcp.json')).mcpServers ?? {};
const opencodeConfig = () => parseJsonc(readRequired('.opencode/opencode.jsonc'));

// --- caminhos de exceção ---------------------------------------------------------------------------

test('criterio 4: nenhuma das três configurações usa @latest nem faixa de versão', () => {
  for (const rel of ['toolkit/mcp.json', '.mcp.json', '.opencode/opencode.jsonc']) {
    const raw = readRequired(rel);
    assert.doesNotMatch(raw, /@latest\b|"latest"/, `${rel} cita latest`);
    assert.doesNotMatch(raw, /(context7-mcp|playwright\/mcp)@[\^~*<>=]/, `${rel} tem faixa de versão`);
    assert.doesNotMatch(raw, /"[\^~]\d/, `${rel} tem versão com ^ ou ~`);
  }
});

test('criterio 4: o Playwright MCP não liga perfil persistente, extensão, CDP nem estado autenticado', () => {
  const argvs = [serverArgv(claudeServers().playwright), serverArgv(opencodeConfig().mcp?.playwright)];
  for (const argv of argvs) {
    assert.ok(argv.length > 0, 'servidor playwright ausente');
    assert.deepEqual(argv.filter((a) => FORBIDDEN_FLAGS.some((f) => a.startsWith(f))), []);
  }
});

test('criterio 4: trocar a versão em toolkit/mcp.json e renderizar muda o .mcp.json e o opencode.jsonc (fonte única)', () => {
  const root = copyRepo();
  const source = path.join(root, 'toolkit', 'mcp.json');
  assert.ok(existsSync(source), 'toolkit/mcp.json não existe');
  const raw = readFileSync(source, 'utf8');
  assert.ok(raw.includes(VERSIONS.playwrightMcp) && raw.includes(VERSIONS.context7Mcp), 'versões da spec ausentes');
  writeFileSync(source, raw.replaceAll(VERSIONS.playwrightMcp, '0.0.999').replaceAll(VERSIONS.context7Mcp, '9.9.999'));

  const r = runRender(root);

  assert.equal(r.status, 0, r.out);
  for (const rel of ['.mcp.json', '.opencode/opencode.jsonc']) {
    const out = readRaw(root, rel);
    assert.ok(out.includes('@playwright/mcp@0.0.999'), `${rel} não seguiu a versão do Playwright`);
    assert.ok(out.includes('@upstash/context7-mcp@9.9.999'), `${rel} não seguiu a versão do Context7`);
    assert.ok(!out.includes(PLAYWRIGHT) && !out.includes(CONTEXT7), `${rel} ainda tem a versão antiga`);
  }
});

// --- toolkit/mcp.json ------------------------------------------------------------------------------

test('criterio 4: toolkit/mcp.json traz os dois pacotes com as versões exatas da spec', () => {
  const raw = readRequired('toolkit/mcp.json');
  assert.doesNotThrow(() => JSON.parse(raw), 'toolkit/mcp.json não é JSON');
  for (const [pkg, version] of [['@upstash/context7-mcp', VERSIONS.context7Mcp], ['@playwright/mcp', VERSIONS.playwrightMcp]]) {
    assert.ok(raw.includes(pkg), `sem ${pkg}`);
    assert.ok(raw.includes(version), `sem a versão ${version} de ${pkg}`);
  }
});

// --- Claude ----------------------------------------------------------------------------------------

test('criterio 4: .mcp.json traz Context7 e Playwright com versão exata, e Playwright com --isolated e --headless', () => {
  const servers = claudeServers();
  const context7 = serverArgv(servers.context7);
  const playwright = serverArgv(servers.playwright);
  assert.ok(context7.includes(CONTEXT7), `context7: ${JSON.stringify(context7)}`);
  assert.ok(playwright.includes(PLAYWRIGHT), `playwright: ${JSON.stringify(playwright)}`);
  assert.ok(playwright.includes('--isolated'), 'playwright sem --isolated');
  assert.ok(playwright.includes('--headless'), 'playwright sem --headless');
});

test('criterio 4: .claude/settings.json nega mcp__playwright__browser_run_code_unsafe', () => {
  const settings = JSON.parse(readRequired('.claude/settings.json'));
  assert.ok(Array.isArray(settings.permissions?.deny), 'permissions.deny ausente');
  assert.ok(settings.permissions.deny.includes(`mcp__playwright__${UNSAFE_TOOL}`));
});

// --- OpenCode --------------------------------------------------------------------------------------

test('criterio 4: .opencode/opencode.jsonc traz Context7 e Playwright locais, versão exata, --isolated e --headless', () => {
  const config = opencodeConfig();
  const context7 = config.mcp?.context7;
  const playwright = config.mcp?.playwright;
  assert.equal(context7?.type, 'local');
  assert.equal(playwright?.type, 'local');
  assert.ok(Array.isArray(playwright.command) && Array.isArray(context7.command), 'command não é lista');
  assert.ok(context7.command.includes(CONTEXT7), `context7: ${JSON.stringify(context7.command)}`);
  assert.ok(playwright.command.includes(PLAYWRIGHT), `playwright: ${JSON.stringify(playwright.command)}`);
  assert.ok(playwright.command.includes('--isolated'), 'playwright sem --isolated');
  assert.ok(playwright.command.includes('--headless'), 'playwright sem --headless');
});

test('criterio 4: .opencode/opencode.jsonc pede aprovação para playwright_browser_run_code_unsafe e libera diretório externo', () => {
  const permission = opencodeConfig().permission;
  assert.equal(permission?.[`playwright_${UNSAFE_TOOL}`], 'ask');
  // O deny global de diretório externo barrava sondas em diretório descartável; o padrão do OpenCode é liberar.
  assert.equal(permission?.external_directory, 'allow');
});
