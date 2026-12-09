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
const OPCIONAL = 'toolkit/opcional';
const CLAUDE_LINKS = '.claude/skills';
const AGENTS = 'toolkit/agents';
// Onde uma cópia de skill de candidato ou rejeitado apareceria (critério 3: sem licença confirmada, sem conteúdo).
const SKILL_DIRS = [LIBRARY, STACK, OPCIONAL, CLAUDE_LINKS, '.opencode/skills'];
const ESTADOS = new Set(['padrao', 'stack', 'opcional', 'candidato', 'rejeitado']);
const TIPOS = new Set(['skill', 'agent', 'mcp', 'regra', 'hook']);
const WITH_CONTENT = new Set(['padrao', 'stack', 'opcional']);
// Onde mora a cópia canônica de cada estado com conteúdo: só a `padrao` fica ativa neste repositório.
const BASE_BY_ESTADO = { padrao: LIBRARY, stack: STACK, opcional: OPCIONAL };
// O que é só de um harness vive num arquivo de referência com o nome dele, carregado sob demanda.
const HARNESS_REFERENCE = /^references\/(claude|opencode|codex)\.md$/;
// Valem também dentro de bloco de código: um exemplo de comando é instrução da skill.
const HARNESS_MARKERS = [
  [/\.claude\//, '`.claude/`'],
  [/\.opencode\//, '`.opencode/`'],
  [/CLAUDE\.md/, '`CLAUDE.md`'],
  [/\b(?:Agent|Task)\(|`(?:Agent|Task)`|\b(?:Agent|Task) tool\b|\bferramenta `?(?:Agent|Task)\b/, 'ferramenta `Agent`/`Task`'],
];
const INLINE_LINK = /\[(?:[^[\]]|\[[^\]]*\])*\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g;
const REFERENCE_LINK = /^ {0,3}\[[^\]]+\]:\s*(<[^>]*>|\S+)/gm;
const HTML_LINK = /<a\s[^>]*href="([^"]+)"/g;
const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

const abs = (rel) => path.join(ROOT, rel);
const isDir = (p) => existsSync(p) && lstatSync(p).isDirectory();
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isInside = (p, dir) => p === dir || p.startsWith(dir + path.sep);

/** Arquivos .md sob `dir`, sem seguir symlink; os symlinks vão para `links`. */
function walkSkill(dir, out = { markdown: [], links: [] }) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) out.links.push(full);
    else if (entry.isDirectory()) walkSkill(full, out);
    else if (entry.isFile() && /\.md$/i.test(entry.name)) out.markdown.push(full);
  }
  return out;
}

/** O texto com o conteúdo dos blocos cercados apagado (cerca de ``` ou ~~~, recuo de até 3 espaços, CommonMark). */
function prose(text) {
  let fence = null;
  return text.split('\n').map((line) => {
    const m = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (!fence) {
      if (!m || (m[1][0] === '`' && m[2].includes('`'))) return line;
      fence = m[1];
      return '';
    }
    if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !m[2].trim()) fence = null;
    return '';
  }).join('\n');
}

function linkTargets(text) {
  const visible = prose(text).replace(/`[^`\n]*`/g, '');
  return [INLINE_LINK, REFERENCE_LINK, HTML_LINK]
    .flatMap((re) => [...visible.matchAll(re)].map((m) => m[1].replace(/^<|>$/g, '')));
}

function frontmatter(text) {
  const m = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!m) return null;
  const lines = m[1].split('\n');
  const field = (key) => {
    const i = lines.findIndex((l) => l.startsWith(`${key}:`));
    if (i < 0) return '';
    let value = lines[i].slice(key.length + 1).trim();
    if (/^[|>][+-]?$/.test(value)) {
      const body = [];
      for (const l of lines.slice(i + 1)) {
        if (l !== '' && !/^\s/.test(l)) break;
        body.push(l.trim());
      }
      value = body.join(' ').trim();
    }
    value = value.replace(/^(["'])(.*)\1$/, '$2').trim();
    return value === '~' || value === 'null' ? '' : value;
  };
  return { name: field('name'), description: field('description') };
}

function loadCatalog(problems) {
  if (!existsSync(abs(CATALOG))) {
    problems.push(`${CATALOG}: não existe`);
    return [];
  }
  let items;
  try {
    items = JSON.parse(readFileSync(abs(CATALOG), 'utf8'));
  } catch (e) {
    problems.push(`${CATALOG}: JSON inválido (${e.message})`);
    return [];
  }
  if (!Array.isArray(items)) {
    problems.push(`${CATALOG}: esperava uma lista de itens no topo`);
    return [];
  }
  if (!items.length) problems.push(`${CATALOG}: catálogo vazio`);
  return items;
}

function checkLink(target, file, ctx) {
  if (URL_SCHEME.test(target) || target.startsWith('#')) return;
  const rel = ctx.rel(file);
  let local;
  try {
    local = decodeURIComponent(target.split('#')[0]);
  } catch {
    return ctx.say(`${rel}: link com escape inválido (${target})`);
  }
  if (!local) return;
  const resolved = path.resolve(path.dirname(file), local);
  const allowed = [ctx.dir, ...ctx.depDirs];
  if (path.isAbsolute(local) || !allowed.some((d) => isInside(resolved, d))) {
    return ctx.say(`${rel}: link ${target} aponta fora da skill (só vale para uma skill em \`dependencias\`)`);
  }
  // Compara a caixa do nome: no APFS o arquivo existe com outra caixa e quebra no Linux.
  const exists = existsSync(resolved) && readdirSync(path.dirname(resolved)).includes(path.basename(resolved));
  if (!exists) ctx.say(`${rel}: link quebrado para ${target}`);
}

function checkSkillContent(item, byId, problems) {
  const dir = abs(item.caminho);
  const say = (msg) => problems.push(`${item.id}: ${msg}`);
  if (!isDir(dir)) return say(`diretório ${item.caminho} não existe`);
  const skillFile = path.join(dir, 'SKILL.md');
  if (!existsSync(skillFile)) return say(`${item.caminho} sem SKILL.md`);
  const fm = frontmatter(readFileSync(skillFile, 'utf8'));
  if (!fm?.name) say('SKILL.md sem `name:` no frontmatter');
  else if (fm.name !== path.basename(item.caminho)) say(`\`name: ${fm.name}\` diferente do diretório ${path.basename(item.caminho)}`);
  if (!fm?.description) say('SKILL.md sem `description:`');

  const depDirs = (Array.isArray(item.dependencias) ? item.dependencias : [])
    .map((dep) => byId.get(dep)?.caminho).filter(isText).map(abs);
  const ctx = { dir, depDirs, say, rel: (f) => path.relative(dir, f).split(path.sep).join('/') };
  const { markdown, links } = walkSkill(dir);
  for (const link of links) say(`${ctx.rel(link)} é symlink; a cópia canônica tem só arquivos`);
  for (const file of markdown) {
    const text = readFileSync(file, 'utf8');
    if (!HARNESS_REFERENCE.test(ctx.rel(file))) {
      for (const [re, label] of HARNESS_MARKERS) {
        if (re.test(text)) say(`${ctx.rel(file)} cita ${label} fora de references/<harness>.md`);
      }
    }
    for (const target of linkTargets(text)) checkLink(target, file, ctx);
  }
}

function checkDependencies(item, byId, say) {
  if (item.dependencias === undefined) return;
  if (!Array.isArray(item.dependencias)) return say('`dependencias` não é uma lista');
  for (const dep of item.dependencias) {
    const target = byId.get(dep);
    if (dep === item.id) say(`dependência ${dep} é o próprio item`);
    else if (!target) say(`dependência ${dep} não está no catálogo`);
    else if (!WITH_CONTENT.has(target.estado)) say(`dependência ${dep} é ${target.estado}, sem conteúdo`);
    // O instalador só segue dependência de skill para skill (k-toolkit-agents-por-stack.md): o agent vem pelo
    // estado e pelo campo `stack`, não por dependência.
    else if (item.tipo !== 'skill' || target.tipo !== 'skill') say(`dependência ${dep} liga ${item.tipo} a ${target.tipo}; só skill depende de skill`);
  }
}

function checkItem(item, byId, problems) {
  const id = isText(item?.id) ? item.id : '(sem id)';
  const say = (msg) => problems.push(`${id}: ${msg}`);
  if (!isText(item?.id)) say('item sem `id`');
  if (!TIPOS.has(item?.tipo)) say(`tipo inválido: ${item?.tipo}`);
  if (!ESTADOS.has(item?.estado)) say(`estado inválido: ${item?.estado}`);
  if (item?.estado === 'rejeitado' && !isText(item.motivo)) say('rejeitado sem `motivo`');
  if (!isText(item?.licenca)) say('sem `licenca`');
  if (!isText(item?.atribuicao)) say('sem `atribuicao`');
  checkDependencies(item ?? {}, byId, say);

  if (!WITH_CONTENT.has(item?.estado)) {
    // Candidato e rejeitado não têm conteúdo copiado (licença não confirmada, ou fora do toolkit).
    const copies = [item?.caminho, ...(isText(item?.id) ? [...SKILL_DIRS.map((d) => `${d}/${item.id}`), `${AGENTS}/${item.id}.md`] : [])];
    for (const copy of new Set(copies.filter(isText))) {
      if (existsSync(abs(copy))) say(`${item.estado} com conteúdo em ${copy}`);
    }
    return;
  }
  if (!isText(item.origem?.ref)) say('sem `origem.ref`');
  if (item.tipo === 'agent') return checkAgentContent(item, say, byId);
  if (item.tipo !== 'skill') return say(`tipo ${item.tipo} ainda sem conferência de conteúdo; só skill e agent podem ser ${item.estado}`);
  const base = BASE_BY_ESTADO[item.estado];
  if (item.caminho !== `${base}/${item.id}`) return say(`caminho deveria ser ${base}/${item.id}, não ${item.caminho}`);
  checkSkillContent(item, byId, problems);
}

// Agent `stack` vem junto da skill de stack que o campo `stack` nomeia (spec
// docs/in-progress/processo/k-toolkit-agents-por-stack.md): sem ela, o instalador nunca o instalaria.
function checkAgentStack(item, byId, say) {
  if (!isText(item.stack)) return say('agent stack sem o campo `stack` com o id da skill de stack que o traz');
  const target = byId.get(item.stack);
  if (!target) return say(`stack ${item.stack} não existe no catálogo (agent órfão)`);
  if (target.tipo !== 'skill' || target.estado !== 'stack') {
    say(`stack ${item.stack} é ${target.tipo} de estado ${target.estado}, não skill stack (agent órfão)`);
  }
}

/**
 * Agent com conteúdo é um contrato neutro em toolkit/agents/ (spec docs/implemented/processo/k-toolkit-migracao.md,
 * fatia 5a); o render dá os adaptadores de cada harness.
 */
function checkAgentContent(item, say, byId) {
  if (item.estado === 'stack') checkAgentStack(item, byId, say);
  else if (item.stack !== undefined) say(`campo \`stack\` só vale em agent de estado stack, não ${item.estado}`);
  const expected = `${AGENTS}/${item.id}.md`;
  if (item.caminho !== expected) return say(`caminho deveria ser ${expected}, não ${item.caminho}`);
  if (!existsSync(abs(expected))) return say(`${expected} não existe`);
  const fm = frontmatter(readFileSync(abs(expected), 'utf8'));
  if (!fm?.name) say(`${expected} sem \`name:\` no frontmatter`);
  else if (fm.name !== item.id) say(`\`name: ${fm.name}\` diferente do arquivo ${expected}`);
  if (!fm?.description) say(`${expected} sem \`description:\``);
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
    if (target !== `../../${LIBRARY}/${name}`) { say(`aponta para ${target}, não para ../../${LIBRARY}/${name}`); continue; }
    if (!existsSync(link)) { say(`é symlink quebrado (${target})`); continue; }
    if (!existsSync(canonical) || realpathSync(link) !== realpathSync(canonical)) say(`aponta para ${target}, não para ${LIBRARY}/${name}`);
  }
  for (const item of items.filter((i) => i?.estado === 'padrao' && i?.tipo === 'skill')) {
    if (!entries.includes(item.id)) problems.push(`${item.id}: sem link ${CLAUDE_LINKS}/${item.id} para o Claude`);
  }
}

function checkOrphans(items, problems) {
  const cataloged = new Set(items.map((i) => i?.caminho).filter(isText));
  for (const base of [LIBRARY, STACK, OPCIONAL]) {
    if (!isDir(abs(base))) continue;
    // Arquivo oculto (.DS_Store do Finder) não é skill.
    for (const name of readdirSync(abs(base)).filter((n) => !n.startsWith('.'))) {
      if (!cataloged.has(`${base}/${name}`)) problems.push(`${name}: ${base}/${name} está fora do catálogo`);
    }
  }
  if (!isDir(abs(AGENTS))) return;
  for (const name of readdirSync(abs(AGENTS)).filter((n) => n.endsWith('.md') && n !== 'README.md')) {
    if (!cataloged.has(`${AGENTS}/${name}`)) problems.push(`${name.slice(0, -3)}: ${AGENTS}/${name} está fora do catálogo`);
  }
}

function main() {
  const problems = [];
  const items = loadCatalog(problems);
  const byId = new Map();
  for (const item of items) {
    if (!isText(item?.id)) continue;
    if (byId.has(item.id)) problems.push(`${item.id}: id duplicado no catálogo`);
    else byId.set(item.id, item);
  }
  for (const item of items) checkItem(item, byId, problems);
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
