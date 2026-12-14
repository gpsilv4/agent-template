/**
 * Os casos dos route groups do verificador de bundles (#673) — {{PROJECT_NAME}}
 *
 * Com `app/(grupo)/rota/page.tsx`, o Next 16 escreve o manifesto RSC em `server/app/(grupo)/rota/` e o URL nao leva o
 * grupo: o caminho direto nao o encontrava e TODAS as rotas do grupo ficavam por resolver (`[?]`, sai 1). Medido num
 * derivado: 11 rotas, as 11 por resolver.
 * NAO e uma suite nem um modulo descoberto: a `test-bundle-sizes.mjs` importa-o e chama `casosDosGrupos` com o `test`
 * dela (a suite estava perto das 500 linhas). Sem sitios de recusa: so regista.
 */
import { chunk, ligarAlvos, manifest, manifestoRsc, withTargets } from "./test-bundle-harness.mjs";

/** Uma rota com um chunk proprio de 80 000 bytes, e o alarme a METADE dele: o `[ALARM]` so aparece se o chunk for de
 *  facto contado, e um `[?]` diz que a rota nem resolveu. */
function rotaComChunk(dir, route, opcoes) {
  ligarAlvos(dir);
  chunk(dir, "static/chunks/base.js", 1000);
  const n = chunk(dir, "static/chunks/rota-grupo.js", 80_000);
  manifest(dir, { rootMainFiles: ["static/chunks/base.js"] });
  manifestoRsc(dir, route, [["/_next/static/chunks/rota-grupo.js"]], opcoes);
  withTargets(dir, { [route]: { name: "Grupo", target: n / 2048, alarm: n / 2048 } });
}

const CONTADO = { code: 1, includes: ["[ALARM]"], excludes: ["[?]"] };
const POR_RESOLVER = { code: 1, includes: ["[?]"], excludes: ["[ALARM]"] };

export function casosDosGrupos(test) {
  test("RSC (#673): uma rota dentro de um route group resolve", (dir) => {
    rotaComChunk(dir, "/painel", { grupos: ["(app)"] });
  }, CONTADO);

  test("RSC (#673): o `/` dentro de um route group resolve", (dir) => {
    rotaComChunk(dir, "/", { grupos: ["(site)"] });
  }, CONTADO);

  test("RSC (#673): grupos aninhados, numa rota de dois segmentos, resolvem", (dir) => {
    rotaComChunk(dir, "/conta/perfil", { grupos: ["(app)", "(privado)"] });
  }, CONTADO);

  // O controlo: a descida segue os segmentos DA ROTA, e nao aceita qualquer manifesto dentro de um grupo.
  test("RSC (#673): controlo — um grupo com OUTRA rota nao resolve esta", (dir) => {
    rotaComChunk(dir, "/painel", { grupos: ["(app)"] });
    withTargets(dir, { "/relatorios": { name: "Outra", target: 1, alarm: 1 } });
  }, POR_RESOLVER);

  // O Next recusa dois grupos com o mesmo URL: dois candidatos sao um `.next/` que o verificador nao percebe.
  test("RSC (#673): a mesma rota em dois grupos e ambigua e fica por resolver", (dir) => {
    rotaComChunk(dir, "/painel", { grupos: ["(a)"] });
    manifestoRsc(dir, "/painel", [["/_next/static/chunks/rota-grupo.js"]], { grupos: ["(b)"] });
  }, POR_RESOLVER);
}
