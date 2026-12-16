// E2E do contador da fixture, originado da exploração via Playwright MCP no ensaio T7 do spike
// (docs/implemented/processo/k-toolkit-spike.md). Roda sem MCP: o próprio teste sobe e derruba a fixture.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';

// Porta escolhida pelo sistema: uma porta fixa ocupada por outro processo deixava o portão vermelho sem motivo.
const READY = /fixture em (http:\/\/127\.0\.0\.1:\d+)/;
const SERVER = fileURLToPath(new URL('./fixture/server.mjs', import.meta.url));

let server;
let baseUrl;

test.beforeAll(async () => {
  server = spawn(process.execPath, [SERVER], {
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  // O servidor imprime "fixture em http://..." quando começa a escutar.
  await new Promise((resolve, reject) => {
    let stderr = '';
    server.stderr.on('data', (chunk) => { stderr += chunk; });
    let stdout = '';
    server.stdout.on('data', (chunk) => {
      stdout += chunk;
      const ready = stdout.match(READY);
      if (ready) { baseUrl = ready[1]; resolve(); }
    });
    server.once('error', reject);
    server.once('exit', (code) => {
      reject(new Error(`fixture/server.mjs saiu (código ${code}) antes de escutar\n${stderr}`));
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
  await page.goto(baseUrl);

  const valor = page.locator('#valor');
  const somarUm = page.getByRole('button', { name: 'Somar um' });

  await expect(valor).toHaveText('0');
  await somarUm.click();
  await somarUm.click();
  await expect(valor).toHaveText('2');
});

test('contador cabe em tela estreita e funciona por teclado', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto(baseUrl);

  await page.keyboard.press('Tab');
  await expect(page.getByRole('button')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#valor')).toHaveText('1');

  const overflow = await page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth - root.clientWidth;
  });
  expect(overflow).toBe(0);
});
