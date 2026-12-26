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
 * O QUE LE (a lista fechada vive em `lib/e2e-config-ler.mjs`): o reuse e a porta 3000 (como o Guard 26), a porta
 * propria e os `workers`. Cada linha que nao sabe ler e um `NAO LI`, e o `OK` so sai com TUDO lido (`tudoLido`): um
 * "nada a sugerir" sem ter lido tudo leria-se como "esta conforme". Um config que herda de outro fica `NAO LI` sempre.
 * O alvo (o `.env` lido antes do `PLAYWRIGHT_BASE_URL`), o `check-machine` e os tectos do `e2e.yml` sao do 745b.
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

const TRAILER = "Mudar o config pede o trailer Test-Surface:, aprovado pelo utilizador (#638).";
const SUGESTOES = {
  "reuse-ligado": () => "a regra: `reuseExistingServer: false`, tambem em local (/e2e-tests §6). Ligado, o E2E pode testar o servidor de outro projeto aberto na mesma porta, ou o teu npm run dev. O custo: o build em cada corrida.",
  "porta-3000": () => "a regra: uma porta so deste projeto, nunca a 3000 do npm run dev (/e2e-tests §6). Mudar a porta pede tambem as listas fora do repo: redirect URIs do OAuth, URLs de auth do backend, CORS.",
  "porta-por-preencher": () => "o exemplo com a porta por preencher: escolher com o utilizador uma porta so deste projeto e escreve-la em PORTA_DO_PROJETO (sem ela, o config rebenta).",
  "porta-nenhuma": () => "o servidor local sem uma porta propria escrita a letra: escolher uma so deste projeto, nunca a 3000 (/e2e-tests §6; o exemplo usa PORTA_DO_PROJETO). E as listas fora do repo: redirect URIs do OAuth, URLs de auth, CORS.",
  "workers-ausente": () => `sem \`workers\` em local: o Playwright usa metade dos nucleos (${Math.max(1, Math.floor(availableParallelism() / 2))} nesta maquina). O padrao do /e2e-tests §3: o E2E_WORKERS se definido, 1 no CI, um quarto dos nucleos de 1 a ${TECTO_WORKERS} — a funcao \`workers\` do exemplo.`,
  "workers-tecto": (e) => `${e.valor} workers, acima do tecto (${TECTO_WORKERS} em local), sem medicao: escrever ao lado \`// medido <AAAA-MM-DD>: ${e.valor} workers, <m> min, <f> falhas\` (/e2e-tests §3), ou voltar ao padrao.`,
  "workers-fixo": (e) => `numero fixo (${e.valor}): o padrao usa o E2E_WORKERS, 1 no CI e um quarto dos nucleos (/e2e-tests §3); ou a medicao escrita ao lado.`,
};
const NAO_LI = {
  porta: "a porta numa forma que nao leio (uma constante ou uma expressao nao se le) — escreve-a a letra no webServer (`port: 4100`, `http://localhost:4100`), ou usa a PORTA_DO_PROJETO do exemplo",
  workers: "os workers numa forma que nao leio — ve se seguem o /e2e-tests §3: um numero com a medicao ao lado, ou a funcao do exemplo",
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
if (lidos.length === 0 && outros.length === 0) {
  const sub = abaixo(3);
  console.log(`SEM CONFIG  nenhum playwright*.config.* na raiz: nada foi lido.${sub.length ? ` Abaixo da raiz (nao lidos): ${sub.join(", ")}` : ""}`);
  process.exit(0);
}

/** Cada ponto lido (eventos), e os ficheiros que nem se leram — um `nao-li` cada, contado uma so vez. */
const todos = [];
let sugestoes = 0;
const naoLi = (onde, texto) => console.log(`NAO LI    ${onde}  ${texto}`);
const ficheiroPorLer = (onde, texto) => (todos.push({ tipo: "nao-li" }), naoLi(onde, texto));
for (const n of outros) ficheiroPorLer(n, "um playwright*config* com um nome que nao leio — se e um config do Playwright, da-lhe um nome playwright*.config.ts");
for (const f of lidos) {
  const bruto = lerFicheiro(raiz, f);
  if (bruto === null) {
    ficheiroPorLer(f, "nao consegui ler o ficheiro (uma pasta?) — ve o que esta neste caminho");
    continue;
  }
  const linhas = bruto.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n");
  const r = lerConfig(bruto);
  const p = lerPadroes(f, bruto);
  for (const e of [...r.eventos, ...p.eventos].sort((a, b) => a.l - b.l)) {
    const regra = e.tipo === "sugestao" ? e.regra : e.tipo;
    const onde = `${f}:${e.l + 1}`;
    if (e.tipo === "nao-li") {
      const texto = e.razao === "heranca" ? `o config vem de outro sitio (\`${semEspacos(e.linha)}\`) — ${HERANCA}` : NAO_LI[e.razao] ?? `${RAZAO[e.razao][0]} — ${RAZAO[e.razao][1]}`;
      naoLi(onde, texto);
      continue;
    }
    sugestoes++;
    console.log(`SUGESTAO  ${onde}  ${semEspacos(linhas[e.l] ?? "")}\n          ${SUGESTOES[regra](e)}`);
  }
  todos.push(...r.eventos, ...p.eventos);
  if (p.ct) console.log(`          ${f}: config de CT — a regra da porta nao se aplica (o CT nao arranca a app); a dos workers sim`);
}

const porVer = todos.filter((e) => e.tipo === "nao-li").length;
console.log("");
if (!tudoLido(todos)) console.log(`FICOU POR VER  ${porVer} ponto(s) nao lido(s) (acima): o OK so sai com tudo lido.`);
if (sugestoes > 0) console.log(`${sugestoes} sugestao(oes): nada foi escrito. Aplicar e decisao do utilizador; as por aplicar vao para o relatorio do /upgrade §5. ${TRAILER}`);
if (tudoLido(todos) && sugestoes === 0) console.log(`OK  ${lidos.join(", ")} — segue a regra em todos os pontos que este script le (o reuse, a porta, os workers)`);
console.log("");
