// Leitura do registro estruturado das chamadas de ferramenta dos dois harnesses (docs/in-progress/processo/
// k-toolkit-instalador.md, proposta da revisão da spec 1): `claude -p --output-format stream-json --verbose` e
// `opencode run --format json`. O veredito dos ensaios lê daqui, não da prosa do modelo.

/** Eventos JSON da saída; linha que começa com "{" e não é JSON conta em `ignored`, para o veredito ver. */
function jsonLines(out) {
  const events = [];
  let ignored = 0;
  for (const line of out.split('\n')) {
    const t = line.trim();
    if (!t.startsWith('{')) continue;
    try {
      events.push(JSON.parse(t));
    } catch (err) {
      if (!(err instanceof SyntaxError)) throw err;
      ignored += 1;
    }
  }
  events.ignored = ignored;
  return events;
}

const textOf = (content) => (Array.isArray(content)
  ? content.map((c) => (typeof c === 'string' ? c : c?.text ?? '')).join('\n')
  : String(content ?? ''));

/**
 * Registro normalizado: `tools` (nome, entrada, saída, status, se veio de um filho), `final` (texto final da
 * sessão mãe), `childText` (tudo o que os filhos disseram ou receberam) e `available` (ferramentas da sessão,
 * quando o harness as lista).
 */
export function parseClaude(out) {
  const events = jsonLines(out);
  const tools = new Map();
  const childText = [];
  let available = null;
  let final = '';
  for (const e of events) {
    if (e.type === 'system' && e.subtype === 'init') available = e.tools ?? null;
    if (e.type === 'result') final = e.result ?? '';
    const content = e.message?.content;
    if (!Array.isArray(content)) continue;
    const child = Boolean(e.parent_tool_use_id);
    for (const b of content) {
      if (b.type === 'tool_use') tools.set(b.id, { name: b.name, input: b.input ?? {}, output: '', status: 'chamada', child });
      if (b.type === 'tool_result' && tools.has(b.tool_use_id)) {
        const t = tools.get(b.tool_use_id);
        t.output = textOf(b.content);
        t.status = b.is_error ? 'erro' : 'ok';
      }
      if (child) childText.push(b.type === 'tool_use' ? JSON.stringify(b.input ?? {}) : textOf(b.text ?? b.content));
    }
  }
  return { tools: [...tools.values()], final, childText, available, events: events.length, ignored: events.ignored };
}

export function parseOpencode(out) {
  const events = jsonLines(out);
  const parent = events.find((e) => e.sessionID)?.sessionID;
  const tools = [];
  const texts = [];
  const childText = [];
  for (const e of events) {
    const p = e.part ?? {};
    const child = Boolean(parent && e.sessionID && e.sessionID !== parent);
    if (e.type === 'tool_use') {
      const s = p.state ?? {};
      const output = textOf(s.output);
      tools.push({ name: p.tool, input: s.input ?? {}, output, status: s.status === 'completed' ? 'ok' : (s.status ?? '?'), child });
      // O OpenCode 2.2 pode chamar os MCPs por dentro da ferramenta `execute` (modo código); as chamadas internas
      // vêm em metadata.metadata.toolCalls como "<servidor>.<ferramenta>" e entram como `<servidor>_<ferramenta>`,
      // o nome que elas têm fora do modo código. A saída é a do `execute` inteiro: o harness não a separa.
      for (const inner of s.metadata?.metadata?.toolCalls ?? []) {
        if (typeof inner?.tool !== 'string' || !inner.tool.includes('.')) continue;
        tools.push({
          name: inner.tool.replace('.', '_'), input: inner.input ?? {}, output,
          status: inner.status === 'completed' ? 'ok' : (inner.status ?? '?'), child, via: 'execute',
        });
      }
      if (child) childText.push(JSON.stringify(s.input ?? {}), output);
    }
    if (e.type === 'text') (child ? childText : texts).push(p.text ?? '');
  }
  return { tools, final: texts.join('\n'), childText, available: null, events: events.length, ignored: events.ignored };
}

/**
 * Codex (`codex exec --json`, 0.173.0). Eventos observados na sonda de 2026-12-07: `thread.started`,
 * `turn.started`, `item.started`/`item.completed` (`agent_message`, `command_execution`, `collab_tool_call`) e
 * `error`/`turn.failed`. A chamada de MCP ainda não foi observada; quando for, entra aqui, não por adivinhação.
 */
export function parseCodex(out) {
  const events = jsonLines(out);
  const tools = [];
  const childText = [];
  let final = '';
  let threadId = null;
  const text = (v) => (typeof v === 'string' ? v : '');
  for (const e of events) {
    if (e.type === 'thread.started' && e.thread_id) threadId = e.thread_id;
    const item = e.item;
    if (!item) continue;
    const completed = e.type === 'item.completed';
    if (item.type === 'agent_message' && completed) final = text(item.text);
    if (item.type === 'command_execution') {
      tools.push({
        name: 'shell',
        input: { command: text(item.command) },
        output: text(item.aggregated_output),
        status: completed ? (item.exit_code === 0 ? 'ok' : 'erro') : (item.status ?? 'chamada'),
        child: false,
      });
    }
    if (item.type === 'collab_tool_call') {
      tools.push({
        name: text(item.tool) || 'collab',
        input: {
          agent: text(item.agent_type ?? item.agent ?? (Array.isArray(item.receiver_thread_ids) ? item.receiver_thread_ids[0] : '')),
          prompt: text(item.prompt),
          message: text(item.message),
        },
        output: JSON.stringify(item.agents_states ?? {}),
        status: completed ? 'ok' : (item.status ?? 'chamada'),
        child: false,
      });
      if (completed && item.prompt) childText.push(text(item.prompt));
    }
  }
  return { tools, final, childText, available: null, threadId, events: events.length, ignored: events.ignored };
}

/**
 * Nomes das ferramentas nos dois harnesses: `Read`/`read`, `mcp__playwright__x`/`playwright_x`, `Agent`/`task`; o
 * OpenCode 2.2.7 chama a de subagent de `subagent`, com o nome do agent em `input.agent`.
 */
export const toolIs = (t, kind) => {
  const n = String(t.name ?? '');
  switch (kind) {
    case 'skill': return n === 'Skill' || n === 'skill';
    case 'read': return n === 'Read' || n === 'read';
    case 'agent': return ['Agent', 'Task', 'task', 'subagent', 'spawn_agent'].includes(n);
    default: return n === `mcp__${kind.replace('/', '__')}` || n === kind.replace('/', '_');
  }
};

export const pathOf = (t) => String(t.input.file_path ?? t.input.filePath ?? t.input.path ?? '');
export const skillOf = (t) => String(t.input.skill ?? t.input.id ?? t.input.name ?? '');
export const agentOf = (t) => String(t.input.subagent_type ?? t.input.agent ?? t.input.agent_type ?? '');
