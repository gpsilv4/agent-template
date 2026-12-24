#!/usr/bin/env node
/**
 * Testes do `playwright.config.ts` de referencia de um derivado (`src/docs/exemplos/playwright-config.md`, #675) — {{PROJECT_NAME}}
 *
 * O exemplo nao corre em lado nenhum deste repo (o template nao tem `package.json`), e nenhum guard o le: esta suite e
 * a UNICA protecao dele. EXECUTA o bloco, num processo filho, com um `@playwright/test` falso (`defineConfig` e a
 * identidade): o que se prova e o NOSSO codigo — a porta (escolhida na constante ou na shell, a shell primeiro, nunca a
 * 3000, a mesma nos tres sitios), os workers (`E2E_WORKERS`, depois 1 no CI como o `check-machine` o le, depois a
 * formula), o alvo (`''` tratado como vazio; o externo ganha a porta e fica sem servidor) e o
 * `reuseExistingServer: false`. A ordem face a um `.env` e prosa do exemplo, nao prova desta suite.
 *
 * NUM DERIVADO, o exemplo e o `e2e-tests.md` sao dele: pode nao os ter (o processo minimo poda o `e2e-tests`) ou te-los
 * adaptado (outro comando, a porta escrita), e o `/upgrade` so reescreve os intactos. Ai, SKIP visivel com o nome de
 * cada caso, e sai 0; NO TEMPLATE e exigido (o precedente do Guard 22, `tests-runners.mjs`; `TP15`). "Intacto" e cada
 * sitio dos controlos uma so vez e a constante a `null`. A decisao e a `decide(ler)`, testada no mesmo processo com
 * leitores fabricados — sem argumento de linha de comando que mude a raiz.
 *
 * O ambiente do filho e montado pela `limpa()`: o de quem corre isto SEM as variaveis que o exemplo le (o GitHub
 * Actions define `CI=true`; um developer pode ter o `E2E_PORT` exportado — `TP3`), e cada caso poe so as suas.
 *
 *   node .agent/scripts/tests/test-exemplo-playwright.mjs
 */
import { spawnSync } from "child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { ehDerivado } from "../lib/derivado.mjs";
import { leOuNull } from "../lib/ficheiros.mjs";

const RAIZ = join(import.meta.dirname, "..", "..", "..");
const EXEMPLO = "src/docs/exemplos/playwright-config.md";
const WORKFLOW = ".agent/workflows/e2e-tests.md";
/** As variaveis que o exemplo le: nenhuma vem do ambiente de quem corre a suite. */
export const CHAVES = ["CI", "E2E_WORKERS", "E2E_PORT", "PLAYWRIGHT_BASE_URL", "TEST_WORKER_INDEX"];
const CONSTANTE = "const PORTA_DO_PROJETO: number | null = null;";
/** Os imports do bloco, pela ordem: o `@playwright/test` falso da fixture e o `node:os` sao os unicos que existem la. */
const IMPORTS = ['import { defineConfig, devices } from "@playwright/test";', 'import { availableParallelism } from "node:os";'];
const importsDe = (bloco) => bloco.split("\n").map((l) => l.trim()).filter((l) => /^import\b/.test(l));
/** Posta so no ambiente das copias que esta suite corre de verdade: com ela, a copia nao lanca copias de si mesma. */
const COPIA = "EXEMPLO_PLAYWRIGHT_COPIA";

let passed = 0;
const falhas = [];
function caso(nome, fn) {
  let p;
  try {
    p = fn() ?? [];
  } catch (err) {
    p = [`rebentou: ${err instanceof Error ? err.message : String(err)}`];
  }
  if (p.length === 0) {
    passed++;
    console.log(`  PASS  ${nome}`);
  } else {
    falhas.push(nome);
    console.log(`  FAIL  ${nome}`);
    for (const m of p) console.log(`          ${m}`);
  }
}
const espera = (cond, msg) => (cond ? [] : [msg]);
const vezes = (texto, sitio) => texto.split(sitio).length - 1;

/** Os blocos ```ts``` de um `.md` (um checkout com CRLF tambem: `core.autocrlf`). */
export const blocosTs = (md) => [...md.replace(/\r\n/g, "\n").matchAll(/^```ts\n([\s\S]*?)^```$/gm)].map((m) => m[1]);

/** Uma copia do ambiente sem as `chaves`. */
export function limpa(env, chaves = CHAVES) {
  const copia = { ...env };
  for (const k of chaves) delete copia[k];
  return copia;
}

// --- A execucao do bloco ---

const FALSO = 'export const defineConfig = (c) => c;\nexport const devices = { "Desktop Chrome": { browserName: "chromium" } };\n';
/** O filho: importa o config e imprime UMA linha com marcador — o config, o `workers`, a `porta`, ou o erro. */
const FILHO = `import { pathToFileURL } from "node:url";
const [modo, a, b] = process.argv.slice(1);
try {
  const m = await import(pathToFileURL(process.cwd() + "/playwright.config.ts").href);
  const out = modo === "workers" ? { workers: m.workers(process.env, Number(a)) }
    : modo === "porta" ? { porta: m.porta(a, b === "null" ? null : Number(b)) }
    : { config: m.default };
  console.log("@@E2E@@" + JSON.stringify(out));
} catch (e) {
  console.log("@@E2E@@" + JSON.stringify({ erro: e instanceof Error ? e.message : String(e) }));
}`;

/** Corre o `bloco` numa fixture, com o ambiente limpo mais `extra`. Devolve `{ config?, workers?, porta?, erro?, stderr }`. */
function corre(bloco, extra = {}, { modo = "config", args = [], base = limpa(process.env) } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "exemplo-playwright-test-"));
  try {
    const pw = join(dir, "node_modules", "@playwright", "test");
    mkdirSync(pw, { recursive: true });
    writeFileSync(join(pw, "package.json"), JSON.stringify({ name: "@playwright/test", type: "module", exports: "./index.js" }));
    writeFileSync(join(pw, "index.js"), FALSO);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
    writeFileSync(join(dir, "playwright.config.ts"), bloco);
    // O `execArgv` do pai: quem decidiu correr pelo `process.features.typescript` dele (um `--experimental-strip-types`
    // num Node 22) tem de dar ao filho o mesmo Node.
    const r = spawnSync(process.execPath, [...process.execArgv, "--input-type=module", "-e", FILHO, modo, ...args.map(String)], {
      cwd: dir,
      env: { ...base, ...extra },
      encoding: "utf8",
      timeout: 30000,
    });
    const linha = (r.stdout ?? "").split("\n").find((l) => l.startsWith("@@E2E@@"));
    if (!linha) return { erro: `sem resposta do filho (status ${r.status}): ${(r.stderr ?? "").slice(0, 300)}`, stderr: r.stderr ?? "" };
    return { ...JSON.parse(linha.slice("@@E2E@@".length)), stderr: r.stderr ?? "", stdout: r.stdout ?? "" };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const rebenta = (r, frag) => espera(typeof r.erro === "string" && r.erro.includes(frag), `esperava um erro com "${frag}"; veio ${JSON.stringify(r.erro ?? r.config ?? r.workers ?? r.porta)}`);
const semErro = (r) => espera(r.erro === undefined, `nao devia rebentar: ${r.erro}`);
const PORTA = { E2E_PORT: "3123" };
const POLUIDO = { ...process.env, CI: "true", E2E_PORT: "9999", PLAYWRIGHT_BASE_URL: "https://x.example", E2E_WORKERS: "7", TEST_WORKER_INDEX: "2" };
/** O bloco como um derivado o deixa depois do bootstrap: a porta escrita na constante. */
const comConstante = (b, n) => b.replace(CONSTANTE, CONSTANTE.replace("= null;", `= ${n};`));

/** Os casos sobre um bloco. Cada um devolve a lista de problemas; os controlos chamam-nos com um bloco mutado. */
const CASOS = {
  semPorta: (b) => rebenta(corre(b), "escolher a porta"),
  porta3000: (b) => rebenta(corre(b, { E2E_PORT: "3000" }), "npm run dev"),
  porta1023: (b) => rebenta(corre(b, { E2E_PORT: "1023" }), "1024-65535"),
  porta3123: (b) => {
    const r = corre(b, PORTA);
    const c = r.config ?? {};
    return [
      ...semErro(r),
      ...espera(c.use?.baseURL === "http://localhost:3123", `baseURL ${c.use?.baseURL}`),
      ...espera(c.webServer?.url === "http://localhost:3123", `webServer.url ${c.webServer?.url}`),
      ...espera(/-p 3123\b/.test(c.webServer?.command ?? ""), `webServer.command ${c.webServer?.command}`),
      ...espera(c.webServer?.reuseExistingServer === false, `reuseExistingServer ${c.webServer?.reuseExistingServer}`),
      ...espera(r.stderr.includes("E2E contra http://localhost:3123"), "o stderr nao diz contra que alvo corre"),
      ...espera(!(r.stdout ?? "").includes("E2E contra"), "o alvo saiu no stdout (o do reporter)"),
    ];
  },
  // A porta escrita na constante (o caminho de um derivado), e a shell a ganhar-lhe.
  constante: (b) => {
    const so = corre(comConstante(b, 4123));
    const comShell = corre(comConstante(b, 4123), { E2E_PORT: "5000" });
    return [
      ...semErro(so),
      ...espera(so.config?.use?.baseURL === "http://localhost:4123" && /-p 4123\b/.test(so.config?.webServer?.command ?? ""), `so a constante: ${JSON.stringify(so.config?.webServer)}`),
      ...semErro(comShell),
      ...espera(comShell.config?.use?.baseURL === "http://localhost:5000", `E2E_PORT=5000 sobre a constante 4123 deu ${comShell.config?.use?.baseURL}`),
    ];
  },
  // A porta na constante e sem E2E_PORT: o import do config nao depende da shell, e um mutante dela reprova AQUI, na
  // precedencia, e nao no carregamento.
  porta: (b) => {
    const c = comConstante(b, 4000);
    return [
      ...espera(corre(c, {}, { modo: "porta", args: ["", 4123] }).porta === 4123, "porta('', 4123) nao deu 4123"),
      ...espera(corre(c, {}, { modo: "porta", args: ["5000", 4123] }).porta === 5000, "porta('5000', 4123) nao deu 5000"),
      ...rebenta(corre(c, {}, { modo: "porta", args: ["", 3000] }), "npm run dev"),
    ];
  },
  worker: (b) => {
    const r = corre(b, { ...PORTA, TEST_WORKER_INDEX: "1" });
    return [...semErro(r), ...espera(!r.stderr.includes("E2E contra"), "um worker repete o \"E2E contra\"")];
  },
  alvoVazio: (b) => {
    const r = corre(b, { ...PORTA, PLAYWRIGHT_BASE_URL: "" });
    return [...semErro(r), ...espera(r.config?.webServer !== undefined && r.config?.use?.baseURL === "http://localhost:3123", `com o alvo vazio: ${JSON.stringify(r.config)}`)];
  },
  externoGanha: (b) => {
    const r = corre(b, { PLAYWRIGHT_BASE_URL: "https://x.example", E2E_PORT: "4500" });
    return [
      ...semErro(r),
      ...espera(r.config?.use?.baseURL === "https://x.example", `baseURL ${r.config?.use?.baseURL}`),
      ...espera(r.config !== undefined && !("webServer" in r.config), "com um alvo externo nao ha servidor local (nem a chave)"),
    ];
  },
  workers3comCI: (b) => espera(corre(b, { ...PORTA, E2E_WORKERS: "3", CI: "1" }).config?.workers === 3, "E2E_WORKERS=3 com CI=1 nao deu 3"),
  ci1: (b) => espera(corre(b, { ...PORTA, CI: "1" }, { modo: "workers", args: [16] }).workers === 1, "CI=1 com 16 nucleos nao deu 1"),
  ciFalso: (b) => ["false", "0", "FALSE"].flatMap((v) =>
    espera(corre(b, { ...PORTA, CI: v }, { modo: "workers", args: [16] }).workers === 4, `CI=${v} com 16 nucleos nao deu 4 (contou como CI)`)),
  workers9: (b) => rebenta(corre(b, { ...PORTA, E2E_WORKERS: "9" }), "E2E_WORKERS"),
  formula40: (b) => espera(corre(b, PORTA, { modo: "workers", args: [40] }).workers === 4, "40 nucleos nao deu 4"),
};

/** O bloco com UM sitio trocado, e o caso dele tem de mudar de resultado. Os sitios tambem dizem o que e "intacto". */
const CONTROLOS = [
  ["sem o throw da porta por escolher", 'if (bruto === "") throw', 'if (false) throw', CASOS.semPorta],
  ["sem a recusa da 3000", "if (Number(bruto) === 3000) throw", "if (false) throw", CASOS.porta3000],
  ["o limite de baixo em 1023", "Number(bruto) < 1024", "Number(bruto) < 1023", CASOS.porta1023],
  ["a shell ignorada", 'const bruto = daShell || (doProjeto === null ? "" : String(doProjeto));', 'const bruto = doProjeto === null ? "" : String(doProjeto);', CASOS.porta],
  ["a constante antes da shell", 'daShell || (doProjeto === null ? "" : String(doProjeto))', '(doProjeto === null ? "" : String(doProjeto)) || daShell', CASOS.constante],
  ["a constante nao ligada", "porta(PORTA_DA_SHELL, PORTA_DO_PROJETO)", "porta(PORTA_DA_SHELL, null)", CASOS.constante],
  ["o '' do e2e.yml como alvo externo", 'const LOCAL = ALVO_EXTERNO === "";', 'const LOCAL = process.env["PLAYWRIGHT_BASE_URL"] === undefined;', CASOS.alvoVazio],
  ["o E2E_PORT a ganhar ao alvo externo", "const LOCAL = ALVO_EXTERNO", 'const LOCAL = PORTA_DA_SHELL !== "" || ALVO_EXTERNO', CASOS.externoGanha],
  ["o E2E_WORKERS ignorado com o CI", 'const pedido = env["E2E_WORKERS"];', 'const pedido = emCI(env) ? undefined : env["E2E_WORKERS"];', CASOS.workers3comCI],
  ["sem o 1 do CI", "if (emCI(env)) return 1;", "", CASOS.ci1],
  ["o CI=false a contar como CI", 'return ci !== "" && !/^(?:0|false)$/i.test(ci);', 'return ci !== "";', CASOS.ciFalso],
  ["o tecto da formula em 8", "Math.min(4,", "Math.min(8,", CASOS.formula40],
  ["a validacao a aceitar 9", "/^[1-8]$/", "/^[1-9]$/", CASOS.workers9],
  ["a 3000 fixa no command", "-p ${PORTA_LOCAL}", "-p 3000", CASOS.porta3123],
  ["o alvo dito em cada worker", 'if (!process.env["TEST_WORKER_INDEX"]) ', "", CASOS.worker],
  ["o alvo dito no stdout", "process.stderr.write(`E2E contra", "process.stdout.write(`E2E contra", CASOS.porta3123],
  ["o reuse ligado em local", "reuseExistingServer: false, timeout", "reuseExistingServer: !process.env.CI, timeout", CASOS.porta3123],
];

/**
 * Corre-se aqui, ou salta-se? `"template"` e `"derivado"` correm; `"derivado-sem"` (o exemplo ou o workflow ausente) e
 * `"derivado-adaptado"` (o bloco mudado num sitio que a suite prova, a porta escrita, ou o workflow sem citar o
 * exemplo) saltam. As `opcoes` so existem para os controlos desta suite.
 */
export function decide(ler, { forcaDerivado = false, semAdaptado = false, soFuncoes = false, semImports = false } = {}) {
  if (!forcaDerivado && !ehDerivado(ler)) return "template";
  const md = ler(EXEMPLO);
  const wf = ler(WORKFLOW);
  if (md === null || wf === null) return "derivado-sem";
  if (semAdaptado) return "derivado";
  const b = blocosTs(md);
  const sitios = soFuncoes ? ["export function porta(", "export function workers("] : [CONSTANTE, ...CONTROLOS.map(([, de]) => de)];
  // Os imports exatamente os do exemplo: um acrescentado (ex.: o `@next/env` do comentario do `.env`) nao existe na
  // fixture, e a suite rebentava num bloco que ja e do derivado em vez de saltar.
  const importsCertos = soFuncoes || semImports || JSON.stringify(importsDe(b[0] ?? "")) === JSON.stringify(IMPORTS);
  const intacto = b.length === 1 && sitios.every((s) => vezes(b[0], s) === 1) && importsCertos && wf.includes(EXEMPLO);
  return intacto ? "derivado" : "derivado-adaptado";
}

// --- A decisao (o mesmo processo, leitores fabricados) ---

const lerRaiz = (p) => leOuNull(join(RAIZ, p));
const ler = (ficheiros) => (p) => (p in ficheiros ? ficheiros[p] : null);
const MD_REAL = lerRaiz(EXEMPLO) ?? "";
const COMANDO = "npm run start -- -p ${PORTA_LOCAL}";
/** Um exemplo "intacto" que nao depende do disco: cada sitio uma vez (os contidos noutro saem — ja la estao). Num
 *  derivado o `MD_REAL` pode faltar ou ser dele, e os leitores fabricados tem de dar o mesmo resultado em todo o lado. */
// As duas funcoes tambem: o controlo `soFuncoes` (o criterio antigo) tem de as encontrar.
const pecas = [...IMPORTS, CONSTANTE, COMANDO, "export function porta(", "export function workers(", ...CONTROLOS.map(([, de]) => de)];
const MD_SINTETICO = "```ts\n" + pecas.filter((p, i) => !pecas.some((q, j) => j !== i && q !== p && q.includes(p))).join("\n") + "\n```\n";
const MARCA = { ".agent/.template-version": "versao: v1\n", [WORKFLOW]: `ver ${EXEMPLO}\n` };
const LEITORES = {
  sem: { ".agent/.template-version": "versao: v1\n" },
  semWorkflow: { ".agent/.template-version": "versao: v1\n", [EXEMPLO]: MD_SINTETICO },
  wfSemCitar: { ...MARCA, [WORKFLOW]: "o E2E deste projeto\n", [EXEMPLO]: MD_SINTETICO },
  adaptado: { ...MARCA, [EXEMPLO]: "```ts\nexport default {};\n```\n" },
  intacto: { ...MARCA, [EXEMPLO]: MD_SINTETICO },
  outroComando: { ...MARCA, [EXEMPLO]: MD_SINTETICO.replace(COMANDO, "vite preview --port ${PORTA_LOCAL}") },
  portaEscrita: { ...MARCA, [EXEMPLO]: comConstante(MD_SINTETICO, 4123) },
  crlf: { ...MARCA, [EXEMPLO]: MD_SINTETICO.replace(/\n/g, "\r\n") },
  importExtra: { ...MARCA, [EXEMPLO]: MD_SINTETICO.replace("```ts\n", '```ts\nimport { loadEnvConfig } from "@next/env";\n') },
  real: { ...MARCA, [EXEMPLO]: MD_REAL },
  templateSemExemplo: { ".agent/BOOTSTRAP.md": "# bootstrap\n" },
};
const d = (k, o) => decide(ler(LEITORES[k]), o);
const NO_TEMPLATE = !ehDerivado(lerRaiz);

caso("o exemplo sintetico tem cada sitio uma so vez (a base dos leitores fabricados)", () =>
  pecas.flatMap((s) => espera(vezes(MD_SINTETICO, s) === 1, `${vezes(MD_SINTETICO, s)}x: ${s}`)));
caso("decide: derivado sem o exemplo -> salta", () => espera(d("sem") === "derivado-sem", d("sem")));
caso("decide: derivado com o exemplo e sem o e2e-tests.md -> salta", () => espera(d("semWorkflow") === "derivado-sem", d("semWorkflow")));
caso("decide: o e2e-tests.md sem citar o exemplo -> salta", () => espera(d("wfSemCitar") === "derivado-adaptado", d("wfSemCitar")));
caso("decide: derivado com o workflow intacto e o bloco adaptado -> salta pela deteccao, nao pela ausencia", () => espera(d("adaptado") === "derivado-adaptado", d("adaptado")));
caso("decide: derivado com os dois intactos -> corre", () => espera(d("intacto") === "derivado", d("intacto")));
caso("decide: o exemplo com CRLF conta como intacto", () => espera(d("crlf") === "derivado", d("crlf")));
// So no template: o exemplo DESTE repo e o intacto que um derivado recebe. Num derivado e dele, e pode nao o ser.
const NOME_REAL = "decide: o exemplo real deste repo conta como intacto";
if (NO_TEMPLATE) caso(NOME_REAL, () => espera(d("real") === "derivado", d("real")));
else console.log(`  SKIP  ${NOME_REAL} — num derivado, o exemplo e do projeto`);
caso("decide: um import acrescentado ao bloco -> salta (a fixture nao o tem)", () => espera(d("importExtra") === "derivado-adaptado", d("importExtra")));
caso("decide: as duas funcoes la, mas outro comando no webServer -> salta", () => espera(d("outroComando") === "derivado-adaptado", d("outroComando")));
caso("decide: as duas funcoes la, mas a porta escrita na constante -> salta", () => espera(d("portaEscrita") === "derivado-adaptado", d("portaEscrita")));
caso("decide: sem a marca e com o BOOTSTRAP.md (o template), sem o exemplo -> exige", () => espera(d("templateSemExemplo") === "template", d("templateSemExemplo")));
caso("controlo: decide com o ramo do template forcado a derivado -> o template sem exemplo salta", () =>
  espera(d("templateSemExemplo", { forcaDerivado: true }) !== "template", "o controlo nao mudou o resultado"));
caso("controlo: decide sem a deteccao de adaptado -> o bloco adaptado corre", () =>
  espera(d("adaptado", { semAdaptado: true }) === "derivado", "o controlo nao mudou o resultado"));
caso("controlo: decide so pelas duas funcoes -> o outro comando e a porta escrita correriam (e reprovavam)", () =>
  espera(d("outroComando", { soFuncoes: true }) === "derivado" && d("portaEscrita", { soFuncoes: true }) === "derivado", "o controlo nao mudou o resultado"));
caso("controlo: decide sem olhar para os imports -> o import acrescentado correria (e rebentava)", () =>
  espera(d("importExtra", { semImports: true }) === "derivado", "o controlo nao mudou o resultado"));

const estado = decide(lerRaiz);
caso("o repo: e o template, e o exemplo e exigido aqui", () => (ehDerivado(lerRaiz) ? [] : espera(estado === "template", estado)));

/** Esta suite, corrida de verdade numa copia com a arvore minima de um projeto (`ficheiros`). Devolve `{ status, stdout }`. */
function correSuite(ficheiros) {
  const dir = mkdtempSync(join(tmpdir(), "exemplo-playwright-test-"));
  try {
    const scripts = join(dir, ".agent", "scripts");
    mkdirSync(join(scripts, "tests"), { recursive: true });
    mkdirSync(join(scripts, "lib"), { recursive: true });
    // A suite e ESTE ficheiro (o que corre agora, e nao o caminho fixo): a copia prova o codigo que esta a ser julgado.
    writeFileSync(join(scripts, "tests", "test-exemplo-playwright.mjs"), leOuNull(import.meta.filename) ?? "");
    for (const f of ["lib/derivado.mjs", "lib/ficheiros.mjs"]) writeFileSync(join(scripts, f), lerRaiz(`.agent/scripts/${f}`) ?? "");
    for (const [p, conteudo] of Object.entries(ficheiros)) {
      mkdirSync(join(dir, p, ".."), { recursive: true });
      writeFileSync(join(dir, p), conteudo);
    }
    // A marca `COPIA`: a copia (tambem a "como template" do controlo) nao volta a lancar copias de si mesma.
    const env = { ...limpa(process.env), [COPIA]: "1" };
    const r = spawnSync(process.execPath, [...process.execArgv, join(scripts, "tests", "test-exemplo-playwright.mjs")], { cwd: dir, env, encoding: "utf8", timeout: 120000 });
    return { status: r.status, stdout: r.stdout ?? "" };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
// So no template (a copia e um derivado, e nao volta a correr isto): o SKIP de um derivado e exit 0 de verdade, e nao
// so um `decide` certo. Controlo: a mesma copia como template (sem a marca, com o BOOTSTRAP.md) exige, e sai 1.
// A linha de SKIP INTEIRA de cada razao: um pedaco ("adaptado") casava com o nome de outro caso impresso como PASS.
const SKIP_SEM = "SKIP  a formula — num derivado, sem o exemplo ou sem o e2e-tests.md";
const SKIP_ADAPTADO = "SKIP  a formula — num derivado, com o exemplo ou o e2e-tests.md adaptado";
const NOMES_REAIS = [
  "corrida real: um derivado sem o exemplo salta, com a razao dele, e sai 0",
  "corrida real: um derivado com a porta escrita no exemplo salta, com a razao dele, e sai 0",
  "controlo: a mesma copia como template, sem o exemplo -> exige, e sai 1",
];
const falhasDe = (r) => `saiu ${r.status}: ${r.stdout.split("\n").filter((l) => l.includes("FAIL")).join(" | ")}`;
if (NO_TEMPLATE && process.env[COPIA] !== "1") {
  caso(NOMES_REAIS[0], () => {
    const r = correSuite({ ".agent/.template-version": "versao: v1\n", [WORKFLOW]: `ver ${EXEMPLO}\n` });
    return [...espera(r.status === 0, falhasDe(r)), ...espera(r.stdout.includes(SKIP_SEM) && !r.stdout.includes(SKIP_ADAPTADO), "sem o SKIP da razao certa")];
  });
  caso(NOMES_REAIS[1], () => {
    const r = correSuite({ ".agent/.template-version": "versao: v1\n", [WORKFLOW]: `ver ${EXEMPLO}\n`, [EXEMPLO]: comConstante(MD_REAL, 4123) });
    return [...espera(r.status === 0, falhasDe(r)), ...espera(r.stdout.includes(SKIP_ADAPTADO) && !r.stdout.includes(SKIP_SEM), "sem o SKIP da razao certa")];
  });
  caso(NOMES_REAIS[2], () => {
    const r = correSuite({ ".agent/BOOTSTRAP.md": "# bootstrap\n", [WORKFLOW]: `ver ${EXEMPLO}\n` });
    return [...espera(r.status === 1, `saiu ${r.status}`), ...espera(r.stdout.includes("FAIL  o exemplo tem um so bloco ts"), "reprovou, mas nao por faltar o exemplo")];
  });
} else {
  const porque = NO_TEMPLATE ? "numa copia desta suite (nao lanca copias de si mesma)" : "num derivado (so o template as corre)";
  for (const n of NOMES_REAIS) console.log(`  SKIP  ${n} — ${porque}`);
}

const NOMES = [
  "o exemplo tem um so bloco ts, sem placeholders", "o e2e-tests.md cita o exemplo", "o Node corre TypeScript",
  "sem porta rebenta", "E2E_PORT=3000 rebenta", "E2E_PORT abc/1023/65536 rebentam", "E2E_PORT 1024/65535 passam",
  "E2E_PORT=3123: a mesma porta nos tres sitios, reuse false, o alvo dito", "a porta na constante, e a shell primeiro",
  "um worker nao repete o alvo", "um alvo externo, sem porta", "o alvo externo ganha ao E2E_PORT", "PLAYWRIGHT_BASE_URL vazio",
  "workers", "CI=false/0", "a formula", "o ambiente poluido", "os controlos",
];

if (estado === "derivado-sem" || estado === "derivado-adaptado") {
  const porque = estado === "derivado-sem" ? "sem o exemplo ou sem o e2e-tests.md" : "com o exemplo ou o e2e-tests.md adaptado";
  for (const n of NOMES) console.log(`  SKIP  ${n} — num derivado, ${porque}`);
} else if (!process.features?.typescript) {
  if (estado === "template") caso("o Node corre TypeScript (process.features.typescript)", () => ["no template o Node do .nvmrc corre TypeScript; este nao"]);
  else console.log(`  SKIP  ${NOMES.join(", ")} — o Node ${process.versions.node} nao corre TypeScript`);
} else {
  const blocos = blocosTs(MD_REAL);
  const B = blocos[0] ?? "";
  caso("o exemplo tem um so bloco ts, sem placeholders", () => [
    ...espera(blocos.length === 1, `${blocos.length} blocos ts`),
    ...espera(!B.includes("{{"), "o bloco tem {{"),
  ]);
  caso("o e2e-tests.md cita o exemplo, e o exemplo existe", () => espera((lerRaiz(WORKFLOW) ?? "").includes(EXEMPLO) && MD_REAL !== "", "o ponteiro nao resolve"));

  caso("sem porta (nem na constante nem na shell), rebenta a pedir a porta", () => CASOS.semPorta(B));
  caso("E2E_PORT=3000 rebenta, a dizer porque", () => CASOS.porta3000(B));
  caso("E2E_PORT abc / 1023 / 65536 rebentam", () => [
    ...rebenta(corre(B, { E2E_PORT: "abc" }), "1024-65535"),
    ...CASOS.porta1023(B),
    ...rebenta(corre(B, { E2E_PORT: "65536" }), "1024-65535"),
  ]);
  caso("E2E_PORT 1024 / 65535 passam (as fronteiras)", () => [...semErro(corre(B, { E2E_PORT: "1024" })), ...semErro(corre(B, { E2E_PORT: "65535" }))]);
  caso("E2E_PORT=3123: a mesma porta no baseURL, no url e no command; reuse false; o alvo dito no stderr", () => CASOS.porta3123(B));
  caso("a porta na constante (4123) chega aos tres sitios, e o E2E_PORT=5000 ganha-lhe", () => CASOS.constante(B));
  caso("porta(): a constante, a shell primeiro, e a 3000 na constante rebenta", () => CASOS.porta(B));
  caso("um worker (TEST_WORKER_INDEX) carrega sem erro e nao repete o \"E2E contra\"", () => CASOS.worker(B));
  caso("um alvo externo, sem porta: sem webServer, e o alvo dito", () => {
    const r = corre(B, { PLAYWRIGHT_BASE_URL: "https://x.example" });
    return [
      ...semErro(r),
      ...espera(r.config !== undefined && !("webServer" in r.config), "com um alvo externo nao ha servidor local"),
      ...espera(r.config?.use?.baseURL === "https://x.example", `baseURL ${r.config?.use?.baseURL}`),
      ...espera(r.stderr.includes("E2E contra https://x.example"), "o stderr nao diz o alvo"),
    ];
  });
  caso("o alvo externo ganha a um E2E_PORT definido", () => CASOS.externoGanha(B));
  caso("PLAYWRIGHT_BASE_URL='' (o e2e.yml sem input) conta como local", () => CASOS.alvoVazio(B));
  caso("E2E_WORKERS=3 ganha ao CI", () => CASOS.workers3comCI(B));
  caso("CI=1 sem E2E_WORKERS, 16 nucleos: 1", () => CASOS.ci1(B));
  caso("CI=false / 0 / FALSE nao contam como CI (como o check-machine)", () => CASOS.ciFalso(B));
  caso("E2E_WORKERS 1 / 8 (as fronteiras)", () => [
    ...espera(corre(B, { ...PORTA, E2E_WORKERS: "1" }).config?.workers === 1, "1 nao deu 1"),
    ...espera(corre(B, { ...PORTA, E2E_WORKERS: "8" }).config?.workers === 8, "8 nao deu 8"),
  ]);
  caso("E2E_WORKERS 0 / 9 / 2x rebentam", () => ["0", "9", "2x"].flatMap((v) => rebenta(corre(B, { ...PORTA, E2E_WORKERS: v }), "E2E_WORKERS")));
  caso("a formula: 1, 4, 8, 11, 16, 40 nucleos -> 1, 1, 2, 2, 4, 4", () =>
    [[1, 1], [4, 1], [8, 2], [11, 2], [16, 4], [40, 4]].flatMap(([n, w]) => {
      const r = corre(B, PORTA, { modo: "workers", args: [n] });
      return espera(r.workers === w, `${n} nucleos deu ${r.workers ?? r.erro} (esperado ${w})`);
    }));
  caso("o ambiente poluido, limpo: (a) sem porta rebenta; (b) com porta, 16 nucleos -> 4", () => [
    ...rebenta(corre(B, {}, { base: limpa(POLUIDO) }), "escolher a porta"),
    ...espera(corre(B, PORTA, { modo: "workers", args: [16], base: limpa(POLUIDO) }).workers === 4, "o CI ou o E2E_WORKERS do pai chegaram ao filho"),
  ]);

  for (const [nome, de, para, fn] of CONTROLOS) {
    caso(`controlo: ${nome} -> o caso dele reprova`, () => {
      // UMA ocorrencia: com duas (ex: a mesma frase num comentario), o `replace` mutava a errada e o controlo nao provava nada.
      const n = vezes(B, de);
      if (n !== 1) return [`o sitio do controlo aparece ${n} vezes no exemplo (esperado 1): ${de}`];
      return espera(fn(B.replace(de, para)).length > 0, "o mutante passou");
    });
  }
  caso("controlo: a limpeza sem o CI -> o poluido (b) da 1", () =>
    espera(corre(B, PORTA, { modo: "workers", args: [16], base: limpa(POLUIDO, CHAVES.filter((k) => k !== "CI")) }).workers === 1, "o mutante passou"));
  caso("controlo: a limpeza sem o E2E_PORT -> o poluido (a) nao rebenta", () =>
    espera(corre(B, {}, { base: limpa(POLUIDO, CHAVES.filter((k) => k !== "E2E_PORT" && k !== "PLAYWRIGHT_BASE_URL")) }).erro === undefined, "o mutante passou"));
}

console.log("");
console.log(`  ${passed} passaram, ${falhas.length} falharam.`);
if (falhas.length) {
  console.log("\n  Um exemplo de config que um derivado copia e nao faz o que a regra diz e pior do que nenhum.\n");
  process.exit(1);
}
console.log("\n  Todos os testes do exemplo do playwright.config passaram.\n");
process.exit(0);
