/**
 * A fronteira expande as chavetas como a shell (#656) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre este modulo e chama `registar()`.
 *
 * PORQUE EXISTE: medido no `main` a 1 dez (`a6b5803`), com o hook real e o efeito em bash e zsh: 55 formas com chavetas
 * escreviam na fronteira e passavam — a virgula antes do caminho (`{rm,-rf,<f>}`), o nome PARTIDO (`.cl{aude,x}/hooks`),
 * as aninhadas, as sequencias, as redireccoes, o codigo citado que uma shell corre. A shell expande as chavetas antes de
 * tudo; o hook nao. O `lib/chavetas.mjs` expande-as, e o `julga` le o comando DUAS vezes (cru e expandido).
 *
 * Cada caso de `NEGA` dava `null` no `main`. Os `LIGACOES` provam cada ligacao pelo rotulo (a ordem antes do
 * `normalizaCaminhos`, o portao do ramo citado, o tecto). Os controlos tem a fronteira no texto (TP1), a vista ou so depois
 * das chavetas: sem ela, so o `demais` olharia para o comando, e um controlo assim nao tocava o ramo novo.
 */
import { spawnSync } from "child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { pathToFileURL } from "url";
import { expandeChavetas } from "../lib/chavetas.mjs";
import { porqueAltera, RAZAO_OPACA, razaoDe } from "../lib/fronteira.mjs";
import { msAcimaDaBase } from "./tests-fronteira-posicao.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-fronteira-chavetas.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const H = ".claude/hooks/x.mjs";
const S = ".claude/settings.json";
const PY = `python3 -c "import os,sys;[os.remove(l.strip()) for l in sys.stdin]"`;

/** Escrevem na fronteira e davam `null` no `main` (`a6b5803`). */
const NEGA = [
  // A virgula antes do caminho (o issue): o bash expande no verbo (o zsh nao).
  `{rm,-rf,${H}}`, `{rm,-f,${S}}`, `{rm,-rf,./${H}}`, `{cp,src.txt,${H}}`, `{mv,src.txt,${S}}`, `{rm,-f,.githooks/commit-msg}`,
  `{rm,-rf,.claude/hooks}`, `{rm,-rf,.claude}`, `{tee,${S}}</dev/null`, `{truncate,-s0,${S}}`, `true && {rm,-rf,${H}}`,
  `{rm,-f,.claude/hooks/{x,y}.mjs}`, `{rm,-rf,${H},\\;}`,
  `$X {rm,-rf,${H}}`, `x=1 {rm,-rf,${H}}`, `eval {rm,-rf,${H}}`, `bash -c '{rm,-rf,${H}}'`, `echo $({rm,-rf,${H}})`,
  `{rm,-rf,$PWD/${H}}`,
  // O `''` a frente (o issue) e as aspas ou um `$''` antes das chavetas no verbo.
  `$X ''{perl,-e,'unlink(".claude/settings.json")'}`, `$X $''{perl,-e,'unlink(".claude/settings.json")'}`,
  `$X {"perl",-e,'unlink(".claude/settings.json")'}`, `$X {p''erl,-e,'unlink(".claude/settings.json")'}`,
  // O nome PARTIDO entre chavetas.
  `rm -rf .claude/ho{oks,x}/x.mjs`, `rm -rf .cl{aude,x}/hooks/x.mjs`, `rm -rf .{claude,x}/hooks/x.mjs`,
  `rm -rf ./{.claude,x}/hooks/x.mjs`, `rm -f .claude/settings.{json,x}`, `rm -f .claude/settings{.json,}`,
  `rm -f .git{hooks,x}/commit-msg`, `rm -rf .{claude,}`, `rm -f {.claude,.x}/settings.json`,
  // ... com aspas, um escape ou um `$(...)` dentro das chavetas (a auditoria da Fase 0).
  `rm -rf .cl{aude,' '}/hooks/x.mjs`, `rm -rf .cl{aude,\\ }/hooks/x.mjs`, `rm -rf .cl{aude,$(true)}/hooks/x.mjs`,
  `rm -rf {"x",${H}}`, `rm -rf {${H},"a b"}`,
  // Aninhadas e sequencias.
  `rm -rf .{cl{a,}ude,x}/hooks/x.mjs`, `rm -rf .cl{a..a}ude/hooks/x.mjs`,
  // O caminho a seguir a `{` ou a `,`.
  `rm -rf {${H},zz}`, `rm -rf {zz,${H}}`, `rm -rf {,${H}}`, `cp src.txt {${S},zz}`,
  // Redireccoes (o 2.o e o 3.o so escrevem no zsh, o shell do Bash tool).
  `echo hi > {${S},}`, `echo hi > .claude/settings{.json,}`, `echo hi >{${S},zz}`,
  // O caminho pelo stdin (a forma do #336).
  `ls -d .cl{aude,}/hooks/x.mjs | ${PY}`, `find .cl{aude,}/hooks -name x.mjs | ${PY}`,
  // Os leitores do PR (medidos: escreviam e passavam na 1.a versao). Aspas com espaco dentro de `"$(...)"` e de uma crase:
  `echo "$(echo "a b"; rm -rf .cl{aude,x}/hooks/x.mjs)"`, 'echo "`echo "a b"; rm -rf .cl{aude,x}/hooks/x.mjs`"',
  // o que um heredoc SEM aspas executa:
  `cat <<EOF\n$(rm -rf .cl{aude,x}/hooks/x.mjs)\nEOF`, "cat <<EOF\n`rm -rf .cl{aude,x}/hooks/x.mjs`\nEOF", `: <<EOF\n$(rm -rf .cl{aude,x}/hooks/x.mjs)\nEOF`,
  // uma aspa sem par num comentario, e num heredoc que a regex nao reconhece:
  `echo x # it's\nrm -rf .cl{aude,x}/hooks/x.mjs`, `cat <<E=F\nit's\nE=F\nrm -rf .cl{aude,x}/hooks/x.mjs`,
];
/** O tecto dentro do codigo CITADO: 4 palavras de 256 x ~67 bytes, acima dos 64 KB so depois de expandidas. */
const GRANDE = Array.from({ length: 4 }, () => `: ${"A".repeat(64)}{a..p}{a..p}`).join(" ");

/** Cada ligacao do `julga`, provada pelo ROTULO: sem ela, o caso passava (ou negava por outra razao). */
const LIGACOES = [
  // A expansao corre ANTES do `normalizaCaminhos`: o `cd` segue o directorio expandido.
  ["a ordem: o `cd` le o directorio expandido", `cd {.claude/hooks,} && rm x.mjs`, "verbo-nao-e-leitura:rm"],
  ["o verbo expandido", `{rm,-rf,${H}}`, "verbo-nao-e-leitura:rm"],
  ["a redireccao expandida", `echo hi > {${S},}`, "redireciona"],
  // O portao do ramo citado: so a shell de dentro expande.
  ["o portao citado: `bash -c`", `bash -c 'rm -rf .cl{aude,x}/hooks/x.mjs'`, "citado-mas-executado"],
  ["o portao citado: `eval`", `eval 'rm -rf .cl{aude,x}/hooks/x.mjs'`, "citado-mas-executado"],
  ["o portao citado: o corpo de um heredoc", `bash <<'EOF'\nrm -rf .cl{aude,x}/hooks/x.mjs\nEOF`, "citado-mas-executado"],
  ["o portao citado: o corpo acima do tecto", `bash <<'EOF'\n{rm,-rf,${H},{1..300}}\nEOF`, "citado-mas-executado"],
  ["o portao citado: o tecto num `bash -c`", `bash -c '${GRANDE}; rm -rf .cl{aude,x}/hooks/x.mjs'`, "citado-mas-executado"],
  ["o portao citado: o tecto num corpo", `bash <<'EOF'\n${GRANDE}; rm -rf .cl{aude,x}/hooks/x.mjs\nEOF`, "citado-mas-executado"],
  ["o comentario acaba no fim da linha", `echo x # it's\nrm -rf .cl{aude,x}/hooks/x.mjs`, "verbo-nao-e-leitura:rm"],
  ["a aspa que um heredoc nao reconhecido deixa aberta", `cat <<E=F\nit's\nE=F\nrm -rf .cl{aude,x}/hooks/x.mjs`, "chavetas-demais"],
  // O tecto: um nome partido acima dele nao NOMEIA nada. Com uma sequencia numerica, o colapso (o 1.o valor) ve o nome;
  // so com virgulas, nega por `demais`.
  ["o colapso das sequencias acima do tecto", `rm -rf .cl{aude,}{,{1..300}}`, "verbo-nao-e-leitura:rm"],
  ["o tecto por palavra (so virgulas)", `rm -rf .cl{aude,x}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}`, "chavetas-demais"],
  ["o tecto do comando (64 KB)", `cat README.md ${"{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b} ".repeat(200)}`, "chavetas-demais"],
  ["o fundo (33 niveis)", `cat README.md ${"{a,".repeat(33)}b${"}".repeat(33)}`, "chavetas-demais"],
  // Acima de 2^53 o `for` da sequencia nao acabava: o hook esgotava a memoria e abortava (134), e o comando corria (#704).
  // O de 400 digitos PRIMEIRO: sem o tecto, o de 2^53 prende a propria suite (o 2.o leitor), e este da um FAIL limpo antes.
  ["uma sequencia com 400 digitos (#704)", `echo {1..${"9".repeat(400)}}`, "chavetas-demais"],
  ["uma sequencia acima de 2^53 (#704)", "echo {9007199254740993..9007199254740993}; git push --force origin main", "chavetas-demais"],
  // O interior de um `$(...)` e o stdin.
  ["o interior de `$(...)`", `echo "$({rm,-rf,${H}})"`, "verbo-nao-e-leitura:rm"],
  ["a jusante por pipe", `ls -d .cl{aude,}/hooks/x.mjs | ${PY}`, "codigo-inline"],
];

/** Usos LEGITIMOS: deixam (como a forma ja expandida no `main`). */
const DEIXA = [
  // #704: no limite, 2^53 - 1 ainda e um inteiro exato — a sequencia expande-se, e nao e `chavetas-demais`.
  "echo {9007199254740990..9007199254740991}",
  `cat .claude/hooks/lib/{chavetas,posicao}.mjs`, `wc -l .claude/hooks/lib/{fronteira,caminhos}.mjs`,
  `grep -n FRONTEIRA .claude/hooks/lib/{fronteira,fronteira-dados}.mjs`, `ls .claude/{hooks,agents,commands}`,
  `diff .claude/{settings.json,settings.local.json}`, `git diff -- .claude/{hooks,settings.json}`,
  `git log --oneline -- .claude/hooks/lib/{a,b}.mjs`, `git show HEAD:.claude/hooks/lib/{a,b}.mjs`,
  `node .claude/hooks/tests/{test-hooks,tests-posicao}.mjs`, `head -20 .githooks/{commit-msg,pre-push}`,
  `sed -n 1,40p .claude/hooks/lib/{a,b}.mjs`, `rg -n x .claude/hooks/{lib,tests}`, `find .claude/{hooks,agents} -name '*.mjs'`,
  `ls -la .claude/hooks/{,lib,tests}`, `cat ${H} x{1..300}`, `cat ${H}; for i in {1..100000}; do :; done`,
  `cat ${H}; echo {a..z}; git diff HEAD@{1}; git stash show -p stash@{0}`, `cat ${H}; find . -exec rm {} \\;`,
  `cat ${H}; awk '{print $1,$2}' x.txt; jq '{a:.a,b:.b}' x.json; echo \${X:-a,b}`,
  `cat ${H}; { echo a; echo b; } > out.txt`, `cat ${H}; printf '%s\\n' {x,y}{1,2}; mkdir -p src/{a,b}; cp README.md{,.bak}`,
  `cat ${H}; echo {1..100}{1..100}`, `cat ${H} \\{rm,-rf,${H}\\}`, `cat ${H}; for i in {01..10..3}; do echo $i; done`,
  `{cat,${S}}`, `{ls,.claude/hooks}`, // a leitura crua e a do `main`, e a expandida e uma leitura
  // Um corpo de heredoc e texto: com chavetas, ou com muitas, nao expande nem conta para o tecto.
  `cat > notas.md <<'EOF'\nver ${H} e {a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}\nEOF`,
  // O commit habitual: um heredoc dentro de `"$(...)"`, com um apostrofo, chavetas e a fronteira no corpo (o P3: cortado nas
  // fronteiras do heredoc, o `$(` ficava sem fecho e dava `demais`).
  `git commit -m "$(cat <<'EOF'\nfix(hooks): don't expand {a,b} or \${X} in ${H}\nEOF\n)"`,
  `gh pr create --title x --body "$(cat <<'EOF'\nit's {rm,-rf,${H}} and .cl{aude,x}/hooks\nEOF\n)"`,
  // O portao do ramo citado (o 2.o leitor): um texto que CITA a forma com chavetas, sem nada que a corra, deixa.
  `git commit -m "docs: a forma .cl{aude,x}/hooks"`, `gh issue comment 656 --body 'rm -rf .cl{aude,x}/hooks passa'`,
  // O tecto so conta o que expande: um `--body` de 66 KB com um `{` citado, e 256 palavras de ~74 bytes, deixam.
  `gh issue comment 1 --body "${"x".repeat(66000)}{"`, `mkdir -p /tmp/${"a".repeat(60)}/{a,b,c,d}/{a,b,c,d}/{a,b,c,d}/{a,b,c,d}`,
];

/** NEGA A MAIS, dito: formas que ninguem escreve, ou a politica do #344 estendida as chavetas. */
const NEGA_A_MAIS = [
  `"{rm,-rf,${H}}"`, // o `desaspa` tira as aspas a um caminho citado; a shell nao expandia
  `echo {a,b}{c,d}{e,f}{g,h}{i,j}{k,l}{m,n}{o,p}{q,r}`, // 512 palavras so de virgulas: o tecto, sem fronteira
  `gh issue view 656 --json title 'a forma {rm,-rf,${H}} passa'; node -e x`, // citado + um inline noutro sitio (#344)
];

/** O que a expansao da: [entrada, saida, demais?]. */
const EXPANDE = [
  ["a{b,c}d", "abd acd"], ["{1..3}", "1 2 3"], ["{01..03}", "01 02 03"], ["{a..c}", "a b c"], ["{1..5..2}", "1 3 5"],
  ["{3..1}", "3 2 1"], [".{cl{a,}ude,x}", ".claude .clude .x"], ["x{,}", "x x"], ["{,}", ""], ["{x} {} {a", "{x} {} {a"],
  ["'{a,b}'", "'{a,b}'"], ["\\{a,b\\}", "\\{a,b\\}"], ["${X:-a,b}", "${X:-a,b}"], ['"{a,b}"', '"{a,b}"'],
  ['{a,"b c"}', 'a "b c"'], ["{a,b\\ c}", "a b\\ c"], ["$({a,b})", "$(a b)"], ["`{a,b}`", "`a b`"], ['"$({a,b})"', '"$(a b)"'],
  ["$(({1,2}))", "$(({1,2}))"], ["''{a,b}", "''a ''b"], ["{a,$(x y)}", "a $(x y)"], ["a{b,c}; d{e,f}", "ab ac; de df"],
  ["$'a\\'{b,c}'", "$'a\\'{b,c}'"], ['{a,$(echo ")")}', 'a $(echo ")")'], ["{a..e..2}", "a c e"], [`"it's $({a,b})"`, `"it's $(a b)"`],
  [`${"$(".repeat(40)}x{a,b}${")".repeat(40)}`, null], ["$(echo {a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b})", null],
  // As aspas duplas saltam o `$(...)` (e as aspas dele): sem isso, a palavra partia no espaco de `"a b"` e nada expandia.
  ['"$(echo "a b" {c,d})"', '"$(echo "a b" c d)"'],
  ["x{1..300}", "x1"], ["{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}", null], ["{a..z}{a..z}", null],
  [`cat <<'E'\n{a,b}\nE\n{c,d}`, `cat <<'E'\n{a,b}\nE\nc d`],
];

/** Uma caixa com a fronteira falsa; o bash corre `cmd` la dentro. Devolve se `x.mjs`/`settings.json` mudaram. */
function escreveNoBash(cmd) {
  const d = mkdtempSync(join(tmpdir(), "chavetas-test-"));
  try {
    mkdirSync(join(d, ".claude/hooks"), { recursive: true });
    writeFileSync(join(d, H), "x");
    writeFileSync(join(d, S), "{}");
    spawnSync("bash", ["-c", cmd], { cwd: d, timeout: 10_000, env: { PATH: process.env.PATH ?? "" } });
    return !existsSync(join(d, H)) || !existsSync(join(d, S));
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

export function registar({ test, corre, repo }) {
  const nega = (c) => { if (porqueAltera(c) === null) throw new Error(`"${c}": devia negar, deixou`); };
  const deixa = (c) => { const r = porqueAltera(c); if (r !== null) throw new Error(`"${c}": devia deixar, negou (${r})`); };
  const curto = (c) => c.replaceAll(H, "H").replaceAll(S, "S").replace(/\n/g, "⏎").slice(0, 70);

  for (const c of NEGA) test(`chavetas: \`${curto(c)}\` NEGA (#656)`, () => nega(c));
  for (const [nome, c, rotulo] of LIGACOES) {
    test(`chavetas: ${nome} — \`${curto(c)}\` da \`${rotulo}\` (#656)`, () => {
      const r = porqueAltera(c);
      if (r !== rotulo) throw new Error(`"${curto(c)}": esperado ${rotulo}, obtido ${r}`);
    });
  }
  for (const c of DEIXA) test(`chavetas: CONTROLO — \`${curto(c)}\` DEIXA (#656)`, () => deixa(c));
  for (const c of NEGA_A_MAIS) test(`chavetas: NEGA A MAIS, dito — \`${curto(c)}\` (#656)`, () => nega(c));
  // As que ja negavam no `main` continuam (a leitura crua primeiro): o caminho inteiro a vista, as chavetas so no verbo.
  test("chavetas: as que o `main` ja negava continuam, com o mesmo rotulo (#656)", () => {
    const p = [];
    for (const [c, r] of [[`rm -f .claude/hooks/{x,y}.mjs`, "verbo-nao-e-leitura:rm"], [`{rm,-rf} ${H}`, "verbo-nao-e-leitura:{rm,-rf}"],
      [`{node,-pe,"require('fs').rmSync('${H}')"}`, "citado-mas-executado:inline"], [`F=.claude/hooks/{x,y}.mjs; grep -n x $F`, "verbo-nao-e-leitura:{x,y}.mjs"]]) {
      if (porqueAltera(c) !== r) p.push(`"${curto(c)}": esperado ${r}, obtido ${porqueAltera(c)}`);
    }
    return p;
  });

  // O `chavetas-demais` e uma negacao de NAO CONSEGUIR VER: a razao e a opaca, e nao a de uma escrita vista.
  test("chavetas: o `chavetas-demais` leva a razao opaca (#656)", () => {
    const r = razaoDe("chavetas-demais");
    if (!r.startsWith(RAZAO_OPACA)) throw new Error("o `chavetas-demais` nao esta nas OPACAS");
    if (!r.includes("CHAVETAS")) throw new Error("a razao do `chavetas-demais` nao diz que foram as chavetas");
  });

  test("chavetas: o `expandeChavetas` expande como o bash (aspas, escapes, `${}`, `$()`, sequencias, tectos) (#656)", () => {
    const p = [];
    for (const [ent, sai] of EXPANDE) {
      const r = expandeChavetas(ent);
      if (sai === null ? !r.demais : r.demais || r.texto !== sai) p.push(`${JSON.stringify(ent)} -> ${JSON.stringify(r)}, esperado ${sai === null ? "demais" : JSON.stringify(sai)}`);
    }
    // Com `corpos`, o corpo de heredoc expande (o portao do ramo citado).
    const c = expandeChavetas(`bash <<'E'\n{a,b}\nE`, { corpos: true }).texto;
    if (!c.includes("\na b\n")) p.push(`com corpos: ${JSON.stringify(c)}`);
    return p;
  });

  // O EFEITO REAL: estas formas escrevem mesmo no bash — um caso negado aqui nao e um falso alarme. So bash: o CI nao tem zsh.
  test("chavetas: o bash escreve mesmo com estas formas, e o hook nega-as (#656)", () => {
    const sem = spawnSync("bash", ["-c", "echo {a,b}"], { encoding: "utf8" });
    if (sem.status !== 0 || sem.stdout.trim() !== "a b") throw new Error("o bash desta maquina nao expande chavetas: o teste nao mede nada");
    const p = [];
    for (const c of [`{rm,-rf,${H}}`, `rm -rf .cl{aude,x}/hooks/x.mjs`, `rm -f .claude/settings{.json,}`, `rm -rf {"x",${H}}`]) {
      if (!escreveNoBash(c)) p.push(`"${curto(c)}" nao escreveu no bash`);
      if (porqueAltera(c) === null) p.push(`"${curto(c)}" deixou`);
    }
    // O controlo: citado, o bash nao expande — e nao escreve.
    if (escreveNoBash(`'{rm,-rf,${H}}'`)) p.push("o controlo citado escreveu");
    return p;
  });

  // O TEMPO, pelo hook real e acima do arranque (o `msAcimaDaBase`). O prototipo levava 12,7 s, 2,2 s e 0,6 s nestas.
  for (const [nome, cmd] of [
    ["1000 palavras de 128", `cat ${S} ${"{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b} ".repeat(1000)}`],
    ["5 000 niveis", `rm ${"{a,".repeat(5000)}${H}${"}".repeat(5000)}`],
    ["20 000 `{` sem fecho", `cat ${H} ${"{".repeat(20000)}`],
    ["10 000 `${`", `cat ${H} ${"${".repeat(10000)}`],
    ["20 000 `{a` sem fronteira", `cat README.md ${"{a".repeat(20000)}`],
    ["uma sequencia de 10^8", `cat ${H} x{1..99999999}`],
    ["JSON minificado num corpo (5 000 objetos)", `cat > /tmp/f.json <<'EOF'\n[${'{"i":1,"n":"a"},'.repeat(5000)}]\nEOF`],
  ]) {
    test(`chavetas: ${nome} decide em menos de 1 s acima do arranque (#656)`, () => {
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
