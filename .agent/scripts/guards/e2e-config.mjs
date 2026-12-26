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
 * a letra por `webServer`).
 *
 * A LEITURA vive em `lib/e2e-config-ler.mjs` (#745): devolve eventos, e este guard so os formata — as mensagens sao as
 * de antes byte a byte. O `check-e2e-config.mjs` do `/upgrade` le com a mesma lib. As formas lidas, o que se ignora e
 * os LIMITES estao no cabecalho dela. Nunca importa o config: correria codigo do projeto dentro de um guard. So a raiz.
 *
 * Os avisos vivem aqui, logo este ficheiro esta em `PARES` (`lib/pares-guards.mjs`), com o sinal `warn(`/`note(`.
 */
import { lstatSync, readFileSync } from "fs";
import { join } from "path";
import { HERANCA, RAZAO, configsDaRaiz, lerConfig, semEspacos } from "../lib/e2e-config-ler.mjs";

/** @returns {number} guards executados */
export function guardE2eConfig({ warn, ok, skip, note, ROOT }) {
  const { lidos, outros } = configsDaRaiz(ROOT);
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
    // A leitura de antes do #745, tal como estava (o `throw` e uma asercao que a superficie de teste conta).
    let bruto;
    try {
      if (!lstatSync(join(ROOT, f)).isFile()) throw new Error("nao e um ficheiro");
      bruto = readFileSync(join(ROOT, f), "utf8");
    } catch {
      note(`Guard 26: ${f} — nao consegui ler o ficheiro (uma pasta?); nao consigo confirmar o reuse. Ve o que esta neste caminho`);
      todos = false;
      continue;
    }
    const r = lerConfig(bruto);
    for (const e of r.eventos) {
      const onde = `Guard 26: ${f}:${e.l + 1} — `;
      if (e.tipo === "reuse-ligado") {
        warn(`${onde}reuseExistingServer ligado em local: o E2E pode correr contra outro servidor aberto na mesma porta (de outro projeto, ou o teu npm run dev com as keys reais). Correcao: reuseExistingServer: false (e, se for codigo comentado num /* */, apaga-lo). Mudar o config pede o trailer Test-Surface:, aprovado pelo utilizador (/e2e-tests §6)`);
      } else if (e.tipo === "porta-3000") {
        note(`${onde}o E2E usa a porta 3000, a do npm run dev: um servidor de desenvolvimento aberto (deste ou de outro projeto) responde no lugar do da suite. Mudar a porta pede tambem as listas fora do repo: redirect URIs do OAuth, URLs de auth do backend, CORS (/e2e-tests §6). Se a 3000 e uma decisao do projeto: \`// porta 3000 decidida <AAAA-MM-DD>: <razao>\` na linha (ou sozinho na de cima)`);
      } else if (e.razao === "heranca") {
        note(`${onde}o config vem de outro sitio (\`${semEspacos(e.linha)}\`); nao consigo confirmar o reuse. ${HERANCA}`);
      } else {
        note(`${onde}${RAZAO[e.razao][0]}; nao consigo confirmar o reuse. ${RAZAO[e.razao][1]}`);
      }
    }
    if (!r.ok) todos = false;
    razoes.push(r.k > 0 ? `${f}: reuse desligado em ${r.k} webServer(s)` : `${f}: sem webServer — o alvo nao e lido`);
  }
  if (lidos.length > 0 && todos) ok(`Guard 26: ${lidos.length} config(s) do Playwright na raiz (so a raiz) — ${razoes.join("; ")}`);
  return 1;
}
