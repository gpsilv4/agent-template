/**
 * Fixture do REBENTOU INSTAVEL para o `test-mutation-sweep` (#674) — {{PROJECT_NAME}}
 *
 * O ramo que a suite falsa do `test-sweep-harness.mjs` corre quando a mutacao a apanha, trocado por
 * uma corrida que sai 3 com uma linha `PENDUROU` e SEM nenhum `FAIL` — a forma do arnes
 * `harness/hook-com-prazo.mjs` quando um hook passa o prazo. As variantes:
 *   - `"sempre"`: rebenta em todas as corridas mutadas -> REBENTOU, tambem repetido sozinho, com a causa.
 *   - `"uma"`: rebenta so na 1.a (deixa uma marca no disco) e depois da o `FAIL` -> INSTAVEL, e coberto.
 * A baseline nunca passa por aqui: sem mutacao, o verificador avisa e o ramo nao corre.
 *
 * NAO e um entry point: o `test-sweep-harness.mjs` importa-o. Fora dele pelas 500 linhas (Guard 17).
 */

/** O ramo da suite falsa onde a mutacao e apanhada — o texto que esta fixture substitui. */
export const RAMO_APANHADO = `{ console.log("  FAIL  o verificador nao avisou"); process.exit(1); }`;

/** O codigo que substitui o `RAMO_APANHADO`.
 * @param {"sempre"|"uma"} vezes quantas corridas mutadas rebentam
 * @param {string} marca o ficheiro (absoluto, fora das copias) que diz "ja rebentou uma vez"
 * @returns {string} */
export function ramoQueRebenta(vezes, marca) {
  const rebenta = `console.log("  PENDUROU  hook fake.mjs: nao respondeu em 10000 ms"); process.exit(3);`;
  if (vezes === "sempre") return `{ ${rebenta} }`;
  return `{ const { existsSync, writeFileSync } = await import("fs"); const m = ${JSON.stringify(marca)};\n` +
    `  if (!existsSync(m)) { writeFileSync(m, "1"); ${rebenta} }\n` +
    `  console.log("  FAIL  o verificador nao avisou"); process.exit(1); }`;
}
