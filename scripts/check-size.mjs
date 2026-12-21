// Limite de tamanho do núcleo: SKILL.md com até 100 linhas; agent com até 40 linhas de corpo (sem o frontmatter
// do Claude e do OpenCode, e só o developer_instructions do Codex). Itens do catálogo ficam fora.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const T = 'template';
const SKILL_MAX = 100;
const AGENT_MAX = 40;
const lines = (text) => text.replace(/\n$/, '').split('\n').length;
const body = (md) => md.replace(/^---\n[\s\S]*?\n---\n\n?/, '');
const codexBody = (toml) => {
  const m = toml.match(/developer_instructions = '''\n([\s\S]*?)'''/);
  return m ? m[1] : toml;
};

const results = [];
for (const id of readdirSync(join(T, '.agents/skills'))) {
  const f = join(T, '.agents/skills', id, 'SKILL.md');
  results.push([f, lines(readFileSync(f, 'utf8')), SKILL_MAX]);
}
for (const [dir, ext, get] of [['.claude/agents', '.md', body], ['.opencode/agents', '.md', body], ['.codex/agents', '.toml', codexBody]]) {
  for (const name of readdirSync(join(T, dir)).filter((n) => n.endsWith(ext))) {
    const f = join(T, dir, name);
    results.push([f, lines(get(readFileSync(f, 'utf8'))), AGENT_MAX]);
  }
}
let failed = 0;
for (const [f, n, max] of results) {
  const ok = n <= max;
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${String(n).padStart(4)}/${max}  ${f}`);
}
if (failed) {
  console.error(`${failed} arquivo(s) acima do limite.`);
  process.exit(1);
}
