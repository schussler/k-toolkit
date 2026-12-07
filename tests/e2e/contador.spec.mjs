// E2E do contador da fixture, originado da exploração via Playwright MCP no ensaio T7 do spike
// (docs/in-progress/processo/k-toolkit-spike.md). Roda sem MCP: o próprio teste sobe e derruba a fixture.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';

const PORT = 4174;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const SERVER = fileURLToPath(new URL('./fixture/server.mjs', import.meta.url));

let server;

test.beforeAll(async () => {
  server = spawn(process.execPath, [SERVER], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  // O servidor imprime "fixture em http://..." quando começa a escutar.
  await new Promise((resolve, reject) => {
    let stderr = '';
    server.stderr.on('data', (chunk) => { stderr += chunk; });
    server.stdout.on('data', (chunk) => {
      if (String(chunk).includes(BASE_URL)) resolve();
    });
    server.once('error', reject);
    server.once('exit', (code) => {
      reject(new Error(`fixture/server.mjs saiu (código ${code}) antes de escutar na porta ${PORT}\n${stderr}`));
    });
  });
});

test.afterAll(async () => {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const saiu = new Promise((resolve) => server.once('exit', resolve));
  server.kill();
  await saiu;
});

test('clicar duas vezes em "Somar um" exibe 2', async ({ page }) => {
  await page.goto(BASE_URL);

  const valor = page.locator('#valor');
  const somarUm = page.getByRole('button', { name: 'Somar um' });

  await expect(valor).toHaveText('0');
  await somarUm.click();
  await somarUm.click();
  await expect(valor).toHaveText('2');
});
