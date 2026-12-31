/**
 * Testes do `check-e2e-config.mjs` e da leitura nova de `lib/e2e-config-ler.mjs` (a porta e os workers, #745) — {{PROJECT_NAME}}
 *
 * O script diz a um projeto o que no config do Playwright nao segue o `/e2e-tests` §3 e §6. O que custa, se estiver
 * errado, e um `OK` sem ter lido tudo — lido como "esta conforme" —, ou uma sugestao na linha errada. Por isso cada
 * sugestao tem o seu caso com o `ficheiro:linha`, e o seu CONTROLO: o mesmo config com essa linha corrigida, e a
 * sugestao desaparece. O `OK` afirma-se presente, e nunca so pela ausencia das outras.
 *
 * A leitura do reuse e da 3000 (a que o Guard 26 tambem faz) e do `tests-e2e-config.mjs`; aqui so se ve que chega ao
 * script. As fixtures sao projetos sinteticos em `tmpdir` (prefixo `e2e-cfg-`), limpos no fim: so o `package.json` e o
 * config, sem `.agent/` — e o projeto de um modo parcial, e o script corre do repo, com `--projeto` (como no `/upgrade`).
 *
 * NAO e um entry point: o `test-guards.mjs` descobre-o em disco e chama `registar()`.
 */
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { spawnSync } from "child_process";
import { pathToFileURL } from "url";
import { registarResultado, ROOT } from "./harness/test-harness.mjs";
import { blocosTs } from "../lib/blocos-md.mjs";
import { ehDerivado } from "../lib/derivado.mjs";
import { leOuNull } from "../lib/ficheiros.mjs";
import { gitIsolado } from "./harness/git-isolado.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-check-e2e-config.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

const SCRIPT = join(ROOT, ".agent/scripts/check-e2e-config.mjs");
const LIB = join(ROOT, ".agent/scripts/lib/e2e-config-ler.mjs");
/** As libs do 745b: a prova tem de chegar a cada uma, e uma escrita injetada em cada uma poe-na vermelha. */
const LIBS_745B = ["e2e-alvo-ler", "e2e-projeto-ler", "e2e-js-texto"].map((n) => join(ROOT, `.agent/scripts/lib/${n}.mjs`));
const EXEMPLO = "src/docs/exemplos/playwright-config.md";
const espera = (ok, msg) => (ok ? [] : [msg]);
const F = "playwright.config.ts";

/** Um projeto sintetico com `ficheiros` (e o `package.json`, salvo `semPackage`), o script corrido nele, e a pasta apagada. */
function corre(ficheiros, { args, semPackage = false, git = false } = {}) {
  const raiz = mkdtempSync(join(tmpdir(), "e2e-cfg-"));
  try {
    if (!semPackage) writeFileSync(join(raiz, "package.json"), "{}\n");
    for (const [rel, c] of Object.entries(ficheiros)) {
      mkdirSync(dirname(join(raiz, rel)), { recursive: true });
      writeFileSync(join(raiz, rel), c);
    }
    // Sem os `GIT_*` de quem corre (#715): com um `GIT_DIR` herdado, o `init` deixava a fixture sem `.git` e o `status`
    // lia o repo do `GIT_DIR`.
    if (git) spawnSync("git", ["init", "-q"], { cwd: raiz, env: gitIsolado() });
    const r = spawnSync(process.execPath, [SCRIPT, ...(args ?? [`--projeto=${raiz}`])], { encoding: "utf8" });
    const estado = git ? spawnSync("git", ["status", "--porcelain"], { cwd: raiz, encoding: "utf8", env: gitIsolado() }).stdout : "";
    return { code: r.status, out: `${r.stdout}${r.stderr}`, estado };
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}

const IMPORT = 'import { defineConfig, devices } from "@playwright/test";';
/** O esqueleto, como no `tests-e2e-config`: o import, a exportacao, as linhas do caso (a partir da linha 3), o fecho. */
const esq = (...linhas) => [IMPORT, "export default defineConfig({", ...linhas, "});", ""].join("\n");
const MEDIDO = "workers: 2, // medido 2026-12-01: 2 workers, 4 min, 0 falhas";
const WS = (porta) => `webServer: { command: "npm start", ${porta}, reuseExistingServer: false },`;
/** Conforme em tudo o que o script le: os workers medidos, uma porta propria, o reuse desligado. */
const CONFORME = esq(MEDIDO, WS("port: 4100"));
const so = (t, f = F) => corre({ [f]: t });

const SUG = (n, f = F) => `SUGESTAO  ${f}:${n}  `;
const NAO = (n, f = F) => `NAO LI    ${f}:${n}  `;
const OK = "OK  ";
const POR_VER = "FICOU POR VER";
/** Exatamente as `linhas` dadas como sugestao, nenhum `NAO LI`, e sem OK. */
const sugere = (r, linhas, pedaco) => [
  ...espera(r.code === 0, `exit ${r.code}: ${r.out.slice(0, 400)}`),
  ...linhas.flatMap((n) => espera(r.out.includes(SUG(n)), `sem a sugestao na linha ${n}: ${r.out.slice(0, 600)}`)),
  ...espera((r.out.match(/^SUGESTAO /gm) ?? []).length === linhas.length, `o numero de sugestoes: ${r.out.slice(0, 600)}`),
  ...espera(r.out.includes(pedaco), `sem "${pedaco}": ${r.out.slice(0, 600)}`),
  ...espera(!r.out.includes("NAO LI") && !r.out.includes(`\n${OK}`), `NAO LI ou OK a mais: ${r.out.slice(0, 600)}`),
];
/** O `OK`, presente, sem nenhuma `SUGESTAO` nem `NAO LI`. */
const certo = (r) => [
  ...espera(r.code === 0 && r.out.includes(`\n${OK}${F}`), `sem OK: exit ${r.code}: ${r.out.slice(0, 600)}`),
  ...espera(!r.out.includes("SUGESTAO") && !r.out.includes("NAO LI"), `SUGESTAO ou NAO LI a mais: ${r.out.slice(0, 600)}`),
];
/** Um `NAO LI` na linha `n`, o `FICOU POR VER`, e sem OK. */
const naoLeu = (r, n, pedaco) => [
  ...espera(r.code === 0 && r.out.includes(NAO(n)) && r.out.includes(pedaco), `sem o NAO LI na linha ${n}: ${r.out.slice(0, 600)}`),
  ...espera(r.out.includes(POR_VER) && !r.out.includes(`\n${OK}`), `FICOU POR VER em falta, ou OK: ${r.out.slice(0, 600)}`),
];

/** O que se pode importar: so a leitura do `fs`, e modulos que nao escrevem nem correm processos. Uma lista do que e
 *  PERMITIDO, e nao do proibido: a de proibidos tinha buracos (`openSync`, `promises`, `createRequire`), achados pelos
 *  dois leitores do 745a. */
const FS_LEITURA = new Set(["existsSync", "readdirSync", "readFileSync", "lstatSync", "statSync"]);
const SEM_ESCRITA = new Set(["os", "path", "url"]);
/** As razoes por que `ficheiro`, ou o que ele importa por caminho relativo, pode escrever. Vazio = so le. */
function podeEscrever(ficheiro, ler, vistos = new Set()) {
  if (vistos.has(ficheiro)) return [];
  vistos.add(ficheiro);
  const src = ler(ficheiro);
  const p = [];
  // `import{x}from"fs"` sem espacos e `export { x } from "..."` tambem: e cada `import`/`export ... from` do codigo tem de
  // ter sido analisado, senao uma forma que a regex nao conhece passava (o 3.o leitor do 745a).
  const formas = [...src.matchAll(/\b(?:import|export)\b(?!\s*\()\s*([^;"'`]*?)\s*from\s*["']([^"']+)["']|\bimport\s*["']([^"']+)["']/g)];
  const usos = (src.match(/^[ \t]*(?:import|export)\b[^\n]*\bfrom\b|^[ \t]*import\s*["']/gm) ?? []).length;
  if (usos !== formas.length) p.push(`${ficheiro}: ${usos} import/export from, ${formas.length} analisados`);
  for (const m of formas) {
    const nomes = (m[1] ?? "").trim();
    const mod = m[2] ?? m[3];
    if (mod.startsWith(".")) {
      p.push(...podeEscrever(join(dirname(ficheiro), mod), ler, vistos));
      continue;
    }
    const base = mod.replace(/^node:/, "");
    if (SEM_ESCRITA.has(base)) continue;
    if (base !== "fs") p.push(`${ficheiro}: importa ${mod}`);
    else if (!/^\{[^}]*\}$/.test(nomes)) p.push(`${ficheiro}: importa o ${mod} inteiro (${nomes})`);
    else {
      for (const n of nomes.replace(/[{}]/g, "").split(",").map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
        if (!FS_LEITURA.has(n)) p.push(`${ficheiro}: importa ${n} do fs`);
      }
    }
  }
  if (/(?<![\w.$])require\s*\(|(?<![\w.$])import\s*\(|\bgetBuiltinModule\b/.test(src)) {
    p.push(`${ficheiro}: um require, um import dinamico ou um modulo do node sem import`);
  }
  // Uma leitura com `flag` escreve: `readFileSync(f, { flag: "w+" })` trunca o ficheiro (o 4.o leitor do 745a).
  if (/\bflags?["']?\s*:/.test(src)) p.push(`${ficheiro}: uma opcao flag (uma leitura com "w" escreve)`);
  return p;
}

/** A funcao `workers` do exemplo, tal como esta la (#797). */
const FUNCAO_WORKERS = [
  "export function workers(env: NodeJS.ProcessEnv, nucleos: number): number {",
  '  const pedido = env["E2E_WORKERS"];',
  '  if (pedido !== undefined && pedido !== "") {',
  '    if (!/^[1-8]$/.test(pedido)) throw new Error(`E2E: E2E_WORKERS invalido "${pedido}" — um inteiro de 1 a 8.`);',
  "    return Number(pedido);",
  "  }",
  "  if (emCI(env)) return 1;",
  "  return Math.max(1, Math.min(4, Math.floor(nucleos / 4)));",
  "}",
];
const comFuncao = (funcao) => [IMPORT, 'import { availableParallelism } from "node:os";', ...funcao, "export default defineConfig({",
  "workers: workers(process.env, availableParallelism()),", WS("port: 4100"), "});", ""].join("\n");

export function registar() {
  // --- Conforme, e o OK so com tudo lido -------------------------------------------------------------------------------
  registarResultado("check-e2e-config: um config conforme da OK, sem SUGESTAO nem NAO LI (#745)", certo(so(CONFORME)));
  // A regra do OK (`tudoLido`): um so ponto por ler, e o resto conforme, tira o OK. Sem sugestoes, para o OK so poder
  // faltar pelo `NAO LI`.
  const porLer = so(esq(MEDIDO, 'webServer: { command: "npm start", url: `http://localhost:${P}`, reuseExistingServer: false },'));
  registarResultado("check-e2e-config: o OK nao sai com um NAO LI (so esse ponto por ler)", [
    ...naoLeu(porLer, 4, "a porta numa forma que nao leio"),
    ...espera(!porLer.out.includes("SUGESTAO"), "uma SUGESTAO a mais"),
    // Cada ponto conta uma vez: os `nao-li` dos eventos eram somados duas (o 1.o leitor do 745a).
    ...espera(porLer.out.includes(`${POR_VER}  1 ponto(s)`), `a contagem: ${porLer.out.slice(0, 600)}`),
  ]);
  // Uma linha com duas formas por ler e UM ponto por ver, nao dois.
  const duas = so(esq(MEDIDO, 'webServer: { command: "x", port: P, url: `http://localhost:${P}`, reuseExistingServer: false },'));
  registarResultado("check-e2e-config: duas formas por ler na mesma linha sao um NAO LI so", [
    ...naoLeu(duas, 4, "a porta numa forma que nao leio"),
    ...espera((duas.out.match(/^NAO LI /gm) ?? []).length === 1 && duas.out.includes(`${POR_VER}  1 ponto(s)`), duas.out.slice(0, 600)),
  ]);

  // --- O reuse e a 3000 chegam ao script (a leitura e a do Guard 26) --------------------------------------------------
  registarResultado("check-e2e-config: o reuse ligado e uma SUGESTAO na linha dele", sugere(so(esq(MEDIDO, 'webServer: { command: "npm start", port: 4100, reuseExistingServer: !process.env.CI },')), [4], "`reuseExistingServer: false`, tambem em local"));
  registarResultado("check-e2e-config: a porta 3000 e uma SUGESTAO", sugere(so(esq(MEDIDO, WS("port: 3000"))), [4], "nunca a 3000"));

  // --- A porta propria -----------------------------------------------------------------------------------------------
  registarResultado("check-e2e-config: um webServer sem porta propria escrita da a SUGESTAO", sugere(so(esq(MEDIDO, WS("url: process.env.U"))), [4], "sem uma porta propria"));
  registarResultado("check-e2e-config: controlo — com `localhost:4100` no url, ou `-p 4100`, nao", [
    ...certo(so(esq(MEDIDO, WS('url: "http://localhost:4100"')))),
    ...certo(so(esq(MEDIDO, 'webServer: { command: "npm start -- -p 4100", url: process.env.U, reuseExistingServer: false },'))),
  ]);
  // So o `port`, o `url` e o `command` do servidor dizem a porta: uma porta num `env:` ou num comentario nao (o 4.o leitor).
  registarResultado("check-e2e-config: uma porta num env: ou num comentario do webServer nao conta como propria", [
    ...sugere(so(esq(MEDIDO, WS('url: process.env.U, env: { API_URL: "http://localhost:8000" }'))), [4], "sem uma porta propria"),
    ...sugere(so(esq(MEDIDO, "webServer: {", 'command: "npm start",', "url: process.env.U, // ex.: http://localhost:4100", "reuseExistingServer: false,", "},")), [4], "sem uma porta propria"),
  ]);
  // Uma constante numa expressao tambem nao se le: NAO LI, nao "sem porta".
  registarResultado("check-e2e-config: um url ou um -p com uma constante dentro de uma expressao e NAO LI", [
    ...naoLeu(so(esq(MEDIDO, WS("url: `${BASE_URL}/health`"))), 4, "a porta numa forma que nao leio"),
    ...naoLeu(so(esq(MEDIDO, WS('url: BASE_URL + "/health"'))), 4, "a porta numa forma que nao leio"),
    ...naoLeu(so(esq(MEDIDO, "webServer: { command: `npm start -- -p ${PORT}`, url: process.env.U, reuseExistingServer: false },")), 4, "a porta numa forma que nao leio"),
  ]);
  // Um parentese num comentario nao fecha o bloco; um baseURL na linha do webServer le-se.
  registarResultado("check-e2e-config: um `// 1) build` no webServer nao o fecha; um baseURL na linha do webServer le-se", [
    ...certo(so(esq(MEDIDO, "webServer: {", 'command: "npm run build && npm start", // 1) build 2) start', 'url: "http://localhost:4100",', "reuseExistingServer: false,", "},"))),
    ...certo(so(esq(MEDIDO, `use: { baseURL: "http://localhost:4100" }, ${WS("url: process.env.U")}`))),
  ]);
  registarResultado("check-e2e-config: um `port:` com uma expressao e NAO LI", naoLeu(so(esq(MEDIDO, WS("port: Number(process.env.P)"))), 4, "a porta numa forma que nao leio"));
  // Um alvo externo nao leva a regra da porta. Controlo: o mesmo config com um webServer sem porta, leva.
  const EXTERNO = 'use: { baseURL: "https://staging.example.com" },';
  registarResultado("check-e2e-config: um alvo externo sem webServer nao leva a regra da porta; controlo — com webServer, leva", [
    ...certo(so(esq(MEDIDO, EXTERNO))),
    ...sugere(so(esq(MEDIDO, EXTERNO, WS("url: process.env.U"))), [5], "sem uma porta propria"),
  ]);
  // A porta so se le no webServer e no baseURL: um proxy local noutro sitio nao e a porta do servidor (os dois leitores).
  registarResultado("check-e2e-config: uma porta local fora do webServer nao conta como propria; controlo — dentro, conta", [
    ...sugere(so(esq(MEDIDO, 'use: { proxy: { server: "http://localhost:8888" } },', WS("url: process.env.U"))), [5], "sem uma porta propria"),
    ...certo(so(esq(MEDIDO, 'use: { proxy: { server: "http://localhost:8888" } },', WS('url: "http://localhost:4100"')))),
  ]);
  // Uma porta numa constante (`url: BASE_URL`) nao se le: NAO LI, e nao "sem porta" (o 3.o leitor do 745a).
  registarResultado("check-e2e-config: um url numa constante e NAO LI, nao a sugestao \"sem porta\"", naoLeu(so(esq(MEDIDO, WS("url: BASE_URL"))), 4, "a porta numa forma que nao leio"));
  // O webServer em varias linhas (a forma mais comum): a porta numa linha de baixo conta. Controlo: depois do `}` de
  // fecho ja nao e do servidor.
  const wsVarias = (...dentro) => ["webServer: {", 'command: "npm start",', ...dentro, "reuseExistingServer: false,", "},"];
  registarResultado("check-e2e-config: o webServer em varias linhas le a porta de baixo; controlo — depois do fecho, nao", [
    ...certo(so(esq(MEDIDO, ...wsVarias('url: "http://localhost:4100",')))),
    ...sugere(so(esq(MEDIDO, ...wsVarias("url: process.env.U,"), 'use: { proxy: { server: "http://localhost:8888" } },')), [4], "sem uma porta propria"),
  ]);
  // Uma chaveta numa string nao fecha o bloco; e uma chave na mesma linha depois do fecho nao e do servidor.
  registarResultado("check-e2e-config: um `}` numa string nao fecha o webServer; uma chave depois do fecho na mesma linha nao conta", [
    ...naoLeu(so(esq(MEDIDO, ...wsVarias('env: { X: "echo }" },', "url: `http://localhost:${P}`,"))), 7, "a porta numa forma que nao leio"),
    ...sugere(so(esq(MEDIDO, `${WS("url: process.env.U")} use: { proxy: { server: "http://localhost:8888" } },`)), [4], "sem uma porta propria"),
  ]);
  // Um `...process.env` dentro do `webServer` nao e heranca: nao cala a sugestao dos workers (o 3.o leitor do 745a).
  // Controlo: o mesmo spread no topo do objeto, sim.
  const envSpread = so(esq(WS('port: 4100, env: { ...process.env, KEY: "" }')));
  registarResultado("check-e2e-config: um spread aninhado nao cala os workers; controlo — no topo, cala", [
    ...espera(envSpread.out.includes(SUG(2)) && envSpread.out.includes("sem `workers` em local"), envSpread.out.slice(0, 600)),
    ...espera(!so(esq("...base,", WS("port: 4100"))).out.includes("SUGESTAO"), "o spread no topo deu uma SUGESTAO"),
  ]);
  // Um baseURL literal local, sem webServer, tambem e um servidor local: a porta dele conta como propria.
  registarResultado("check-e2e-config: um baseURL local com porta propria, sem webServer, da OK", certo(so(esq(MEDIDO, 'use: { baseURL: "http://localhost:4100" },'))));
  // O CT nao arranca a app: sem a regra da porta. Mas corre com os mesmos workers: essa fica (o 2.o leitor do 745a).
  // Controlo: o mesmo texto noutro nome da as duas.
  const ct = so(esq(WS("url: process.env.U")), "playwright-ct.config.ts");
  registarResultado("check-e2e-config: um config de CT leva os workers mas nao a porta; controlo — fora do CT, leva as duas", [
    ...espera(ct.code === 0 && ct.out.includes(SUG(2, "playwright-ct.config.ts")) && ct.out.includes("sem `workers` em local"), ct.out.slice(0, 600)),
    ...espera((ct.out.match(/^SUGESTAO /gm) ?? []).length === 1, `so a dos workers: ${ct.out.slice(0, 600)}`),
    ...espera(ct.out.includes("config de CT") && !ct.out.includes("sem uma porta propria"), ct.out.slice(0, 600)),
    ...sugere(so(esq(WS("url: process.env.U"))), [2, 3], "sem uma porta propria"),
  ]);

  // --- Os workers (D8: uma sugestao por ocorrencia, com o motivo mais forte) ---------------------------------------------
  const ausente = so(esq(WS("port: 4100")));
  registarResultado("check-e2e-config: sem workers, a SUGESTAO na exportacao, com os nucleos desta maquina", [
    ...sugere(ausente, [2], "sem `workers` em local"),
    ...espera(/metade dos nucleos \(\d+ nesta maquina\)/.test(ausente.out), "o numero desta maquina"),
  ]);
  registarResultado("check-e2e-config: o `process.env.CI ? 1 : undefined` do scaffold e o mesmo que ausente", sugere(so(esq("workers: process.env.CI ? 1 : undefined,", WS("port: 4100"))), [3], "sem `workers` em local"));
  registarResultado("check-e2e-config: 8 workers sem medicao — acima do tecto", sugere(so(esq("workers: 8,", WS("port: 4100"))), [3], "acima do tecto"));
  // O limite: 4 e o tecto, e ainda nao esta acima dele.
  registarResultado("check-e2e-config: 4 workers sem medicao — numero fixo, nao acima do tecto", sugere(so(esq("workers: 4,", WS("port: 4100"))), [3], "numero fixo (4)"));
  registarResultado("check-e2e-config: 2 workers sem medicao — numero fixo, uma so sugestao", sugere(so(esq("workers: 2,", WS("port: 4100"))), [3], "numero fixo (2)"));
  registarResultado("check-e2e-config: a medicao na linha de cima conta", certo(so(esq("// medido 2026-12-01: 6 workers, 4 min, 0 falhas", "workers: 6,", WS("port: 4100")))));
  registarResultado("check-e2e-config: controlo — a medicao duas linhas acima, ou de outro numero, nao conta", [
    ...sugere(so(esq("// medido 2026-12-01: 6 workers, 4 min, 0 falhas", "", "workers: 6,", WS("port: 4100"))), [5], "acima do tecto"),
    ...sugere(so(esq("// medido 2026-12-01: 5 workers, 4 min, 0 falhas", "workers: 6,", WS("port: 4100"))), [4], "acima do tecto"),
  ]);
  registarResultado("check-e2e-config: a funcao workers do exemplo e conforme", certo(so(comFuncao(FUNCAO_WORKERS))));
  // Uma reescrita que devolve 8 mantem a chamada e a formula: so os `return` do corpo a denunciam.
  const reescrita = [...FUNCAO_WORKERS.slice(0, 6), "  return 8;", ...FUNCAO_WORKERS.slice(6)];
  const chamada = comFuncao(reescrita).split("\n").findIndex((l) => l.startsWith("workers: workers(")) + 1;
  registarResultado("check-e2e-config: controlo — a funcao reescrita para devolver 8 e NAO LI", naoLeu(so(comFuncao(reescrita)), chamada, "os workers numa forma que nao leio"));
  // Um `workers:` que nao comeca a linha nao se le (e nunca da OK). Controlo: na sua linha, e a sugestao do tecto.
  registarResultado("check-e2e-config: um workers a meio da linha e NAO LI; controlo — na sua linha, le-se", [
    ...naoLeu(so(esq('use: { baseURL: "https://x.example.com" }, workers: 8,', WS("port: 4100"))), 3, "os workers numa forma que nao leio"),
    ...sugere(so(esq('use: { baseURL: "https://x.example.com" },', "workers: 8,", WS("port: 4100"))), [4], "acima do tecto"),
  ]);
  registarResultado("check-e2e-config: workers \"50%\" e NAO LI", naoLeu(so(esq('workers: "50%",', WS("port: 4100"))), 3, "os workers numa forma que nao leio"));

  // --- A porta do exemplo, sem o exemplo inteiro (corre tambem num derivado) ----------------------------------------------
  // So vale com a porta usada como no exemplo (`porta(PORTA_DA_SHELL, PORTA_DO_PROJETO)` e `localhost:${PORTA_LOCAL}`).
  const LINHA_PORTA_LOCAL = "const PORTA_LOCAL = LOCAL ? porta(PORTA_DA_SHELL, PORTA_DO_PROJETO) : null;";
  const LINHA_ALVO = "const ALVO = PORTA_LOCAL === null ? ALVO_EXTERNO : `http://localhost:${PORTA_LOCAL}`;";
  const comoExemplo = (n, url = "`http://localhost:${PORTA_LOCAL}`", portaLocal = [LINHA_PORTA_LOCAL]) => [IMPORT, `const PORTA_DO_PROJETO: number | null = ${n};`,
    ...portaLocal, "export default defineConfig({", MEDIDO,
    `webServer: { command: \`npm start -- -p \${PORTA_LOCAL}\`, url: ${url}, reuseExistingServer: false },`, "});", ""].join("\n");
  // Os dois guardas do atalho (o 4.o leitor): a linha do `ALVO` e a da `PORTA_LOCAL`, tal como no exemplo. Com elas, OK;
  // sem uma, ou com a `PORTA_LOCAL` noutra coisa, o `url` fica por ler.
  registarResultado("check-e2e-config: o url: ALVO so com a linha do ALVO do exemplo; a PORTA_LOCAL so com a linha do exemplo", [
    ...certo(so(comoExemplo(4100, "ALVO", [LINHA_PORTA_LOCAL, LINHA_ALVO]))),
    ...naoLeu(so(comoExemplo(4100, "ALVO")), 6, "a porta numa forma que nao leio"),
    ...naoLeu(so(comoExemplo(4100, undefined, ["const x = porta(PORTA_DA_SHELL, PORTA_DO_PROJETO);", "const PORTA_LOCAL = 3000;"])), 7, "a porta numa forma que nao leio"),
    ...naoLeu(so(comoExemplo(4100, undefined, [])), 5, "a porta numa forma que nao leio"),
  ]);
  registarResultado("check-e2e-config: a PORTA_DO_PROJETO = 3000 e a SUGESTAO da 3000; controlo — 4100, OK", [
    ...sugere(so(comoExemplo(3000)), [2], "nunca a 3000"),
    ...certo(so(comoExemplo(4100))),
  ]);
  // A declaracao sozinha nao da a porta por lida: um `url` com uma expressao que nao e a do exemplo fica por ler.
  registarResultado("check-e2e-config: a PORTA_DO_PROJETO nao tapa um url por ler (o 2.o e o 3.o leitores do 745a)", [
    ...naoLeu(so(comoExemplo(4100, "`http://localhost:${process.env.PORT}`")), 6, "a porta numa forma que nao leio"),
    ...naoLeu(so(comoExemplo(4100, "process.env.U")), 6, "a porta numa forma que nao leio"),
  ]);
  // Um comentario no fim da linha da porta nao desliga o atalho.
  registarResultado("check-e2e-config: um comentario na linha da PORTA_DO_PROJETO, OK", certo(so(comoExemplo(4100).replace("= 4100;", "= 4100; // escolhida com o utilizador"))));

  // --- O exemplo do #797 (no template; num derivado e do projeto, e pode nao o ter) ------------------------------------
  if (ehDerivado((p) => leOuNull(join(ROOT, p)))) {
    console.log("  SKIP  check-e2e-config: o exemplo do #797 — num derivado, o exemplo e do projeto");
  } else {
    const bloco = blocosTs(leOuNull(join(ROOT, EXEMPLO)) ?? "")[0] ?? "";
    const n = bloco.split("\n").findIndex((l) => l.startsWith("const PORTA_DO_PROJETO")) + 1;
    registarResultado("check-e2e-config: o exemplo tal como vem da a porta por preencher; controlo — preenchida, OK", [
      ...espera(n > 0, `sem PORTA_DO_PROJETO em ${EXEMPLO}`),
      ...sugere(so(bloco), [n], "a porta por preencher"),
      ...certo(so(bloco.replace("PORTA_DO_PROJETO: number | null = null", "PORTA_DO_PROJETO: number | null = 4100"))),
    ]);
  }

  // --- A raiz, os nomes, e os usos errados ------------------------------------------------------------------------------
  const sem = corre({ "e2e/playwright.config.ts": CONFORME, "apps/web/playwright.config.ts": CONFORME, "a/b/c/playwright.config.ts": CONFORME });
  registarResultado("check-e2e-config: sem config na raiz, SEM CONFIG e as duas pastas abaixo; a terceira nao", [
    ...espera(sem.code === 0 && sem.out.includes("SEM CONFIG"), `exit ${sem.code}: ${sem.out.slice(0, 400)}`),
    ...espera(sem.out.includes("apps/web/playwright.config.ts") && sem.out.includes("e2e/playwright.config.ts"), sem.out.slice(0, 400)),
    ...espera(!sem.out.includes("a/b/c/"), "listou tres pastas abaixo"),
    ...espera(!sem.out.includes(OK), "um OK sem ter lido nada"),
  ]);
  const nome = corre({ [F]: CONFORME, "playwright.config.old.ts": "x" });
  registarResultado("check-e2e-config: um playwright*config* com outro nome e NAO LI, e tira o OK", [
    ...espera(nome.code === 0 && nome.out.includes("NAO LI    playwright.config.old.ts  um playwright*config* com um nome que nao leio"), nome.out.slice(0, 400)),
    ...espera(nome.out.includes(POR_VER) && !nome.out.includes(`\n${OK}`), `FICOU POR VER em falta, ou OK: ${nome.out.slice(0, 400)}`),
  ]);
  // Herdado: o que falta aqui pode estar na base. So o NAO LI, nunca "sem workers" nem "sem porta" (os dois leitores).
  const herdados = [so("import base from \"./base\";\nexport default base;\n"), so(esq("...base,", WS("url: process.env.U")))];
  registarResultado("check-e2e-config: um config que herda de outro e NAO LI, sem nenhuma SUGESTAO", herdados.flatMap((r, i) => [
    ...naoLeu(r, 2 + i, "o config vem de outro sitio"),
    ...espera(!r.out.includes("SUGESTAO"), `herdado ${i}: uma SUGESTAO falsa: ${r.out.slice(0, 600)}`),
  ]));
  const recusa = (nome, r, texto) => registarResultado(`check-e2e-config: recusa — ${nome}`, espera(r.code === 2 && r.out.includes(texto), `exit ${r.code}: ${r.out.slice(0, 300)}`));
  recusa("sem --projeto", corre({ [F]: CONFORME }, { args: [] }), "falta --projeto");
  recusa("--help (#730)", corre({ [F]: CONFORME }, { args: ["--help"] }), "argumento desconhecido: --help");
  recusa("--projeto repetido", corre({ [F]: CONFORME }, { args: ["--projeto=.", "--projeto=.."] }), "--projeto repetido");
  recusa("--projeto vazio", corre({ [F]: CONFORME }, { args: ["--projeto="] }), "--projeto vazio");
  recusa("uma raiz sem package.json", corre({ [F]: CONFORME }, { semPackage: true }), "sem package.json");

  // --- Nunca escreve ---------------------------------------------------------------------------------------------------
  // Num repo git: o estado fica limpo. Sozinho era uma tautologia (o caso nao tem nada a escrever): a prova e a de baixo.
  const g = corre({ [F]: esq("workers: 8,", WS("port: 3000")) }, { git: true });
  registarResultado("check-e2e-config: com sugestoes, o projeto fica como estava (git status)", espera(g.code === 0 && g.out.includes("SUGESTAO") && g.estado === "?? package.json\n?? playwright.config.ts\n", `exit ${g.code}; estado: ${JSON.stringify(g.estado)}`));
  // O script, e o que ele importa por caminho relativo (a lib): a recursao e o que a apanha.
  const vistos = new Set();
  registarResultado("check-e2e-config: o script e a lib so importam leitura (nada que escreva ou corra processos)", [
    ...podeEscrever(SCRIPT, (f) => readFileSync(f, "utf8"), vistos),
    ...espera(vistos.has(LIB), "a prova nao chegou a lib"),
    ...LIBS_745B.flatMap((l) => espera(vistos.has(l), `a prova nao chegou a ${l}`)),
  ]);
  // O controlo da prova: cada forma de escrever, injetada numa copia do script (ou da lib), poe-na vermelha.
  const src = readFileSync(SCRIPT, "utf8");
  const IMP = 'import { existsSync, readdirSync } from "fs";';
  const comScript = (s) => (f) => (f === SCRIPT ? s : readFileSync(f, "utf8"));
  const injecoes = [
    ["writeFileSync", comScript(src.replace(IMP, 'import { existsSync, readdirSync, writeFileSync } from "fs";'))],
    ["o fs inteiro", comScript(src.replace(IMP, `${IMP}\nimport * as fs from "node:fs";`))],
    ["child_process", comScript(src.replace(IMP, `${IMP}\nimport { spawnSync } from "child_process";`))],
    ["fs/promises", comScript(src.replace(IMP, `${IMP}\nimport { readFile } from "fs/promises";`))],
    ["promises do fs", comScript(src.replace(IMP, 'import { existsSync, readdirSync, promises } from "fs";'))],
    ["openSync", comScript(src.replace(IMP, 'import { existsSync, readdirSync, openSync as o } from "fs";'))],
    ["createRequire", comScript(src.replace(IMP, `${IMP}\nimport { createRequire } from "module";`))],
    ["import dinamico", comScript(`${src}\nconst x = await import("fs");\n`)],
    ["import sem espacos", comScript(src.replace(IMP, `${IMP}\nimport{writeFileSync}from"fs";`))],
    ["getBuiltinModule", comScript(`${src}\nconst fs = process.getBuiltinModule("fs");\n`)],
    ["uma leitura com flag w+", comScript(`${src}\nreadFileSync("x", { flag: "w+" });\n`)],
    ["a lib a reexportar", (f) => (f === LIB ? `export { writeFileSync } from "fs";\n${readFileSync(f, "utf8")}` : readFileSync(f, "utf8"))],
    ["a lib a escrever", (f) => (f === LIB ? `import { writeFileSync } from "fs";\n${readFileSync(f, "utf8")}` : readFileSync(f, "utf8"))],
  ];
  registarResultado("check-e2e-config: controlo — cada escrita injetada numa copia poe a prova vermelha", injecoes.flatMap(([nome, ler]) => [
    ...espera(ler(SCRIPT) !== src || ler(LIB) !== readFileSync(LIB, "utf8"), `${nome}: a injecao nao mudou nada (o import do script mudou?)`),
    ...espera(podeEscrever(SCRIPT, ler).length > 0, `${nome}: passou`),
  ]));
  // E em cada lib do 745b (a recursao pelos imports e o que as alcanca: um import mudado e a prova deixava de as ver).
  registarResultado("check-e2e-config: controlo — uma escrita injetada em cada lib do 745b poe a prova vermelha", LIBS_745B.flatMap((l) => {
    const ler = (f) => (f === l ? `import { writeFileSync } from "fs";\n${readFileSync(f, "utf8")}` : readFileSync(f, "utf8"));
    return espera(podeEscrever(SCRIPT, ler).length > 0, `${l}: a escrita injetada passou`);
  }));
}
