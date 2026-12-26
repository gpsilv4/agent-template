/**
 * Testes do Guard 26 (o `reuseExistingServer` e a porta 3000 nos configs do Playwright da raiz, #675a-2) — {{PROJECT_NAME}}
 *
 * Espelha `guards/e2e-config.mjs`. NAO e um entry point: o `test-guards.mjs` descobre-o em disco e chama `registar()`.
 * Cada caso escreve o config na raiz da sandbox e corre o `check-doc-versions` inteiro; afirma o NIVEL, o SITIO
 * (`<f>:<l>`) e o PEDACO do tipo. Num caso `code: 1`, o `includes` so ve as linhas WARN: a NOTE afirma-se com `anyOut`.
 *
 * Salvo dito, cada config e o ESQUELETO de tres partes (`esq`): o import por omissao, `export default defineConfig({`,
 * as linhas do caso (a partir da linha 3), e `});`. Nunca um config numa so linha, que daria NOTE (heranca) pela linha
 * exata da exportacao, e nao pela causa que o caso quer testar.
 *
 * Os scaffolds (casos 48 e 49) sao o texto REAL do `create-playwright` (`assets/playwright.config.{ts,js}`, e o
 * `assets/playwright-ct.config.ts` do ultimo commit antes de sair, set. 2026), com os placeholders do gerador
 * preenchidos. O CJS e o `.js` com as duas linhas trocadas (`require` e `module.exports`): o gerador de hoje so faz ESM.
 */
import { mkdirSync } from "fs";
import { join } from "path";
import { pathToFileURL } from "url";
import { test, writeF } from "./harness/test-harness.mjs";
import { blocosTs } from "../lib/blocos-md.mjs";
import { ehDerivado } from "../lib/derivado.mjs";
import { leOuNull } from "../lib/ficheiros.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error(
    "tests-e2e-config.mjs nao e um entry point: nao corre testes por si.\n" +
      "Correr `node .agent/scripts/tests/test-guards.mjs`."
  );
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

const IMPORT = 'import { defineConfig, devices } from "@playwright/test";';
const WS = 'webServer: { command: "x", reuseExistingServer: false },';
/** O esqueleto: o import, a exportacao, as linhas do caso (a partir da linha 3) e o fecho. */
const esq = (...linhas) => [IMPORT, "export default defineConfig({", ...linhas, "});", ""].join("\n");
const F = "playwright.config.ts";
const em = (n, f = F) => `Guard 26: ${f}:${n} — `;
const WARN = "reuseExistingServer ligado em local";
const VALOR = "nao li o valor do reuseExistingServer";
const LEITURA = "a chave numa forma que nao leio";
const FORMA = "o webServer numa forma que nao leio";
const HERANCA = "o config vem de outro sitio";
const FALTA = "um webServer sem `reuseExistingServer: false` a letra";
const P3000 = "o E2E usa a porta 3000";
const OK = "OK    Guard 26:";
/** A RESOLUCAO de cada tipo, a seguir a razao: "cada NOTE diz o que escrever" e o centro do desenho (a 2.a leitura). */
const RES = "; nao consigo confirmar o reuse. ";
const SEM_WS = "sem webServer — o alvo nao e lido";
const UM_WS = `${F}: reuse desligado em 1 webServer(s)`;
const EXEMPLO = "src/docs/exemplos/playwright-config.md";
const RAIZ = join(import.meta.dirname, "..", "..", "..");

/** Um config so, no esqueleto, com as `linhas`. */
const so = (...linhas) => (dir) => writeF(dir, F, esq(...linhas));
/** Uma NOTE do tipo na linha `n`, sem WARN e sem OK. */
const nota = (n, pedaco, f = F) => ({ code: 0, includes: [em(n, f) + pedaco], excludes: ["WARN  Guard 26:", OK] });
/** Um WARN na linha `n` do `f`, sem OK. */
const aviso = (n, f = F) => ({ code: 1, includes: [em(n, f) + WARN], excludes: [OK] });
/** O OK com a `razao`, sem WARN nem NOTE. */
const certo = (razao) => ({ code: 0, includes: [OK, razao], excludes: ["WARN  Guard 26:", "NOTE  Guard 26:"] });

/** Os scaffolds reais (ver o cabecalho): uma linha cada, o texto do `create-playwright` com os placeholders preenchidos. */
const SCAFFOLD_TS = "import { defineConfig, devices } from '@playwright/test';\n\n/**\n * Read environment variables from file.\n * https://github.com/motdotla/dotenv\n */\n// import dotenv from 'dotenv';\n// import path from 'path';\n// dotenv.config({ path: path.resolve(__dirname, '.env') });\n\n/**\n * See https://playwright.dev/docs/test-configuration.\n */\nexport default defineConfig({\n  testDir: './tests',\n  /* Run tests in files in parallel */\n  fullyParallel: true,\n  /* Fail the build on CI if you accidentally left test.only in the source code. */\n  forbidOnly: !!process.env.CI,\n  /* Retry on CI only */\n  retries: process.env.CI ? 2 : 0,\n  /* Limit the whole test run, so that it fails with a report instead of hanging. */\n  globalTimeout: 60 * 60 * 1000,\n  /* Reporter to use. See https://playwright.dev/docs/test-reporters */\n  reporter: process.env.CI ? [['list', { printOnlyFailures: true }], ['html']] : 'html',\n  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */\n  use: {\n    /* Base URL to use in actions like `await page.goto('')`. */\n    // baseURL: 'http://localhost:3000',\n\n    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */\n    trace: 'on-first-retry',\n  },\n\n  /* Configure projects for major browsers */\n  projects: [\n    //--begin-chromium\n    {\n      name: 'chromium',\n      use: { ...devices['Desktop Chrome'] },\n    },\n    //--end-chromium\n\n    //--begin-firefox\n    {\n      name: 'firefox',\n      use: { ...devices['Desktop Firefox'] },\n    },\n    //--end-firefox\n\n    //--begin-webkit\n    {\n      name: 'webkit',\n      use: { ...devices['Desktop Safari'] },\n    },\n    //--end-webkit\n\n    /* Test against mobile viewports. */\n    // {\n    //   name: 'Mobile Chrome',\n    //   use: { ...devices['Pixel 5'] },\n    // },\n    // {\n    //   name: 'Mobile Safari',\n    //   use: { ...devices['iPhone 12'] },\n    // },\n\n    /* Test against branded browsers. */\n    // {\n    //   name: 'Microsoft Edge',\n    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },\n    // },\n    // {\n    //   name: 'Google Chrome',\n    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },\n    // },\n  ],\n\n  /* Run your local dev server before starting the tests */\n  // webServer: {\n  //   command: 'npm run start',\n  //   url: 'http://localhost:3000',\n  //   reuseExistingServer: !process.env.CI,\n  // },\n});\n";
const SCAFFOLD_JS = "// @ts-check\nimport { defineConfig, devices } from '@playwright/test';\n\n/**\n * Read environment variables from file.\n * https://github.com/motdotla/dotenv\n */\n// import dotenv from 'dotenv';\n// import path from 'path';\n// dotenv.config({ path: path.resolve(__dirname, '.env') });\n\n/**\n * @see https://playwright.dev/docs/test-configuration\n */\nexport default defineConfig({\n  testDir: './tests',\n  /* Run tests in files in parallel */\n  fullyParallel: true,\n  /* Fail the build on CI if you accidentally left test.only in the source code. */\n  forbidOnly: !!process.env.CI,\n  /* Retry on CI only */\n  retries: process.env.CI ? 2 : 0,\n  /* Limit the whole test run, so that it fails with a report instead of hanging. */\n  globalTimeout: 60 * 60 * 1000,\n  /* Reporter to use. See https://playwright.dev/docs/test-reporters */\n  reporter: process.env.CI ? [['list', { printOnlyFailures: true }], ['html']] : 'html',\n  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */\n  use: {\n    /* Base URL to use in actions like `await page.goto('')`. */\n    // baseURL: 'http://localhost:3000',\n\n    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */\n    trace: 'on-first-retry',\n  },\n\n  /* Configure projects for major browsers */\n  projects: [\n    //--begin-chromium\n    {\n      name: 'chromium',\n      use: { ...devices['Desktop Chrome'] },\n    },\n    //--end-chromium\n\n    //--begin-firefox\n    {\n      name: 'firefox',\n      use: { ...devices['Desktop Firefox'] },\n    },\n    //--end-firefox\n\n    //--begin-webkit\n    {\n      name: 'webkit',\n      use: { ...devices['Desktop Safari'] },\n    },\n    //--end-webkit\n\n    /* Test against mobile viewports. */\n    // {\n    //   name: 'Mobile Chrome',\n    //   use: { ...devices['Pixel 5'] },\n    // },\n    // {\n    //   name: 'Mobile Safari',\n    //   use: { ...devices['iPhone 12'] },\n    // },\n\n    /* Test against branded browsers. */\n    // {\n    //   name: 'Microsoft Edge',\n    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },\n    // },\n    // {\n    //   name: 'Google Chrome',\n    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },\n    // },\n  ],\n\n  /* Run your local dev server before starting the tests */\n  // webServer: {\n  //   command: 'npm run start',\n  //   url: 'http://localhost:3000',\n  //   reuseExistingServer: !process.env.CI,\n  // },\n});\n\n";
const SCAFFOLD_CJS = "// @ts-check\nconst { defineConfig, devices } = require('@playwright/test');\n\n/**\n * Read environment variables from file.\n * https://github.com/motdotla/dotenv\n */\n// import dotenv from 'dotenv';\n// import path from 'path';\n// dotenv.config({ path: path.resolve(__dirname, '.env') });\n\n/**\n * @see https://playwright.dev/docs/test-configuration\n */\nmodule.exports = defineConfig({\n  testDir: './tests',\n  /* Run tests in files in parallel */\n  fullyParallel: true,\n  /* Fail the build on CI if you accidentally left test.only in the source code. */\n  forbidOnly: !!process.env.CI,\n  /* Retry on CI only */\n  retries: process.env.CI ? 2 : 0,\n  /* Limit the whole test run, so that it fails with a report instead of hanging. */\n  globalTimeout: 60 * 60 * 1000,\n  /* Reporter to use. See https://playwright.dev/docs/test-reporters */\n  reporter: process.env.CI ? [['list', { printOnlyFailures: true }], ['html']] : 'html',\n  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */\n  use: {\n    /* Base URL to use in actions like `await page.goto('')`. */\n    // baseURL: 'http://localhost:3000',\n\n    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */\n    trace: 'on-first-retry',\n  },\n\n  /* Configure projects for major browsers */\n  projects: [\n    //--begin-chromium\n    {\n      name: 'chromium',\n      use: { ...devices['Desktop Chrome'] },\n    },\n    //--end-chromium\n\n    //--begin-firefox\n    {\n      name: 'firefox',\n      use: { ...devices['Desktop Firefox'] },\n    },\n    //--end-firefox\n\n    //--begin-webkit\n    {\n      name: 'webkit',\n      use: { ...devices['Desktop Safari'] },\n    },\n    //--end-webkit\n\n    /* Test against mobile viewports. */\n    // {\n    //   name: 'Mobile Chrome',\n    //   use: { ...devices['Pixel 5'] },\n    // },\n    // {\n    //   name: 'Mobile Safari',\n    //   use: { ...devices['iPhone 12'] },\n    // },\n\n    /* Test against branded browsers. */\n    // {\n    //   name: 'Microsoft Edge',\n    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },\n    // },\n    // {\n    //   name: 'Google Chrome',\n    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },\n    // },\n  ],\n\n  /* Run your local dev server before starting the tests */\n  // webServer: {\n  //   command: 'npm run start',\n  //   url: 'http://localhost:3000',\n  //   reuseExistingServer: !process.env.CI,\n  // },\n});\n\n";
const SCAFFOLD_CT = "import { defineConfig, devices } from '@playwright/experimental-ct-react';\n\n/**\n * See https://playwright.dev/docs/test-configuration.\n */\nexport default defineConfig({\n  testDir: './tests',\n  /* The base directory, relative to the config file, for snapshot files created with toMatchSnapshot and toHaveScreenshot. */\n  snapshotDir: './__snapshots__',\n  /* Maximum time one test can run for. */\n  timeout: 10 * 1000,\n  /* Run tests in files in parallel */\n  fullyParallel: true,\n  /* Fail the build on CI if you accidentally left test.only in the source code. */\n  forbidOnly: !!process.env.CI,\n  /* Retry on CI only */\n  retries: process.env.CI ? 2 : 0,\n  /* Limit the whole test run, so that it fails with a report instead of hanging. */\n  globalTimeout: 60 * 60 * 1000,\n  /* Reporter to use. See https://playwright.dev/docs/test-reporters */\n  reporter: process.env.CI ? [['list', { printOnlyFailures: true }], ['html']] : 'html',\n  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */\n  use: {\n    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */\n    trace: 'on-first-retry',\n\n    /* Port to use for Playwright component endpoint. */\n    ctPort: 3100,\n  },\n\n  /* Configure projects for major browsers */\n  projects: [\n    {\n      name: 'chromium',\n      use: { ...devices['Desktop Chrome'] },\n    },\n    {\n      name: 'firefox',\n      use: { ...devices['Desktop Firefox'] },\n    },\n    {\n      name: 'webkit',\n      use: { ...devices['Desktop Safari'] },\n    },\n  ],\n});\n";

export function registar() {
  // --- Os ficheiros -------------------------------------------------------------------------------------------------
  test("G26 1: sem config na raiz, SKIP visivel (o template, a fixture)", null, {
    code: 0, includes: ["Guard 26 (config do E2E) — sem playwright*.config.* na raiz (um config numa subpasta nao e lido)"],
    excludes: ["WARN  Guard 26:", "NOTE  Guard 26:", OK],
  });
  test("G26 30: uma pasta com o nome do config da NOTE (leitura), sem rebentar", (dir) => mkdirSync(join(dir, F)), {
    code: 0, includes: [`Guard 26: ${F} — nao consegui ler o ficheiro (uma pasta?)${RES}Ve o que esta neste caminho`], excludes: [OK, "    at "],
  });
  test("G26 32: os nomes — o .security. e o -ct- leem-se; o .config.local. da NOTE (nome)", (dir) => {
    writeF(dir, "playwright.security.config.ts", esq('webServer: { command: "x", reuseExistingServer: true },'));
    writeF(dir, "playwright-ct.config.ts", esq('webServer: { command: "x", reuseExistingServer: !process.env.CI },'));
    writeF(dir, "playwright.config.local.ts", esq(WS));
  }, {
    code: 1, includes: [em(3, "playwright.security.config.ts") + WARN, em(3, "playwright-ct.config.ts") + WARN],
    anyOut: [`Guard 26: playwright.config.local.ts — um playwright*config* com um nome que nao leio${RES}Se e um config do Playwright, da-lhe um nome playwright*.config.ts`], excludes: [OK],
  });
  test("G26 33: dois configs, um ligado — WARN so nele, e nenhum OK", (dir) => {
    writeF(dir, F, esq(WS));
    writeF(dir, "playwright.e2e.config.ts", esq('webServer: { command: "x", reuseExistingServer: true },'));
  }, { code: 1, includes: [em(3, "playwright.e2e.config.ts") + WARN], excludes: [OK, em(3) + WARN] });
  test("G26 33: dois configs certos — um OK com a razao de cada um, e 'so a raiz'", (dir) => {
    writeF(dir, F, esq(WS));
    writeF(dir, "playwright.ct.config.ts", esq('testDir: "ct",'));
  }, certo(`Guard 26: 2 config(s) do Playwright na raiz (so a raiz) — ${UM_WS}; playwright.ct.config.ts: ${SEM_WS}`));

  // --- O valor do reuse ---------------------------------------------------------------------------------------------
  test("G26 2: !process.env.CI da WARN", so('webServer: { command: "x", reuseExistingServer: !process.env.CI },'), aviso(3));
  test("G26 3: true da WARN, com a correcao", so('webServer: { command: "x", reuseExistingServer: true },'), {
    code: 1, includes: [em(3) + WARN, "Correcao: reuseExistingServer: false"], excludes: [OK],
  });
  for (const v of ['!process.env["CI"]', "!process.env['CI']"]) {
    test(`G26 4: ${v} da WARN`, so(`webServer: { command: "x", reuseExistingServer: ${v} },`), aviso(3));
  }
  for (const k of ['"reuseExistingServer"', "'reuseExistingServer'"]) {
    test(`G26 5: a chave entre aspas (${k[0]}) da WARN`, so(`webServer: { command: "x", ${k}: true },`), aviso(3));
  }
  test("G26 6: !!process.env.CI da NOTE (valor), nunca OK", so('webServer: { command: "x", reuseExistingServer: !!process.env.CI },'), nota(3, VALOR + RES + "escreve `reuseExistingServer: false` a letra, sem expressao"));
  for (const v of ["isLocal", "falseIfLocal", "false || !process.env.CI", "!process.env.CI ? false : true", "false /* local */ || !process.env.CI"]) {
    test(`G26 7/8: ${v} da NOTE (valor)`, so(`webServer: { command: "x", reuseExistingServer: ${v} },`), nota(3, VALOR));
  }
  test("G26 9: false no fim da linha e || na seguinte da NOTE (valor)", so('webServer: { command: "x", reuseExistingServer: false', "|| !process.env.CI,", "},"), nota(3, VALOR));
  for (const c of ["// c", "/* c */"]) {
    test(`G26 45: false ${c} no fim da linha e || na seguinte da NOTE (valor)`, so(`webServer: { command: "x", reuseExistingServer: false ${c}`, "|| !process.env.CI,", "},"), nota(3, VALOR));
  }
  test("G26 10: o shorthand { reuseExistingServer } da NOTE (leitura)", so('webServer: { command: "x", reuseExistingServer },'), nota(3, LEITURA + RES + "escreve `reuseExistingServer: false` na mesma linha da chave"));
  test("G26 11: a chave numa linha e o valor na seguinte da NOTE (leitura) — nao atravessa a linha", so('webServer: { command: "x", reuseExistingServer:', "true,", "},"), nota(3, LEITURA));
  test("G26 12: um // dentro de uma template nao corta a chave", so("webServer: { url: `http://localhost:${P}`, reuseExistingServer: true },"), aviso(3));
  test("G26 13: um // dentro de uma regex nao corta a chave", so('webServer: { command: c.replace(/^\\.\\//, ""), reuseExistingServer: true },'), aviso(3));
  test("G26 14: uma linha que comeca por // nao conta", so("// reuseExistingServer: true", WS), certo(UM_WS));
  test("G26 15: um /* */ de varias linhas le-se cru (WARN falso, mas visivel)", so("/*", "  reuseExistingServer: true,", "*/", WS), aviso(4));
  test("G26 16: false // comentario e } na seguinte, OK", so('webServer: { command: "x", reuseExistingServer: false // nunca true', "},"), certo(UM_WS));
  test("G26 17: false /* c */ e } na mesma linha, OK", so('webServer: { command: "x", reuseExistingServer: false /* local */ },'), certo(UM_WS));
  test("G26 17: false /* c */ no fim e } na seguinte, OK", so('webServer: { command: "x", reuseExistingServer: false /* local */', "},"), certo(UM_WS));
  test("G26 18: a chave numa string da NOTE (valor)", so('testDir: "nao use reuseExistingServer: true",', WS), nota(3, VALOR));

  // --- O webServer --------------------------------------------------------------------------------------------------
  for (const [n, l] of [[19, "webServer: servidor,"], [20, "webServer,"], [21, "config.webServer = s;"], [23, 'webServer: [{ command: "a", reuseExistingServer: false }, importado],'], [43, 'webServer: { command: "x", reuseExistingServer: false } && servidor,']]) {
    test(`G26 ${n}: ${l} da NOTE (forma)`, so(l), nota(3, FORMA + RES + "escreve cada `webServer` como objeto literal"));
  }
  test("G26 22: \"webServer\" entre aspas, OK", so('"webServer": { command: "x", reuseExistingServer: false },'), certo(UM_WS));
  test("G26 22: webServer:{ sem espaco, OK", so('webServer:{ command: "x", reuseExistingServer: false },'), certo(UM_WS));
  test("G26 24: um webServer sem a chave da NOTE (falta)", so('webServer: { command: "x" },'), nota(3, FALTA + RES + "acrescenta `reuseExistingServer: false` a cada `webServer`"));
  test("G26 25: dois webServer e um so false da NOTE (falta) no que nao o tem", so(WS, 'webServer: { command: "y" },'), {
    code: 0, includes: [em(4) + FALTA], excludes: [em(3) + FALTA, OK],
  });
  test("G26 42: uma chave calculada [\"webServer\"] da NOTE (forma) e (heranca)", so('["webServer"]: s,'), {
    code: 0, includes: [em(3) + FORMA, em(3) + HERANCA], excludes: [OK],
  });

  // --- A heranca (a exportacao e a que corre) -----------------------------------------------------------------------
  test("G26 26: um ...base da NOTE (heranca) na linha dele", so("...base,", 'testDir: "e2e",'), nota(3, HERANCA));
  test("G26 41: um __proto__ da NOTE (heranca) na linha dele", so("__proto__: base,", 'testDir: "e2e",'), nota(3, HERANCA));
  test("G26 27: export default mergeConfig(...) da NOTE (heranca)", (dir) => writeF(dir, F, [IMPORT, "export default mergeConfig(base, defineConfig({", WS, "}));", ""].join("\n")), nota(2, HERANCA));
  test("G26 27: export default base; da NOTE (heranca)", (dir) => writeF(dir, F, [IMPORT, "export default base;", ""].join("\n")), nota(2, HERANCA));
  test("G26 27: defineConfig({ ... }, base); da NOTE (heranca) no fecho", (dir) => writeF(dir, F, [IMPORT, "export default defineConfig({", WS, "}, base);", ""].join("\n")), nota(4, HERANCA));
  // So a regra do fecho o apanha (o `}, base);` de cima tambem cai na do argumento a mais): codigo depois da exportacao.
  test("G26 27: uma instrucao depois do }); da NOTE (heranca) na ultima linha", (dir) => writeF(dir, F, [IMPORT, "export default defineConfig({", WS, "});", 'process.env.E2E = "1";', ""].join("\n")), nota(5, HERANCA));
  // So a regra da linha exata o apanha: o fecho e `});` e o import e o de omissao (o `export default base;` tambem cai na
  // regra do fecho, logo nao prova a da linha exata sozinho).
  test("G26 27: export default criaConfig({ ... }); da NOTE (heranca) na exportacao", (dir) => writeF(dir, F, [IMPORT, "export default criaConfig({", WS, "});", ""].join("\n")), nota(2, HERANCA));
  test("G26 28: export { default } from ... da NOTE (heranca) — nenhuma exportacao direta", (dir) => writeF(dir, F, 'export { default } from "./e2e/playwright.base";\n'), nota(1, HERANCA));
  test("G26 29: um ternario com outra coisa que nao {} ou { webServer } da NOTE (heranca)", so('...(isCI ? base : { webServer: { command: "x", reuseExistingServer: false } }),'), nota(3, HERANCA));
  test("G26 40: um ...comum dentro do ternario aceite nao fica isento", so("...(LOCAL", "? {}", ': { webServer: { command: "x", reuseExistingServer: false,', "...comum } }),"), {
    code: 0, includes: [em(6) + HERANCA], excludes: [em(3) + HERANCA, OK],
  });
  // A 1.a leitura do codigo (24 dez): a condicao do ternario atravessava `)` e linhas, e engolia o spread de antes.
  test("G26 50: um ...(a && b) antes do ternario aceite da NOTE (heranca) na linha dele", so("...(!process.env.CI && servidorLocal),", '...(process.env.CI ? { webServer: { command: "x", reuseExistingServer: false } } : {}),'), {
    code: 0, includes: [em(3) + HERANCA], excludes: [em(4) + HERANCA, OK],
  });
  test("G26 51: um argumento a mais do defineConfig (}, local, {) da NOTE (heranca)", (dir) => writeF(dir, F, [IMPORT, "export default defineConfig({", 'testDir: "./e2e",', "}, local, {", "retries: 0,", "});", ""].join("\n")), nota(4, HERANCA));
  test("G26 52: o devices escrito fora do import (Object.assign) da NOTE (heranca)", (dir) => writeF(dir, F, [IMPORT, "Object.assign(devices, { local: servidorLocal });", "export default defineConfig({", 'webServer: { command: "x", reuseExistingServer: false, ...devices["local"] },', "});", ""].join("\n")), nota(2, HERANCA));
  test("G26 53: um config com BOM le-se como sem ele", (dir) => writeF(dir, F, "\uFEFF" + esq(WS)), certo(UM_WS));
  test("G26 37: o defineConfig importado de outro modulo da NOTE (heranca) no import", (dir) => writeF(dir, F, ['import { defineConfig } from "./e2e/base";', "export default defineConfig({", 'testDir: "./e2e",', "});", ""].join("\n")), nota(1, HERANCA));
  test("G26 38: o devices importado de outro modulo da NOTE (heranca) no import dele", (dir) => writeF(dir, F, ['import { defineConfig } from "@playwright/test";', 'import { devices } from "./e2e/devices";', "export default defineConfig({", 'projects: [{ name: "x", use: { ...devices["local"] } }],', "});", ""].join("\n")), nota(2, HERANCA));
  const cjs = (...depois) => ['const { defineConfig } = require("@playwright/test");', "module.exports = defineConfig({", WS, "});", ...depois, ""].join("\n");
  test("G26 39: o module.exports reatribuido num if da NOTE (heranca) na segunda escrita", (dir) => writeF(dir, "playwright.config.js", cjs("if (x) {", 'module.exports = require("./local.js");', "}")), nota(6, HERANCA, "playwright.config.js"));
  // Fechado com `}`: so a regra das escritas apanha a linha 6 (sem o fecho aceite, a regra do fecho tambem a dava).
  test("G26 39: um Object.assign(module.exports, ...) da NOTE (heranca) na segunda escrita", (dir) => writeF(dir, "playwright.config.js", cjs("if (x) {", 'Object.assign(module.exports, require("./local.js"));', "}")), nota(6, HERANCA, "playwright.config.js"));
  test("G26 44: o config classico (const config; export default config) da NOTE com a resolucao", (dir) => writeF(dir, F, ['import type { PlaywrightTestConfig } from "@playwright/test";', "const config: PlaywrightTestConfig = {", WS, "};", "export default config;", ""].join("\n")), {
    code: 0, includes: [em(5) + HERANCA, "exporta o objeto diretamente"], excludes: [OK],
  });

  // --- Sem webServer: o alvo nao e lido -----------------------------------------------------------------------------
  test("G26 31: sem webServer no codigo, com ...devices[, OK com o limite", so("// webServer: {", 'projects: [{ name: "x", use: { ...devices["Desktop Chrome"] } }],'), certo(`${F}: ${SEM_WS}`));
  test("G26 46: um baseURL local sem webServer da OK, e a razao diz o limite", so('use: { baseURL: "http://localhost:3100" },'), certo(SEM_WS));
  test("G26 47: o CT de outro framework (experimental-ct-vue2), OK", (dir) => writeF(dir, F, ['import { defineConfig, devices } from "@playwright/experimental-ct-vue2";', "export default defineConfig({", 'testDir: "./",', "});", ""].join("\n")), certo(SEM_WS));
  test("G26 48: o scaffold real do CT (experimental-ct-react), OK", (dir) => writeF(dir, "playwright-ct.config.ts", SCAFFOLD_CT), certo(`playwright-ct.config.ts: ${SEM_WS}`));
  for (const [f, t] of [[F, SCAFFOLD_TS], ["playwright.config.js", SCAFFOLD_JS], ["playwright.config.cjs", SCAFFOLD_CJS]]) {
    test(`G26 49: o scaffold real do npm init playwright (${f}), OK`, (dir) => writeF(dir, f, t), certo(`${f}: ${SEM_WS}`));
  }

  // --- A porta 3000 -------------------------------------------------------------------------------------------------
  for (const fim of ["\n", "\r\n"]) {
    test(`G26 34: o baseURL na 3000 da NOTE (3000) e OK (${fim === "\n" ? "LF" : "CRLF"})`, (dir) => writeF(dir, F, esq('use: { baseURL: "http://localhost:3000" },', WS).replace(/\n/g, fim)), {
      code: 0, includes: [em(3) + P3000, OK, UM_WS], excludes: ["WARN  Guard 26:"],
    });
  }
  const PORTAS = ['a: "-p 3000",', 'b: "-p=3000",', 'c: "--port=3000",', 'd: "--port 3000",', 'e: "PORT=3000 npm start",', 'env: { PORT: "3000" },',
    "port: 3000,", '"port": 3000,', 'g: "http://127.0.0.1:3000",', 'h: "http://0.0.0.0:3000",', 'i: "http://[::1]:3000",', "j: process.env.P ?? 3000,", 'k: process.env.P || "3000",'];
  const LIMPAS = ['l: "http://localhost:30001",', 'm: "-p 30000",'];
  test("G26 35: cada forma da 3000 da a sua NOTE, e a 30001/30000 nao", so(...PORTAS, ...LIMPAS, WS), {
    code: 0, includes: [...PORTAS.map((_, i) => em(3 + i) + P3000), OK],
    excludes: LIMPAS.map((_, i) => em(3 + PORTAS.length + i) + P3000),
  });
  // A 3000 decidida (D4 do 745b): o comentario fechado na linha, ou na de cima, cala a NOTE dessa linha e so dessa.
  const B3000 = 'use: { baseURL: "http://localhost:3000" },';
  const DECIDIDA = "// porta 3000 decidida 2026-12-26: os redirect URIs do OAuth";
  const SEM_NOTE = { code: 0, includes: [OK, UM_WS], excludes: ["NOTE  Guard 26:", "WARN  Guard 26:"] };
  test("G26 50: a 3000 decidida na propria linha nao da NOTE", so(`${B3000} ${DECIDIDA}`, WS), SEM_NOTE);
  test("G26 51: a 3000 decidida na linha de cima nao da NOTE", so(DECIDIDA, B3000, WS), SEM_NOTE);
  test("G26 52: controlo — a decisao mal escrita (data, ou sem razao) da a NOTE", so("// porta 3000 decidida 26-12-2026: o OAuth", B3000, "// porta 3000 decidida 2026-12-26:", 'b: "-p 3000",', WS), {
    code: 0, includes: [em(4) + P3000, em(6) + P3000, OK], excludes: ["WARN  Guard 26:"],
  });
  test("G26 53: controlo — uma decisao nao cala outra linha com a 3000", so(DECIDIDA, B3000, 'b: "-p 3000",', WS), {
    code: 0, includes: [em(5) + P3000, OK], excludes: [em(4) + P3000, "WARN  Guard 26:"],
  });
  test("G26 54: controlo — a decisao no fim de uma linha com a 3000 e dela, e nao cala a de baixo", so(`${B3000} ${DECIDIDA}`, 'b: "-p 3000",', WS), {
    code: 0, includes: [em(4) + P3000, OK], excludes: [em(3) + P3000, "WARN  Guard 26:"],
  });
  test("G26 55: controlo — uma data impossivel (mes 13) da a NOTE", so("// porta 3000 decidida 2026-13-45: o OAuth", B3000, WS), {
    code: 0, includes: [em(4) + P3000, OK], excludes: ["WARN  Guard 26:"],
  });

  // --- O exemplo do 675a-1 ------------------------------------------------------------------------------------------
  // No template o exemplo e obrigatorio (sem ele, o caso reprova); num derivado e dele, e pode nao o ter.
  if (ehDerivado((p) => leOuNull(join(RAIZ, p)))) {
    console.log("  SKIP  G26 36: o bloco do exemplo do 675a-1 da OK — num derivado, o exemplo e do projeto");
  } else {
    test("G26 36: o bloco do exemplo do 675a-1 da OK sem NOTE", (dir) => {
      // Do repo, e nao da sandbox: o harness nao copia o `src/docs/exemplos/`.
      const bloco = blocosTs(leOuNull(join(RAIZ, EXEMPLO)) ?? "")[0];
      if (bloco === undefined) throw new Error(`sem bloco ts em ${EXEMPLO}`);
      writeF(dir, F, bloco);
    }, certo(UM_WS));
  }
}
