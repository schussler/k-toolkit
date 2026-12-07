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

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

/**
 * Codex (`codex exec --json`, 0.173.0). O stdout traz `thread.started`, `turn.started`, `item.*` e
 * `error`/`turn.failed`, mas **não** traz o `spawn_agent`: as chamadas de ferramenta e os papéis ficam no rollout
 * da sessão, em `$CODEX_HOME/sessions` (arquivos `rollout-*.jsonl`, vistos na sonda de 2026-12-07). Com
 * `sessionsDir`, o registro é lido de lá; sem ele, só o que o stdout mostra.
 */
export function parseCodex(out, { sessionsDir } = {}) {
  const events = jsonLines(out);
  const threadId = events.find((e) => e.type === 'thread.started')?.thread_id ?? null;
  const fallback = codexFromStdout(events);
  const rollouts = readRollouts(sessionsDir);
  const parent = rollouts.find((r) => r.threadId === threadId) ?? (rollouts.length === 1 ? rollouts[0] : null);
  const log = parent ? codexFromRollout(parent, rollouts) : fallback;
  // O rollout registra o modelo efetivo da sessão; é o que a linha da compatibilidade cita.
  const settings = parent?.entries.find((e) => e.payload?.type === 'thread_settings_applied');
  const model = settings?.payload?.thread_settings?.model ?? null;
  // O rollout não repete as chamadas de MCP nem de shell: elas vêm do stdout e entram ao lado das do rollout.
  const outTools = fallback.tools.filter((t) => t.mcp || t.name === 'shell');
  if (parent) log.tools = [...log.tools, ...outTools];
  return { ...log, available: null, model, threadId: threadId ?? parent?.threadId ?? null, events: events.length, ignored: events.ignored };
}

function readRollouts(dir) {
  if (!dir || !existsSync(dir)) return [];
  const files = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const full = path.join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.jsonl')) files.push(full);
    }
  };
  walk(dir);
  return files.map(readRollout).filter(Boolean);
}

/** Uma sessão do rollout: `{ threadId, parent, entries }`, ou null se o arquivo não for um rollout legível. */
function readRollout(file) {
  const entries = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      entries.push(JSON.parse(line));
    } catch (err) {
      if (!(err instanceof SyntaxError)) throw err;
    }
  }
  const meta = entries.find((e) => e.type === 'session_meta')?.payload;
  if (!meta?.id) return null;
  return { threadId: meta.id, parent: meta.parent_thread_id ?? null, entries };
}

const textOfContent = (content) => (Array.isArray(content)
  ? content.map((c) => c?.text ?? c?.input_text ?? '').join('\n')
  : String(content ?? ''));

/** Argumentos de uma `function_call`; o `message` do `spawn_agent` vem cifrado e não é decifrado. */
function callInput(args) {
  if (typeof args !== 'string') return args ?? {};
  try {
    const parsed = JSON.parse(args);
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.message === 'string' && parsed.message.startsWith('gAAAA')) parsed.message = '(cifrado)';
      return parsed;
    }
    return { value: parsed };
  } catch (err) {
    if (!(err instanceof SyntaxError)) throw err;
    return { raw: args };
  }
}

function codexFromRollout(parent, rollouts) {
  const tools = [];
  const byCall = new Map();
  const childText = [];
  let final = '';
  for (const e of parent.entries) {
    const p = e.payload ?? {};
    if (e.type === 'response_item' && p.type === 'function_call') {
      const tool = {
        name: p.name,
        input: callInput(p.arguments),
        output: '',
        status: p.status === 'completed' ? 'ok' : (p.status ?? 'chamada'),
        child: false,
      };
      tools.push(tool);
      if (p.call_id) byCall.set(p.call_id, tool);
    }
    if (e.type === 'response_item' && p.type === 'function_call_output' && byCall.has(p.call_id)) {
      const tool = byCall.get(p.call_id);
      tool.output = typeof p.output === 'string' ? p.output : JSON.stringify(p.output ?? '');
    }
    if (e.type === 'response_item' && p.type === 'agent_message') {
      const author = String(p.author ?? '');
      if (author && author !== '/root') childText.push(textOfContent(p.content));
    }
    if (e.type === 'event_msg' && p.type === 'task_complete' && typeof p.last_agent_message === 'string') {
      final = p.last_agent_message;
    }
  }
  // O filho grava o próprio rollout. O `NEW_TASK` dele diz o task_name e o `task_complete`, o texto final: é o
  // único lugar em que a saída de cada papel aparece separada (no stdout a mãe pode repetir tudo em prosa).
  const childResults = new Map();
  const children = [];
  for (const child of rollouts.filter((r) => r.parent === parent.threadId)) {
    let name = null;
    let last = null;
    const tools = [];
    for (const e of child.entries) {
      const p = e.payload ?? {};
      if (e.type === 'response_item' && p.type === 'agent_message') {
        const text = textOfContent(p.content);
        const m = text.match(/Task name:\s*\/root\/([a-z0-9_-]+)/i);
        if (m) name = m[1];
      }
      if (e.type === 'response_item' && p.type === 'function_call') {
        tools.push({ name: p.name, input: callInput(p.arguments) });
      }
      if (e.type === 'event_msg' && p.type === 'task_complete' && typeof p.last_agent_message === 'string') last = p.last_agent_message;
    }
    if (name) children.push({ task: name, tools });
    if (name && last !== null) childResults.set(name, last);
  }
  for (const tool of tools) {
    if (tool.name === 'spawn_agent' && childResults.has(tool.input.task_name)) tool.output = childResults.get(tool.input.task_name);
  }
  for (const last of childResults.values()) childText.push(last);
  return { tools, final, childText, children };
}

/** Fallback sem rollout: só `agent_message` e `command_execution`, que o stdout traz. */
function codexFromStdout(events) {
  const tools = [];
  let final = '';
  for (const e of events) {
    const item = e.item;
    if (!item) continue;
    const completed = e.type === 'item.completed';
    if (item.type === 'agent_message' && completed) final = item.text ?? '';
    if (item.type === 'mcp_tool_call') {
      tools.push({
        name: `${item.server}_${item.tool}`,
        input: item.arguments ?? {},
        output: `${textOfContent(item.result?.content)}${item.error ? `\n${JSON.stringify(item.error)}` : ''}`.trim(),
        status: completed ? (item.error ? 'erro' : 'ok') : (item.status ?? 'chamada'),
        child: false,
        mcp: true,
      });
    }
    if (item.type === 'command_execution') {
      tools.push({
        name: 'shell',
        input: { command: item.command ?? '' },
        output: item.aggregated_output ?? '',
        status: completed ? (item.exit_code === 0 ? 'ok' : 'erro') : (item.status ?? 'chamada'),
        child: false,
      });
    }
    if (item.type === 'collab_tool_call') {
      tools.push({
        name: item.tool ?? 'collab',
        input: { agent: item.agent_type ?? '', prompt: item.prompt ?? '', message: item.message ?? '' },
        output: JSON.stringify(item.agents_states ?? {}),
        status: completed ? 'ok' : (item.status ?? 'chamada'),
        child: false,
      });
    }
  }
  return { tools, final, childText: [] };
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
