/**
 * O guard dos branches segue um `cd` DENTRO do codigo que uma shell corre (#666) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre este modulo e chama `registar()`.
 *
 * PORQUE EXISTE: medido no `main` a 6 dez (`d7db84b`), com o hook real, a partir de um clone num branch de feature: um
 * `cd <clone no main> && git commit` dentro de `bash -c '...'`, `eval`, `su -c`, `sg`, `flock -c`, `script -c`, `watch`,
 * `env -S`, de um heredoc dado ao `bash` (tambem `cat <<EOF | bash`), aninhado ou com `pushd`, fazia o commit no protegido:
 * o `diretorios()` so lia os `cd` do comando de topo. Agora le tambem os corpos que uma shell corre (o `corposQueCorrem` de
 * `lib/corpos-opacos.mjs`, e os `corposExecutaveis` do `separa`), so os EM POSICAO de comando, com o stdin herdado.
 *
 * Cada NEGA afirma a RAZAO do branch do clone (`... e um branch protegido (<clone>)`): sem isso, um tecto ou o prazo do
 * hook tambem davam `deny` (a auditoria da Fase 0, TP1).
 */
import { rmSync } from "fs";
import { pathToFileURL } from "url";
import { PROTEGIDOS_LISTA } from "../lib/protegidos.mjs";
import { corposQueCorrem, MAX_ANINHADOS, MAX_CORPOS } from "../lib/corpos-opacos.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-guard-cd-corpos.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const C = "git commit -m x";
/** A partir de um branch de feature, NEGAM pelo branch de `<R>` (um clone no protegido): cada uma deixava no `main`. */
const NEGA = [
  `bash -c 'cd <R> && ${C}'`, `bash -c "cd <R> && ${C}"`, `sh -c 'cd <R>; ${C}'`, `zsh -c 'cd <R> && ${C}'`,
  `eval 'cd <R> && ${C}'`, `eval "cd <R> && ${C}"`, `su eu -c 'cd <R> && ${C}'`, `sudo sh -c 'cd <R> && ${C}'`,
  `sg staff -c 'cd <R> && ${C}'`, `flock /tmp/l -c 'cd <R> && ${C}'`, `script -q /dev/null -c 'cd <R> && ${C}'`,
  `watch -n1 'cd <R> && ${C}'`, `env -S 'sh -c "cd <R> && ${C}"'`,
  // os heredocs dados a uma shell (tambem a jusante do pipe, e numa cabeca que nao se le), e o stdin herdado:
  `bash <<'EOF'\ncd <R>\n${C}\nEOF`, `cat <<'EOF' | bash\ncd <R>\n${C}\nEOF`, `bash -s <<EOF\ncd <R> && ${C}\nEOF`,
  `$SHELL <<'EOF'\ncd <R>\n${C}\nEOF`, `sh -c bash <<'EOF'\ncd <R>\n${C}\nEOF`, `eval bash <<'EOF'\ncd <R>\n${C}\nEOF`,
  // o `pushd`, o aninhado, as aspas no caminho, a forma longa do `cat`, o push:
  `bash -c 'pushd <R> && ${C}'`, `bash -c "sh -c 'cd <R> && ${C}'"`, `bash -c 'cd "<R>" && ${C}'`,
  `bash -c "$(cat <<'EOF'\ncd <R> && ${C}\nEOF\n)"`, "bash -c 'cd <R> && git push origin main'",
  // o `if`/`while`/`!` antes do `cd`, no topo e num corpo (a auditoria):
  `if cd <R>; then ${C}; fi`, `bash -c 'if cd <R>; then ${C}; fi'`, `bash -c 'while cd <R>; do ${C}; break; done'`, `bash -c '! cd <R> || ${C}'`,
  // varias palavras-chave seguidas, o `time`, uma atribuicao, o `)` do `case`, o `-q` do zsh, a linha continuada (os leitores):
  `if ! cd <R>; then exit 1; fi; ${C}`, `while ! cd <R>; do :; done; ${C}`, `if true; then if cd <R>; then :; fi; fi; ${C}`,
  `bash -c 'if ! cd <R>; then exit 1; fi; ${C}'`, `time cd <R> && ${C}`, `X=1 cd <R> && ${C}`, `case a in *) cd <R>;; esac; ${C}`,
  `cd -q <R> && ${C}`, `cd -s <R> && ${C}`, `time -p cd <R> && ${C}`, `cd \\\n<R> && ${C}`,
  // as chavetas (#662) na shell que corre o corpo, e o `xargs` a correr uma shell:
  `{bash,-c} 'cd <R> && ${C}'`, `{bash,-s} <<'EOF'\ncd <R>\n${C}\nEOF`, `bash {-c,} 'cd <R> && ${C}'`,
  `echo | xargs bash -c 'cd <R> && ${C}'`, `echo a | xargs -I{} sh -c 'cd <R> && ${C}'`,
];

/** A partir de um branch de feature, DEIXAM. */
const DEIXA = [
  `bash -c 'cd <F> && ${C}'`, "bash -c 'cd <R> && git status'", `bash <<'EOF'\ncd <R>\ngit log --oneline\nEOF`,
  // o alcance: um corpo fora de uma posicao de comando nao corre (`echo sh -c ...`, `echo env -S ...`)
  `echo sh -c 'cd <R> && git status' >> notas && git commit -am x`, `echo env -S 'sh -c "cd <R>"' && ${C}`,
  // os textos que CITAM a forma, para o `git`:
  `git commit -m "bash -c 'cd <R> && git commit'"`, `git commit -F - <<'EOF'\nbash -c 'cd <R> && git commit'\nEOF`,
  // as palavras antes do `cd` so contam depois de um separador (o 3.o leitor): uma mensagem que as diga nao manda o guard a `<R>`
  `git commit -m "fix if cd <R> fails"`, `git commit -m "see X=1 cd <R>"`, `git commit -m "use time -p cd <R>"`,
];

/** NEGA A MAIS, dito: (1) a uniao nao tem escopo de subshell (como `(cd <R> && git fetch) && git commit` ja nega no `main`);
 *  (2) um corpo que ja se varria a mais nas invocacoes (`sh -c 'git commit -F -' <<EOF`) tambem se le para o `cd`; (3) um
 *  `if cd` depois de um `;` dentro de uma mensagem — o `-m "x; cd <R>"` ja nega no `main`, pelo mesmo separador; (4) com o
 *  `xargs` a correr, todos os corpos do comando contam, mesmo o de um `echo` que ele corre; (5) o heredoc de um `cat` cujo
 *  titulo diga uma palavra de shell conta como executavel (o `ehShell` do `separa`; o 1.o leitor). */
const NEGA_A_MAIS = [
  `bash -c 'cd <R> && git fetch' && ${C}`, `sh -c 'git commit -F -' <<'EOF'\ncd <R>\nEOF`, `git commit -m "x; if cd <R>"`,
  `echo a | xargs echo sh -c 'cd <R>' && ${C}`, `${C} && gh pr create --title "le corpos do bash" --body "$(cat <<'EOF'\ncd <R>\nEOF\n)"`,
];

export function registar({ test, corre, repo, eq, SALTA }) {
  const curto = (c) => c.replace(/\n/g, "⏎").slice(0, 70);
  /** Corre `comando` a partir de um clone num branch de feature, com `<R>` um clone no protegido e `<F>` o proprio. */
  const deFeature = (comando) => {
    if (PROTEGIDOS_LISTA[0] === undefined) throw SALTA;
    const R = repo();
    const F = repo("feature/x");
    try {
      return { R, r: corre({ tool_input: { command: comando.replaceAll("<R>", R).replaceAll("<F>", F) }, cwd: F }) };
    } finally {
      rmSync(R, { recursive: true, force: true });
      rmSync(F, { recursive: true, force: true });
    }
  };
  const negaPeloR = (comando) => {
    const { R, r } = deFeature(comando);
    eq(r.decisao, "deny", `"${curto(comando)}"`);
    if (!r.razao.includes(`e um branch protegido (${R})`)) throw new Error(`negou por outra razao: ${r.razao.slice(0, 160)}`);
  };

  for (const c of NEGA) test(`cd nos corpos: \`${curto(c)}\` de uma feature NEGA pelo branch do clone (#666)`, () => negaPeloR(c));
  for (const c of DEIXA) test(`cd nos corpos: CONTROLO — \`${curto(c)}\` de uma feature DEIXA (#666)`, () => eq(deFeature(c).r.decisao, "allow", `"${curto(c)}"`));
  for (const c of NEGA_A_MAIS) test(`cd nos corpos: NEGA A MAIS, dito — \`${curto(c)}\` (#666)`, () => negaPeloR(c));

  // OS TECTOS falham fechado, so com um git perigoso: mais corpos do que o `MAX_CORPOS`, ou mais niveis do que o `MAX_ANINHADOS`.
  test("cd nos corpos: os tectos NEGAM com um git perigoso, e deixam abaixo ou sem ele (#666)", () => {
    const corpos = (n) => Array.from({ length: n }, (_, i) => `bash -c 'echo ${i}'`).join("; ");
    const aninha = (n) => { let t = "echo a"; for (let i = 0; i < n; i++) t = `bash -c $'${t.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`; return t; };
    for (const c of [`${corpos(MAX_CORPOS + 10)}; ${C}`, `${aninha(MAX_ANINHADOS + 2)}; ${C}`]) {
      const { r } = deFeature(c);
      eq(r.decisao, "deny", `o tecto: "${curto(c)}"`);
      if (!r.razao.includes("demais para verificar o directorio")) throw new Error(`negou por outra razao: ${r.razao.slice(0, 160)}`);
    }
    for (const c of [`${corpos(20)}; ${C}`, corpos(MAX_CORPOS + 10)]) eq(deFeature(c).r.decisao, "allow", `abaixo: "${curto(c)}"`);
  });

  // NO LIMITE (o 1.o leitor): `MAX_ANINHADOS` niveis leem-se, mais um nega. O orcamento e UM para o comando: metade no topo e
  // metade num heredoc a jusante de um pipe passa o tecto; e o corpo do `bash <<EOF`, que vem do comando e dos executaveis,
  // conta uma vez (sem isso, `MAX_CORPOS / 2 + 10` corpos la dentro negavam).
  test("cd nos corpos: os tectos no limite, o orcamento partilhado no guard, e o heredoc contado uma vez (#666)", () => {
    const corpos = (n, sep = "; ") => Array.from({ length: n }, (_, i) => `bash -c 'echo ${i}'`).join(sep);
    const aninha = (n) => { let t = `cd <R>`; for (let i = 0; i < n; i++) t = `bash -c $'${t.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`; return t; };
    negaPeloR(`${aninha(MAX_ANINHADOS)}; ${C}`);
    const metade = Math.ceil(MAX_CORPOS * 0.6);
    for (const c of [`${aninha(MAX_ANINHADOS + 1)}; ${C}`, `${corpos(metade)}; cat <<'EOF' | bash\n${corpos(metade, "\n")}\nEOF\n${C}`]) {
      const { r } = deFeature(c);
      eq(r.decisao, "deny", `o tecto: "${curto(c)}"`);
      if (!r.razao.includes("demais para verificar o directorio")) throw new Error(`negou por outra razao: ${r.razao.slice(0, 160)}`);
    }
    for (const c of [`${corpos(metade)}; ${C}`, `bash <<'EOF'\n${corpos(MAX_CORPOS / 2 + 10, "\n")}\nEOF\n${C}`]) eq(deFeature(c).r.decisao, "allow", `abaixo: "${curto(c)}"`);
  });

  // O `corposQueCorrem` diretamente: so os em posicao, o stdin herdado, a recursao e o orcamento partilhado.
  test("cd nos corpos: o corposQueCorrem le os corpos em posicao, recursivamente, com o stdin herdado e um orcamento (#666)", () => {
    eq(JSON.stringify(corposQueCorrem("bash -c \"sh -c 'cd /a'\"").textos), JSON.stringify(["sh -c 'cd /a'", "cd /a"]), "aninhado");
    eq(JSON.stringify(corposQueCorrem("echo sh -c 'cd /a'").textos), "[]", "fora de uma posicao");
    eq(JSON.stringify(corposQueCorrem("sh -c bash <<'EOF'\ncd /a\nEOF").textos), JSON.stringify(["bash", "cd /a"]), "o stdin herdado");
    const orcamento = { resta: 1 };
    eq(corposQueCorrem("bash -c 'a'; bash -c 'b'", { orcamento }).demais, true, "o orcamento partilhado");
    eq(corposQueCorrem(`bash -c "bash -c 'a'; bash -c 'b'"`, { orcamento: { resta: 2 } }).demais, true, "o orcamento partilhado entre niveis");
    eq(corposQueCorrem(`bash -c "bash -c 'a'; bash -c 'b'"`, { orcamento: { resta: 3 } }).demais, false, "o orcamento no limite");
    eq(JSON.stringify(corposQueCorrem("echo | xargs sh -c 'cd /a'").textos), JSON.stringify(["cd /a"]), "o xargs a correr uma shell");
  });
}
