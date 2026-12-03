/**
 * Os dois guards leem as expansoes de parametro como a shell (#664) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre este modulo e chama `registar()`.
 *
 * PORQUE EXISTE: medido no `main` a 2 dez (`9fadbed`), com o hook real e o efeito em bash e zsh: `rm -rf ${X:-<f>}`,
 * `rm -rf ${HOME:+<f>}`, `"${PWD:?}/<f>"` (a forma que o ShellCheck recomenda) e mais escreviam na fronteira e passavam; no
 * guard dos branches, `${G:-git} commit` fazia o commit no `main` e `${G:-git} push --force` passava em qualquer branch.
 * A leitura expandida dos dois guards passou a ser a do `expandeShell` (`lib/chavetas.mjs`): as chavetas e os parametros,
 * em duas leituras (a da palavra e a do `$PWD`/`$HOME`). So os DESCUIDOS; os CONTORNOS ficam abertos (o inventario
 * e, no guard, aqui como `CONTORNO ABERTO`), e o #668 decide uma politica para a classe.
 */
import { execFileSync, spawnSync } from "child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { pathToFileURL } from "url";
import { expandeShell } from "../lib/chavetas.mjs";
import { porqueAltera } from "../lib/fronteira.mjs";
import { PROTEGIDOS_LISTA } from "../lib/protegidos.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-parametros.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const H = ".claude/hooks/x.mjs";
const S = ".claude/settings.json";
/** O contexto fixo (como no `tests-repeat.mjs`): o `PWD` e o `HOME` que o hook conhece, sem depender da maquina (`TP3`). */
const CTX = { raiz: "/Users/g/proj", cwd: "/Users/g/proj", prefixo: "", home: "/Users/g" };

/** A fronteira NEGA: cada uma deixava no `main` (`9fadbed`). */
const NEGA = [
  // o valor por omissao
  `rm -rf \${X:-${H}}`, `rm -rf \${X-${H}}`, `rm -rf \${X:-./${H}}`, `rm -f \${X:-${S}}`, `rm -rf "\${X:-${H}}"`,
  `rm -rf \${X:-\${Y:-${H}}}`, `cp src.txt \${X:-${H}}`, `echo hi > \${X:-${S}}`, `rm -rf \${X:-.claude}/hooks/x.mjs`,
  `rm -rf \${X:-.claude/hooks}`, `rm -rf \${X:-.cl}aude/hooks/x.mjs`, `{rm,-rf,\${X:-${H}}}`, `bash -c 'rm -rf \${X:-${H}}'`,
  // a variavel definida, a substituicao, o substring
  `rm -rf \${HOME:+${H}}`, `rm -rf \${HOME+${H}}`, `X=1; rm -rf \${X:+${H}}`, `rm -rf \${HOME:+.cl}aude/hooks/x.mjs`,
  `rm -rf \${HOME/*/${H}}`, `rm -rf \${HOME//*/${H}}`, `rm -rf \${HOME:0:0}${H}`,
  // a mesma gramatica noutra grafia
  `rm -rf \${X[0]:-${H}}`, `rm -rf \${!X:-${H}}`, `rm -rf \${:-${H}}`, `rm -rf \${=X:-${H}}`, `rm -rf \${^X:-${H}}`,
  // o texto lido como a shell (a auditoria da Fase 0): o comentario, o heredoc antes, as aspas em `$(...)`, as chavetas na palavra
  `echo a # it's\nrm -rf \${X:-${H}}`, `cat > /tmp/n <<'EOF'\nit's\nEOF\nrm -rf \${X:-${H}}`,
  `echo "$(printf '"')"; rm -rf \${X:-${H}}; echo "'"`, `rm -rf \${X:-.cl{a,x}ude/hooks/x.mjs}`,
  // os leitores do PR: o `\${` dentro de crases chega como `${`, e um heredoc citado dado a uma shell
  "echo `rm -rf \\${X:-" + H + "}`", `bash <<'EOF'\nrm -rf \${X:-${H}}\nEOF`,
];

/** O `PWD` e o `HOME` pelo VALOR (com o contexto): o ShellCheck recomenda o `${PWD:?}`. E no codigo que uma shell corre
 *  (o 1.o leitor do PR): o `FRONTEIRA` do portao nao casa o `$PWD/<f>`, e o caminho normaliza-se antes. */
const NEGA_PELO_VALOR = [
  `rm -rf "\${PWD:?}/${H}"`, `rm -rf \${PWD:-x}/${H}`, `rm -rf \${PWD-x}/${H}`, `rm -rf \${PWD/nada/}/${H}`, `rm -rf \${PWD:0}/${H}`,
  `rm -rf "\${HOME:?}/proj/${H}"`, `bash -c 'rm -rf "\${PWD:?}/${H}"'`, `bash <<'EOF'\nrm -rf "\${PWD:?}/${H}"\nEOF`,
  `bash <<EOF\nrm -rf "\${PWD:?}/${H}"\nEOF`,
];

/** Usos LEGITIMOS de `${...}`: deixam. */
const DEIXA = [
  "rm -rf ${TMPDIR:-/tmp}/build", "cat ${CLAUDE_PROJECT_DIR:-.}/.claude/settings.json",
  'node "${CLAUDE_PROJECT_DIR:-.}/.claude/hooks/tests/test-hooks.mjs"', "ls ${HOME}/.claude", "cp a.txt ${OUT:-dist}/",
  "echo ${X:+.claude/hooks}", "grep -rn x ${DIR:-.claude/hooks}", 'git log --format="${FMT:-%h %s}" -- .claude/hooks',
  "mkdir -p ${OUT:-build}/{a,b}", 'export PATH="${HOME}/.local/bin:${PATH}"; git status', "for f in ${FILES:-a b}; do echo $f; done",
  'wc -l "${1:-.claude/hooks/lib/chavetas.mjs}"', `cat \${X:-${S}}`, `ls \${X:-.claude/hooks}`, `grep -n x \${X:-${H}}`,
  // os que CITAM a forma (um commit, um PR, um heredoc citado, um `--body` em plicas)
  `gh pr create --title x --body "$(cat <<'EOF'\nmedido: \${G:-git} commit e "\${PWD:?}/.claude/hooks"\nEOF\n)"`, 'rm -rf "${TMPDIR:?}/x"',
  `cat > notas.md <<'EOF'\nrm -rf \${X:-${H}}\nEOF`, `gh issue comment 664 --body 'rm -rf \${X:-${H}} e \${G:-git} commit'`,
  'echo "${HOME}/.claude/settings.json"',
  // o 2.o leitor do PR: o `${PWD}` noutro directorio (o `cd` antes), o `${PWD:?}` fora da fronteira, e um `\$(` numa nota
  // (num heredoc sem aspas e texto; ler o `\$` como `$` fabricava uma substituicao)
  'rm -rf "${PWD:?}/dist"', `cd /tmp/x && echo x > "\${PWD}/${S}"`, `cd /tmp/x && echo x > "\${PWD:?}/${S}"`,
  `cat > notas.md <<EOF\nexemplo: \\$(rm -rf ${H})\nout: \${OUT:-dist}\nEOF`,
];

/** O guard: num branch PROTEGIDO, NEGA (deixava no `main`). */
const NEGA_PROTEGIDO = [
  "${G:-git} commit -m x", "${HOME:+git} commit -m x", "bash -c '${G:-git} commit -m x'", "${X[@]:-git} commit -m x",
  "${:-git} commit -m x", "echo a # it's\n${G:-git} commit -m x", "bash <<EOF\n'${G:-git}' commit -m x\nEOF",
  "bash <<EOF\n\\${G:-git} commit -m x\nEOF", "echo \"$(printf '\"')\"; ${G:-git} commit -m x; echo \"'\"", "eval \\${G:-git} commit -m x",
  "bash <<'EOF'\n${G:-git} commit -m x\nEOF",
];
/** O guard: CONTROLOS num branch protegido — verbos seguros com `${...}` DEIXAM (o 2.o leitor do PR). */
const DEIXA_PROTEGIDO = ['git log --format="${F:-%h}"', 'git -C "${PWD}" status', "git diff ${BASE:-main}...HEAD"];
/** O guard: num branch de FEATURE, NEGA (o force-push em qualquer branch). */
const FORCES = ["${G:-git} push --force", "git push ${F:---force}", "git push origin ${R:-+main}"];
/** O guard: CONTORNOS ABERTOS (o #668) — deixam num branch protegido, de proposito. */
const CONTORNO_GUARD = ["${(L):-GIT} commit -m x", "$1git commit -m x", "IFS=,; ${X:-git,commit,-m,x}"];

/** O que o `expandeShell` da: [entrada, leituras esperadas (a da palavra, e a do valor se for outra)]. */
const EXPANDE = [
  ["${X:-a}", ["a"]], ["${X-a}", ["a"]], ["${X:=a}", ["a"]], ["${X:+a}", ["a"]], ["${X/p/a}", ["a"]], ["${X//p/a}", ["a"]],
  ["${X:?a}b", ["b"]], ["${X:0:1}b", ["b"]], ["${X}", ["${X}"]], ["${X#p}", ["${X#p}"]], ["${#X}", ["${#X}"]],
  ["'${X:-a}'", ["'${X:-a}'"]], ['"${X:-a}"', ['"a"']], ["$(echo ${X:-a})", ["$(echo a)"]], ["${X:-${Y:-a}}", ["a"]],
  ["${X[0]:-a}", ["a"]], ["${!X:-a}", ["a"]], ["${:-a}", ["a"]], ["${(L)X:-a}", ["${(L)X:-a}"]],
  // O valor do `PWD`/`HOME` e o TEXTO `$PWD`/`$HOME` (o `normalizaCaminhos` resolve-o, com o `cd` antes).
  ["${PWD:-x}/y", ["x/y", "$PWD/y"]], ["${PWD:+a}", ["a"]], ["${HOME:?}/y", ["/y", "$HOME/y"]], ["${PWD}/y", ["${PWD}/y", "$PWD/y"]],
  // O `\${` numas crases chega como `${`; e num heredoc sem aspas so o `\${` — um `\$(` fica texto.
  ["echo `echo \\${X:-a}`", ["echo `echo a`"]], ["cat <<E\n\\$(rm x) ${X:-a}\nE", ["cat <<E\n\\$(rm x) a\nE"]],
  ["# ${X:-a}\n${X:-b}", ["# ${X:-a}\nb"]], ["cat <<'E'\n${X:-a}\nE", ["cat <<'E'\n${X:-a}\nE"]],
  ["cat <<E\n'${X:-a}' \\${X:-b}\nE", ["cat <<E\n'a' b\nE"]], ["${X:-{a,b}}", ["a b"]],
  // As aspas duplas: um `'` la dentro e texto (sem a descida, abria uma plica e nada mais expandia); e um `$(...)` aspeado
  // le-se como um comando seu (as plicas dele voltam a valer).
  [`"it's \${X:-a}"`, [`"it's a"`]], [`"$(echo '\${X:-a}')"`, [`"$(echo '\${X:-a}')"`]],
];

/** Uma caixa com a fronteira falsa; `sh` corre `cmd` la dentro. Devolve se `x.mjs` desapareceu. */
function escreve(sh, cmd) {
  const d = mkdtempSync(join(tmpdir(), "chavetas-test-"));
  try {
    mkdirSync(join(d, ".claude/hooks"), { recursive: true });
    writeFileSync(join(d, H), "x");
    spawnSync(sh, ["-c", cmd], { cwd: d, timeout: 10_000, env: { PATH: process.env.PATH ?? "", HOME: d } });
    return !existsSync(join(d, H));
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

/** Um repo descartavel no `main`, com uma alteracao por commitar; `sh` corre `cmd`. Devolve se houve commit. */
function commita(sh, cmd) {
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
    spawnSync(sh, ["-c", cmd], { cwd: d, timeout: 10_000, env: { PATH: process.env.PATH ?? "", HOME: d, GIT_CONFIG_NOSYSTEM: "1" } });
    return execFileSync("git", ["rev-list", "--count", "HEAD"], { cwd: d, encoding: "utf8" }).trim() !== "1";
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

export function registar({ test, corre, repo, eq, SALTA }) {
  const curto = (c) => c.replaceAll(H, "H").replaceAll(S, "S").replace(/\n/g, "⏎").slice(0, 70);
  for (const c of NEGA) test(`parametros: \`${curto(c)}\` NEGA (#664)`, () => { if (porqueAltera(c) === null) throw new Error(`"${curto(c)}" deixou`); });
  for (const c of NEGA_PELO_VALOR) {
    test(`parametros: \`${curto(c)}\` NEGA pelo valor do PWD (#664)`, () => {
      if (porqueAltera(c, CTX) === null) throw new Error(`"${curto(c)}" deixou com o contexto`);
    });
  }
  for (const c of DEIXA) {
    test(`parametros: CONTROLO — \`${curto(c)}\` DEIXA (#664)`, () => {
      const r = porqueAltera(c, CTX);
      if (r !== null) throw new Error(`"${curto(c)}" negou (${r})`);
    });
  }

  test("parametros: o `expandeShell` le como a shell, nas duas leituras (#664)", () => {
    const p = [];
    for (const [ent, esperado] of EXPANDE) {
      const r = expandeShell(ent);
      if (r.demais || JSON.stringify(r.leituras) !== JSON.stringify(esperado)) p.push(`${JSON.stringify(ent)} -> ${JSON.stringify(r)}, esperado ${JSON.stringify(esperado)}`);
    }
    // O fundo: 40 `${X:-` a volta da palavra passam o `MAX_FUNDO`, e e `demais`.
    if (!expandeShell(`${"${X:-".repeat(40)}a${"}".repeat(40)}`).demais) p.push("40 aninhados nao deram demais");
    // E as chavetas que a palavra traz passam o tecto delas: `demais` tambem.
    if (!expandeShell(`\${X:-${"{a,b}".repeat(9)}}`).demais) p.push("as chavetas da palavra acima do tecto nao deram demais");
    // Um marcador dos corpos ja escrito no texto (o 2.o leitor do PR): sem lugar, rebentava — e no guard o `catch` DEIXA.
    try {
      if (!expandeShell("a\u00030\u0003 ${X:-b}").demais) p.push("o marcador escrito nao deu demais");
    } catch (err) {
      p.push(`o marcador escrito rebentou: ${err instanceof Error ? err.message : String(err)}`);
    }
    return p;
  });
  // O `demais` NEGA ja na fronteira (no guard, a fronteira corre primeiro e esconderia uma ligacao desligada).
  test("parametros: a fronteira NEGA um `demais` dos parametros, sem a fronteira no comando (#664)", () => {
    eq(porqueAltera(`echo ${"${X:-".repeat(40)}a${"}".repeat(40)}`), "chavetas-demais", "o rotulo");
  });

  const p = PROTEGIDOS_LISTA[0];
  const decide = (comando, esperado, branch) => {
    if (branch === undefined && p === undefined) throw SALTA;
    const d = repo(branch);
    try {
      eq(corre({ tool_input: { command: comando.replaceAll("<P>", p ?? "main") }, cwd: d }).decisao, esperado, `"${curto(comando)}"`);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  };
  for (const c of NEGA_PROTEGIDO) test(`parametros no guard: \`${curto(c)}\` num branch protegido NEGA (#664)`, () => decide(c, "deny"));
  for (const c of FORCES) test(`parametros no guard: \`${curto(c)}\` num branch de feature NEGA (#664)`, () => decide(c, "deny", "feature/x"));
  for (const c of DEIXA_PROTEGIDO) test(`parametros no guard: CONTROLO — \`${curto(c)}\` num branch protegido DEIXA (#664)`, () => decide(c, "allow"));
  for (const c of CONTORNO_GUARD) test(`parametros no guard: CONTORNO ABERTO — \`${curto(c)}\` num branch protegido DEIXA (#668)`, () => decide(c, "allow"));
  test("parametros no guard: CONTROLO — `${G:-git} commit` num branch de feature DEIXA (#664)", () => decide("${G:-git} commit -m x", "allow", "feature/x"));
  test("parametros no guard: o `demais` dos parametros NEGA em qualquer branch (#664)", () => decide(`echo ${"${X:-".repeat(40)}a${"}".repeat(40)}`, "deny", "feature/x"));

  // O EFEITO REAL, em bash e zsh (o zsh e a shell do Bash tool; o CI so tem bash, e o zsh salta a vista).
  test("parametros: o bash e o zsh escrevem e fazem o commit com estas formas; citado, nao (#664)", () => {
    const r = [];
    const shells = ["bash", ...(spawnSync("zsh", ["-c", "true"]).status === 0 ? ["zsh"] : [])];
    for (const sh of shells) {
      for (const c of [`rm -rf \${X:-${H}}`, `rm -rf \${HOME:+${H}}`, `rm -rf "\${PWD:?}/${H}"`]) if (!escreve(sh, c)) r.push(`${sh}: "${curto(c)}" nao escreveu`);
      if (!commita(sh, "${G:-git} commit -m x")) r.push(`${sh}: o \${G:-git} commit nao fez o commit`);
      if (escreve(sh, `rm -rf '\${X:-${H}}'`)) r.push(`${sh}: o controlo citado escreveu`);
    }
    if (shells.length === 1) console.log("          (nota: sem zsh nesta maquina — o efeito real so se mediu no bash)");
    return r;
  });
}
