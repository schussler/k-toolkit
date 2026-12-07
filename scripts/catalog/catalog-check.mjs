#!/usr/bin/env node
// Portão "Catálogo" (docs/in-progress/processo/k-toolkit-biblioteca.md, seção Catálogo): confere que
// toolkit/catalog.json e as skills do toolkit dizem a mesma coisa. Sai com 1 e uma linha por defeito, cada uma
// começando pelo id do item ou pelo caminho da skill.
// Uso: node scripts/catalog/catalog-check.mjs
// Só node: — o script é copiado para projetos e fixtures sem dependências.

import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CATALOG = 'toolkit/catalog.json';
const LIBRARY = '.agents/skills';
const STACK = 'toolkit/stack';
const CLAUDE_LINKS = '.claude/skills';
const ESTADOS = new Set(['padrao', 'stack', 'candidato', 'rejeitado']);
const TIPOS = new Set(['skill', 'agent', 'mcp', 'regra', 'hook']);
const WITH_CONTENT = new Set(['padrao', 'stack']);
// O que é só de um harness vive num arquivo de referência com o nome dele, carregado sob demanda.
const HARNESS_REFERENCE = /^references\/(claude|opencode|codex)\.md$/;
const HARNESS_MARKERS = [
  [/\.claude\//, '`.claude/`'],
  [/\.opencode\//, '`.opencode/`'],
  [/CLAUDE\.md/, '`CLAUDE.md`'],
  [/\b(?:Agent|Task)\(/, 'ferramenta `Agent`/`Task`'],
];
const MD_LINK = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

const abs = (rel) => path.join(ROOT, rel);
const isDir = (p) => existsSync(p) && lstatSync(p).isDirectory();

/** Arquivos .md sob `dir`, sem seguir symlink. */
function markdownFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) markdownFiles(full, out);
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

/** Texto fora de blocos de código cercados: exemplo de código não é link nem instrução da skill. */
const outsideFences = (text) => text.split(/^```.*$/m).filter((_, i) => i % 2 === 0).join('\n');

function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return null;
  const field = (key) => m[1].match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'))?.[1].trim().replace(/^["']|["']$/g, '');
  return { name: field('name'), description: field('description') };
}

function loadCatalog(problems) {
  if (!existsSync(abs(CATALOG))) {
    problems.push(`${CATALOG}: não existe`);
    return [];
  }
  let raw;
  try {
    raw = JSON.parse(readFileSync(abs(CATALOG), 'utf8'));
  } catch (e) {
    problems.push(`${CATALOG}: JSON inválido (${e.message})`);
    return [];
  }
  const items = Array.isArray(raw) ? raw : raw?.items;
  if (!Array.isArray(items)) {
    problems.push(`${CATALOG}: esperava uma lista de itens`);
    return [];
  }
  return items;
}

function checkSkillContent(item, problems) {
  const dir = abs(item.caminho);
  const say = (msg) => problems.push(`${item.id}: ${msg}`);
  if (!isDir(dir)) return say(`diretório ${item.caminho} não existe`);
  const skillFile = path.join(dir, 'SKILL.md');
  if (!existsSync(skillFile)) return say(`${item.caminho} sem SKILL.md`);
  const fm = frontmatter(readFileSync(skillFile, 'utf8'));
  if (!fm?.name) say('SKILL.md sem `name:` no frontmatter');
  else if (fm.name !== path.basename(item.caminho)) say(`\`name: ${fm.name}\` diferente do diretório ${path.basename(item.caminho)}`);
  if (!fm?.description) say('SKILL.md sem `description:`');

  for (const file of markdownFiles(dir)) {
    const rel = path.relative(dir, file).split(path.sep).join('/');
    const text = outsideFences(readFileSync(file, 'utf8'));
    if (!HARNESS_REFERENCE.test(rel)) {
      for (const [re, label] of HARNESS_MARKERS) {
        if (re.test(text)) say(`${rel} cita ${label} fora de references/<harness>.md`);
      }
    }
    for (const [, target] of text.matchAll(MD_LINK)) {
      if (/^(https?:|mailto:|#)/.test(target)) continue;
      const local = decodeURIComponent(target.split('#')[0]);
      if (local && !existsSync(path.resolve(path.dirname(file), local))) say(`${rel}: link quebrado para ${target}`);
    }
  }
}

function checkItem(item, ids, problems) {
  const id = item?.id ?? '(sem id)';
  const say = (msg) => problems.push(`${id}: ${msg}`);
  if (!item?.id) say('item sem `id`');
  if (!TIPOS.has(item?.tipo)) say(`tipo inválido: ${item?.tipo}`);
  if (!ESTADOS.has(item?.estado)) say(`estado inválido: ${item?.estado}`);
  if (item?.estado === 'rejeitado' && !item.motivo) say('rejeitado sem `motivo`');
  for (const dep of item?.dependencias ?? []) if (!ids.has(dep)) say(`dependência ${dep} não está no catálogo`);

  if (!WITH_CONTENT.has(item?.estado)) {
    // Candidato e rejeitado não têm conteúdo copiado (licença não confirmada, ou fora do toolkit).
    if (item?.caminho && existsSync(abs(item.caminho))) say(`${item.estado} com conteúdo em ${item.caminho}`);
    return;
  }
  if (!item.licenca) say('sem `licenca`');
  if (!item.origem?.ref) say('sem `origem.ref`');
  if (item.tipo !== 'skill') return;
  const base = item.estado === 'padrao' ? LIBRARY : STACK;
  if (item.caminho !== `${base}/${item.id}`) return say(`caminho deveria ser ${base}/${item.id}, não ${item.caminho}`);
  checkSkillContent(item, problems);
}

function checkClaudeLinks(items, problems) {
  const dir = abs(CLAUDE_LINKS);
  const entries = isDir(dir) ? readdirSync(dir).filter((n) => n.startsWith('k-')) : [];
  for (const name of entries) {
    const link = path.join(dir, name);
    const canonical = abs(`${LIBRARY}/${name}`);
    const say = (msg) => problems.push(`${name}: ${CLAUDE_LINKS}/${name} ${msg}`);
    if (!lstatSync(link).isSymbolicLink()) { say('é cópia, não symlink para a biblioteca'); continue; }
    const target = readlinkSync(link);
    if (path.isAbsolute(target)) { say(`é symlink absoluto (${target}); use caminho relativo`); continue; }
    if (!existsSync(link)) { say(`é symlink quebrado (${target})`); continue; }
    if (!existsSync(canonical) || realpathSync(link) !== realpathSync(canonical)) say(`aponta para ${target}, não para ${LIBRARY}/${name}`);
  }
  for (const item of items.filter((i) => i?.estado === 'padrao' && i?.tipo === 'skill')) {
    if (!entries.includes(item.id)) problems.push(`${item.id}: sem link ${CLAUDE_LINKS}/${item.id} para o Claude`);
  }
}

function checkOrphans(items, problems) {
  const cataloged = new Set(items.map((i) => i?.caminho).filter(Boolean));
  for (const base of [LIBRARY, STACK]) {
    if (!isDir(abs(base))) continue;
    for (const name of readdirSync(abs(base))) {
      if (!cataloged.has(`${base}/${name}`)) problems.push(`${name}: ${base}/${name} está fora do catálogo`);
    }
  }
}

function main() {
  const problems = [];
  const items = loadCatalog(problems);
  const ids = new Set(items.map((i) => i?.id).filter(Boolean));
  for (const item of items) checkItem(item, ids, problems);
  checkClaudeLinks(items, problems);
  checkOrphans(items, problems);
  if (problems.length) {
    process.stderr.write(`catalog-check: ${problems.length} problema(s)\n${problems.map((p) => `- ${p}`).join('\n')}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`catalog-check: ok (${items.length} item(ns))\n`);
}

main();
