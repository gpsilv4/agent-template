/**
 * O `sg`, o `flock` e uma cabeca que nao se le (`$SHELL`, `$(...)`) no guard do branch (#607, PR 1a) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre este modulo e chama `registar()`.
 *
 * PORQUE EXISTE: medido no `main` a 28 nov (`3bb72de`): num branch protegido, `sg wheel -c 'git commit'`, `flock /tmp/l -c
 * 'git commit'`, `flock -x /tmp/l git commit` e `$SHELL -c 'git commit'` passavam, e o force-push atras deles em qualquer
 * branch. A causa (`lib/invocacoes-git.mjs`): o ciclo das `invocacoes` parava no 1.o token que nao era git, wrapper, flag,
 * valor de flag ou numero — o grupo do `sg`, o ficheiro de lock do `flock`, o `$SHELL` — e o segmento saia sem invocacao.
 * Os testes de antes nao o viam: todos tinham um `;` dentro das aspas, e o segmento partido mostrava um `git` a vista.
 *
 * LIMITE escrito (decidido na Fase 0): `/usr/bin/$X -c ...` e `$GIT commit` continuam a passar; e, dos leitores, um heredoc
 * dado a um nome entre aspas (`"sg" g <<EOF`) ou a um `script` atras de um wrapper (`sudo script <<EOF`; os `CONTORNOS_ABERTOS`).
 * O heredoc dado a um `script` SEM comando, na cabeca, fechou no PR 1b.
 *
 * NEGA A MAIS, dito (os leitores): um `git` como argumento atras de uma cabeca `$X` (`$GREP -r git src`); no `flock`, uma
 * flag sem valor seguida de `<lock> <cmd> git ...` (`flock -n l echo git commit`); um `;` citado num argumento de um `flock`
 * sem `-c` ou atras de um `$X` como valor de flag (`sudo -u $USER echo "a; git push --force"`); `$EDITOR <<EOF` com git no corpo.
 */
import { rmSync } from "fs";
import { pathToFileURL } from "url";
import { invocacoes } from "../lib/invocacoes-git.mjs";
import { PROTEGIDOS_LISTA } from "../lib/protegidos.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-wrappers-shell.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const FORCE = "git push --force origin <P>";

/** Num branch PROTEGIDO, NEGA: todas passavam no `main` (`3bb72de`), salvo as marcadas. */
const NEGA_PROTEGIDO = [
  // O `sg`: o grupo e um posicional (depois do `-` opcional), e o comando corre numa shell, com ou sem `-c`.
  "sg wheel -c 'git commit -m x'", "sg - staff -c 'git commit -m x'", "sg staff 'git commit -m x'", "/usr/bin/sg wheel -c 'git commit -m x'",
  "sudo sg wheel -c 'git commit -m x'",
  // O `flock`: o ficheiro de lock e um posicional, depois das flags e dos valores delas (`-w`/`-E` levam valor).
  "flock /tmp/l -c 'git commit -m x'", "flock -w 5 /tmp/l -c 'git commit -m x'", "flock -E 3 /tmp/l -c 'git commit -m x'",
  "flock -x /tmp/l git commit -m x", "flock -n -w 5 /tmp/l git commit -m x", "flock /tmp/l git commit -m x",
  "flock --command 'git commit -m x' /tmp/l", "flock /tmp/l sg staff -c 'git commit -m x'",
  // Uma cabeca que nao se le: o que corre nao se ve, logo e opaca.
  "$SHELL -c 'git commit -m x'", '"$SHELL" -c "git commit -m x"',
  "$(command -v bash) -c 'git commit -m x'", "`command -v bash` -c 'git commit -m x'", "repeat 1+1 $SHELL -c 'git commit -m x'",
  "env $SHELL -c 'git commit -m x'", "$X git commit -m x",
  // Atras de uma cabeca opaca, o `--version` ja nao e inspecao pura (como atras de um `sh -c`): no `main` deixava (o 1.o leitor).
  "$SHELL -c 'git --version'",
  // O `script` do macOS (`script [ficheiro [comando]]`): o ficheiro e um posicional, como o lock do `flock` (o 2.o leitor).
  "script /dev/null git commit -m x", "script /tmp/log git commit -m x",
  // Um `$X` na posicao de VALOR de uma flag ou de uma atribuicao: as duas leituras (`AMBOS`). Passavam no `main` (os dois leitores).
  "sudo -E $SHELL -c 'git status && git commit -m x'", "env A=1 $SHELL -c 'git status && git commit -m x'",
  // Ja negavam (o segmento partia): prendem-se.
  "${SHELL} -c 'git commit -m x'", "$SHELL -c 'git --version; git commit -m x'",
];

/** O force-push e negado em QUALQUER branch: num branch de feature. Passavam no `main`, salvo os marcados. */
const FORCES = [
  `sg wheel -c '${FORCE}'`, `sg - staff -c '${FORCE}'`, `flock /tmp/l -c '${FORCE}'`, `flock -w 5 /tmp/l -c '${FORCE}'`,
  `flock -x /tmp/l ${FORCE}`, `$SHELL -c '${FORCE}'`, `$(command -v bash) -c '${FORCE}'`, `repeat 1+1 $SHELL -c '${FORCE}'`,
  // O heredoc dado a um `sg <grupo>` sem comando: o `sg` abre uma shell que le o stdin.
  `sg staff <<EOF\n${FORCE}\nEOF`, `sg - staff <<'EOF'\n${FORCE}\nEOF`,
  // ... e a uma cabeca que nao se le (o 1.o leitor; passavam no `main`).
  `$SHELL <<EOF\n${FORCE}\nEOF`, `cat <<EOF | $SHELL\n${FORCE}\nEOF`, `X=1 $SHELL <<EOF\n${FORCE}\nEOF`,
  `script /tmp/log ${FORCE}`, `X=1 $SHELL -c 'cd r && ${FORCE}'`, `env -i $SHELL -c 'git status && ${FORCE}'`,
  // A REGRESSAO que o 1.o leitor achou (negava no `main`): um `sg`/`flock` na posicao de valor partia o `;` citado do git
  // seguinte, e o `--force` saia do segmento. Com as duas leituras, o inteiro continua a ver-se. E o `sh` (ja aberto no `main`).
  `sudo -u sg git push -o "a;b" --force origin <P>`, `env -C /var/lock/flock git push -o "a;b" --force origin <P>`,
  `sudo -u sh git push -o "a;b" --force origin <P>`,
  // PR 1b: o heredoc dado a um `script` SEM comando (abre uma shell que le o stdin; medido no macOS). Passavam no `main`.
  `script -q /dev/null <<EOF\n${FORCE}\nEOF`, `script <<EOF\n${FORCE}\nEOF`, `cat <<EOF | script -q /dev/null\n${FORCE}\nEOF`,
  `X=1 /usr/bin/script -q <<EOF\n${FORCE}\nEOF`,
  // A jusante, com redireccoes e mais comandos na linha (o 2.o leitor: liam-se como argumentos, e o `script` tinha "comando").
  `cat <<EOF | script -q /dev/null 2>/dev/null\n${FORCE}\nEOF`, `cat <<EOF | script -q /dev/null 2> /tmp/e\n${FORCE}\nEOF`,
  `cat <<EOF | script -q /dev/null | tee log\n${FORCE}\nEOF`, `cat <<EOF | script -q /dev/null; echo ok\n${FORCE}\nEOF`,
  // #704 (A1, o `/audit` da v0.64.1): a cabeca de um heredoc lia-se por um regex que so via o `$` no inicio — com chavetas,
  // aspas, um wrapper antes ou uma atribuicao com espacos, o corpo nao se varria (passavam). O `$(command -v bash)` e o pipe
  // `| ${SHELL}` ja negavam por outro caminho (a shell no preambulo, o regex do pipe): prendem-se, com a troca do regex.
  `\${SHELL} <<EOF\n${FORCE}\nEOF`, `"$SHELL" <<EOF\n${FORCE}\nEOF`, `sudo $SHELL <<EOF\n${FORCE}\nEOF`, `sudo -E $SHELL <<EOF\n${FORCE}\nEOF`,
  `$(command -v bash) <<EOF\n${FORCE}\nEOF`, `X="a b" \${SHELL} <<EOF\n${FORCE}\nEOF`, `cat <<EOF | tee log | \${SHELL}\n${FORCE}\nEOF`,
];
/** PR 1b, CONTROLOS no ramo do `script` (num branch de feature, com o force-push no corpo): o `script` COM comando, e o nome
 *  como argumento, nao abrem shell nenhuma — o corpo e texto. Pelo nome numa lista, negavam (a auditoria da Fase 0). */
const DEIXA_FEATURE = [`script -q /tmp/log cat <<EOF\n${FORCE}\nEOF`, `cat docs/script <<EOF\n${FORCE}\nEOF`, `npm run script <<EOF\n${FORCE}\nEOF`,
  `script -p /tmp/log <<EOF\n${FORCE}\nEOF`,
  // #704: a expansao como ARGUMENTO, e nao a cabeca, nao faz do corpo codigo.
  `cat \${F} <<EOF\n${FORCE}\nEOF`, `cat <<EOF | tee \${LOG}\n${FORCE}\nEOF`, `cat "$(pwd)/x" <<EOF\n${FORCE}\nEOF`];

/** Num branch PROTEGIDO, DEIXA: um verbo seguro atras deles, e uma cabeca opaca sem git. Hoje ja deixam — tem de continuar. */
const DEIXA_PROTEGIDO = [
  "sg staff -c 'git status'", "flock /tmp/l git status", "flock -x /tmp/l -c 'git log -1'", "$SHELL -c 'git status'",
  "watch -n 1 git status", '"$EDITOR" notes.txt', "$EDITOR -w notes.txt", "sudo -u $USER git status", "flock /tmp/l make",
  "echo sg wheel -c git commit", 'grep -r "flock /tmp/l git commit" docs',
];

/** CONTORNOS ABERTOS (o limite da Fase 0, e um do 2.o leitor): ja passavam no `main`. **A ficar VERMELHO e BOA NOTICIA**:
 *  alguem os fechou. O nome entre aspas antes de um heredoc e herdado do `su` (le-lo sem aspas reabria o falso positivo do
 *  #600, o `gh pr create --title "... su -c ..." <<EOF`). O `script` sem comando fechou no PR 1b, so na cabeca do comando:
 *  atras de um wrapper (`sudo script <<EOF`) fica aberto. */
const CONTORNOS_ABERTOS = ["/usr/bin/$X -c 'git commit -m x'", "$GIT commit -m x"];
const CONTORNOS_ABERTOS_FEATURE = [`"sg" staff <<EOF\n${FORCE}\nEOF`, `sudo script -q /dev/null <<EOF\n${FORCE}\nEOF`];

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

  for (const c of NEGA_PROTEGIDO) test(`sg/flock/$X: \`${curto(c)}\` num branch protegido NEGA (#607)`, () => decide(c, "deny"));
  for (const c of FORCES) test(`sg/flock/$X: \`${curto(c)}\` num branch de feature NEGA (#607)`, () => decide(c, "deny", "feature/x"));
  for (const c of DEIXA_PROTEGIDO) test(`sg/flock/$X: CONTROLO — \`${c}\` num branch protegido DEIXA (#607)`, () => decide(c, "allow"));
  for (const c of DEIXA_FEATURE) test(`sg/flock/$X: CONTROLO — \`${curto(c)}\` num branch de feature DEIXA (#607)`, () => decide(c, "allow", "feature/x"));
  test("sg/flock/$X: CONTROLO — `sg wheel -c 'git commit'` num branch de feature DEIXA (#607)", () => decide("sg wheel -c 'git commit -m x'", "allow", "feature/x"));
  for (const c of CONTORNOS_ABERTOS) test(`sg/flock/$X: CONTORNO ABERTO — \`${c}\` num branch protegido DEIXA (#607)`, () => decide(c, "allow"));
  for (const c of CONTORNOS_ABERTOS_FEATURE) test(`sg/flock/$X: CONTORNO ABERTO — \`${curto(c)}\` num branch de feature DEIXA (#607)`, () => decide(c, "allow", "feature/x"));

  // O ficheiro de lock e o grupo sao CONSUMIDOS, e nao lidos como o verbo: o verbo e o do git, e a invocacao vem opaca.
  test("sg/flock/$X: o verbo e o do git, e a invocacao e opaca (#607)", () => {
    const p2 = [];
    for (const [c, verbo] of [["flock -w 5 /tmp/l -c 'git commit -m x'", "commit"], ["sg - staff -c 'git log'", "log"], ["$SHELL -c 'git push'", "push"],
      ["flock -x /tmp/l git status", "status"]]) {
      const inv = invocacoes(c)[0];
      if (inv?.verbo !== verbo) p2.push(`${c}: verbo ${JSON.stringify(inv?.verbo)}, esperado ${verbo}`);
      if (inv && !inv.viaWrapperOpaco) p2.push(`${c}: a invocacao nao veio opaca`);
    }
    return p2;
  });
  // O valor de uma flag do `sudo`/`env` continua a ser o valor (o ramo novo vem DEPOIS dele): o `$USER` nao e uma cabeca.
  test("sg/flock/$X: `sudo -u $USER git commit` continua a ler o git a vista, sem o marcar opaco (#607)", () => {
    const inv = invocacoes("sudo -u $USER git commit -m x")[0];
    return inv?.verbo === "commit" && !inv.viaWrapperOpaco ? [] : [`deu ${JSON.stringify(inv)}`];
  });
}
