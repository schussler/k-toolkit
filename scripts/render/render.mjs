#!/usr/bin/env node
// Render dos adaptadores deste repositório (spec docs/implemented/processo/k-toolkit-task.md, fatia 3b): monta
// de plan.mjs o que cada harness lê e escreve os arquivos inteiros. `--check` não escreve: lista o que difere e
// sai com 1; fonte inválida ou erro de disco sai com 2. Num projeto instalado, quem escreve é o instalador.
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GENERATED, OPENCODE_SCHEMA, PlanError, claudeAgent, claudeDeny, claudeMcpServers, codexAgent, codexConfigToml, isPlainObject,
  json, loadPlan, opencodeAgent, opencodeMcpServers, opencodePermission, parseJson, sortedNames,
} from './plan.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SETTINGS_REL = '.claude/settings.json';
const AGENT_DIRS = ['.claude/agents', '.opencode/agents', '.codex/agents'];

function opencodeConfig(servers, rules) {
  const config = {
    $schema: OPENCODE_SCHEMA,
    instructions: rules,
    mcp: opencodeMcpServers(servers),
    permission: opencodePermission(servers),
  };
  return `// ${GENERATED}\n${json(config)}`;
}

// --- settings.json: só permissions.deny ------------------------------------------------------------

/**
 * O `settings.json` é da pessoa; o render só garante as negações. Entradas de `deny` que a pessoa acrescentou
 * ficam: quem decide remover uma negação que o toolkit deixou de pedir é o instalador (spec 4), pelo manifesto.
 */
function settingsPlan(required) {
  const file = path.join(ROOT, SETTINGS_REL);
  const settings = existsSync(file) ? parseJson(readFileSync(file, 'utf8'), SETTINGS_REL) : {};
  if (!isPlainObject(settings)) throw new PlanError(`${SETTINGS_REL} não é um objeto`);
  const permissions = settings.permissions ?? {};
  if (!isPlainObject(permissions)) throw new PlanError(`${SETTINGS_REL}: permissions não é um objeto`);
  const deny = permissions.deny ?? [];
  if (!Array.isArray(deny)) throw new PlanError(`${SETTINGS_REL}: permissions.deny não é lista`);
  const missing = required.filter((d) => !deny.includes(d));
  if (!missing.length) return null;
  return json({ ...settings, permissions: { ...permissions, deny: [...deny, ...missing] } });
}

// --- execução --------------------------------------------------------------------------------------

function renderAll() {
  const { roles, servers, rules } = loadPlan(ROOT);
  const files = new Map();
  for (const r of roles) {
    files.set(`.claude/agents/${r.role}.md`, claudeAgent(r));
    files.set(`.opencode/agents/${r.role}.md`, opencodeAgent(r));
    files.set(`.codex/agents/${r.role}.toml`, codexAgent(r));
  }
  files.set('.mcp.json', json({ mcpServers: claudeMcpServers(servers) }));
  files.set('.opencode/opencode.jsonc', opencodeConfig(servers, rules));
  files.set('.codex/config.toml', codexConfigToml(servers));
  return { files, orphans: orphansOf(files), settings: settingsPlan(claudeDeny(servers)) };
}

/**
 * Agent gerado antes cujo papel saiu de toolkit/agents/. Só conta o arquivo com a linha `# gerado pelo K Toolkit ...`:
 * agents mantidos à mão convivem na mesma pasta e nunca são tocados.
 */
function orphansOf(files) {
  return AGENT_DIRS.flatMap((dir) => {
    const full = path.join(ROOT, dir);
    if (!existsSync(full)) return [];
    return sortedNames(full)
      .filter((f) => f.endsWith('.md') || (dir === '.codex/agents' && f.endsWith('.toml')))
      .map((f) => `${dir}/${f}`)
      .filter((rel) => !files.has(rel) && readFileSync(path.join(ROOT, rel), 'utf8').includes(`# ${GENERATED}\n`));
  });
}

function drift(plan) {
  const { files, settings } = plan;
  const out = [];
  for (const [rel, content] of files) {
    const file = path.join(ROOT, rel);
    if (!existsSync(file)) out.push(`${rel} (ausente)`);
    else if (readFileSync(file, 'utf8') !== content) out.push(`${rel} (difere do render)`);
  }
  for (const rel of plan.orphans) out.push(`${rel} (gerado sem papel em toolkit/agents/)`);
  if (settings !== null) out.push(`${SETTINGS_REL} (falta negação em permissions.deny)`);
  return out;
}

/** Escreve o que mudou, cada arquivo por temporário e rename; numa falha, diz o que já tinha sido escrito. */
function write({ files, orphans, settings }) {
  const done = [];
  const put = (rel, content) => {
    const file = path.join(ROOT, rel);
    if (existsSync(file) && readFileSync(file, 'utf8') === content) return;
    mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.render-${process.pid}.tmp`;
    writeFileSync(tmp, content);
    renameSync(tmp, file);
    done.push(`escrito ${rel}`);
  };
  try {
    for (const [rel, content] of files) put(rel, content);
    if (settings !== null) put(SETTINGS_REL, settings);
    for (const rel of orphans) {
      unlinkSync(path.join(ROOT, rel));
      done.push(`removido ${rel} (gerado sem papel)`);
    }
  } catch (err) {
    const partial = done.length ? `; antes da falha: ${done.join(', ')}` : '; nada foi escrito';
    throw new PlanError(`${diskError(err)}${partial}`);
  }
  return done;
}

const diskError = (err) => (err.syscall ? `${err.code} em ${path.relative(ROOT, err.path ?? '') || err.path}` : err.message);

function main(argv) {
  const unknown = argv.filter((a) => a !== '--check');
  if (unknown.length) throw new PlanError(`argumento desconhecido: ${unknown.join(' ')} (uso: render.mjs [--check])`);
  const plan = renderAll();
  if (argv.includes('--check')) {
    const diffs = drift(plan);
    if (!diffs.length) return void console.log('render --check: adaptadores iguais ao render.');
    console.error('render --check: adaptadores fora do render (rode node scripts/render/render.mjs):');
    for (const d of diffs) console.error(`  - ${d}`);
    process.exitCode = 1;
    return;
  }
  const done = write(plan);
  console.log(done.length ? `render: ${done.join(', ')}` : 'render: nada a escrever.');
}

try {
  main(process.argv.slice(2));
} catch (err) {
  // Erro de disco (EISDIR, EACCES...) também sai com 2: o 1 é só "há deriva, rode o render".
  if (!(err instanceof PlanError) && !err.syscall) throw err;
  console.error(`render: ${err instanceof PlanError ? err.message : diskError(err)}`);
  process.exitCode = 2;
}
