/**
 * Os casos do REBENTOU que se repete uma vez, sozinho, e diz a causa (#674) — {{PROJECT_NAME}}
 *
 * Com 6 workers, um mutante que deixa um hook lento passava as vezes o prazo do arnes, e sitios diferentes rebentavam em
 * cada varredura (P8 do #553). A suite falsa sai 3 com `PENDUROU`, sem `FAIL` (`fixture-rebenta.mjs`).
 *
 * Fora do `test-mutation-sweep.mjs` pelas 500 linhas (Guard 17), como o `casos-modos.mjs`: NAO e uma suite nem um modulo
 * descoberto; a suite chama a funcao no sitio de onde o bloco saiu, com o `test` e o `registarResultado` dela (os
 * contadores sao dela). Sem sitios de recusa: so regista casos.
 */
import { causaDoRebentamento, TECTO_CAUSA } from "../../lib/causa-rebentou.mjs";

const igual = (obtido, esperado, o) => (JSON.stringify(obtido) === JSON.stringify(esperado) ? [] : [`${o}: esperado ${JSON.stringify(esperado)}, obtido ${JSON.stringify(obtido)}`]);
const CAUSA = "exit 3: PENDUROU  hook fake.mjs: nao respondeu em 10000 ms";

/** @param {Function} test  o `test` do `test-sweep-harness.mjs`
 *  @param {Function} registarResultado  o dele tambem */
export function casosDoRebentou(test, registarResultado) {
  test("REBENTOU so na 1.a corrida: repetido sozinho, INSTAVEL, e vale o coberto da 2.a", { segundoSitio: false, mutacaoSaiSemFail: "uma" }, [], {
    code: 0,
    // "2 corrida(s)": a mutada e UMA repeticao (a baseline conta a parte) — prova que repete, e uma so vez.
    includes: [`A REPETIR  .agent/scripts/fake-check.mjs:`, `rebentou com os workers todos (${CAUSA}); repete-se sozinho no fim`, "INSTAVEL  .agent/scripts/fake-check.mjs:", "repetido sozinho: coberto", "   2 corrida(s)", "Cobertura de mutacao completa"],
    excludes: ["REBENTOU  ", "INCOMPLETA"],
  });
  test("REBENTOU sempre: tambem repetido sozinho, nao e cobertura, e diz o codigo e a linha PENDUROU", { segundoSitio: false, mutacaoSaiSemFail: "sempre" }, [], {
    code: 1,
    // O literal "tambem repetido sozinho" nao prova a repeticao (leitor do #674); as "2 corrida(s)" e o `A REPETIR` provam.
    includes: [`A REPETIR  .agent/scripts/fake-check.mjs:`, "REBENTOU  .agent/scripts/fake-check.mjs:", `tambem repetido sozinho — nao e cobertura (${CAUSA})`, "   2 corrida(s)", "(rebentou: sem FAIL)", "VARREDURA NAO CONCLUSIVA"],
    excludes: ["INSTAVEL", "Cobertura de mutacao completa"],
  });
  registarResultado("causa do rebentamento (#674): PENDUROU antes de um erro, um erro antes da ultima linha, o tecto, sem saida, a saida cortada", [
    ...igual(causaDoRebentamento({ codigo: 3, out: "  PASS  a\nTypeError: x\n  PENDUROU  hook b\nfim\n" }), "exit 3: PENDUROU  hook b", "PENDUROU primeiro"),
    ...igual(causaDoRebentamento({ codigo: 1, out: "a\nSyntaxError: Unexpected token\nfim\n" }), "exit 1: SyntaxError: Unexpected token", "erro"),
    ...igual(causaDoRebentamento({ codigo: 1, out: "a\n  ultima  \n\n" }), "exit 1: ultima", "ultima nao vazia"),
    ...igual(causaDoRebentamento({ codigo: 2, out: "x".repeat(TECTO_CAUSA + 9) }).length, "exit 2: ".length + TECTO_CAUSA, "tecto"),
    ...igual(causaDoRebentamento({ codigo: null, out: "" }), "exit ?: (sem saida)", "sem saida"),
    ...igual(causaDoRebentamento({ codigo: null, out: "  PENDUROU  x\nyyy", transbordou: true }), "exit ?: a saida passou o tecto e a corrida foi cortada", "transbordou"),
  ]);
}
