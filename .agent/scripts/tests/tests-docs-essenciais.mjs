/**
 * Testes das FRASES dos workflows essenciais (#529) — {{PROJECT_NAME}}
 *
 * No `/upgrade` real quem repoe um essencial e o AGENTE, a ler o §2 do `upgrade.md`: o motor so corre na copia da 2b.
 * Por isso a frase e parte do comportamento, e prende-se aqui, nos quatro sitios que a dizem — o §2 do `upgrade.md`, o
 * §2 do `upgrade-parcial.md`, a recusa da §2.6 do `BOOTSTRAP.md` e a linha do workflow na `propagation.md`. Num
 * derivado, um ficheiro que o projeto nao tem (o `BOOTSTRAP.md`, apagado no fim do bootstrap) nao conta; no template,
 * um ficheiro ausente e um problema — apaga-lo nao pode tirar o teste em silencio.
 *
 * O controlo e cada frase REMOVIDA, um sitio de cada vez: esse sitio reprova, e so ele.
 *
 * NAO e um entry point: o `test-guards.mjs` descobre-o em disco e chama `registar()`.
 */
import { join } from "path";
import { pathToFileURL } from "url";
import { registarResultado, ROOT } from "./harness/test-harness.mjs";
import { leOuNull } from "../lib/ficheiros.mjs";
import { ehDerivado } from "../lib/derivado.mjs";
import { classifica, SE_EXISTIR } from "../lib/referencias-workflow.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-docs-essenciais.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

/** Cada sitio, e a frase que tem de ter. */
const FRASES = [
  {
    rel: ".agent/workflows/upgrade.md",
    tem: "Um workflow apagado nao volta, salvo os de `WORKFLOWS_MINIMO` (`$TPL/.agent/scripts/lib/marca.mjs`): esses voltam sempre, propagados como manda a matriz",
  },
  {
    rel: "src/docs/upgrade-parcial.md",
    tem: "os de `WORKFLOWS_MINIMO` voltam sempre, com os wrappers e as linhas das tabelas",
  },
  {
    rel: ".agent/BOOTSTRAP.md",
    tem: "**Os essenciais nao se podam** (`WORKFLOWS_MINIMO`, em `lib/marca.mjs`): um pedido para apagar um deles recusa-se, com a razao",
  },
  {
    rel: ".agent/rules/propagation.md",
    tem: "um essencial: tambem `WORKFLOWS_MINIMO`; nunca se poda",
  },
];

/** As linhas que DECIDEM o fluxo e citam um workflow podavel (#529, 529b-2): cada uma tem de estar `ISENTA` para `w` pela
 *  MESMA regra do `check-referencias-workflow.mjs` (`TP1`) — senao, num projeto sem `w`, mandam o agente para um
 *  workflow que nao existe. A `ancora` e um pedaco fixo da linha e casa EXACTAMENTE uma linha do ficheiro. */
const PROCESS = ".agent/rules/process-rules.md";
const CONTRIB = "CONTRIBUTING.md";
const GUIA = "src/docs/agent-guide.md";
export const LINHAS_DO_FLUXO = [
  { rel: PROCESS, ancora: "| Ticket `L`, ou `M` ambiguo |", w: "grill" },
  { rel: PROCESS, ancora: "| Ticket refactor |", w: "refactor" },
  { rel: PROCESS, ancora: "| Ticket com UI |", w: "design-review" },
  { rel: PROCESS, ancora: "| Fechar um sprint (o milestone: uma release) |", w: "audit" },
  { rel: PROCESS, ancora: "| Fechar um sprint (o milestone: uma release) |", w: "security-tests" },
  { rel: PROCESS, ancora: "| Fechar um sprint (o milestone: uma release) |", w: "backlog-review" },
  { rel: PROCESS, ancora: "| Estrategia de produto |", w: "market-scan" },
  { rel: PROCESS, ancora: "| Abrir um sprint |", w: "backlog-review" },
  { rel: ".agent/rules/ticket-method.md", ancora: "**antes** de escrever o plano", w: "grill" },
  { rel: CONTRIB, ancora: "| Large or ambiguous ticket |", w: "grill" },
  { rel: CONTRIB, ancora: "| Refactor |", w: "refactor" },
  { rel: CONTRIB, ancora: "| UI change |", w: "design-review" },
  { rel: CONTRIB, ancora: "| Closing a sprint (a release) |", w: "audit" },
  { rel: CONTRIB, ancora: "| Closing a sprint (a release) |", w: "security-tests" },
  { rel: CONTRIB, ancora: "| Closing a sprint (a release) |", w: "backlog-review" },
  { rel: CONTRIB, ancora: "| Product strategy |", w: "market-scan" },
  { rel: CONTRIB, ancora: "| Opening a sprint |", w: "backlog-review" },
  { rel: ".agent/workflows/setup.md", ancora: "Os dois que interessam no primeiro dia:", w: "grill" },
  { rel: GUIA, ancora: "O Agente consulta o backlog antes de planear", w: "refactor" },
  { rel: GUIA, ancora: "5. /e2e-tests ->", w: "e2e-tests" },
  { rel: GUIA, ancora: "6. /security-tests ->", w: "security-tests" },
  { rel: GUIA, ancora: "1. /refactor  ->", w: "refactor" },
  { rel: GUIA, ancora: "2. /audit           ->", w: "audit" },
  { rel: GUIA, ancora: "3. /security-tests  ->", w: "security-tests" },
  { rel: GUIA, ancora: "9. /backlog-review  ->", w: "backlog-review" },
  { rel: GUIA, ancora: "1. /setup     ->", w: "setup" },
];

/** Os problemas das `LINHAS_DO_FLUXO` em `ler`. Uma ancora em mais de uma linha reprova sempre. No template, tudo o
 *  resto reprova: ficheiro, ancora ou `/w` ausentes, e a linha sem "se existir". Num DERIVADO so interessa o projeto
 *  que podou: com o `.agent/workflows/<w>.md` no disco, a linha dele (personalizada ou nao) esta certa; sem ele, so
 *  reprova uma linha que ainda manda para o `/w` sem "se existir" — reescrita sem o `/w` (o que a receita do §5
 *  permite), ou ausente, nao reprova. */
export function problemasDasLinhas(ler, noTemplate = false, pares = LINHAS_DO_FLUXO) {
  return pares.flatMap(({ rel, ancora, w }) => {
    const texto = ler(rel);
    if (texto === null) return noTemplate ? [`${rel} nao existe no template`] : [];
    const linhas = texto.split("\n").filter((l) => l.includes(ancora));
    if (linhas.length === 0) return noTemplate ? [`${rel}: a ancora "${ancora}" nao casa nenhuma linha`] : [];
    if (linhas.length > 1) return [`${rel}: a ancora "${ancora}" casa ${linhas.length} linhas — tem de casar uma`];
    if (!noTemplate && ler(`.agent/workflows/${w}.md`) !== null) return [];
    const tipo = classifica(rel, linhas[0], w);
    if (tipo === null) return noTemplate ? [`${rel}: a linha de "${ancora}" ja nao cita \`/${w}\``] : [];
    return tipo === "ISENTA" ? [] : [`${rel}: a linha de "${ancora}" e ${tipo} para \`${w}\` — falta o "se existir"`];
  });
}

/** As receitas do `agent-guide.md` §5 (entre os marcadores) nao escrevem um placeholder literal: o bootstrap
 *  substitui-o no `src/docs/` e a receita deixava de dizer o que procurar. Descrevem a forma e dao a regex escapada.
 *  Sem a seccao: no template reprova; num derivado nao (pode ter reescrito o guia). */
export function problemasDasReceitas(texto, noTemplate = false) {
  const m = texto === null ? null : texto.match(/<!-- receitas-workflows -->([\s\S]*?)<!-- \/receitas-workflows -->/);
  if (m === null) return noTemplate ? [`${GUIA}: sem a seccao das receitas (os marcadores receitas-workflows)`] : [];
  const lit = m[1].match(/\{\{[A-Z_]+\}\}/g) ?? [];
  return lit.length === 0 ? [] : [`${GUIA}: as receitas escrevem o placeholder literal ${lit[0]} — descrever a forma, nao o escrever`];
}

/** Os problemas de `ler` (o conteudo de cada `rel`, ou `null`). As quebras de linha contam como espacos: a frase do
 *  `upgrade-parcial.md` atravessa uma. `noTemplate`: um ficheiro ausente e um problema. */
export function problemasDasFrases(ler, noTemplate = false) {
  return FRASES.flatMap(({ rel, tem }) => {
    const texto = ler(rel);
    if (texto === null) return noTemplate ? [`${rel} nao existe no template`] : [];
    return texto.replace(/\s*\n\s*/g, " ").includes(tem) ? [] : [`${rel} sem a frase dos essenciais: "${tem}"`];
  });
}

export function registar() {
  const ler = (rel) => leOuNull(join(ROOT, rel));
  const noTemplate = !ehDerivado(ler);
  registarResultado("essenciais: as quatro frases que mandam repor um essencial, e recusar a poda dele (#529)", problemasDasFrases(ler, noTemplate));
  // O controlo, um sitio de cada vez: sem a frase, esse sitio reprova (e so ele).
  registarResultado("essenciais: controlo — sem a frase, cada sitio reprova, e so ele", FRASES.flatMap(({ rel, tem }) => {
    const original = ler(rel);
    if (original === null) return [];
    const plano = original.replace(/\s*\n\s*/g, " ");
    const semFrase = (r) => (r === rel ? plano.replace(tem, "") : ler(r));
    const p = problemasDasFrases(semFrase, noTemplate);
    return p.length === 1 && p[0].startsWith(rel) ? [] : [`${rel}: sem a frase, deu ${JSON.stringify(p)}`];
  }));

  registarResultado("fluxo: as linhas que decidem o fluxo dizem \"se existir\" junto de cada workflow podavel (#529)", problemasDasLinhas(ler, noTemplate));
  // Controlo, um par de cada vez: sem o "se existir"/"if present" NESSA linha, so esse par reprova. O workflow ausente
  // (o projeto que podou), para o controlo medir o mesmo num derivado que o tenha.
  registarResultado("fluxo: controlo — sem o \"se existir\" na linha, o par reprova, e so ele", LINHAS_DO_FLUXO.flatMap((par, i) => {
    const original = ler(par.rel);
    if (original === null) return [];
    const tira = (l) => (l.includes(par.ancora) ? l.replace(SE_EXISTIR, "--") : l);
    const sem = (r) => (r === par.rel ? original.split("\n").map(tira).join("\n") : r === `.agent/workflows/${par.w}.md` ? null : ler(r));
    const p = problemasDasLinhas(sem, noTemplate, [par]);
    if (original.split("\n").every((l) => !l.includes(par.ancora))) return [];
    return p.length === 1 && p[0].includes("falta o \"se existir\"") ? [] : [`par ${i} (${par.rel}, ${par.w}): sem "se existir", deu ${JSON.stringify(p)}`];
  }));
  registarResultado("receitas: o §5 do agent-guide tem as receitas, sem placeholder literal (#529)", problemasDasReceitas(ler(GUIA), noTemplate));
  // Controlo: com um placeholder literal (montado por concatenacao, para este ficheiro nao o ter), reprova; sem a seccao,
  // reprova so no template.
  const ph = "{{" + "PROJECT_NAME" + "}}";
  const sec = (corpo) => `<!-- receitas-workflows -->${corpo}<!-- /receitas-workflows -->`;
  registarResultado("receitas: controlo — placeholder literal reprova; seccao ausente so no template", [
    problemasDasReceitas(sec(`x ${ph} y`), false).length === 1 ? null : "o placeholder literal nao reprovou",
    problemasDasReceitas(sec("x {{args}} \\{\\{[A-Z_]+\\}\\}"), true).length === 0 ? null : "o {{args}} e a regex escapada reprovaram",
    problemasDasReceitas("sem seccao", true).length === 1 ? null : "sem seccao no template nao reprovou",
    problemasDasReceitas("sem seccao", false).length === 0 ? null : "sem seccao num derivado reprovou",
  ].filter(Boolean));
  // Controlo das ancoras: ausente reprova so no template; duplicada reprova sempre.
  const um = [{ rel: "x.md", ancora: "| A |", w: "grill" }];
  const casos = [
    [() => "nada", true, 1], [() => "nada", false, 0],
    [() => "| A | `/grill` (se existir) |\n| A | `/grill` (se existir) |", false, 1],
    [() => "| A | `/grill` (se existir) |", true, 0],
    [() => null, false, 0], [() => null, true, 1],
  ];
  registarResultado("fluxo: controlo — ancora ausente (so no template), duplicada (sempre), ficheiro ausente (so no template)",
    casos.flatMap(([l, t, n], i) => (problemasDasLinhas(l, t, um).length === n ? [] : [`caso ${i}: esperava ${n} problema(s)`])));
  // Num derivado, so o projeto que podou: com o workflow, a linha personalizada sem "se existir" esta certa; sem ele,
  // reprova; reescrita sem o `/grill` (o que a receita permite), nao reprova — no template, sim.
  const projeto = (linha, temW) => (r) => (r === "x.md" ? linha : r === ".agent/workflows/grill.md" ? (temW ? "# grill" : null) : null);
  const derivados = [
    ["derivado com o grill, linha sem \"se existir\"", projeto("| A | `/grill` -> |", true), false, 0],
    ["derivado sem o grill, linha sem \"se existir\"", projeto("| A | `/grill` -> |", false), false, 1],
    ["derivado sem o grill, linha reescrita sem o /grill", projeto("| A | `/plan` -> |", false), false, 0],
    ["template, linha reescrita sem o /grill", projeto("| A | `/plan` -> |", true), true, 1],
  ];
  registarResultado("fluxo: num derivado so reprova o projeto que podou e ainda manda para o /w (#529)",
    derivados.flatMap(([nome, l, t, n]) => (problemasDasLinhas(l, t, um).length === n ? [] : [`${nome}: esperava ${n} problema(s)`])));
}
