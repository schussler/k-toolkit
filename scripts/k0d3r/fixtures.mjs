// Shared fixtures for the k0d3r CLI tests (not a test file). Written from the spec alone
// (docs/in-progress/processo/harness-mult-runtime-atualizavel.md, "Plano de build — fase 2").
// The package and the project are throwaway directories; the CLI is exercised only through its command line.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), 'k0d3r.mjs');
export const SECTION_HEADING = '## Contrato do harness';

const dirs = [];
export const cleanup = () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
};
export function tmp(prefix = 'k0d3r-') {
  const d = mkdtempSync(path.join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}

export const sha = (buf) => createHash('sha256').update(buf).digest('hex');

// A missing CLI makes node exit 1, which would pass every "exits 1" test by accident, and an uncaught exception
// also exits 1 and looks like a refusal. Both are rejected here, so a refusal test needs the real refusal.
export function run(args, { cwd, env } = {}) {
  assert.ok(existsSync(CLI), 'a CLI não existe: ' + CLI);
  const r = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    cwd,
    input: '', // stdin is not a terminal: the non-interactive path
    env: { ...process.env, ...env },
    timeout: 30000,
  });
  assert.doesNotMatch(r.stderr, /^\s+at .+:\d+:\d+\)?$/m, 'a CLI quebrou em vez de responder:\n' + r.stderr);
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, out: r.stdout + r.stderr };
}

// True when some line of the output is "<action> <path>" (indentation and a trailing note are allowed).
export function hasPlanLine(out, action, rel) {
  return out.split('\n').some((l) => {
    const t = l.trim();
    return t === `${action} ${rel}` || t.startsWith(`${action} ${rel} `) || t.startsWith(`${action} ${rel}(`);
  });
}

// --- the package ---------------------------------------------------------------------

// Strings that must never be echoed by the CLI nor stored in install.json.
export const MARK = {
  agents: 'MARCADOR-CONTEUDO-AGENTS-7f3a',
  skill: 'MARCADOR-CONTEUDO-SKILL-91c2',
  section: 'MARCADOR-CONTEUDO-SECAO-55de',
  project: 'MARCADOR-TEXTO-DO-PROJETO-0b8e',
};

export const MANAGED_FILES = [
  '.agents/skills/k0d3r-task/SKILL.md',
  '.agents/skills/k0d3r-task/refs/guia.md',
  '.claude/commands/k0d3r-task.md',
  '.claude/rules/common/git-workflow.md',
  'AGENTS.md',
  'harness/adapters/claude.json',
  'harness/adapters/codex.json',
  'harness/core/contract.json',
  'harness/notas.txt',
  'scripts/harness/harness-contract.mjs',
];
export const MANAGED_ALL = [...MANAGED_FILES, 'CLAUDE.md'].sort();

export const PKG_CLAUDE_MD =
  `# CLAUDE.md\n\nAcordo do mantenedor ${MARK.project}\n\n## Stack\n\n- Linguagens: node\n\n` +
  `${SECTION_HEADING}\n\nPrimeira linha da secao ${MARK.section}\nSegunda linha da secao\nTerceira linha da secao\n\n` +
  `## Toolbox\n\nresto do arquivo do mantenedor\n`;

const adapter = (name, entry, evidences) => ({
  adapter: name,
  runtime: { name, kind: 'local', crossSessionMessaging: false },
  contractVersion: 1,
  entry: { invocation: '/k0d3r-task', file: entry },
  pause: { mechanism: 'pausa', resumeOn: 'explicit-human-response' },
  limits: { maxFixCycles: 3 },
  routing: { source: name === 'claude' ? '.claude/model-routing.json' : '.codex/config.toml' },
  coverage: {
    roles: {},
    artifacts: { classification: { evidence: { file: evidences[0], text: 'x' } } },
    approvals: { 'plan-acceptance': { evidence: { file: evidences[1] ?? evidences[0], text: 'y' } } },
    invariants: {},
  },
});

export function packageFiles() {
  return {
    'harness/core/contract.json': JSON.stringify({ contractVersion: 1 }, null, 2) + '\n',
    'harness/adapters/claude.json':
      JSON.stringify(adapter('claude', '.claude/commands/k0d3r-task.md', ['CLAUDE.md', '.claude/rules/common/git-workflow.md']), null, 2) + '\n',
    'harness/adapters/codex.json':
      JSON.stringify(adapter('codex', '.agents/skills/k0d3r-task/SKILL.md', ['AGENTS.md']), null, 2) + '\n',
    'harness/notas.txt': 'notas do harness\n',
    'AGENTS.md': `# AGENTS\n\nInstrucoes do Codex ${MARK.agents}\n`,
    '.agents/skills/k0d3r-task/SKILL.md': `---\nname: k0d3r-task\ndescription: entrada\n---\n\n${MARK.skill}\n`,
    '.agents/skills/k0d3r-task/refs/guia.md': 'guia\r\ncom CRLF e bytes crus\n',
    '.claude/commands/k0d3r-task.md': '# comando\n',
    '.claude/rules/common/git-workflow.md': '# git\n',
    'scripts/harness/harness-contract.mjs': '// stub do check\n',
    'CLAUDE.md': PKG_CLAUDE_MD,
    // Present in the package but never part of the managed set:
    'README.md': 'readme do pacote\n',
    '.claude/commands/outro.md': '# outro\n',
    'docs/x.md': '# x\n',
    'scripts/outro.mjs': '// outro\n',
    '.k0d3r/estado.json': '{}\n',
  };
}

export function writeTree(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  }
}

// The text of the section: from the heading line to the line before the next "## ", trailing newlines reduced to one.
export function sectionOf(text) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l === SECTION_HEADING);
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  if (end < 0) end = lines.length;
  return lines.slice(start, end).join('\n').replace(/\n+$/, '') + '\n';
}
export const PKG_SECTION = sectionOf(PKG_CLAUDE_MD);

// The release manifest as the spec defines it, derived independently of the CLI under test.
export function expectedRelease(pkg, { version = '0.1.0', compatibleFrom = '0.1.0' } = {}) {
  const files = new Set();
  const walk = (dir) => {
    for (const e of readdirSync(path.join(pkg, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, e.name);
      if (e.isDirectory()) walk(rel);
      else files.add(rel);
    }
  };
  walk('harness');
  files.delete('harness/release.json');
  if (existsSync(path.join(pkg, '.agents/skills/k0d3r-task'))) walk('.agents/skills/k0d3r-task');
  for (const f of ['AGENTS.md', 'scripts/harness/harness-contract.mjs']) if (existsSync(path.join(pkg, f))) files.add(f);
  const adapters = [];
  for (const f of readdirSync(path.join(pkg, 'harness/adapters')).filter((n) => n.endsWith('.json')).sort()) {
    const m = JSON.parse(readFileSync(path.join(pkg, 'harness/adapters', f), 'utf8'));
    adapters.push(m.adapter);
    files.add(m.entry.file);
    for (const g of Object.values(m.coverage)) for (const c of Object.values(g)) for (const e of [c.evidence].flat()) files.add(e.file);
  }
  files.delete('CLAUDE.md');
  const entries = [...files].sort().map((p) => ({ path: p, kind: 'file', sha256: sha(readFileSync(path.join(pkg, p))) }));
  entries.push({
    path: 'CLAUDE.md',
    kind: 'section',
    heading: SECTION_HEADING,
    sha256: sha(sectionOf(readFileSync(path.join(pkg, 'CLAUDE.md'), 'utf8'))),
  });
  entries.sort((a, b) => (a.path < b.path ? -1 : 1));
  const core = JSON.parse(readFileSync(path.join(pkg, 'harness/core/contract.json'), 'utf8'));
  return {
    name: 'k0d3r-harness',
    version,
    contractVersion: core.contractVersion,
    compatibleFrom,
    requires: { node: '>=20' },
    adapters,
    files: entries,
  };
}

export function writeRelease(pkg, opts) {
  const rel = expectedRelease(pkg, opts);
  writeFileSync(path.join(pkg, 'harness/release.json'), JSON.stringify(rel, null, 2) + '\n');
  return rel;
}

// A package directory with the sample files; `release` selects whether harness/release.json is written
// (by the test, from the spec, so install tests do not depend on the `release` command).
export function makePackage({ release = true, files = {}, version, compatibleFrom } = {}) {
  const pkg = tmp('k0d3r-pkg-');
  writeTree(pkg, { ...packageFiles(), ...files });
  if (release) writeRelease(pkg, { version, compatibleFrom });
  return pkg;
}

export const makeProject = (files = {}) => {
  const root = tmp('k0d3r-prj-');
  writeTree(root, files);
  return root;
};

// --- snapshots -----------------------------------------------------------------------

// Every entry under dir: type, bytes (or link target) and mtime. Used to prove "nothing was written".
export function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const abs = path.join(d, e.name);
      const rel = path.relative(dir, abs).split(path.sep).join('/');
      const st = lstatSync(abs);
      if (st.isSymbolicLink()) out[rel] = { type: 'link', target: readlinkSync(abs) };
      else if (st.isDirectory()) {
        out[rel] = { type: 'dir' };
        walk(abs);
      } else out[rel] = { type: 'file', content: readFileSync(abs).toString('base64'), mtimeMs: st.mtimeMs };
    }
  };
  walk(dir);
  return out;
}

export const listAll = (dir) => Object.keys(snapshot(dir)).sort();

export const read = (root, rel) => readFileSync(path.join(root, rel), 'utf8');
export const readJson = (root, rel) => JSON.parse(read(root, rel));

export const install = (root, pkg, extra = []) => run(['install', '--root', root, '--source', pkg, '--yes', ...extra]);
