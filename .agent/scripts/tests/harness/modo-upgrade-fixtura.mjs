/**
 * As fixtures do §4 do `/upgrade` (o `grava-marca.mjs`, #722) — {{PROJECT_NAME}}
 *
 * Sairam do `test-modo-upgrade.mjs` (#723), movidas como estavam, para a suite ter espaco: o template num clone
 * numa tag, o projeto com a marca, e o §4 corrido tal como o `upgrade.md` o escreve.
 */
import { spawnSync } from "child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { WORKFLOWS_DO_TEMPLATE, WORKFLOWS_MINIMO } from "../../lib/marca.mjs";
import { leOuNull } from "../../lib/ficheiros.mjs";
import { ehDerivado } from "../../lib/derivado.mjs";
import { gitIsolado } from "./git-isolado.mjs";

const ROOT = join(import.meta.dirname, "..", "..", "..", "..");
const ler = (p) => leOuNull(join(ROOT, p));

export const UPGRADE = ler(".agent/workflows/upgrade.md") ?? "";
/** O doc do `/upgrade` parcial: o §4 de um projeto parcial vive nele (§6, #723). */
export const PARCIAL = ler("src/docs/upgrade-parcial.md");
const TPL_LINHA = "TPL=<caminho-para-um-CLONE-LOCAL-do-template>";
export const GRAVA = ler(".agent/scripts/grava-marca.mjs") ?? "";
// As libs que o escritor importa, lidas dos `import` dele: a lista a mao rebentou com a lib nova do #820 (`TP8`).
const LIBS = Object.fromEntries([...GRAVA.matchAll(/from "\.\/(lib\/[\w-]+\.mjs)"/g)].map(([, l]) => [`.agent/scripts/${l}`, ler(`.agent/scripts/${l}`) ?? ""]));

/** O bloco `bash` da seccao `## 4.` do `upgrade.md`, ou `null`. */
export function blocoDo4(texto) {
  const i = texto.search(/^## 4\./m);
  if (i < 0) return null;
  const fim = texto.slice(i + 1).search(/^## /m);
  const seccao = texto.slice(i, fim < 0 ? texto.length : i + 1 + fim);
  return /```bash\n([\s\S]*?)```/.exec(seccao)?.[1] ?? null;
}
/** O §4 de um projeto parcial (#723): o bloco `bash` da seccao `## 6.` do `upgrade-parcial.md` que tem a linha do
 *  `TPL=`, ou `null`. */
export function blocoParcial(texto) {
  const i = (texto ?? "").search(/^## 6\./m);
  if (i < 0) return null;
  return [...texto.slice(i).matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]).find((b) => b.split("\n").includes(TPL_LINHA)) ?? null;
}
/** O §4 parcial que o `corre4` corre. No template, o do doc, ou nada (os casos reprovam). Num DERIVADO sem ele (o doc
 *  traduzido, ou de antes do #723), o do `upgrade.md` com a flag, dito numa NOTE: o que se prova ai e o `grava-marca`. */
const PARCIAL_4 = (() => {
  const doDoc = blocoParcial(PARCIAL);
  if (doDoc !== null || !ehDerivado(ler)) return doDoc;
  console.log("  NOTE  sem o §4 parcial do `src/docs/upgrade-parcial.md` (§6): o §4 parcial corre o do `upgrade.md` com `--fronteira=por-aplicar`");
  return blocoDo4(UPGRADE)?.replace(/ --projeto=\.$/m, " --projeto=. --fronteira=por-aplicar") ?? null;
})();
/** Uma marca de um projeto parcial: o `modo: parcial` sozinho na linha (um `modo:` mal escrito vai pelo `upgrade.md`, e
 *  e o `grava-marca` que o recusa). */
export const ehParcial = (marca) => /^modo: *parcial[ \t\r]*$/m.test(marca);
/** A extracao do SHA do §1 (Modo A), tirada do ficheiro. */
export const extracaoDo1 = (texto) => texto.split("\n").find((l) => /^SHA=\$\(.*\.agent\/\.template-version/.test(l)) ?? null;
/** A leitura do `versao:` do §1 (a alternativa ao SHA), tirada do ficheiro. */
const versaoDo1 = (texto) => texto.split("\n").find((l) => /^V=\$\(.*\.agent\/\.template-version/.test(l)) ?? null;
/** Corre uma linha do §1 numa pasta, e devolve a variavel `nome`. */
export const le1 = (linha, nome, cwd) => spawnSync("bash", ["-c", `${linha}\nprintf '%s' "$${nome}"`], { cwd, encoding: "utf8" }).stdout;

export function git(cwd, ...args) {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", ...args], { cwd, encoding: "utf8", env: gitIsolado() });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}
export const escreve = (raiz, ficheiros) => {
  for (const [f, c] of Object.entries(ficheiros)) {
    mkdirSync(join(raiz, f, ".."), { recursive: true });
    writeFileSync(join(raiz, f), c);
  }
};
/** O escritor (o `grava`, mutado ou nao) e a lib, e os workflows `ws`. */
export const comEscritor = (grava, ws) => ({
  ".agent/scripts/grava-marca.mjs": grava,
  ...LIBS,
  ...Object.fromEntries(ws.map((w) => [`.agent/workflows/${w}.md`, `# ${w}\n`])),
});
// A marca de um derivado de antes do #722: a ordem antiga, e um caminho com uma palavra hex ANTES do `commit:`.
export const MARCA_ANTIGA = "template: /um/caminho/abc1234def\ncommit: 1111111111111111111111111111111111111111\ndata: 2026-01-01\nversao: v0.62.0\nmodo: parcial\nfronteira: v0.61.0\n";

/** O template num caminho com uma palavra hex e uma versao, numa tag ANOTADA (o SHA da tag nao e o do commit). Como
 *  fica um `git clone --branch <tag>` (#490): o HEAD destacado. `estado`: `"depois"` poe o HEAD num commit a seguir a
 *  tag; `"sujo"` deixa um ficheiro por commitar. */
export function montaTpl(raiz, estado = "tag", { grava = GRAVA, origin = null } = {}) {
  const tpl = join(raiz, "tpl-abc1234def-v9.9.9");
  escreve(tpl, { "a.md": "a\n", ...comEscritor(grava, WORKFLOWS_DO_TEMPLATE) });
  git(tpl, "init", "-q", "-b", "main");
  git(tpl, "config", "core.excludesFile", "/dev/null");
  if (origin) git(tpl, "remote", "add", "origin", origin);
  git(tpl, "add", "-A");
  git(tpl, "commit", "-q", "-m", "tpl");
  git(tpl, "tag", "-a", "v9.9.9", "-m", "v9.9.9");
  git(tpl, "switch", "-q", "--detach", "v9.9.9");
  if (estado === "depois") git(tpl, "commit", "-q", "--allow-empty", "-m", "depois");
  if (estado === "sujo") writeFileSync(join(tpl, "por-commitar.md"), "x\n");
  return tpl;
}

/** Corre o §4 num projeto de fixture: o `bloco` dado, ou o que a marca escolhe — o do `upgrade-parcial.md` (§6) numa
 *  marca parcial, com o valor `fronteira` na flag, senao o do `upgrade.md`. Devolve o que ficou: a marca, o SHA do commit
 *  da tag, o que o §1 le dela, se o `TEMPLATE_VERSION` ficou, o resultado do processo, e o `bloco` que correu. */
export function corre4({ bloco: dado, fronteira = "por-aplicar", marca = MARCA_ANTIGA, estado = "tag", ws = WORKFLOWS_MINIMO, vezes = 1, ...tplOpts } = {}) {
  const raiz = realpathSync(mkdtempSync(join(tmpdir(), "modo-upgrade-test-"))); // o `RAIZ` do escritor vem resolvido (macOS: /var -> /private/var)
  try {
    const tpl = montaTpl(raiz, estado, tplOpts);
    const sha = git(tpl, "rev-parse", "v9.9.9^{commit}");
    const proj = join(raiz, "proj");
    escreve(proj, { ".agent/.template-version": marca, ".agent/TEMPLATE_VERSION": "v0.62.0\n", ...Object.fromEntries(ws.map((w) => [`.agent/workflows/${w}.md`, "x\n"])) });
    const bloco = dado !== undefined ? dado : ehParcial(marca) ? PARCIAL_4?.replace("--fronteira=por-aplicar", `--fronteira=${fronteira}`) : blocoDo4(UPGRADE);
    if ((bloco ?? "").split("\n").filter((l) => l === TPL_LINHA).length !== 1) return { erro: `a linha \`${TPL_LINHA}\` nao aparece exatamente uma vez no §4` };
    let r;
    for (let i = 0; i < vezes; i++) r = spawnSync("bash", ["-c", bloco.replace(TPL_LINHA, `TPL=${JSON.stringify(tpl)}`)], { cwd: proj, encoding: "utf8", env: gitIsolado() });
    const nova = readFileSync(join(proj, ".agent/.template-version"), "utf8");
    const [ext, v] = [extracaoDo1(UPGRADE), versaoDo1(UPGRADE)];
    return { r, bloco, marca: nova, sha, tpl, tv: leOuNull(join(proj, ".agent/TEMPLATE_VERSION")), lido: ext && le1(ext, "SHA", proj), versao: v && le1(v, "V", proj) };
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}
// A data LOCAL (o `date +%F` de antes do #722), e nao a UTC: perto da meia-noite sao dias diferentes.
export const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
