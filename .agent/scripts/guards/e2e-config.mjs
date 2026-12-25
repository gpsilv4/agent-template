/**
 * Guard 26: o `reuseExistingServer` e a porta 3000 nos configs do Playwright da raiz (#675a-2) — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE: a regra do `/e2e-tests` §6 e o exemplo do 675a-1 (`src/docs/exemplos/playwright-config.md`) eram so
 * prosa. Um derivado com `reuseExistingServer: !process.env.CI` testou a app de outro derivado aberta na mesma porta,
 * e outro testou uma app aberta na 3000 (a do `npm run dev`) — os dois verdes.
 *
 * O QUE DA: WARN com o reuse ligado em local (`true`, `!process.env.CI`, `!process.env["CI"]`); NOTE com a porta 3000;
 * e NOTE com tudo o que nao sabe ler, cada uma com o que escrever para a resolver. **O OK nao se da por omissao**: e uma
 * lista fechada de formas (a exportacao direta, a origem dos nomes, os spreads aceites, um `reuseExistingServer: false`
 * a letra por `webServer`). As tres primeiras versoes do plano davam OK quando nao achavam nada de mau, e cada leitura
 * achou mais uma forma que ninguem listou. A lista de formas MAS e infinita; a de formas BOAS e curta.
 *
 * COMO LE: texto, linha a linha (`[ \t]*`, nunca `\s*` a atravessar linhas), salvo o ternario do exemplo do 675a-1, que
 * se le no texto inteiro. So se ignora uma linha que COMECA por `//`: um `/* reuseExistingServer: true *\/` da WARN
 * (falso, mas visivel), e um `//` a meio da linha nao corta nada (um `http://` apagava a chave). Nunca importa o config:
 * correria codigo do projeto dentro de um guard.
 *
 * LIMITES — formas que ninguem escreve num config, e que dao OK: uma chave com escape (`"reuse\u0045xistingServer"`);
 * uma chave calculada que nao comece a linha; um `}` de fecho do `webServer` com o operador na linha seguinte; um
 * `reuseExistingServer: false` aninhado noutro objeto dentro do `webServer`; `const PORT = 3000` e portas importadas
 * (so formas literais); uma linha `//` dentro de uma template de varias linhas; um `globalSetup` que arranque ou
 * reaproveite um servidor; um `defineConfig` local que sombreia o importado; o `module["exports"] = ...`, que nao conta
 * como escrita; um `@playwright/experimental-ct-*` com outro caracter no nome. E, de proposito, **o alvo**: um `baseURL`
 * local sem `webServer`, ou noutra porta que a do `webServer`, da OK — o alvo tambem vem do `.env`, dos scripts e dos
 * specs, que um guard de texto sobre o config nao le; a linha OK di-lo. Cada um destes, se aparecer num derivado real,
 * regista-se com o seu caso e entra na lista do NOTE. So a raiz: um config numa subpasta (monorepo) nao e lido.
 *
 * Os avisos vivem aqui, logo este ficheiro esta em `PARES` (`lib/pares-guards.mjs`), com o sinal `warn(`/`note(`.
 */
import { lstatSync, readdirSync, readFileSync } from "fs";
import { join } from "path";

const LIDO = /^playwright[\w.-]*\.config\.(ts|mts|cts|js|mjs|cjs)$/;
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

const RAZAO = {
  valor: ["nao li o valor do reuseExistingServer", "escreve `reuseExistingServer: false` a letra, sem expressao"],
  leitura: ["a chave numa forma que nao leio", "escreve `reuseExistingServer: false` na mesma linha da chave"],
  forma: ["o webServer numa forma que nao leio", "escreve cada `webServer` como objeto literal `webServer: { ..., reuseExistingServer: false }`"],
  falta: ["um webServer sem `reuseExistingServer: false` a letra", "acrescenta `reuseExistingServer: false` a cada `webServer`"],
};
const HERANCA = "exporta o objeto diretamente — `export default defineConfig({ ... })`, com o `defineConfig` de `@playwright/test` (ou do teu `@playwright/experimental-ct-*`) — e o `webServer` dentro dele";

/** A posicao onde a chave comeca, com a aspa de antes se a houver. */
const inicio = (linha, i) => (i > 0 && /["']/.test(linha[i - 1]) ? i - 1 : i);
/** Os indices de cada ocorrencia de `palavra` na linha (como palavra). */
const ocorrencias = (linha, palavra) => [...linha.matchAll(new RegExp(String.raw`\b${palavra}\b`, "g"))].map((m) => m.index);
const semEspacos = (l) => l.replace(/^[ \t]+|[ \t]+$/g, "");

/** O `false` que acaba a linha so conta se a proxima linha nao vazia fecha o objeto. */
function falseLido(resto, linhas, i) {
  const r = resto.replace(/^\/\*.*?\*\/[ \t]*/, "");
  if (/^[,}]/.test(r)) return true;
  if (r !== "" && !r.startsWith("//")) return false;
  const proxima = linhas.slice(i + 1).find((l) => semEspacos(l) !== "");
  return proxima !== undefined && semEspacos(proxima).startsWith("}");
}

/** As NOTEs de heranca da regra (a): a exportacao e a que corre. */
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

/** As NOTEs da regra (b): cada `...` comeca uma forma aceite. */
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

/** Le um config. Devolve `{ ok, k }` — `ok` so com a lista fechada inteira cumprida. */
function lerConfig(f, bruto, { warn, note }) {
  const linhas = bruto.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n").map((l) => (/^[ \t]*\/\//.test(l) ? "" : l));
  const texto = linhas.join("\n");
  const nota = (i, [razao, resolucao]) => note(`Guard 26: ${f}:${i + 1} — ${razao}; nao consigo confirmar o reuse. ${resolucao}`);
  let problemas = 0;
  let falses = 0;
  let servidores = 0;
  /** As linhas de cada `webServer` lido e de cada `false` lido: a NOTE (falta) aponta para o primeiro sem o seu. */
  const linhasWs = [];
  const linhasFalse = [];
  linhas.forEach((linha, i) => {
    for (const j of ocorrencias(linha, "reuseExistingServer")) {
      const m = REUSE.exec(linha.slice(inicio(linha, j)));
      problemas++;
      if (!m) nota(i, RAZAO.leitura);
      else if (LIGADO.has(m[1])) warn(`Guard 26: ${f}:${i + 1} — reuseExistingServer ligado em local: o E2E pode correr contra outro servidor aberto na mesma porta (de outro projeto, ou o teu npm run dev com as keys reais). Correcao: reuseExistingServer: false (e, se for codigo comentado num /* */, apaga-lo). Mudar o config pede o trailer Test-Surface:, aprovado pelo utilizador (/e2e-tests §6)`);
      else if (m[1] === "false" && falseLido(linha.slice(inicio(linha, j) + m[0].length), linhas, i)) (falses++, problemas--, linhasFalse.push(i));
      else nota(i, RAZAO.valor);
    }
    for (const j of ocorrencias(linha, "webServer")) {
      if (WEBSERVER.test(linha.slice(inicio(linha, j)))) (servidores++, linhasWs.push(i));
      else (nota(i, RAZAO.forma), problemas++);
    }
    if (PORTA_3000.some((re) => re.test(linha))) {
      note(`Guard 26: ${f}:${i + 1} — o E2E usa a porta 3000, a do npm run dev: um servidor de desenvolvimento aberto (deste ou de outro projeto) responde no lugar do da suite. Mudar a porta pede tambem as listas fora do repo: redirect URIs do OAuth, URLs de auth do backend, CORS (/e2e-tests §6)`);
    }
  });
  for (const { l, linha } of [...heranca(linhas), ...spreads(texto, linhas)]) {
    note(`Guard 26: ${f}:${l + 1} — o config vem de outro sitio (\`${semEspacos(linha)}\`); nao consigo confirmar o reuse. ${HERANCA}`);
    problemas++;
  }
  const sobre = linhas.findIndex((l) => /\}[ \t]*(?:&&|\|\||\?\?|\?)/.test(l));
  if (sobre !== -1) (nota(sobre, RAZAO.forma), problemas++);
  if (problemas === 0 && falses !== servidores) {
    const semFalse = linhasWs.find((w, k) => !linhasFalse.some((x) => x >= w && x < (linhasWs[k + 1] ?? Infinity)));
    const onde = semFalse ?? linhasWs[0] ?? linhas.findIndex((l) => ocorrencias(l, "reuseExistingServer").length);
    nota(onde, RAZAO.falta);
    problemas++;
  }
  return { ok: problemas === 0, k: servidores };
}

/** @returns {number} guards executados */
export function guardE2eConfig({ warn, ok, skip, note, ROOT }) {
  const nomes = readdirSync(ROOT).sort();
  const lidos = nomes.filter((n) => LIDO.test(n));
  const outros = nomes.filter((n) => !LIDO.test(n) && n.startsWith("playwright") && n.includes("config"));
  for (const n of outros) {
    note(`Guard 26: ${n} — um playwright*config* com um nome que nao leio; nao consigo confirmar o reuse. Se e um config do Playwright, da-lhe um nome playwright*.config.ts`);
  }
  if (lidos.length === 0 && outros.length === 0) {
    skip("Guard 26 (config do E2E) — sem playwright*.config.* na raiz (um config numa subpasta nao e lido)");
    return 0;
  }
  const razoes = [];
  let todos = true;
  for (const f of lidos) {
    let bruto;
    try {
      if (!lstatSync(join(ROOT, f)).isFile()) throw new Error("nao e um ficheiro");
      bruto = readFileSync(join(ROOT, f), "utf8");
    } catch {
      note(`Guard 26: ${f} — nao consegui ler o ficheiro (uma pasta?); nao consigo confirmar o reuse. Ve o que esta neste caminho`);
      todos = false;
      continue;
    }
    const r = lerConfig(f, bruto, { warn, note });
    if (!r.ok) todos = false;
    razoes.push(r.k > 0 ? `${f}: reuse desligado em ${r.k} webServer(s)` : `${f}: sem webServer — o alvo nao e lido`);
  }
  if (lidos.length > 0 && todos) ok(`Guard 26: ${lidos.length} config(s) do Playwright na raiz (so a raiz) — ${razoes.join("; ")}`);
  return 1;
}
