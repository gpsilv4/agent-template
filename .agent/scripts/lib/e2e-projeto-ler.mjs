/**
 * O E2E de um projeto fora do config: o `check-machine` no `package.json`, e os tectos do `e2e.yml` (#745, 745b) — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE: o `/e2e-tests` §2 manda encadear o `check-machine` no proprio `test:e2e` (com a porta do config), e
 * escrever a medicao ao lado de cada tecto do `e2e.yml`. O `/upgrade` traz as regras mas nao toca no `package.json` nem
 * no `e2e.yml` do projeto. So o script do `/upgrade` (`check-e2e-config.mjs`) usa isto. Funcoes puras: quem le o disco e
 * o script, e nada aqui escreve.
 *
 * `lerMaquina` (o `package.json`; so o `test:e2e`, porque so ele o §2 receita — o `test:security` corre no CI, onde o
 * `check-machine` sai 0):
 * - sem o `check-machine` no projeto: `info` (num parcial falta de proposito; num completo o `/upgrade` ja o trouxe);
 * - o `check-machine` tem de vir no inicio (ou depois de um `&&`, com `VAR=x` antes se houver) e ligar-se ao
 *   `playwright test` so por `&&` (um `npm run build &&` ou um wrapper no meio contam); `;`, `||` e `&` nao param o
 *   E2E com a maquina ocupada. So no `pretest` o `npm run test:e2e` nunca o corre;
 * - o `--port` (`N`, `=N`, `${E2E_PORT:-N}`, repetivel) conforme se UM for a porta do config;
 * - um wrapper que carrega um `.env` antes do config inteiro (`dotenv`, `dotenvx`, `env-cmd`, `--env-file`) e do alvo.
 * `lerTectos` (o `e2e.yml`; so os jobs `e2e` e `security`): o `timeout-minutes` DO JOB (um de um passo nao conta) com a
 * medicao fechada no bloco de comentarios colado a ele, `# medido <AAAA-MM-DD>: <n> testes, <m> min, folga <f> min`, e
 * um tecto de pelo menos `m + f`.
 *
 * Os eventos nascem aqui, logo este ficheiro esta em `PARES` (`lib/pares.mjs`), com o sinal `evento(`.
 */
import { DATA } from "./e2e-js-texto.mjs";
import { chavesDoJob, jobsDe } from "./jobs-workflow.mjs";

// O `check-machine`: com `VAR=x` (o `MACHINE_MAX_LOAD`, documentado nele) ou um `cross-env`/`env` antes, e o caminho
// com ou sem aspas. Ate ao `playwright test`, so segmentos ligados por `&&` (um `npm run build` no meio para tambem).
const CAMINHO = String.raw`(?:\.\/)?\.agent\/scripts\/check-machine\.mjs`;
const MAQUINA = String.raw`(?:(?:npx[ \t]+)?cross-env[ \t]+|env[ \t]+)?(?:[A-Za-z_]\w*=\S*[ \t]+)*node[ \t]+(?:"${CAMINHO}"|'${CAMINHO}'|${CAMINHO})`;
const ENCADEADO = new RegExp(String.raw`(?:^|&&)[ \t]*${MAQUINA}((?:[ \t]+--port(?:=|[ \t]+)\S+)*)[ \t]*&&(?:[^&|;]*&&)*[ \t]*(?:[^&|;]*[ \t])?(?:npx[ \t]+)?playwright[ \t]+test\b`);
const PLAYWRIGHT = /(?:^|[ \t&|;])(?:npx[ \t]+)?playwright[ \t]+test\b/;
const PORTA = /--port(?:=|[ \t]+)(\S+)/g;
// Um wrapper em qualquer palavra do comando: tambem atras de outro (`cross-env X=1 dotenv --`, `pnpm exec dotenv`). E o
// preload do `dotenv/config` (`-r`, `--require`, `--import`, tambem num `NODE_OPTIONS`): o mesmo `.env` antes de tudo.
const WRAPPER = /(?:^|[\s&|;])(?:dotenvx?|env-cmd)(?![\w./-])|--env-file\b|(?:^|[\s'"=])dotenv\/config(?![\w./-])/;
// `teste` ou `testes`, e o `Medido` com maiuscula: uma virgula a mais nao pode deixar a sugestao para sempre.
const MEDICAO = new RegExp(String.raw`^[ \t]*#[ \t]*[Mm]edido ${DATA}: \d+ testes?, (\d+(?:[.,]\d+)?) min, folga (\d+(?:[.,]\d+)?) min\b`);

/** A linha (0-based) onde `"chave"` aparece no `package.json`, ou 0. */
const linhaDe = (texto, chave) => Math.max(0, texto.split("\n").findIndex((l) => l.includes(`"${chave}"`)));
const numero = (s) => Number(s.replace(",", "."));

/** O `check-machine` e o wrapper do `.env` no `test:e2e`. `portas`: as do config (`lerPadroes`), `null` se por ler. */
export function lerMaquina({ temMaquina, pkg, portas }) {
  const eventos = [];
  const evento = (tipo, l, extra = {}) => eventos.push({ tipo, l, ...extra });
  let scripts;
  try {
    scripts = JSON.parse(pkg).scripts ?? {};
  } catch {
    evento("nao-li", 0, { razao: "package" });
    return { eventos };
  }
  if (!temMaquina) evento("info", 0, { razao: "sem-check-machine" });
  const cmd = typeof scripts["test:e2e"] === "string" ? scripts["test:e2e"] : null;
  const l = linhaDe(pkg, "test:e2e");
  if (cmd === null) {
    if (temMaquina) evento("nao-li", 0, { razao: "sem-test-e2e" });
    return { eventos };
  }
  if (WRAPPER.test(cmd)) evento("sugestao", l, { regra: "alvo-wrapper" });
  if (!temMaquina) return { eventos };
  if (!PLAYWRIGHT.test(cmd)) {
    evento("nao-li", l, { razao: "sem-playwright" });
    return { eventos };
  }
  const m = ENCADEADO.exec(cmd);
  if (!m) {
    const pre = ["pretest:e2e", "pretest"].find((k) => typeof scripts[k] === "string" && scripts[k].includes("check-machine.mjs"));
    evento("sugestao", l, { regra: pre && !cmd.includes("check-machine.mjs") ? "maquina-pretest" : "maquina-encadear" });
    return { eventos };
  }
  const lidas = [...m[1].matchAll(PORTA)].map(([, v]) => /^\d+$/.exec(v)?.[0] ?? /^\$\{E2E_PORT:-(\d+)\}$/.exec(v)?.[1] ?? null);
  if (lidas.length === 0) return { eventos };
  if (lidas.includes(null)) evento("nao-li", l, { razao: "porta-maquina" });
  else if (portas === null) evento("nao-li", l, { razao: "porta-config" });
  else if (portas.length > 0 && !lidas.some((n) => portas.includes(Number(n)))) evento("sugestao", l, { regra: "maquina-porta", portas });
  return { eventos };
}

/** Os tectos dos jobs `e2e` e `security` do `e2e.yml` (`texto` `null` sem o ficheiro). */
export function lerTectos(texto) {
  const eventos = [];
  const evento = (tipo, l, extra = {}) => eventos.push({ tipo, l, ...extra });
  const linhas = (texto ?? "").split(/\r\n|\r|\n/);
  const jobs = jobsDe(texto).filter((j) => j.id === "e2e" || j.id === "security");
  if (jobs.length === 0) {
    evento("info", 0, { razao: texto === null ? "sem-e2e-yml" : "sem-jobs" });
    return { eventos };
  }
  const iJobs = linhas.findIndex((l) => /^jobs[ \t]*:/.test(l));
  for (const j of jobs) {
    const inicio = linhas.findIndex((l, i) => i > iJobs && l === j.todas[0]);
    const chave = chavesDoJob(j.ls).find(({ l }) => /^[ \t]*timeout-minutes[ \t]*:/.test(l));
    if (!chave) {
      evento("sugestao", inicio, { regra: "tecto-ausente", job: j.id });
      continue;
    }
    const l = inicio + chave.k;
    const valor = /^[ \t]*timeout-minutes[ \t]*:[ \t]*(\S+)[ \t]*$/.exec(j.ls[chave.k])?.[1] ?? "";
    if (!/^\d+$/.test(valor)) {
      evento("nao-li", l, { razao: "tecto", job: j.id });
      continue;
    }
    // O bloco de comentarios colado ao tecto (sem linha em branco no meio): a medicao tem de estar nele.
    let medida = null;
    for (let k = chave.k - 1; k > 0 && /^[ \t]*#/.test(j.todas[k]); k--) medida ??= MEDICAO.exec(j.todas[k]);
    if (!medida) evento("sugestao", l, { regra: "tecto-sem-medicao", job: j.id });
    else if (Number(valor) < numero(medida[1]) + numero(medida[2])) {
      evento("sugestao", l, { regra: "tecto-abaixo", job: j.id, minimo: numero(medida[1]) + numero(medida[2]) });
    }
  }
  return { eventos };
}
