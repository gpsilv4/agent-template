/**
 * Copiar uma arvore para a raiz do repo reescreve a fronteira sem a nomear (#705) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre este modulo e chama `registar()`.
 *
 * PORQUE EXISTE: medido no `main` a 15 dez (`7c180ba`), as 17 formas do `NEGA` com o destino na raiz passavam todas — o
 * `julgaUm` so olha para um segmento que nomeia a fronteira, e `cp -R "$TPL/." .` nao a nomeia. O `lib/copia-raiz.mjs`
 * reconhece o verbo e o destino. Cada NEGA afirma o ROTULO (TP1): um tecto ou um erro tambem negavam. O `ABERTO` e o que
 * fica de fora de proposito (o cabecalho da lib diz porque); um caso dele a ficar vermelho e boa noticia.
 */
import { spawnSync } from "child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { pathToFileURL } from "url";
import { destinos } from "../lib/copia-raiz.mjs";
import { porqueAltera, razaoDe } from "../lib/fronteira.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-copia-raiz.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const COPIA = "copia-para-a-raiz";
const CTX = { raiz: "/Users/g/proj", cwd: "/Users/g/proj", prefixo: "", home: "/Users/g" };
const SUB = { ...CTX, cwd: "/Users/g/proj/src", prefixo: "src" };

/** As 17 do `main` (`7c180ba`), e as que os destinos e as opcoes acrescentam. */
const NEGA = [
  `cp -R "$TPL/." .`, `cp -R /tmp/tpl/. .`, `cp -r /tmp/tpl/. ./`, `cp -a /tmp/tpl/. $PWD`, `cp -R /tmp/tpl/. "$(pwd)"`,
  `cp -R /tmp/tpl/* .`, `cp -R /tmp/tpl/.claude .`, `rsync -a /tmp/tpl/ ./`, `rsync -a /tmp/tpl/ .`,
  `rsync -av --delete /tmp/tpl/ $PWD/`, `tar -xf tpl.tgz`, `tar xzf tpl.tgz`, `tar -xzf tpl.tgz -C .`, `tar -C . -xf /tmp/t.tar`,
  `unzip tpl.zip`, `unzip -o tpl.zip -d .`, `git archive HEAD | tar -x`,
  // Os outros destinos da raiz: o `rev-parse`, a raiz absoluta (com e sem barra), `${PWD}`, `"$PWD/"`.
  `cp -R x/. "$(git rev-parse --show-toplevel)"`, `cp -R x/. /Users/g/proj`, `cp -R x/. /Users/g/proj/`, `cp -R /tmp/tpl/. \${PWD}`,
  `cp -R /tmp/tpl/. "$PWD/"`, `unzip tpl.zip -d ./`,
  // As opcoes: o `-t` (so e agrupado), `--directory=`, um grupo que acaba no `-C`, as cabecas e os outros `tar`.
  `cp -rt . /tmp/x/a /tmp/x/b/`, `cp -R -t . x/.`, `cp --recursive --target-directory=. x/`, `tar --directory=. -xzf a.tgz`,
  `tar -xzC . -f a.tgz`, `tar --extract -f a.tar`, `gtar -x -f a.tar`, `bsdtar -xf a.tar`, `/usr/bin/tar -xf a.tar`,
  `sudo cp -R /tmp/x/. .`, `rsync -a --exclude=.git /tmp/tpl/ .`, `rsync --archive /tmp/tpl/ .`, `unzip -oq tpl.zip`, `ditto /tmp/tpl .`,
  // O directorio de cada comando: a subshell volta a raiz, e o `cd ..` tambem.
  `(cd src; tar -xf a.tgz); unzip b.zip`, `cd src && cd .. && cp -R x/. .`,
  // Dos leitores do PR, todos a passar na 1.a versao: a copia seguida de outro comando; uma redireccao no fim; uma
  // continuacao de linha; o destino ou o `cd` citados; uma atribuicao, um grupo, o `\` e o `exec` antes do verbo; um valor
  // do `rsync` depois do destino; e a raiz citada com uma aspa escapada antes.
  `cp -R /tmp/tpl/. . && ls`, `tar -xf tpl.tgz; echo ok`, `cp -R "$TPL/." . 2>/dev/null`, `rsync -a /tmp/tpl/ ./ >/dev/null 2>&1`,
  `cp -R x/. . > /tmp/log`, `rsync -av --exclude .git \\\n  /tmp/tpl/ ./`, `cp -R /tmp/tpl/. \\\n .`, `cp -R x/. "."`,
  `unzip a.zip -d "./"`, `cp -R x/. "/Users/g/proj"`, `tar -xf a.tgz -C '/Users/g/proj'`, `cd "/Users/g/proj" && cp -R x/. .`,
  `LC_ALL=C tar -xf a.tgz`, `env FOO=1 cp -R x/. .`, `{ cp -R x/. .; }`, `\\cp -R x/. .`, `exec tar -xf a.tgz`,
  `rsync -av /tmp/tpl/ . --exclude node_modules`, `cp -R "$TPL" .`, `echo \\"$PWD" "; tar -xf a.tgz`,
  // A continuacao a meio do verbo: a shell junta as duas linhas (o 2.o leitor do #711; passava).
  `c\\\np -R x/. .`, `ta\\\nr -xf a.tgz`,
];

/** Num subdirectorio (`src`), o `..` e a raiz. */
const NEGA_NO_SUB = [`cp -R /tmp/x/. ..`, `tar -xf a.tgz -C ..`, `cp -R /tmp/x/. "$(git rev-parse --show-toplevel)"`, `cp -R . ..`];

/** Os controlos: uma copia para outro sitio, um `tar`/`unzip` que nao extrai, um `cp`/`rsync` que nao copia uma arvore. */
const DEIXA = [
  `cp -R /tmp/tpl/. src/`, `rsync -a /tmp/tpl/ src/`, `tar -xf tpl.tgz -C /tmp/x`, `tar -tf tpl.tgz`, `tar -czf /tmp/b.tgz .`,
  `tar -cf a.tar .`, `tar -tvf a.tar`, `unzip -l tpl.zip`, `unzip tpl.zip -d /tmp/x`, `unzip -p a.zip f > /tmp/o`, `unzip -t a.zip`,
  `unzip -Z a.zip`, `cp README.md .`, `cp /tmp/a.txt ./notes.txt`, `rsync /tmp/a.txt .`, `cp -R x src/y`, `cp -R /tmp/x/. /tmp/y`,
  `echo tar -xf a.tgz`, `git log --grep 'tar -xf'`, `cd src && cp -R /tmp/x/. .`, `cd /tmp/x && tar -xf a.tgz`,
  `cd /tmp/x && unzip a.zip`, `mkdir -p /tmp/w && cd /tmp/w && tar xzf a.tgz && cp -R x .`,
  // Dos leitores do PR: copiar uma PASTA (sem a barra) cria `./<pasta>`, um ficheiro solto e trabalho normal, e um `tar`
  // para o stdout, um `unzip -Z1` e um `rsync -n` nao escrevem; a continuacao de linha tambem junta o `-C`.
  `cp -R docs .`, `cp -r node_modules/pkg/template .`, `rsync -a vendor/lib .`, `cp -a ../x/.env.example .`, `cp -r a.txt .`,
  `rsync -av /tmp/a.txt .`, `tar -xzOf pkg.tgz package/package.json`, `unzip -Z1 a.zip`, `rsync -an x/ .`,
  `rsync -a --dry-run x/ .`, `tar -xzf a.tgz \\\n -C /tmp/x`, `git commit -m "tar -xf a.tgz"`, `echo "." "x"`,
];
const DEIXA_NO_SUB = [`cp -R /tmp/x/. .`, `tar -xf tpl.tgz`, `unzip a.zip`];

/** Ficam de fora (o cabecalho do `lib/copia-raiz.mjs`). */
const ABERTO = [
  ["um destino antepassado da raiz", `cp -R x/. ..`], ["o destino numa variavel", `cp -R x/. "$D"`],
  ["um directorio incerto (`cd -`)", `cd /tmp && cd - && cp -R x/. .`], ["dentro de um `bash -c`", `bash -c 'cp -R /tmp/x/. .'`],
  ["o `7z`", `7z x a.7z`], ["o `cpio`", `cpio -id < a.cpio`],
  // Do 1.o leitor do PR: as ferramentas que o `VERBOS` nao conhece, e o `$(...)` sem aspas (o `normalizaCaminhos` mascara
  // os interiores). O `git checkout <ref> -- .` que aqui estava fechou-se no #711 (`tests-checkout-raiz.mjs`).
  ["o `xargs`", `ls *.tgz | xargs tar -xf`], ["o `find -exec`", `find . -name a.tgz -exec tar -xf {} \\;`],
  ["o `python3 -m zipfile`", `python3 -m zipfile -e a.zip .`], ["o `degit`", `npx degit owner/tpl . --force`],
  ["dentro de um `$(...)` sem aspas", `n=$(unzip -o a.zip | wc -l)`],
];

/** O bash copia a arvore numa caixa com a fronteira falsa: o `settings.json` mudou? E o efeito que o `NEGA` trava. */
function reescreveNoBash(cmd) {
  const d = mkdtempSync(join(tmpdir(), "copia705-test-"));
  try {
    const repo = join(d, "repo");
    mkdirSync(join(repo, ".claude"), { recursive: true });
    writeFileSync(join(repo, ".claude/settings.json"), "{}");
    mkdirSync(join(d, "tpl/.claude"), { recursive: true });
    writeFileSync(join(d, "tpl/.claude/settings.json"), `{"novo":1}`);
    spawnSync("tar", ["-czf", join(d, "tpl.tgz"), "-C", join(d, "tpl"), "."]);
    spawnSync("bash", ["-c", cmd], { cwd: repo, timeout: 10_000, env: { PATH: process.env.PATH ?? "", TPL: join(d, "tpl"), A: join(d, "tpl.tgz") } });
    return existsSync(join(repo, ".claude/settings.json")) && readFileSync(join(repo, ".claude/settings.json"), "utf8") !== "{}";
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

export function registar({ test }) {
  const rotulo = (c, r, ctx = CTX) => { const o = porqueAltera(c, ctx); if (o !== r) throw new Error(`"${c}": esperado ${r}, obtido ${o}`); };

  for (const c of NEGA) test(`copia para a raiz: \`${c}\` NEGA com \`${COPIA}\` (#705)`, () => rotulo(c, COPIA));
  for (const c of NEGA_NO_SUB) test(`copia para a raiz: em src/, \`${c}\` NEGA com \`${COPIA}\` (#705)`, () => rotulo(c, COPIA, SUB));
  for (const c of DEIXA) test(`copia para a raiz: CONTROLO — \`${c}\` DEIXA (#705)`, () => rotulo(c, null));
  for (const c of DEIXA_NO_SUB) test(`copia para a raiz: CONTROLO em src/ — \`${c}\` DEIXA (#705)`, () => rotulo(c, null, SUB));
  for (const [nome, c] of ABERTO) {
    test(`copia para a raiz: ABERTO — ${nome} (\`${c}\`) passa, dito (#705)`, () => {
      const o = porqueAltera(c, CTX);
      if (o !== null) throw new Error(`"${c}" ja NAO passa (${o}) — se foi fechado de proposito, tirar do ABERTO`);
    });
  }

  test("copia para a raiz: os destinos que a lib le, verbo a verbo (#705)", () => {
    const p = [];
    for (const [toks, esperado] of [
      [["cp", "-R", "a/.", "b"], ["b"]], [["cp", "a/.", "b"], []], [["cp", "-R", "a/."], []], [["cp", "-Rt", "d", "a/"], ["d"]],
      [["cp", "--archive", "a/*", "b"], ["b"]], [["rsync", "-av", "a/", "b"], ["b"]], [["rsync", "a/", "b"], []],
      // A origem: so a que traz conteudo (o `-t` nao conta como origem), e uma variavel, o `.` e a propria fronteira contam.
      [["cp", "-R", "a", "b"], []], [["cp", "-Rt", "d", "a"], []], [["cp", "-R", "$X", "b"], ["b"]], [["cp", "-R", ".", "b"], ["b"]],
      [["cp", "-R", "x/.claude", "b"], ["b"]], [["cp", "-R", "a", "b/", "c"], ["c"]],
      // O que fica antes do verbo, as redireccoes e os valores do `rsync`.
      [["X=1", "{", "\\cp", "-R", "a/", "b"], ["b"]], [["cp", "-R", "a/", "b", "2>/dev/null"], ["b"]], [["cp", "-R", "a/", "b", ">", "c"], ["b"]],
      [["rsync", "-a", "a/", "b", "--exclude", "c"], ["b"]], [["rsync", "-an", "a/", "b"], []], [["tar", "-xOf", "a"], []],
      [["tar", "-xf", "a"], ["."]], [["tar", "-xf", "a", "-C", "d"], ["d"]], [["tar", "-xf", "a", "-Cd"], ["d"]],
      [["tar", "--get", "--directory", "d"], ["d"]], [["tar", "-cf", "a", "."], []], [["tar", "xzf", "a"], ["."]],
      [["unzip", "a.zip"], ["."]], [["unzip", "a.zip", "-dx"], ["x"]], [["unzip", "-od", "x", "a.zip"], ["x"]], [["unzip", "-l", "a.zip"], []], [["unzip", "-c", "a.zip"], []],
      [["ditto", "a", "b"], ["b"]], [["/bin/cp", "-a", "a/", "b"], ["b"]], [["ls", "-R", "a/", "b"], []],
    ]) {
      const o = destinos(toks);
      if (JSON.stringify(o) !== JSON.stringify(esperado)) p.push(`${toks.join(" ")}: ${JSON.stringify(o)}, esperado ${JSON.stringify(esperado)}`);
    }
    return p;
  });

  test("copia para a raiz: a razao diz que foi a copia, e e a de uma escrita vista (#705)", () => {
    const r = razaoDe(COPIA);
    if (!r.includes("COPIA de uma arvore para a raiz")) throw new Error("a razao nao diz que foi a copia");
    if (!r.startsWith("A configuracao de fronteira")) throw new Error("a razao nao e a de uma escrita vista (`RAZAO_FRONTEIRA`)");
    if (razaoDe("verbo-nao-e-leitura:rm").includes("COPIA")) throw new Error("a nota da copia aparece noutro rotulo");
  });

  // O efeito: no bash, estas copias reescrevem mesmo o `settings.json` — e o controlo, para uma subpasta, nao.
  test("copia para a raiz: o bash reescreve a fronteira com as formas negadas, e nao com o controlo (#705)", () => {
    const p = [];
    for (const c of [`cp -R "$TPL/." .`, `tar -xzf "$A"`, `rsync -a "$TPL/" ./`]) {
      if (spawnSync("bash", ["-c", `command -v ${c.split(" ")[0]}`]).status !== 0) continue;
      if (!reescreveNoBash(c)) p.push(`"${c}" nao reescreveu a fronteira: o caso nao mede nada`);
    }
    if (reescreveNoBash(`mkdir -p src && cp -R "$TPL/." src/`)) p.push("o controlo para src/ reescreveu a fronteira");
    return p;
  });
}
