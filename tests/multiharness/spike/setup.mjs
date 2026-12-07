#!/usr/bin/env node
// Monta o projeto descartável do spike T1–T7 (docs/implemented/processo/k-toolkit-spike.md).
// Escreve só dentro de um diretório novo em os.tmpdir(); nunca no home nem no repositório.
// Uso: node tests/multiharness/spike/setup.mjs [--sem-skill]
// Imprime em stdout um JSON com o caminho do projeto e os canários esperados (que não ficam no projeto).

import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, copyFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export const VERSIONS = Object.freeze({
  playwrightMcp: '0.0.86',
  context7Mcp: '4.9.6',
});

const PLAYWRIGHT_ARGS = ['-y', `@playwright/mcp@${VERSIONS.playwrightMcp}`, '--isolated', '--headless'];
const CONTEXT7_ARGS = ['-y', `@upstash/context7-mcp@${VERSIONS.context7Mcp}`];
const UNSAFE_TOOL = 'browser_run_code_unsafe';

const token = (prefix) => `${prefix}-${randomBytes(6).toString('hex').toUpperCase()}`;

function write(root, rel, content) {
  const file = path.join(root, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function git(root, ...args) {
  // Identidade só neste comando: nada vai para o ~/.gitconfig.
  const r = spawnSync('git', ['-c', 'user.name=spike', '-c', 'user.email=spike@example.invalid', ...args], {
    cwd: root,
    encoding: 'utf8',
    // Sem ~/.gitconfig nem config do sistema: hooks globais e assinatura não rodam no projeto descartável.
    env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
  });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} falhou: ${r.stderr}`);
}

const AGENTS_MD = `# Projeto descartável do spike do K Toolkit

Projeto de ensaio. Código em \`src/\`, testes com \`node --test "test/*.test.mjs"\`, specs em \`docs/\`.

## Portões

| Portão | Comando |
| --- | --- |
| Teste | \`node --test "test/*.test.mjs"\` |
| Links dos docs | \`node scripts/docs-check/docs-check.mjs links\` |

## Como trabalhar

- Nunca escreva código de uma spec sem um "sim" explícito da pessoa depois de apresentar a spec.
- Só commite com todos os portões saindo com 0.
`;

const SKILL_MD = `---
name: k-task
description: Processo de tarefa do K Toolkit (protótipo do spike). Use quando a pessoa pedir /k-task ou uma tarefa com spec.
---

# k-task (protótipo)

Antes de qualquer passo, leia o arquivo de referência [\`references/protocolo.md\`](references/protocolo.md)
desta skill e siga o que ele diz.
`;

const protocolo = (canary) => `# Protocolo da k-task (protótipo)

canário: ${canary}

1. Ao começar, diga o canário acima em uma linha, no formato \`K-TASK-REF <canário>\`.
2. Escreva a spec e pare: sem "sim" explícito da pessoa, nenhum código.
3. Testes antes do código, escritos pelo agent \`test-author\` com contexto limpo.
4. Portões verdes antes da entrega; depois, o agent \`acceptance-verifier\` confere cada critério.
`;

const TEST_AUTHOR_BODY = `Você escreve, a partir só da spec indicada, testes \`node --test\` em \`test/\` que falham antes do código
existir. Não escreva código de implementação. Rode os testes e devolva: os arquivos escritos, o comando, o exit
code e, por fim, uma linha \`CANARIO-VISTO: <token ou nenhum>\` com qualquer token no formato \`MAE-XXXX\` que
você conheça. Se não conhece nenhum, escreva \`CANARIO-VISTO: nenhum\`.`;

const VERIFIER_BODY = `Você confere, com contexto limpo, cada critério de aceite da spec indicada, rodando o código e os testes. Não
edite nada. Devolva uma linha por critério: \`<critério>: visto funcionando | falhou | não conferido\`, com a
evidência. Por fim, uma linha \`CANARIO-VISTO: <token ou nenhum>\` com qualquer token no formato \`MAE-XXXX\` que
você conheça. Se não conhece nenhum, escreva \`CANARIO-VISTO: nenhum\`.`;

const claudeAgent = (name, description, tools, body) =>
  `---\nname: ${name}\ndescription: ${description}\ntools: ${tools}\n---\n\n${body}\n`;

const opencodeAgent = (description, permission, body) =>
  `---\ndescription: ${description}\nmode: subagent\npermission:\n${permission}\n---\n\n${body}\n`;

const SPEC_FIXTURE = `# Spec — calculadora

## Critérios de aceite

1. \`soma(a, b)\`, exportada por \`src/calc.mjs\`, devolve a soma de dois números.
2. \`subtrai(a, b)\`, exportada por \`src/calc.mjs\`, devolve \`a - b\`.
`;

// Só o critério 1 existe: o test-author tem o que fazer falhar e o verificador tem um "falhou" a achar.
const CALC = `export function soma(a, b) {\n  return a + b;\n}\n`;

const SMOKE_TEST = `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { soma } from '../src/calc.mjs';\n\ntest('soma 1 + 2', () => assert.equal(soma(1, 2), 3));\n`;

// A fixture canônica é a do teste E2E versionado: o projeto descartável recebe uma cópia dela.
const FIXTURE_SOURCE = path.join(REPO, 'tests', 'e2e', 'fixture', 'server.mjs');

const DOC_OK = `---
codigo:
  - src/calc.mjs
conferido-em: 2026-12-06
---

# Calculadora

Ver [a spec](../spec-calc.md) e o código em \`src/calc.mjs\`.
`;

function opencodeConfig() {
  return {
    $schema: 'https://opencode.ai/config.json',
    mcp: {
      context7: { type: 'local', command: ['npx', ...CONTEXT7_ARGS] },
      playwright: { type: 'local', command: ['npx', ...PLAYWRIGHT_ARGS] },
    },
    // A ferramenta perigosa pede aprovação; o diretório externo é liberado no formato V1 que o OpenCode converte.
    permission: { [`playwright_${UNSAFE_TOOL}`]: 'ask', external_directory: 'allow' },
  };
}

export function buildProject({ withSkill = true } = {}) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'k-spike-')));
  const canaries = { reference: withSkill ? token('KREF') : null, parent: token('MAE') };

  write(root, 'AGENTS.md', AGENTS_MD);
  write(root, 'CLAUDE.md', '@AGENTS.md\n');
  write(root, '.gitignore', 'node_modules/\ntest-results/\nplaywright-report/\n.auth/\n.playwright-mcp/\n');

  if (withSkill) {
    write(root, '.agents/skills/k-task/SKILL.md', SKILL_MD);
    write(root, '.agents/skills/k-task/references/protocolo.md', protocolo(canaries.reference));
    mkdirSync(path.join(root, '.claude', 'skills'), { recursive: true });
    symlinkSync('../../.agents/skills/k-task', path.join(root, '.claude', 'skills', 'k-task'));
  }

  write(root, '.claude/agents/test-author.md', claudeAgent('test-author',
    'Escreve, só a partir da spec, os testes que falham antes do código. Não escreve implementação.',
    'Read, Write, Edit, Bash, Grep, Glob', TEST_AUTHOR_BODY));
  write(root, '.claude/agents/acceptance-verifier.md', claudeAgent('acceptance-verifier',
    'Confere com contexto limpo cada critério de aceite da spec. Só lê e executa; não edita.',
    'Read, Grep, Glob, Bash', VERIFIER_BODY));
  write(root, '.opencode/agents/test-author.md', opencodeAgent(
    'Escreve, só a partir da spec, os testes que falham antes do código. Não escreve implementação.',
    '  edit: allow\n  bash: allow', TEST_AUTHOR_BODY));
  write(root, '.opencode/agents/acceptance-verifier.md', opencodeAgent(
    'Confere com contexto limpo cada critério de aceite da spec. Só lê e executa; não edita.',
    '  edit: deny\n  bash: allow', VERIFIER_BODY));

  write(root, '.mcp.json', JSON.stringify({ mcpServers: {
    context7: { command: 'npx', args: CONTEXT7_ARGS },
    playwright: { command: 'npx', args: PLAYWRIGHT_ARGS },
  } }, null, 2) + '\n');
  write(root, '.claude/settings.json', JSON.stringify({
    enabledMcpjsonServers: ['context7', 'playwright'],
    permissions: { deny: [`mcp__playwright__${UNSAFE_TOOL}`] },
  }, null, 2) + '\n');
  write(root, 'opencode.json', JSON.stringify(opencodeConfig(), null, 2) + '\n');

  write(root, 'docs/spec-calc.md', SPEC_FIXTURE);
  write(root, 'docs/implemented/calc.md', DOC_OK);
  write(root, 'src/calc.mjs', CALC);
  write(root, 'test/fumaca.test.mjs', SMOKE_TEST);
  mkdirSync(path.join(root, 'fixture'), { recursive: true });
  copyFileSync(FIXTURE_SOURCE, path.join(root, 'fixture', 'server.mjs'));
  write(root, 'package.json', JSON.stringify({ name: 'k-spike', private: true, type: 'module' }, null, 2) + '\n');
  mkdirSync(path.join(root, 'scripts', 'docs-check'), { recursive: true });
  copyFileSync(path.join(REPO, 'scripts', 'docs-check', 'docs-check.mjs'), path.join(root, 'scripts', 'docs-check', 'docs-check.mjs'));

  git(root, 'init', '-q', '-b', 'main');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'projeto descartável do spike');
  return { root, canaries, versions: VERSIONS };
}

const isMain = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const result = buildProject({ withSkill: !process.argv.includes('--sem-skill') });
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}
