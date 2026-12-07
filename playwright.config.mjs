// E2E headless e isolado: sem perfil persistente, sem MCP. Ver docs/implemented/processo/k-toolkit-spike.md.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.mjs',
  reporter: 'list',
  use: { headless: true },
});
