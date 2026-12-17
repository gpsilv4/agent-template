/**
 * A base do harness dos testes do Mutation Sweep — {{PROJECT_NAME}}
 *
 * O que a `sandbox()` do `test-sweep-harness.mjs` le do repo REAL e como CORRE a varredura numa fixture: a raiz, os
 * modulos de `lib/` que o varredor alcanca, a suite falsa e o `run()`. Saiu do `test-sweep-harness.mjs` quando ele
 * chegou as 500 linhas (o Guard 17, #719, a folga 2); o harness reexporta o `run`, e quem o importava nao muda.
 *
 * Sem sitios de recusa, de proposito: a isencao da descoberta le as linhas com as strings, e por isso o verificador
 * falso (`FAKE_CHECK`, com o seu `warn(`) e o que decide o veredicto (`avaliar`) ficam no harness.
 *
 * FORA DO GUARD 19 (`guards/isolamento.mjs` so varre os `test-*`/`tests-*`), como os `fixture-*`: o `run()` e o
 * `libsAlcancaveis()` eram varridos dentro do `test-sweep-harness.mjs` e aqui ja nao sao. Hoje nao criam nada em
 * `tmpdir()`; quem lhes acrescentar uma fixture faz o isolamento a mao, ou move-a para o harness (leitor do #719).
 */
import { readFileSync } from "fs";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";
import { dirname, resolve, join } from "path";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");

/** Os modulos de `lib/` que `entrada` alcanca, seguindo os `import` em profundidade.
 *
 *  DERIVADO do codigo, e nao escrito a mao: uma lista a mao e uma segunda copia das
 *  dependencias do varredor, e envelhece em silencio — extrair um modulo novo rebenta a
 *  fixture com `ERR_MODULE_NOT_FOUND`, que nao diz "falta uma linha aqui" (`TP8`).
 *
 *  ALCANCAVEIS e nao a `lib/` toda: esta fixture e um mundo sintetico minimo com o seu proprio
 *  `pares.mjs`, e copiar a pasta inteira traz modulos com sitios de recusa que esse `pares.mjs`
 *  nao declara — a descoberta em disco recusa-se a correr com `SEM PAR`, e bem. */
export function libsAlcancaveis(entrada, vistos = new Set()) {
  const ler = (rel) => {
    let src;
    try {
      src = readFileSync(join(ROOT, ".agent/scripts", rel), "utf8");
    } catch {
      return; // um modulo que nao se le nao tem dependencias a declarar
    }
    // De fora de `lib/` conta `./lib/X.mjs`; de dentro conta tambem o `./X.mjs` vizinho.
    const daRaiz = /from\s+"\.\/lib\/([\w-]+\.mjs)"/g;
    const vizinho = /from\s+"\.\/([\w-]+\.mjs)"/g;
    const nomes = [...src.matchAll(daRaiz)].map((m) => m[1]);
    if (rel.startsWith("lib/")) nomes.push(...[...src.matchAll(vizinho)].map((m) => m[1]));
    for (const nome of nomes) {
      if (vistos.has(nome)) continue;
      vistos.add(nome);
      ler(`lib/${nome}`);
    }
  };
  ler(entrada);
  return [...vistos];
}

// Suite falsa: exercita SO o primeiro sitio.
// A suite falsa imprime `  FAIL  `, a MESMA forma das treze suites reais deste repo — medido,
// nao assumido. Nao e cosmetica: o motor exige essa prova para contar um vermelho como cobertura
// (senao uma suite que REBENTA passa por uma suite que apanhou a mutacao). Uma fixture que
// sinalize falha de outra maneira deixa de representar o que substitui, e passa a medir o motor
// contra um caso que nao existe la fora.
export const FAKE_TEST = `import { execFileSync } from "child_process";
import { fileURLToPath } from "url";
import { dirname, resolve, join } from "path";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
function corre(arg) {
  try { return { code: 0, out: execFileSync("node", [join(ROOT, ".agent/scripts/fake-check.mjs"), arg], { encoding: "utf8" }) }; }
  catch (e) { return { code: e.status ?? 1, out: (e.stdout ?? "") + (e.stderr ?? "") }; }
}
const r = corre("isto e mau");
if (r.code === 0 || !r.out.includes("encontrei 'mau'")) { console.log("  FAIL  o verificador nao avisou"); process.exit(1); }
console.log("ok");
`;


export function run(dir, args = [], env = null) {
  try {
    // `timeout`: uma varredura de fixture leva segundos. Sem tecto, um timeout por mutante
    // partido (#154) PENDURAVA a suite em vez de a pôr vermelha — o defeito que o teste existe
    // para apanhar, a esconder-se atras do proprio teste.
    const out = execFileSync("node", [join(dir, ".agent/scripts/mutation-sweep.mjs"), ...args], {
      cwd: dir, encoding: "utf8", stdio: "pipe", timeout: 120_000, ...(env ? { env: { ...process.env, ...env } } : {}),
    });
    return { code: 0, out };
  } catch (err) {
    return { code: err.status ?? 1, out: (err.stdout ?? "") + (err.stderr ?? "") };
  }
}

