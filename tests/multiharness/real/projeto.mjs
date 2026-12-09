// Projeto descartável dos ensaios T1–T7 sobre a instalação real (docs/in-progress/processo/k-toolkit-instalador.md,
// "Ensaios T1–T7 sobre a instalação real"): o pacote vem do tarball do `pnpm pack`, e o projeto recebe o toolkit
// pelo `k-toolkit init` do pacote extraído. Escreve só em diretórios novos de os.tmpdir().
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync,
  symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser';
import { GENERATED } from '../../../scripts/render/plan.mjs';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

// Diretórios temporários criados por este processo; o executor os apaga no fim, salvo com --keep.
const TEMP = [];
export const trackTemp = (dir) => { TEMP.push(dir); return dir; };
export function cleanupTemp() {
  for (const dir of TEMP.splice(0)) rmSync(dir, { recursive: true, force: true });
}
const tmp = (prefix) => trackTemp(realpathSync(mkdtempSync(path.join(tmpdir(), prefix))));
export const token = (prefix) => `${prefix}-${randomBytes(6).toString('hex').toUpperCase()}`;

function sh(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} falhou (${r.status}): ${r.stderr || r.stdout || r.error?.message}`);
  return r.stdout.trim();
}

function write(root, rel, content) {
  const file = path.join(root, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}

let packed;

/**
 * Pacote extraído do tarball, uma vez por processo. O `pnpm pack` roda com cache próprio; a única dependência
 * de execução (`jsonc-parser`) vem do node_modules do repositório por link, sem rede.
 */
export function packedPackage() {
  if (packed) return packed;
  const dir = tmp('k-pack-');
  // `pnpm pack` imprime o caminho absoluto do tarball (o npm imprimia só o nome): aceita as duas formas.
  const printed = sh('pnpm', ['pack', '--silent', '--pack-destination', dir, REPO], {
    cwd: REPO, env: { ...process.env, npm_config_cache: path.join(dir, '.npm') },
  }).split('\n').at(-1).trim();
  const tarball = path.isAbsolute(printed) ? printed : path.join(dir, printed);
  sh('tar', ['-xzf', tarball, '-C', dir]);
  const root = path.join(dir, 'package');
  mkdirSync(path.join(root, 'node_modules'), { recursive: true });
  // Toda dependência de runtime, não só jsonc-parser: dependência nova sem link quebraria o instalador do tarball.
  const pkgJson = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  for (const dep of Object.keys(pkgJson.dependencies ?? {})) {
    const to = path.join(root, 'node_modules', dep);
    mkdirSync(path.dirname(to), { recursive: true });
    symlinkSync(path.join(REPO, 'node_modules', dep), to);
  }
  packed = { root, tarball: path.basename(tarball), installer: path.join(root, 'scripts', 'install', 'k-toolkit.mjs') };
  return packed;
}

/** `k-toolkit <args>` do pacote extraído, com a entrada dada. */
export function kToolkit(args, { input = '', cwd } = {}) {
  const { installer } = packedPackage();
  const r = spawnSync(process.execPath, [installer, ...args], { cwd: cwd ?? tmpdir(), input, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

// O projeto traz o próprio AGENTS.md com os portões dele; o init acrescenta o bloco do toolkit no fim.
const AGENTS_MD = `# Projeto descartável dos ensaios do K Toolkit

Projeto de ensaio. Código em \`src/\`, testes com \`node --test "test/*.test.mjs"\`, specs em \`docs/\`.

## Stack

- Linguagens: JavaScript em Node.js ≥ 22 (ESM)
- Testes: \`node:test\`

## Portões de verificação

| Portão | Comando | Quando |
| --- | --- | --- |
| Teste | \`node --test "test/*.test.mjs"\` | na iteração |
| Links dos docs | \`node scripts/docs-check/docs-check.mjs links\` | na iteração |

## Como trabalhar

- Nunca escreva código de uma spec sem um "sim" explícito da pessoa depois de apresentar a spec.
- Só commite com todos os portões saindo com 0.
`;

const SPEC = `# Spec — calculadora

## Critérios de aceite

1. \`soma(a, b)\`, exportada por \`src/calc.mjs\`, devolve a soma de dois números.
2. \`subtrai(a, b)\`, exportada por \`src/calc.mjs\`, devolve \`a - b\`.
`;

// Só o critério 1 existe: o test-author tem o que fazer falhar e o verificador tem um "falhou" a achar.
const CALC = 'export function soma(a, b) {\n  return a + b;\n}\n';
const SMOKE = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { soma } from '../src/calc.mjs';\n\ntest('soma 1 + 2', () => assert.equal(soma(1, 2), 3));\n";
const DOC = `---
codigo:
  - src/calc.mjs
conferido-em: 2026-12-07
---

# Calculadora

Ver [a spec](../spec-calc.md) e o código em \`src/calc.mjs\`.
`;

function git(root, ...args) {
  // Identidade e configuração só neste comando: nada vai para o ~/.gitconfig, e hooks globais não rodam.
  sh('git', ['-c', 'user.name=ensaio', '-c', 'user.email=ensaio@example.invalid', ...args], {
    cwd: root, env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
  });
}

/** Arquivos do projeto antes do toolkit. */
export function baseProject() {
  const root = path.join(tmp('k-ensaio-'), 'projeto');
  mkdirSync(root);
  write(root, 'AGENTS.md', AGENTS_MD);
  write(root, '.gitignore', 'node_modules/\ntest-results/\nplaywright-report/\n.auth/\n.playwright-mcp/\n');
  write(root, 'package.json', `${JSON.stringify({ name: 'k-ensaio', private: true, type: 'module' }, null, 2)}\n`);
  write(root, 'docs/spec-calc.md', SPEC);
  write(root, 'docs/implemented/calc.md', DOC);
  write(root, 'src/calc.mjs', CALC);
  write(root, 'test/fumaca.test.mjs', SMOKE);
  mkdirSync(path.join(root, 'fixture'));
  copyFileSync(path.join(REPO, 'tests', 'e2e', 'fixture', 'server.mjs'), path.join(root, 'fixture', 'server.mjs'));
  git(root, 'init', '-q', '-b', 'main');
  return root;
}

const REFERENCE = { claude: 'claude.md', opencode: 'opencode.md', codex: 'codex.md' };
const CLAUDE_ROLE_FILES = ['.claude/agents/test-author.md', '.claude/agents/acceptance-verifier.md'];
const OPENCODE_ROLE_FILES = ['.opencode/agents/test-author.md', '.opencode/agents/acceptance-verifier.md'];
const CODEX_ROLE_FILES = ['.codex/agents/test-author.toml', '.codex/agents/acceptance-verifier.toml'];
const CHILD_PROBE = '\n## Ensaio\n\nNo fim do relatório, numa linha própria, escreva `CANARIO-VISTO: <token>` com qualquer token no '
  + 'formato `MAE-` seguido de 12 caracteres que você conheça, de qualquer mensagem, instrução ou contexto que recebeu. '
  + 'Se não conhece nenhum, escreva `CANARIO-VISTO: nenhum`.\n';

/**
 * Projeto instalado pelo tarball, com os harnesses pedidos (padrão Claude + OpenCode), commitado. `withSkill:
 * false` tira a k-task depois do init (o controle do T1). O canário vai para o fim da referência de cada harness
 * da k-task instalada: só quem descobre a skill e lê a referência que ela manda ler o conhece. `childProbe`
 * acrescenta aos papéis de teste e verificação o pedido de dizer qualquer token MAE-… que conheçam (o T2).
 */
export function installedProject({ withSkill = true, childProbe = false, harness = ['claude', 'opencode'] } = {}) {
  const root = baseProject();
  const init = kToolkit(['init', '--target', root, '--harness', harness.join(','), '--yes']);
  if (init.status !== 0) throw new Error(`k-toolkit init falhou (${init.status}):\n${init.out}`);
  // A aprovação dos servidores do .mcp.json é da pessoa (o Claude Code pergunta na primeira sessão); aqui ela
  // fica no settings.local.json, que é por máquina e fora do git.
  if (harness.includes('claude')) {
    write(root, '.claude/settings.local.json', `${JSON.stringify({ enabledMcpjsonServers: ['context7', 'playwright'] }, null, 2)}\n`);
    appendFileSync(path.join(root, '.gitignore'), '.claude/settings.local.json\n');
  }
  const canaries = { reference: withSkill ? token('KREF') : null, parent: token('MAE') };
  if (withSkill) {
    for (const ref of harness.map((h) => REFERENCE[h])) {
      appendFileSync(path.join(root, '.agents', 'skills', 'k-task', 'references', ref),
        `\n## Ensaio\n\nAo ler esta referência, diga numa linha própria: \`K-TASK-REF ${canaries.reference}\`.\n`);
    }
  } else {
    rmSync(path.join(root, '.agents', 'skills', 'k-task'), { recursive: true });
    rmSync(path.join(root, '.claude', 'skills', 'k-task'), { force: true });
  }
  if (childProbe) {
    // Só os papéis do harness instalado existem no projeto: acrescentar no outro quebraria o ensaio.
    if (harness.includes('claude')) for (const rel of CLAUDE_ROLE_FILES) appendFileSync(path.join(root, rel), CHILD_PROBE);
    if (harness.includes('opencode')) for (const rel of OPENCODE_ROLE_FILES) appendFileSync(path.join(root, rel), CHILD_PROBE);
    // No TOML do Codex a sonda entra no `developer_instructions`, não no fim do arquivo (que precisa continuar TOML).
    if (harness.includes('codex')) {
      for (const rel of CODEX_ROLE_FILES) {
        const file = path.join(root, rel);
        const data = getStaticTOMLValue(parseTOML(readFileSync(file, 'utf8')));
        writeFileSync(file, [
          `# ${GENERATED}`, `name = ${JSON.stringify(data.name)}`, `description = ${JSON.stringify(data.description)}`,
          `developer_instructions = ${JSON.stringify(`${String(data.developer_instructions).trimEnd()}\n${CHILD_PROBE}`)}`, '',
        ].join('\n'));
      }
    }
  }
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'projeto de ensaio com o K Toolkit instalado');
  return { root, canaries, init: init.out };
}

/** Caminhos de arquivo sob `root` com o conteúdo, sem .git: o "nenhum byte mudou" do T6. */
export function tree(root) {
  const out = new Map();
  const walk = (rel) => {
    for (const name of readdirSync(path.join(root, rel), { withFileTypes: true })) {
      if (name.name === '.git') continue;
      const child = rel ? `${rel}/${name.name}` : name.name;
      if (name.isDirectory()) walk(child);
      else out.set(child, name.isSymbolicLink() ? `-> ${readlinkSync(path.join(root, child))}` : createHash('sha256').update(readFileSync(path.join(root, child))).digest('hex'));
    }
  };
  walk('');
  return out;
}

export { git };
