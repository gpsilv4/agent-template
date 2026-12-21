/**
 * Testes do Guard 25 (a marca `.agent/.template-version` no formato de `lib/marca.mjs`, #722) — {{PROJECT_NAME}}
 *
 * Espelha `guards/marca.mjs`. NAO e um entry point: o `test-guards.mjs` descobre-o em disco e chama `registar()`.
 * Cada caso MONTA um derivado completo (`bootstrapado`) e escreve a marca de que depende (`TP3`): o template nu nao tem
 * marca, e um derivado tem a SUA (e o seu `processo:`, e talvez nenhum `TEMPLATE_VERSION`). O `processo:` de cada marca
 * e o que os workflows da sandbox dao, calculado no setup; os casos do "template por estrear" so correm no template. Os dois niveis sao o que se mede: o que o §4 do `/upgrade` NAO corrige reprova (`code: 1`, contra as linhas
 * WARN); o que ele corrige e NOTE (`code: 0`, sem aviso novo). Cada regra tem o caso que a dispara e o que a deixa
 * calada — as marcas sinteticas tem as FORMAS das marcas dos derivados de 17 dez, nunca o conteudo deles.
 */
import { readdirSync, rmSync } from "fs";
import { join } from "path";
import { pathToFileURL } from "url";
import { test, writeF, registarResultado, ROOT } from "./harness/test-harness.mjs";
import { bootstrapado } from "./harness/projeto-derivado.mjs";
import { WORKFLOWS_DO_TEMPLATE, WORKFLOWS_MINIMO, processoDe, urlCanonico, semCredenciais, linhasDaMarca } from "../lib/marca.mjs";
import { ehDerivado } from "../lib/derivado.mjs";
import { guardMarca } from "../guards/marca.mjs";
import { leOuNull } from "../lib/ficheiros.mjs";
import { listasDoMinimo } from "../lib/derivado-maduro.mjs";
import { podaWorkflows } from "../lib/ciclo-workflows.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error(
    "tests-marca.mjs nao e um entry point: nao corre testes por si.\n" +
      "Correr `node .agent/scripts/tests/test-guards.mjs`."
  );
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

const SHA = "abc1234abc1234abc1234abc1234abc1234abcde";
const URL = "https://github.com/dono/template.git";
// O `processo:` que os workflows da sandbox dao, e um que eles NAO dao: escritos no setup (num derivado podado, os
// workflows sao outros, `TP3`).
const CERTO = "@processo@";
const ERRADO = "@outro-processo@";
/** A marca canonica, com `trocas` por chave (`null` tira a linha) e `mais` linhas no fim. */
const marca = (trocas = {}, mais = "") => {
  const v = { commit: SHA, versao: "v0.64.1", template: URL, data: "2026-12-17", processo: CERTO, ...trocas };
  return Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => `${k}: ${x}`).join("\n") + "\n" + mais;
};
/** Um derivado completo com a marca `m`; `antes` mexe nos workflows antes de o `processo:` se calcular. */
const comMarca = (m, antes = () => {}) => (dir) => {
  bootstrapado(dir);
  antes(dir);
  const p = processoDe(readdirSync(join(dir, ".agent/workflows")).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)));
  writeF(dir, ".agent/.template-version", m.replaceAll(CERTO, p).replaceAll(ERRADO, p === "completo" ? "minimo" : "completo"));
};
const W = (s) => `Guard 25: .agent/.template-version — ${s}`;

export function registar() {
  const ler = (rel) => leOuNull(join(ROOT, rel));
  // --- Os estados do repo -------------------------------------------------------------------------------------------
  test("G25: no formato, OK", comMarca(marca()), { code: 0, includes: ["Guard 25: a marca no formato (5 chaves)"], excludes: ["NOTE  Guard 25: .agent/.template-version"] });
  test("G25: um derivado sem marca (sem o BOOTSTRAP.md) da NOTE", (dir) => {
    bootstrapado(dir);
    rmSync(join(dir, ".agent/.template-version"));
    rmSync(join(dir, ".agent/BOOTSTRAP.md"), { force: true });
  }, { code: 0, includes: ["NOTE  Guard 25: derivado sem `.agent/.template-version`"] });
  // O derivado que nunca escreveu a marca nem apagou o bootstrap (o C de 17 dez): o CLAUDE.md sem placeholders.
  // Pela funcao, e nao numa sandbox: um repo com o bootstrap e os placeholders substituidos poe outros guards a avisar
  // (o 21, por exemplo), e a sandbox mediria esses. Com o seu controlo: o CLAUDE.md COM um placeholder fica no SKIP.
  const doGuard = (claude, workflows = WORKFLOWS_MINIMO) => {
    const saida = [];
    guardMarca({
      read: (p) => (p === "CLAUDE.md" ? claude : null),
      warn: (m) => saida.push(`WARN ${m}`), note: (m) => saida.push(`NOTE ${m}`), ok: (m) => saida.push(`OK ${m}`), skip: (m) => saida.push(`SKIP ${m}`),
      ehDerivado: () => false, listDir: () => workflows,
    });
    return saida.join("\n");
  };
  registarResultado("G25: com o BOOTSTRAP.md, sem marca e o CLAUDE.md preenchido, da NOTE (parece um derivado; o C)", (() => {
    const preenchido = doGuard("# Meu Projeto\n");
    const virgem = doGuard("# {{" + "PROJECT_NAME}}\n");
    return [
      ...(/^NOTE Guard 25: o `BOOTSTRAP.md` existe e nao ha/m.test(preenchido) ? [] : [`preenchido: ${preenchido}`]),
      ...(/^SKIP Guard 25 \(a marca\) — template por estrear/m.test(virgem) && !virgem.includes("NOTE") ? [] : [`controlo, com placeholder: ${virgem}`]),
    ];
  })());
  // O mesmo derivado C sem um essencial: o aviso corre tambem aqui (#529, o leitor 2). Controlo: o template por estrear
  // (com placeholders) com os mesmos workflows nao avisa — e o template, e o Guard 25 salta.
  registarResultado("G25: o derivado C (com o BOOTSTRAP.md, sem marca) sem o `review` reprova; o template por estrear nao", (() => {
    const semReview = WORKFLOWS_MINIMO.filter((w) => w !== "review");
    const c = doGuard("# Meu Projeto\n", semReview);
    const virgem = doGuard("# {{" + "PROJECT_NAME}}\n", semReview);
    return [
      ...(/^WARN Guard 25: workflow essencial em falta — `review`/m.test(c) ? [] : [`o C: ${c}`]),
      ...(virgem.includes("essencial") ? [`controlo, o template: ${virgem}`] : []),
    ];
  })());
  // O repo como esta, so no template: num derivado a copia tem a marca e o CLAUDE.md preenchido (o `comoTemplate` nao
  // repoe os placeholders), e o caso e o da funcao acima, com o seu controlo.
  if (!ehDerivado((rel) => leOuNull(join(ROOT, rel)))) {
    test("G25: no template por estrear, SKIP", null, { code: 0, includes: ["SKIP  Guard 25 (a marca) — template por estrear"] });
    test("G25: controlo — o template (com placeholders) nao e confundido com um derivado", null, { code: 0, excludes: ["parece um derivado sem marca"] });
  }
  test("G25: o `.agent/TEMPLATE_VERSION` num derivado da NOTE", (dir) => {
    comMarca(marca())(dir);
    writeF(dir, ".agent/TEMPLATE_VERSION", "v0.64.1\n");
  }, { code: 0, includes: ["NOTE  Guard 25: `.agent/TEMPLATE_VERSION` num derivado"] });
  test("G25: controlo — sem o `.agent/TEMPLATE_VERSION`, calado", (dir) => {
    comMarca(marca())(dir);
    rmSync(join(dir, ".agent/TEMPLATE_VERSION"), { force: true });
  }, { code: 0, excludes: ["`.agent/TEMPLATE_VERSION` num derivado"] });

  // --- Reprova: o que o §4 nao corrige ------------------------------------------------------------------------------
  test("G25: um comentario reprova (a forma do derivado A)", comMarca(marca({ modo: "parcial" }, "# modo parcial: porque\n")), { code: 1, includes: [W("linha 7 e um comentario")] });
  test("G25: uma chave desconhecida reprova (`nota:`, o `sha:` das fixtures antigas)", comMarca(marca({}, "nota: abc1234\n")), { code: 1, includes: [W("linha 6: chave desconhecida `nota:`")] });
  test("G25: uma chave repetida reprova", comMarca(marca({}, "versao: v0.64.0\n")), { code: 1, includes: [W("linha 6: `versao:` repetida")] });
  test("G25: uma linha que nao e `chave: valor` reprova", comMarca(marca({}, "upgrade de v0.64.0\n")), { code: 1, includes: [W("linha 6 nao e `chave: valor`")] });
  test("G25: `modo:` fora dos valores reprova (o nome do outro eixo)", comMarca(marca({ modo: "minimo" })), { code: 1, includes: [W("`modo: minimo` nao e")] });
  test("G25: `fronteira:` sem `modo: parcial` reprova", comMarca(marca({ modo: "completo", fronteira: "v0.64.0" })), { code: 1, includes: [W("`fronteira:` sem `modo: parcial`")] });
  test("G25: `fronteira:` mal formada reprova", comMarca(marca({ modo: "parcial", fronteira: "0.64.0" })), { code: 1, includes: [W("`fronteira: 0.64.0` nao e `vX.Y.Z")] });
  test("G25: `fronteira:` igual a `versao:` reprova", comMarca(marca({ modo: "parcial", fronteira: "v0.64.1" })), { code: 1, includes: [W("`fronteira: v0.64.1` nao e anterior a `versao: v0.64.1`")] });
  test("G25: `fronteira:` mais recente que `versao:` reprova (v0.10.0 > v0.9.9, por numero)", comMarca(marca({ versao: "v0.9.9", modo: "parcial", fronteira: "v0.10.0" })), { code: 1, includes: [W("`fronteira: v0.10.0` nao e anterior")] });
  test("G25: controlo — `fronteira:` anterior, com `modo: parcial`, passa (a forma do derivado E)", comMarca(marca({ modo: "parcial", fronteira: "v0.64.0" })), { code: 0, includes: ["Guard 25: a marca no formato (7 chaves)"] });

  // --- NOTE: o que o §4 corrige -------------------------------------------------------------------------------------
  // O §4 reescreve `commit`, `versao`, `template`, `data` e `processo`: mal formados sao NOTE, e nao param o §3 (B1).
  test("G25: sem `commit:` da NOTE", comMarca(marca({ commit: null })), { code: 0, includes: ["NOTE  " + W("sem `commit:`")] });
  test("G25: um `commit:` curto da NOTE", comMarca(marca({ commit: "abc1234" })), { code: 0, includes: ["NOTE  " + W("`commit: abc1234` nao e um SHA de 40 hex")] });
  test("G25: `versao: desconhecida` da NOTE (o bootstrap antigo)", comMarca(marca({ versao: "desconhecida" })), { code: 0, includes: ["NOTE  " + W("`versao: desconhecida` nao e `vX.Y.Z[-pre]`")] });
  test("G25: controlo — uma `versao:` de pre-release (uma tag que o `/upgrade` aceita) passa calada", comMarca(marca({ versao: "v0.65.0-rc.1" })), { code: 0, excludes: ["NOTE  " + W("`versao:")] });
  test("G25: `data:` mal formada da NOTE", comMarca(marca({ data: "17/12/2026" })), { code: 0, includes: ["NOTE  " + W("`data: 17/12/2026` nao e `AAAA-MM-DD`")] });
  test("G25: `processo:` fora dos valores da NOTE (o nome do outro eixo)", comMarca(marca({ processo: "parcial" })), { code: 0, includes: ["NOTE  " + W("`processo: parcial` nao e")] });
  // `commit: desconhecido` NAO e o Modo B quando ha `versao:` (#529): a mensagem diz qual dos dois, e cada um e o
  // controlo do outro.
  test("G25: `commit: desconhecido` com `versao:` da NOTE (resolve-se pela tag, nao e o Modo B)", comMarca(marca({ commit: "desconhecido" })), { code: 0, includes: ["NOTE  " + W("`commit: desconhecido` — o proximo `/upgrade` resolve-o pela `versao:`")], excludes: ["Modo B"] });
  test("G25: `commit: desconhecido` sem `versao:` da NOTE (o Modo B)", comMarca(marca({ commit: "desconhecido", versao: null })), { code: 0, includes: ["NOTE  " + W("`commit: desconhecido` — o proximo `/upgrade` e o Modo B")] });
  test("G25: sem `versao:` da NOTE (a forma do derivado B)", comMarca(marca({ versao: null })), { code: 0, includes: ["NOTE  " + W("sem `versao:`")] });
  test("G25: sem `template:` da NOTE", comMarca(marca({ template: null })), { code: 0, includes: ["NOTE  " + W("sem `template:`")] });
  test("G25: sem `data:` da NOTE", comMarca(marca({ data: null })), { code: 0, includes: ["NOTE  " + W("sem `data:`")] });
  test("G25: o URL `git@` da NOTE (a forma de B e E)", comMarca(marca({ template: "git@github.com:dono/template.git" })), { code: 0, includes: ["NOTE  " + W("`template: git@github.com:dono/template.git` nao esta na forma")] });
  test("G25: o URL sem `.git` da NOTE (a forma do derivado G)", comMarca(marca({ template: "https://github.com/dono/template" })), { code: 0, includes: ["NOTE  " + W("`template: https://github.com/dono/template` nao esta na forma")] });
  test("G25: um caminho local no `template:` da NOTE", comMarca(marca({ template: "/um/clone" })), { code: 0, includes: ["NOTE  " + W("`template: /um/clone` nao esta na forma")] });
  test("G25: sem `processo:` da NOTE", comMarca(marca({ processo: null })), { code: 0, includes: ["NOTE  " + W("sem `processo:`")] });
  test("G25: o `processo:` que nao bate com os workflows da NOTE", comMarca(marca({ processo: ERRADO })), { code: 0, includes: ["NOTE  " + W("`processo: "), "`, mas os workflows em `.agent/workflows/` dao `"] });
  test("G25: a ordem antiga (`template` antes de `versao`) da NOTE (a forma de A e G)", comMarca(`commit: ${SHA}\ntemplate: ${URL}\nversao: v0.64.1\ndata: 2026-12-17\nprocesso: ${CERTO}\n`), {
    code: 0,
    includes: ["NOTE  " + W("as chaves estao por `commit, template, versao, data, processo`")],
  });

  // --- Um workflow ESSENCIAL em falta (#529) ------------------------------------------------------------------------
  // Podado como a §2.6 poda (o ficheiro, os wrappers, as linhas e o numero), para o Guard 6/7/9/12e nao avisarem: o
  // WARN e o do Guard 25, e mais nada. Fora da marca: corre tambem num derivado SEM ela.
  const ESSENCIAL = "Guard 25: workflow essencial em falta — `review`";
  test("G25: um derivado sem o `review` (um essencial) reprova", comMarca(marca(), (d) => podaWorkflows(d, ["review"])), { code: 1, includes: [ESSENCIAL] });
  test("G25: controlo — sem o `grill` (podavel), calado", comMarca(marca(), (d) => podaWorkflows(d, ["grill"])), { code: 0, excludes: ["workflow essencial em falta"] });
  test("G25: sem marca e sem o `review`, reprova na mesma (nao e um defeito da marca)", (dir) => {
    bootstrapado(dir);
    podaWorkflows(dir, ["review"]);
    rmSync(join(dir, ".agent/.template-version"));
    rmSync(join(dir, ".agent/BOOTSTRAP.md"), { force: true });
  }, { code: 1, includes: [ESSENCIAL], anyOut: ["NOTE  Guard 25: derivado sem `.agent/.template-version`"] });
  // Sem a pasta inteira e a poda extrema: faltam os cinco (o `grava-marca` ja o dizia assim, o leitor 2 do #529a).
  registarResultado("G25: sem a pasta dos workflows (`listDir` nulo), faltam os cinco essenciais", (() => {
    const corre = (listDir) => {
      const saida = [];
      guardMarca({ read: () => null, warn: (m) => saida.push(m), note: () => {}, ok: () => {}, skip: () => {}, ehDerivado: () => true, listDir });
      return saida.join("\n");
    };
    return [
      ...(corre(() => null).includes("em falta — `debug`, `deploy`, `plan`, `review`, `upgrade`") ? [] : ["com `listDir` nulo, nao listou os cinco"]),
      ...(corre(() => WORKFLOWS_MINIMO).includes("essencial") ? ["controlo: com os cinco, avisou"] : []),
      ...(corre(() => ["plan"]).includes("em falta — `debug`, `deploy`, `review`, `upgrade`") ? [] : ["controlo: com so o `plan`, devia listar os outros quatro"]),
    ];
  })());
  // A frase do processo minimo do `BOOTSTRAP.md` e a lista da lib dizem o mesmo (so no template: o BOOTSTRAP e apagado
  // no fim do bootstrap). Com o seu controlo: sem o `upgrade` na prosa, a comparacao reprova.
  if (!ehDerivado(ler)) {
    const iguais = (texto) => {
      const { essenciais, podar } = listasDoMinimo(texto);
      return [...essenciais].sort().join() === [...WORKFLOWS_MINIMO].sort().join() &&
        [...podar].sort().join() === WORKFLOWS_DO_TEMPLATE.filter((w) => !WORKFLOWS_MINIMO.includes(w)).sort().join();
    };
    const bootstrap = ler(".agent/BOOTSTRAP.md");
    registarResultado("marca: os essenciais e os podaveis da frase do BOOTSTRAP.md sao os de WORKFLOWS_MINIMO", [
      ...(iguais(bootstrap) ? [] : [`a frase: ${JSON.stringify(listasDoMinimo(bootstrap))}`]),
      ...(iguais(bootstrap.replace("`deploy`, `upgrade`", "`deploy`")) ? ["controlo: sem o `upgrade` na frase, passou"] : []),
    ]);
  }

  // --- A lista dos workflows do template nao envelhece --------------------------------------------------------------
  // So no template: num derivado a pasta e a dele (podada, ou com workflows proprios), e a lista e a da versao de onde
  // veio. Quem acrescenta um workflow ao template tem de a acrescentar aqui, ou o `processo: completo` mente.
  if (!ehDerivado(ler)) {
    const emDisco = readdirSync(join(ROOT, ".agent/workflows")).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)).sort();
    registarResultado("G25: o WORKFLOWS_DO_TEMPLATE e o que esta em .agent/workflows/", emDisco.join() === [...WORKFLOWS_DO_TEMPLATE].sort().join() ? [] : [`em disco: ${emDisco.join(", ")}; na lista: ${WORKFLOWS_DO_TEMPLATE.join(", ")}`]);
  }

  // --- As funcoes do formato ----------------------------------------------------------------------------------------
  const espera = (ok, msg) => (ok ? [] : [msg]);
  registarResultado("marca: o processo calculado (minimo, completo, a-medida; os proprios nao contam)", [
    ...espera(processoDe(WORKFLOWS_DO_TEMPLATE) === "completo", "todos devia ser completo"),
    ...espera(processoDe([...WORKFLOWS_DO_TEMPLATE, "o-meu"]) === "completo", "um workflow proprio a mais devia continuar completo"),
    ...espera(processoDe(WORKFLOWS_MINIMO) === "minimo", "os 5 deviam ser minimo"),
    ...espera(processoDe([...WORKFLOWS_MINIMO, "o-meu"]) === "minimo", "os 5 e um proprio deviam ser minimo"),
    ...espera(processoDe([...WORKFLOWS_MINIMO, "grill"]) === "a-medida", "os 5 e o grill deviam ser a-medida"),
    ...espera(processoDe(WORKFLOWS_MINIMO.slice(1)) === "a-medida", "4 dos 5 deviam ser a-medida"),
    ...espera(processoDe(WORKFLOWS_DO_TEMPLATE.filter((w) => w !== "audit")) === "a-medida", "sem o audit devia ser a-medida"),
  ]);
  registarResultado("marca: o URL canonico (git@ e sem .git convertem; um caminho local e null)", [
    ...espera(urlCanonico("git@github.com:dono/r.git") === "https://github.com/dono/r.git", "git@"),
    ...espera(urlCanonico("https://github.com/dono/r") === "https://github.com/dono/r.git", "sem .git"),
    ...espera(urlCanonico("https://github.com/dono/r.git") === "https://github.com/dono/r.git", "ja canonico"),
    ...espera(urlCanonico("/um/caminho") === null, "um caminho local devia ser null"),
    ...espera(urlCanonico("file:///tmp/x") === null, "file:// devia ser null"),
    ...espera(urlCanonico("https://x-access-token:segredo@github.com/dono/r.git") === "https://github.com/dono/r.git", "o token de um clone privado devia sair"),
    ...espera(semCredenciais("https://github.com/dono/r.git") === "https://github.com/dono/r.git", "controlo: um URL sem credenciais fica igual"),
  ]);
  registarResultado("marca: as linhas — o `template:` nao se parte no segundo `:`, um `#` e um comentario", (() => {
    const l = linhasDaMarca("template: https://h/o/r.git\n# nota\n\nsolta\n");
    return [
      ...espera(l[0].chave === "template" && l[0].valor === "https://h/o/r.git", `template: ${JSON.stringify(l[0])}`),
      ...espera(l[1].comentario === "# nota", `comentario: ${JSON.stringify(l[1])}`),
      ...espera(l.length === 3 && l[2].outra === "solta", `outra: ${JSON.stringify(l[2])}`),
    ];
  })());
}
