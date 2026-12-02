/**
 * O guard dos branches expande as chavetas como a shell (#662) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre este modulo e chama `registar()`.
 *
 * PORQUE EXISTE: medido no `main` a 1 dez (`de8676b`), com o hook real e o efeito em bash e zsh: num branch protegido,
 * `{git,commit,-m,x}`, `git {commit,-m,x}`, `bash -c '{git,commit,-m,x}'`, `cat <<EOF | {bash,}` (o receptor do heredoc em
 * chavetas) e mais faziam o commit; o force-push e o `--delete main` em chavetas passavam em QUALQUER branch. O guard lia
 * as invocacoes no texto tal como escrito. Agora le tambem: o passo dos heredocs sobre o comando expandido, os corpos
 * executaveis expandidos, e o codigo citado que um wrapper corre (pelo `corposOpacos` do #607, um nivel de aspas de cada
 * vez, so o que a expansao criou). Por uniao: so nega a mais.
 *
 * Os controlos tem chavetas (sem uma `{`, o codigo novo nem corre). Os textos que CITAM a forma (`-m '...`{git,push,
 * --force}`...'`) deixam num branch de feature: o 1.o prototipo tirava as aspas a tudo e negava-os.
 */
import { execFileSync, spawnSync } from "child_process";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { pathToFileURL } from "url";
import { PROTEGIDOS_LISTA } from "../lib/protegidos.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-guard-chavetas.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const C = "git commit -m x";
const F = "git push --force";

/** Num branch PROTEGIDO, NEGA: cada uma deixava no `main` (`de8676b`). */
const NEGA_PROTEGIDO = [
  "{git,commit,-m,x}", "{git,commit,-qm,x}", "true && {git,commit,-m,x}", "x=1 {git,commit,-m,x}", "$X {git,commit,-m,x}",
  "git {commit,-m,x}", 'git {commit,-m,"a b"}', "eval {git,commit,-m,x}", "echo $({git,commit,-m,x})",
  "{git,-c,user.name=y,commit,-m,x}", "/usr/bin/{git,commit,-m,x}",
  // o codigo citado que uma shell corre, com `$'...'` e aspas la dentro:
  "bash -c '{git,commit,-m,x}'", "bash -c $'{git,commit,-m,x}'", `bash -c '{git,commit,-m,"a b"}'`, `bash -c "{git,commit,-m,'a b'}"`,
  `sh -c "bash -c '{git,commit,-m,x}'"`, `bash -c '{sh,-c} "{git,commit,-m,x}"'`, // aninhados; o 2.o wrapper so existe expandido
  // um heredoc dado a uma shell, com as chavetas no corpo ou em quem o recebe:
  `bash <<'EOF'\n{git,commit,-m,x}\nEOF`, `cat <<'EOF' | {bash,}\n${C}\nEOF`, `/bin/{bash,} <<'EOF'\n${C}\nEOF`,
  `{script,-q,/dev/null} <<'EOF'\n${C}\nEOF`, `cat <<'EOF' | {script,-q,/dev/null}\n${C}\nEOF`,
  // Os leitores do PR: o wrapper (ou o `-c`) so existe expandido, e o citado dentro de um corpo executavel.
  "{bash,-c} '{git,commit,-m,x}'", "bash {-c,} '{git,commit,-m,x}'", `cat <<'EOF' | bash\nbash -c '{git,commit,-m,x}'\nEOF`,
  // As chavetas no proprio corpo, dado a um receptor que o `corposOpacos` nao le (a varredura: so a expansao dos corpos ve).
  `cat <<'EOF' | bash\n{git,commit,-m,x}\nEOF`,
];

/** Num branch de FEATURE, NEGA (o force-push e o `--delete` do protegido, em qualquer branch). */
const FORCES = [
  "{git,push,--force}", "git {push,--force}", "git {push,-f}", "sudo {git,push,--force}", "eval $'{git,push,--force}'",
  "bash -c '{git,push,--force,a\\ b}'", "git push --{force,x} origin main", "git push origin +{main,x}", "git push -{f,}",
  "{git,push,origin,--delete,<P>}", `{bash,-s} <<'EOF'\n${F}\nEOF`, `{sudo,-s} <<'EOF'\n${F}\nEOF`, `{su,-} <<'EOF'\n${F}\nEOF`,
  // Os leitores do PR: o `-c` so expandido, o citado num corpo executavel (a shell a jusante, `$SHELL`, `{bash,}`), o EQUALS.
  "bash {-c,} '{git,push,--force}'", `cat <<'EOF' | bash\nbash -c '{git,push,--force}'\nEOF`,
  `$SHELL <<'EOF'\nbash -c '{git,push,--force}'\nEOF`, `{bash,} <<'EOF'\nbash -c '{git,push,--force}'\nEOF`, "=git {push,--force}",
  // A varredura: o EQUALS dentro do codigo citado, e as chavetas no corpo de um `$SHELL <<EOF`.
  "bash -c '=git {push,--force}'", `$SHELL <<'EOF'\n{git,push,--force}\nEOF`,
];

/** Num branch PROTEGIDO, DEIXA: verbos seguros com chavetas. */
const DEIXA_PROTEGIDO = [
  "git diff HEAD@{1}", "git stash show stash@{0}", "git log --format='%h{%s}'", "{git,status}", "{git,log,--oneline}",
  "git diff -- src/{a,b}.ts", "git log --oneline -- .claude/{hooks,settings.json}", "git show HEAD:src/{a,b}.ts",
  "bash -c '{git,status}'", "gh issue comment 662 --body '{git,push,--force}'",
  // O 2.o leitor: formas comuns que passam pelo caminho novo.
  "find . -exec sh -c 'echo {}' \\;", "awk '{print $1}' f.txt; git log --oneline", `gh api --input - <<'EOF'\n{"a":1,"b":[2,3]}\nEOF`,
  // So o que a EXPANSAO criou: um contorno do #640 (o `repeat 1 {...}`) com uma `{` noutro segmento continua aberto.
  "sh -c 'repeat 1 { git commit -m x; }; echo {a,b}'",
];

/** Num branch de FEATURE, DEIXA: os commits, e os textos que CITAM a forma (o ramo do citado nao os le). */
const DEIXA_FEATURE = [
  "{git,commit,-m,x}", "git {commit,-m,x}", "bash -c '{git,commit,-m,x}'",
  "git commit -m 'fix(hooks): the guard reads `{git,push,--force}`'", "gh issue comment 662 --body 'medido: `git {push,--force}` passa'",
  "echo 'a; {git,push,-f}'", "git push origin feat -o 'tags {+a,b}'", `git commit -F - <<EOF\nfix: {a,b} e ${F}\nEOF`,
  `git commit -m "$(cat <<'EOF'\nfix: \`{git,push,--force}\`\nEOF\n)"`,
  `gh pr create --title x --body "$(cat <<'EOF'\nmedido: bash -c '{git,push,--force}' passava\nEOF\n)"`,
];

/** NEGA A MAIS, dito: um contorno do #640 com chavetas no MESMO segmento (a chave da invocacao inclui o segmento). */
const NEGA_A_MAIS = ["sh -c 'repeat 1 { git commit -m x {a,b}; }'"];

/** Um repo descartavel no `main`, com uma alteracao por commitar; o bash corre `cmd`. Devolve se houve commit. */
function commitaNoBash(cmd) {
  const d = mkdtempSync(join(tmpdir(), "chavetas-test-"));
  try {
    const g = (...a) => execFileSync("git", a, { cwd: d, stdio: "ignore" });
    g("init", "-q", "-b", "main");
    g("config", "user.email", "t@t");
    g("config", "user.name", "t");
    g("config", "commit.gpgsign", "false");
    writeFileSync(join(d, "f"), "1");
    g("add", "f");
    g("commit", "-qm", "base");
    writeFileSync(join(d, "f"), "2");
    g("add", "f");
    spawnSync("bash", ["-c", cmd], { cwd: d, timeout: 10_000, env: { PATH: process.env.PATH ?? "", HOME: d, GIT_CONFIG_NOSYSTEM: "1" } });
    return execFileSync("git", ["rev-list", "--count", "HEAD"], { cwd: d, encoding: "utf8" }).trim() !== "1";
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

export function registar({ test, corre, repo, eq, SALTA }) {
  const p = PROTEGIDOS_LISTA[0];
  const decide = (comando, esperado, branch) => {
    if (branch === undefined && p === undefined) throw SALTA;
    const d = repo(branch);
    try {
      eq(corre({ tool_input: { command: comando.replaceAll("<P>", p ?? "main") }, cwd: d }).decisao, esperado, `"${comando}"`);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  };
  const curto = (c) => c.replace(/\n/g, "⏎").slice(0, 70);

  for (const c of NEGA_PROTEGIDO) test(`chavetas no guard: \`${curto(c)}\` num branch protegido NEGA (#662)`, () => decide(c, "deny"));
  for (const c of FORCES) test(`chavetas no guard: \`${curto(c)}\` num branch de feature NEGA (#662)`, () => decide(c, "deny", "feature/x"));
  for (const c of DEIXA_PROTEGIDO) test(`chavetas no guard: CONTROLO — \`${curto(c)}\` num branch protegido DEIXA (#662)`, () => decide(c, "allow"));
  for (const c of DEIXA_FEATURE) test(`chavetas no guard: CONTROLO — \`${curto(c)}\` num branch de feature DEIXA (#662)`, () => decide(c, "allow", "feature/x"));
  for (const c of NEGA_A_MAIS) test(`chavetas no guard: NEGA A MAIS, dito — \`${curto(c)}\` num branch protegido (#662)`, () => decide(c, "deny"));

  // Os directorios do `cd` da leitura expandida: a partir de um branch de feature, um commit no repo protegido.
  test("chavetas no guard: `cd {<protegido>,} && git commit` e `git -C {<protegido>,} commit` NEGAM a partir de um branch de feature (#662)", () => {
    if (p === undefined) throw SALTA;
    const prot = repo();
    const feat = repo("feature/x");
    try {
      // Tambem o `-C` com chavetas DENTRO do codigo citado (o 1.o leitor do PR): os directorios do corpo expandido.
      for (const c of [`cd {${prot},} && ${C}`, `git -C {${prot},} commit -m x`, `bash -c 'git -C {${prot},} commit -m x'`,
        `bash -c '{git,-C,${prot},commit,-m,x}'`]) eq(corre({ tool_input: { command: c }, cwd: feat }).decisao, "deny", `"${c}"`);
      // O controlo: o mesmo `cd` para o repo de feature deixa.
      eq(corre({ tool_input: { command: `cd {${feat},} && ${C}` }, cwd: feat }).decisao, "allow", "o cd para o repo de feature");
    } finally {
      rmSync(prot, { recursive: true, force: true });
      rmSync(feat, { recursive: true, force: true });
    }
  });

  // A mensagem diz cada verbo UMA vez: a leitura crua e a expandida dao a mesma invocacao com segmentos diferentes, e sem o
  // `Set` a razao dizia `git commit, commit` (o 2.o leitor do PR).
  test("chavetas no guard: a razao num branch protegido diz `git commit` uma vez, sem repetidos (#662)", () => {
    if (p === undefined) throw SALTA;
    const d = repo();
    try {
      const r = corre({ tool_input: { command: "git commit -m x {a,b}" }, cwd: d });
      eq(r.decisao, "deny", "a decisao");
      if (!r.razao.includes("`git commit` nao esta")) throw new Error(`a razao repete o verbo ou mudou: ${r.razao.slice(0, 160)}`);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  // OS TECTOS falham fechado (o 2.o leitor do PR): mais corpos citados distintos do que o `MAX_CORPOS`, ou mais niveis do que o
  // `MAX_ANINHADOS` — num branch de feature, sem git perigoso nenhum, negam. E o controlo: abaixo dos dois, deixa.
  test("chavetas no guard: os tectos do codigo citado NEGAM ao passar, e deixam abaixo (#662)", () => {
    const corpos = (n) => Array.from({ length: n }, (_, i) => `bash -c 'echo {a,${i}}'`).join("; ");
    const aninha = (n) => { let t = "echo {a,b}"; for (let i = 0; i < n; i++) t = `bash -c $'${t.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`; return t; };
    decide(corpos(300), "deny", "feature/x");
    decide(aninha(7), "deny", "feature/x");
    decide(corpos(20), "allow", "feature/x");
    decide(aninha(3), "allow", "feature/x");
  });

  // O EFEITO REAL: estas formas fazem mesmo o commit no bash — um caso negado aqui nao e um falso alarme.
  test("chavetas no guard: o bash faz mesmo o commit com estas formas; citado, nao (#662)", () => {
    const sem = spawnSync("bash", ["-c", "echo {a,b}"], { encoding: "utf8" });
    if (sem.status !== 0 || sem.stdout.trim() !== "a b") throw new Error("o bash desta maquina nao expande chavetas: o teste nao mede nada");
    const r = [];
    for (const c of ["{git,commit,-m,x}", "git {commit,-m,x}", `cat <<'EOF' | {bash,}\n${C}\nEOF`]) if (!commitaNoBash(c)) r.push(`"${curto(c)}" nao fez o commit`);
    if (commitaNoBash("'{git,commit,-m,x}'")) r.push("o controlo citado fez o commit");
    return r;
  });
}
