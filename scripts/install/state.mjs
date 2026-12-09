// Manifesto e diário do alvo (spec docs/implemented/processo/k-toolkit-instalador.md, "Manifesto" e "Falha
// parcial"): leitura validada antes de qualquer escrita ou remoção, e gravação atômica.
import { lstatSync, readFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { InstallError, atomicWrite, ensureDir, hasControl, isPlainObject, lexists, safePath, show } from './fsutil.mjs';

export const MANIFEST_REL = 'toolkit/manifest.json';
export const PENDING_REL = 'toolkit/manifest.pending.json';
const HARNESSES = ['claude', 'opencode', 'codex'];

// Onde o instalador escreve: um manifesto adulterado não consegue apontar para outro lugar do alvo (`.git/`,
// código do projeto). Chave só nos três arquivos de configuração, bloco só no AGENTS.md e no CLAUDE.md.
const ROOT_DIRS = ['.agents/skills/', '.claude/', '.opencode/', '.codex/', 'toolkit/', 'docs/', 'scripts/hooks/', 'scripts/docs-check/', 'scripts/gates/'];
const CONFIG_FILES = ['.mcp.json', '.claude/settings.json', '.opencode/opencode.jsonc', '.codex/config.toml'];
const BLOCK_FILES = ['AGENTS.md', 'CLAUDE.md'];
const SHA256 = /^[0-9a-f]{64}$/;
const STACK_ID = /^[a-z0-9][a-z0-9-]*$/;

const hasGit = (rel) => rel.split('/').some((p) => p.toLowerCase() === '.git');
const underRoot = (rel) => ROOT_DIRS.some((r) => rel.startsWith(r));

function readJson(target, rel) {
  const full = safePath(target, rel);
  if (!lexists(full)) return null;
  // Link ou não arquivo no lugar do manifesto: ler seguiria para fora do alvo (ou para /dev/zero).
  if (!lstatSync(full).isFile()) throw new InstallError(`${rel} existe e não é arquivo; nada foi escrito`);
  try {
    return JSON.parse(readFileSync(full, 'utf8'));
  } catch (err) {
    throw new InstallError(`${rel} não é JSON válido (${err.name}); nada foi escrito`);
  }
}

/** Item reconstruído só com os campos do tipo dele, ou recusa: nada do manifesto passa adiante como veio. */
function rebuildItem(target, item, rel) {
  const bad = (why) => new InstallError(`${rel}: item recusado (${why}): ${show(JSON.stringify(item)).slice(0, 200)}`);
  if (!isPlainObject(item)) throw bad('não é objeto');
  const text = (v, name) => {
    if (typeof v !== 'string' || !v || hasControl(v)) throw bad(`${name} inválido`);
    return v;
  };
  const where = (p) => {
    safePath(target, p);
    if (hasGit(p)) throw bad(`${p} está em .git`);
    return p;
  };
  const sha = () => {
    if (typeof item.sha256 !== 'string' || !SHA256.test(item.sha256)) throw bad('sha256 inválido');
    return item.sha256;
  };
  const created = item.criouArquivo === true ? { criouArquivo: true } : {};
  switch (item.tipo) {
    case 'arquivo':
    case 'link': {
      if (Object.hasOwn(item, 'arquivo')) throw bad('arquivo e link levam só caminho');
      const caminho = where(text(item.caminho, 'caminho'));
      if (!underRoot(caminho)) throw bad(`${caminho} fora das pastas do instalador`);
      return item.tipo === 'arquivo' ? { tipo: 'arquivo', caminho, sha256: sha() } : { tipo: 'link', caminho, alvo: text(item.alvo, 'alvo') };
    }
    case 'chave': {
      if (Object.hasOwn(item, 'caminho')) throw bad('chave leva só arquivo');
      const arquivo = where(text(item.arquivo, 'arquivo'));
      if (!CONFIG_FILES.includes(arquivo)) throw bad(`${arquivo} não é arquivo de configuração do instalador`);
      if (!Array.isArray(item.chave) || !item.chave.length) throw bad('chave sem caminho');
      const chave = item.chave.map((k) => text(k, 'chave'));
      const entrada = Object.hasOwn(item, 'entrada') ? { entrada: item.entrada } : {};
      return { tipo: 'chave', arquivo, chave, ...entrada, sha256: sha(), ...created };
    }
    case 'bloco': {
      if (Object.hasOwn(item, 'caminho')) throw bad('bloco leva só arquivo');
      const arquivo = where(text(item.arquivo, 'arquivo'));
      if (!BLOCK_FILES.includes(arquivo)) throw bad(`${arquivo} não recebe bloco`);
      return { tipo: 'bloco', arquivo, sha256: sha(), ...created };
    }
    default:
      throw bad('tipo desconhecido');
  }
}

/** Diretório criado: dentro de uma raiz do instalador ou ancestral dela (`scripts`, `.agents`). */
function checkDir(target, dir, rel) {
  if (typeof dir !== 'string' || hasControl(dir)) throw new InstallError(`${rel}: diretório recusado: ${show(JSON.stringify(dir))}`);
  safePath(target, dir);
  const ok = !hasGit(dir) && ROOT_DIRS.some((r) => `${dir}/`.startsWith(r) || r.startsWith(`${dir}/`));
  if (!ok) throw new InstallError(`${rel}: diretório recusado fora das pastas do instalador: ${show(dir)}`);
  return dir;
}

/** Manifesto ou diário reconstruído e conferido; recusa no primeiro problema, antes de qualquer escrita. */
function validate(target, data, rel, { header }) {
  if (!isPlainObject(data) || !Array.isArray(data.itens)) throw new InstallError(`${rel} sem a lista itens; nada foi escrito`);
  const dirs = data.diretoriosCriados ?? [];
  if (!Array.isArray(dirs)) throw new InstallError(`${rel}: diretoriosCriados não é lista`);
  const out = { itens: data.itens.map((i) => rebuildItem(target, i, rel)), diretoriosCriados: dirs.map((d) => checkDir(target, d, rel)) };
  if (!header) return out;
  const { harness, stack, pacote } = data;
  if (!Array.isArray(harness) || !harness.length || !harness.every((h) => HARNESSES.includes(h))) {
    throw new InstallError(`${rel}: harness inválido (esperado lista com ${HARNESSES.join(' e/ou ')}); nada foi escrito`);
  }
  if (!Array.isArray(stack) || !stack.every((id) => typeof id === 'string' && STACK_ID.test(id))) {
    throw new InstallError(`${rel}: stack inválida (esperado lista de ids); nada foi escrito`);
  }
  const pac = isPlainObject(pacote) && typeof pacote.nome === 'string' && typeof pacote.versao === 'string'
    ? { nome: show(pacote.nome), versao: show(pacote.versao) } : { nome: '?', versao: '?' };
  return { ...out, harness: [...harness], stack: [...stack], pacote: pac };
}

export function readManifest(target) {
  const m = readJson(target, MANIFEST_REL);
  return m === null ? null : validate(target, m, MANIFEST_REL, { header: true });
}

export function readJournal(target) {
  const j = readJson(target, PENDING_REL);
  return j === null ? null : validate(target, j, PENDING_REL, { header: false });
}

const json = (v) => `${JSON.stringify(v, null, 2)}\n`;

export function manifestText(m) {
  return json({
    versao: 1,
    pacote: m.pacote,
    harness: m.harness,
    stack: m.stack,
    itens: m.itens,
    diretoriosCriados: [...new Set(m.diretoriosCriados)].sort(),
  });
}

export function writeJson(target, rel, text, createdDirs) {
  ensureDir(target, path.posix.dirname(rel), createdDirs);
  atomicWrite(safePath(target, rel), text);
}

export function writeJournal(target, itens, createdDirs) {
  writeJson(target, PENDING_REL, json({ versao: 1, itens, diretoriosCriados: [...createdDirs].sort() }), createdDirs);
}

export function removeFile(target, rel) {
  const full = safePath(target, rel);
  if (lexists(full)) unlinkSync(full);
}
