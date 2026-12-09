// doctor (spec docs/implemented/processo/k-toolkit-instalador.md, "doctor"): só lê. Confere as CLIs e o Node do
// PATH, cada item do manifesto contra o disco, a versão exata dos MCPs e as negações, e diz por harness se o
// estado é supported, limited ou blocked. Não inicia MCP nenhum.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { desiredMark, identity, inspect, itemPath, label, readText, recordedMark } from './artifacts.mjs';
import { getAt, parseConfig } from './config.mjs';
import { InstallError, lexists, safePath, show } from './fsutil.mjs';
import { desiredArtifacts } from './payload.mjs';
import { loadPlan } from '../render/plan.mjs';
import { MANIFEST_REL, PENDING_REL, readManifest } from './state.mjs';

const MIN_NODE = 22;
const MIN_OPENCODE = 2;
const MIN_PNPM = 9;
const EXACT = /^\d+\.\d+\.\d+$/;

const out = (line = '') => process.stdout.write(`${line}\n`);

/**
 * `<bin> --version` pelo PATH do processo: `{ version }` ou `{ error }` dizendo por que não respondeu. Roda com
 * HOME e XDG_* num diretório temporário apagado em seguida: o opencode grava um log no diretório de dados a cada
 * chamada, até no `--version`, e o doctor não escreve fora do alvo.
 */
function cliVersion(bin) {
  const scratch = mkdtempSync(path.join(tmpdir(), 'k-toolkit-doctor-'));
  const env = {
    ...process.env, HOME: scratch, USERPROFILE: scratch, XDG_CONFIG_HOME: path.join(scratch, 'config'),
    XDG_DATA_HOME: path.join(scratch, 'data'), XDG_STATE_HOME: path.join(scratch, 'state'), XDG_CACHE_HOME: path.join(scratch, 'cache'),
    // Sem isto, um CODEX_HOME da pessoa seria herdado pelo `codex --version` e o doctor sairia do scratch.
    CODEX_HOME: path.join(scratch, 'codex'),
  };
  let r;
  try {
    r = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 15_000, env });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  if (r.error?.code === 'ENOENT') return { error: `${bin} não encontrado no PATH` };
  if (r.error) return { error: `${bin} --version falhou (${r.error.code ?? r.error.message})` };
  if (r.status !== 0) return { error: `${bin} --version saiu com ${r.status ?? r.signal}` };
  return { version: show(`${r.stdout}`.trim()) };
}

const major = (version) => Number(/(\d+)\.\d+/.exec(version ?? '')?.[1] ?? NaN);

/** Pacote npm de um argv `pkg@versão` (o escopo `@org/` não conta como separador). */
const packageOf = (spec) => spec.slice(0, spec.lastIndexOf('@') > 0 ? spec.lastIndexOf('@') : spec.length);

function checkCli(harness, problems) {
  const node = cliVersion('node');
  if (node.error) problems.push({ all: true, msg: `${node.error} (precisa de Node >= ${MIN_NODE})` });
  else if (!(major(node.version.replace(/^v/, '')) >= MIN_NODE)) problems.push({ all: true, msg: `node ${node.version} no PATH; precisa de Node >= ${MIN_NODE}` });
  else out(`ok: node ${node.version}`);
  if (harness.includes('claude')) {
    const v = cliVersion('claude');
    if (v.error) problems.push({ harness: 'claude', msg: v.error });
    else out(`ok: claude ${v.version}`);
  }
  if (harness.includes('opencode')) {
    const v = cliVersion('opencode');
    if (v.error) problems.push({ harness: 'opencode', msg: v.error });
    else if (!(major(v.version) >= MIN_OPENCODE)) problems.push({ harness: 'opencode', msg: `opencode ${v.version}; precisa de OpenCode >= ${MIN_OPENCODE}.0` });
    else out(`ok: opencode ${v.version}`);
  }
  // Os MCPs gerados rodam `pnpm dlx`: sem pnpm no PATH, eles não sobem.
  const pnpm = cliVersion('pnpm');
  if (pnpm.error) problems.push({ all: true, msg: `${pnpm.error} (os MCPs gerados rodam pnpm dlx; precisa de pnpm >= ${MIN_PNPM})` });
  else if (!(major(pnpm.version) >= MIN_PNPM)) problems.push({ all: true, msg: `pnpm ${pnpm.version} no PATH; precisa de pnpm >= ${MIN_PNPM}` });
  else out(`ok: pnpm ${pnpm.version}`);
  if (harness.includes('codex')) {
    const v = cliVersion('codex');
    if (v.error) problems.push({ harness: 'codex', msg: v.error });
    else out(`ok: codex ${v.version}`);
  }
}

const harnessOf = (rel) => (rel.startsWith('.claude/') || rel === '.mcp.json' || rel === 'CLAUDE.md' ? 'claude'
  : rel.startsWith('.opencode/') ? 'opencode'
    : rel.startsWith('.codex/') ? 'codex' : null);

/** Uma conferência que não deu para fazer (JSONC inválido, marcador quebrado) é problema, e o resto segue. */
function inspectSafe(target, a, where, problems) {
  try {
    return inspect(target, a);
  } catch (err) {
    if (!(err instanceof InstallError)) throw err;
    problems.push({ ...where, msg: err.message });
    return null;
  }
}

function checkItems(target, manifest, problems) {
  for (const item of manifest.itens) {
    const rel = itemPath(item);
    const where = { harness: harnessOf(rel), all: harnessOf(rel) === null };
    const cur = inspectSafe(target, item, where, problems);
    const name = label(item);
    if (cur === null) continue;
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

function checkPinned(argv, spec, name, problems, harness) {
  const pkg = packageOf(spec);
  const found = (Array.isArray(argv) ? argv : []).filter((a) => typeof a === 'string' && packageOf(a) === pkg);
  const exact = found.some((a) => a !== pkg && EXACT.test(a.slice(pkg.length + 1)));
  if (!exact) problems.push({ harness, msg: `MCP ${name}: ${pkg} sem versão exata (${show(found.join(', ')) || 'ausente'})` });
}

const commandOf = (server) => (Array.isArray(server?.command) ? server.command[0] : server?.command);
const argsOf = (server) => (Array.isArray(server?.command) ? server.command.slice(1) : server?.args ?? []);

/** `pnpm dlx <pacote>@<versão>`; a forma antiga com `npx` é deriva, não "sem versão". */
function checkDlx(rel, name, server, problems, harness) {
  const command = commandOf(server);
  const args = argsOf(server);
  if (command === 'npx' || args.includes('-y')) {
    problems.push({ harness, msg: `${rel} ${name}: instalação antiga com npx; o toolkit usa pnpm dlx (deriva)` });
    return;
  }
  if (command !== 'pnpm' || args[0] !== 'dlx') {
    problems.push({ harness, msg: `${rel} ${name}: sem pnpm dlx (${show(command)} ${show(args[0] ?? '')})` });
  }
}

function checkMcp(pkg, target, harness, problems) {
  const { servers } = loadPlan(pkg);
  if (harness.includes('claude')) {
    const mcp = readConfigSafe(target, '.mcp.json', problems, 'claude');
    const settings = readConfigSafe(target, '.claude/settings.json', problems, 'claude');
    for (const s of servers) {
      const server = mcp ? getAt(mcp, ['mcpServers', s.name]) : undefined;
      if (mcp) checkDlx('.mcp.json', s.name, server, problems, 'claude');
      if (mcp) checkPinned(argsOf(server), s.argv[1], s.name, problems, 'claude');
      const rawDeny = settings ? getAt(settings, ['permissions', 'deny']) : undefined;
      const deny = Array.isArray(rawDeny) ? rawDeny : [];
      for (const tool of s.deny) {
        if (settings && !deny.includes(`mcp__${s.name}__${tool}`)) problems.push({ harness: 'claude', msg: `.claude/settings.json sem a negação mcp__${s.name}__${tool}` });
      }
    }
  }
  if (harness.includes('opencode')) {
    const oc = readConfigSafe(target, '.opencode/opencode.jsonc', problems, 'opencode');
    for (const s of servers) {
      const server = oc ? getAt(oc, ['mcp', s.name]) : undefined;
      if (oc) checkDlx('.opencode/opencode.jsonc', s.name, server, problems, 'opencode');
      if (oc) checkPinned(argsOf(server), s.argv[1], s.name, problems, 'opencode');
      for (const tool of s.deny) {
        if (getAt(oc, ['permission', `${s.name}_${tool}`]) !== 'ask') problems.push({ harness: 'opencode', msg: `.opencode/opencode.jsonc sem permission.${s.name}_${tool}: ask` });
      }
    }
  }
  if (harness.includes('codex')) {
    const cf = readConfigSafe(target, '.codex/config.toml', problems, 'codex');
    for (const s of servers) {
      const server = cf ? getAt(cf, ['mcp_servers', s.name]) : undefined;
      if (cf) checkDlx('.codex/config.toml', s.name, server, problems, 'codex');
      if (cf) checkPinned(argsOf(server), s.argv[1], s.name, problems, 'codex');
      for (const tool of s.deny) {
        const disabled = getAt(cf, ['mcp_servers', s.name, 'disabled_tools']);
        if (!Array.isArray(disabled) || !disabled.includes(tool)) {
          problems.push({ harness: 'codex', msg: `.codex/config.toml sem mcp_servers.${s.name}.disabled_tools com ${tool}` });
        }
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

/**
 * Artefatos que o pacote quer e que o manifesto não tem (um conflito do init, um arquivo do projeto no lugar):
 * o toolkit não está inteiro. Valor igual ao do pacote já declarado pelo projeto conta como presente; o
 * esqueleto de docs/ é do projeto e fica fora. As preferências do adaptador (`preferencia` no payload) são só aviso.
 */
function checkPayload(pkg, target, manifest, problems, warnings) {
  const managed = new Set(manifest.itens.map(identity));
  const { artifacts, dropped } = desiredArtifacts(pkg, { harness: manifest.harness, stack: manifest.stack, typed: [] });
  for (const d of dropped) warnings.push(`${d.id}, do manifesto, o pacote não instala mais por --with (${d.reason}); o update o tira`);
  for (const a of artifacts) {
    if (a.semente || managed.has(identity(a))) continue;
    const rel = itemPath(a);
    const where = { harness: harnessOf(rel), all: harnessOf(rel) === null };
    const cur = inspectSafe(target, a, where, problems);
    if (cur === null || (cur.present && cur.mark === desiredMark(a))) continue;
    const msg = `não instalado pelo k-toolkit (${cur.present ? 'o projeto tem outro conteúdo no lugar' : 'ausente'}): ${label(a)}`;
    if (a.preferencia) warnings.push(msg);
    else problems.push({ ...where, msg });
  }
}

/** Codex descobre `AGENTS.md`, `.codex/` e agents por projeto git: sem repositório, a instalação fica limitada. */
function checkCodexRepo(target, harness, warnings) {
  if (!harness.includes('codex')) return;
  if (existsSync(path.join(target, '.git'))) return;
  warnings.push('codex: o projeto não é um repositório git; o Codex usa o repositório para achar AGENTS.md e .codex/ (git init)');
}

/** Playwright e um navegador no projeto: sem eles o E2E não roda, o que limita, mas não bloqueia. */
function checkPlaywright(target, warnings) {
  if (!existsSync(path.join(target, 'node_modules', '@playwright', 'test'))) {
    warnings.push('playwright: @playwright/test não está no node_modules do projeto; o E2E não roda (pnpm add -D @playwright/test)');
    return;
  }
  // PLAYWRIGHT_BROWSERS_PATH=0 guarda os navegadores dentro do próprio pacote, no node_modules do projeto.
  const env = process.env.PLAYWRIGHT_BROWSERS_PATH;
  const cache = env === '0' ? path.join(target, 'node_modules', 'playwright-core', '.local-browsers')
    : env || (process.platform === 'darwin' ? path.join(homedir(), 'Library', 'Caches', 'ms-playwright') : path.join(homedir(), '.cache', 'ms-playwright'));
  const hasChromium = existsSync(cache) && statSync(cache).isDirectory()
    && readdirSync(cache).some((n) => n.startsWith('chromium'));
  if (!hasChromium) warnings.push(`playwright: nenhum chromium em ${cache}; o E2E não roda (pnpm exec playwright install chromium)`);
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
  if (lexists(safePath(target, PENDING_REL))) problems.push({ all: true, msg: `${PENDING_REL} existe: um init ou update parou no meio (rode o init de novo para retomar)` });
  checkCli(manifest.harness, problems);
  checkItems(target, manifest, problems);
  checkPayload(pkg, target, manifest, problems, warnings);
  checkMcp(pkg, target, manifest.harness, problems);
  checkAgentsMd(target, problems);
  checkCodexRepo(target, manifest.harness, warnings);
  checkPlaywright(target, warnings);

  out('MCPs: só a declaração foi conferida, nenhum servidor foi iniciado; o E2E se confere com o portão E2E do AGENTS.md.');
  if (manifest.harness.includes('codex')) {
    out('codex: a proibição de editar por papel é instrucional; o harness não impõe sandbox por papel.');
  }
  for (const p of problems) out(`problema: ${p.msg}`);
  for (const w of warnings) out(`aviso: ${w}`);
  for (const h of manifest.harness) {
    const mine = problems.filter((p) => p.all || p.harness === h);
    const state = mine.length ? 'blocked' : warnings.length ? 'limited' : 'supported';
    out(`${h}: ${state}${mine.length ? ` (${mine.length} problema(s))` : ''}`);
  }
  return problems.length ? 1 : 0;
}
