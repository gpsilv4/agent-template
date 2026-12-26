/**
 * Testes do `check-e2e-config.mjs` no que o 745b lhe juntou: o alvo lido depois de um `.env`, o `check-machine` no
 * `test:e2e`, os tectos do `e2e.yml`, a 3000 decidida e o `OK` das tres fontes (#745) — {{PROJECT_NAME}}
 *
 * O que custa, se estiver errado: um E2E que muda de alvo em silencio sem nenhuma sugestao, ou um `OK` com uma fonte
 * por ler. Por isso cada sugestao tem o seu caso com o `ficheiro:linha` e o seu CONTROLO (o mesmo projeto corrigido,
 * e a sugestao desaparece), e o `OK` afirma-se presente — e desaparece com cada fonte partida, a vez.
 *
 * As fixtures sao projetos sinteticos em `tmpdir` (prefixo `e2e-prj-`), limpos no fim. O config base e conforme em tudo
 * o que o 745a le (os workers medidos, a porta 4100, o reuse desligado): o que muda em cada caso e so o do 745b.
 *
 * NAO e um entry point: o `test-guards.mjs` descobre-o em disco e chama `registar()`.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { spawnSync } from "child_process";
import { pathToFileURL } from "url";
import { registarResultado, ROOT } from "./harness/test-harness.mjs";
import { ehDerivado } from "../lib/derivado.mjs";
import { leOuNull } from "../lib/ficheiros.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-check-e2e-projeto.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

const SCRIPT = join(ROOT, ".agent/scripts/check-e2e-config.mjs");
const espera = (ok, msg) => (ok ? [] : [msg]);
const F = "playwright.config.ts";
const PKG = "package.json";
const YML = ".github/workflows/e2e.yml";
const MAQ = ".agent/scripts/check-machine.mjs";

const IMPORT = 'import { defineConfig, devices } from "@playwright/test";';
const MEDIDO = "workers: 2, // medido 2026-12-01: 2 workers, 4 min, 0 falhas";
const WS = 'webServer: { command: "npm start", port: 4100, reuseExistingServer: false },';
/** O config: o import, as linhas `antes` (a partir da linha 2), e o objeto conforme no 745a. */
const cfg = (...antes) => [IMPORT, ...antes, "export default defineConfig({", MEDIDO, WS, "});", ""].join("\n");
const RECEITA = "node .agent/scripts/check-machine.mjs --port ${E2E_PORT:-4100} && playwright test";
const pkg = (scripts) => `${JSON.stringify({ name: "x", scripts }, null, 2)}\n`;
// O `test:e2e` fica na linha 4 do `package.json` (`{`, `"name"`, `"scripts": {`, ...).
const L_E2E = 4;
const yml = ({ e2e = ["    # medido 2026-12-01: 40 testes, 9 min, folga 6 min", "    timeout-minutes: 15"], security = ["    # medido 2026-12-01: 12 testes, 4 min, folga 4 min", "    timeout-minutes: 10"] } = {}) =>
  ["name: E2E", "on: workflow_dispatch", "jobs:", "  detect:", "    runs-on: ubuntu-24.04", "    timeout-minutes: 5",
    "  e2e:", "    runs-on: ubuntu-24.04", "    # POR MEDIR (#675)", ...e2e, "    steps:", "      - run: npx playwright test",
    "  security:", "    runs-on: ubuntu-24.04", ...security, ""].join("\n");
// Com as medicoes por omissao: o tecto do `e2e` na linha 11, o do `security` na 17.
/** Um projeto conforme nas tres fontes, com o `check-machine`; `mudar` troca ou tira (`null`) ficheiros. */
const BASE = { [F]: cfg(), [PKG]: pkg({ "test:e2e": RECEITA }), [YML]: yml(), [MAQ]: "// o check-machine do projeto\n" };

function corre(mudar = {}) {
  const raiz = mkdtempSync(join(tmpdir(), "e2e-prj-"));
  try {
    for (const [rel, c] of Object.entries({ ...BASE, ...mudar })) {
      if (c === null) continue;
      mkdirSync(dirname(join(raiz, rel)), { recursive: true });
      writeFileSync(join(raiz, rel), c);
    }
    const r = spawnSync(process.execPath, [SCRIPT, `--projeto=${raiz}`], { encoding: "utf8" });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}

const OK = "\nOK  ";
/** Exatamente as sugestoes `onde` (`f:n`), nenhum `NAO LI`, sem OK, e o texto `pedaco`. */
const sugere = (r, onde, pedaco) => [
  ...espera(r.code === 0, `exit ${r.code}: ${r.out.slice(0, 400)}`),
  ...onde.flatMap((o) => espera(r.out.includes(`SUGESTAO  ${o}  `), `sem a sugestao em ${o}: ${r.out.slice(0, 900)}`)),
  ...espera((r.out.match(/^SUGESTAO /gm) ?? []).length === onde.length, `o numero de sugestoes: ${r.out.slice(0, 900)}`),
  ...espera(r.out.includes(pedaco), `sem "${pedaco}": ${r.out.slice(0, 900)}`),
  ...espera(!r.out.includes("NAO LI") && !r.out.includes(OK), `NAO LI ou OK a mais: ${r.out.slice(0, 900)}`),
];
/** O OK, presente, sem nenhuma SUGESTAO nem NAO LI. */
const certo = (r) => [
  ...espera(r.code === 0 && r.out.includes(`${OK}${F}`), `sem OK: exit ${r.code}: ${r.out.slice(0, 900)}`),
  ...espera(!r.out.includes("SUGESTAO") && !r.out.includes("NAO LI"), `SUGESTAO ou NAO LI a mais: ${r.out.slice(0, 900)}`),
];
/** Um `NAO LI` em `onde`, o FICOU POR VER, e sem OK. */
const naoLeu = (r, onde, pedaco) => [
  ...espera(r.code === 0 && r.out.includes(`NAO LI    ${onde}  `) && r.out.includes(pedaco), `sem o NAO LI em ${onde}: ${r.out.slice(0, 900)}`),
  ...espera(r.out.includes("FICOU POR VER") && !r.out.includes(OK), `FICOU POR VER em falta, ou OK: ${r.out.slice(0, 900)}`),
];
const caso = (nome, provas) => registarResultado(`check-e2e-config (745b): ${nome}`, provas);
const ALVO_TXT = "lido depois de um .env";
const LEITURA = "const ALVO = process.env.PLAYWRIGHT_BASE_URL;";

export function registar() {
  caso("o projeto conforme nas tres fontes da OK, com as tres no texto", [
    ...certo(corre()),
    ...espera(corre().out.includes(`${OK}${F}, ${PKG}, ${YML} — `), "o OK nao nomeia as tres fontes"),
  ]);

  // --- O alvo -----------------------------------------------------------------------------------------------------
  caso("o import de efeito do dotenv/config e icado: sugestao mesmo na ultima linha; controlo — sem ele, OK", [
    ...sugere(corre({ [F]: cfg(LEITURA, 'import "dotenv/config";') }), [`${F}:2`], "icado"),
    ...certo(corre({ [F]: cfg(LEITURA) })),
  ]);
  const carregadores = [
    ["dotenv.config() do import por omissao", ['import dotenv from "dotenv";'], "dotenv.config();"],
    ["dotenv.config() do import * as", ['import * as dotenv from "dotenv";'], 'dotenv.config({ path: ".env.local" });'],
    ["config() importado pelo nome", ['import { config } from "dotenv";'], "config();"],
    ["o alias do config", ['import { config as carregar } from "dotenv";'], "carregar();"],
    ["o require do dotenv com .config()", [], 'require("dotenv").config();'],
    ["o require do dotenv/config", [], 'require("dotenv/config");'],
    ["o process.loadEnvFile()", [], "process.loadEnvFile();"],
    ["o dotenv guardado numa constante", ['const dotenv = require("dotenv");'], "dotenv.config();"],
    ["o import = require do TypeScript", ['import dotenv = require("dotenv");'], "dotenv.config();"],
    ["o process.loadEnvFile?.()", [], "process.loadEnvFile?.();"],
  ];
  for (const [nome, decl, chamada] of carregadores) {
    const n = 2 + decl.length;
    caso(`${nome}: antes da leitura, sugestao na leitura; controlo — depois dela, OK`, [
      ...sugere(corre({ [F]: cfg(...decl, chamada, LEITURA) }), [`${F}:${n + 1}`], ALVO_TXT),
      ...certo(corre({ [F]: cfg(...decl, LEITURA, chamada) })),
    ]);
  }
  caso("um .env entre a leitura do alvo e a do E2E_PORT: sugestao so na segunda", sugere(
    corre({ [F]: cfg('import dotenv from "dotenv";', LEITURA, "dotenv.config();", 'const P = process.env["E2E_PORT"] || "";') }),
    [`${F}:5`], ALVO_TXT,
  ));
  caso("uma leitura antes e outra depois do .env: conta a segunda (nao so a primeira)", sugere(
    corre({ [F]: cfg('import dotenv from "dotenv";', LEITURA, "dotenv.config();", "const B = process.env.PLAYWRIGHT_BASE_URL;") }),
    [`${F}:5`], ALVO_TXT,
  ));
  caso("a desestruturacao (tambem com valor por omissao) e o ?. contam como leitura", [
    ...sugere(corre({ [F]: cfg('import "dotenv/config";', "const { PLAYWRIGHT_BASE_URL } = process.env;") }), [`${F}:3`], ALVO_TXT),
    ...sugere(corre({ [F]: cfg('import "dotenv/config";', 'const { E2E_PORT = "4100" } = process.env;') }), [`${F}:3`], ALVO_TXT),
    ...sugere(corre({ [F]: cfg('import "dotenv/config";', "const A = process.env?.E2E_PORT;") }), [`${F}:3`], ALVO_TXT),
  ]);
  const VARIAS = ["const {", "  PLAYWRIGHT_BASE_URL,", "} = process.env;"];
  caso("a desestruturacao em varias linhas depois de um .env e NAO LI; controlo — sem o .env, OK", [
    ...naoLeu(corre({ [F]: cfg('import "dotenv/config";', ...VARIAS) }), `${F}:5`, "desestruturacao do process.env em varias linhas"),
    ...certo(corre({ [F]: cfg(...VARIAS) })),
  ]);
  // Um `dotenv` fora da tabela nao pode ficar calado: cada forma e NAO LI. Controlo — o `parse` (nao carrega), OK.
  caso("o dotenv numa forma fora da tabela e NAO LI; controlo — o parse, OK", [
    ...[
      ['import dotenv, { config } from "dotenv";', "dotenv.config();"],
      ["import {", "  config,", '} from "dotenv";', "config();"],
      ['await import("dotenv/config");'],
      ['import { configDotenv } from "dotenv";', "configDotenv();"],
      ["import'dotenv/config';"],
    ].flatMap((decl) => {
      const n = 2 + decl.findIndex((l) => l.includes('"dotenv') || l.includes("'dotenv"));
      return naoLeu(corre({ [F]: cfg(...decl, LEITURA) }), `${F}:${n}`, "pode carregar um .env");
    }),
    ...certo(corre({ [F]: cfg('import { parse } from "dotenv";', LEITURA) })),
  ]);
  caso("um nome do import que nao e um identificador (um config partido): NAO LI, sem rebentar", naoLeu(
    corre({ [F]: cfg('import { config as [ } from "dotenv";', LEITURA) }), `${F}:2`, "pode carregar um .env",
  ));
  caso("um /* dentro de um template de varias linhas nao abre comentario; um /* num regex, ou uma crase num regex, e NAO LI", [
    ...sugere(corre({ [F]: cfg('import dotenv from "dotenv";', "const C = `npm run build &&", "  serve build/*`;", "dotenv.config();", LEITURA) }), [`${F}:6`], ALVO_TXT),
    ...naoLeu(corre({ [F]: cfg('import dotenv from "dotenv";', "const R = /e2e\\/*.ts/;", "dotenv.config();", LEITURA) }), `${F}:3`, "nao sei fechar"),
    // O mesmo regex com um JSDoc mais abaixo: o `*/` dele ja nao fecha o "comentario" em silencio.
    ...naoLeu(corre({ [F]: cfg('import dotenv from "dotenv";', "const R = /e2e\\/*.ts/;", "dotenv.config();", LEITURA, "/** x */") }), `${F}:3`, "nao sei fechar"),
    ...naoLeu(corre({ [F]: cfg('import dotenv from "dotenv";', "const Q = /[`'\"]/;", "// dotenv.config();", LEITURA) }), `${F}:3`, "nao sei fechar"),
  ]);
  caso("outra variavel nao e o alvo: o .env antes de ler o CI, OK", certo(corre({ [F]: cfg('import "dotenv/config";', "const C = process.env.CI;") })));
  caso("um modulo com env no nome que nao conheco e NAO LI; o import type nao", [
    ...naoLeu(corre({ [F]: cfg('import { loadEnvConfig } from "@next/env";', "loadEnvConfig(process.cwd());") }), `${F}:2`, "pode carregar um .env"),
    ...naoLeu(corre({ [F]: cfg('import "@dotenvx/dotenvx/config";') }), `${F}:2`, "pode carregar um .env"),
    ...certo(corre({ [F]: cfg('import type { X } from "./tipos";') })),
  ]);
  caso("um import relativo e NAO LI (icado, e nao o sigo)", naoLeu(corre({ [F]: cfg('import { porta } from "./e2e/porta";') }), `${F}:2`, "import relativo"));
  // O `baseURL` segue-se pelas declaracoes. A porta 745a nao le um `baseURL` que nao seja literal (NAO LI dela): aqui
  // so se afirma o que e do alvo.
  const comBase = (...antes) => cfg(...antes).replace(WS, `${WS}\n  use: { baseURL: BASE },`);
  const NAO_SIGO = "o baseURL depende de algo que nao sigo";
  const alvoEm = (r, n) => espera(r.code === 0 && r.out.includes(`SUGESTAO  ${F}:${n}  `) && r.out.includes(ALVO_TXT), `sem a sugestao do alvo em ${F}:${n}: ${r.out.slice(0, 900)}`);
  const semAlvo = (r, nome) => espera(r.code === 0 && !r.out.includes(ALVO_TXT) && !r.out.includes(NAO_SIGO), `${nome}: ${r.out.slice(0, 900)}`);
  caso("o baseURL de uma constante lida depois do .env: sugestao, mesmo com outra leitura antes; controlo — lida antes, nada", [
    ...alvoEm(corre({ [F]: comBase('import dotenv from "dotenv";', 'const PORTA = process.env.E2E_PORT || "4100";', "dotenv.config();", 'const BASE = process.env.BASE_URL ?? "http://localhost:4100";') }), 5),
    ...semAlvo(corre({ [F]: comBase('import dotenv from "dotenv";', 'const BASE = process.env.BASE_URL ?? "http://localhost:4100";', "dotenv.config();") }), "lida antes do .env"),
  ]);
  caso("o baseURL por duas constantes ate ao ambiente: sugestao na leitura; controlo — uma constante literal, nada", [
    ...alvoEm(corre({ [F]: comBase('import "dotenv/config";', "const HOST = process.env.APP_HOST;", "const BASE = `http://${HOST}:4100`;") }), 3),
    ...semAlvo(corre({ [F]: comBase('import "dotenv/config";', 'const BASE = "http://localhost:4100";') }), "constante literal"),
  ]);
  caso("o baseURL de algo que nao sigo, com um .env: NAO LI; controlo — sem o .env, nao", [
    ...naoLeu(corre({ [F]: comBase('import "dotenv/config";', "const BASE = lerBase();") }), `${F}:7`, NAO_SIGO),
    ...naoLeu(corre({ [F]: comBase('import "dotenv/config";', "const BASE = [", '  "http://localhost:4100",', "][0];") }), `${F}:9`, NAO_SIGO),
    ...naoLeu(corre({ [F]: comBase('import "dotenv/config";', "function base() { return process.env.X; }", "const BASE = base();") }), `${F}:8`, NAO_SIGO),
    ...naoLeu(corre({ [F]: comBase('import "dotenv/config";', "const BASE = process.env[nome];") }), `${F}:7`, NAO_SIGO),
    ...semAlvo(corre({ [F]: comBase("const BASE = lerBase();") }), "sem .env"),
  ]);
  caso("outro metodo do dotenv importado por omissao (populate, configDotenv) e NAO LI; controlo — o parse, OK", [
    ...naoLeu(corre({ [F]: cfg('import dotenv from "dotenv";', 'dotenv.populate(process.env, dotenv.parse("A=1"));', LEITURA) }), `${F}:3`, "pode carregar um .env"),
    ...naoLeu(corre({ [F]: cfg('const dotenv = require("dotenv");', "dotenv.configDotenv();", LEITURA) }), `${F}:3`, "pode carregar um .env"),
    ...certo(corre({ [F]: cfg('import dotenv from "dotenv";', 'const P = dotenv.parse("A=1");', LEITURA) })),
  ]);
  caso("a desestruturacao com tipo conta como leitura", sugere(
    corre({ [F]: cfg('import "dotenv/config";', "const { PLAYWRIGHT_BASE_URL }: Record<string, string | undefined> = process.env;") }), [`${F}:3`], ALVO_TXT,
  ));
  caso("o baseURL de uma desestruturacao com outro nome: a chave e o alvo", alvoEm(
    corre({ [F]: comBase('import "dotenv/config";', "const { BASE_URL: BASE } = process.env;") }), 3,
  ));
  caso("o .env de outra variavel no baseURL: a do baseURL tambem e alvo", sugere(
    corre({ [F]: cfg("process.loadEnvFile();").replace(WS, `${WS}\n  use: { baseURL: process.env.APP_URL },`) }), [`${F}:6`], ALVO_TXT,
  ));
  caso("os comentarios nao contam: o JSDoc e as linhas // do scaffold, OK", certo(corre({
    [F]: cfg("/**", " * https://github.com/motdotla/dotenv", ' * require("dotenv").config()', " */", "// import dotenv from 'dotenv';", "// dotenv.config();", LEITURA),
  })));
  const EXEMPLO = "src/docs/exemplos/playwright-config.md";
  if (ehDerivado((p) => leOuNull(join(ROOT, p)))) {
    console.log("  SKIP  check-e2e-config (745b): o bloco do exemplo sem sugestao do alvo — num derivado, o exemplo e do projeto");
  } else {
    const bloco = /```ts\n([\s\S]*?)```/.exec(leOuNull(join(ROOT, EXEMPLO)) ?? "")?.[1] ?? "";
    const r = corre({ [F]: bloco });
    caso("o bloco do exemplo (com o dotenv citado em comentarios) nao da sugestao do alvo", [
      ...espera(bloco.includes("dotenv"), `o exemplo deixou de citar o dotenv: o caso nao prova nada (${EXEMPLO})`),
      ...espera(r.code === 0 && !r.out.includes(ALVO_TXT) && !r.out.includes("pode carregar um .env"), r.out.slice(0, 900)),
      // Com a porta por preencher, so essa sugestao: nenhuma do check-machine (a porta do comando do exemplo nao conta).
      ...sugere(r, [`${F}:14`], "a porta por preencher"),
    ]);
    // O que o exemplo manda: o `.env` carregado DEPOIS das leituras. O `baseURL: ALVO` nao e NAO LI quando as leituras
    // se reconheceram. Controlo — o `.env` antes delas: as duas leituras sao sugestao.
    const linhas = bloco.replace("PORTA_DO_PROJETO: number | null = null", "PORTA_DO_PROJETO: number | null = 4100").split("\n");
    const leituras = linhas.findIndex((l) => l.startsWith("const PORTA_DA_SHELL"));
    const comEnv = (onde) => [linhas[0], 'import dotenv from "dotenv";', ...linhas.slice(1, onde), "dotenv.config();", ...linhas.slice(onde)].join("\n");
    caso("o exemplo com o dotenv.config() depois das leituras, como ele manda, da OK; controlo — antes delas, sugestao", [
      ...espera(leituras > 0, `o exemplo sem a linha do PORTA_DA_SHELL (${EXEMPLO})`),
      ...certo(corre({ [F]: comEnv(leituras + 1) })),
      ...sugere(corre({ [F]: comEnv(leituras - 1) }), [`${F}:${leituras + 2}`, `${F}:${leituras + 3}`], ALVO_TXT),
    ]);
    // A porta do exemplo e a da PORTA_DO_PROJETO, e so ela: nunca o `1` posto no lugar da PORTA_LOCAL do comando.
    caso("o exemplo com outra porta no --port: a sugestao cita so a do projeto", sugere(
      corre({ [F]: linhas.join("\n"), [PKG]: pkg({ "test:e2e": "node .agent/scripts/check-machine.mjs --port ${E2E_PORT:-4200} && playwright test" }) }),
      [`${PKG}:${L_E2E}`], "nao e a porta do config (4100)",
    ));
  }
  caso("um wrapper que carrega o .env no test:e2e: o texto proprio; controlo — a receita, OK", [
    ...["dotenv -e .env -- playwright test", "dotenvx run -- playwright test", "env-cmd playwright test", "node --env-file=.env node_modules/.bin/playwright test"].flatMap((w) =>
      sugere(corre({ [PKG]: pkg({ "test:e2e": w }), [MAQ]: null }), [`${PKG}:${L_E2E}`], "tirar o wrapper")),
    ...certo(corre()),
  ]);

  // --- O check-machine ----------------------------------------------------------------------------------------------
  caso("sem o check-machine no projeto: INFO, sem sugestao, e o OK di-lo", [
    ...certo(corre({ [MAQ]: null, [PKG]: pkg({ "test:e2e": "playwright test" }) })),
    ...espera(corre({ [MAQ]: null }).out.includes(`INFO      ${PKG}  sem .agent/scripts/check-machine.mjs`), "sem a INFO"),
    ...espera(corre({ [MAQ]: null }).out.includes("(sem check-machine)"), "o OK nao diz o que faltava"),
  ]);
  caso("um package.json que nao e JSON: NAO LI, sem OK; controlo — o mesmo valido, OK", [
    ...naoLeu(corre({ [PKG]: '{ "scripts": { "test:e2e": "playwright test", } }\n' }), `${PKG}:1`, "nao e JSON valido"),
    ...certo(corre({ [PKG]: '{ "scripts": { "test:e2e": "node .agent/scripts/check-machine.mjs && playwright test" } }\n' })),
  ]);
  caso("com o check-machine e sem test:e2e: NAO LI", naoLeu(corre({ [PKG]: pkg({ test: "vitest" }) }), `${PKG}:1`, "sem script test:e2e"));
  caso("um test:e2e sem playwright test: NAO LI", naoLeu(corre({ [PKG]: pkg({ "test:e2e": "node scripts/e2e.mjs" }) }), `${PKG}:${L_E2E}`, "nao corre o playwright test"));
  for (const [nome, cmd] of [["sem o check-machine", "playwright test"], ["ligado com ;", "node .agent/scripts/check-machine.mjs; playwright test"],
    ["ligado com ||", "node .agent/scripts/check-machine.mjs || playwright test"], ["ligado com &", "node .agent/scripts/check-machine.mjs & playwright test"]]) {
    caso(`o test:e2e ${nome}: sugere encadear`, sugere(corre({ [PKG]: pkg({ "test:e2e": cmd }) }), [`${PKG}:${L_E2E}`], "encadeia-o com &&"));
  }
  caso("o check-machine so no pretest: o texto do pretest", sugere(
    corre({ [PKG]: pkg({ "test:e2e": "playwright test", pretest: "node .agent/scripts/check-machine.mjs" }) }), [`${PKG}:${L_E2E}`], "so no pretest",
  ));
  caso("as formas aceites do encadeamento e do --port, OK", [
    "node .agent/scripts/check-machine.mjs && playwright test",
    "node .agent/scripts/check-machine.mjs --port 4100 && npx playwright test",
    "node .agent/scripts/check-machine.mjs --port=4100 && playwright test",
    "node .agent/scripts/check-machine.mjs --port=${E2E_PORT:-4100} && playwright test",
    "node .agent/scripts/check-machine.mjs --port 4200 --port 4100 && playwright test",
    "MACHINE_MAX_LOAD=8 node .agent/scripts/check-machine.mjs --port 4100 && playwright test",
    "cross-env MACHINE_MAX_LOAD=8 node .agent/scripts/check-machine.mjs && playwright test",
    "node .agent/scripts/check-machine.mjs --port 4100 && npm run build && playwright test",
    'node "./.agent/scripts/check-machine.mjs" --port 4100 && playwright test',
  ].flatMap((cmd) => certo(corre({ [PKG]: pkg({ "test:e2e": cmd }) }))));
  caso("controlo — um ; ou um || no meio dos && continua a sugerir encadear", [
    "node .agent/scripts/check-machine.mjs && npm run build; playwright test",
    "node .agent/scripts/check-machine.mjs && npm run build || playwright test",
  ].flatMap((cmd) => sugere(corre({ [PKG]: pkg({ "test:e2e": cmd }) }), [`${PKG}:${L_E2E}`], "encadeia-o com &&")));
  caso("um wrapper atras de outro, pelo pnpm exec, ou o preload do dotenv/config, tambem conta; controlo — um spec com dotenv no nome, OK", [
    ...["cross-env X=1 dotenv -e .env -- playwright test", "pnpm exec dotenv -- playwright test",
      "NODE_OPTIONS='-r dotenv/config' playwright test", "node --import=dotenv/config node_modules/.bin/playwright test",
    ].flatMap((w) => sugere(corre({ [PKG]: pkg({ "test:e2e": w }), [MAQ]: null }), [`${PKG}:${L_E2E}`], "tirar o wrapper")),
    ...certo(corre({ [PKG]: pkg({ "test:e2e": "playwright test tests/dotenv/config.spec.ts dotenv.spec.ts" }), [MAQ]: null })),
  ]);
  caso("um package.json que existe e nao se le (uma pasta): NAO LI", naoLeu(corre({ [PKG]: null, [`${PKG}/x`]: "x" }), PKG, "nao consegui ler o ficheiro"));
  caso("sem config: SEM CONFIG e nada do package.json nem do e2e.yml; controlo — com config, a sugestao", [
    ...espera((() => {
      const r = corre({ [F]: null, [PKG]: pkg({ test: "vitest" }), [YML]: yml({ e2e: ["    timeout-minutes: 15"] }) });
      return r.code === 0 && r.out.includes("SEM CONFIG") && !r.out.includes("SUGESTAO") && !r.out.includes("NAO LI") && !r.out.includes("INFO");
    })(), "sem config, o package.json ou o e2e.yml foram lidos"),
    ...sugere(corre({ [YML]: yml({ e2e: ["    timeout-minutes: 15"] }) }), [`${YML}:10`], "sem a medicao"),
  ]);
  caso("o --port diferente da porta do config: sugestao; um wrapper no meio continua encadeado", [
    ...sugere(corre({ [PKG]: pkg({ "test:e2e": "node .agent/scripts/check-machine.mjs --port 4200 && playwright test" }) }), [`${PKG}:${L_E2E}`], "nao e a porta do config (4100)"),
    ...sugere(corre({ [PKG]: pkg({ "test:e2e": "node .agent/scripts/check-machine.mjs && dotenv -- playwright test" }) }), [`${PKG}:${L_E2E}`], "tirar o wrapper"),
  ]);
  caso("o --port numa forma que nao leio, ou a porta do config por ler: NAO LI", [
    ...naoLeu(corre({ [PKG]: pkg({ "test:e2e": "node .agent/scripts/check-machine.mjs --port $P && playwright test" }) }), `${PKG}:${L_E2E}`, "--port do check-machine numa forma"),
    ...naoLeu(corre({ [F]: cfg().replace("port: 4100", "port: PORTA") }), `${PKG}:${L_E2E}`, "a porta do config ficou por ler"),
  ]);

  // --- Os tectos ------------------------------------------------------------------------------------------------------
  caso("sem a medicao (so o POR MEDIR) nos dois jobs: duas sugestoes; o detect nao conta", sugere(
    corre({ [YML]: yml({ e2e: ["    timeout-minutes: 15"], security: ["    timeout-minutes: 10"] }) }), [`${YML}:10`, `${YML}:15`], "sem a medicao",
  ));
  caso("um tecto abaixo de m + folga: sugestao; controlo — igual, OK", [
    ...sugere(corre({ [YML]: yml({ e2e: ["    # medido 2026-12-01: 40 testes, 9 min, folga 7 min", "    timeout-minutes: 15"] }) }), [`${YML}:11`], "abaixo da medicao escrita (16 min"),
    ...certo(corre({ [YML]: yml({ e2e: ["    # medido 2026-12-01: 40 testes, 9 min, folga 6 min", "    timeout-minutes: 15"] }) })),
  ]);
  caso("a medicao separada por uma linha em branco, ou com a data mal escrita: sugestao", [
    ...sugere(corre({ [YML]: yml({ e2e: ["    # medido 2026-12-01: 40 testes, 9 min, folga 6 min", "", "    timeout-minutes: 15"] }) }), [`${YML}:12`], "sem a medicao"),
    ...sugere(corre({ [YML]: yml({ e2e: ["    # medido 01-12-2026: 40 testes, 9 min, folga 6 min", "    timeout-minutes: 15"] }) }), [`${YML}:11`], "sem a medicao"),
    ...sugere(corre({ [YML]: yml({ e2e: ["    # medido 2026-13-45: 40 testes, 9 min, folga 6 min", "    timeout-minutes: 15"] }) }), [`${YML}:11`], "sem a medicao"),
  ]);
  caso("a medicao com 1 teste, ou com Medido, conta (uma virgula nao deixa a sugestao para sempre)", [
    ...certo(corre({ [YML]: yml({ e2e: ["    # medido 2026-12-01: 1 teste, 9 min, folga 6 min", "    timeout-minutes: 15"] }) })),
    ...certo(corre({ [YML]: yml({ e2e: ["    # Medido 2026-12-01: 40 testes, 9 min, folga 6 min", "    timeout-minutes: 15"] }) })),
  ]);
  caso("um e2e.yml sem os jobs e2e e security: INFO, e o OK di-lo", [
    ...certo(corre({ [YML]: "name: E2E\non: push\njobs:\n  build:\n    runs-on: ubuntu-24.04\n" })),
    ...espera(corre({ [YML]: "name: E2E\non: push\njobs:\n  build:\n    runs-on: ubuntu-24.04\n" }).out.includes(`INFO      ${YML}  o e2e.yml sem os jobs e2e e security`), "sem a INFO"),
    ...espera(corre({ [YML]: "name: E2E\non: push\njobs:\n  build:\n    runs-on: ubuntu-24.04\n" }).out.includes("(sem tectos no e2e.yml)"), "o OK nao diz o que faltava"),
  ]);
  caso("a medicao dos workers com 1 falha, ou com Medido, conta; controlo — uma data impossivel, nao", [
    ...certo(corre({ [F]: cfg().replace(MEDIDO, "workers: 2, // Medido 2026-12-01: 2 workers, 4 min, 1 falha") })),
    ...sugere(corre({ [F]: cfg().replace(MEDIDO, "workers: 2, // medido 2026-13-45: 2 workers, 4 min, 0 falhas") }), [`${F}:3`], "numero fixo"),
  ]);
  caso("um e2e.yml que existe e nao se le (uma pasta): NAO LI, nunca a INFO de quem nao o tem", [
    ...naoLeu(corre({ [YML]: null, [`${YML}/x`]: "x" }), YML, "nao consegui ler o ficheiro"),
    ...espera(!corre({ [YML]: null, [`${YML}/x`]: "x" }).out.includes("INFO"), "a INFO de quem nao tem o e2e.yml"),
  ]);
  caso("um job sem timeout-minutes (o de um passo nao conta): sugestao na linha do job", sugere(
    corre({ [YML]: yml({ e2e: [] }).replace("      - run: npx playwright test", "      - run: npx playwright test\n        timeout-minutes: 15") }), [`${YML}:7`], "sem timeout-minutes",
  ));
  caso("um tecto com uma expressao: NAO LI", naoLeu(corre({ [YML]: yml({ e2e: ["    timeout-minutes: ${{ inputs.t }}"] }) }), `${YML}:10`, "timeout-minutes numa forma"));
  caso("sem e2e.yml: INFO, e o OK di-lo", [
    ...certo(corre({ [YML]: null })),
    ...espera(corre({ [YML]: null }).out.includes("(sem tectos no e2e.yml)"), "o OK nao diz o que faltava"),
  ]);
  if (ehDerivado((p) => leOuNull(join(ROOT, p)))) {
    console.log("  SKIP  check-e2e-config (745b): o e2e.yml do template da duas sugestoes — num derivado, o e2e.yml e do projeto");
  } else {
    caso("o e2e.yml do template tal como vem da duas sugestoes (os tectos POR MEDIR)", [
      ...espera((corre({ [YML]: leOuNull(join(ROOT, YML)) }).out.match(/^SUGESTAO  \.github\/workflows\/e2e\.yml:\d+ .*\n.*sem a medicao/gm) ?? []).length === 2, "nao foram duas"),
    ]);
  }

  // --- A 3000 decidida, no script (D4) ------------------------------------------------------------------------------
  const DECIDIDA = "// porta 3000 decidida 2026-12-26: os redirect URIs do OAuth";
  const com3000 = (...l) => cfg().replace(WS, [...l, 'webServer: { command: "npm start", port: 3000, reuseExistingServer: false },'].join("\n  "));
  caso("a 3000 decidida no comentario fechado nao da sugestao; controlo — sem ele, ou mal escrito, da", [
    ...certo(corre({ [F]: com3000(DECIDIDA), [PKG]: pkg({ "test:e2e": "node .agent/scripts/check-machine.mjs --port 3000 && playwright test" }) })),
    ...sugere(corre({ [F]: com3000(), [PKG]: pkg({ "test:e2e": "node .agent/scripts/check-machine.mjs --port 3000 && playwright test" }) }), [`${F}:4`], "nunca a 3000"),
    ...sugere(corre({ [F]: com3000("// porta 3000 decidida: o OAuth"), [PKG]: pkg({ "test:e2e": "node .agent/scripts/check-machine.mjs --port 3000 && playwright test" }) }), [`${F}:5`], "porta 3000 decidida <AAAA-MM-DD>"),
  ]);
  // Duas linhas com a 3000: a decisao no FIM da primeira e dela, e nao cala a segunda. Controlo — a segunda com a sua.
  const P3000 = pkg({ "test:e2e": "node .agent/scripts/check-machine.mjs --port 3000 && playwright test" });
  const duas = (segunda) => cfg().replace(WS, [`webServer: { command: "npm start", port: 3000, reuseExistingServer: false }, ${DECIDIDA}`, ...segunda].join("\n  "));
  caso("a 3000 decidida no fim de uma linha nao cala a de baixo; controlo — a de baixo com a sua, OK", [
    ...sugere(corre({ [F]: duas(['use: { baseURL: "http://localhost:3000" },']), [PKG]: P3000 }), [`${F}:5`], "nunca a 3000"),
    ...certo(corre({ [F]: duas([DECIDIDA, 'use: { baseURL: "http://localhost:3000" },']), [PKG]: P3000 })),
  ]);

  // --- O OK: cada fonte partida, a vez, tira-o ------------------------------------------------------------------------
  caso("o OK desaparece com cada fonte partida, a vez", [
    ["o config", { [F]: cfg('import "dotenv/config";', LEITURA) }],
    ["o package.json", { [PKG]: pkg({ "test:e2e": "playwright test" }) }],
    ["o e2e.yml", { [YML]: yml({ e2e: ["    timeout-minutes: 15"] }) }],
  ].flatMap(([nome, mudar]) => espera(!corre(mudar).out.includes(OK), `${nome} partido e o OK ficou`)));
}
