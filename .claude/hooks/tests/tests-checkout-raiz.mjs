/**
 * Um `git checkout`/`git restore` de um pathspec que cobre a fronteira sem a nomear (#711) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre este modulo e chama `registar()`.
 *
 * PORQUE EXISTE: medido no `main` a 28 dez (`c05193f`), as formas do `NEGA` antes do bloco "os leitores" passavam (todas
 * menos a magia desconhecida, uma negacao a mais assumida, reescreviam o `.claude/settings.json` de um repo descartavel); os
 * leitores do 1.o rascunho mediram mais 33 e 6 falsos alarmes (no `DEIXA`), e os da 2.a leitura mais 8 (o bloco "a 2.a
 * leitura", medidos no git a 29 dez). Cada NEGA afirma o ROTULO (TP1): um tecto ou um erro tambem negavam.
 * O efeito mede-se no git real (o ultimo teste): as formas negadas reescrevem a fronteira, e os controlos nao. O `ABERTO` e o
 * que fica de fora de proposito (o cabecalho da lib diz porque); um caso dele a ficar vermelho e boa noticia.
 */
import { spawnSync } from "child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { pathToFileURL } from "url";
import { DESCONHECIDA, invocacao, lePathspec, palavras, pathspecs, soDoIndice, tocaAFronteira } from "../lib/checkout-raiz.mjs";
import { porqueAltera, razaoDe } from "../lib/fronteira.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-checkout-raiz.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const ROTULO = "checkout-da-raiz";
/** O `env` vazio: um `CDPATH` ou um `GIT_ICASE_PATHSPECS` da maquina nao muda o veredicto. */
const CTX = { raiz: "/Users/g/proj", cwd: "/Users/g/proj", prefixo: "", home: "/Users/g", env: {} };
const SUB = { ...CTX, cwd: "/Users/g/proj/src", prefixo: "src" };

/** As medidas na raiz: todas reescreviam a fronteira, e passavam. */
const NEGA = [
  // As do issue, e as outras grafias da raiz.
  `git checkout tpl -- .`, `git checkout tpl -- ./`, `git checkout tpl .`, `git restore --source=tpl .`, `git restore -s tpl -W .`,
  `git checkout tpl -- :/`, `git checkout tpl -- ':(top)'`, `git checkout tpl -- "$PWD"`, `git checkout tpl -- /Users/g/proj`,
  `git checkout tpl -- . src`, `git checkout tpl -- src/..`,
  // Os globs (o pathspec do git casa atraves de `/`) e as so-exclusoes (o pathspec implicito e o topo).
  `git checkout tpl -- '*'`, `git checkout tpl -- '*.json'`, `git checkout tpl -- '.*'`, `git checkout tpl -- ':/*'`,
  `git checkout tpl -- ':!x'`, `git checkout tpl ':!x'`,
  // As opcoes: forcar, sem sobreposicao, o `--source` agrupado, separado e abreviado, e o `--staged` com a arvore.
  `git checkout -f tpl -- .`, `git checkout --no-overlay tpl -- .`, `git restore -stpl .`, `git restore --source tpl :/`,
  `git restore --sou=tpl .`, `git restore --source=tpl --staged --worktree .`, `git restore --staged --wor --source=tpl .`,
  `git restore -SW --source=tpl .`,
  // Sem ref: o indice por cima de uma alteracao local (`git checkout . src` tambem: sem `--`, o `.` e do indice).
  `git checkout -- .`, `git checkout .`, `git restore .`, `git checkout --theirs -- .`, `git checkout . src`, `git checkout ./ src`,
  `git checkout :/ src`, `git checkout '*' src`,
  // Os wrappers, as globais, a raiz escrita por um comando, a continuacao, a redireccao.
  `sudo git checkout tpl -- .`, `env X=1 git restore -s tpl .`, `command git checkout tpl -- .`, `/usr/bin/git checkout tpl .`,
  `git -c core.x=1 checkout tpl -- .`, `git --no-pager restore --source=tpl .`, `git checkout tpl -- "$(pwd)"`,
  `git checkout tpl -- "$(git rev-parse --show-toplevel)"`, `git restore \\\n --source=tpl .`, `git checkout tpl -- . 2>/dev/null && ls`,
  `cd src && git checkout tpl -- ..`, `git checkout tpl -- ":(top,glob)**/*.json"`,
  // Uma magia que a lib nao conhece nega.
  `git checkout tpl -- ':(nova)x'`,
  // Os leitores do 1.o rascunho (medidos: reescreviam e passavam). As aspas, a home, a palavra vazia, o `..` dentro do glob.
  `git checkout tpl -- "$PWD/./"`, `git checkout tpl -- "$PWD//"`, `git restore --source=tpl "$PWD/src/.."`, `git checkout tpl -- "$HOME/proj"`,
  `git -C "$HOME/proj" checkout tpl -- .`, `cd "$HOME/proj" && git restore --source=tpl .`, `git -C "" checkout tpl -- .`,
  `git --namespace "" checkout tpl -- .`, `git checkout tpl -- 'src/*/../..'`, `git checkout tpl -- src/*/../..`,
  // As magias escritas de outra maneira, e um atributo.
  `git checkout tpl -- ':(attr:!a !b)'`, `git checkout tpl -- $':(top)'`, `git checkout tpl -- :\\(top\\)`, `git checkout tpl -- :\\/`,
  `git checkout tpl -- ':(icase).CLAUDE/settings.json'`, `git checkout tpl -- '\\.claude/settings.json'`,
  // As posicoes que a leitura do #705 nao via, e a redireccao colada.
  `sleep 0 & git checkout tpl -- .`, `while git checkout tpl -- .; do break; done`, `eval git checkout tpl -- .`,
  `f(){ git checkout tpl -- .; }; f`, `case x in x) git checkout tpl -- .;; esac`, `git checkout tpl -- .>/dev/null`,
  `git restore --source=tpl .>&2`,
  // O verbo e a palavra escritos de outra maneira.
  `git che''ckout tpl -- .`, `git check\\out tpl -- .`, `git checkout tpl -- \\.`, `git checkout tpl -- $'.'`, `git checkout tpl -- ~+`,
  `=git checkout tpl -- .`, `cd /tmp && git -C /Users/g/proj checkout tpl -- .`,
  // Eram ABERTO no 1.o rascunho, e a leitura que falha fechada nega: a variavel, o `cd -`, o `bash -c`, o `xargs`, o ficheiro.
  `git checkout tpl -- "$D"`, `cd /tmp && cd - && git checkout tpl -- :/`, `bash -c 'git checkout tpl -- .'`,
  `echo . | xargs git checkout tpl --`, `git restore --source=tpl --pathspec-from-file=f`, `git checkout tpl -- {.,src}`,
  // O directorio que deixa de ser certo: um `cd` que falha, um `cd` num ramo, ou em segundo plano.
  `cd nao-existe; git checkout tpl -- .`, `if false; then cd src; fi; git checkout tpl -- .`, `cd src && true & git checkout tpl -- .`,
  // Cada peca da leitura com o seu caso: o `icase` global, a exclusao longa, a barra e as classes no glob, o `**` da magia
  // `glob`, o `?` que atravessa `/`, e o directorio desconhecido (o `$PWD`, o absoluto, o `..` a mais, um `-C` numa variavel).
  `git --icase-pathspecs checkout tpl -- .CLAUDE`, `git checkout tpl -- ':(exclude)x'`, `git checkout tpl -- '\\.cl*'`,
  `git checkout tpl -- ':(glob)**/*.mjs'`, `git checkout tpl -- '.claude?settings.json'`, `git checkout tpl -- '.githook[s]/*'`,
  `git checkout tpl -- '.githook[!x]/*'`, `eval git checkout tpl -- "$PWD"`, `eval git checkout tpl -- /Users/g/proj`,
  `eval git checkout tpl -- ..`, `git -C "$X" checkout tpl -- .`, `git -C "$(git rev-parse --show-toplevel)" checkout tpl -- .`,
  // A 2.a leitura: a ref com chavetas (o leitor das invocacoes partia nelas), um `cd` que nao corre antes de um `;`, o `icase`
  // do ambiente, o binario do verbo, a exclusao com barra (um glob: nao tira nada), as classes POSIX, e uma exclusao relativa
  // com o directorio desconhecido (o `src` nao existe nesta raiz falsa). O `cd` que nao corre esta no teste da raiz real.
  `git checkout tpl@{0} -- .`, `git checkout tpl^{commit} -- .`, `git restore --source=tpl@{0} .`, `git checkout stash@{0} -- .`,
  `GIT_ICASE_PATHSPECS=1 git checkout tpl -- .CLAUDE`,
  `export GIT_ICASE_PATHSPECS=1; git checkout tpl -- .CLAUDE`, `PATH="$(git --exec-path):$PATH" git-checkout tpl -- .`,
  `/usr/libexec/git-core/git-restore --source=tpl .`, `git checkout tpl -- . ':!\\.claude' ':!\\.githooks'`,
  `git checkout tpl -- '.[[:alpha:]]laude*'`, `git checkout tpl -- '.githook[![:digit:]]/*'`,
  `cd src && git checkout tpl -- . ':!*claude*' ':!*githooks*'`,
  // A 3.a leitura (medidas no git a 30 dez). O 1.o leitor: o glob e o `wildmatch` do git a letra, e o que nao se sabe (o
  // tecto, uma classe que aborta) nunca tira numa exclusao.
  `git checkout tpl -- . ':![[:alpha:]]*'`, `git checkout tpl -- . ':(exclude,glob)*[/]**'`, `git checkout tpl -- . ':![z-a]*'`,
  `git checkout tpl -- . ':!${"x".repeat(1000)}*${"y".repeat(24)}'`, `git checkout tpl -- . ':(exclude,glob)*e**' ':(exclude,glob)*s**'`,
  `git checkout tpl -- '*[n\\]]'`, `git checkout tpl -- '*[[:.]jso[n:]'`, `git checkout tpl -- ':(glob)*/***/settings*.json'`,
  `git checkout tpl -- ':(icase)*.[Z-z]son'`, `git checkout tpl -- . ':!.[c]laude' ':!.githook[s]'`,
  // O 2.o leitor: a continuacao a meio do verbo, os modos globais dos pathspecs, o `-p` sem pathspec, o binario numa
  // expansao, a outra arvore que e esta, e um nome relativo da fronteira com o directorio desconhecido.
  `git chec\\\nkout tpl -- .`, `g\\\nit checkout tpl -- .`, `git --noglob-pathspecs checkout tpl -- . ':!.cl*' ':!.git*'`,
  `git --glob-pathspecs checkout tpl -- . ':!.cl*' ':!.git*'`, `GIT_LITERAL_PATHSPECS=1 git restore --source=tpl . ':!.cl*' ':!.git*'`,
  `yes | git checkout -p tpl`, `yes | git restore -p -s tpl`, `git checkout --patch`, `G=git; $G checkout tpl -- .`,
  `"$(command -v git)" checkout tpl -- .`, `"$(git --exec-path)"/git-checkout tpl -- .`, `git --work-tree=. checkout tpl -- .`,
  `git --git-dir=.git checkout tpl -- .`, `GIT_WORK_TREE=. git checkout tpl -- .`, `cd .cl?ude && git checkout tpl -- hooks`,
  `cd .cl?ude && git checkout tpl -- settings.json`, `git checkout tpl -- "$PWD"/../pro?`, `chdir src && git checkout tpl -- ..`,
  `noglob cd src && git checkout tpl -- ..`, `command -p cd src && git checkout tpl -- ..`, `X=1 $G checkout tpl -- .`,
];

/** Em `src/`: o `..`, o topo, o `-C ..`, as so-exclusoes (o pathspec implicito e o TOPO; medido), e os wrappers de directorio. */
const NEGA_NO_SUB = [
  `git checkout tpl -- ..`, `git checkout tpl -- :/`, `git checkout tpl -- ':(top)'`, `git -C .. checkout tpl -- .`,
  `git restore --source=tpl ..`, `git checkout tpl -- '../*'`, `git checkout tpl -- ':!x'`, `git restore --source=tpl ':!x'`,
  `git checkout tpl -- ':!src'`, `git checkout tpl -- :'(top)'`, `env -C .. git checkout tpl -- .`,
  `bash -c 'cd .. && git checkout tpl -- .'`, `git checkout tpl -- "$(git rev-parse --show-cdup)"`,
  // O que corre texto que o hook nao segue (um `eval`, um `source`): o directorio deixa de ser o `cwd`.
  `eval cd ..; git checkout tpl -- .`, `source ./volta.sh && git checkout tpl -- .`,
  // O `cd` escrito com aspas tambem e um `cd`.
  `c''d .. && git checkout tpl -- .`, `"cd" .. && git checkout tpl -- .`,
];

/** Os controlos medidos: o indice so (`--staged`), uma pasta nomeada, o topo com um nome, outro directorio, e o texto. */
const DEIXA = [
  `git restore --staged .`, `git restore --staged --source=tpl .`, `git restore -S -s tpl .`, `git restore --staged --sou=tpl .`,
  `git restore -Sstpl .`, `git checkout -- src/x.ts`, `git checkout tpl -- src`, `git restore --source=tpl src`,
  `git checkout tpl -- :/src`, `git checkout tpl -- ':(top)src'`, `git checkout tpl -- 'src/*'`, `git -C src checkout tpl -- .`,
  `git checkout -b novo`, `git checkout tpl`, `git checkout -`, `git checkout tpl -- src docs`, `git restore --source=tpl src ':!src/x'`,
  `git log -- .`, `git diff tpl -- .`, `git add .`, `git grep -n checkout -- .`, `git commit -m "git restore . agora"`,
  `gh issue comment 1 --body-file - <<'EOF'\ngit checkout tpl -- .\nEOF`, `git commit -F - <<'EOF'\ngit restore --source=tpl .\nEOF`,
  `echo git checkout tpl -- .`, `git checkout -b x tpl`, `git -C /tmp/outro checkout tpl -- :/`, `git checkout tpl -- "src/a b.ts"`,
  // Os falsos alarmes do 1.o rascunho: um glob que nao casa a fronteira, uma palavra com espaco, e a ref `:/<texto>` (medido:
  // muda o HEAD, como `git checkout <branch>`).
  `git checkout -- '*.snap'`, `git checkout tpl -- 'package*.json'`, `git checkout tpl -- '*.ts'`, `git checkout ':/tpl.*'`,
  // Com a magia `glob`, o `*` nao atravessa `/` (medido: so repoe os ficheiros do topo). Estava no NEGA do 1.o rascunho.
  `git checkout tpl -- ":(top,glob)*"`,
  `git checkout tpl -- "src/a b.ts" ':!src/x'`, `git restore --source=tpl "src/a b.ts" ':!src/x'`,
  // A ref numa variavel, o indice a partir de um ficheiro, e um `sudo` noutro comando.
  `git checkout "$(git rev-parse --abbrev-ref HEAD)"`, `git restore --staged --pathspec-from-file=f`,
  `sudo -n true; git checkout tpl -- src`,
  // Os controlos da 2.a leitura: sem `icase`, `.CLAUDE` nao e a fronteira; a ref com chavetas e o binario com um nome; o
  // `{a,b}` continua a ser uma expansao (a ref nao o leva).
  `git checkout tpl -- .CLAUDE`, `git checkout stash@{0} -- src`, `git-checkout tpl -- src`, `git restore --source=tpl@{u} src`,
  `git checkout tpl@{0} -- src/{a,b}.ts`,
  // A raiz escrita por um comando com um nome, uma exclusao numa variavel, a magia `literal`, um caminho fora, e um `-C` com
  // nome a partir do directorio desconhecido.
  `git checkout tpl -- "$(git rev-parse --show-toplevel)/src"`, `git checkout tpl -- src ":!$X"`, `git checkout tpl -- ':(literal)*'`,
  `git checkout tpl -- ../outro`, `eval git -C src checkout tpl -- .`, `git --icase-pathspecs checkout tpl -- ../outro`,
  // Os controlos da 3.a leitura, medidos no git (nao reescrevem a fronteira): as exclusoes que a tiram toda, o modo global
  // sem nada a tirar, o `-p` com um nome, a letra `p` como valor (`-b p`, `-s p`), o binario numa expansao com um nome, e um
  // nome que nao e da fronteira com o directorio desconhecido.
  `git checkout tpl -- . ':!.*'`, `git checkout tpl -- . ':![.]*'`, `git checkout tpl -- . ':(exclude,glob).*/**'`,
  `git checkout tpl -- . ':![[:punct:]]*'`, `git checkout tpl -- . ':!.cl*' ':!.git*'`,
  `git --literal-pathspecs checkout tpl -- src`, `git checkout -p tpl -- src`, `git checkout -b p`, `git restore -s p src`,
  `G=git; $G checkout tpl -- src`, `$EDITOR checkout.md`, `git --work-tree=. checkout tpl -- src`, `cd nao-existe; git checkout tpl -- src`,
  // Um nome da fronteira so nega com o directorio desconhecido: a partir da raiz, ou absoluto, `hooks` nao e ela; e uma
  // expansao fora da cabeca nao e um binario.
  `git checkout tpl -- hooks`, `eval git checkout tpl -- /Users/g/proj/hooks`, `$P echo "$X" checkout tpl -- .`,
];
/** Em `src/`, e o que vem antes do `git` sem mudar o directorio (uma atribuicao, o `command`). */
const DEIXA_NO_SUB = [`git checkout tpl -- .`, `git restore --source=tpl .`, `git checkout -- .`, `git checkout tpl -- ':!x' src`,
  `X=1 git checkout tpl -- .`, `command git checkout tpl -- .`,
  // Sem `cd`, um separador torto nao muda o directorio: continua a ser o `cwd`.
  `git checkout tpl -- . | cat`];

/** Ficam de fora (o cabecalho do `lib/checkout-raiz.mjs`). */
const ABERTO = [
  ["um alias", `git co tpl -- .`], ["o verbo numa variavel", `git $V tpl -- .`],
  ["o verbo pelo stdin (#823)", `echo checkout tpl -- . | xargs git`],
  ["o verbo corrigido pelo `help.autocorrect` (#823)", `git -c help.autocorrect=immediate chekout tpl -- .`],
  ["o `.claude/agents/`, fora da lista (#789)", `git checkout tpl -- .claude/agents`], ["o `apply` (#824)", `git apply p.diff`],
  ["a ref sem `--` numa variavel", `git checkout "$X"`], ["um heredoc dado a uma shell", `bash <<'EOF'\ngit checkout tpl -- .\nEOF`],
  ["o `find -exec`", `find . -maxdepth 0 -exec git checkout tpl -- {} +`],
  ["o `checkout -f` sem pathspec", `git checkout -f`], ["o `switch -f`", `git switch -f main`], ["o `stash`", `git stash`],
  ["o `reset --hard`", `git reset --hard tpl`], ["o `merge`", `git merge tpl`], ["o `checkout-index`", `git checkout-index -a -f`],
  ["o `read-tree -u`", `git read-tree -u --reset tpl`],
];

/** Um repo numa caixa: o `.claude/settings.json` e outro no `tpl`, e ha uma alteracao local por commitar. O comando
 *  reescreveu a fronteira? E o efeito que o `NEGA` trava. O git isolado como no `gitIsolado` (#611): so o `PATH`. */
function reescreveNoGit(cmd, sub = "") {
  const d = mkdtempSync(join(tmpdir(), "checkout711-test-"));
  try {
    const env = { PATH: process.env.PATH ?? "", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" };
    const g = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd: d, env });
    const f = join(d, ".claude/settings.json");
    g("init", "-q", "-b", "main");
    mkdirSync(join(d, ".claude"), { recursive: true });
    mkdirSync(join(d, "src"), { recursive: true });
    writeFileSync(f, "{}");
    writeFileSync(join(d, "src/x.ts"), "a");
    g("add", "-A");
    g("commit", "-qm", "base");
    g("switch", "-qc", "tpl");
    writeFileSync(f, `{"novo":1}`);
    g("commit", "-qam", "tpl");
    g("switch", "-q", "main");
    writeFileSync(f, `{"local":1}`);
    spawnSync("bash", ["-c", cmd], { cwd: join(d, sub), timeout: 10_000, env });
    return readFileSync(f, "utf8") !== `{"local":1}`;
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

export function registar({ test }) {
  const rotulo = (c, r, ctx = CTX) => { const o = porqueAltera(c, ctx); if (o !== r) throw new Error(`"${c}": esperado ${r}, obtido ${o}`); };

  for (const c of NEGA) test(`checkout da raiz: \`${c}\` NEGA com \`${ROTULO}\` (#711)`, () => rotulo(c, ROTULO));
  for (const c of NEGA_NO_SUB) test(`checkout da raiz: em src/, \`${c}\` NEGA com \`${ROTULO}\` (#711)`, () => rotulo(c, ROTULO, SUB));
  // O alias numa `-c`: o valor julga-se como o comando que o git corre (#253), e esse e um `checkout` da raiz. Passava no `main`.
  test("checkout da raiz: `git -c alias.x=checkout x tpl -- .` NEGA com `git-que-executa` (#711)", () => rotulo(`git -c alias.x=checkout x tpl -- .`, "git-que-executa"));
  // O alias `!` corre na raiz da arvore, e nao no `cwd` da sessao (medido): em `src/`, o `.` dele e a raiz. O controlo: o
  // mesmo `.` escrito em `src/` deixa (no `DEIXA_NO_SUB`), e o alias com um nome tambem.
  test("checkout da raiz: em src/, um alias `!` com `.` NEGA com `git-que-executa`; com um nome, DEIXA (#711)", () => {
    rotulo(`git -c 'alias.x=!git checkout tpl -- .' x`, "git-que-executa", SUB);
    rotulo(`git -c 'alias.x=!git checkout tpl -- src' x`, null, SUB);
  });
  for (const c of DEIXA) test(`checkout da raiz: CONTROLO — \`${c}\` DEIXA (#711)`, () => rotulo(c, null));
  for (const c of DEIXA_NO_SUB) test(`checkout da raiz: CONTROLO em src/ — \`${c}\` DEIXA (#711)`, () => rotulo(c, null, SUB));
  for (const [nome, c] of ABERTO) {
    test(`checkout da raiz: ABERTO — ${nome} (\`${c}\`) passa, dito (#711)`, () => {
      const o = porqueAltera(c, CTX);
      if (o !== null) throw new Error(`"${c}" ja NAO passa (${o}) — se foi fechado de proposito, tirar do ABERTO`);
    });
  }

  test("checkout da raiz: as palavras, a invocacao, o pathspec e o `--staged` (#711)", () => {
    const p = [];
    const eq = (nome, o, e) => { if (JSON.stringify(o) !== JSON.stringify(e)) p.push(`${nome}: ${JSON.stringify(o)}, esperado ${JSON.stringify(e)}`); };
    const ts = (s) => palavras(s).map((w) => w.t ?? `<${w.sep}>`);
    const D = DESCONHECIDA;
    // As palavras como a shell: aspas, barras, `$'...'`, a palavra vazia, as reducoes, e o que fica desconhecido.
    eq("aspas e barras", ts(`che''ckout "a b" \\. $'\\x2e' ""`), ["checkout", "a b", ".", ".", ""]);
    eq("reducoes", ts(`"$PWD/x" \${HOME} ~ ~/a ~+ $__RAIZ__`), ["$PWD/x", "$HOME", "~", "~/a", "$PWD", "$__RAIZ__"]);
    eq("desconhecidas", ts(`"$D" a$PWD \${X:-.} ~- {.,src} $1`), [`${D}`, `${D}a`, `${D}`, `${D}`, `${D}{.,src}`, `${D}`]);
    eq("separadores e comentario", ts(`a;b && c # d e\nf`), ["a", "<;>", "b", "<&>", "<&>", "c", "<\n>", "f"]);
    eq("um $ literal e a string traduzida", ts(`a$ $"x"`), ["a$", "x"]);
    // O `$(...)` fecha como a shell, com o `)` citado la dentro (o hook troca-o antes por um opaco: so aqui se ve).
    eq("a substituicao com um ) citado", ts(`a$(echo ")")b`), [`${D}ab`]);
    eq("dentro das duplas", ts(`"a\\"b" "\`x\`" "a\\c" a\u0000opaco\u0000 "a\u0000" \`x\``), ["a\"b", `${D}`, "a\\c", `${D}aopaco`, `${D}a`, `${D}`]);
    // A invocacao: as globais com valor (a vazia tambem), os `-C` acumulados, o valor das opcoes, os operandos e o `--`.
    eq("globais", invocacao(["git", "-C", "a", "-C", "", "--namespace", "", "checkout", "x", "--", "."]),
      { verbo: "checkout", dirs: ["a", ""], opcoes: [], antes: ["x"], depois: ["."], duplo: true, icase: false, outra: false, semExc: false });
    eq("valores", invocacao(["git", "checkout", "-b", "novo", "--orp", "o", "-fB", "y", "z"]).antes, ["z"]);
    eq("restore", invocacao(["git", "restore", "-s", "tpl", "--so", "t2", "--pathspec-from-file", "f", "."]).opcoes,
      ["-stpl", "--so=t2", "--pathspec-from-file=f"]);
    eq("icase global", invocacao(["git", "--icase-pathspecs", "restore", "."]).icase, true);
    eq("outro verbo", invocacao(["git", "grep", "-n", "checkout", "--", "."]), null);
    // A outra arvore pode ser esta (`--work-tree=.`, medido): o directorio passa a desconhecido, e a invocacao le-se.
    eq("o --work-tree", invocacao(["git", "--work-tree=x", "checkout", "tpl", "--", "."]).outra, true);
    eq("o --git-dir", invocacao(["git", "--git-dir", "x", "checkout", "tpl", "--", "."]).outra, true);
    for (const m of ["--glob-pathspecs", "--noglob-pathspecs", "--literal-pathspecs"]) eq(m, invocacao(["git", m, "checkout", "."]).semExc, true);
    eq("sem modo", invocacao(["git", "--icase-pathspecs", "checkout", "."]).semExc, false);
    // Os conjuntos: o `checkout` sem `--` julga todos e todos menos a ref; a ref numa variavel nao e pathspec.
    eq("sem --", pathspecs({ verbo: "checkout", antes: ["t", "a"], depois: [], duplo: false }), [["t", "a"], ["a"]]);
    eq("ref desconhecida", pathspecs({ verbo: "checkout", antes: [`${D}`, "a"], depois: [], duplo: false }), [["a"]]);
    eq("com --", pathspecs({ verbo: "checkout", antes: ["t"], depois: ["a"], duplo: true }), [["a"]]);
    eq("restore sem ref", pathspecs({ verbo: "restore", antes: ["a"], depois: ["b"], duplo: true }), [["a", "b"]]);
    // O pathspec: a magia curta e a longa, as exclusoes, o atributo, a desconhecida, e a palavra que nao se le.
    eq(":/", lePathspec(":/"), { exclui: false, top: true, resto: "" });
    eq(":!x", lePathspec(":!x").exclui, true);
    eq(":^x", lePathspec(":^x").exclui, true);
    eq(":(top,glob)*", lePathspec(":(top,glob)*"), { exclui: false, top: true, literal: false, glob: true, icase: false, resto: "*" });
    eq(":(exclude)x", lePathspec(":(exclude)x").exclui, true);
    eq(":(nova)x", lePathspec(":(nova)x"), { tudo: true });
    eq(":(attr:a)", lePathspec(":(attr:a)"), { tudo: true });
    eq(":(exclude,attr:a)", lePathspec(":(exclude,attr:a)"), { exclui: true, nada: true });
    eq("desconhecida", lePathspec(`${D}x`), { tudo: true });
    eq("exclusao desconhecida", lePathspec(`${D}:!x`), { exclui: true, nada: true });
    // A fronteira: um positivo que case um ficheiro dela e nenhuma exclusao o tire. O glob atravessa `/`, e nao casa o pai.
    const F = [".claude/settings.json", ".claude/hooks/x.mjs", ".githooks/commit-msg"];
    for (const [specs, dir, e] of [[["."], "", true], [["*.ts"], "", false], [["*.json"], "", true], [["src/*"], "", false],
      [["*"], "src", false], [["../*"], "src", true], [[":/"], "src", true], [[":/src"], "", false], [["src"], "", false],
      [["src/.."], "", true], [["./"], "", true], [[".claud?"], "", false], [[".cl*"], "", true], [[":(glob)*"], "", false],
      [[":(glob)**/*.json"], "", true], [[":(icase).CLAUDE"], "", true], [[".", ":!.claude", ":!.githooks"], "", false],
      [[".", ":!.claude"], "", true], [[":!x"], "src", true], [[".githooks"], "", true], [["src", ":!src"], "", false],
      [["\\.githooks"], "", false], [["\\.githooks/*"], "", true], [[".", ":!\\.githooks", ":!.claude"], "", true],
      [["."], null, false], [[":/"], null, false],
      [["."], "\u0003", true], [[".."], "\u0003src", true], [["src"], "\u0003", false], [[`${D}`], "", true], [[".", `${D}:!x`], "", true],
      // O `**/` da magia `glob` casa zero pastas (`.githooks` na raiz); o `icase` so com ele; as classes POSIX pela classe
      // (o `[:alpha:]` casa o `s`, o `[:digit:]` nao); e, com o directorio desconhecido, so a exclusao do topo tira.
      [[":(glob)**/.githooks/*"], "", true], [[":(glob)**/.githooks/*"], "src", false], [[".CLAUDE"], "", false],
      [[".githook[[:alpha:]]/*"], "", true], [[".githook[![:digit:]]/*"], "", true], [[".githook[!s]/*"], "", false],
      [[".githook[[:digit:]]/*"], "", false],
      [[".", ":!.claude", ":!.githooks"], "\u0003", true], [[".", ":/!.claude", ":/!.githooks"], "\u0003", false],
      // Com a magia `glob`, o `?` nao atravessa `/`, e um `**` que nao e uma pasta inteira e um `*`; o `**` no fim e tudo
      // (o 1.o leitor). Sem ela, o `**/` pede uma pasta (o `*` atravessa, mas a barra fica).
      [[":(glob).claude?settings.json"], "", false], [["**/.claude/settings.json"], "", false], [[":(glob).claude/**"], "", true],
      // O que nao se sabe nunca tira (uma classe que aborta), e um glob que sai da raiz pode ser ela (a shell expande-o).
      [[".", ":![z-a]*"], "", true], [[".", ":![[:alpha:]]*"], "", true], [["../pro?"], "", true], [["../outro"], "", false],
      // Os controlos medidos que nomeiam a fronteira (o comando inteiro nega pela `git-que-escreve`, antes desta regra).
      [[".", ":(exclude,icase).CLAUDE", ":!.githooks"], "", false],
      [[".", ":(exclude,glob)**/*.json", ":!.claude/hooks", ":!.githooks"], "", false],
      // Com o directorio desconhecido, um nome da fronteira (o fim de um caminho dela) nega, e um nome qualquer nao.
      [["hooks"], "\u0003", true], [["x.mjs"], "\u0003", true], [["hooks/nada.ts"], "\u0003", false],
      // Cada peca do glob com o seu caso (os pares do `glob-git.mjs`): o citado nao baixa no `icase`, o `*` sozinho antes de
      // `/` nao e uma pasta, o `/**/` casa zero pastas, o `**\/` tambem e uma pasta, a classe POSIX desconhecida aborta, o `^`
      // nega, a gama, a gama e o `[:upper:]` com `icase` (a maiuscula), o literal baixa, a classe nao casa `/` com a magia, e
      // o que nao se le (fora do ASCII, acima do tecto) casa num positivo.
      [[":(icase,glob).\\Claude/settings.json"], "", false], [[":(icase,glob).\\claude/settings.json"], "", true],
      [[":(glob)*/.githooks/*"], "", false], [[":(glob).claude/**/settings.json"], "", true], [[":(glob)**\\/.githooks/*"], "", true],
      [[".", ":![[:nada:]]*"], "", true], [[".githook[^x]/*"], "", true], [[".githook[r-t]/*"], "", true],
      [[":(icase)*.[A-Z]son"], "", true], [[":(icase)*.[[:upper:]]son"], "", true], [[":(icase).CLAUDE/*"], "", true],
      [[":(glob).claude[/]settings.json"], "", false], [["*ç*"], "", true], [[`*${"x".repeat(1100)}`], "", true]]) {
      eq(`toca ${specs.join(" ")} em ${JSON.stringify(dir)}`, tocaAFronteira(specs, dir, CTX, F), e);
    }
    // O `**` no fim, com a magia, e tudo o que esta dentro (so com ficheiros fundos: o `settings.json` casa uma estrela).
    eq("o ** no fim", tocaAFronteira([":(glob).claude/**"], "", CTX, [".claude/hooks/x.mjs"]), true);
    // Um modo global dos pathspecs: nenhuma exclusao tira (medido: `':!.cl*'` com `--glob-pathspecs` nao tira nada).
    eq("modo global", tocaAFronteira([".", ":!.cl*", ":!.git*"], "", CTX, F, false, true), true);
    eq("sem modo global", tocaAFronteira([".", ":!.cl*", ":!.git*"], "", CTX, F, false, false), false);
    // O `--staged`: so com todas as opcoes na lista fechada.
    for (const [opcoes, e] of [[["--staged"], true], [["-S", "-stpl"], true], [["--sta", "--so=t"], true], [["-Sq"], true],
      [["--staged", "--pathspec-from-file=f"], true], [["--staged", "--wor"], false], [["-SW"], false],
      [["--staged", "--no-staged"], false], [["--source=t"], false], [["-S", "-p"], false]]) {
      eq(`staged ${opcoes.join(" ")}`, soDoIndice({ verbo: "restore", opcoes }), e);
    }
    eq("checkout nunca e so do indice", soDoIndice({ verbo: "checkout", opcoes: ["--staged"] }), false);
    return p;
  });

  // Numa raiz REAL: o `cd` de uma linha recta segue-se (so o que existe e nao e um symlink), e a lista da fronteira le o disco.
  test("checkout da raiz: numa raiz real, o `cd` certo, o symlink, e os ficheiros da fronteira lidos do disco (#711)", () => {
    const caixa = realpathSync(mkdtempSync(join(tmpdir(), "checkout711-test-")));
    const r = join(caixa, "raiz");
    try {
      // Uma pasta chamada `-` (o `cd -` volta atras, e nao entra nela) e um symlink para a raiz (dentro e ao lado).
      // E uma `src/+1` (o `pushd +1` roda a pilha, e nao entra nela), e um symlink fundo que leva a `src/` (depois de um
      // `cd -P`, o `..` e o pai FISICO: a raiz).
      for (const d of ["src/-", "src/+1", "src/fundo", ".claude/hooks/lib", ".githooks"]) mkdirSync(join(r, d), { recursive: true });
      symlinkSync("../../src", join(r, "src/fundo/y"));
      writeFileSync(join(r, ".claude/hooks/lib/so-aqui.cjs"), "");
      symlinkSync(".", join(r, "lk"));
      symlinkSync(r, join(caixa, "ligacao"));
      // A home e o `src/`: o `cd` sozinho vai para la.
      const ctx = { raiz: r, cwd: r, prefixo: "", home: join(r, "src"), env: {} };
      const p = [];
      const v = (c, e, x = ctx) => { const o = porqueAltera(c, x); if (o !== e) p.push(`"${c}": ${o}, esperado ${e}`); };
      for (const c of [`cd src && git checkout tpl -- .`, `cd src && git restore --source=tpl .`, `cd src && git checkout tpl -- ':!x' .`,
        `cd -P src && git checkout tpl -- .`, `builtin cd src && git checkout tpl -- .`, `cd && git checkout tpl -- .`,
        `cd /tmp && cd - && cd src && git checkout tpl -- .`, `pushd src && git checkout tpl -- .`,
        `git status; cd src && git checkout tpl -- .`, `false && cd src && git checkout tpl -- .`,
        // A continuacao e o corpo de um heredoc nao sao separadores (um `|` no corpo nao torna o `cd` torto).
        `cd src \\\n&& git checkout tpl -- .`, `cd src && git checkout tpl -- . <<'EOF'\n| x\nEOF`,
        // A redireccao nao e um destino do `cd` (2.o leitor: negava); o `chdir` do zsh e um `cd`; um `-C` que existe.
        `cd src 2>/dev/null && git checkout tpl -- .`, `pushd src >/dev/null && git checkout -- .`, `cd src > /dev/null && git checkout -- .`,
        `chdir src && git checkout tpl -- .`, `git -C src checkout tpl -- .`]) v(c, null);
      for (const c of [`cd src && cd .. && git checkout tpl -- .`, `cd lk && git checkout tpl -- .`, `cd src/nao; git checkout tpl -- ..`,
        `git checkout tpl -- '*.cjs'`, `cd src && git checkout tpl -- ..`, `cd src && cd - && git checkout tpl -- .`,
        `pushd src && popd && git checkout tpl -- .`, `pushd src && pushd && git checkout tpl -- .`,
        `pushd src && pushd +1 && git checkout tpl -- .`, `cd src; git checkout tpl -- ':!x' .`,
        `cd src\ngit checkout tpl -- .`, `false && cd src; git checkout tpl -- .`, `cd src src && git checkout tpl -- .`,
        // Um `cd` em segundo plano corre noutra shell (o `TORTO`), e o symlink depois de um `cd -P`.
        `cd src & git checkout tpl -- .`, `cd -P src/fundo/y && cd .. && git checkout tpl -- .`,
        // Um prefixo antes do `cd` (o `noglob`, o `command -p`) deixa o directorio desconhecido; um `-C` que nao existe (um
        // symlink criado no mesmo comando) ou com um glob tambem (2.o leitor, medidos).
        `noglob cd src && git checkout tpl -- .`, `command -p cd src && git checkout tpl -- .`, `ln -s . lk2 && git -C lk2 checkout tpl -- .`,
        `git -C nao-existe checkout tpl -- .`, `git -C ../raiz? checkout tpl -- .`]) v(c, ROTULO);
      // O `GIT_WORK_TREE` e os modos globais dos pathspecs no ambiente da sessao (pelo `ctx`).
      v(`cd src && git checkout tpl -- .`, ROTULO, { ...ctx, env: { GIT_WORK_TREE: r } });
      v(`cd src && git checkout tpl -- .`, ROTULO, { ...ctx, env: { GIT_DIR: join(r, ".git") } });
      // A arvore escrita no comando, a partir de FORA dela (medido: reescreve a raiz toda; de dentro de `src`, so `src`).
      v(`cd ${caixa} && GIT_WORK_TREE=${r} GIT_DIR=${r}/.git git checkout tpl -- .`, ROTULO);
      v(`cd ${caixa} && git --git-dir=${r}/.git --work-tree=${r} checkout tpl -- .`, ROTULO);
      v(`cd ${caixa} && git checkout tpl -- .`, null);
      v(`cd ${caixa} && git --git-dir=${r}/.git --work-tree=${r} checkout tpl -- src`, null);
      v(`git checkout tpl -- . ':!.cl*' ':!.git*'`, ROTULO, { ...ctx, env: { GIT_GLOB_PATHSPECS: "1" } });
      v(`git checkout tpl -- . ':!.cl*' ':!.git*'`, null);
      // O `GIT_ICASE_PATHSPECS` da sessao (o ambiente pelo `ctx`): o `.CLAUDE` passa a ser a fronteira.
      v(`git checkout tpl -- .CLAUDE`, ROTULO, { ...ctx, env: { GIT_ICASE_PATHSPECS: "1" } });
      // A raiz dada por um symlink (o `git -C` e o `--show-toplevel` dao a fisica): o `.` continua a ser a raiz.
      v(`git checkout tpl -- .`, ROTULO, { raiz: join(caixa, "ligacao"), cwd: join(caixa, "ligacao"), prefixo: "", home: "/Users/g" });
      // Um `CDPATH` muda para onde o `cd` vai: o directorio deixa de ser certo (o ambiente pelo `ctx`, e nao pelo `process.env`).
      v(`cd src && git checkout tpl -- .`, ROTULO, { ...ctx, env: { CDPATH: "/nada" } });
      // O controlo negativo da leitura do disco: sem o ficheiro real, o `*.cjs` nao casa nada da fronteira.
      if (porqueAltera(`git checkout tpl -- '*.cjs'`, CTX) !== null) p.push("o `*.cjs` negou sem o ficheiro no disco: a lista nao vem do disco");
      return p;
    } finally {
      rmSync(caixa, { recursive: true, force: true });
    }
  });

  test("checkout da raiz: a razao diz que foi o checkout, e e a de uma escrita vista (#711)", () => {
    const r = razaoDe(ROTULO);
    if (!r.includes("`git checkout`/`git restore` de um pathspec que CONTEM a raiz")) throw new Error("a razao nao diz que foi o checkout");
    if (!r.startsWith("A configuracao de fronteira")) throw new Error("a razao nao e a de uma escrita vista (`RAZAO_FRONTEIRA`)");
    if (razaoDe("copia-para-a-raiz").includes("CONTEM a raiz")) throw new Error("a nota do checkout aparece noutro rotulo");
  });

  // O efeito: no git, estas formas reescrevem mesmo o `settings.json` — e os controlos, nao.
  test("checkout da raiz: o git reescreve a fronteira com as formas negadas, e nao com os controlos (#711)", () => {
    const p = [];
    for (const [c, sub] of [[`git checkout tpl -- .`, ""], [`git restore --source=tpl .`, ""], [`git restore .`, ""], [`git checkout tpl -- '*.json'`, ""],
      [`git checkout tpl -- ':!x'`, "src"], [`git restore -SW --source=tpl .`, ""], [`git checkout tpl -- :/`, "src"],
      [`git checkout tpl -- "$PWD/./"`, ""], [`git -C "" checkout tpl -- .`, ""], [`git checkout tpl -- 'src/*/../..'`, ""],
      [`echo . | xargs git checkout tpl --`, ""], [`bash -c 'cd .. && git checkout tpl -- .'`, "src"], [`git checkout tpl -- {.,src}`, ""],
      [`git --icase-pathspecs checkout tpl -- .CLAUDE`, ""], [`git checkout tpl -- '.claude?settings.json'`, ""],
      [`git checkout tpl@{0} -- .`, ""], [`false && cd src; git checkout tpl -- .`, ""], [`GIT_ICASE_PATHSPECS=1 git checkout tpl -- .CLAUDE`, ""],
      [`PATH="$(git --exec-path):$PATH" git-checkout tpl -- .`, ""], [`git checkout tpl -- . ':!\\.claude'`, ""],
      [`git checkout tpl -- '.[[:alpha:]]laude*'`, ""], [`c''d .. && git checkout tpl -- .`, "src"],
      // A 3.a leitura: o glob a letra, os modos globais, o `-p`, o binario numa expansao, a outra arvore que e esta, a
      // continuacao a meio do verbo, o `-C` por um symlink do mesmo comando, e o alias `!` (corre na raiz).
      [`git checkout tpl -- . ':![[:alpha:]]*'`, ""], [`git checkout tpl -- '*[n\\]]'`, ""], [`git checkout tpl -- ':(icase)*.[Z-z]son'`, ""],
      [`git checkout tpl -- . ':!.[c]laude'`, ""], [`git --glob-pathspecs checkout tpl -- . ':!.cl*'`, ""], [`yes | git checkout -p tpl`, ""],
      [`G=git; $G checkout tpl -- .`, ""], [`git --work-tree=. checkout tpl -- .`, ""], [`git chec\\\nkout tpl -- .`, ""],
      [`ln -s . lk && git -C lk checkout tpl -- .`, ""], [`git -c 'alias.x=!git checkout tpl -- .' x`, "src"],
      [`git checkout tpl -- ':(icase)*.[A-Z]son'`, ""], [`git checkout tpl -- ':(icase)*.[[:upper:]]son'`, ""],
      [`git checkout tpl -- ':(glob).claude/**/settings.json'`, ""]]) {
      if (!reescreveNoGit(c, sub)) p.push(`"${c}" (em "${sub || "."}") nao reescreveu a fronteira: o caso nao mede nada`);
    }
    for (const [c, sub] of [[`git restore --staged --source=tpl .`, ""], [`git checkout tpl -- src`, ""], [`git checkout tpl -- .`, "src"],
      [`cd src && git checkout tpl -- .`, ""], [`git checkout tpl -- "src/x.ts" ':!src/y'`, ""], [`git checkout tpl -- .CLAUDE`, ""],
      [`git checkout tpl -- '\\.claude'`, ""], [`false && cd src && git checkout tpl -- .`, ""],
      [`git checkout tpl -- . ':!.cl*'`, ""], [`git checkout tpl -- . ':!.*'`, ""], [`yes | git checkout -p tpl -- src`, ""],
      [`git --work-tree=. checkout tpl -- src`, ""], [`git -c 'alias.x=!git checkout tpl -- src' x`, "src"],
      [`git checkout tpl -- ':(icase,glob).\\Claude/settings.json'`, ""], [`git checkout tpl -- ':(glob).claude[/]settings.json'`, ""],
      [`git checkout tpl -- ':(glob)*/.claude/settings.json'`, ""]]) {
      if (reescreveNoGit(c, sub)) p.push(`o controlo "${c}" (em "${sub || "."}") reescreveu a fronteira`);
    }
    return p;
  });
}
