/**
 * A fronteira le o `sg`, o `flock -c`, o `script -c`, o `watch` e o stdin do `sg`/`script` (#607, PR 1b) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre este modulo e chama `registar()`.
 *
 * PORQUE EXISTE: medido no `main` a 29 nov (`7fc7e6c`): `sg staff -c 'rm -rf <fronteira>'`, `flock /tmp/l -c '...'`,
 * `script -q -c '...'`, `watch -n 1 '...'`, `echo '...' | sg staff`, `| script -q /dev/null` e `| flock /tmp/l -c 'true;
 * bash'` davam `null` — a fronteira deixava. Os quatro correm parte dos argumentos numa shell, cada um pela sua regra
 * (`lib/shell-por-argumento.mjs`, o `corpoDe`), e o codigo de shell e opaco, como o do `sh -c`.
 *
 * Cada grupo tem as formas que SO o seu ramo apanha: o `inlineDe` (a fronteira so citada, no proprio comando) e o
 * `recebeDe` (a forma `fora()` do #600: a fronteira a vista NOUTRO comando, e o wrapper nao a cita). Todas davam `null` no
 * `main`, salvo as marcadas.
 *
 * NEGA A MAIS, dito (a politica do `sh -c`): com a fronteira so citada num comando, um `watch <comando>` ou um
 * `sg <grupo> <comando>` noutro comando nega, como um `sh -c '...'` negava. E depois de um executor, o nome em QUALQUER
 * argumento (`echo 'ver <fronteira>'; flock /tmp/l grep -rn watch src`; o 2.o leitor) — os `NEGA_A_MAIS`. O `script` le as
 * opcoes em qualquer posicao (o util-linux nao tem `+`): `script -q /tmp/log wc -c f` ve o `-c` do `wc`.
 */
import { pathToFileURL } from "url";
import { porqueAltera } from "../lib/fronteira.mjs";
import { SHELL_POR_ARGUMENTO } from "../lib/fronteira-dados.mjs";
import { corpoDe } from "../lib/shell-por-argumento.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-fronteira-shell-argumento.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const F = ".claude/hooks/x.mjs";
const R = `rm -rf ${F}`;
/** A fronteira a vista noutro comando: so o `recebeDe` ve o wrapper a ponta do pipe (o precedente do #600). */
const fora = (v) => `cat ${F}; cat /tmp/s | ${v}`;
/** A fronteira so citada noutro comando: o `negaInline(qualquer)` le o wrapper — um controlo assim TOCA o ramo novo. Com
 *  mais texto nas aspas: um caminho SOZINHO entre plicas (`echo 'F'`) le-se como a vista, e o controlo nunca chegava ao ramo
 *  (MEDIDO: `echo 'F'; sh -c ls` da `wrapper-opaco`, `echo 'ver F'; sh -c ls` da `citado-mas-executado`). */
const citado = (v) => `echo 'ver ${F}'; ${v}`;

/** O codigo de shell no proprio comando (o `inlineDe`). */
const NEGA = [
  // O `sg`: depois do `-` e do grupo (e de um `--`), o comando, com ou sem `-c`.
  `sg staff -c '${R}'`, `sg - staff -c '${R}'`, `sg staff '${R}'`, `sg -- staff '${R}'`, `/usr/bin/sg staff -c '${R}'`, `sg staff -c 'echo x > ${F}'`,
  // O `flock`: o `-c` so logo a seguir ao lock, ou como opcao antes dele; `-w`/`-E` levam valor (separado ou colado).
  `flock /tmp/l -c '${R}'`, `flock -w 5 /tmp/l -c '${R}'`, `flock -E 3 /tmp/l -c '${R}'`, `flock -w5 /tmp/l -c '${R}'`, `flock /tmp/l --command '${R}'`,
  `flock /tmp/l --command='${R}'`, `flock /tmp/l -c 'sed -i s/a/b/ ${F}'`, `flock /tmp/l sg staff -c '${R}'`,
  // As longas por PREFIXO (`getopt_long`), e o valor obrigatorio que comeca por `-` (o 1.o leitor).
  `flock --w 5 /tmp/l -c '${R}'`, `flock --tim 5 /tmp/l -c '${R}'`, `flock --fd 3 /tmp/l -c '${R}'`,
  // O `script`: o `-c` (ou um grupo com `c`, ou colado) antes do 1.o posicional.
  `script -q -c '${R}'`, `script -qc '${R}' /dev/null`, `script -c '${R}' /tmp/log`, `script --command '${R}'`, `script --command='${R}'`, `script -c'${R}'`,
  // O util-linux le as opcoes em qualquer posicao; o `--c` e o `--command`; o `-O` leva sempre o valor; o `-t` sem valor.
  `script /dev/null -c '${R}'`, `script --c '${R}' /dev/null`, `script -O -- -c '${R}'`, `script -t -c '${R}'`,
  // O `watch`: tudo desde o 1.o posicional, em `sh -c`; as opcoes so antes dele (`watch echo -x` nao e o `-x`), e o `-d` nao
  // leva a palavra seguinte.
  `watch '${R}'`, `watch -n 1 '${R}'`, `watch -n1 '${R}'`, `watch -d '${R}'`, `watch -d=permanent '${R}'`, `watch echo 'a; ${R}'`, `watch echo -x 'a; ${R}'`,
  `watch -- '${R}'`, `watch sg staff -c '${R}'`,
  // O `-d` leva o resto do grupo (`-dx`: nao ha `-x`), e o `-s` leva sempre o valor. (Um `--e` ambiguo, o `getopt` recusa-o.)
  `watch -dx '${R}'`, `watch -d=x '${R}'`, `watch -s -x '${R}'`,
  // Depois de um executor.
  `caffeinate watch '${R}'`, `caffeinate sg staff '${R}'`,
  // O stdin e o heredoc dados a um `sg <grupo>` ou a um `script` sem comando, com a fronteira no texto que recebem.
  `echo '${R}' | sg staff`, `echo '${R}' | script`, `echo '${R}' | script -q /dev/null`, `script -q /dev/null <<EOF\n${R}\nEOF`, `sg staff <<EOF\n${R}\nEOF`,
];
/** O stdin, SO pelo `recebeDe` (a forma `fora()`). */
const NEGA_FORA = ["sg staff", "sg - staff", "script", "script -q /dev/null", "script -q", "script /dev/null -q", "script -t -p", "flock /tmp/l -c 'true; bash'",
  "script -q -c 'true;bash' /dev/null", "caffeinate sg staff", "flock /tmp/l script -q /dev/null", "flock -w 5 /tmp/l --command=bash"];
/** Ja negava no `main` (o piso, `RECEBE_CODIGO`): prende-se. */
const JA_NEGAVA_FORA = ["flock /tmp/l -c bash"];
/** CONTROLOS no ramo novo (a fronteira so citada noutro comando): sem codigo de shell, ficam como hoje — `null`. */
const DEIXA_CITADO = ["flock /tmp/l grep -c x README.md", "flock -w 5 /tmp/l make", "flock /tmp/l make", "script -q /tmp/log wc -l README.md",
  "watch -x ls", "watch -tx ls -c", "watch --exec ls -c", "watch --ex ls -c", "sg staff", "script -q /tmp/log", "flock /tmp/l node x.js",
  // O `flock` nao tem `-c` ANTES do ficheiro: recusa a opcao e nao corre nada.
  "flock -c 'ls' /tmp/l"];
/** NEGA A MAIS, dito (deixavam no `main`), com a fronteira so citada noutro comando: o `watch <comando>` (a politica do
 *  `sh -c`); depois de um executor, o nome em qualquer argumento (o 2.o leitor); e o `-c` de um comando depois do ficheiro
 *  do `script` (o util-linux le-o como opcao). **A ficar a deixar e boa noticia**, se nao abrir nenhum dos `NEGA`. */
const NEGA_A_MAIS = ["watch -n 1 git status", "flock /tmp/l grep -rn watch src", "npx vitest run -t watch src", "script -q /tmp/log wc -c f"].map(citado);
/** CONTROLOS: o nome numa palavra que nao e posicao de comando (o `watch`/`sg` ficam FORA do `qualquer`). */
const DEIXA_SEM_POSICAO = [`grep -rn watch '.claude/hooks/'`, `git log -S watch -- '.claude/hooks'`, `grep -w sg -r x '.claude/hooks'`,
  `grep -rn 'script -c' '.claude/hooks/'`];
/** CONTROLOS do stdin: com um comando que nao le o stdin numa shell. */
const DEIXA_FORA = ["script -q /tmp/log wc -l", "flock /tmp/l grep x", "flock /tmp/l -c 'grep x'", "sg staff -c 'grep x'", "script -p /tmp/log"];
/** Um exemplo por nome da lista: um nome novo em `SHELL_POR_ARGUMENTO` sem regra no `corpoDe` fica sem exemplo, e VERMELHO. */
const EXEMPLO = { sg: "g x", flock: "l -c x", script: "-c x", watch: "x" };

export function registar({ test }) {
  const nega = (c) => { if (porqueAltera(c) === null) throw new Error(`"${c}": devia negar, deixou`); };
  const deixa = (c) => { const r = porqueAltera(c); if (r !== null) throw new Error(`"${c}": devia deixar, negou (${r})`); };
  const curto = (c) => c.replace(F, "F").replace(/\n/g, "⏎").slice(0, 70);

  for (const c of NEGA) test(`shell por argumento: \`${curto(c)}\` NEGA (#607)`, () => nega(c));
  for (const v of NEGA_FORA) test(`shell por argumento: \`cat F; cat /tmp/s | ${v}\` NEGA (#607)`, () => nega(fora(v)));
  for (const v of JA_NEGAVA_FORA) test(`shell por argumento: \`cat F; cat /tmp/s | ${v}\` CONTINUA a negar (#607)`, () => nega(fora(v)));
  for (const v of DEIXA_CITADO) test(`shell por argumento: CONTROLO — \`echo 'F'; ${v}\` DEIXA (#607)`, () => deixa(citado(v)));
  for (const c of NEGA_A_MAIS) test(`shell por argumento: NEGA A MAIS, dito — \`${curto(c)}\` (#607)`, () => nega(c));
  for (const c of DEIXA_SEM_POSICAO) test(`shell por argumento: CONTROLO — \`${curto(c)}\` DEIXA (#607)`, () => deixa(c));
  for (const v of DEIXA_FORA) test(`shell por argumento: CONTROLO — \`cat F; cat /tmp/s | ${v}\` DEIXA (#607)`, () => deixa(fora(v)));
  // A fronteira A VISTA atras de um `flock`/`script` ja negava (`verbo-nao-e-leitura`): nao pode baixar para `null`.
  test("shell por argumento: `flock /tmp/l cat F` e `script -q /tmp/log wc -c F` CONTINUAM a negar (#607)", () => {
    nega(`flock /tmp/l cat ${F}`);
    nega(`script -q /tmp/log wc -c ${F}`);
  });

  test("shell por argumento: cada nome de `SHELL_POR_ARGUMENTO` tem regra no `corpoDe` (uma so fonte, #607)", () => {
    const p = [];
    for (const nome of SHELL_POR_ARGUMENTO) {
      const ex = EXEMPLO[nome];
      if (ex === undefined) { p.push(`${nome}: sem exemplo neste teste (e sem regra provada no corpoDe)`); continue; }
      const c = corpoDe(nome, ex.split(" ").map((texto) => ({ texto })));
      if (c.comandos[0] !== "x") p.push(`${nome} ${ex}: comandos ${JSON.stringify(c.comandos)}, esperado ["x"]`);
    }
    return p;
  });
  // As regras do `corpoDe` que o veredicto sozinho nao separa: o que se le como CODIGO, e quando abre uma shell no stdin.
  test("shell por argumento: o `corpoDe` le o comando e o stdin pela regra de cada um (#607)", () => {
    const p = [];
    const w = (s) => (s === "" ? [] : s.split(" ").map((texto) => ({ texto })));
    for (const [nome, args, comandos, semComando] of [
      ["sg", "staff", [], true], ["sg", "- staff", [], true], ["sg", "-- staff", [], true], ["sg", "staff -c ls", ["ls"], false], ["sg", "", [], false],
      ["flock", "/tmp/l grep -c x", [], false], ["flock", "-w 5 /tmp/l -c ls", ["ls"], false], ["flock", "/tmp/l --command=ls", ["ls"], false],
      ["script", "", [], true], ["script", "-q /dev/null", [], true], ["script", "-q /tmp/log wc", [], false], ["script", "-p /tmp/log", [], false],
      ["script", "-t 0 /tmp/log", [], true], ["script", "/tmp/log -c ls", ["ls"], false], ["script", "-t -p", [], true],
      ["flock", "--w 5 /tmp/l -c ls", ["ls"], false], ["watch", "-- -x a", ["-x a"], false], ["watch", "-dx ls", ["ls"], false],
      ["watch", "-d ls", ["ls"], false], ["watch", "-x ls -c", [], false], ["watch", "--exec ls -c", [], false], ["watch", "echo -x a", ["echo -x a"], false], ["watch", "-n 1", [], false],
    ]) {
      const c = corpoDe(nome, w(args));
      if (JSON.stringify(c.comandos) !== JSON.stringify(comandos) || c.semComando !== semComando) {
        p.push(`${nome} ${args}: ${JSON.stringify(c)}, esperado ${JSON.stringify({ comandos, semComando })}`);
      }
    }
    return p;
  });
}
