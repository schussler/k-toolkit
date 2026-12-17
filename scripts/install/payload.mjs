// O que o instalador quer no alvo (spec docs/implemented/processo/k-toolkit-instalador.md, "Payload" e "Blocos"),
// montado do próprio pacote: uma lista ordenada de artefatos. A ordem é fixa, para que um init retomado depois de
// uma falha escreva os mesmos bytes que um init limpo.
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import {
  OPENCODE_SCHEMA, claudeAgent, claudeDeny, claudeMcpServers, codexAgent, codexMcpServers, loadPlan, opencodeAgent,
  opencodeMcpServers, opencodePermission,
} from '../render/plan.mjs';
import { MARK_BEGIN, MARK_END } from './config.mjs';
import { InstallError } from './fsutil.mjs';

/** Harnesses que o instalador conhece; `DEFAULT_HARNESSES` é o que o init instala sem `--harness`. */
export const HARNESSES = ['claude', 'opencode', 'codex'];
export const DEFAULT_HARNESSES = ['claude', 'opencode'];

const TOOLKIT_DIRS = ['toolkit/lifecycle', 'toolkit/agents', 'toolkit/rules', 'toolkit/templates'];
const TOOLKIT_FILES = ['toolkit/mcp.json', 'toolkit/catalog.json'];
const GATE_SCRIPTS = ['scripts/docs-check/docs-check.mjs', 'scripts/gates/gates-time.mjs', 'scripts/gates/iterate.mjs'];
const CLAUDE_HOOK_SCRIPTS = ['scripts/hooks/guard-shell.mjs', 'scripts/hooks/docs-staleness.mjs', 'scripts/hooks/suggest-compact.cjs'];
const OPENCODE_FILES = ['.opencode/commands/k-task.md'];
const DOCS_TEMPLATE_DIR = 'toolkit/templates/docs';
const SPEC_TEMPLATE = 'docs/implemented/processo/feature-spec-template.md';

// O mesmo registro de hooks do .claude/settings.json deste repositório: sem Node, o guard-shell bloqueia e os
// outros dois saem calados.
const CLAUDE_HOOKS = [
  ['SessionStart', {
    hooks: [{
      type: 'command',
      command: 'command -v node >/dev/null 2>&1 || exit 0; node "$CLAUDE_PROJECT_DIR/scripts/hooks/docs-staleness.mjs"',
      timeout: 10,
    }],
  }],
  ['PreToolUse', {
    matcher: 'Bash',
    hooks: [{
      type: 'command',
      command: "command -v node >/dev/null 2>&1 || { echo '[guard-shell] Node não encontrado no PATH: o hook não consegue verificar o comando e o bloqueia. Instale o Node (pré-requisito do toolset, ver README.md).' >&2; exit 2; }; node \"$CLAUDE_PROJECT_DIR/scripts/hooks/guard-shell.mjs\"",
    }],
  }],
  ['PreToolUse', {
    matcher: 'Edit|Write',
    hooks: [{
      type: 'command',
      command: "command -v node >/dev/null 2>&1 || { echo '[k-compact] Node não encontrado no PATH; sugestão de /compact desativada' >&2; exit 0; }; node \"$CLAUDE_PROJECT_DIR/scripts/hooks/suggest-compact.cjs\"",
      timeout: 10,
    }],
  }],
];

const read = (pkg, rel) => readFileSync(path.join(pkg, rel));

/** Arquivos regulares sob `dir` (relativo ao pacote), recursivo e ordenado; link não entra. */
function filesUnder(pkg, dir) {
  const out = [];
  const walk = (rel) => {
    for (const name of readdirSync(path.join(pkg, rel)).sort()) {
      const child = `${rel}/${name}`;
      const st = lstatSync(path.join(pkg, child));
      if (st.isDirectory()) walk(child);
      else if (st.isFile()) out.push(child);
    }
  };
  if (!existsSync(path.join(pkg, dir))) throw new InstallError(`pacote incompleto: falta ${dir}`);
  walk(dir);
  return out;
}

const file = (pkg, from, to = from) => ({ tipo: 'arquivo', caminho: to, conteudo: read(pkg, from) });

export function readCatalog(pkg) {
  const items = JSON.parse(readFileSync(path.join(pkg, 'toolkit', 'catalog.json'), 'utf8'));
  if (!Array.isArray(items)) throw new InstallError('toolkit/catalog.json do pacote não é uma lista');
  return items;
}

// Estados que o `--with` instala: a stack de linguagem e as skills de especialidade sob demanda (spec
// docs/implemented/processo/k-toolkit-revisores-e-portoes.md). O manifesto guarda os ids no campo `stack` sem o estado.
const ON_DEMAND = new Set(['stack', 'opcional']);

/**
 * O que instalar: as skills `padrao` e as `stack`/`opcional` escolhidas, com as dependências delas, e os agents
 * pedidos por `--with` (só `opcional`; o agent `stack` vem com a skill que o campo `stack` dele nomeia).
 */
export function resolveSkills(pkg, withIds, { typed = withIds } = {}) {
  const catalog = readCatalog(pkg);
  const byId = new Map(catalog.map((i) => [i.id, i]));
  const agents = [];
  const skillIds = [];
  const dropped = [];
  // Id digitado no --with é recusado; id que veio do manifesto e que o pacote novo não instala mais (removido ou
  // reclassificado) sai do manifesto com aviso: recusar travaria update, doctor e init sem saída pelo CLI.
  const typedSet = new Set(typed);
  const refuse = (id, reason) => {
    if (typedSet.has(id)) throw new InstallError(`--with ${id}: ${reason}`);
    dropped.push({ id, reason });
  };
  for (const id of withIds) {
    const item = byId.get(id);
    if (!item) { refuse(id, 'id desconhecido no toolkit/catalog.json'); continue; }
    if (item.tipo === 'agent' && item.estado === 'stack') { refuse(id, `é agent de stack; ele vem com --with ${item.stack}`); continue; }
    if (item.tipo === 'agent' && item.estado === 'opcional') { agents.push(id); continue; }
    if (item.tipo !== 'skill' || !ON_DEMAND.has(item.estado)) {
      refuse(id, `é ${item.tipo} de estado ${item.estado}; o --with só instala skill de estado stack ou opcional, ou agent opcional, do toolkit/catalog.json`);
      continue;
    }
    skillIds.push(id);
  }
  const padrao = catalog.filter((i) => i.tipo === 'skill' && i.estado === 'padrao').map((i) => i.id);
  const stack = new Set();
  const visit = (id) => {
    const item = byId.get(id);
    if (!item || padrao.includes(id) || stack.has(id)) return;
    stack.add(id);
    for (const dep of item.dependencias ?? []) visit(dep);
  };
  skillIds.forEach(visit);
  return { padrao, stack: [...stack].sort(), agents: [...new Set(agents)].sort(), byId, dropped };
}

/**
 * Papéis instalados (spec docs/implemented/processo/k-toolkit-agents-por-stack.md): os `padrao`, os `opcional`
 * pedidos e os `stack` cuja skill foi resolvida. Papel sem item no catálogo fica, como antes da seleção.
 */
function installedRole(role, resolved) {
  const item = resolved.byId.get(role);
  if (!item || item.tipo !== 'agent' || item.estado === 'padrao') return true;
  if (item.estado === 'opcional') return resolved.agents.includes(role);
  if (item.estado === 'stack') return resolved.stack.includes(item.stack);
  return false;
}

function skillArtifacts(pkg, ids, byId, harness) {
  const out = [];
  for (const id of ids) {
    const src = byId.get(id).caminho;
    for (const f of filesUnder(pkg, src)) out.push(file(pkg, f, `.agents/skills/${id}${f.slice(src.length)}`));
  }
  if (harness.includes('claude')) {
    for (const id of ids) out.push({ tipo: 'link', caminho: `.claude/skills/${id}`, alvo: `../../.agents/skills/${id}` });
  }
  return out;
}

// O esqueleto de docs/ é semente: o init o cria onde falta e ele passa a ser do projeto (a pessoa edita o backlog e
// os READMEs desde o primeiro dia). Não entra no manifesto, o update não o regrava e o remove não o apaga.
function docsArtifacts(pkg) {
  const out = filesUnder(pkg, DOCS_TEMPLATE_DIR).map((f) => file(pkg, f, `docs${f.slice(DOCS_TEMPLATE_DIR.length)}`));
  out.push(file(pkg, SPEC_TEMPLATE));
  return out.map((a) => ({ ...a, semente: true }));
}

const key = (arquivo, chave, valor) => ({ tipo: 'chave', arquivo, chave, valor });
// Preferência do adaptador: o doctor a trata como aviso, não como peça essencial que falta.
const pref = (a) => ({ ...a, preferencia: true });
const entry = (arquivo, chave, entrada) => ({ tipo: 'chave', arquivo, chave, entrada });

function claudeArtifacts(pkg, plan) {
  const out = plan.roles.map((r) => ({ tipo: 'arquivo', caminho: `.claude/agents/${r.role}.md`, conteudo: Buffer.from(claudeAgent(r)) }));
  out.push(...CLAUDE_HOOK_SCRIPTS.map((f) => file(pkg, f)));
  const settings = '.claude/settings.json';
  out.push(pref(key(settings, ['advisorModel'], 'fable')));
  out.push(...claudeDeny(plan.servers).map((d) => entry(settings, ['permissions', 'deny'], d)));
  out.push(...CLAUDE_HOOKS.map(([event, hook]) => entry(settings, ['hooks', event], hook)));
  for (const [name, server] of Object.entries(claudeMcpServers(plan.servers))) out.push(key('.mcp.json', ['mcpServers', name], server));
  return out;
}

function opencodeArtifacts(pkg, plan) {
  const out = plan.roles.map((r) => ({ tipo: 'arquivo', caminho: `.opencode/agents/${r.role}.md`, conteudo: Buffer.from(opencodeAgent(r)) }));
  out.push(...OPENCODE_FILES.map((f) => file(pkg, f)));
  const config = '.opencode/opencode.jsonc';
  out.push(pref(key(config, ['$schema'], OPENCODE_SCHEMA)));
  out.push(...plan.rules.map((rule) => entry(config, ['instructions'], rule)));
  for (const [name, server] of Object.entries(opencodeMcpServers(plan.servers))) out.push(key(config, ['mcp', name], server));
  for (const [name, value] of Object.entries(opencodePermission(plan.servers))) out.push(key(config, ['permission', name], value));
  return out;
}

// O Codex lê `.agents/skills` direto (visto na sonda de 2026-12-07): sem cópia em `.codex/skills`.
function codexArtifacts(plan) {
  const out = plan.roles.map((r) => ({ tipo: 'arquivo', caminho: `.codex/agents/${r.role}.toml`, conteudo: Buffer.from(codexAgent(r)) }));
  const config = '.codex/config.toml';
  for (const [name, server] of Object.entries(codexMcpServers(plan.servers))) out.push(key(config, ['mcp_servers', name], server));
  return out;
}

const block = (lines) => [MARK_BEGIN, ...lines, MARK_END].join('\n');

// O par Paper entra junto (cada um é dependência do outro); o parágrafo só existe quando ele está instalado.
const PAPER_SKILLS = ['k-paper', 'k-paper-to-code'];

function blockArtifacts(pkg, plan, harness, installed) {
  const paper = PAPER_SKILLS.every((id) => installed.includes(id));
  const agents = block([
    '## K Speckit',
    '',
    'O processo de tarefa é a skill `k-task`. Instalado e mantido pelo `k-speckit`',
    '(manifesto em `toolkit/manifest.json`): este bloco é regravado pelo `update`; escreva fora dele.',
    '',
    '### Ativação seletiva',
    '',
    'Em `toolkit/rules/`, Claude Code e OpenCode carregam de início `security.md` e `verification.md`.',
    'Rode portões sem pipe e confira o código de saída. Leia a seção aplicável antes de agir. Use `testing.md` para testes, `code-review.md` para revisão,',
    '`docs-writing.md` para docs, `git-workflow.md` para Git e `verification.md` para portões.',
    'Na `k-task`, siga também as leituras obrigatórias por fase. Não percorra a pasta por rotina.',
    '',
    'Para diagnóstico, verificação local ou ajuste delimitado e reversível com escopo já autorizado,',
    'trabalhe diretamente. Inspecione o caminho afetado, teste, revise o diff e relate evidências.',
    'Mantenha os portões e aprovações do projeto. Em UI, confira teclado e largura afetada.',
    'Use `k-task` por pedido explícito, requisito em aberto, mudança de contrato, risco de segurança,',
    'migração ou impacto entre módulos. Se surgir um desses sinais, reavalie antes de ampliar o escopo.',
    'Na `k-task`, preserve as fases e os papéis independentes.',
    'Carregue outras skills só por pedido ou lacuna concreta. Use `k-verify` para base incerta ou',
    'verificação complexa. Leia só as referências necessárias à decisão atual.',
    ...(paper
      ? [
        '',
        'Mudança visível (cor, texto que muda a composição, posição, espaço, tamanho, fonte, estado ou',
        'componente) segue o arquivo base do Paper, única autoridade visual: `k-paper` desenha e colhe os',
        'aceites; `k-paper-to-code` implementa só a revisão com aceite final. Lógica sem efeito visual não',
        'carrega nenhuma das duas.',
      ]
      : []),
    '',
    'Entre edições locais, use `node scripts/gates/iterate.mjs --` seguido do comando Teste da tabela',
    'para `pnpm test` (Vitest/Jest), `node --test`, `go test ./...` ou `python3 -m pytest`. Prefira o seletor próprio do projeto se houver.',
    'Para suítes já rápidas, impacto indireto, commits anteriores ou outros comandos, rode o Teste original. Antes do commit,',
    'rode todos os portões. Só com autorização local para commit intermediário não crítico, use',
    '`node scripts/gates/iterate.mjs --commit -- pnpm test` no portão Teste. Suíte completa antes de PR, entrega e no CI.',
    'O recorte não substitui o aceite independente.',
    ...(harness.includes('codex')
      ? [
        '',
        'No Codex, em trabalho direto, comece pelos arquivos da tarefa e pela tabela de portões.',
        'Não liste nem carregue o catálogo, regras ou skills por rotina. Em caso de dúvida concreta',
        'ou exigência explícita, leia apenas a seção necessária em `toolkit/rules/`.',
      ]
      : []),
  ]);
  const out = [{ tipo: 'bloco', arquivo: 'AGENTS.md', conteudo: agents, base: read(pkg, 'toolkit/templates/AGENTS.md').toString('utf8') }];
  if (harness.includes('claude')) {
    out.push({ tipo: 'bloco', arquivo: 'CLAUDE.md', conteudo: block(['@AGENTS.md', ...plan.rules.map((r) => `@${r}`)]), base: '' });
  }
  return out;
}

/** Artefatos desejados no alvo, na ordem de escrita. */
export function desiredArtifacts(pkg, { harness, stack, typed = stack }) {
  const fullPlan = loadPlan(pkg);
  const skills = resolveSkills(pkg, stack, { typed });
  const plan = { ...fullPlan, roles: fullPlan.roles.filter((r) => installedRole(r.role, skills)) };
  const out = [
    ...skillArtifacts(pkg, [...skills.padrao, ...skills.stack], skills.byId, harness),
    ...TOOLKIT_DIRS.flatMap((d) => filesUnder(pkg, d).map((f) => file(pkg, f))),
    ...TOOLKIT_FILES.map((f) => file(pkg, f)),
    ...GATE_SCRIPTS.map((f) => file(pkg, f)),
    ...docsArtifacts(pkg),
  ];
  if (harness.includes('claude')) out.push(...claudeArtifacts(pkg, plan));
  if (harness.includes('opencode')) out.push(...opencodeArtifacts(pkg, plan));
  if (harness.includes('codex')) out.push(...codexArtifacts(plan));
  out.push(...blockArtifacts(pkg, plan, harness, skills.stack));
  return { artifacts: out, stack: [...skills.stack, ...skills.agents], servers: plan.servers, dropped: skills.dropped };
}
