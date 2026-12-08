import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../adapters/helpers.mjs';

const workflowsDir = path.join(ROOT, '.github', 'workflows');

function publishWorkflow() {
  assert.ok(existsSync(workflowsDir), 'o diretório de workflows do GitHub não existe');
  const files = readdirSync(workflowsDir).filter((file) => /\.(?:yml|yaml)$/.test(file));
  const publish = files.find((file) => /publish|package/i.test(file));
  assert.ok(publish, 'o workflow de publicação não existe');
  return readFileSync(path.join(workflowsDir, publish), 'utf8');
}

test('critério 5: falha de autenticação ou indisponibilidade do registry não cai no caminho de versão ausente', () => {
  const workflow = publishWorkflow();
  const preflight = workflow.match(/name:\s*[^\n]*(?:existing|existente|published|publicada)[\s\S]*?(?=\n\s*- name:|\n\s*$)/i)?.[0] ?? '';

  assert.match(preflight, /pnpm\s+view|npm\s+view/, 'o workflow não faz preflight da versão no registry');
  assert.match(preflight, /\belse\b|(?:status|exit)[^\n]*(?:view|registry)|(?:view|registry)[^\n]*(?:status|exit)/i,
    'o preflight não trata falha de comunicação/autenticação separadamente de versão inexistente');
  assert.match(preflight, /(?:registry|view)[\s\S]*(?:indispon|falh|auth|autent|erro)/i,
    'o preflight não registra o diagnóstico da falha do registry');
  assert.match(preflight, /(?:não|nao|not|never|no)\s+(?:public|publish|continua|continue)|exit\s+[1-9]/i,
    'o preflight não deixa explícito que uma falha impede a publicação');
});

test('interface: o resumo registra versão anterior, versão publicada, portões e link sem credencial', () => {
  const workflow = publishWorkflow();
  const summary = workflow.match(/name:\s*[^\n]*(?:summary|resumo)[\s\S]*?(?=\n\s*- name:|\n\s*$)/i)?.[0] ?? '';

  assert.match(summary, /(?:previous|anterior)[\s\S]*(?:version|vers[aã]o)|version|vers[aã]o/i,
    'o resumo não informa as versões');
  assert.match(summary, /(?:gate|port[aã]o|test|teste|audit|auditoria)/i,
    'o resumo não informa o resultado dos portões');
  assert.match(summary, /https:\/\/npm\.pkg\.github\.com|(?:registry|pacote|package)/i,
    'o resumo não informa o link/registry do pacote');
  assert.doesNotMatch(summary, /(?:TOKEN|secret|credential|senha|credencial)/i,
    'o resumo menciona credenciais');
});

test('critério 7: uma instalação global do tarball executa init fora do checkout', () => {
  const sandbox = mkdtempSync(path.join(os.tmpdir(), 'k-toolkit-global-'));
  const packDir = path.join(sandbox, 'pack');
  const prefix = path.join(sandbox, 'global');
  const target = path.join(sandbox, 'consumer');
  const env = {
    ...process.env,
    npm_config_update_notifier: 'false',
    npm_config_global_bin_dir: path.join(prefix, 'bin'),
    PNPM_HOME: prefix,
    PATH: `${path.join(prefix, 'bin')}${path.delimiter}${process.env.PATH}`,
  };
  try {
    mkdirSync(packDir, { recursive: true });
    mkdirSync(prefix, { recursive: true });
    const packed = spawnSync('pnpm', ['pack', '--pack-destination', packDir, '--silent'], {
      cwd: ROOT, env, encoding: 'utf8',
    });
    assert.equal(packed.status, 0, `pnpm pack falhou:\n${packed.stdout}${packed.stderr}`);
    const tarball = path.join(packDir, readdirSync(packDir).find((entry) => entry.endsWith('.tgz')));
    const installed = spawnSync('pnpm', ['add', '--global', '--prefix', prefix, tarball], {
      cwd: sandbox, env, encoding: 'utf8',
    });
    assert.equal(installed.status, 0, `instalação global falhou:\n${installed.stdout}${installed.stderr}`);

    const binary = path.join(prefix, 'bin', 'k-toolkit');
    assert.ok(existsSync(binary), `binário global não encontrado em ${binary}`);
    const initialized = spawnSync(binary, ['init', target, '--yes', '--no-update'], {
      cwd: sandbox, env, encoding: 'utf8',
    });
    assert.equal(initialized.status, 0, `k-toolkit init falhou:\n${initialized.stdout}${initialized.stderr}`);
    assert.ok(existsSync(path.join(target, 'AGENTS.md')), 'init não criou o projeto consumidor');
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});
