#!/usr/bin/env node
// PreToolUse guard do Claude Code para o shell.
//
// Lê o payload do hook em stdin e bloqueia (exit 2) os casos que causam dano ou falso verde:
//   1. portão de verificação com pipe (`<runner> test | tail`): o exit code vira o do pipe.
//   2. operação destrutiva sem confirmação (`rm -rf`, `git push --force`, `git reset --hard`...).
//   3. `git push --no-verify`, que pula os hooks do git.
//   4. push ou delete de branch protegida (`main`).
//
// Sem Node no PATH, o comando registrado em `.claude/settings.json` sai com 2 e uma mensagem: o hook
// nunca libera em silêncio.

import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Lista conservadora de portões, usada só quando a tabela "Portões de verificação" do `AGENTS.md` não pode ser
// lida (arquivo ausente, seção ausente, tabela sem a coluna Comando). O normal é o guard ler a tabela: ela é a
// fonte única dos comandos de verificação do projeto. Um projeto com a tabela quebrada não fica sem guard.
const VERIFY_GATES = ['test', 'lint', 'typecheck', 'build', 'check', 'docs-check', 'catalog-check', 'render', 'e2e', 'audit', 'gates-time'];

// Comandos de leitura/busca: um `grep test x | head` procura o texto "test", não roda portão.
const READ_ONLY_COMMANDS = new Set([
  'grep', 'egrep', 'fgrep', 'rg', 'ag', 'ack', 'find', 'ls', 'cat', 'git', 'echo', 'printf',
  'sed', 'awk', 'head', 'tail', 'less', 'more', 'wc', 'sort', 'uniq', 'diff', 'which', 'type', 'jq',
]);

// Branches que só recebem código por PR. É a reserva: o normal é a seção "Branches protegidas" do `AGENTS.md`.
// AJUSTE a reserva só se o projeto não tiver a seção.
const PROTECTED_BRANCHES = ['main'];

const COMMAND_SEPARATORS = /&&|\|\||;|\||\n/;
const QUOTED_SPAN = /"(?:[^"\\]|\\.)*"|'[^']*'/g;
// Texto entre aspas que é só um caminho: sem espaço nem separador de comando.
const PATH_LIKE = /^[\w./@+-]+$/;
// Título da seção que guarda a tabela de portões no `AGENTS.md`.
const GATES_HEADING = /^#{1,6}\s*portões de verificação\s*$/i;
// Título da seção que declara as branches protegidas.
const BRANCHES_HEADING = /^#{1,6}\s*branches protegidas\s*$/i;
// Opções globais do git entre `git` e o subcomando: `-C <dir>`, `-c k=v`, `--no-pager`, `-p`.
const GIT_GLOBAL_OPTIONS = '(?:\\s+(?:-[Cc]\\s+\\S+|--(?:git-dir|work-tree|namespace)\\s+\\S+|--\\S+|-\\S+))*';
// Delete de branch ou de ref, inclusive flag curta combinada: `-d`, `-D`, `-df`, `-vd`, `--delete`.
const DELETE_FLAG = /^(--delete|-[a-zA-Z]*[dD][a-zA-Z]*)$/;

/** Células de uma linha de tabela markdown, sem os pipes das pontas. */
function tableCells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|');
}

/** Linha separadora da tabela (`| --- | :---: |`). */
function isTableSeparator(line) {
  const cells = tableCells(line);
  return cells.length > 0 && cells.every((cell) => /^\s*:?-{2,}:?\s*$/.test(cell));
}

/** Comando de uma célula: sem crases, espaço colapsado; `n/a` e `<...>` ficam fora. */
function gateCommandFromCell(cell) {
  const command = cell.replace(/`/g, '').trim().replace(/\s+/g, ' ');
  if (!command || /^n\/a$/i.test(command) || /^<.*>$/.test(command)) return null;
  return command;
}

/**
 * Comandos da tabela "Portões de verificação" do `AGENTS.md`, na coluna Comando. Devolve null quando a seção,
 * a tabela ou a coluna Comando não existem: aí o guard cai na lista conservadora.
 */
function extractGateCommands(text) {
  if (typeof text !== 'string') return null;
  const lines = text.split(/\r?\n/);
  const heading = lines.findIndex((line) => GATES_HEADING.test(line.trim()));
  if (heading === -1) return null;

  let i = heading + 1;
  while (i < lines.length && !lines[i].trim().startsWith('|')) i++;
  if (i >= lines.length) return null;

  const column = tableCells(lines[i]).findIndex((cell) => /^comando$/i.test(cell.trim()));
  if (column === -1) return null;

  i++;
  if (i < lines.length && isTableSeparator(lines[i])) i++;

  const commands = [];
  for (; i < lines.length; i++) {
    if (!lines[i].trim().startsWith('|')) break;
    const command = gateCommandFromCell(tableCells(lines[i])[column] ?? '');
    if (command) commands.push(command);
  }
  return commands.length > 0 ? commands : null;
}

/**
 * Branches da seção "Branches protegidas" do `AGENTS.md`, uma por bullet ou separadas por vírgula. Devolve null
 * quando a seção não existe ou não tem nenhuma branch válida: aí o guard usa a lista de reserva.
 */
function extractProtectedBranches(text) {
  if (typeof text !== 'string') return null;
  const lines = text.split(/\r?\n/);
  const heading = lines.findIndex((line) => BRANCHES_HEADING.test(line.trim()));
  if (heading === -1) return null;

  const branches = [];
  for (let i = heading + 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^#{1,6}\s*/.test(line)) break;
    if (!line.startsWith('-') && !line.startsWith('*')) continue;
    const value = line.replace(/^[-*]\s*/, '').replace(/`/g, '').trim();
    for (const part of value.split(',')) {
      const branch = part.trim();
      if (/^[\w./-]+$/.test(branch) && !branches.includes(branch)) branches.push(branch);
    }
  }
  return branches.length > 0 ? branches : null;
}

/** Lê os portões e as branches do `AGENTS.md` do projeto; cada um é null quando a sua fonte não é legível. */
function projectConfig() {
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  let text;
  try {
    text = readFileSync(join(root, 'AGENTS.md'), 'utf8');
  } catch {
    // Sem AGENTS.md (ou ilegível): quem chama avisa e usa as listas de reserva.
    return { gates: null, protectedBranches: null };
  }
  return { gates: extractGateCommands(text), protectedBranches: extractProtectedBranches(text) };
}

/** Nomes de um token: com diretório removido e sem a extensão (`scripts/docs-check/docs-check.mjs` → `docs-check`). */
function tokenNames(token) {
  const base = token.split('/').pop();
  return [base, base.replace(/\.[A-Za-z0-9]+$/, '')];
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Um token é o portão: nome exato, sem extensão, ou com sufixo de script (`test:unit`). */
function tokenIsGate(token, gates) {
  const [base, semExtensao] = tokenNames(token);
  return gates.some((gate) => {
    if (/\s/.test(gate)) return false; // comando de mais de uma palavra não é nome de token
    const name = gate.split('/').pop();
    return base === name || semExtensao === name || new RegExp(`^${escapeRegExp(name)}:\\S*$`).test(base);
  });
}

/** Token que é caminho: contém `/`, ou começa com `.` ou `~`. */
function isPathToken(token) {
  return token.includes('/') || token.startsWith('.') || token.startsWith('~');
}

/**
 * Prefixo de portão da linha da tabela: sem os argumentos finais que são caminhos, com piso de dois tokens para
 * `node scripts/x.mjs` não virar `node`.
 */
function gatePrefix(command) {
  const tokens = command.split(/\s+/).filter(Boolean);
  while (tokens.length > 2) {
    const last = tokens[tokens.length - 1];
    if (last.startsWith('-') || !isPathToken(last)) break;
    tokens.pop();
  }
  return tokens.join(' ');
}

/** O segmento começa pelo comando da tabela (`make test` casa `make test-go`), no limite do comando. */
function segmentStartsWithGate(segment, gates) {
  return gates.some((gate) => {
    const prefix = gatePrefix(gate);
    if (!segment.startsWith(prefix)) return false;
    const next = segment.charAt(prefix.length);
    return next === '' || /[\s\-:]/.test(next);
  });
}

/** Remove o conteúdo entre aspas: texto de mensagem de commit ou de echo não é comando a executar. */
export function stripQuoted(cmd) {
  return cmd.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
}

/**
 * Quebra o comando nos separadores que estão FORA de aspas. Um `;` dentro de `-m "x; git push origin main"`
 * é texto de commit, não separador: a máscara troca cada span citado por espaços, de mesmo tamanho, e só
 * então os cortes são feitos no texto original.
 */
function segmentos(cmd) {
  const mascarado = cmd.replace(QUOTED_SPAN, (span) => ' '.repeat(span.length));
  const partes = [];
  let inicio = 0;
  for (const corte of mascarado.matchAll(new RegExp(COMMAND_SEPARATORS.source, 'g'))) {
    partes.push(cmd.slice(inicio, corte.index));
    inicio = corte.index + corte[0].length;
  }
  partes.push(cmd.slice(inicio));
  return partes;
}

/**
 * Verdadeiro quando algum comando simples (separado por `;`, `&&`, `||` ou quebra de linha) roda um portão
 * e manda a saída para um pipe. Olha só o texto fora de aspas, e só o trecho antes do primeiro `|`; um caminho
 * entre aspas (`node "scripts/x/render.mjs"`) conta como fora delas, porque é o programa que roda.
 * `gates` são os comandos de portão: o segmento é portão quando começa por um deles (`make test-go` casa
 * `make test`) ou quando um token é o nome do portão (`npm test`, `docs-check.mjs`).
 */
function portaoComPipe(cmd, gates) {
  const semAspas = cmd.replace(QUOTED_SPAN, (span) => (PATH_LIKE.test(span.slice(1, -1)) ? span.slice(1, -1) : '""'));
  return semAspas.split(/&&|\|\||;|\n/).some((comando) => {
    const pipe = comando.indexOf('|');
    if (pipe === -1) return false;
    const antes = comando.slice(0, pipe);
    const tokens = antes
      .replace(/[(){}`]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .filter((token) => !/^\w+=/.test(token)); // `FOO=1 make test`: a atribuição não é o programa
    if (tokens.length === 0) return false;
    const programa = tokens[0].split('/').pop();
    if (READ_ONLY_COMMANDS.has(programa)) return false;
    // O cru mantém a atribuição, para a linha de tabela que começa com `VAR=valor` casar consigo mesma; o sem
    // atribuições cobre a mesma linha escrita sem a variável.
    const cru = antes.replace(/[(){}`]/g, ' ').replace(/\s+/g, ' ').trim();
    const semAtribuicoes = tokens.join(' ');
    return (
      segmentStartsWithGate(cru, gates) ||
      segmentStartsWithGate(semAtribuicoes, gates) ||
      tokens.some((token) => tokenIsGate(token, gates))
    );
  });
}

/**
 * Tokens depois de `git <sub>` no segmento, ou null se o segmento não tem esse subcomando fora de aspas.
 * A detecção olha o texto sem aspas (mensagem de commit não conta), mas os tokens saem com as aspas
 * removidas, para que `"HEAD:main"` ainda revele o destino.
 */
function gitArgs(segmento, sub) {
  if (!new RegExp(`\\bgit${GIT_GLOBAL_OPTIONS}\\s+${sub}\\b`).test(stripQuoted(segmento))) return null;
  // Aspas saem sem espaço (`ma"in"` é `main`); parênteses, chaves e crase separam (`(git push origin main)`).
  const tokens = segmento.replace(/["']/g, '').replace(/[(){}`]/g, ' ').split(/\s+/).filter(Boolean);
  const indice = tokens.indexOf(sub);
  return indice === -1 ? null : tokens.slice(indice + 1);
}

/**
 * Destino de um refspec: `HEAD:main`, `+HEAD:refs/heads/main`, `:main` (delete) e `main` caem em `main`.
 * Glob no destino (`refs/heads/*`) pode casar com main, então conta como protegido.
 */
function refspecProtegido(refspec, protectedBranches) {
  const destino = refspec.replace(/^\+/, '').split(':').at(-1).replace(/^refs\/heads\//, '');
  return protectedBranches.includes(destino) || destino.includes('*');
}

// Git aceita prefixo único de opção longa: `--no-v` e `--no-verif` são `--no-verify`.
const isNoVerifyFlag = (token) => token.length >= 6 && '--no-verify'.startsWith(token);

function pushViolaBranchProtegida(cmd, protectedBranches) {
  return segmentos(cmd).some((segmento) => {
    const args = gitArgs(segmento, 'push');
    if (!args) return false;
    if (args.includes('--all') || args.includes('--mirror')) return true;

    const posicionais = args.filter((token) => !token.startsWith('-'));
    const apaga = args.some((token) => DELETE_FLAG.test(token));
    // O primeiro posicional é o remote; com --delete, o remote não vem e todos são refs.
    const refs = apaga ? posicionais : posicionais.slice(1);
    return refs.some((ref) => refspecProtegido(ref, protectedBranches));
  });
}

function deleteViolaBranchProtegida(cmd, protectedBranches) {
  return segmentos(cmd).some((segmento) => {
    const args = gitArgs(segmento, 'branch');
    if (!args) return false;
    const apaga = args.some((token) => DELETE_FLAG.test(token));
    return apaga && args.some((token) => protectedBranches.includes(token));
  });
}

const RULES = [
  {
    id: 'verification-pipe',
    test: portaoComPipe,
    message:
      'Portão de verificação com pipe mascara o exit code (o $? vira o do pipe). Use: ' +
      'comando > "$TMPDIR/x.log" 2>&1; echo "EXIT: $?"; tail -20 "$TMPDIR/x.log"',
  },
  {
    id: 'destructive',
    test: (cmd) =>
      /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r/.test(cmd) ||
      /\bgit\s+push\b[^\n]*--force(?!-with-lease)\b/.test(cmd) ||
      /\bDROP\s+TABLE\b/i.test(cmd) ||
      /\bgit\s+reset\s+--hard\b/.test(cmd),
    message:
      'Operação destrutiva bloqueada pelo hook. Se for mesmo necessária, o usuário roda no terminal dele, ' +
      'com confirmação explícita.',
  },
  {
    // Só o push: o guard não trata commit.
    id: 'no-verify',
    test: (cmd) => segmentos(cmd).some((segmento) => gitArgs(segmento, 'push')?.some(isNoVerifyFlag)),
    message:
      'git push com --no-verify pula os hooks do git (pre-push etc.). Rode o push sem a flag; ' +
      'se um hook recusar, corrija a causa.',
  },
  {
    id: 'protected-branch',
    test: (cmd, _gates, protectedBranches) =>
      pushViolaBranchProtegida(cmd, protectedBranches) || deleteViolaBranchProtegida(cmd, protectedBranches),
    message: (protectedBranches) =>
      `Push ou delete em ${protectedBranches.join('/')} bloqueado pelo hook: publicar nessas branches é ` +
      'decisão humana. Empurre a branch da sessão e, se a pessoa pedir, abra PR.',
  },
];

/** Extrai o comando de shell do payload do hook. */
export function extractCommand(payload) {
  const input = payload?.tool_input ?? payload?.input ?? payload?.arguments ?? {};
  const raw = input.command ?? input.cmd ?? null;
  if (Array.isArray(raw)) return raw.join(' ');
  return typeof raw === 'string' ? raw : null;
}

/** Retorna a regra violada, ou null. `gates` e `protectedBranches` são as listas efetivas; sem elas, as de reserva. */
export function evaluate(command, gates = VERIFY_GATES, protectedBranches = PROTECTED_BRANCHES) {
  if (!command) return null;
  return RULES.find((rule) => rule.test(command, gates, protectedBranches)) ?? null;
}

function main() {
  let payload;
  try {
    payload = JSON.parse(readFileSync(0, 'utf8') || '{}');
  } catch {
    // Payload ilegível não deve derrubar a sessão: passa, mas deixa o motivo no stderr.
    process.stderr.write('[guard-shell] payload ilegível; comando não verificado\n');
    process.exit(0);
  }
  const config = projectConfig();
  if (!config.gates) {
    process.stderr.write(
      '[guard-shell] tabela de portões do AGENTS.md ausente ou ilegível; usando a lista conservadora\n',
    );
  }
  const protectedBranches = config.protectedBranches ?? PROTECTED_BRANCHES;
  const violation = evaluate(extractCommand(payload), config.gates ?? VERIFY_GATES, protectedBranches);
  if (!violation) process.exit(0);
  const message = typeof violation.message === 'function' ? violation.message(protectedBranches) : violation.message;
  process.stderr.write(`[guard-shell:${violation.id}] ${message}\n`);
  process.exit(2);
}

// Os dois lados passam pelo caminho real: chamado por um caminho com link simbólico (um worktree, `/tmp` no
// macOS), `import.meta.url` já vem resolvido e `process.argv[1]` não, e a comparação crua saía com 0 sem rodar.
function isEntrypoint() {
  if (!process.argv[1]) return false;
  let self;
  try {
    self = realpathSync(fileURLToPath(import.meta.url));
  } catch {
    // O próprio arquivo ilegível: roda, porque não rodar é o lado que deixa um portão verde ou um hook aberto.
    return true;
  }
  try {
    return realpathSync(process.argv[1]) === self;
  } catch {
    // A linha de comando não aponta para um arquivo (`node -e`, `node -`, um glob no `--test`): quem rodou como
    // programa foi outro, e este módulo só foi importado.
    return false;
  }
}

if (isEntrypoint()) main();
