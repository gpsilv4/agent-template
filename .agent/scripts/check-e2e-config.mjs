#!/usr/bin/env node
/**
 * O config do Playwright de um projeto contra as regras do `/e2e-tests` — sugere, nunca escreve (#745) — {{PROJECT_NAME}}
 *
 *   node "$TPL/.agent/scripts/check-e2e-config.mjs" --projeto=<raiz>      (o `/upgrade` §3; corre do clone do template)
 *
 * PORQUE EXISTE: o `/upgrade` traz as regras novas do E2E (#675), mas o config e do projeto e nunca se copia. Medido em
 * derivados reais: o reuse ligado, a porta 3000, e os `workers` por omissao (metade dos nucleos) a encher a maquina.
 * O Guard 26 so avisa do reuse e da 3000; este script diz, linha a linha, o que nao segue o `/e2e-tests` §3 e §6, para
 * o agente propor a linha exata e o utilizador decidir. As sugestoes por aplicar vao para o relatorio do `/upgrade` §5.
 *
 * O QUE LE (cada lista fechada vive numa lib): no config, o reuse e a porta 3000 (como o Guard 26), a porta propria e
 * os `workers` (`lib/e2e-config-ler.mjs`), e o alvo lido depois de um `.env` (`lib/e2e-alvo-ler.mjs`); no
 * `package.json`, o `check-machine` encadeado no `test:e2e` e um wrapper que carrega um `.env`; no `e2e.yml`, os tectos
 * com a medicao (`lib/e2e-projeto-ler.mjs`). Cada ponto que nao sabe ler e um `NAO LI`, e o `OK` so sai com TUDO lido
 * (`tudoLido`) e nada a sugerir: um "nada a sugerir" sem ter lido tudo leria-se como "esta conforme". Um config que
 * herda de outro fica `NAO LI` sempre. Uma fonte que o projeto nao tem (o `check-machine` num parcial, o `e2e.yml`) e
 * uma linha `INFO`, que nao tira o `OK` mas fica escrita nele.
 *
 * NUNCA ESCREVE: le com `readFileSync`, nao importa nada que escreva nem corre processos (a suite prova-o no codigo).
 * Mudar um config de runner pede o trailer `Test-Surface:` aprovado pelo utilizador (#638) — decisao dele, nao daqui.
 *
 * Sai 0 quando correu (com ou sem sugestoes: e informativo). Sai 2 num uso errado, porque cada um dava "0 sugestoes"
 * sem ter lido nada: sem `--projeto`, um argumento desconhecido (`--help` incluido, #730), e uma raiz sem
 * `package.json` (uma raiz errada).
 */
import { existsSync, readdirSync } from "fs";
import { availableParallelism } from "os";
import { join, resolve } from "path";
import { HERANCA, LIDO, RAZAO, TECTO_WORKERS, configsDaRaiz, lerConfig, lerFicheiro, lerPadroes, semEspacos } from "./lib/e2e-config-ler.mjs";
import { lerAlvo } from "./lib/e2e-alvo-ler.mjs";
import { brutas } from "./lib/e2e-js-texto.mjs";
import { lerMaquina, lerTectos } from "./lib/e2e-projeto-ler.mjs";

function fatal(msg) {
  console.error(`  ERRO  ${msg}`);
  process.exit(2);
}

const USO = "uso: --projeto=<raiz>";
const args = process.argv.slice(2);
const desconhecido = args.find((a) => !a.startsWith("--projeto="));
if (desconhecido !== undefined) fatal(`argumento desconhecido: ${desconhecido} — ${USO}`);
const projetos = args.map((a) => a.slice("--projeto=".length));
if (projetos.length === 0) fatal(`falta --projeto — ${USO}`);
// Dois `--projeto` lia o primeiro em silencio; um vazio lia a pasta de onde se corre.
if (projetos.length > 1) fatal(`--projeto repetido — ${USO}`);
if (projetos[0] === "") fatal(`--projeto vazio — ${USO}`);
const raiz = resolve(projetos[0]);
if (!existsSync(join(raiz, "package.json"))) fatal(`sem package.json em ${raiz} — uma raiz errada daria "0 sugestoes" sem ter lido nada`);

const TRAILER = "Mudar o config ou o test:e2e pede o trailer Test-Surface:, aprovado pelo utilizador (#638); o timeout-minutes nao.";
const SCRIPT_E2E = "Mudar o test:e2e pede o trailer Test-Surface:.";
const MEDICAO = "`# medido <AAAA-MM-DD>: <n> testes, <m> min, folga <f> min`";
const SUGESTOES = {
  "reuse-ligado": () => "a regra: `reuseExistingServer: false`, tambem em local (/e2e-tests §6). Ligado, o E2E pode testar o servidor de outro projeto aberto na mesma porta, ou o teu npm run dev. O custo: o build em cada corrida.",
  "porta-3000": () => "a regra: uma porta so deste projeto, nunca a 3000 do npm run dev (/e2e-tests §6). Mudar a porta pede tambem as listas fora do repo: redirect URIs do OAuth, URLs de auth do backend, CORS. Se a 3000 e uma decisao do projeto, escreve na linha (ou sozinho na de cima) `// porta 3000 decidida <AAAA-MM-DD>: <razao>` — com o exemplo, tira tambem a recusa da 3000 da funcao porta().",
  "porta-por-preencher": () => "o exemplo com a porta por preencher: escolher com o utilizador uma porta so deste projeto e escreve-la em PORTA_DO_PROJETO (sem ela, o config rebenta).",
  "porta-nenhuma": () => "o servidor local sem uma porta propria escrita a letra: escolher uma so deste projeto, nunca a 3000 (/e2e-tests §6; o exemplo usa PORTA_DO_PROJETO). E as listas fora do repo: redirect URIs do OAuth, URLs de auth, CORS.",
  "workers-ausente": () => `sem \`workers\` em local: o Playwright usa metade dos nucleos (${Math.max(1, Math.floor(availableParallelism() / 2))} nesta maquina). O padrao do /e2e-tests §3: o E2E_WORKERS se definido, 1 no CI, um quarto dos nucleos de 1 a ${TECTO_WORKERS} — a funcao \`workers\` do exemplo.`,
  "workers-tecto": (e) => `${e.valor} workers, acima do tecto (${TECTO_WORKERS} em local), sem medicao: escrever ao lado \`// medido <AAAA-MM-DD>: ${e.valor} workers, <m> min, <f> falhas\` (/e2e-tests §3), ou voltar ao padrao.`,
  "workers-fixo": (e) => `numero fixo (${e.valor}): o padrao usa o E2E_WORKERS, 1 no CI e um quarto dos nucleos (/e2e-tests §3); ou a medicao escrita ao lado.`,
  "alvo-depois-do-env": (e) => `o alvo (PLAYWRIGHT_BASE_URL, E2E_PORT ou a variavel do baseURL) lido depois de um .env (${e.carregador < 0 ? "o import de dotenv/config, que e icado e corre antes de tudo" : `linha ${e.carregador + 1}`}): ler o alvo e a porta da shell ANTES do .env, como no exemplo (src/docs/exemplos/playwright-config.md; /e2e-tests §3). Se esse .env nao define estas variaveis, ignora.`,
  "alvo-wrapper": () => `o test:e2e carrega um .env antes do config inteiro (dotenv, dotenvx, env-cmd, --env-file, ou o preload do dotenv/config): o alvo e a porta da shell perdem-se se esse .env os tiver. Tirar o PLAYWRIGHT_BASE_URL e o E2E_PORT desse .env, ou tirar o wrapper (/e2e-tests §3). ${SCRIPT_E2E}`,
  "maquina-encadear": () => `o check-machine nao para o E2E: encadeia-o com && antes do playwright test — \`node .agent/scripts/check-machine.mjs --port \${E2E_PORT:-<n>} && playwright test\` (/e2e-tests §2). Com ;, || ou & o E2E corre com a maquina ocupada. ${SCRIPT_E2E}`,
  "maquina-pretest": () => `o check-machine so no pretest: o npm run test:e2e nunca o corre, e o Yarn 2+ e o ignore-scripts saltam os pre* (/e2e-tests §2). Encadeia-o no proprio test:e2e. ${SCRIPT_E2E}`,
  "maquina-porta": (e) => `o --port do check-machine nao e a porta do config (${e.portas.join(", ")}): a mesma porta nos dois (/e2e-tests §2). ${SCRIPT_E2E}`,
  "tecto-sem-medicao": (e) => `o tecto do job ${e.job} sem a medicao: na 1.a corrida manual, escrever por cima ${MEDICAO}, e um tecto de pelo menos m + f (/e2e-tests §2).`,
  "tecto-abaixo": (e) => `o tecto do job ${e.job} abaixo da medicao escrita (${e.minimo} min = m + folga): sobe-o, ou mede de novo (/e2e-tests §2).`,
  "tecto-ausente": (e) => `o job ${e.job} sem timeout-minutes: o GitHub da-lhe 360 min. Medir na 1.a corrida manual e escrever o tecto, com ${MEDICAO} por cima (/e2e-tests §2).`,
};
const NAO_LI = {
  porta: "a porta numa forma que nao leio (uma constante ou uma expressao nao se le) — escreve-a a letra no webServer (`port: 4100`, `http://localhost:4100`), ou usa a PORTA_DO_PROJETO do exemplo",
  workers: "os workers numa forma que nao leio — ve se seguem o /e2e-tests §3: um numero com a medicao ao lado, ou a funcao do exemplo",
  carregador: "algo que pode carregar um .env e que nao sigo (um modulo com env no nome, um import relativo, outra forma do dotenv) — ve se o alvo e a porta se leem antes dele",
  alvo: "o baseURL depende de algo que nao sigo (um nome sem declaracao, uma declaracao em varias linhas, uma funcao que le o ambiente), e ha um .env carregado — ve se o alvo se le antes do .env (/e2e-tests §3)",
  package: "o package.json nao e JSON valido — nao li os scripts",
  "sem-test-e2e": "sem script test:e2e — nao sei qual e o script do E2E (o /e2e-tests §2 encadeia o check-machine no test:e2e)",
  "sem-playwright": "o test:e2e nao corre o playwright test (um script proprio?) — ve se o check-machine corre antes dele",
  "porta-maquina": "o --port do check-machine numa forma que nao leio — escreve `--port ${E2E_PORT:-<n>}` ou `--port <n>`",
  "porta-config": "a porta do config ficou por ler (acima): nao comparo o --port do check-machine com ela",
  desestrutura: "uma desestruturacao do process.env em varias linhas, depois de um .env — escreve-a numa linha, para eu ver se le o alvo (/e2e-tests §3)",
  comentario: "um /* ou uma crase que nao sei fechar (num regex?): dai para baixo a leitura nao e de confianca — ve se o alvo se le antes do .env (/e2e-tests §3)",
  tecto: "o timeout-minutes numa forma que nao leio (uma expressao) — escreve um numero, com a medicao por cima",
};
const INFO = {
  "sem-check-machine": "sem .agent/scripts/check-machine.mjs no projeto: a regra do /e2e-tests §2 nao se aplica",
  "sem-e2e-yml": "sem .github/workflows/e2e.yml: nada a ver nos tectos",
  "sem-jobs": "o e2e.yml sem os jobs e2e e security: nada a ver nos tectos",
};

/** O OK so com tudo lido: um `NAO LI` deixa um ponto por ver. */
const tudoLido = (eventos) => !eventos.some((e) => e.tipo === "nao-li");

/** Os `playwright*.config.*` ate duas pastas abaixo, sem os ler (o Guard 26 tambem so le a raiz). */
function abaixo(prof, rel = "") {
  if (prof === 0) return [];
  let entradas;
  try {
    entradas = readdirSync(join(raiz, rel), { withFileTypes: true });
  } catch {
    return [];
  }
  return entradas.sort((a, b) => a.name.localeCompare(b.name)).flatMap((e) => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) return e.name === "node_modules" || e.name.startsWith(".") ? [] : abaixo(prof - 1, r);
    return rel && LIDO.test(e.name) ? [r] : [];
  });
}

console.log(`\n=== O config do E2E em ${raiz} (so sugere: nada e escrito) ===\n`);
const { lidos, outros } = configsDaRaiz(raiz);
// Sem config, nada do E2E a ler: o `package.json` e o `e2e.yml` dariam sugestoes do check-machine e dos tectos a um
// projeto sem Playwright. Sai aqui, como antes do 745b.
if (lidos.length === 0 && outros.length === 0) {
  const sub = abaixo(3);
  console.log(`SEM CONFIG  nenhum playwright*.config.* na raiz: nada foi lido.${sub.length ? ` Abaixo da raiz (nao lidos): ${sub.join(", ")}` : ""}`);
  process.exit(0);
}

/** Cada ponto lido (eventos), e os ficheiros que nem se leram — um `nao-li` cada, contado uma so vez. */
const todos = [];
const infos = [];
let sugestoes = 0;
const naoLi = (onde, texto) => console.log(`NAO LI    ${onde}  ${texto}`);
const ficheiroPorLer = (onde, texto) => (todos.push({ tipo: "nao-li" }), naoLi(onde, texto));
/** Os eventos de um ficheiro, por linha: cada um na sua secao. `linhas` para citar a linha de cada sugestao. */
function mostra(f, linhas, eventos) {
  for (const e of [...eventos].sort((a, b) => a.l - b.l)) {
    const onde = `${f}:${e.l + 1}`;
    if (e.tipo === "info") {
      infos.push(e.razao);
      console.log(`INFO      ${f}  ${INFO[e.razao]}`);
    } else if (e.tipo === "nao-li") {
      naoLi(onde, e.razao === "heranca" ? `o config vem de outro sitio (\`${semEspacos(e.linha)}\`) — ${HERANCA}` : NAO_LI[e.razao] ?? `${RAZAO[e.razao][0]} — ${RAZAO[e.razao][1]}`);
    } else {
      sugestoes++;
      console.log(`SUGESTAO  ${onde}  ${semEspacos(linhas[e.l] ?? "")}\n          ${SUGESTOES[e.tipo === "sugestao" ? e.regra : e.tipo](e)}`);
    }
  }
  todos.push(...eventos);
}
// Um ficheiro que existe e nao se le (um link, uma pasta) e NAO LI: nunca o "nao ha" de quem nao o tem.
const POR_LER = "nao consegui ler o ficheiro (um link? uma pasta?) — ve o que esta neste caminho";

for (const n of outros) ficheiroPorLer(n, "um playwright*config* com um nome que nao leio — se e um config do Playwright, da-lhe um nome playwright*.config.ts");
/** As portas proprias dos configs, para o `--port` do `check-machine`; `null` se alguma ficou por ler. */
let portas = [];
for (const f of lidos) {
  const bruto = lerFicheiro(raiz, f);
  if (bruto === null) {
    ficheiroPorLer(f, POR_LER);
    portas = null;
    continue;
  }
  const p = lerPadroes(f, bruto);
  mostra(f, brutas(bruto), [...lerConfig(bruto).eventos, ...p.eventos, ...lerAlvo(bruto).eventos]);
  portas = portas === null || p.portas === null ? null : [...portas, ...p.portas];
  if (p.ct) console.log(`          ${f}: config de CT — a regra da porta nao se aplica (o CT nao arranca a app); a dos workers sim`);
}
if (outros.length) portas = null;

// O `package.json` (o `check-machine` e o wrapper do `.env`) e o `e2e.yml` (os tectos): do PROJETO, nunca do clone.
const pkg = lerFicheiro(raiz, "package.json");
const temMaquina = existsSync(join(raiz, ".agent/scripts/check-machine.mjs"));
if (pkg === null) ficheiroPorLer("package.json", POR_LER);
else mostra("package.json", brutas(pkg), lerMaquina({ temMaquina, pkg, portas }).eventos);
const YML = ".github/workflows/e2e.yml";
const yml = lerFicheiro(raiz, YML);
if (yml === null && existsSync(join(raiz, YML))) ficheiroPorLer(YML, POR_LER);
else mostra(YML, brutas(yml ?? ""), lerTectos(yml).eventos);

const porVer = todos.filter((e) => e.tipo === "nao-li").length;
console.log("");
if (!tudoLido(todos)) console.log(`FICOU POR VER  ${porVer} ponto(s) nao lido(s) (acima): o OK so sai com tudo lido.`);
if (sugestoes > 0) console.log(`${sugestoes} sugestao(oes): nada foi escrito. Aplicar e decisao do utilizador; as por aplicar vao para o relatorio do /upgrade §5. ${TRAILER}`);
// Uma INFO nao tira o OK, mas fica escrita nele.
const faltou = infos.length ? ` (sem ${infos.map((r) => (r === "sem-check-machine" ? "check-machine" : "tectos no e2e.yml")).join(", sem ")})` : "";
if (tudoLido(todos) && sugestoes === 0) {
  console.log(`OK  ${lidos.join(", ")}, package.json${yml === null ? "" : `, ${YML}`} — segue a regra em todos os pontos que este script le (o reuse, a porta, os workers, o alvo, o check-machine, os tectos)${faltou}`);
}
console.log("");
