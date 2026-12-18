/**
 * Os dois eixos tem nomes distintos na prosa do template (#530) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-guards.mjs` importa e chama `registar()`.
 *
 * "Modo" nunca e o processo: e a maquinaria (a linha `modo:` da marca: `parcial`/`completo`), ou o Modo A/B do
 * `/upgrade` (com ou sem marca; fica para o #529). O conjunto de workflows e o PROCESSO
 * (`minimo`/`completo`/`a-medida`, a linha `processo:`, #722). Antes do #530 o BOOTSTRAP chamava "modo" aos dois, e
 * quem lia a marca nao sabia de qual eixo era o `modo:`. Este teste reprova o nome antigo do processo em qualquer
 * ficheiro versionado do template (fora o CHANGELOG e os `*-archive.md`, que sao historia).
 *
 * O literal proibido monta-se SEMPRE em partes (o regex, os controlos, os nomes dos casos e estes comentarios): o
 * modulo e versionado, e escrito por extenso reprovava-se a si proprio — o precedente e o `"AP" + "99"` do
 * `tests-anti-patterns.mjs`.
 *
 * Limites escritos:
 *   - a chave da marca seguida de dois pontos e de `minimo` (um valor invalido que o `test-modo-upgrade` e o
 *     `tests-marca` usam de proposito) nao casa: o `:` impede o `\s+`. Se o regex vier a apanha-la, esses dois
 *     ficheiros passam a falsos positivos;
 *   - "modo completo" nao e procurado: e legitimo sobre a maquinaria (os blocos do CI, o `upgrade-why.md`);
 *   - o `git ls-files` nao ve um ficheiro por versionar: ate ao commit, o local nao o le; o CI le;
 *   - a palavra e o adjetivo separados por outra coisa que nao espaco (enfase partida em `**`, backticks, um slug com
 *     hifen) nao casam. Hoje nao ha nenhuma no repo (medido com `git grep`, 18 dez).
 */
import { existsSync, readFileSync } from "fs";
import { spawnSync } from "child_process";
import { join } from "path";
import { pathToFileURL } from "url";
import { registarResultado, ROOT } from "./harness/test-harness.mjs";
import { ehDerivado } from "../lib/derivado.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-nomes-dos-eixos.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence (ver `lib/registo.mjs`). */
export const entryPoint = "test-guards.mjs";

const MO = "Mo" + "do";
/** O nome antigo do processo: a palavra do eixo da maquinaria seguida de `minimo` (com ou sem acento, plural) ou de
 *  `a medida` (com `à`, hifen ou ponto). Sem distinguir maiusculas; `\s+` atravessa uma quebra de linha. */
const PADRAO = new RegExp(`${MO.toLowerCase()}s?\\s+(m[ií]nimos?|[aà]\\s?[-.]?\\s?medida)`, "giu");
/** O que fica de fora: a historia, que cita o nome antigo com razao. */
const FORA = (rel) => rel === "src/docs/CHANGELOG.md" || rel.endsWith("-archive.md");

/** Os problemas de um ficheiro: cada ocorrencia, com a linha. O texto normaliza-se em NFC antes (um "i" acentuado
 *  em NFD sao dois codigos, e o `[ií]` so ve um), como o `lib/nomes-proibidos.mjs`. */
export function problemasDe(rel, texto) {
  const t = texto.normalize("NFC");
  return [...t.matchAll(PADRAO)].map((m) => {
    const linha = t.slice(0, m.index).split("\n").length;
    return `${rel}:${linha}: \`${m[0].replace(/\s+/g, " ")}\` — o processo diz-se "processo ...", e "${MO.toLowerCase()}" e so a maquinaria (#530)`;
  });
}
/** Os ficheiros a varrer, de uma lista de `git ls-files`. */
export const aVarrer = (lista) => lista.filter((rel) => rel && !FORA(rel));

/** Uma linha injetada no texto REAL do BOOTSTRAP (o padrao `comLinha`): os controlos medem o regex no ficheiro que
 *  ele protege, e nao numa string solta. */
const lerRaiz = (rel) => {
  try {
    return readFileSync(join(ROOT, rel), "utf8");
  } catch {
    return null;
  }
};
const base = () => `${lerRaiz(".agent/BOOTSTRAP.md") ?? "# Bootstrap\n"}\n`;
const comLinha = (linha) => `${base()}${linha}\n`;
/** A linha onde a injetada comeca: um controlo so conta se o problema apontar PARA ELA (o BOOTSTRAP real pode ter
 *  outra ocorrencia, e entao o controlo passava sem medir o regex na linha que injetou). */
const linhaInjetada = () => base().split("\n").length;

export function registar() {
  // --- Os controlos: correm SEMPRE, fora da guarda do git (o SKIP nao os esconde) -----------------------------------
  const positivos = {
    "a forma do BOOTSTRAP antigo": `**${MO} minimo**`,
    "minusculas e acento": `${MO.toLowerCase()} mínimo`,
    "maiuscula no adjetivo": `${MO} Mínimo`,
    "o plural": `${MO}s mínimos`,
    "a medida, com acento grave": `${MO} à medida`,
    "a-medida, com hifen": `${MO.toLowerCase()} a-medida`,
    "partido por uma quebra de linha": `no ${MO}\nminimo`,
    "o acento em NFD": `${MO} ${"mínimo".normalize("NFD")}`,
  };
  for (const [nome, linha] of Object.entries(positivos)) {
    const p = problemasDe(".agent/BOOTSTRAP.md", comLinha(linha));
    registarResultado(`#530 controlo: ${nome} REPROVA`, p.some((x) => x.startsWith(`.agent/BOOTSTRAP.md:${linhaInjetada()}:`)) ? [] : [`nao apanhou na linha ${linhaInjetada()}: ${JSON.stringify(linha)} (${p.join(" | ")})`]);
  }
  const contra = {
    "a maquinaria completa": `${MO} completo`,
    "a chave da maquinaria": "`" + MO.toLowerCase() + ": parcial`",
    "a chave com um valor invalido (limite escrito)": "`" + MO.toLowerCase() + ": minimo`",
    "o nome novo": "processo minimo",
  };
  for (const [nome, linha] of Object.entries(contra)) {
    registarResultado(`#530 contra-controlo: ${nome} passa`, (() => {
      const p = problemasDe(".agent/BOOTSTRAP.md", comLinha(linha));
      return p.length === 0 ? [] : p;
    })());
  }
  registarResultado("#530 contra-controlo: o CHANGELOG e os arquivos ficam de fora, o resto entra", (() => {
    const fica = aVarrer(["src/docs/CHANGELOG.md", ".agent/context/backlog-archive.md", ".agent/BOOTSTRAP.md", ""]);
    return fica.join() === ".agent/BOOTSTRAP.md" ? [] : [`varreu: ${fica.join(", ")}`];
  })());
  registarResultado("#530: a linha vem certa (a 3.a linha do texto)", (() => {
    const p = problemasDe("x.md", `a\nb\n${MO} minimo\n`);
    return p.length === 1 && p[0].startsWith("x.md:3:") ? [] : [`saiu: ${p.join(" | ")}`];
  })());

  // --- O repo real: so no template, e so com git ----------------------------------------------------------------------
  if (ehDerivado(lerRaiz)) {
    console.log("  SKIP  #530: o nome antigo do processo (so no template: a prosa de um derivado e dele)");
    return;
  }
  // Sem `.git` na raiz e a copia da varredura (o `lib/tmp-limpo.mjs` exclui-o): SKIP visivel. Com `.git` (tambem um
  // worktree, onde e um ficheiro), o git TEM de responder: um `ls-files` que falha ou vem vazio reprova, e o CI
  // nunca fica com um SKIP silencioso.
  if (!existsSync(join(ROOT, ".git"))) {
    console.log("  SKIP  #530: sem git na raiz (a copia da varredura) — esta rede corre no checkout do CI");
    return;
  }
  const r = spawnSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" });
  const lista = r.status === 0 ? r.stdout.split("\0").filter(Boolean) : [];
  if (lista.length === 0) {
    registarResultado("#530: o template nao chama ao processo o nome da maquinaria", [`o \`git ls-files\` falhou ou veio vazio (status ${r.status}): ${(r.stderr ?? "").trim()}`]);
    return;
  }
  registarResultado("#530: o template nao chama ao processo o nome da maquinaria", aVarrer(lista).flatMap((rel) => problemasDe(rel, lerRaiz(rel) ?? "")));
}
