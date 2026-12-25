/**
 * Os blocos ```ts``` de um `.md` — {{PROJECT_NAME}}
 *
 * Extraido do `test-exemplo-playwright.mjs` (#675a-2) na segunda repeticao: o caso do exemplo no `tests-e2e-config.mjs`
 * (o Guard 26) tambem le o bloco do `src/docs/exemplos/playwright-config.md`, e importar a suite do 675a-1 corria os
 * casos dela. Um checkout com CRLF tambem (`core.autocrlf`).
 */

/** @param {string} md  @returns {string[]} o conteudo de cada bloco, sem as cercas */
export const blocosTs = (md) => [...md.replace(/\r\n/g, "\n").matchAll(/^```ts\n([\s\S]*?)^```$/gm)].map((m) => m[1]);
