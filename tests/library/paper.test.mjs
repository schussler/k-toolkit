// Guarda de docs/in-progress/processo/k-toolkit-paper.md (critérios 1, 4 e 5): as duas skills de interface que
// saíram em 2026-12-16 não voltam ao pacote nem às instruções ativas, o par Paper fica `opcional` e inseparável,
// as skills do par citam só ferramentas reais do MCP e carregam referências por etapa, e a parte técnica da skill
// de revisão removida continua viva nos destinos, com o aviso de licença junto.
// Lê o repositório real; o comportamento do instalador está em tests/install/paper.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { desiredArtifacts } from '../../scripts/install/payload.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);
const read = (rel) => readFileSync(at(rel), 'utf8');
const catalog = () => JSON.parse(read('toolkit/catalog.json'));

const REMOVED = ['k-ui-design', 'k-ui-review'];
const REMOVED_ORIGINS = ['frontend-design', 'web-design-guidelines'];
const PAPER = ['k-paper', 'k-paper-to-code'];
const REMOVED_RE = new RegExp(`(?<![\\w-])(?:${REMOVED.join('|')})(?![\\w-])`);
// O nome das fontes removidas só aparece como atribuição, nunca como instrução.
const ORIGIN_RE = /(?<![\w-])(?:frontend-design|web-design-guidelines)(?![\w-])|\bImpeccable\b/;

// Onde a menção é registro, não instrução. Cada entrada diz por quê; acrescentar uma aqui é decisão de revisão.
const HISTORY = new Map([
  ['docs/in-progress/processo/k-toolkit-paper.md', 'o inventário da remoção'],
  ['docs/implemented/processo/k-toolkit-biblioteca.md', 'desvios e licenças datados da fatia 2b'],
  ['docs/implemented/processo/k-toolkit-revisores-e-portoes.md', 'desvios datados de 2026-12-08'],
  ['docs/planned/processo/k-toolkit-migracao-dos-projetos.md', 'proposta de paridade com a nota da remoção'],
  ['tests/library/paper.test.mjs', 'esta guarda'],
  ['tests/install/paper.test.mjs', 'fixture da instalação antiga que a migração remove'],
]);
// Atribuição das fontes, além do histórico: a skill que adaptou o texto, a procedência no catálogo e os avisos
// de licença. O catálogo não está no histórico: ele é instalado no projeto, e lá nenhum id removido pode aparecer.
const ATTRIBUTION = new Set(['toolkit/opcional/k-paper-to-code/SKILL.md', 'toolkit/catalog.json']);

const SKIP_DIRS = new Set(['.git', 'node_modules', 'test-results', 'playwright-report']);
const TEXT = /\.(md|mjs|cjs|js|json|jsonc|toml|ya?ml|txt)$|^(AGENTS|CLAUDE|README)\b/;

/** Arquivos de texto do repositório, sem seguir link e sem os worktrees do Claude Code. */
function textFiles(dir = '', out = []) {
  for (const entry of readdirSync(at(dir), { withFileTypes: true })) {
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (SKIP_DIRS.has(entry.name) || rel === '.claude/worktrees') continue;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) textFiles(rel, out);
    else if (entry.isFile() && TEXT.test(entry.name)) out.push(rel);
  }
  return out;
}

const hits = (re, allowed) => textFiles()
  .filter((rel) => !allowed(rel))
  .flatMap((rel) => read(rel).split('\n').map((line, i) => [rel, i + 1, line]))
  .filter(([, , line]) => re.test(line))
  .map(([rel, n, line]) => `${rel}:${n}: ${line.trim().slice(0, 160)}`);

// --- as skills removidas não voltam -------------------------------------------------------------------------

test('remoção: o catálogo não tem item, nome de origem nem dependência das skills removidas', () => {
  const items = catalog();
  const found = items.filter((i) => REMOVED.includes(i.id) || REMOVED_ORIGINS.includes(i.id)
    || REMOVED_ORIGINS.includes(i.origem?.nomeOriginal)).map((i) => i.id);
  assert.deepEqual(found, []);
  const deps = items.filter((i) => (i.dependencias ?? []).some((d) => REMOVED.includes(d))).map((i) => i.id);
  assert.deepEqual(deps, []);
});

test('remoção: nenhuma cópia, pasta ou link das skills removidas em lugar de skill', () => {
  const places = ['.agents/skills', '.claude/skills', '.opencode/skills', 'toolkit/stack', 'toolkit/opcional'];
  const present = places.flatMap((p) => REMOVED.map((id) => `${p}/${id}`)).filter((rel) => {
    try {
      lstatSync(at(rel));
      return true;
    } catch {
      return false;
    }
  });
  assert.deepEqual(present, []);
});

test('remoção: nenhuma instrução ativa cita as skills removidas (fora do histórico listado)', () => {
  assert.deepEqual(hits(REMOVED_RE, (rel) => HISTORY.has(rel)), []);
});

test('remoção: as fontes de estética removidas só aparecem como atribuição ou aviso de licença', () => {
  assert.deepEqual(hits(ORIGIN_RE, (rel) => HISTORY.has(rel) || ATTRIBUTION.has(rel) || /(^|\/)LICENSE/.test(rel)), []);
});

test('controle: a guarda acha a menção quando ela existe (o padrão casa o id inteiro e não o vizinho)', () => {
  assert.match('Use `k-ui-design` para composição nova', REMOVED_RE);
  assert.match('see k-ui-review.', REMOVED_RE);
  assert.doesNotMatch('k-ui-reviewer e xk-ui-design', REMOVED_RE);
  assert.ok(textFiles().includes('AGENTS.md') && textFiles().includes('toolkit/catalog.json'), 'a varredura não lê o repositório');
});

// --- o par Paper --------------------------------------------------------------------------------------------

test('par Paper: as duas são skill opcional em toolkit/opcional, cada uma dependência da outra', () => {
  const items = catalog();
  for (const id of PAPER) {
    const it = items.find((i) => i.id === id);
    assert.ok(it, `${id} fora do catálogo`);
    assert.equal(it.tipo, 'skill');
    assert.equal(it.estado, 'opcional', `${id} é ${it.estado}: o par não pode ser padrao`);
    assert.equal(it.caminho, `toolkit/opcional/${id}`);
    const other = PAPER.find((x) => x !== id);
    assert.ok((it.dependencias ?? []).includes(other), `${id} não depende de ${other}: o --with traria só metade do par`);
  }
});

test('par Paper: o bloco gerenciado fala do Paper só com o par instalado, e nunca das skills removidas', () => {
  const block = (stack) => desiredArtifacts(ROOT, { harness: ['claude', 'opencode'], stack, typed: stack })
    .artifacts.find((a) => a.tipo === 'bloco' && a.arquivo === 'AGENTS.md').conteudo;
  const without = block([]);
  const withPaper = block(['k-paper']);
  assert.doesNotMatch(without, /k-paper|Paper/, 'o bloco sem a opção fala do Paper');
  for (const id of PAPER) assert.ok(withPaper.includes(`\`${id}\``), `o bloco com a opção não cita ${id}`);
  for (const text of [without, withPaper]) assert.doesNotMatch(text, REMOVED_RE);
  assert.deepEqual(desiredArtifacts(ROOT, { harness: ['claude'], stack: ['k-paper-to-code'] }).stack.filter((s) => PAPER.includes(s)).sort(),
    [...PAPER].sort(), '--with k-paper-to-code não traz o par');
});

const REFERENCES = {
  'k-paper': ['mcp-operations.md', 'component-library.md', 'state-coverage.md', 'canvas-organization.md', 'approval-workflow.md'],
  'k-paper-to-code': ['implementation.md', 'visual-fidelity.md', 'impact-analysis.md'],
};

test('par Paper: cada SKILL.md é curto e aponta exatamente as referências da etapa, que existem', () => {
  for (const [id, refs] of Object.entries(REFERENCES)) {
    const dir = `toolkit/opcional/${id}`;
    const skill = read(`${dir}/SKILL.md`);
    assert.ok(skill.split('\n').length <= 90, `${id}/SKILL.md com ${skill.split('\n').length} linhas: a entrada deve ser curta`);
    const cited = [...new Set([...skill.matchAll(/references\/([\w-]+\.md)/g)].map((m) => m[1]))].sort();
    assert.deepEqual(cited, [...refs].sort(), `${id} cita ${cited}`);
    const files = readdirSync(at(dir, 'references')).sort();
    assert.deepEqual(files, [...refs].sort(), `${dir}/references tem ${files}`);
  }
});

test('par Paper: a descrição limita a ativação a trabalho visível e exclui lógica sem efeito visual', () => {
  for (const id of PAPER) {
    const fm = read(`toolkit/opcional/${id}/SKILL.md`).match(/^---\n([\s\S]*?)\n---/)[1];
    const description = fm.match(/^description: (.+)$/m)?.[1] ?? '';
    assert.match(description, /Paper/, `${id}: a descrição não fala do Paper`);
    assert.match(description, /Not for logic with no visual effect/, `${id}: a descrição não exclui a tarefa invisível`);
  }
});

// Lista conferida em 2026-12-16 (spec da MN, seção skills-paper). Ferramenta nova do MCP entra aqui só depois de
// conferida no servidor.
const MCP_TOOLS = new Set([
  'get_guide', 'get_basic_info', 'get_selection', 'get_tree_summary', 'get_children', 'get_node_info',
  'get_computed_styles', 'get_jsx', 'export_jsx', 'get_jsx_component', 'export_jsx_component', 'get_screenshot',
  'export', 'find_nodes', 'write_jsx', 'write_jsx_component', 'update_styles', 'update_props', 'set_text_content',
  'rename_nodes', 'duplicate_nodes', 'move_nodes', 'delete_nodes', 'reset_overrides', 'set_component_link',
  'create_artboard', 'create_page', 'update_pages', 'arrange_pages', 'get_tokens', 'create_tokens', 'set_tokens',
  'get_font_family_info', 'list_comment_threads', 'get_comment_thread', 'set_comment_thread_status',
  'finish_working_on_nodes', 'list_resources', 'open_file', 'create_file',
]);
const TOOL_LIKE = /^(?:get|export|write|update|set|rename|duplicate|move|delete|reset|create|arrange|list|find|finish|open|archive|unarchive)_[a-z_]+$/;

function paperMarkdown() {
  return PAPER.flatMap((id) => {
    const dir = `toolkit/opcional/${id}`;
    return ['SKILL.md', ...readdirSync(at(dir, 'references')).map((f) => `references/${f}`)].map((f) => `${dir}/${f}`);
  });
}

test('par Paper: toda ferramenta do MCP citada existe na lista conferida', () => {
  const unknown = paperMarkdown().flatMap((rel) => [...read(rel).matchAll(/`([a-z_]+)`/g)]
    .map((m) => m[1]).filter((name) => TOOL_LIKE.test(name) && !MCP_TOOLS.has(name)).map((name) => `${rel}: ${name}`));
  assert.deepEqual(unknown, []);
  assert.ok(TOOL_LIKE.test('get_fill_image') && !MCP_TOOLS.has('get_fill_image'), 'controle: um nome fora da lista seria pego');
});

test('par Paper: sem orientação estética (fonte, paleta, escala ou "direção" sugeridas)', () => {
  const AESTHETIC = /\b(?:bold|distinctive|OKLCH|60-30-10|font pairing|modular scale|choose a (?:font|palette)|visual direction)\b/i;
  const found = paperMarkdown().flatMap((rel) => read(rel).split('\n').map((l, i) => [rel, i + 1, l]))
    .filter(([, , l]) => AESTHETIC.test(l)).map(([rel, n]) => `${rel}:${n}`);
  assert.deepEqual(found, []);
});

test('par Paper: os três portões humanos estão escritos na entrada da k-paper e a implementação espera o aceite final', () => {
  const skill = read('toolkit/opcional/k-paper/SKILL.md');
  assert.match(skill, /\*\*Initial approval\*\*/);
  assert.match(skill, /\*\*Authorisation before\*\*/);
  assert.match(skill, /\*\*Final approval\*\*/);
  assert.match(read('toolkit/opcional/k-paper-to-code/SKILL.md'), /\*\*final\*\* visual approval/);
});

// --- redistribuição e licenças ------------------------------------------------------------------------------

test('redistribuição: cada parte técnica da revisão removida tem destino, com o aviso de licença junto', () => {
  const dest = {
    'toolkit/opcional/accessibility/references/web-interface-checks.md': ['## Accessibility', '## Focus States', '## Forms (access)', '## Motion', '## Touch & Interaction', '## Toolkit additions'],
    'toolkit/stack/k-react/references/web-interface-checks.md': ['## Forms (behaviour)', '## Animation (implementation)', '## Content Handling', '## Images', '## Performance', '## Navigation & State', '## Safe Areas & Layout', '## Dark Mode & Theming', '## Locale & i18n', '## Hydration Safety'],
    'toolkit/opcional/k-paper-to-code/references/visual-fidelity.md': ['scrollWidth', 'N−1 gaps', '## Per-cell report'],
    'toolkit/stack/k-react-test/SKILL.md': ['## UI Behaviour Worth a Test'],
  };
  for (const [rel, marks] of Object.entries(dest)) {
    const text = read(rel);
    for (const m of marks) assert.ok(text.includes(m), `${rel} sem "${m}"`);
  }
  for (const dir of ['toolkit/opcional/accessibility', 'toolkit/stack/k-react', 'toolkit/opcional/k-paper-to-code']) {
    assert.match(read(`${dir}/LICENSE.web-interface-guidelines`), /MIT License[\s\S]*Vercel/, `${dir} sem o aviso MIT da Vercel`);
  }
  assert.match(read('toolkit/opcional/k-paper-to-code/LICENSE.upstream'), /Apache License/, 'k-paper-to-code sem o aviso Apache-2.0');
  assert.ok(existsSync(at('toolkit/opcional/k-paper-to-code/LICENSE.upstream')));
});
