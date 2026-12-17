/**
 * A corrida de UMA suite da varredura de mutacao — {{PROJECT_NAME}}
 *
 * Saiu do `varredura-paralela.mjs` quando ele chegou as 500 linhas (o Guard 17, #719, a folga 2): o motor MEDE a
 * cobertura (a fila, as baselines, o veredicto de cada sitio); este modulo CORRE uma suite e devolve o que ela fez —
 * o grupo de processos, o timeout, o tecto da saida, a limpeza a saida e o TMPDIR de cada worker. O motor reexporta
 * o que quem o importava ja usava, e nenhum desses imports mudou.
 *
 * Sem sitios de recusa, como o `tmp-limpo.mjs`: "falhou" e um resultado, nao um acidente.
 */

import { mkdtempSync, rmSync } from "fs";
import { spawn } from "child_process";
import { tmpdir } from "os";
import { join } from "path";
import { ENV_ALVO, ENV_DONOS, ENV_MARCAS, ENV_SO_DONO } from "./ordem-por-alvo.mjs";
import { ENV_SHARD, ENV_RELATORIO } from "./varredura-fatia.mjs";

/** Corre uma suite e diz se passou. Nunca lanca: "falhou" e um resultado, nao um acidente.
 *
 *  O `extraEnv` existe para o MODO FAIL-FAST, e e por isso que e um parametro e nao uma
 *  variavel deste modulo: tem de ser possivel liga-lo numa chamada e nao na outra. Na corrida
 *  MUTADA o veredicto e binario ("algum teste apanhou isto?") e a suite pode sair ao primeiro
 *  `FAIL`; na BASELINE nao pode, porque ali o verde so significa alguma coisa se for sobre a
 *  suite inteira executada. */
const passa = (suiteCopia, cwd, extraEnv, limiteMs = TETO_BASELINE_MS) =>
  new Promise((resolve) => {
    ligaLimpeza();
    // `detached`: a suite fica num GRUPO de processos proprio, e e o grupo que se mata no
    // timeout. Matar so o filho deixava os netos (`git`, outro `node`) vivos — e, por herdarem o
    // stdout, o `close` esperava por eles e o timeout nao desbloqueava nada.
    //
    // `spawn` e nao `execFile`: o `execFile` **nao passa o `detached` ao `spawn`** — medido, a
    // suite ficava no grupo do pai, o `kill(-pid)` dava `ESRCH` e o neto sobrevivia. O teste do
    // mutante pendurado apanhou-o pendurando ele proprio.
    // O ambiente HERDADO perde as chaves da propria varredura antes de levar as desta corrida
    // (leitor independente do #156): com um `SWEEP_ALVO`/`SWEEP_SO_DONO` exportado a mao, a
    // BASELINE corria so o dono e saia 0 — verde sobre uma suite parcial, falha aberta. E a mesma
    // defesa do `tests-fail-fast.mjs`, aplicada no unico sitio por onde as suites sao lancadas. E os
    // shards (#308): com o `SWEEP_SHARD` do job herdado, a suite da propria varredura corria partida.
    // O `ENV_DONOS`/`ENV_MARCAS` (#553) sao defesa em PROFUNDIDADE: sem o `ENV_ALVO` (apagado aqui) o conjunto nao
    // se aplica, e as marcas nao casam um FAIL — nenhum teste os poe vermelhos sozinhos, e e dito (leitor 1 do #553).
    const env = { ...process.env };
    for (const k of [...Object.keys(FAIL_FAST_ENV), ENV_ALVO, ENV_SO_DONO, ENV_DONOS, ENV_MARCAS, ENV_SHARD, ENV_RELATORIO]) delete env[k];
    const opts = { cwd, detached: process.platform !== "win32", stdio: ["ignore", "pipe", "pipe"], env: { ...env, ...(extraEnv ?? {}) } };
    const t0 = Date.now();
    let estourou = false;
    // stdout e stderr acumulados EM SEPARADO e juntos so no fim, como o `execFile` fazia:
    // intercalados, um pedaco de stderr sem `\n` antes de um `  FAIL` partia o `^` do
    // `PROVA_DE_FALHA` e um vermelho legitimo passava a "rebentou".
    const saida = { stdout: "", stderr: "" };
    let transbordou = false;
    const filho = spawn("node", [suiteCopia], opts);
    vivos.add(filho);
    const corta = () => {
      mataGrupo(filho);
      // Sem isto, num sistema sem grupos (Windows) um neto a segurar o pipe adiava o `close` —
      // e o timeout voltava a nao desbloquear nada.
      filho.stdout.destroy();
      filho.stderr.destroy();
    };
    const relogio = setTimeout(() => {
      estourou = true;
      corta();
    }, limiteMs);
    for (const k of ["stdout", "stderr"]) {
      filho[k].setEncoding("utf8");
      filho[k].on("data", (d) => {
        // TECTO de memoria: o `execFile` matava a 1 MB (`maxBuffer`); sem tecto, um mutante que
        // imprime em ciclo durante 5x a baseline chegava ao maximo de uma string do V8 e a
        // varredura morria sem relatorio. Acima do tecto mata-se, e a corrida conta vermelha —
        // o que o `execFile` ja fazia — sem linha de aviso nova.
        if (transbordou) return;
        saida[k] += d;
        if (saida.stdout.length + saida.stderr.length > TETO_SAIDA) {
          transbordou = true;
          corta();
        }
      });
    }
    const fim = (codigo) => {
      clearTimeout(relogio);
      vivos.delete(filho);
      resolve({ ok: codigo === 0 && !estourou && !transbordou, codigo, out: saida.stdout + saida.stderr, ms: Date.now() - t0, timeout: estourou, transbordou });
    };
    // `error` (o `node` nao arrancou) e `close` podem chegar os dois; so o primeiro conta.
    let resolvido = false;
    filho.on("error", (err) => {
      if (resolvido) return;
      resolvido = true;
      saida.stderr += String(err);
      fim(-1);
    });
    filho.on("close", (codigo) => {
      if (resolvido) return;
      resolvido = true;
      fim(codigo);
    });
  });

/** O TIMEOUT de cada corrida (#154). Sem ele, um mutante que produz um ciclo infinito — desligar
 *  a condicao de saida de um loop e um mutante plausivel — ou uma suite pendurada gastavam o
 *  `timeout-minutes` do job inteiro, e o job morria **sem dizer qual foi o sitio**: o relatorio
 *  so sai no fim.
 *
 *  DERIVADO DA BASELINE da propria suite, e nao um numero fixo: o `test-guards` leva ~40 s e o
 *  `test-backlog` ~1 s, e um so numero ou era curto para um ou inutil para o outro. A baseline
 *  corre com os mesmos workers em paralelo, logo ja traz a carga da maquina consigo; o `FATOR`
 *  e a margem sobre isso, e o `PISO` protege as suites de um segundo contra o ruido.
 *
 *  Um timeout conta como **NAO MEDIDO**, nao como "morto" (a convencao do Stryker e do PIT). E a
 *  mesma escolha do `PROVA_DE_FALHA` (#102): um vermelho so e cobertura se um TESTE o produziu,
 *  e "nao terminou" nao e isso — e o `TP2` ("nao consegui medir" != "esta coberto"). Custa um
 *  vermelho quando um mutante pendura de facto, e esse vermelho e informacao: falta um teste
 *  que termine esse caminho. */
export const FATOR_TIMEOUT = 5;
export const PISO_TIMEOUT_MS = 60_000;
/** A baseline tambem precisa de tecto, pela mesma razao — mas nao ha nada de onde o derivar. */
export const TETO_BASELINE_MS = 20 * 60_000;
/** O tecto do que se guarda do output de uma corrida (ver o `data` em `passa()`). */
export const TETO_SAIDA = 8 * 1024 * 1024;

/** Os grupos ainda vivos. Com `detached`, um Ctrl-C no terminal deixou de lhes chegar (o sinal
 *  vai para o grupo do terminal, e eles ja nao estao nele) — logo quem os mata a saida e isto. */
const vivos = new Set();
/** Os tmpdirs por worker ainda por apagar (#170) — apagados tambem no `exit`, se o
 *  `medeCobertura` nao chegar ao fim. */
const tmpsVivos = new Set();
let limpezaLigada = false;
function mataGrupo(filho) {
  try {
    process.kill(-filho.pid, "SIGKILL");
  } catch {
    try {
      filho.kill("SIGKILL");
    } catch {
      // ja morreu
    }
  }
}
function ligaLimpeza() {
  if (limpezaLigada) return;
  limpezaLigada = true;
  process.on("exit", () => {
    vivos.forEach(mataGrupo);
    tmpsVivos.forEach((d) => {
      try {
        rmSync(d, { recursive: true, force: true });
      } catch {
        // best-effort: a corrida seguinte varre-o
      }
    });
  });
  for (const [sinal, codigo] of [["SIGINT", 130], ["SIGTERM", 143]]) {
    process.once(sinal, () => {
      vivos.forEach(mataGrupo);
      process.exit(codigo);
    });
  }
}

/** O que se passa a corrida mutada. Uma constante, e nao a string escrita nas duas pontas: o
 *  harness le `SWEEP_FAIL_FAST` e o motor escreve-o, e duas copias a concordar a mao eram um
 *  `TP8` que ninguem veria — o modo simplesmente nao agiria, e a varredura ficava correcta e
 *  lenta, que e o defeito mais dificil de notar. O `tests-fail-fast.mjs` prende as duas. */
export const FAIL_FAST_ENV = { SWEEP_FAIL_FAST: "1" };

/** O `corre` de cada worker: a sua copia e UM TMPDIR SEU (#170). As suites criam as fixtures em `os.tmpdir()`; com
 *  o `TMPDIR` de cada corrida numa pasta do SEU worker, (1) o que uma suite morta pelo timeout deixa para tras sai no
 *  `limpa()`, e nao so na corrida seguinte — o `SIGKILL` nao corre o `exit` do harness —, e (2) os workers deixam de
 *  partilhar o tmpdir do sistema, que foi a classe do achado ALTO do #157 (contar pastas la dava vermelhos falsos).
 *  AO LADO das copias e nunca DENTRO: ha suites que copiam o repo, e copiariam o tmpdir com ele. O prefixo
 *  `mutation-sweep-` ja e varrido pelo `limpaTmpsAntigos`; o PID no nome e o que la reconhece um dono VIVO (leitor do
 *  #170). Exportado (#553) para o `gravar-donos.mjs` correr com o mesmo isolamento, sem segunda copia (`TP8`). */
export function corredorPorWorker(copias) {
  const tmps = copias.map(() => mkdtempSync(join(tmpdir(), `mutation-sweep-${process.pid}-tmp-`)));
  tmps.forEach((d) => tmpsVivos.add(d));
  const corre = (w, suite, extraEnv, limite) => passa(suite, copias[w], { ...(extraEnv ?? {}), TMPDIR: tmps[w], TEMP: tmps[w], TMP: tmps[w] }, limite);
  // Best-effort, como a limpeza das copias no `mutation-sweep.mjs`: uma falha a apagar (um neto ainda a segurar um
  // ficheiro, no Windows) nao pode deitar fora o resultado da varredura inteira.
  const limpa = () => tmps.forEach((d) => {
    try {
      rmSync(d, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // fica para a corrida seguinte (`limpaTmpsAntigos`)
    }
    tmpsVivos.delete(d);
  });
  return { corre, limpa, tmps };
}
