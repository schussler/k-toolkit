// Tests for the k0d3r CLI, fatia C (critérios 20–26: backup, rollback e falhas).
// Run: node --test scripts/k0d3r/k0d3r-backup-rollback.test.mjs
// Written from the spec alone (docs/in-progress/processo/harness-mult-runtime-atualizavel.md, "Plano de build —
// fase 2"). The CLI is exercised only through its command line, on throwaway packages and projects.
// The rollback refusals and the failure sweeps come first; the happy paths after.
//
// Layout the spec leaves open is not asserted: the journal's field names (it is searched for the spec's words),
// the file layout inside a backup (it is searched by bytes) and the plan wording of `rollback`.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  MARK, PKG_CLAUDE_MD, cleanup, makePackage, makeProject, read, readJson, run, sha, snapshot, writeRelease,
} from './fixtures.mjs';

after(cleanup);

// --- packages: v1 is installed, v2 changes, adds and removes managed files --------------------------------------

const V1_AGENTS = `# AGENTS\nlinha1 ${MARK.agents}\nlinha2\nlinha3\n`;
const V2_AGENTS = `# AGENTS\nlinha1 ${MARK.agents}\nlinha2 do pacote novo\nlinha3\n`;
const V1_NOTAS = 'a\nb\nc\nd\ne\n';
const V2_NOTAS = 'a\nb\nc\nd\nE\n';
const PROJECT_CLAUDE = 'texto do projeto sem quebra final';

const pkgs = {};
const v1 = () => (pkgs.v1 ??= makePackage({
  files: { 'AGENTS.md': V1_AGENTS, 'harness/notas.txt': V1_NOTAS, 'harness/sai.txt': 'vai sair\n' },
}));
const v2 = () => {
  if (pkgs.v2) return pkgs.v2;
  const pkg = makePackage({
    release: false,
    files: {
      'AGENTS.md': V2_AGENTS,
      'harness/notas.txt': V2_NOTAS,
      'harness/novo.txt': 'arquivo novo do pacote\n',
      'CLAUDE.md': PKG_CLAUDE_MD.replace('Segunda linha da secao', 'Segunda linha NOVA da secao'),
    },
  });
  writeRelease(pkg, { version: '0.2.0' });
  pkgs.v2 = pkg;
  return pkg;
};

// --- helpers ----------------------------------------------------------------------------------------------------

// File contents of the project, ignoring directories, mtimes and the backups (the journal legitimately changes).
const state = (root) =>
  Object.fromEntries(
    Object.entries(snapshot(root))
      .filter(([k, v]) => v.type === 'file' && !k.startsWith('.k0d3r/backups/'))
      .map(([k, v]) => [k, v.content]),
  );

const backupsOf = (root) => {
  const d = path.join(root, '.k0d3r/backups');
  return existsSync(d) ? readdirSync(d).sort() : [];
};
const lastBackup = (root) => backupsOf(root).at(-1);
const journalOf = (root, name) => readJson(root, `.k0d3r/backups/${name}/journal.json`);
const journalText = (root, name) => JSON.stringify(journalOf(root, name));

// The spec names the states in, complete and rolled-back; the field that holds them is not specified.
const deepHas = (v, s) =>
  v === s ||
  (Array.isArray(v)
    ? v.some((x) => deepHas(x, s))
    : v !== null && typeof v === 'object' && (Object.keys(v).includes(s) || Object.values(v).some((x) => deepHas(x, s))));
const journalState = (root, name) => {
  const j = journalOf(root, name);
  const found = ['in-progress', 'complete', 'rolled-back'].filter((s) => deepHas(j, s));
  return found.length === 1 ? found[0] : `ambíguo:${found.join(',')}`;
};

const filesUnder = (dir) => {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...filesUnder(abs));
    else out.push(abs);
  }
  return out;
};
const hasCopyOf = (dir, content) => {
  const want = Buffer.from(content);
  return filesUnder(dir).some((f) => readFileSync(f).equals(want));
};
const backupDir = (root, name) => path.join(root, '.k0d3r/backups', name);

const rb = (root, ...extra) => run(['rollback', '--root', root, ...extra]);

// Builds a project in the state right before the command under test; `args` is that command, `ok` the exit codes
// it ends with when nothing is injected. `before` is the state of the project before the command.
function scenario(kind) {
  const base = { 'CLAUDE.md': PROJECT_CLAUDE, 'README.md': 'readme do projeto\n' };
  const installArgs = (root) => ['install', '--root', root, '--source', v1(), '--yes'];
  const updateArgs = (root) => ['update', '--root', root, '--source', v2(), '--yes'];
  let root;
  let args;
  let ok = [0];
  if (kind === 'install-clean') {
    root = makeProject(base);
    args = installArgs(root);
  } else if (kind === 'install-conflict') {
    root = makeProject({ ...base, 'AGENTS.md': 'AGENTS do projeto\n', 'harness/notas.txt': 'do projeto\n' });
    args = installArgs(root);
    ok = [3];
  } else {
    root = makeProject(base);
    assert.equal(run(installArgs(root)).status, 0, 'montagem: install do v1 falhou');
    if (kind === 'update-clean') {
      args = updateArgs(root);
    } else {
      // Local edits: one in a region the package also changes (conflict), one elsewhere (merge).
      writeFileSync(path.join(root, 'AGENTS.md'), V1_AGENTS.replace('linha2', 'linha2 local'));
      writeFileSync(path.join(root, 'harness/notas.txt'), V1_NOTAS.replace('a\n', 'A\n'));
      if (kind === 'update-mixed') {
        args = updateArgs(root);
        ok = [3];
      } else {
        const u = run(updateArgs(root));
        assert.equal(u.status, 3, 'montagem: o update com conflito deveria sair 3\n' + u.out);
        assert.ok(existsSync(path.join(root, '.k0d3r/conflicts/AGENTS.md.incoming')), 'montagem: sem .incoming');
        args = ['resolve', 'AGENTS.md', kind === 'resolve-take' ? '--take-incoming' : '--keep-local', '--root', root, '--source', v2(), '--yes'];
      }
    }
  }
  return { root, args, ok, before: state(root), exec: (env) => run(args, { env }) };
}

const refusalCommands = (root) => [
  ['install', '--root', root, '--source', v1(), '--yes'],
  ['update', '--root', root, '--source', v2(), '--yes'],
  ['resolve', 'AGENTS.md', '--keep-local', '--root', root, '--yes'],
];

const KINDS = ['install-clean', 'install-conflict', 'update-clean', 'update-mixed', 'resolve-take', 'resolve-keep'];
const MAX_N = 200;
const MIN_POINTS = 4;

// Runs the scenario with the hook at n = 1, 2, … until the command finishes on its own: that is "every possible n".
function sweep(kind, hook, hookStatus, perPoint) {
  let seen = 0;
  let n = 1;
  for (; n <= MAX_N; n++) {
    const sc = scenario(kind);
    const r = sc.exec({ [hook]: String(n) });
    if (r.status !== hookStatus) {
      assert.ok(sc.ok.includes(r.status), `${kind} n=${n}: saída inesperada ${r.status}\n${r.out}`);
      break;
    }
    seen++;
    perPoint(sc, r, n);
  }
  assert.ok(n <= MAX_N, `${kind}: o gancho ${hook} nunca deixou o comando terminar`);
  assert.ok(seen >= MIN_POINTS, `${kind}: só ${seen} ponto(s) de interrupção; o gancho ${hook} parece não ter efeito`);
  return seen;
}

// The project after the command finished with no hook, as the reference for "repeated with success".
const referenceState = {};
const reference = (kind) => {
  if (!referenceState[kind]) {
    const sc = scenario(kind);
    const r = sc.exec();
    assert.ok(sc.ok.includes(r.status), `referência ${kind}: saída ${r.status}\n${r.out}`);
    referenceState[kind] = state(sc.root);
  }
  return referenceState[kind];
};

// ======================= critério 23 — rollback recusa edição posterior (recusas primeiro) =======================

test('c23: arquivo editado depois do update → rollback recusa (1) nomeando só o caminho e não escreve nada', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  writeFileSync(path.join(sc.root, 'harness/notas.txt'), 'editado depois do update\n');
  const snap = snapshot(sc.root);
  const r = rb(sc.root, '--yes');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /harness\/notas\.txt/);
  assert.doesNotMatch(r.out, /harness\/novo\.txt/, 'só o caminho editado deve ser nomeado');
  assert.deepEqual(snapshot(sc.root), snap, 'a recusa não pode escrever (nem no journal)');
});

test('c23: arquivo criado pelo update e apagado depois → rollback recusa nomeando o caminho', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  rmSync(path.join(sc.root, 'harness/novo.txt'));
  const snap = snapshot(sc.root);
  const r = rb(sc.root, '--yes');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /harness\/novo\.txt/);
  assert.deepEqual(snapshot(sc.root), snap);
});

test('c23: arquivo criado pelo update e editado depois → recusa; --force guarda a edição em discarded/ e apaga o arquivo', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  writeFileSync(path.join(sc.root, 'harness/novo.txt'), 'edição minha no arquivo novo\n');
  const refused = rb(sc.root, '--yes');
  assert.equal(refused.status, 1, refused.out);
  assert.match(refused.out, /harness\/novo\.txt/);
  const forced = rb(sc.root, '--yes', '--force');
  assert.equal(forced.status, 0, forced.out);
  assert.ok(hasCopyOf(path.join(backupDir(sc.root, '0002'), 'discarded'), 'edição minha no arquivo novo\n'));
  assert.deepEqual(state(sc.root), sc.before);
});

test('c23: --force guarda a versão editada em discarded/ do backup e restaura o estado de antes do update', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  writeFileSync(path.join(sc.root, 'harness/notas.txt'), 'editado depois do update\n');
  writeFileSync(path.join(sc.root, 'AGENTS.md'), 'AGENTS editado depois\n');
  const r = rb(sc.root, '--yes', '--force');
  assert.equal(r.status, 0, r.out);
  const discarded = path.join(backupDir(sc.root, '0002'), 'discarded');
  assert.ok(existsSync(discarded), 'discarded/ não foi criado em backups/0002');
  assert.ok(hasCopyOf(discarded, 'editado depois do update\n'));
  assert.ok(hasCopyOf(discarded, 'AGENTS editado depois\n'));
  assert.deepEqual(state(sc.root), sc.before, 'o projeto volta byte a byte ao estado de antes do update');
  assert.equal(journalState(sc.root, '0002'), 'rolled-back');
});

test('c23: arquivo que o update não tocou e foi editado depois não bloqueia o rollback e a edição fica', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  writeFileSync(path.join(sc.root, 'README.md'), 'readme editado pela pessoa\n');
  // harness/core/contract.json is identical in v1 and v2: the update never touched it.
  writeFileSync(path.join(sc.root, 'harness/core/contract.json'), '{"contractVersion": 1, "minha": "edicao"}\n');
  const r = rb(sc.root, '--yes');
  assert.equal(r.status, 0, r.out);
  assert.equal(read(sc.root, 'README.md'), 'readme editado pela pessoa\n');
  assert.equal(read(sc.root, 'harness/core/contract.json'), '{"contractVersion": 1, "minha": "edicao"}\n');
  assert.equal(read(sc.root, 'harness/notas.txt'), V1_NOTAS);
});

test('c23: arquivo devolvido pela pessoa ao conteúdo de antes do update não bloqueia o rollback', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  writeFileSync(path.join(sc.root, 'harness/notas.txt'), V1_NOTAS);
  const r = rb(sc.root, '--yes');
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(state(sc.root), sc.before);
});

// ======================= critério 26 — dry-run e confirmação =======================

test('c26: rollback sem --yes e sem terminal mostra o plano, não escreve e sai 2 pedindo --yes', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  const snap = snapshot(sc.root);
  const r = rb(sc.root);
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /--yes/);
  assert.match(r.out, /AGENTS\.md/, 'o plano deve citar os caminhos afetados');
  assert.doesNotMatch(r.out, new RegExp(MARK.agents), 'a CLI nunca imprime o conteúdo dos arquivos');
  assert.deepEqual(snapshot(sc.root), snap);
});

test('c26: rollback --dry-run mostra o plano, sai 0 e não escreve nada (nem no journal)', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  const snap = snapshot(sc.root);
  const r = rb(sc.root, '--dry-run');
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /AGENTS\.md/);
  assert.doesNotMatch(r.out, new RegExp(MARK.agents));
  assert.deepEqual(snapshot(sc.root), snap);
  assert.equal(journalState(sc.root, '0002'), 'complete');
});

test('c26: rollback --dry-run com --yes continua sem escrever', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  const snap = snapshot(sc.root);
  const r = rb(sc.root, '--dry-run', '--yes');
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(snapshot(sc.root), snap);
});

// ======================= critério 21 — nada a desfazer =======================

test('c21: rollback num projeto sem instalação nem backup sai 1 com mensagem e não escreve', () => {
  const root = makeProject({ 'CLAUDE.md': PROJECT_CLAUDE });
  const snap = snapshot(root);
  const r = rb(root, '--yes');
  assert.equal(r.status, 1, r.out);
  assert.ok(r.stderr.trim().length + r.stdout.trim().length > 0, 'a recusa precisa dizer algo');
  assert.deepEqual(snapshot(root), snap);
});

// ======================= critério 24 — falha de escrita no meio, para cada n =======================

for (const kind of KINDS) {
  test(`c24: ${kind}: falha de escrita em cada n → restaura sozinho, projeto byte a byte como antes, journal rolled-back, sai 1`, () => {
    sweep(kind, 'K0D3R_FAIL_AFTER_WRITES', 1, (sc, r, n) => {
      const where = `${kind} n=${n}\n${r.out}`;
      assert.deepEqual(state(sc.root), sc.before, 'o projeto deve voltar ao estado de antes: ' + where);
      const names = backupsOf(sc.root);
      assert.ok(names.length > 0, 'a gravação começa por um backup: ' + where);
      assert.equal(journalState(sc.root, names.at(-1)), 'rolled-back', where);
      assert.ok(r.out.trim().length > 0, 'a CLI diz o que aconteceu: ' + where);
    });
  });

  test(`c24: ${kind}: depois da falha a operação pode ser repetida e chega ao mesmo resultado de uma execução limpa`, () => {
    const want = reference(kind);
    sweep(kind, 'K0D3R_FAIL_AFTER_WRITES', 1, (sc, _r, n) => {
      const again = sc.exec();
      assert.ok(sc.ok.includes(again.status), `${kind} n=${n}: repetição saiu ${again.status}\n${again.out}`);
      assert.deepEqual(state(sc.root), want, `${kind} n=${n}`);
    });
  });
}

// ======================= critério 25 — processo morto no meio, para cada n =======================

for (const kind of KINDS) {
  test(`c25: ${kind}: processo morto em cada n → sai 137, journal in-progress, comandos de gravação recusam apontando rollback`, () => {
    sweep(kind, 'K0D3R_CRASH_AFTER_WRITES', 137, (sc, r, n) => {
      const where = `${kind} n=${n}`;
      const names = backupsOf(sc.root);
      assert.ok(names.length > 0, 'a gravação começa por um backup: ' + where);
      assert.equal(journalState(sc.root, names.at(-1)), 'in-progress', where);
      const snap = snapshot(sc.root);
      for (const cmd of refusalCommands(sc.root)) {
        const refused = run(cmd);
        assert.equal(refused.status, 1, `${where}: ${cmd[0]} deveria recusar\n${refused.out}`);
        assert.match(refused.out, /rollback/i, `${where}: ${cmd[0]} deve apontar o rollback\n${refused.out}`);
      }
      assert.deepEqual(snapshot(sc.root), snap, `${where}: a recusa não pode escrever`);
    });
  });

  test(`c25: ${kind}: rollback depois do processo morto devolve o projeto byte a byte e a operação pode ser repetida`, () => {
    const want = reference(kind);
    sweep(kind, 'K0D3R_CRASH_AFTER_WRITES', 137, (sc, _r, n) => {
      const where = `${kind} n=${n}`;
      const last = lastBackup(sc.root);
      const r = rb(sc.root, '--yes');
      assert.equal(r.status, 0, `${where}\n${r.out}`);
      assert.deepEqual(state(sc.root), sc.before, where);
      assert.equal(journalState(sc.root, last), 'rolled-back', where);
      const again = sc.exec();
      assert.ok(sc.ok.includes(again.status), `${where}: repetição saiu ${again.status}\n${again.out}`);
      assert.deepEqual(state(sc.root), want, where);
    });
  });
}

for (const kind of ['update-clean', 'update-mixed', 'resolve-take']) {
  test(`c25: ${kind}: status diz que há operação interrompida (--json: interrupted true) e sai 0; depois do rollback, false`, () => {
    sweep(kind, 'K0D3R_CRASH_AFTER_WRITES', 137, (sc, _r, n) => {
      const where = `${kind} n=${n}`;
      const st = run(['status', '--json', '--root', sc.root]);
      assert.equal(st.status, 0, `${where}\n${st.out}`);
      assert.equal(JSON.parse(st.stdout.trim()).interrupted, true, where);
      assert.equal(rb(sc.root, '--yes').status, 0, where);
      const after = run(['status', '--json', '--root', sc.root]);
      assert.equal(JSON.parse(after.stdout.trim()).interrupted, false, where);
    });
  });
}

test('c25: status --json de uma instalação sem operação interrompida diz interrupted false', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  const st = run(['status', '--json', '--root', sc.root]);
  assert.equal(st.status, 0, st.out);
  assert.equal(JSON.parse(st.stdout.trim()).interrupted, false);
});

// ======================= critério 22 — rollback depois de um install =======================

test('c22: rollback depois do install deixa o projeto como estava; o CLAUDE.md do projeto volta byte a byte', () => {
  const sc = scenario('install-clean');
  assert.equal(sc.exec().status, 0);
  assert.notDeepEqual(state(sc.root), sc.before, 'montagem: o install não mudou nada');
  const r = rb(sc.root, '--yes');
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(state(sc.root), sc.before);
  assert.ok(readFileSync(path.join(sc.root, 'CLAUDE.md')).equals(Buffer.from(PROJECT_CLAUDE)));
  assert.equal(existsSync(path.join(sc.root, 'AGENTS.md')), false);
  assert.equal(existsSync(path.join(sc.root, '.k0d3r/install.json')), false);
  assert.equal(existsSync(path.join(sc.root, 'harness/core/contract.json')), false);
});

test('c22: rollback de um install que saiu 3 (conflito existing-file) restaura o arquivo do projeto e apaga o .incoming', () => {
  const sc = scenario('install-conflict');
  assert.equal(sc.exec().status, 3);
  assert.ok(existsSync(path.join(sc.root, '.k0d3r/conflicts/AGENTS.md.incoming')), 'montagem: sem .incoming');
  const r = rb(sc.root, '--yes');
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(state(sc.root), sc.before);
  assert.equal(read(sc.root, 'AGENTS.md'), 'AGENTS do projeto\n');
  assert.equal(existsSync(path.join(sc.root, '.k0d3r/conflicts/AGENTS.md.incoming')), false);
});

test('c22: depois do rollback do install, instalar de novo chega ao mesmo estado do primeiro install', () => {
  const sc = scenario('install-clean');
  assert.equal(sc.exec().status, 0);
  const first = state(sc.root);
  assert.equal(rb(sc.root, '--yes').status, 0);
  const again = sc.exec();
  assert.equal(again.status, 0, again.out);
  assert.deepEqual(state(sc.root), first);
});

// ======================= critério 21 — rollback depois de um update =======================

test('c21: rollback depois do update devolve arquivos, manifesto e bases byte a byte e apaga o que o update criou', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  assert.equal(read(sc.root, 'harness/novo.txt'), 'arquivo novo do pacote\n', 'montagem: o update não criou o arquivo');
  assert.equal(existsSync(path.join(sc.root, 'harness/sai.txt')), false, 'montagem: o update não removeu o arquivo');
  const r = rb(sc.root, '--yes');
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(state(sc.root), sc.before);
  assert.equal(existsSync(path.join(sc.root, 'harness/novo.txt')), false);
  assert.equal(read(sc.root, 'harness/sai.txt'), 'vai sair\n', 'o arquivo removido pelo update volta');
  assert.equal(readJson(sc.root, '.k0d3r/install.json').package.version, '0.1.0');
});

test('c21: rollback de um update que saiu 3 (conflito e merge) restaura tudo e apaga .incoming e .merge', () => {
  const sc = scenario('update-mixed');
  assert.equal(sc.exec().status, 3);
  assert.ok(existsSync(path.join(sc.root, '.k0d3r/conflicts/AGENTS.md.incoming')), 'montagem: sem .incoming');
  const r = rb(sc.root, '--yes');
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(state(sc.root), sc.before);
  assert.equal(existsSync(path.join(sc.root, '.k0d3r/conflicts/AGENTS.md.incoming')), false);
  assert.equal(existsSync(path.join(sc.root, '.k0d3r/conflicts/AGENTS.md.merge')), false);
  assert.equal(read(sc.root, 'harness/notas.txt'), V1_NOTAS.replace('a\n', 'A\n'), 'a edição local volta, sem o merge');
});

test('c21: rollback de um resolve restaura o arquivo local, o marcador de conflito e os arquivos de conflicts/', () => {
  const sc = scenario('resolve-take');
  assert.equal(sc.exec().status, 0);
  assert.equal(existsSync(path.join(sc.root, '.k0d3r/conflicts/AGENTS.md.incoming')), false, 'montagem: o resolve não limpou');
  const r = rb(sc.root, '--yes');
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(state(sc.root), sc.before);
  assert.equal(readJson(sc.root, '.k0d3r/install.json').files['AGENTS.md'].conflict, true);
});

test('c21: um segundo rollback desfaz a operação anterior (o install) e um terceiro, sem nada a desfazer, sai 1', () => {
  const sc = scenario('update-clean');
  const b64 = (t) => Buffer.from(t).toString('base64');
  const initial = { 'CLAUDE.md': b64(PROJECT_CLAUDE), 'README.md': b64('readme do projeto\n') };
  assert.equal(sc.exec().status, 0);
  assert.equal(rb(sc.root, '--yes').status, 0);
  assert.deepEqual(state(sc.root), sc.before, 'depois do 1º rollback: instalado na v1');
  const second = rb(sc.root, '--yes');
  assert.equal(second.status, 0, second.out);
  assert.deepEqual(state(sc.root), initial, 'depois do 2º rollback: projeto como antes do install');
  const snap = snapshot(sc.root);
  const third = rb(sc.root, '--yes');
  assert.equal(third.status, 1, third.out);
  assert.ok(third.out.trim().length > 0);
  assert.deepEqual(snapshot(sc.root), snap);
});

test('c21: rollback desfaz o backup mais recente que não está rolled-back (pula o já desfeito)', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0); // 0002
  assert.equal(rb(sc.root, '--yes').status, 0); // 0002 rolled-back
  const again = sc.exec(); // a new update, a new backup
  assert.equal(again.status, 0, again.out);
  assert.equal(backupsOf(sc.root).length, 3);
  assert.equal(journalState(sc.root, '0002'), 'rolled-back', 'o backup desfeito não é reescrito pelo update seguinte');
  assert.equal(rb(sc.root, '--yes').status, 0);
  assert.deepEqual(state(sc.root), sc.before, 'desfez o update novo, não o install');
  assert.equal(journalState(sc.root, lastBackup(sc.root)), 'rolled-back');
  assert.equal(rb(sc.root, '--yes').status, 0);
  assert.equal(existsSync(path.join(sc.root, '.k0d3r/install.json')), false, 'agora desfez o install');
});

// ======================= critério 20 — backup numerado e journal =======================

test('c20: sem nada a gravar não cria backup: segundo install, update na mesma versão, --dry-run e recusas', () => {
  const sc = scenario('install-clean');
  assert.equal(sc.exec().status, 0);
  assert.deepEqual(backupsOf(sc.root), ['0001']);
  assert.equal(sc.exec().status, 0, 'segundo install na mesma versão');
  const sameVersionUpdate = run(['update', '--root', sc.root, '--source', v1(), '--yes']);
  assert.equal(sameVersionUpdate.status, 0, sameVersionUpdate.out);
  assert.equal(run(['update', '--root', sc.root, '--source', v2(), '--dry-run']).status, 0);
  assert.equal(run(['resolve', 'AGENTS.md', '--keep-local', '--root', sc.root, '--yes']).status, 1, 'sem conflito pendente');
  assert.equal(run(['update', '--root', sc.root, '--source', v2()]).status, 2, 'sem --yes e sem terminal');
  assert.deepEqual(backupsOf(sc.root), ['0001'], 'nenhuma dessas operações grava');
});

test('c20: --dry-run de um install num projeto vazio não cria .k0d3r nem backup', () => {
  const root = makeProject({});
  const r = run(['install', '--root', root, '--source', v1(), '--dry-run']);
  assert.equal(r.status, 0, r.out);
  assert.equal(existsSync(path.join(root, '.k0d3r')), false);
});

test('c20: install cria backups/0001 com journal complete que cita a operação, o manifesto e as bases; guarda o CLAUDE.md de antes', () => {
  const sc = scenario('install-clean');
  assert.equal(sc.exec().status, 0);
  assert.deepEqual(backupsOf(sc.root), ['0001']);
  assert.equal(journalState(sc.root, '0001'), 'complete');
  const text = journalText(sc.root, '0001');
  assert.match(text, /install/);
  assert.match(text, /install\.json/);
  assert.match(text, /base\/AGENTS\.md/);
  assert.match(text, /AGENTS\.md/);
  assert.ok(text.includes('0.1.0'), 'o journal registra a versão');
  assert.ok(hasCopyOf(backupDir(sc.root, '0001'), PROJECT_CLAUDE), 'cópia do CLAUDE.md do projeto, que o install altera');
});

test('c20: update cria backups/0002 com cópia byte a byte de cada caminho alterado, criado ou apagado e journal complete', () => {
  const sc = scenario('update-clean');
  const installJson = read(sc.root, '.k0d3r/install.json');
  assert.equal(sc.exec().status, 0);
  assert.deepEqual(backupsOf(sc.root), ['0001', '0002']);
  const dir = backupDir(sc.root, '0002');
  assert.equal(journalState(sc.root, '0002'), 'complete');
  assert.ok(hasCopyOf(dir, V1_AGENTS), 'AGENTS.md alterado');
  assert.ok(hasCopyOf(dir, V1_NOTAS), 'harness/notas.txt alterado');
  assert.ok(hasCopyOf(dir, 'vai sair\n'), 'harness/sai.txt apagado');
  assert.ok(hasCopyOf(dir, installJson), 'o manifesto de instalação de antes');
  const text = journalText(sc.root, '0002');
  assert.match(text, /update/);
  assert.ok(text.includes('0.1.0') && text.includes('0.2.0'), 'as duas versões');
  assert.ok(text.includes('harness/novo.txt'), 'o caminho criado');
  assert.ok(text.includes('harness/sai.txt'), 'o caminho apagado');
  assert.ok(text.includes(sha(V1_AGENTS)), 'sha256 de antes');
  assert.ok(text.includes(sha(V2_AGENTS)), 'sha256 de depois planejado');
});

test('c20: update com conflito guarda no backup o arquivo local e o journal fica complete', () => {
  const sc = scenario('update-mixed');
  assert.equal(sc.exec().status, 3);
  assert.deepEqual(backupsOf(sc.root), ['0001', '0002']);
  assert.equal(journalState(sc.root, '0002'), 'complete');
  assert.ok(hasCopyOf(backupDir(sc.root, '0002'), V1_NOTAS.replace('a\n', 'A\n')), 'o arquivo local que o merge altera');
});

test('c20: resolve que grava cria um backup numerado (0003) com o arquivo local, o manifesto e os arquivos de conflito', () => {
  const sc = scenario('resolve-take');
  const incoming = read(sc.root, '.k0d3r/conflicts/AGENTS.md.incoming');
  const localAgents = read(sc.root, 'AGENTS.md');
  const manifest = read(sc.root, '.k0d3r/install.json');
  assert.equal(sc.exec().status, 0);
  assert.deepEqual(backupsOf(sc.root), ['0001', '0002', '0003']);
  assert.equal(journalState(sc.root, '0003'), 'complete');
  assert.match(journalText(sc.root, '0003'), /resolve/);
  const dir = backupDir(sc.root, '0003');
  assert.ok(hasCopyOf(dir, localAgents), 'o AGENTS.md local que --take-incoming sobrescreve');
  assert.ok(hasCopyOf(dir, incoming), 'o arquivo .incoming que sai de conflicts/');
  assert.ok(hasCopyOf(dir, manifest), 'o manifesto com conflict: true');
});

test('c20: backups de operações seguidas têm números sequenciais de 4 dígitos', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  for (const name of backupsOf(sc.root)) assert.match(name, /^\d{4}$/);
  assert.deepEqual(backupsOf(sc.root), ['0001', '0002']);
});

test('c20: o .k0d3r/.gitignore ignora backups/ e conflicts/ e não ignora install.json nem base/', () => {
  const sc = scenario('install-clean');
  assert.equal(sc.exec().status, 0);
  const lines = read(sc.root, '.k0d3r/.gitignore').split('\n').map((l) => l.trim().replace(/^\//, ''));
  assert.ok(lines.some((l) => l === 'backups/' || l === 'backups'), 'backups/ ignorado');
  assert.ok(lines.some((l) => l === 'conflicts/' || l === 'conflicts'), 'conflicts/ ignorado');
  assert.ok(!lines.some((l) => /install\.json|^base/.test(l)), 'install.json e base/ são versionáveis');
});

test('c20: o journal não guarda caminho absoluto do projeto', () => {
  const sc = scenario('update-clean');
  assert.equal(sc.exec().status, 0);
  for (const name of backupsOf(sc.root)) {
    const text = journalText(sc.root, name);
    assert.ok(!text.includes(sc.root), 'caminho absoluto do projeto no journal ' + name);
  }
});
