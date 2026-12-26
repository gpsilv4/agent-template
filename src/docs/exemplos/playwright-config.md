# O `playwright.config.ts` de referencia de um derivado (#675)

> **Como usar.** So num projeto com `@playwright/test`. Copiar o bloco abaixo para `playwright.config.ts` na raiz,
> **nunca por cima de um que ja exista** (ai, comparar e trazer so o que falta). Escolher a porta com o utilizador e
> escreve-la em `PORTA_DO_PROJETO`: sem ela o config rebenta, de proposito. A mesma porta vai no `--port` do
> `check-machine` (`/e2e-tests` §2), que nao le o `E2E_PORT`: a receita de la passa-lho com `--port ${E2E_PORT:-<n>}`.
> O porque de cada linha esta no `/e2e-tests` §3 e §6. Um projeto que decidiu ficar na 3000 escreve-o em cada linha
> que a usa (ou sozinho na de cima), `// porta 3000 decidida <AAAA-MM-DD>: <razao>`, e tira a recusa da 3000 da funcao
> `porta()` abaixo: o Guard 26 e o `check-e2e-config.mjs` deixam de a sinalizar ali.
>
> Mudar o `playwright.config.ts` de um projeto pede o trailer `Test-Surface:`, aprovado pelo utilizador (#638).
> O `tests/test-exemplo-playwright.mjs` executa este bloco: mudar aqui obriga a correr essa suite.

```ts
import { defineConfig, devices } from "@playwright/test";
import { availableParallelism } from "node:os";

// O alvo e a porta leem-se do ambiente da shell AQUI, antes de qualquer `.env`. Um `.env` do projeto, so com
// `dotenv.config()` (ou o `loadEnvConfig` do framework) chamado DEPOIS destas linhas; nunca `import "dotenv/config"`,
// que e icado e corre antes delas — e um alvo posto la mudava o E2E de alvo em silencio.
// Vazio conta como local (o `LOCAL` abaixo compara com ""): o `e2e.yml` passa `PLAYWRIGHT_BASE_URL: ''` em toda a
// corrida manual sem input. Um teste a `undefined` tratava esse '' como alvo externo, e o E2E corria sem servidor.
const ALVO_EXTERNO = process.env["PLAYWRIGHT_BASE_URL"] || "";
const PORTA_DA_SHELL = process.env["E2E_PORT"] || "";

// A porta do E2E deste projeto: so dele (nenhum outro projeto desta maquina a usa) e nunca a 3000, a do `npm run dev`.
// `E2E_PORT` na shell sobrepoe-se.
const PORTA_DO_PROJETO: number | null = null;

/** A porta do servidor local do E2E. Rebenta com a razao, em vez de arrancar noutra. */
export function porta(daShell: string, doProjeto: number | null): number {
  const bruto = daShell || (doProjeto === null ? "" : String(doProjeto));
  if (bruto === "") throw new Error("E2E: falta escolher a porta deste projeto — escrever em PORTA_DO_PROJETO (ou E2E_PORT na shell).");
  if (!/^\d+$/.test(bruto) || Number(bruto) < 1024 || Number(bruto) > 65535) throw new Error(`E2E: porta invalida "${bruto}" — um inteiro em 1024-65535.`);
  if (Number(bruto) === 3000) throw new Error("E2E: a 3000 e a porta do npm run dev — um servidor de desenvolvimento aberto respondia no lugar do da suite.");
  return Number(bruto);
}

/** Em CI como o `check-machine` o le: `CI` definido, e nem `0` nem `false`. */
export function emCI(env: NodeJS.ProcessEnv): boolean {
  const ci = env["CI"] ?? "";
  return ci !== "" && !/^(?:0|false)$/i.test(ci);
}

/** Quantos processos: `E2E_WORKERS` (1-8) se definido, tambem no CI; senao 1 no CI; senao um quarto dos nucleos, 1 a 4.
 *  Subir o numero so com a medicao escrita ao lado (tempo e falhas por numero de processos). */
export function workers(env: NodeJS.ProcessEnv, nucleos: number): number {
  const pedido = env["E2E_WORKERS"];
  if (pedido !== undefined && pedido !== "") {
    if (!/^[1-8]$/.test(pedido)) throw new Error(`E2E: E2E_WORKERS invalido "${pedido}" — um inteiro de 1 a 8.`);
    return Number(pedido);
  }
  if (emCI(env)) return 1;
  return Math.max(1, Math.min(4, Math.floor(nucleos / 4)));
}

const LOCAL = ALVO_EXTERNO === "";
const PORTA_LOCAL = LOCAL ? porta(PORTA_DA_SHELL, PORTA_DO_PROJETO) : null;
const ALVO = PORTA_LOCAL === null ? ALVO_EXTERNO : `http://localhost:${PORTA_LOCAL}`;
// Cada worker volta a carregar o config: a linha sai so no processo principal, e no stderr (o stdout e do reporter).
if (!process.env["TEST_WORKER_INDEX"]) process.stderr.write(`E2E contra ${ALVO}\n`);

export default defineConfig({
  testDir: "./e2e", // adaptar
  workers: workers(process.env, availableParallelism()),
  use: { baseURL: ALVO },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // So contra o servidor local; com um alvo externo, a chave nem existe. O build de producao, nao o dev (adaptar o
  // comando ao framework), na MESMA porta do `url`. Se o framework permitir, um build dir separado (ex.: `.next-test`,
  // por uma variavel lida no `next.config`), para o build do E2E nao estragar o do `npm run dev`.
  // `reuseExistingServer: false`, tambem em local: um servidor reaproveitado pode ser o de outro projeto, ou o
  // `npm run dev` deste. O build le o `.env` do projeto: as keys pagas vao em branco num `env:` aqui (`/e2e-tests` §6).
  // `timeout`: POR MEDIR — na 1.a corrida, o build medido mais uma folga, escrito ao lado com a data (`/e2e-tests` §2).
  ...(PORTA_LOCAL === null
    ? {}
    : { webServer: { command: `npm run build && npm run start -- -p ${PORTA_LOCAL}`, url: ALVO, reuseExistingServer: false, timeout: 180_000 } }),
});
```
