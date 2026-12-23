/**
 * A maquina esta livre para uma corrida pesada? (#698) — {{PROJECT_NAME}}
 *
 * SO DE LEITURA: le a carga, a lista de processos e as portas, e nunca para nem ocupa nada (uma porta testa-se
 * LIGANDO a ela, nunca abrindo-a). Quem decide e o `check-machine.mjs` (a linha de comando, antes de um E2E local)
 * e o `avisaSeOcupada()` (os simuladores e a varredura, que AVISAM sem bloquear: esperar pela vez e a trava do #648).
 *
 * O LIMITE NAO E UMA TRAVA: duas sessoes que verificam no mesmo instante arrancam as duas. Reduz a sobreposicao;
 * impedi-la e o #648.
 *
 * Os PROCESSOS PESADOS vem do comando de cada um (`ps -A -ww -o pid= -o ppid= -o args=`, igual em macOS e em Linux;
 * o `-ww` para o comando nunca sair cortado), e NUNCA contam o proprio processo nem os que o lancaram: sem isso um
 * simulador, ou um `npm run test:e2e` que o encadeia, acusava-se a si mesmo. So macOS e Linux: em Windows nao ha `ps`.
 */
import { execFileSync } from "child_process";
import { readlinkSync } from "fs";
import { connect } from "net";
import { freemem, loadavg, totalmem } from "os";

/** O limite da carga de 1 min, PROVISORIO: as linhas de registo das proximas corridas dizem se 5 serve. */
export const CARGA_MAX_DEFEITO = 5;
/** Um codigo por razao; com mais de uma, sai o mais baixo (e imprimem-se todas). */
export const SAIDA = { livre: 0, uso: 2, carga: 3, processo: 4, porta: 5 };

/** O que conta como corrida pesada, pelo comando: os E2E e builds dos projetos, e a maquinaria do template. */
export const PESADOS = [
  { nome: "playwright test", re: /\bplaywright(?:\.js)?["']?\s+test\b/ },
  { nome: "next build", re: /\bnext(?:\.js)?["']?\s+build\b/ },
  { nome: "next-build", re: /\bnext-build\b/ },
  // So o BINARIO (`vitest`, `.bin/vitest`, `vitest/vitest.mjs`): nao um `vitest.config.ts` aberto num editor, nem os
  // workers de uma corrida (`vitest/dist/workers/...`), que sao do processo principal e nao estao "em vigia".
  { nome: "vitest", re: /(?:^|[\s/"'])vitest(?:\.m?js)?["']?(?=\s|$)/ },
  { nome: "mutation-sweep", re: /\bmutation-sweep\b/ },
  { nome: "gravar-donos", re: /\bgravar-donos\b/ },
  { nome: "simulate-", re: /\bsimulate-[\w-]+\.mjs\b/ },
  { nome: "suite do template", re: /\.agent\/scripts\/tests\/test-/ },
];

/** As linhas do `ps -A -o pid= -o ppid= -o args=`; o que nao tiver essa forma ignora-se. */
export function lePs(texto) {
  return texto.split("\n").flatMap((l) => {
    const m = /^\s*(\d+)\s+(\d+)\s+(.+)$/.exec(l);
    return m ? [{ pid: Number(m[1]), ppid: Number(m[2]), args: m[3].trim() }] : [];
  });
}

/** O `pid` e todos os que o lancaram (o ciclo de um `ps` estranho nao prende o laco). */
export function ancestrais(procs, pid) {
  const pai = new Map(procs.map((p) => [p.pid, p.ppid]));
  const vistos = new Set([pid]);
  for (let p = pai.get(pid); p !== undefined && !vistos.has(p); p = pai.get(p)) vistos.add(p);
  return vistos;
}

/** Um `vitest` sem `run`/`--run` e o modo vigia: aberto o dia todo, e para FECHAR, nao para esperar. */
const emVigia = (args) => !/\bvitest(?:\.mjs)?["']?\s+(?:run\b|.*--run\b)/.test(args);

/**
 * Uma shell (`zsh -c '...'`) ou um filtro (`grep -E 'vitest|...'`) so MENCIONA o comando no texto: o pesado e o processo
 * que ela lanca, e esse conta. Contar a shell fazia duas sessoes, cada uma num ciclo a espera da carga, esperarem uma
 * pela outra para sempre (medido a 23 dez: os dois "pesados" desta maquina eram so shells, e uma esperava pela carga).
 */
const SO_MENCIONAM = new Set(["sh", "bash", "zsh", "dash", "fish", "grep", "egrep", "rg", "awk", "sed"]);
const soMenciona = (args) => SO_MENCIONAM.has((/^\S+/.exec(args)?.[0] ?? "").split("/").pop().replace(/^-/, ""));

/** Os processos pesados, menos os de `excluir` (o proprio e os que o lancaram) e os que so os mencionam. */
export function pesados(procs, excluir) {
  return procs.flatMap((p) => {
    if (excluir.has(p.pid) || soMenciona(p.args)) return [];
    const tipo = PESADOS.find((t) => t.re.test(p.args));
    if (tipo === undefined) return [];
    return [{ ...p, tipo: tipo.nome, vigia: tipo.nome === "vitest" && emVigia(p.args) }];
  });
}

/** Num CI a maquina e do job. `CI=false` e `CI=0` dizem o contrario (em JS seriam verdadeiros, e saltavam a verificacao). */
export const emCI = (env) => Boolean(env.CI) && !/^(?:0|false)$/i.test(env.CI);

/** `MACHINE_MAX_LOAD`: um numero >= 0, ou o defeito; `null` num valor que nao e numero (um erro de uso). */
export function cargaMax(valor) {
  if (valor === undefined || valor === "") return CARGA_MAX_DEFEITO;
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** As razoes por que a maquina nao esta livre, cada uma com o seu codigo, e o codigo de saida. */
export function veredicto({ carga, max, achados, ocupadas }) {
  const razoes = [];
  if (carga >= max) razoes.push({ codigo: SAIDA.carga, texto: `carga de 1 min ${carga.toFixed(2)} >= ${max} (MACHINE_MAX_LOAD)` });
  // Sem o comando: o de um processo alheio pode levar um token (`--access-token ...`), e isto vai para logs.
  for (const a of achados) razoes.push({ codigo: SAIDA.processo, texto: `${a.tipo}${a.vigia ? " em modo vigia (para fechar, nao para esperar)" : ""} — PID ${a.pid}${a.pasta === undefined ? "" : `, pasta ${a.pasta ?? "desconhecida"}`}` });
  for (const p of ocupadas) razoes.push({ codigo: SAIDA.porta, texto: `porta ${p} ocupada` });
  return { razoes, codigo: razoes.length ? Math.min(...razoes.map((r) => r.codigo)) : SAIDA.livre };
}

/** A lista de processos da maquina, ou `null` se o `ps` nao correu. */
export function processosDaMaquina() {
  try {
    return lePs(execFileSync("ps", ["-A", "-ww", "-o", "pid=", "-o", "ppid=", "-o", "args="], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
  } catch {
    return null;
  }
}

/** A pasta de um processo (o projeto dele): `/proc` em Linux, o `lsof` em macOS; `null` se nao se ler. */
export function pastaDe(pid) {
  try {
    if (process.platform === "linux") return readlinkSync(`/proc/${pid}/cwd`);
    const saida = execFileSync("lsof", ["-a", "-d", "cwd", "-p", String(pid), "-Fn"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 });
    return saida.split("\n").find((l) => l.startsWith("n"))?.slice(1) ?? null;
  } catch {
    return null;
  }
}

/** A porta tem alguem a escutar? Liga-se a ela (em IPv4 e IPv6), sem nunca a ocupar. */
export function portaOcupada(porta, prazo = 1000) {
  const tenta = (host) =>
    new Promise((resolve) => {
      const s = connect({ host, port: porta });
      const fim = (ocupada) => {
        s.destroy();
        resolve(ocupada);
      };
      s.setTimeout(prazo, () => fim(false));
      s.once("connect", () => fim(true));
      s.once("error", () => fim(false));
    });
  return Promise.all([tenta("127.0.0.1"), tenta("::1")]).then(([v4, v6]) => v4 || v6);
}

/** A linha de registo: a hora, a carga 1/5/15, a memoria livre e quantos pesados — para medir o limite. */
export function linhaDeRegisto({ max, achados }) {
  const [c1, c5, c15] = loadavg().map((c) => c.toFixed(2));
  const gb = (b) => (b / 2 ** 30).toFixed(1);
  return `${new Date().toISOString()} · carga ${c1}/${c5}/${c15} (max ${max}) · memoria livre ${gb(freemem())}/${gb(totalmem())} GB · ${achados.length} processo(s) pesado(s)`;
}

/**
 * Para os simuladores e a varredura: AVISA, sem bloquear e sem mudar o codigo de saida de quem chama. Sem as portas
 * (quem chama nao serve nada) e sem a pasta de cada processo (o aviso diz o que corre; o `check-machine` diz onde).
 * No CI a maquina e do job: calado.
 */
export function avisaSeOcupada(quem) {
  if (emCI(process.env)) return;
  const max = cargaMax(process.env.MACHINE_MAX_LOAD) ?? CARGA_MAX_DEFEITO;
  const procs = processosDaMaquina() ?? [];
  const achados = pesados(procs, ancestrais(procs, process.pid));
  const { razoes } = veredicto({ carga: loadavg()[0], max, achados, ocupadas: [] });
  if (razoes.length === 0) return;
  console.log(`  AVISO ${quem}: a maquina nao esta livre (segue na mesma; \`node .agent/scripts/check-machine.mjs\` diz onde):`);
  for (const r of razoes) console.log(`          ${r.texto}`);
}
