#!/usr/bin/env node
/**
 * Quem cita um workflow — antes de o apagar, ou depois de o ter podado — {{PROJECT_NAME}}
 *
 *   node .agent/scripts/check-referencias-workflow.mjs <w> [<w>...]      quem cita cada um
 *   node .agent/scripts/check-referencias-workflow.mjs --em-falta       os do template que este projeto nao tem
 *   node "$TPL/.agent/scripts/check-referencias-workflow.mjs" --projeto=<raiz> <w>   do clone do template (parcial)
 *
 * PORQUE E A PEDIDO e nao um guard: num derivado `minimo`, um guard permanente dava ~27 NOTEs em cada corrida — a
 * prosa que cita os workflows podados, que o projeto escolheu nao ter (medido a 21 dez, #529). A lista serve no
 * momento de apagar, e e la que a receita do `agent-guide.md` §5 a manda correr.
 *
 * Informativo: sai 0 quando correu. Sai 2 num uso errado, porque cada um deles dava "0 a decidir" — lido como "pode
 * apagar": sem argumentos, um argumento desconhecido (`--help` incluido, #730), um nome que nao e workflow do template
 * nem deste projeto (uma gralha), e uma raiz sem nenhum ponto de entrada (uma raiz errada).
 *
 * A classificacao (`TABELA`, `ISENTA`, `DECIDIR`) vive em `lib/referencias-workflow.mjs`.
 */
import { existsSync } from "fs";
import { join, resolve } from "path";
import { fileURLToPath } from "url";
import { WORKFLOWS_DO_TEMPLATE, WORKFLOWS_MINIMO } from "./lib/marca.mjs";
import { PONTOS_DE_ENTRADA, ficheirosLidos, referencias } from "./lib/referencias-workflow.mjs";

function fatal(msg) {
  console.error(`  ERRO  ${msg}`);
  process.exit(2);
}

const args = process.argv.slice(2);
const projetoArg = args.find((a) => a.startsWith("--projeto="));
const emFalta = args.includes("--em-falta");
const desconhecido = args.find((a) => a.startsWith("-") && a !== "--em-falta" && !a.startsWith("--projeto="));
if (desconhecido !== undefined) fatal(`argumento desconhecido: ${desconhecido} — uso: <workflow>... | --em-falta, e --projeto=<raiz> opcional`);
const nomes = args.filter((a) => !a.startsWith("-"));
if (nomes.length === 0 && !emFalta) fatal("sem argumentos — uso: <workflow>... | --em-falta, e --projeto=<raiz> opcional");
if (nomes.length > 0 && emFalta) fatal("--em-falta e nomes de workflows juntos — use um ou o outro");

const raiz = projetoArg ? resolve(projetoArg.slice("--projeto=".length)) : resolve(fileURLToPath(new URL("../..", import.meta.url)));
if (!PONTOS_DE_ENTRADA.some((f) => existsSync(join(raiz, f)))) {
  fatal(`nao encontrei os pontos de entrada (${PONTOS_DE_ENTRADA.join(", ")}) em ${raiz} — sem eles, 0 referencias nao quer dizer nada`);
}
const existe = (w) => existsSync(join(raiz, ".agent/workflows", `${w}.md`));
for (const w of nomes) {
  if (!WORKFLOWS_DO_TEMPLATE.includes(w) && !existe(w)) fatal(`\`${w}\` nao e um workflow do template nem deste projeto — uma gralha daria "0 referencias"`);
}

const lidos = ficheirosLidos(raiz);
console.log(`\n=== Referencias a workflows em ${raiz} ===\n`);
console.log(`  lidos: ${lidos.length} ficheiro(s) de instrucoes`);
const alvos = emFalta ? WORKFLOWS_DO_TEMPLATE.filter((w) => !existe(w)) : nomes;
if (emFalta) console.log(`  em falta: ${alvos.length} workflow(s) do template${alvos.length ? ` (${alvos.join(", ")})` : ""}`);

const GRUPOS = [
  ["TABELA", "a poda tira-as (a linha da tabela, o token do AGENTS.md)"],
  ["ISENTA", "ja dizem \"se existir\""],
  ["DECIDIR", "prosa que manda o agente para ele: decidir antes de apagar"],
];
let total = 0;
for (const w of alvos) {
  console.log(`\n  /${w}${WORKFLOWS_MINIMO.includes(w) ? "  (essencial — nao se apaga, Guard 25)" : ""}`);
  const r = referencias(raiz, w, lidos);
  for (const [tipo, porque] of GRUPOS) {
    const deste = r.filter((x) => x.tipo === tipo);
    if (deste.length === 0) continue;
    console.log(`    ${tipo} — ${porque}:`);
    for (const { rel, n, linha } of deste) console.log(`      ${rel}:${n}  ${linha.trim().slice(0, 140)}`);
  }
  const decidir = r.filter((x) => x.tipo === "DECIDIR").length;
  total += decidir;
  console.log(`    /${w}: ${decidir} a decidir`);
}
console.log(`\n  ${total} linha(s) a decidir.\n`);
