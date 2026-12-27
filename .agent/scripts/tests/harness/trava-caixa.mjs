/**
 * O que as provas da trava (#648) partilham — {{PROJECT_NAME}}
 *
 * A caixa, o ambiente, um dono vivo e um morto, e as copias mutadas. Usado pelo `tests-trava.mjs`, pelo
 * `tests-trava-sitios.mjs` e pelo `tests-gravar-donos.mjs` (todos do `test-guards`).
 *
 * Regras de todas as provas (Fase 0 v4): a pasta da trava, o `TMPDIR` e o `HOME` sao da caixa (prefixo `trava-test-`,
 * com o PID: a limpeza de outra corrida nunca a apaga), o marcador herdado sai e o `CI` tambem — no GitHub o `CI=true`
 * ativava a regra 1 e um caso sem a pasta ficava verde pela razao errada. O dono vivo e um `sleep` que NAO e ancestral
 * de ninguem (lancado por uma shell que sai logo); o dono morto e um PID que ja saiu e foi colhido.
 */
import { execFileSync, spawnSync } from "child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { pathToFileURL } from "url";
import { registarResultado } from "./test-harness.mjs";
import { ENV_DIR, ENV_MARCA, ENV_MAX, TRAVA, arranqueDe } from "../../lib/trava.mjs";

/** A caixa de uma prova: `trava/`, `tmp/` e `home/`. */
export function caixa() {
  const raiz = mkdtempSync(join(tmpdir(), `trava-test-${process.pid}-`));
  const cx = { raiz, trava: join(raiz, "trava"), tmp: join(raiz, "tmp"), home: join(raiz, "home") };
  for (const d of [cx.trava, cx.tmp, cx.home]) mkdirSync(d);
  return cx;
}

/** Corre `fn(cx)` numa caixa e apaga-a no fim, mesmo que `fn` lance. */
export function numaCaixa(fn) {
  const cx = caixa();
  try {
    return fn(cx);
  } finally {
    rmSync(cx.raiz, { recursive: true, force: true });
  }
}

/** O ambiente de uma prova: sem `CI`, sem o marcador, sem o limite e sem as variaveis de uma varredura a correr esta suite. */
export function envDe(cx, extra = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("SWEEP_")));
  for (const k of ["CI", ENV_MARCA, ENV_MAX, "MACHINE_MAX_LOAD", "MACHINE_MIN_FREE_CORES"]) delete env[k];
  Object.assign(env, { [ENV_DIR]: cx.trava, TMPDIR: cx.tmp, TMP: cx.tmp, TEMP: cx.tmp, HOME: cx.home, MACHINE_MAX_LOAD: "1000000" });
  for (const [k, v] of Object.entries(extra)) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  return env;
}

/**
 * Um processo vivo que nao e ancestral de ninguem: um `sleep` que a shell deixa para tras. `mata()` no `finally`; se a
 * suite morrer antes (o prazo de uma varredura), o `sleep` sai sozinho ao fim de 60 s, acima do maior prazo das provas.
 */
export function donoVivo() {
  const pid = Number(execFileSync("sh", ["-c", "sleep 60 </dev/null >/dev/null 2>&1 & echo $!"], { encoding: "utf8" }).trim());
  const arranque = arranqueDe(pid);
  return {
    pid,
    arranque,
    mata: () => {
      try {
        process.kill(pid, "SIGKILL");
      } catch {
        /* ja saiu */
      }
    },
  };
}

/** Um PID que ja saiu e foi colhido (o `spawnSync` espera por ele). */
export const pidMorto = () => spawnSync(process.execPath, ["-e", ""]).pid;

/** Escreve a trava de um dono, no formato do contrato. */
export function escreveDono(dir, { pid, arranque }, tipo = "mutation-sweep") {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, TRAVA.ficheiro), JSON.stringify({ v: TRAVA.v, pid, arranque, tipo, pasta: "/outra/pasta", desde: new Date().toISOString() }));
}

/** Troca `de` por `para` num texto, exigindo um sitio so (um mutante que nao muda nada provava nada). */
export function troca(texto, de, para) {
  if (texto.split(de).length !== 2) throw new Error(`sitio nao unico (ou ausente): ${de}`);
  return texto.replace(de, para);
}

// --- A lib num processo filho, e os controlos (copias com um sitio mutado) ---------------------------------------

const LIB = join(import.meta.dirname, "../../lib");
/** O que a bateria e a trava importam: a copia mutada leva-os todos. */
const DA_LIB = ["trava.mjs", "maquina.mjs", "tmp-limpo.mjs", "suites-em-paralelo.mjs", "eh-main.mjs"];
export { LIB as LIB_TRAVA };
export const espera = (cond, msg) => (cond ? [] : [msg]);
/** Uma linha do `ps` para o proprio filho (`"EU"` vira o PID dele). */
export const EU = (args = "node x.mjs", ppid = 1) => ({ pid: "EU", ppid, args });

/** Uma copia da lib com `de` -> `para` na `trava.mjs`; devolve a pasta. */
function libMutada(cx, de, para) {
  const dir = join(cx.raiz, "lib");
  mkdirSync(dir);
  for (const f of DA_LIB) cpSync(join(LIB, f), join(dir, f));
  const t = join(dir, "trava.mjs");
  writeFileSync(t, troca(readFileSync(t, "utf8"), de, para));
  return dir;
}

/** Corre `corpo` num `node` filho com `L` = a trava de `lib`; devolve o codigo, a saida e o `R(...)` que ele deu. */
export function filho(lib, corpo, env, timeout = 20000) {
  const prog =
    `import * as L from ${JSON.stringify(pathToFileURL(join(lib, "trava.mjs")).href)};\n` +
    `import { existsSync, lutimesSync, mkdirSync, readdirSync, readFileSync, renameSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from "fs";\nimport { join } from "path";\n` +
    `const D = process.env.${ENV_DIR};\nconst R = (o) => console.log("R=" + JSON.stringify(o));\n${corpo}`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", prog], { encoding: "utf8", env, timeout });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  const linha = out.split("\n").find((l) => l.startsWith("R="));
  return { code: r.status, out, r: linha ? JSON.parse(linha.slice(2)) : null };
}

/**
 * `esperaVez` num filho, com o `ps` injetado (`procs`; `"EU"` e o PID do filho) e `--sem-esperar` (uma espera errada
 * sai 4, nunca pendura). Devolve o modo, o codigo, a saida e se a trava ficou.
 */
export function vez(cx, lib, { procs = [], env = {}, semPs = false, argv = ["--sem-esperar"], livres = 0 } = {}) {
  const corpo =
    `const f = (x) => (x === "EU" ? process.pid : x);\n` +
    `const P = ${JSON.stringify(procs)}.map((p) => ({ pid: f(p.pid), ppid: f(p.ppid), args: p.args }));\n` +
    `const modo = await L.esperaVez("t", { argv: ${JSON.stringify(argv)}, ps: () => (${semPs} ? null : P), nucleosLivres: () => ${livres} });\nR({ modo });`;
  const r = filho(lib, corpo, envDe(cx, env));
  return { ...r, modo: r.r?.modo ?? null, ficou: existsSync(join(cx.trava, TRAVA.ficheiro)) };
}

/**
 * Um caso e os seus controlos. `afirma(cx, lib)` devolve os problemas; com cada mutante tem de devolver um que case
 * `re` — vermelho NA assercao dele, e nao por ter rebentado noutro sitio.
 */
export function comControlos(nome, afirma, mutantes = []) {
  registarResultado(`trava: ${nome}`, numaCaixa((cx) => afirma(cx, LIB)));
  for (const [quem, de, para, re] of mutantes) {
    const p = numaCaixa((cx) => afirma(cx, libMutada(cx, de, para)));
    registarResultado(`trava: controlo — ${quem}`, p.some((m) => re.test(m)) ? [] : [`o mutante nao reprovou na assercao (${re}): ${p.join(" | ") || "passou"}`]);
  }
}

/** Corre `fn(dono)` com um dono vivo, morto no fim. */
export function comDono(fn) {
  const d = donoVivo();
  try {
    return fn(d);
  } finally {
    d.mata();
  }
}

/** Copia `pastas` (relativas a `de`; as que nao existem saltam-se) para `para`, e muta `rel` la dentro (`trocaDe` null: a
 *  copia sem mutacao). Devolve o caminho de `rel` na copia. */
export function copiaMutada(de, para, pastas, rel, trocaDe, trocaPara) {
  for (const p of pastas) if (existsSync(join(de, p))) cpSync(join(de, p), join(para, p), { recursive: true });
  const f = join(para, rel);
  if (trocaDe !== null) writeFileSync(f, troca(readFileSync(f, "utf8"), trocaDe, trocaPara));
  return f;
}
