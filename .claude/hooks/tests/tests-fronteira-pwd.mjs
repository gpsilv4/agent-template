/**
 * A fronteira le a RAIZ escrita de outra maneira: `$PWD`, `$(pwd)`, `` `pwd` ``, `git rev-parse --show-toplevel` (#669) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre este modulo e chama `registar()`.
 *
 * PORQUE EXISTE: medido no `main` a 7 dez (`96bc70e`), com o hook real e o efeito em bash e zsh: 26 das formas medidas
 * escreviam na fronteira e passavam (o `NEGA` abaixo tem-nas, e as variantes que os leitores do PR acrescentaram). Dentro de codigo que uma shell corre (`bash -c 'rm "$PWD/<f>"'`, `eval`, um heredoc dado a uma
 * shell), o portao do ramo citado so resolvia o `$PWD/` na leitura com chavetas; e no topo, `rm -f $(pwd)/<f>`,
 * `` `pwd`/<f> ``, `"$PWD"/<f>` (a aspa antes da barra) e `"$(pwd -P)/<f>"` nao eram caminhos. O `raizEscrita`
 * (`lib/caminhos.mjs`) reescreve-as como o `normalizaCaminhos` as resolve, e o `citadoNormaliza` (`lib/fronteira.mjs`) abre o
 * portao sem chavetas.
 *
 * A politica depois do portao e a do caminho LITERAL (decidido na Fase 0, D1): `bash -c 'ls "$PWD/.claude/hooks"'` nega como
 * `bash -c 'ls .claude/hooks'` ja negava — o hook nao distingue ler de escrever dentro de codigo opaco (#317). Cada NEGA
 * afirma o ROTULO (TP1): um tecto ou um erro tambem negavam.
 */
import { spawnSync } from "child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { pathToFileURL } from "url";
import { raizEscrita } from "../lib/caminhos.mjs";
import { porqueAltera } from "../lib/fronteira.mjs";
import { msAcimaDaBase } from "./tests-fronteira-posicao.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-fronteira-pwd.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const H = ".claude/hooks/x.mjs";
const S = ".claude/settings.json";
const CITADO = "citado-mas-executado";
const RM = "verbo-nao-e-leitura:rm";
/** Onde o comando corre, como o hook o passa: sem `raiz`, o `$__RAIZ__` (o `rev-parse`) fica por resolver. */
const CTX = { raiz: "/Users/g/proj", cwd: "/Users/g/proj", prefixo: "", home: "/Users/g" };

/** Escrevem na fronteira (o efeito, abaixo) e davam `null` no `main` (`96bc70e`): [comando, rotulo]. */
const NEGA = [
  // Dentro de codigo que uma shell corre (as duas do issue primeiro).
  [`bash -c 'rm -rf "$PWD/${H}"'`, CITADO], [`bash <<'EOF'\nrm -rf "$PWD/${H}"\nEOF`, CITADO],
  [`sh -c 'rm -f $PWD/${H}'`, CITADO], [`eval 'rm -f "$PWD/${H}"'`, CITADO], [`cat <<'EOF' | bash\nrm -f "$PWD/${H}"\nEOF`, CITADO],
  [`bash -c 'echo y > "$PWD/${S}"'`, CITADO], [`bash -c 'cp src.txt "$PWD/${H}"'`, CITADO],
  [`bash -c 'sed -i.bak s/x/y/ "$PWD/${H}"'`, CITADO], [`bash -c 'mv src.txt "$PWD"/${H}'`, CITADO],
  [`bash -c "rm -f \\"\\$PWD/${H}\\""`, CITADO], [`bash -c "bash -c 'rm -f \\"\\$PWD/${H}\\"'"`, CITADO],
  [`bash -c 'rm -f "$(pwd)/${H}"'`, CITADO], [`bash -c 'rm -f "\`pwd\`/${H}"'`, CITADO], [`bash -s <<EOF\nrm -f "\\$PWD/${H}"\nEOF`, CITADO],
  [`bash -c 'tee "$PWD/${S}" < src.txt'`, CITADO], [`bash -c 'rm -f "$PWD"/.claude/hooks/*.mjs'`, CITADO],
  [`bash -c 'cd "$PWD/.claude/hooks" && rm -f x.mjs'`, CITADO], [`bash -c 'rm -f "$(pwd -P)/${H}"'`, CITADO],
  [`bash -c 'rm -rf "$(git rev-parse --show-toplevel)/${H}"'`, CITADO], [`bash -c 'rm -rf "$PWD/.cl""aude/hooks/x.mjs"'`, CITADO],
  // Do 1.o leitor do PR, tambem `null` no `main`: o `2>/dev/null` do habito, espacos no `$( ... )`, pares vazios antes da barra.
  [`rm -f "$(git rev-parse --show-toplevel 2>/dev/null)/${H}"`, RM], [`rm -f "$( pwd )/${H}"`, RM], [`rm -f "$PWD"''/${H}`, RM],
  [`rm -f "$PWD"""/${H}`, RM], [`bash -c 'rm -f "$(git rev-parse --show-toplevel 2>/dev/null)/${H}"'`, CITADO],
  // EXCECAO a frase do topo — ja negavam no `main` e continuam (TP4): o `"$(git rev-parse ...)/<f>"` do #229 (um ramo do
  // `desaspa` que o `raizEscrita` substituiu), e uma aspa ESCAPADA antes da raiz, que nao abre nada (o 1.o leitor do PR: a
  // 1.a versao tirava-a, a aspa seguinte perdia o par, e o `rm` ficava escondido dentro de uma "string" que o bash nao ve).
  [`rm -f "$(git rev-parse --show-toplevel)/${H}"`, RM], [`echo "a\\"$PWD"/b; rm -rf ${H}`, RM], [`echo "a\\"$(pwd)"/b; rm -rf ${H}`, RM],
  // No topo: sem aspas, a aspa antes da barra, a crase, o `pwd -P`.
  [`rm -f $(pwd)/${H}`, RM], [`rm -f \`pwd\`/${H}`, RM], [`rm -f "\`pwd\`/${H}"`, RM], [`rm -f "$(pwd)"/${H}`, RM],
  [`rm -f "$PWD"/${H}`, RM], [`rm -f "$PWD""/${H}"`, RM], [`rm -f "$PWD"'/${H}'`, RM], [`rm -f "$(pwd -P)/${H}"`, RM],
];

/** A mesma politica do caminho LITERAL (D1): [forma com a raiz, a forma literal que o `main` ja negava, rotulo]. */
const COMO_O_LITERAL = [
  [`bash -c 'ls "$PWD/.claude/hooks"'`, `bash -c 'ls .claude/hooks'`, CITADO],
  [`bash -c 'cat "$PWD/${S}"'`, `bash -c 'cat ${S}'`, CITADO],
  [`ls "$PWD"/.claude/hooks/*.mjs | xargs wc -l`, `ls .claude/hooks/*.mjs | xargs wc -l`, "wrapper-opaco"],
];

/** Trabalho normal com a raiz escrita: DEIXA. Cada um tem a fronteira, ou a raiz, no texto (TP1). */
const DEIXA = [
  `bash -c 'rm -rf "$PWD/src.txt"'`, `cd /tmp/x669 && bash -c 'rm -rf "$PWD/${H}"'`, `ls "$PWD/.claude/hooks"`,
  `cat "$PWD"/${S}`, `node "$PWD"/.claude/hooks/tests/test-hooks.mjs`, `for f in "$PWD"/.claude/hooks/lib/*.mjs; do wc -l "$f"; done`,
  `echo "$PWD/.claude/hooks"`, `bash -c 'echo "$PWD/src.txt"'`, `wc -l "$(git rev-parse --show-toplevel)/${H}"`,
  `diff "$PWD"/${S} /tmp/nada`, `cd "$PWD" && ls`, `echo "a\\"$PWD"/b`, `ls "$PWD"""/src`, `echo "a\\\\"$PWD"/${H}"; rm -rf /tmp/z`, `git commit -m "fix: \\$PWD/.claude/hooks"`,
  // um texto que CITA a forma, num corpo de heredoc (o `OPACO` corre sem os corpos):
  `git commit -F - <<'EOF'\nfix: bash -c 'rm "$PWD/${H}"' passava\nEOF`, `cat <<'EOF' > /tmp/nota.md\nbash -c 'rm "$PWD/${H}"'\nEOF`,
];

/** NEGA A MAIS, dito (D4): a mensagem INLINE que cita uma palavra opaca e a raiz com a fronteira nega, como ja negava com o
 *  caminho literal; e o `env -S` (o `$PWD` sem chavetas nao expande no `-S`, logo nao escreve, mas e codigo que corre). */
const NEGA_A_MAIS = [
  `git commit -m "fix bash -c 'rm $PWD/${H}'"`, `gh pr create --title x --body "eval 'rm $PWD/${H}' passava"`,
  `env -S 'bash -c "rm -f $PWD/${H}"'`,
];

/** O que o `raizEscrita` faz: [entrada, saida]. */
const REESCRITA = [
  ["rm $(pwd)/x", "rm $PWD/x"], ["rm `pwd`/x", "rm $PWD/x"], ["rm $(pwd -P)/x", "rm $PWD/x"], ['rm "$(pwd)"/x', "rm $PWD/x"],
  ['rm "$PWD"/x', "rm $PWD/x"], ['rm "${PWD}"/x', "rm ${PWD}/x"], ['rm "$PWD""/x"', 'rm $PWD"/x"'], [`rm "$PWD"'/x'`, "rm $PWD'/x'"],
  ['rm "$(git rev-parse --show-toplevel)/x"', 'rm "$__RAIZ__/x"'], ['echo "$PWD" x', 'echo "$PWD" x'], ["ls -la", "ls -la"],
  ["echo $(pwd)", "echo $PWD"], ["echo $(pwdx)/x", "echo $(pwdx)/x"], ['rm "$( pwd )/x"', 'rm "$PWD/x"'],
  ['rm "$(git rev-parse --show-toplevel 2>/dev/null)/x"', 'rm "$__RAIZ__/x"'], [`rm "$PWD"''/x`, "rm $PWD/x"], ['rm "$PWD"""/x', "rm $PWD/x"],
  ['echo "a\\"$PWD"/b', 'echo "a\\"$PWD"/b'], ['echo "a\\\\"$PWD"/b', 'echo "a\\\\$PWD/b'],
];

/** Uma caixa (um repo git, para o `rev-parse`) com a fronteira falsa; o bash corre `cmd` la dentro. Mudou a fronteira? */
function escreveNoBash(cmd) {
  const d = mkdtempSync(join(tmpdir(), "pwd669-test-"));
  try {
    mkdirSync(join(d, ".claude/hooks"), { recursive: true });
    for (const f of [H, ".claude/hooks/y.mjs"]) writeFileSync(join(d, f), "x");
    writeFileSync(join(d, S), "{}");
    writeFileSync(join(d, "src.txt"), "novo");
    spawnSync("git", ["init", "-q"], { cwd: d });
    spawnSync("bash", ["-c", cmd], { cwd: d, timeout: 10_000, env: { PATH: process.env.PATH ?? "" } });
    if (!existsSync(join(d, H)) || !existsSync(join(d, S))) return true;
    // Um H ou S ilegivel ou feito pasta tambem e uma escrita (o `cat` dava-o como diferente; o `readFileSync` lanca).
    try {
      return readFileSync(join(d, H), "utf8") + readFileSync(join(d, S), "utf8") !== "x{}";
    } catch {
      return true;
    }
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

export function registar({ test, corre, repo }) {
  const curto = (c) => c.replaceAll(H, "H").replaceAll(S, "S").replace(/\n/g, "⏎").slice(0, 70);
  const rotulo = (c, r) => { const o = porqueAltera(c, CTX); if (o !== r) throw new Error(`"${curto(c)}": esperado ${r}, obtido ${o}`); };

  for (const [c, r] of NEGA) test(`raiz escrita: \`${curto(c)}\` NEGA com \`${r}\` (#669)`, () => rotulo(c, r));
  for (const [c, lit, r] of COMO_O_LITERAL) {
    test(`raiz escrita: \`${curto(c)}\` nega como o literal (\`${r}\`) (#669)`, () => { rotulo(lit, r); rotulo(c, r); });
  }
  for (const c of DEIXA) test(`raiz escrita: CONTROLO — \`${curto(c)}\` DEIXA (#669)`, () => rotulo(c, null));
  for (const c of NEGA_A_MAIS) test(`raiz escrita: NEGA A MAIS, dito — \`${curto(c)}\` (#669)`, () => rotulo(c, CITADO));

  // Num SUBdirectorio, o `rev-parse --show-toplevel` e a raiz e o `$PWD` nao: cada um resolve para o seu.
  test("raiz escrita: num subdirectorio, o `rev-parse` e a raiz e o `$PWD` e o subdirectorio (#669)", () => {
    const sub = { ...CTX, cwd: `${CTX.raiz}/sub`, prefixo: "sub/" };
    const p = [];
    for (const [c, r] of [[`bash -c 'rm -f "$(git rev-parse --show-toplevel)/${H}"'`, CITADO], [`rm -f "$(git rev-parse --show-toplevel)"/${H}`, RM],
      [`bash -c 'rm -f "$PWD/${H}"'`, null], [`rm -f "$(pwd)"/${H}`, null]]) {
      const o = porqueAltera(c, sub);
      if (o !== r) p.push(`"${curto(c)}": esperado ${r}, obtido ${o}`);
    }
    return p;
  });

  test("raiz escrita: o `raizEscrita` reescreve so a raiz (#669)", () => {
    const p = [];
    for (const [ent, sai] of REESCRITA) if (raizEscrita(ent) !== sai) p.push(`${JSON.stringify(ent)} -> ${JSON.stringify(raizEscrita(ent))}, esperado ${JSON.stringify(sai)}`);
    return p;
  });

  // O EFEITO REAL: cada NEGA escreve mesmo no bash — nenhum e um falso alarme. So bash: o CI nao tem zsh.
  test("raiz escrita: o bash escreve mesmo com estas formas, e o hook nega-as (#669)", () => {
    const p = [];
    for (const [c] of NEGA) {
      if (!escreveNoBash(c)) p.push(`"${curto(c)}" nao escreveu no bash`);
      if (porqueAltera(c, CTX) === null) p.push(`"${curto(c)}" deixou`);
    }
    // O controlo: com o `cd` para fora, o `$PWD` e outro, e nada muda.
    if (escreveNoBash(`mkdir -p sub && cd sub && bash -c 'rm -rf "$PWD/${H}"'`)) p.push("o controlo com `cd` escreveu");
    return p;
  });

  // O TEMPO, pelo hook real e acima do arranque: o portao novo corre em todos os comandos sem fronteira a vista.
  for (const [nome, cmd] of [
    ["100k caracteres com o nome da pasta e sem fronteira", `echo ${".claude x ".repeat(10_000)}`],
    ["10 000 `$(pwd)`", `echo ${"$(pwd)/a ".repeat(10_000)}`],
    // O pior caso do portao novo (o 2.o leitor do PR): a raiz E o nome, logo o `raizEscrita` e o `normalizaCaminhos` correm.
    ["10 000 `$(pwd)/.claude/x`", `echo ${"$(pwd)/.claude/x ".repeat(10_000)}`],
  ]) {
    test(`raiz escrita: ${nome} decide em menos de 1 s acima do arranque (#669)`, () => {
      const d = repo();
      try {
        const { ms, base } = msAcimaDaBase((c) => corre({ tool_input: { command: c }, cwd: d }), cmd, { base: `cat ${H}` });
        if (ms > 1000) throw new Error(`${ms.toFixed(0)} ms acima do arranque (${base.toFixed(0)} ms)`);
      } finally {
        rmSync(d, { recursive: true, force: true });
      }
    });
  }
}
