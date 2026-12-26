/**
 * A leitura dos configs do Playwright da raiz: o Guard 26 (#675a-2) e o `check-e2e-config.mjs` (#745) — {{PROJECT_NAME}}
 *
 * PORQUE E UMA LIB: o Guard 26 lia e formatava no mesmo sitio, e so devolvia `{ ok, k }` — o resto saia como texto ja
 * escrito. O script do `/upgrade` precisa de distinguir uma sugestao de um "nao li", e interpretar as mensagens do
 * guard partia-se na primeira mudanca de texto. Por isso a leitura devolve EVENTOS (`{ tipo, l, razao?, linha? }`, com
 * `l` a contar de 0), por ordem, e cada um formata-os a sua maneira. O guard da as mensagens de antes byte a byte: os
 * casos do `tests-e2e-config.mjs` passaram sem mudar nenhum.
 *
 * DOIS LEITORES:
 * - `lerConfig` — o que o Guard 26 le (o reuse, a porta 3000, e tudo o que nao sabe ler). Eventos: `reuse-ligado`,
 *   `porta-3000`, `nao-li` (razao: `valor`, `leitura`, `forma`, `falta`, `heranca`).
 * - `lerPadroes` — so o script: a porta propria e os `workers` (`/e2e-tests` §3 e §6). Eventos: `sugestao` (regra:
 *   `porta-por-preencher`, `porta-nenhuma`, `porta-3000`, `workers-ausente`, `workers-tecto`, `workers-fixo`) e
 *   `nao-li` (razao: `porta`, `workers`). Um config de CT nao leva a regra da porta (nao arranca a app); a dos
 *   workers sim (corre com os mesmos workers). Devolve tambem as `portas` proprias lidas (`null` com uma por ler),
 *   que o `check-e2e-config` compara com o `--port` do `check-machine` (`./e2e-projeto-ler.mjs`, 745b).
 * A 3000 DECIDIDA (D4 do 745b): `// porta 3000 decidida <AAAA-MM-DD>: <razao>` na linha da 3000, ou sozinho na de
 * cima, cala o `porta-3000` dessa linha nos dois leitores (o guard e o script). Cada linha com a 3000 leva o seu.
 *
 * COMO LE: texto, linha a linha (`[ \t]*`, nunca `\s*` a atravessar linhas), salvo o ternario do exemplo do 675a-1, que
 * se le no texto inteiro. So se ignora uma linha que COMECA por `//`: um `/* reuseExistingServer: true *\/` da WARN
 * (falso, mas visivel), e um `//` a meio da linha nao corta nada (um `http://` apagava a chave). A medicao dos
 * `workers` le-se nas linhas EM BRUTO, porque e um comentario. Nunca importa o config: correria codigo do projeto.
 *
 * **O OK nao se da por omissao**: cada leitura e uma lista fechada de formas BOAS; o resto e `nao-li`. As tres primeiras
 * versoes do plano do Guard 26 davam OK quando nao achavam nada de mau, e cada leitura achou mais uma forma que ninguem
 * listou. Um config que herda de outro (`export default base`) fica `nao-li` para sempre: o que corre nao esta aqui.
 *
 * LIMITES — formas que ninguem escreve num config, e que dao OK: uma chave com escape (`"reuse\u0045xistingServer"`);
 * uma chave calculada que nao comece a linha; um `}` de fecho do `webServer` com o operador na linha seguinte; um
 * `reuseExistingServer: false` aninhado noutro objeto dentro do `webServer`; `const PORT = 3000` e portas importadas
 * (so formas literais); uma linha `//` dentro de uma template de varias linhas; um `globalSetup` que arranque ou
 * reaproveite um servidor; um `defineConfig` local que sombreia o importado; o `module["exports"] = ...`, que nao conta
 * como escrita; um `@playwright/experimental-ct-*` com outro caracter no nome. E, de proposito, **o alvo**: um
 * `baseURL` local sem `webServer`, ou noutra porta que a do `webServer`, da OK no guard — o alvo vem tambem do `.env`,
 * dos scripts e dos specs (o `.env` lido antes do alvo e do `./e2e-alvo-ler.mjs`, so no script). No script: o
 * `--workers=<n>` dos scripts do `package.json` nao se le (o config pode estar certo e a corrida nao); e uma porta
 * por omissao de um framework (5173, 4173, 4200, 8080) conta como propria, so a 3000 se sugere. Uma porta numa
 * constante (`port: PORT`, `url: BASE_URL`, `${BASE_URL}/x`) e `nao-li`, nao OK; so o `port`, o `url` e o `command` do
 * `webServer` (e o `baseURL`) dizem a porta, nunca um `env:` ou um comentario. Um `...process.env` num `env:` do `webServer` da `nao-li` de heranca: e a leitura do Guard 26, que este
 * ticket nao muda (as mensagens dele ficam iguais). Cada um destes, se
 * aparecer num derivado real, regista-se com o seu caso e entra na lista do `nao-li`. So a raiz.
 *
 * Os eventos nascem aqui, logo este ficheiro esta em `PARES` (`lib/pares.mjs`), com o sinal `evento(`/`nota(`.
 */
import { lstatSync, readdirSync, readFileSync } from "fs";
import { join } from "path";
import { DATA, brutas, comProfundidade, semComentario } from "./e2e-js-texto.mjs";

export const LIDO = /^playwright[\w.-]*\.config\.(ts|mts|cts|js|mjs|cjs)$/;
const REUSE = /^["']?reuseExistingServer["']?[ \t]*:[ \t]*(\S.*?)[ \t]*(?=,|\}|\/\/|\/\*|$)/;
const LIGADO = new Set(["true", "!process.env.CI", '!process.env["CI"]', "!process.env['CI']"]);
const WEBSERVER = /^["']?webServer["']?[ \t]*:[ \t]*\{/;
const EXPORTACOES = new Set(["export default defineConfig({", "export default {", "module.exports = defineConfig({", "module.exports = {"]);
const FECHOS = new Set(["});", "})", "};", "}"]);
const ESCRITA = /\bexport\s+default\b|\bexport\s*=|\bmodule\.exports\b|(?<![\w.$])exports\s*[.[]/g;
const ORIGEM = String.raw`@playwright\/(?:test|experimental-ct-[a-z0-9]+)`;
const IMPORT_ACEITE = new RegExp(String.raw`^[ \t]*import[ \t]*\{[^}]*\}[ \t]*from[ \t]*(["'])${ORIGEM}\1;?[ \t]*$`);
const REQUIRE_ACEITE = new RegExp(String.raw`^[ \t]*(?:const|let|var)[ \t]*\{[^}]*\}[ \t]*=[ \t]*require\([ \t]*(["'])${ORIGEM}\1[ \t]*\);?[ \t]*$`);
const R = String.raw`\{\s*\}|\{\s*["']?webServer["']?\s*:\s*\{(?:[^{}]|\{[^{}]*\})*\}\s*(?:,\s*)?\}`;
const TERNARIO = new RegExp(String.raw`\.\.\.\([^?()]*?\?\s*(?:${R})\s*:\s*(?:${R})\s*\)`, "y");
const PORTA_3000 = [
  /localhost:3000(?!\d)/, /127\.0\.0\.1:3000(?!\d)/, /0\.0\.0\.0:3000(?!\d)/, /\[::1\]:3000(?!\d)/,
  /["']?port["']?[ \t]*:[ \t]*3000(?!\d)/, /PORT:[ \t]*["']?3000(?!\d)/, /-p[ =]3000(?!\d)/, /--port[ =]3000(?!\d)/,
  /PORT=3000(?!\d)/, /\?\?[ \t]*["']?3000(?!\d)/, /\|\|[ \t]*["']?3000(?!\d)/,
];

/** O porque e o que escrever de cada `nao-li` do reuse — o guard e o script dizem o mesmo. */
export const RAZAO = {
  valor: ["nao li o valor do reuseExistingServer", "escreve `reuseExistingServer: false` a letra, sem expressao"],
  leitura: ["a chave numa forma que nao leio", "escreve `reuseExistingServer: false` na mesma linha da chave"],
  forma: ["o webServer numa forma que nao leio", "escreve cada `webServer` como objeto literal `webServer: { ..., reuseExistingServer: false }`"],
  falta: ["um webServer sem `reuseExistingServer: false` a letra", "acrescenta `reuseExistingServer: false` a cada `webServer`"],
};
export const HERANCA = "exporta o objeto diretamente — `export default defineConfig({ ... })`, com o `defineConfig` de `@playwright/test` (ou do teu `@playwright/experimental-ct-*`) — e o `webServer` dentro dele";

/** A posicao onde a chave comeca, com a aspa de antes se a houver. */
const inicio = (linha, i) => (i > 0 && /["']/.test(linha[i - 1]) ? i - 1 : i);
/** Os indices de cada ocorrencia de `palavra` na linha (como palavra). */
const ocorrencias = (linha, palavra) => [...linha.matchAll(new RegExp(String.raw`\b${palavra}\b`, "g"))].map((m) => m.index);
export const semEspacos = (l) => l.replace(/^[ \t]+|[ \t]+$/g, "");
/** As lidas: cada linha que comeca por `//` vazia (as brutas vem de `./e2e-js-texto.mjs`). */
const lidas = (b) => b.map((l) => (/^[ \t]*\/\//.test(l) ? "" : l));
/** A 3000 que o projeto decidiu manter (D4 do 745b): o comentario fechado na propria linha (em qualquer ponto) ou na de
 *  cima (so numa linha que e SO o comentario: o do fim de `port: 3000, // ...` e dessa linha, nao da seguinte), lido
 *  EM BRUTO. Cada linha com a 3000 leva o seu — um comentario nao cala as outras. */
const DECIDIDA = String.raw`\/\/[ \t]*porta 3000 decidida ${DATA}: \S`;
const NA_LINHA = new RegExp(DECIDIDA);
const POR_CIMA = new RegExp(String.raw`^[ \t]*${DECIDIDA}`);
const decidida = (b, i) => NA_LINHA.test(b[i] ?? "") || POR_CIMA.test(b[i - 1] ?? "");

/** O `false` que acaba a linha so conta se a proxima linha nao vazia fecha o objeto. */
function falseLido(resto, linhas, i) {
  const r = resto.replace(/^\/\*.*?\*\/[ \t]*/, "");
  if (/^[,}]/.test(r)) return true;
  if (r !== "" && !r.startsWith("//")) return false;
  const proxima = linhas.slice(i + 1).find((l) => semEspacos(l) !== "");
  return proxima !== undefined && semEspacos(proxima).startsWith("}");
}

/** As linhas de heranca da regra (a): a exportacao e a que corre. */
function heranca(linhas) {
  const p = [];
  const escritas = linhas.flatMap((l, i) => [...l.matchAll(ESCRITA)].map(() => i));
  if (escritas.length !== 1) p.push({ l: escritas[1] ?? 0, linha: escritas.length === 0 ? "nenhuma exportacao direta" : linhas[escritas[1]] });
  else if (!EXPORTACOES.has(semEspacos(linhas[escritas[0]]))) p.push({ l: escritas[0], linha: linhas[escritas[0]] });
  const naoVazias = linhas.map((l, i) => i).filter((i) => semEspacos(linhas[i]) !== "");
  const ultima = naoVazias[naoVazias.length - 1];
  if (ultima === undefined || !FECHOS.has(semEspacos(linhas[ultima]))) p.push({ l: ultima ?? 0, linha: linhas[ultima] ?? "" });
  for (const nome of ["defineConfig", "devices"]) {
    if (!linhas.some((l) => ocorrencias(l, nome).length)) continue;
    const deImport = linhas.map((l, i) => i).filter((i) => /\bimport\b|\brequire\(/.test(linhas[i]) && ocorrencias(linhas[i], nome).length);
    const mau = deImport.find((i) => !IMPORT_ACEITE.test(linhas[i]) && !REQUIRE_ACEITE.test(linhas[i]));
    if (mau !== undefined) p.push({ l: mau, linha: linhas[mau] });
    else if (deImport.length === 0) p.push({ l: linhas.findIndex((l) => ocorrencias(l, nome).length), linha: `${nome} sem import de @playwright/test` });
  }
  linhas.forEach((l, i) => {
    if (l.includes("__proto__") || /^[ \t]*\[.*\][ \t]*:/.test(l)) p.push({ l: i, linha: l });
    // Um argumento a mais do `defineConfig` (`}, local, {`): o objeto que vem dele nao se le.
    else if (/^[ \t]*\}[ \t]*,[ \t]*[A-Za-z_$]/.test(l)) p.push({ l: i, linha: l });
    // O `devices` so no import e em `...devices[`: escrito noutro sitio (`Object.assign(devices, ...)`), o spread dele
    // deixava de ser o do Playwright.
    else if (!/\bimport\b|\brequire\(/.test(l) && ocorrencias(l, "devices").some((j) => !(l.startsWith("...", j - 3) && l[j + 7] === "["))) {
      p.push({ l: i, linha: l });
    }
  });
  return p;
}

/** As linhas da regra (b): cada `...` comeca uma forma aceite. */
function spreads(texto, linhas) {
  const p = [];
  for (const m of texto.matchAll(/\.\.\./g)) {
    if (texto.startsWith("...devices[", m.index)) continue;
    TERNARIO.lastIndex = m.index;
    if (TERNARIO.test(texto)) continue;
    const l = texto.slice(0, m.index).split("\n").length - 1;
    p.push({ l, linha: linhas[l] });
  }
  return p;
}

/** Le o reuse e a porta 3000 de um config. `{ ok, k, eventos }` — `ok` so com a lista fechada inteira cumprida. */
export function lerConfig(bruto) {
  const b = brutas(bruto);
  const linhas = lidas(b);
  const texto = linhas.join("\n");
  const eventos = [];
  const evento = (tipo, l, extra = {}) => eventos.push({ tipo, l, ...extra });
  const nota = (l, razao, linha) => evento("nao-li", l, { razao, linha });
  let problemas = 0;
  let falses = 0;
  let servidores = 0;
  /** As linhas de cada `webServer` lido e de cada `false` lido: o `nao-li` (falta) aponta para o primeiro sem o seu. */
  const linhasWs = [];
  const linhasFalse = [];
  linhas.forEach((linha, i) => {
    for (const j of ocorrencias(linha, "reuseExistingServer")) {
      const m = REUSE.exec(linha.slice(inicio(linha, j)));
      problemas++;
      if (!m) nota(i, "leitura");
      else if (LIGADO.has(m[1])) evento("reuse-ligado", i);
      else if (m[1] === "false" && falseLido(linha.slice(inicio(linha, j) + m[0].length), linhas, i)) (falses++, problemas--, linhasFalse.push(i));
      else nota(i, "valor");
    }
    for (const j of ocorrencias(linha, "webServer")) {
      if (WEBSERVER.test(linha.slice(inicio(linha, j)))) (servidores++, linhasWs.push(i));
      else (nota(i, "forma"), problemas++);
    }
    if (PORTA_3000.some((re) => re.test(linha)) && !decidida(b, i)) evento("porta-3000", i);
  });
  for (const { l, linha } of [...heranca(linhas), ...spreads(texto, linhas)]) {
    nota(l, "heranca", linha);
    problemas++;
  }
  const sobre = linhas.findIndex((l) => /\}[ \t]*(?:&&|\|\||\?\?|\?)/.test(l));
  if (sobre !== -1) (nota(sobre, "forma"), problemas++);
  if (problemas === 0 && falses !== servidores) {
    const semFalse = linhasWs.find((w, k) => !linhasFalse.some((x) => x >= w && x < (linhasWs[k + 1] ?? Infinity)));
    const onde = semFalse ?? linhasWs[0] ?? linhas.findIndex((l) => ocorrencias(l, "reuseExistingServer").length);
    nota(onde, "falta");
    problemas++;
  }
  return { ok: problemas === 0, k: servidores, eventos };
}

// --- A porta e os workers (#745) — so o script -----------------------------------------------------------------------

/** A chave `workers` a comecar a linha; o valor sem o `//` do fim nem a virgula. */
const WORKERS = /^[ \t]*["']?workers["']?[ \t]*:[ \t]*(.+)$/;
const WORKERS_NOUTRO_SITIO = /\bworkers["']?[ \t]*:/;
/** A forma do `create-playwright` durante anos: em local, e o mesmo que nao ter `workers`. */
const SO_NO_CI = /^process\.env(?:\.CI|\[["']CI["']\])[ \t]*\?[ \t]*1[ \t]*:[ \t]*undefined$/;
const CHAMADA_DO_EXEMPLO = "workers(process.env, availableParallelism())";
/** Os `return` da funcao `workers` do exemplo, e so eles: uma reescrita que devolva 8 deixa de ser a do exemplo. */
const RETURNS_DO_EXEMPLO = ["return Number(pedido);", "if (emCI(env)) return 1;", "return Math.max(1, Math.min(4, Math.floor(nucleos / 4)));"];
/** A medicao escrita ao lado (`/e2e-tests` §3): na mesma linha, ou na de cima. */
const MEDIDO = new RegExp(String.raw`\/\/[ \t]*[Mm]edido ${DATA}: (\d+) workers?, \d+(?:[.,]\d+)? min, \d+ falhas?`);
/** O tecto em local do `/e2e-tests` §3: fixo, nao a formula desta maquina (que muda com os nucleos). */
export const TECTO_WORKERS = 4;

const LOCAL = String.raw`(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])`;
const PORTA_LOCAL = new RegExp(String.raw`${LOCAL}:(\d+)(?!\d)`, "g");
const PORTA_COMANDO = /(?:-p[ =]|--port[ =]|PORT=)(\d+)(?!\d)/g;
const PORTA_COMANDO_EXPRESSAO = /(?:-p[ =]|--port[ =]|PORT=)\$\{/;
const BASEURL_LOCAL = new RegExp(String.raw`\bbaseURL["']?[ \t]*:[ \t]*["'\`]https?:\/\/${LOCAL}:\d`);
/** O valor de uma chave: uma string ou template inteira, ou a expressao ate a `,`/`}`. */
const VALOR = String.raw`(\`[^\`]*\`|"[^"]*"|'[^']*'|[^,}]+?)[ \t]*(?=,|\}|$)`;
/** As chaves que dizem a porta, so DENTRO do `webServer` (um `env:` ou um proxy nao sao a porta do servidor). */
const CHAVES_DO_SERVIDOR = new RegExp(String.raw`(?<![\w$.])["']?(port|url|command)["']?[ \t]*:[ \t]*${VALOR}`, "g");
const CHAVE_BASEURL = new RegExp(String.raw`(?<![\w$.])["']?(baseURL)["']?[ \t]*:[ \t]*${VALOR}`, "g");
/** Um literal sem `${`: le-se. `process.env.X` sozinho: nao ha porta escrita. O resto (constantes, expressoes): nao li. */
const LITERAL = /^"[^"]*"$|^'[^']*'$|^`[^`$]*`$/;
const DO_AMBIENTE = /^process\.env(?:\.\w+|\[["']\w+["']\])$/;
const PORTA_DO_EXEMPLO = /^[ \t]*const PORTA_DO_PROJETO\b[^=]*=[ \t]*(null|\d+)[ \t]*;?[ \t]*(?:\/\/.*)?$/;
/** O atalho do exemplo: a `PORTA_LOCAL` e o `ALVO` tal como la estao, e o `url`/`baseURL`/`-p` que deles saem. */
const PORTA_LOCAL_DO_EXEMPLO = /^const PORTA_LOCAL = LOCAL \? porta\(PORTA_DA_SHELL, PORTA_DO_PROJETO\) : null;[ \t]*$/;
const ALVO_DO_EXEMPLO = /^const ALVO = PORTA_LOCAL === null \? ALVO_EXTERNO : `http:\/\/localhost:\$\{PORTA_LOCAL\}`;[ \t]*$/;
const URL_DO_EXEMPLO = "`http://localhost:${PORTA_LOCAL}`";
const CT = /^playwright-ct\./;
const ORIGEM_CT = /@playwright\/experimental-ct-/;

/** A funcao `workers` do exemplo, tal como esta: a declaracao, e os `return` do corpo (ate ao `}` da coluna 0). */
function funcaoDoExemplo(linhas) {
  const d = linhas.findIndex((l) => /^(?:export )?function workers\(/.test(l));
  if (d === -1) return false;
  const fim = linhas.findIndex((l, i) => i > d && l === "}");
  if (fim === -1) return false;
  const returns = linhas.slice(d + 1, fim).map(semEspacos).filter((l) => /\breturn\b/.test(l));
  return returns.length === RETURNS_DO_EXEMPLO.length && returns.every((r, i) => r === RETURNS_DO_EXEMPLO[i]);
}

/** O pedaco de cada linha que esta dentro de um bloco `webServer: {` (ate a chaveta que o fecha): so ai, e no
 *  `baseURL`, se le a porta. Por colunas, e nao por linhas inteiras: uma chave depois do `}` de fecho nao e do servidor. */
function trechosDoServidor(linhas) {
  const trechos = new Map();
  linhas.forEach((linha, i) => {
    const j = linha.search(/\bwebServer\b/);
    if (j === -1) return;
    let fundo = 0;
    let aberto = false;
    for (let k = i; k < linhas.length; k++) {
      const texto = k === i ? linha.slice(j) : linhas[k];
      let fim = texto.length;
      for (const [x, c, f, emAspas] of comProfundidade(texto, fundo)) {
        fundo = f;
        if (!emAspas && c === "{") aberto = true;
        if (aberto && fundo <= 0) {
          fim = x + 1;
          break;
        }
      }
      trechos.set(k, `${trechos.get(k) ?? ""} ${texto.slice(0, fim)}`);
      if (aberto && fundo <= 0) return;
    }
  });
  return trechos;
}

/** Um `...` ao nivel de topo do objeto exportado: so esse traz chaves de outro sitio (um `...process.env` num `env:`
 *  nao traz `workers`). Com a exportacao de outro sitio (`export default config`), o `heranca` ja o diz. */
function spreadNoTopo(linhas) {
  const e = linhas.findIndex((l) => /\bexport\s+default\b|\bmodule\.exports\b/.test(l));
  if (e === -1) return false;
  const texto = linhas.slice(e).join("\n");
  let topo = null;
  for (const [k, c, fundo, emAspas] of comProfundidade(texto)) {
    if (topo === null && c === "{") topo = fundo;
    if (topo === null || emAspas || !texto.startsWith("...", k) || fundo !== topo) continue;
    if (texto.startsWith("...devices[", k)) continue;
    TERNARIO.lastIndex = k;
    if (!TERNARIO.test(texto)) return true;
  }
  return false;
}

/** Le a porta propria e os `workers` (`/e2e-tests` §3 e §6). `{ ct, eventos, portas }` (`portas` `null` com uma por ler). */
export function lerPadroes(f, bruto) {
  const b = brutas(bruto);
  const linhas = lidas(b);
  const eventos = [];
  const evento = (tipo, l, extra = {}) => eventos.push({ tipo, l, ...extra });
  const nota = (l, razao) => evento("nao-li", l, { razao, linha: linhas[l] });
  const ct = CT.test(f) || linhas.some((l) => ORIGEM_CT.test(l));
  // Um config que herda de outro: o que falta aqui pode estar na base. O `nao-li` (heranca) do `lerConfig` ja tira o
  // OK; uma sugestao "sem workers" ou "sem porta" seria falsa. So a exportacao e os spreads do TOPO do objeto.
  const herda = heranca(linhas).length > 0 || spreadNoTopo(linhas);

  // Os workers: uma sugestao por ocorrencia, com o motivo mais forte (D8). Tambem no CT: o CT nao arranca a app, mas
  // corre com os mesmos workers, e enche a maquina da mesma maneira.
  const exportacao = Math.max(0, linhas.findIndex((l) => /\bexport\s+default\b|\bmodule\.exports\b/.test(l)));
  let chaves = 0;
  linhas.forEach((linha, i) => {
    const m = WORKERS.exec(linha.replace(/[ \t]*\/\/.*$/, "").replace(/[ \t]*,?[ \t]*$/, ""));
    if (!m) {
      if (WORKERS_NOUTRO_SITIO.test(linha)) (chaves++, nota(i, "workers"));
      return;
    }
    chaves++;
    const valor = m[1];
    if (SO_NO_CI.test(valor)) evento("sugestao", i, { regra: "workers-ausente" });
    else if (/^\d+$/.test(valor)) {
      const medida = [b[i], b[i - 1] ?? ""].map((l) => MEDIDO.exec(l)).find((x) => x !== null);
      if (medida && Number(medida[1]) === Number(valor)) return;
      evento("sugestao", i, { regra: Number(valor) > TECTO_WORKERS ? "workers-tecto" : "workers-fixo", valor: Number(valor) });
    } else if (valor !== CHAMADA_DO_EXEMPLO || !funcaoDoExemplo(linhas)) nota(i, "workers");
  });
  if (chaves === 0 && !herda) evento("sugestao", exportacao, { regra: "workers-ausente" });

  // A porta: so com um servidor local (um `webServer`, ou um `baseURL` literal local), e fora do CT (nao arranca a app).
  const ws = linhas.findIndex((l) => /\bwebServer\b/.test(l));
  if (ct || (ws === -1 && !linhas.some((l) => BASEURL_LOCAL.test(l)))) return { ct, eventos, portas: [] };
  // O atalho do exemplo so com a porta usada como no exemplo (as linhas da `PORTA_LOCAL` e do `ALVO` tal como la estao):
  // so a declaracao, com um `url` por ler ou uma `PORTA_LOCAL = 3000`, dava OK.
  const exemplo = linhas.findIndex((l) => PORTA_DO_EXEMPLO.test(l));
  const doExemplo = exemplo !== -1 && linhas.some((l) => PORTA_LOCAL_DO_EXEMPLO.test(l));
  const alvoDoExemplo = linhas.some((l) => ALVO_DO_EXEMPLO.test(l));
  const limpas = linhas.map(semComentario);
  const servidor = trechosDoServidor(limpas);
  const portas = [];
  let porLer = 0;
  /** Le o valor de uma chave da porta: devolve `false` se nao se le, e junta as portas que diz. */
  const ler = (chave, v) => {
    if (chave === "port") return /^\d+$/.test(v) && portas.push(Number(v)) > 0;
    if (chave === "command") {
      const t = doExemplo ? v.replaceAll("${PORTA_LOCAL}", "1") : v;
      if (!/^["'`]/.test(t) || PORTA_COMANDO_EXPRESSAO.test(t)) return false;
      // No exemplo, a porta e a da PORTA_DO_PROJETO (abaixo): o `1` posto no lugar da PORTA_LOCAL nao e uma porta.
      if (!doExemplo) for (const m of t.matchAll(PORTA_COMANDO)) portas.push(Number(m[1]));
      return true;
    }
    // `url` e `baseURL`: com o atalho, os do exemplo; um literal le-se; `process.env.X` nao diz porta; o resto, nao li.
    if (doExemplo) return (v === "ALVO" && alvoDoExemplo) || v === URL_DO_EXEMPLO;
    if (DO_AMBIENTE.test(v)) return true;
    if (!LITERAL.test(v)) return false;
    for (const m of v.matchAll(PORTA_LOCAL)) portas.push(Number(m[1]));
    return true;
  };
  limpas.forEach((linha, i) => {
    const valores = [...(servidor.get(i) ?? "").matchAll(CHAVES_DO_SERVIDOR), ...linha.matchAll(CHAVE_BASEURL)];
    // Um so `nao-li` por linha: a mesma porta lida duas vezes na mesma linha nao sao dois pontos por ver.
    if (valores.map(([, chave, v]) => ler(chave, v)).includes(false)) (porLer++, nota(i, "porta"));
  });
  if (doExemplo) {
    const n = PORTA_DO_EXEMPLO.exec(linhas[exemplo])[1];
    if (n === "null") evento("sugestao", exemplo, { regra: "porta-por-preencher" });
    else if (Number(n) === 3000 && !decidida(b, exemplo)) evento("sugestao", exemplo, { regra: "porta-3000" });
    // A porta do exemplo e a do projeto (o `check-machine` compara o `--port` com ela, `./e2e-projeto-ler.mjs`).
    if (n !== "null") portas.push(Number(n));
  } else if (porLer === 0 && portas.length === 0 && !herda) evento("sugestao", ws, { regra: "porta-nenhuma" });
  // `portas` so com tudo lido: uma porta por ler podia ser a que falta na comparacao.
  return { ct, eventos, portas: porLer === 0 ? [...new Set(portas)] : null };
}

// --- Os ficheiros da raiz --------------------------------------------------------------------------------------------

/** Os configs da raiz: os lidos (`LIDO`), e os `playwright*config*` com um nome que nao se le. */
export function configsDaRaiz(raiz) {
  const nomes = readdirSync(raiz).sort();
  return {
    lidos: nomes.filter((n) => LIDO.test(n)),
    outros: nomes.filter((n) => !LIDO.test(n) && n.startsWith("playwright") && n.includes("config")),
  };
}

/** O texto do config, ou `null` se o caminho nao e um ficheiro (uma pasta, um link) ou nao se le. */
export function lerFicheiro(raiz, f) {
  try {
    if (!lstatSync(join(raiz, f)).isFile()) return null;
    return readFileSync(join(raiz, f), "utf8");
  } catch {
    return null;
  }
}
