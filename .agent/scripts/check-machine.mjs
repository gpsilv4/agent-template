#!/usr/bin/env node
/**
 * A maquina esta livre para uma corrida pesada? (#698) — {{PROJECT_NAME}}
 *
 *   node .agent/scripts/check-machine.mjs                  a carga e os processos pesados
 *   node .agent/scripts/check-machine.mjs --port 3100      e cada porta (repetivel; `--port=3100` tambem)
 *
 * ANTES DE UM E2E LOCAL, encadeado no proprio script do `package.json` (`"test:e2e": "node ... && playwright test"`):
 * o `npm run test:e2e` so corre o `pretest:e2e`, nunca o `pretest`, e o Yarn 2+ e o `ignore-scripts` saltam os `pre*`.
 * NUNCA no `globalSetup` do Playwright: o `webServer` arranca antes dele, e o build ja teria corrido
 * (`.agent/workflows/e2e-tests.md`). So macOS e Linux: em Windows nao ha `ps`, e sai 2.
 *
 * Sai 0 com a maquina livre; senao, um codigo por razao (com mais de uma, o mais baixo, e imprime todas):
 *   3  a carga de 1 min >= `MACHINE_MAX_LOAD` (5 por defeito, PROVISORIO — a linha de registo serve para o medir)
 *   4  um processo pesado de qualquer projeto (`lib/maquina.mjs`: `PESADOS`), com o PID e a pasta
 *   5  uma porta ocupada
 *   2  um uso errado (um argumento desconhecido, uma porta que nao e numero, um `MACHINE_MAX_LOAD` que nao e numero,
 *      ou o `ps` que nao correu)
 * `--help` mostra o uso e estes codigos, e sai 0.
 *
 * So de leitura: NUNCA para um processo de ninguem; so diz porque nao arrancar. Com `CI` definido (e nao `false`/`0`)
 * sai 0 com uma nota: a maquina e do job, e um E2E que reprovasse pela carga de um runner partia o CI por nada.
 *
 * Nao e uma trava: duas sessoes que verificam no mesmo instante arrancam as duas. Isso e o #648.
 */
import { loadavg } from "os";
import { SAIDA, ancestrais, cargaMax, emCI, linhaDeRegisto, pastaDe, pesados, portaOcupada, processosDaMaquina, veredicto } from "./lib/maquina.mjs";

const USO = "uso: node .agent/scripts/check-machine.mjs [--port <n>]... (MACHINE_MAX_LOAD: a carga de 1 min maxima, 5 por defeito)";

function fatal(msg) {
  console.error(`  ERRO  ${msg} — ${USO}`);
  process.exit(SAIDA.uso);
}

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log(`${USO}\n  sai 0 livre (ou com CI) · 3 carga · 4 processo pesado · 5 porta ocupada · 2 uso errado; com varias razoes, o mais baixo`);
  process.exit(SAIDA.livre);
}
const portas = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  const valor = a === "--port" ? args[++i] : a.startsWith("--port=") ? a.slice("--port=".length) : null;
  if (valor === null) fatal(`argumento desconhecido: ${a}`);
  if (!/^\d+$/.test(valor ?? "") || Number(valor) < 1 || Number(valor) > 65535) fatal(`--port ${valor ?? "(sem valor)"} nao e uma porta (1-65535)`);
  portas.push(Number(valor));
}

if (emCI(process.env)) {
  console.log("  NOTE  check-machine: `CI` definido — a maquina e do job; sai 0 sem verificar");
  process.exit(SAIDA.livre);
}

const max = cargaMax(process.env.MACHINE_MAX_LOAD);
if (max === null) fatal(`MACHINE_MAX_LOAD=${process.env.MACHINE_MAX_LOAD} nao e um numero >= 0`);
const procs = processosDaMaquina();
if (procs === null) fatal("o `ps` nao correu — sem a lista de processos, nao sei se a maquina esta livre");

const achados = pesados(procs, ancestrais(procs, process.pid)).map((a) => ({ ...a, pasta: pastaDe(a.pid) }));
const ocupadas = [];
for (const p of portas) if (await portaOcupada(p)) ocupadas.push(p);
const { razoes, codigo } = veredicto({ carga: loadavg()[0], max, achados, ocupadas });

console.log(`  REGISTO  ${linhaDeRegisto({ max, achados })}`);
if (codigo === SAIDA.livre) {
  console.log(`  OK    a maquina esta livre${portas.length ? ` (portas livres: ${portas.join(", ")})` : ""}`);
} else {
  console.log("  OCUPADA  nao arrancar agora (nada foi parado):");
  for (const r of razoes) console.log(`          [${r.codigo}] ${r.texto}`);
}
process.exit(codigo);
