import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../adapters/helpers.mjs';

const workflowsDir = path.join(ROOT, '.github', 'workflows');

function workflowText() {
  assert.ok(existsSync(workflowsDir), 'o diretório de workflows do GitHub não existe');
  const files = readdirSync(workflowsDir).filter((file) => /\.(?:yml|yaml)$/.test(file));
  assert.ok(files.length > 0, 'nenhum workflow versionado foi encontrado');
  const text = files.map((file) => readFileSync(path.join(workflowsDir, file), 'utf8')).join('\n');
  assert.match(text, /npm\.pkg\.github\.com|k-toolkit/i, 'nenhum workflow de publicação do k-toolkit foi encontrado');
  return text;
}

test('critério 1: o workflow dispara na main e executa todos os portões antes da publicação', () => {
  const workflow = workflowText();

  assert.match(workflow, /push:\s*[\s\S]*?branches:\s*[\s\S]*?-?\s*main/);
  assert.match(workflow, /workflow_dispatch:/);
  for (const gate of [
    'pnpm test',
    'pnpm run e2e',
    'pnpm audit --audit-level=high',
    'node scripts/catalog/catalog-check.mjs',
    'node scripts/render/render.mjs --check',
    'node scripts/docs-check/docs-check.mjs diff',
    'node scripts/docs-check/docs-check.mjs links',
  ]) {
    assert.match(workflow, new RegExp(gate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `portão ausente: ${gate}`);
  }

  const jobsSection = workflow.slice(workflow.indexOf('\njobs:'));
  const jobs = jobsSection.split(/^  (?=[a-z][\w-]*:\s*$)/m).slice(1);
  const e2eJobs = jobs.filter((job) => job.includes('pnpm run e2e'));
  assert.ok(e2eJobs.length > 0, 'nenhum job de E2E foi encontrado');
  for (const job of e2eJobs) {
    const browserInstall = job.indexOf('pnpm exec playwright install chromium --with-deps');
    const e2e = job.indexOf('pnpm run e2e');
    assert.ok(browserInstall >= 0 && browserInstall < e2e,
      'cada job que executa E2E deve instalar o Chromium antes do E2E');
  }

  const firstGate = Math.min(...[
    'pnpm test', 'pnpm run e2e', 'pnpm audit --audit-level=high',
  ].map((command) => workflow.indexOf(command)));
  const versioning = workflow.search(/(?:pnpm|npm)\s+version\s+patch/);
  const publish = workflow.search(/pnpm\s+publish|npm\s+publish/);
  assert.ok(firstGate >= 0 && versioning > firstGate && publish > versioning,
    'a publicação ou o incremento aparecem antes dos portões');
});

test('critério 2: o workflow incrementa somente patch, publica o pacote correto e evita publicação duplicada', () => {
  const workflow = workflowText();

  assert.match(workflow, /(?:pnpm|npm)\s+version\s+patch/);
  assert.doesNotMatch(workflow, /pnpm\/action-setup@[\s\S]{0,120}version:\s*11/,
    'a versão do pnpm deve vir exclusivamente do packageManager');
  assert.match(workflow, /@schussler\/k-toolkit/);
  assert.match(workflow, /npm\.pkg\.github\.com/);
  assert.match(workflow, /concurrency\s*:/);
  assert.match(workflow, /head_commit\.message|github\.event\.head_commit|paths-ignore|if:\s*!?\s*contains\(/,
    'não há guarda para o commit automatizado de versão');
});

test('critério 3: a versão é persistida, o commit automatizado é identificável e retorna à main', () => {
  const workflow = workflowText();

  assert.match(workflow, /package\.json/);
  assert.match(workflow, /pnpm-lock\.yaml|lockfile/);
  assert.match(workflow, /git\s+config\s+user\.(?:name|email)/);
  assert.match(workflow, /git\s+add[\s\S]*package\.json/);
  assert.match(workflow, /git\s+commit/);
  assert.match(workflow, /(?:release|version|publish)/i);
  assert.match(workflow, /git(?:\s+-c[^\n]+)?\s+push[\s\S]*main|github\.ref_name/);
});

test('critério 4: a publicação usa GITHUB_TOKEN, permissões mínimas e não expõe segredo', () => {
  const workflow = workflowText();

  assert.match(workflow, /permissions\s*:[\s\S]*contents:\s*write[\s\S]*packages:\s*write/);
  assert.match(workflow, /GITHUB_TOKEN/);
  assert.match(workflow, /NODE_AUTH_TOKEN\s*:/);
  assert.doesNotMatch(workflow, /secrets\.(?:NPM_TOKEN|PAT|NODE_AUTH_TOKEN)/i);
  assert.doesNotMatch(workflow, /echo\s+[^\n]*(?:TOKEN|secret|credential)/i);
  assert.doesNotMatch(workflow, /set\s+-x/);
});

test('critério 5: falhas dos portões e do registry deixam o job vermelho e não são mascaradas', () => {
  const workflow = workflowText();

  assert.match(workflow, /set\s+-e(?:u|o\s+pipefail)?|shell:\s*bash\s+-e|&&/,
    'o workflow não declara execução fail-fast');
  assert.match(workflow, /pnpm\s+(?:publish|exec).*--no-git-checks|npm\s+publish/);
  assert.doesNotMatch(workflow, /\|\|\s*(?:true|echo\s+['"]?(?:success|ok)|exit\s+0)/i,
    'uma falha pode ser convertida em sucesso');
});

test('critério 6: a recuperação manual reutiliza a versão preparada sem sobrescrever publicação', () => {
  const workflow = workflowText();

  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /(?:prepared|preparad|release|version)[\s\S]{0,180}(?:skip|reuse|existing|já|already|no\s+increment)/i,
    'não há caminho explícito para reutilizar uma versão preparada');
  assert.match(workflow, /(?:npm|pnpm)\s+(?:publish|view)[\s\S]{0,220}(?:already|existing|403|409|vers[aã]o)/i,
    'não há diagnóstico explícito para versão já existente');
});
