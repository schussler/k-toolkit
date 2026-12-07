// doctor (spec docs/in-progress/processo/k-toolkit-instalador.md, "doctor"): só lê. Confere as CLIs e o Node do
// PATH, cada item do manifesto contra o disco, a versão exata dos MCPs e as negações, e diz por harness se o
// estado é supported, limited ou blocked. Não inicia MCP nenhum.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { inspect, itemPath, readText, recordedMark } from './artifacts.mjs';
import { getAt, parseConfig } from './config.mjs';
import { safePath } from './fsutil.mjs';
import { loadPlan } from '../render/plan.mjs';
import { MANIFEST_REL, readManifest } from './state.mjs';

const MIN_NODE = 22;
const MIN_OPENCODE = 2;
const EXACT = /^\d+\.\d+\.\d+$/;

const out = (line = '') => process.stdout.write(`${line}\n`);

/** `<bin> --version` pelo PATH do processo, ou null quando a CLI não está lá. */
function cliVersion(bin) {
  const r = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 15_000 });
  if (r.error || r.status !== 0) return null;
  return `${r.stdout}`.trim();
}

const major = (version) => Number(/(\d+)\.\d+/.exec(version ?? '')?.[1] ?? NaN);

/** Pacote npm de um argv `pkg@versão` (o escopo `@org/` não conta como separador). */
const packageOf = (spec) => spec.slice(0, spec.lastIndexOf('@') > 0 ? spec.lastIndexOf('@') : spec.length);

function checkCli(harness, problems) {
  const node = cliVersion('node');
  if (node === null) problems.push({ all: true, msg: 'node não encontrado no PATH (precisa de Node >= 22)' });
  else if (!(major(node.replace(/^v/, '')) >= MIN_NODE)) problems.push({ all: true, msg: `node ${node} no PATH; precisa de Node >= ${MIN_NODE}` });
  else out(`ok: node ${node}`);
  if (harness.includes('claude')) {
    const v = cliVersion('claude');
    if (v === null) problems.push({ harness: 'claude', msg: 'claude não encontrado no PATH' });
    else out(`ok: claude ${v}`);
  }
  if (harness.includes('opencode')) {
    const v = cliVersion('opencode');
    if (v === null) problems.push({ harness: 'opencode', msg: 'opencode não encontrado no PATH' });
    else if (!(major(v) >= MIN_OPENCODE)) problems.push({ harness: 'opencode', msg: `opencode ${v}; precisa de OpenCode >= ${MIN_OPENCODE}.0` });
    else out(`ok: opencode ${v}`);
  }
}

const harnessOf = (rel) => (rel.startsWith('.claude/') || rel === '.mcp.json' || rel === 'CLAUDE.md' ? 'claude'
  : rel.startsWith('.opencode/') ? 'opencode' : null);

function checkItems(target, manifest, problems) {
  for (const item of manifest.itens) {
    const rel = itemPath(item);
    const where = { harness: harnessOf(rel), all: harnessOf(rel) === null };
    const cur = inspect(target, item);
    const name = item.tipo === 'chave' ? `${rel} › ${item.chave.join('.')}` : rel;
    if (!cur.present) problems.push({ ...where, msg: `ausente: ${name}` });
    else if (cur.mark !== recordedMark(item)) problems.push({ ...where, msg: `divergente do manifesto (editado ou trocado): ${name}` });
    else if (item.tipo === 'link' && !existsSync(path.join(target, rel))) problems.push({ ...where, msg: `link quebrado: ${rel} → ${item.alvo}` });
  }
}

function readConfigSafe(target, rel, problems, harness) {
  try {
    const text = readText(target, rel);
    if (text === null) {
      problems.push({ harness, msg: `${rel} não existe` });
      return null;
    }
    return parseConfig(text, rel);
  } catch (err) {
    problems.push({ harness, msg: err.message });
    return null;
  }
}

function checkPinned(argv, spec, label, problems, harness) {
  const pkg = packageOf(spec);
  const found = (argv ?? []).filter((a) => typeof a === 'string' && packageOf(a) === pkg);
  const exact = found.some((a) => a !== pkg && EXACT.test(a.slice(pkg.length + 1)));
  if (!exact) problems.push({ harness, msg: `MCP ${label}: ${pkg} sem versão exata (${found.join(', ') || 'ausente'})` });
}

function checkMcp(pkg, target, harness, problems) {
  const { servers } = loadPlan(pkg);
  if (harness.includes('claude')) {
    const mcp = readConfigSafe(target, '.mcp.json', problems, 'claude');
    const settings = readConfigSafe(target, '.claude/settings.json', problems, 'claude');
    for (const s of servers) {
      if (mcp) checkPinned(getAt(mcp, ['mcpServers', s.name, 'args']), s.argv[1], s.name, problems, 'claude');
      const deny = settings ? getAt(settings, ['permissions', 'deny']) ?? [] : [];
      for (const tool of s.deny) {
        if (settings && !deny.includes(`mcp__${s.name}__${tool}`)) problems.push({ harness: 'claude', msg: `.claude/settings.json sem a negação mcp__${s.name}__${tool}` });
      }
    }
  }
  if (harness.includes('opencode')) {
    const oc = readConfigSafe(target, '.opencode/opencode.jsonc', problems, 'opencode');
    for (const s of servers) {
      if (!oc) break;
      checkPinned(getAt(oc, ['mcp', s.name, 'command']), s.argv[1], s.name, problems, 'opencode');
      for (const tool of s.deny) {
        if (getAt(oc, ['permission', `${s.name}_${tool}`]) !== 'deny') problems.push({ harness: 'opencode', msg: `.opencode/opencode.jsonc sem permission.${s.name}_${tool}: deny` });
      }
    }
  }
}

function checkAgentsMd(target, problems) {
  const text = readText(target, 'AGENTS.md');
  if (text === null) return problems.push({ all: true, msg: 'AGENTS.md não existe' });
  for (const heading of ['## Stack', '## Portões de verificação']) {
    if (!text.split('\n').some((l) => l.trim() === heading)) problems.push({ all: true, msg: `AGENTS.md sem a seção ${heading}` });
  }
}

/** Playwright e um navegador no projeto: sem eles o E2E não roda, o que limita, mas não bloqueia. */
function checkPlaywright(target, warnings) {
  if (!existsSync(path.join(target, 'node_modules', '@playwright', 'test'))) {
    warnings.push('playwright: @playwright/test não está no node_modules do projeto; o E2E não roda (npm i -D @playwright/test)');
    return;
  }
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH
    || (process.platform === 'darwin' ? path.join(homedir(), 'Library', 'Caches', 'ms-playwright') : path.join(homedir(), '.cache', 'ms-playwright'));
  const hasChromium = existsSync(cache) && statSync(cache).isDirectory()
    && readdirSync(cache).some((n) => n.startsWith('chromium'));
  if (!hasChromium) warnings.push(`playwright: nenhum chromium em ${cache}; o E2E não roda (npx playwright install chromium)`);
}

/** Saída 0 sem problema, 1 com algum. */
export function doctor(pkg, target) {
  safePath(target, MANIFEST_REL);
  const manifest = readManifest(target);
  out(`k-toolkit doctor em ${target}`);
  if (!manifest) {
    out(`problema: ${MANIFEST_REL} não existe; nada instalado pelo k-toolkit (rode o init)`);
    return 1;
  }
  const problems = [];
  const warnings = [];
  checkCli(manifest.harness, problems);
  checkItems(target, manifest, problems);
  checkMcp(pkg, target, manifest.harness, problems);
  checkAgentsMd(target, problems);
  checkPlaywright(target, warnings);

  for (const p of problems) out(`problema: ${p.msg}`);
  for (const w of warnings) out(`aviso: ${w}`);
  for (const h of manifest.harness) {
    const mine = problems.filter((p) => p.all || p.harness === h);
    const state = mine.length ? 'blocked' : warnings.length ? 'limited' : 'supported';
    out(`${h}: ${state}${mine.length ? ` (${mine.length} problema(s))` : ''}`);
  }
  return problems.length ? 1 : 0;
}
