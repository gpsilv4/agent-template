/**
 * Testes do §1 PARCIAL do `/upgrade` (#723): o diff da fronteira desde onde ela ficou — {{PROJECT_NAME}}
 *
 * O bloco vive no `src/docs/upgrade-parcial.md` §3, e corre aqui COMO ESTA ESCRITO, depois das linhas do §1 do
 * `upgrade.md` (o `$TPL`, o `$SHA` e o `$T`), tiradas do ficheiro e nunca fixadas a mao: uma mudanca no §1 chega aqui.
 * A fixture e um template com tres tags (`v1.0.0` < `v2.0.0` < `v3.0.0`, o `HEAD` na ultima) e um projeto parcial com
 * `commit:` na `v2.0.0` e `fronteira: v1.0.0`: a fronteira ficou por aplicar uma versao antes do resto.
 *
 * Prova: o que mudou na fronteira entre a `v1` e a `v2` aparece (o defeito era nao aparecer); o que saiu de uma pasta
 * da lista aparece com `D`; uma entrada NOMEADA que saiu da lista ve-se no diff do doc, e nao no `--name-status`; um
 * ficheiro do metodo nao aparece; uma `fronteira:` que o template nao tem, ou mal escrita, e o template fora de uma
 * tag, param com a mensagem, sem nenhum diff; e os caminhos do bloco sao a lista do §2. Controlos: sem a `fronteira:`
 * na marca, ou com o bloco a partir do `$SHA`, a mudanca da `v1` para a `v2` some; sem cada guarda (e com o `sed` de
 * antes), o bloco segue CALADO; um caminho a menos no bloco reprova.
 *
 * Num derivado salta, visivel e contado: o `src/docs/` pode estar traduzido, ou nao ter o doc.
 *
 * NAO e um entry point: o `test-guards.mjs` descobre-o em disco e chama `registar()`.
 */
import { join } from "path";
import { pathToFileURL } from "url";
import { spawnSync } from "child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "fs";
import { tmpdir } from "os";
import { registarResultado, ROOT } from "./harness/test-harness.mjs";
import { listaDoDoc } from "./harness/fecho-parcial.mjs";
import { gitIsolado } from "./harness/git-isolado.mjs";
// O `git` (isolado, com identidade, e que lanca) e o `escreve` das fixtures do §4: os mesmos, e nao uma copia.
import { git, escreve } from "./harness/modo-upgrade-fixtura.mjs";
import { leOuNull } from "../lib/ficheiros.mjs";
import { ehDerivado } from "../lib/derivado.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-fronteira-parcial.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

const TPL_LINHA = "TPL=<caminho-para-um-CLONE-LOCAL-do-template>";
const blocos = (texto) => [...(texto ?? "").matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]);

/** As linhas do §1 (Modo A) do `upgrade.md` ate ao `T=`, inclusive: o `$TPL`, o `$SHA` e o `$T`. */
export function linhasDo1(upgrade) {
  const b = blocos(upgrade).find((x) => x.split("\n").includes(TPL_LINHA) && /^SHA=\$\(/m.test(x));
  if (!b) return null;
  const ls = b.split("\n");
  const fim = ls.findIndex((l) => /^T=\$\(git -C "\$TPL" describe /.test(l));
  return fim < 0 ? null : ls.slice(0, fim + 1).join("\n");
}
/** O bloco do §1 parcial: o do `upgrade-parcial.md` que le a `fronteira:`. */
export const blocoDaFronteira = (doc) => blocos(doc).find((x) => /^F=\$\(sed .*fronteira:/m.test(x)) ?? null;
/** Os caminhos do `--name-status` do bloco (as linhas continuadas por `\` juntas). */
export function caminhosDoBloco(bloco) {
  const linha = (bloco ?? "").replace(/\\\n/g, " ").split("\n").find((l) => /^git -C "\$TPL" diff --name-status /.test(l));
  return linha ? linha.split(" -- ")[1].trim().split(/\s+/) : null;
}

const LIB_SAIDA = ".agent/scripts/lib/antiga.mjs";

/** O template v1 < v2 < v3 e o projeto parcial; corre o §1 e o bloco nele, com a marca `marca(shaV2)`. `depois`: o
 *  `HEAD` do template num commit a seguir a `v3.0.0` (fora de uma tag: o `$T` do §1 fica vazio). */
function corre({ do1, bloco, doc, marca, depois = false }) {
  const raiz = realpathSync(mkdtempSync(join(tmpdir(), "fronteira-parcial-test-")));
  try {
    const tpl = join(raiz, "tpl");
    const tag = (v, ficheiros, apaga = []) => {
      escreve(tpl, ficheiros);
      for (const f of apaga) rmSync(join(tpl, f));
      git(tpl, "add", "-A");
      git(tpl, "commit", "-q", "-m", v);
      git(tpl, "tag", "-a", v, "-m", v);
    };
    mkdirSync(tpl);
    git(tpl, "init", "-q", "-b", "main");
    // A `v1` lista uma lib que a `v3` tira da lista e apaga: so o diff do doc a mostra.
    const docV1 = doc.replace("<!-- fecho:inicio -->\n", `<!-- fecho:inicio -->\n- \`${LIB_SAIDA}\`\n`);
    tag("v1.0.0", { ".claude/hooks/a.mjs": "a1\n", ".claude/hooks/velho.mjs": "v\n", [LIB_SAIDA]: "x\n", ".agent/workflows/plan.md": "p1\n", "src/docs/upgrade-parcial.md": docV1 });
    tag("v2.0.0", { ".claude/hooks/a.mjs": "a2\n", ".agent/workflows/plan.md": "p2\n" });
    tag("v3.0.0", { "src/docs/upgrade-parcial.md": doc }, [".claude/hooks/velho.mjs", LIB_SAIDA]);
    git(tpl, "switch", "-q", "--detach", "v3.0.0");
    if (depois) git(tpl, "commit", "-q", "--allow-empty", "-m", "depois");
    const proj = join(raiz, "proj");
    escreve(proj, { ".agent/.template-version": marca(git(tpl, "rev-parse", "v2.0.0^{commit}")) });
    const script = `${do1.replace(TPL_LINHA, `TPL=${JSON.stringify(tpl)}`)}\n${bloco}`;
    return spawnSync("bash", ["-c", script], { cwd: proj, encoding: "utf8", env: gitIsolado() });
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}
const MARCA = (sha) => `commit: ${sha}\nversao: v2.0.0\ntemplate: /tpl\ndata: 2026-12-22\nprocesso: minimo\nmodo: parcial\nfronteira: v1.0.0\n`;
const linhasNS = (out) => out.split("\n").filter((l) => /^[A-Z]\t/.test(l));

export function registar() {
  const ler = (rel) => leOuNull(join(ROOT, rel));
  const CASOS = 13;
  if (ehDerivado(ler)) {
    console.log(`  SKIP  fronteira parcial: ${CASOS} casos — a prova corre no template: num derivado o \`src/docs/\` pode estar traduzido, ou sem o doc`);
    // Um modulo que nao regista nada reprova no registo de suites. Nao afirma nada: so diz que o salto aconteceu.
    registarResultado("fronteira parcial: num derivado salta com SKIP visivel, e nenhum caso corre", []);
    return;
  }
  let corridos = 0;
  const caso = (nome, fn) => {
    corridos++;
    let ps;
    try {
      ps = fn();
    } catch (e) {
      ps = [`rebentou: ${e instanceof Error ? e.message : String(e)}`];
    }
    registarResultado(`fronteira parcial: ${nome}`, ps);
  };
  const doc = ler("src/docs/upgrade-parcial.md");
  const do1 = linhasDo1(ler(".agent/workflows/upgrade.md"));
  const bloco = blocoDaFronteira(doc);
  const base = { do1, bloco, doc, marca: MARCA };
  const pronto = () => [...(do1 ? [] : ["o §1 (Modo A) do `upgrade.md` sem o `TPL=` ou o `T=`"]), ...(bloco ? [] : ["o `upgrade-parcial.md` sem o bloco da `fronteira:`"])];

  caso("a fronteira mudada entre a `fronteira:` e o `commit:` aparece; o metodo nao", () => {
    if (pronto().length) return pronto();
    const r = corre(base);
    const ns = linhasNS(r.stdout);
    return [
      ...(r.status === 0 ? [] : [`saiu ${r.status}: ${r.stderr}`]),
      ...(ns.includes("M\t.claude/hooks/a.mjs") ? [] : [`sem \`M .claude/hooks/a.mjs\`: ${JSON.stringify(ns)}`]),
      ...(r.stdout.includes("plan.md") ? [`listou um ficheiro do metodo: ${JSON.stringify(ns)}`] : []),
    ];
  });
  caso("o que saiu de dentro de uma pasta da lista aparece com `D`", () => {
    if (pronto().length) return pronto();
    const ns = linhasNS(corre(base).stdout);
    return ns.includes("D\t.claude/hooks/velho.mjs") ? [] : [`sem \`D .claude/hooks/velho.mjs\`: ${JSON.stringify(ns)}`];
  });
  caso("uma entrada nomeada que saiu da lista ve-se no diff do doc, e nao no `--name-status`", () => {
    if (pronto().length) return pronto();
    const out = corre(base).stdout;
    return [
      ...(out.split("\n").includes(`-- \`${LIB_SAIDA}\``) ? [] : [`o diff do doc nao tem a linha \`-- \\\`${LIB_SAIDA}\\\`\``]),
      ...(linhasNS(out).some((l) => l.includes(LIB_SAIDA)) ? ["a lib nomeada apareceu no `--name-status`"] : []),
    ];
  });
  caso("controlo: sem a `fronteira:` parte do `commit:`, e a mudanca da `v1` para a `v2` some", () => {
    if (pronto().length) return pronto();
    const r = corre({ ...base, marca: (sha) => MARCA(sha).replace("fronteira: v1.0.0\n", "") });
    const ns = linhasNS(r.stdout);
    return r.status === 0 && !ns.includes("M\t.claude/hooks/a.mjs") && ns.includes("D\t.claude/hooks/velho.mjs") ? [] : [`saiu ${r.status}: ${JSON.stringify(ns)} ${r.stderr}`];
  });
  // As tres paragens: cada uma sai != 0 com a sua mensagem, e nenhum diff corre. Sem a guarda, o defeito e o SILENCIO:
  // um diff vazio (o `HEAD` do clone esta na tag), ou desde o `commit:`, ou contra um `HEAD` que nao e uma release.
  const comFronteira = (f) => (sha) => MARCA(sha).replace("fronteira: v1.0.0", `fronteira: ${f}`);
  const PARAGENS = [
    ["uma `fronteira:` que o template nao tem", { marca: comFronteira("v0.9.9") }, "sem base no template: fronteira v0.9.9,", ['"${B:?sem base no template: fronteira $F, commit $SHA}"', '"$B"'], (r) => r.status === 0 && r.stdout.trim() === ""],
    ["uma `fronteira:` mal escrita (sem o `v`)", { marca: comFronteira("0.61.0") }, "sem base no template: fronteira 0.61.0,", ["s/^fronteira: *\\([^[:space:]]*\\)", "s/^fronteira: *\\(v[^[:space:]]*\\)"], (r) => r.status === 0 && !linhasNS(r.stdout).includes("M\t.claude/hooks/a.mjs")],
    ["o template fora de uma tag (o `$T` vazio)", { depois: true }, "sem tag v*", ['"${T:?sem tag v*}"', '"$T"'], (r) => r.status === 0 && linhasNS(r.stdout).length > 0],
  ];
  for (const [nome, opts, msg, [de, para], semGuarda] of PARAGENS) {
    caso(`${nome} para com a mensagem, e nenhum diff corre`, () => {
      if (pronto().length) return pronto();
      const r = corre({ ...base, ...opts });
      return [...(r.status !== 0 && r.stderr.includes(msg) ? [] : [`saiu ${r.status}: ${r.stderr}`]), ...(r.stdout.trim() === "" ? [] : [`correu um diff: ${r.stdout}`])];
    });
    caso(`controlo: sem a guarda, ${nome} segue calado`, () => {
      if (pronto().length) return pronto();
      const sem = bloco.replaceAll(de, para);
      if (sem === bloco) return ["a mutacao nao se aplicou (o bloco mudou?)"];
      const r = corre({ ...base, ...opts, bloco: sem });
      return semGuarda(r) ? [] : [`devia seguir calado: ${r.status} ${JSON.stringify(linhasNS(r.stdout))} ${r.stderr}`];
    });
  }
  caso("controlo: o bloco a partir do `$SHA` (o §1 de antes do #723) perde a mudanca da `v1` para a `v2`", () => {
    if (pronto().length) return pronto();
    if (!bloco.includes('"${F:-$SHA}^{commit}"')) return ["a mutacao nao se aplicou (o bloco mudou?)"];
    const ns = linhasNS(corre({ ...base, bloco: bloco.replace('"${F:-$SHA}^{commit}"', '"$SHA^{commit}"') }).stdout);
    return ns.includes("M\t.claude/hooks/a.mjs") ? ["a mudanca apareceu sem a `fronteira:`"] : [];
  });
  /** Os problemas de os caminhos do bloco nao serem a lista do §2. */
  const problemasDosCaminhos = (caminhos, lista) => {
    if (!caminhos || !lista) return [`sem ${caminhos ? "a lista do §2" : "os caminhos do `--name-status`"}`];
    const [a, b] = [new Set(caminhos), new Set(lista)];
    const falta = lista.filter((p) => !a.has(p));
    const amais = caminhos.filter((p) => !b.has(p));
    return [...(falta.length ? [`faltam no bloco: ${falta.join(" ")}`] : []), ...(amais.length ? [`a mais no bloco: ${amais.join(" ")}`] : [])];
  };
  caso("os caminhos do bloco sao a lista do §2", () => problemasDosCaminhos(caminhosDoBloco(bloco), listaDoDoc(doc)));
  caso("controlo: um caminho a menos no bloco reprova", () => {
    const c = caminhosDoBloco(bloco) ?? [];
    return problemasDosCaminhos(c.filter((p) => p !== ".githooks/"), listaDoDoc(doc)).some((p) => p.includes(".githooks/")) ? [] : ["o caminho a menos passou"];
  });
  // O controlo do SKIP: no template nunca salta.
  registarResultado(`fronteira parcial: no template correu (${CASOS} casos)`, corridos === CASOS ? [] : [`correram ${corridos} de ${CASOS}`]);
}
