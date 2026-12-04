/**
 * Os DONOS MEDIDOS da varredura (#553): as funcoes puras de `lib/donos-medidos.mjs`, a leitura dos sitios de
 * `lib/sitios.mjs` e o `corredorPorWorker` do motor (o TMPDIR por worker que o `gravar-donos.mjs` reusa).
 *
 * NAO e um entry point: o `test-guards.mjs` descobre este modulo e chama `registar()`.
 *
 * Cada caso afirma o comportamento que a Fase 0 do #553 decidiu, e falha sem ele: um conjunto vazio que nao
 * fosse `null` punha a prova do prefixo em `ORDEM DEPENDENTE` (o achado 1); um `FAIL` do teste inline final
 * atribuido ao ultimo modulo punha no conjunto um modulo inutil (o achado 5); dois workers no mesmo TMPDIR eram
 * a classe do achado ALTO do #157 (o N3).
 */
import { pathToFileURL, fileURLToPath } from "url";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { join, resolve, dirname } from "path";
import { tmpdir } from "os";
import { registarResultado } from "./harness/test-harness.mjs";
import { leDonos, filtraConjunto, atribui, conjuntos, compara, causaDoPrefixo, conselhoDoPrefixo, TECTO_FAIL } from "../lib/donos-medidos.mjs";
import { sitiosDe } from "../lib/sitios.mjs";
import { corredorPorWorker } from "../lib/varredura-paralela.mjs";
import { MARCA_MODULO, MARCA_FIM_DOS_MODULOS, MARCA_FIM_DO_DONO, DONOS_JSON } from "../lib/ordem-por-alvo.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-donos-medidos.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

const igual = (obtido, esperado, o) => (JSON.stringify(obtido) === JSON.stringify(esperado) ? [] : [`${o}: esperado ${JSON.stringify(esperado)}, obtido ${JSON.stringify(obtido)}`]);
const marca = (n) => `${MARCA_MODULO}${n} --`;

export function registar() {
  registarResultado("donos medidos: o JSON le-se, e um formato errado diz porque (sem lancar)", [
    ...igual(leDonos('{"donos":{"test-hooks.mjs":{"a.mjs":["tests-x.mjs"]}}}'), { ok: true, donos: { "test-hooks.mjs": { "a.mjs": ["tests-x.mjs"] } } }, "valido"),
    ...igual(leDonos("{ nao").ok, false, "nao e JSON"),
    ...igual(leDonos("{}").erro, "falta o objeto `donos`", "sem donos"),
    ...igual(leDonos('{"donos":{"s":{"a":"tests-x.mjs"}}}').ok, false, "uma lista que e texto"),
    ...igual(leDonos('{"donos":{"s":{"a":[1]}}}').ok, false, "uma lista com um numero"),
  ]);
  registarResultado("donos medidos: o conjunto e filtrado pelos modulos que existem, pela ordem NORMAL; vazio e `null`", [
    ...igual(filtraConjunto(["tests-c.mjs", "tests-a.mjs"], ["tests-a.mjs", "tests-b.mjs", "tests-c.mjs"]), ["tests-a.mjs", "tests-c.mjs"], "ordem normal"),
    ...igual(filtraConjunto(["tests-z.mjs"], ["tests-a.mjs"]), null, "so inexistentes"),
    ...igual(filtraConjunto([], ["tests-a.mjs"]), null, "vazio"),
    ...igual(filtraConjunto(undefined, ["tests-a.mjs"]), null, "sem entrada"),
  ]);
  registarResultado("donos medidos: a atribuicao do 1.o FAIL — inline antes, entre marcas, o ultimo modulo, e inline depois", [
    ...igual(atribui("  FAIL  x\n" + marca("tests-a.mjs")), "inline", "antes da 1.a marca"),
    ...igual(atribui([marca("tests-a.mjs"), "  PASS  y", marca("tests-b.mjs"), "  FAIL  z", marca("tests-c.mjs")].join("\n")), "tests-b.mjs", "entre marcas"),
    ...igual(atribui([marca("tests-a.mjs"), marca("tests-b.mjs"), "  FAIL  z"].join("\n")), "tests-b.mjs", "o ultimo modulo"),
    ...igual(atribui([marca("tests-a.mjs"), marca("tests-b.mjs"), MARCA_FIM_DOS_MODULOS, "  FAIL  z"].join("\n")), "inline-depois", "depois do fim dos modulos"),
    ...igual(atribui([marca("tests-a.mjs"), "  PASS  y"].join("\n")), null, "sem FAIL"),
    ...igual(atribui([marca("tests-a.mjs"), "FAILED a ler", "  FAIL  z"].join("\n")), "tests-a.mjs", "so o FAIL com espaco conta"),
  ]);
  registarResultado("donos medidos: os conjuntos a gravar — so modulos, sem repetidos, pela ordem normal, e sem alvos vazios", igual(
    conjuntos([{ alvo: "b", modulo: "tests-c.mjs" }, { alvo: "b", modulo: "tests-a.mjs" }, { alvo: "b", modulo: "tests-c.mjs" }, { alvo: "a", modulo: "inline" },
      { alvo: "c", modulo: "inline-depois" }, { alvo: "c", modulo: null }, { alvo: "a", modulo: "tests-a.mjs" }], ["tests-a.mjs", "tests-b.mjs", "tests-c.mjs"]),
    { a: ["tests-a.mjs"], b: ["tests-a.mjs", "tests-c.mjs"] }, "conjuntos"));
  // A causa separa o que a recusa tem de separar: so um FAIL aponta para a ordem (3 dez: duas corridas recusaram sem
  // dizer o que falhou, e era a carga). Cada ramo com o seu caso; o tecto de tres linhas tambem.
  const fim = `${MARCA_FIM_DO_DONO}`;
  registarResultado("donos medidos: a causa de uma prova do prefixo reprovada — passou, timeout, verde sem marca, as linhas FAIL (ate 3), rebentou", [
    ...igual(causaDoPrefixo({ ok: true, out: `x\n${fim}\n` }, 60_000), null, "passou"),
    ...igual(causaDoPrefixo({ ok: false, timeout: true, out: `  FAIL  a\n` }, 90_400), "timeout: nao terminou em 90 s", "timeout primeiro"),
    ...igual(causaDoPrefixo({ ok: true, out: "x\n" }, 60_000), "verde mas sem a marca do fim do dono", "sem marca"),
    ...igual(causaDoPrefixo({ ok: false, out: "  PASS  p\n  FAIL  a\nFAILED\n  FAIL  b\n  FAIL  c\n  FAIL  d\n" }, 60_000), "FAIL  a | FAIL  b | FAIL  c", "as linhas FAIL"),
    ...igual(causaDoPrefixo({ ok: false, out: "rebentou\n" }, 60_000), "saiu sem nenhum FAIL (rebentou)", "sem FAIL"),
    ...igual(TECTO_FAIL, 3, "o tecto"),
  ]);
  // O conselho segue a causa: so FAIL/timeout falam de ORDEM DEPENDENTE e da carga (leitor 1 do #553).
  registarResultado("donos medidos: o conselho de uma prova reprovada segue a causa — FAIL/timeout, sem marca, rebentou", [
    ...igual(conselhoDoPrefixo("FAIL  a").includes("ORDEM DEPENDENTE"), true, "FAIL"),
    ...igual(conselhoDoPrefixo("timeout: nao terminou em 90 s").includes("ORDEM DEPENDENTE"), true, "timeout"),
    ...igual(/registo\.mjs/.test(conselhoDoPrefixo("verde mas sem a marca do fim do dono")) && !conselhoDoPrefixo("verde mas sem a marca do fim do dono").includes("ORDEM DEPENDENTE"), true, "sem marca"),
    ...igual(/#674/.test(conselhoDoPrefixo("saiu sem nenhum FAIL (rebentou)")) && !conselhoDoPrefixo("saiu sem nenhum FAIL (rebentou)").includes("ORDEM DEPENDENTE"), true, "rebentou"),
  ]);
  registarResultado("donos medidos: o P9 — uma diferenca e diferenca; timeout/rebentou vem a parte; um sitio a mais ou a menos tambem", (() => {
    const n = new Map([["a:1", "coberto"], ["a:2", "coberto"], ["a:3", "timeout"], ["a:4", "verde"]]);
    const o = new Map([["a:1", "coberto"], ["a:2", "verde"], ["a:3", "coberto"], ["a:5", "coberto"]]);
    const r = compara(n, o);
    return [...igual(r.diferentes.map((d) => d.sitio).sort(), ["a:2", "a:4", "a:5"], "diferentes"), ...igual(r.instaveis.map((d) => d.sitio), ["a:3"], "instaveis"),
      ...igual(compara(o, new Map(o)), { diferentes: [], instaveis: [] }, "iguais"),
      // O MESMO timeout/rebentou nas duas ordens nao mediu nada: instavel, nunca igual (M3 do leitor 2 do #553).
      ...igual(compara(new Map([["b:1", "timeout"], ["b:2", "rebentou"]]), new Map([["b:1", "timeout"], ["b:2", "rebentou"]])).instaveis.map((d) => d.sitio), ["b:1", "b:2"], "iguais mas instaveis")];
  })());
  registarResultado("sitios: comentarios e strings nao sao sitios, e uma linha com dois avisos e ambigua", (() => {
    const src = ['// warn( num comentario', 'warn("a")', 'console.log("warn( numa string")', 'if (x) { warn(1); warn(2); }'].join("\n");
    const r = sitiosDe(src, /(?<![\w.$])warn\(/);
    return [...igual(r.sitios, [1, 3], "sitios"), ...igual(r.ambiguas, [{ i: 3, n: 2 }], "ambiguas"), ...igual(r.linhas.length, 4, "linhas"),
      ...igual(r.visiveis[2].length, r.linhas[2].length, "o comprimento da linha sem strings")];
  })());
  registarResultado("corredor por worker: cada worker corre com o SEU TMPDIR, e o limpa() apaga-os (#170)", problemasDoCorredor);
  // O JSON do REPO: ilegivel, a varredura so avisava (`DONOS ILEGIVEIS`) e corria tudo na ordem normal — o ganho perdia-se
  // em silencio. Membros velhos NAO reprovam aqui: so custam tempo, e regeneram-se no fecho da tag (a D4 do #553).
  // Ausente passa: um derivado pode nunca o gerar.
  registarResultado("donos medidos: o donos-medidos.json do repo, se existir, le-se", (() => {
    const f = join(RAIZ, DONOS_JSON);
    if (!existsSync(f)) return [];
    const r = leDonos(readFileSync(f, "utf8"));
    return r.ok ? [] : [`${DONOS_JSON} ilegivel: ${r.erro} — regenerar com node .agent/scripts/gravar-donos.mjs`];
  })());
}

// O TMPDIR por worker (#170) que o `gravar-donos.mjs` reusa (N3 da Fase 0 do #553). Assincrono: corre no topo do
// modulo, que o registo importa com `await import` — o resultado ja existe quando o `registar()` o regista.
const problemasDoCorredor = await (async () => {
  const base = mkdtempSync(join(tmpdir(), "donos-corredor-"));
  try {
    const copias = [mkdtempSync(join(base, "c0-")), mkdtempSync(join(base, "c1-"))];
    const suite = join(base, "diz-tmp.mjs");
    writeFileSync(suite, 'console.log("TMP=" + process.env.TMPDIR);\n');
    const { corre, limpa, tmps } = corredorPorWorker(copias);
    const [r0, r1] = await Promise.all([corre(0, suite), corre(1, suite)]);
    const t0 = r0.out.match(/TMP=(\S+)/)?.[1], t1 = r1.out.match(/TMP=(\S+)/)?.[1];
    limpa();
    return [...(t0 && t1 && t0 !== t1 ? [] : [`os dois workers deviam ter TMPDIR distintos: ${t0} / ${t1}`]),
      ...(t0 === tmps[0] && t1 === tmps[1] ? [] : ["cada worker devia correr com o SEU tmpdir"]),
      ...(tmps.some((d) => existsSync(d)) ? ["o limpa() devia apagar os tmpdirs dos workers"] : [])];
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
})();
