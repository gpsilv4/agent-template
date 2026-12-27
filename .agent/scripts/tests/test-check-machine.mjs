#!/usr/bin/env node
/**
 * Testes NEGATIVOS do `check-machine.mjs` e da `lib/maquina.mjs` (#698) — {{PROJECT_NAME}}
 *
 * O que se afirma: cada razao (a carga, um processo pesado, uma porta) da o SEU codigo; a maquina livre da 0, e o
 * `CI` tambem; o proprio processo e os que o lancaram nao contam, nem uma shell que so menciona o comando; o comando de
 * um processo alheio (que pode levar um token) nunca se imprime; um `npm run test:e2e` com o check encadeado sai antes do "build";
 * e o dono vivo da trava (#648) conta como um processo pesado, uma vez so por PID. (O aviso depois de tomar a vez e a
 * espera vivem no `tests-trava.mjs`.)
 *
 * A trava de quem corre isto (uma varredura noutra sessao) nunca entra: o `ambiente()` aponta para uma pasta que nao
 * existe, e os casos da trava para uma pasta deles.
 *
 * A maquina de quem corre isto tem outra carga e outros processos (outras suites em paralelo, o E2E de outro projeto).
 * Por isso cada caso que precisa de uma maquina LIVRE poe um `ps` FALSO a frente no `PATH` e um `MACHINE_MAX_LOAD`
 * alto: o codigo de producao nao ganha nenhuma porta de teste. Os casos que precisam de uma maquina OCUPADA usam o
 * que e verdade em qualquer maquina (`MACHINE_MAX_LOAD=0` com `MACHINE_MIN_FREE_CORES=1000`, que nenhuma maquina tem
 * livres; um processo lancado aqui; uma porta aberta aqui). A carga SO do sistema e `MACHINE_MAX_LOAD=0` com
 * `MACHINE_MIN_FREE_CORES=0`: qualquer maquina tem 0 ou mais livres (#799).
 *
 * Os CONTROLOS correm uma copia com UM sitio tirado, e o caso dele tem de mudar de resultado.
 *
 *   node .agent/scripts/tests/test-check-machine.mjs
 */
import { spawn, spawnSync } from "child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { AMOSTRA_MS, SAIDA, ancestrais, cargaMax, lePs, minLivres, pesados, veredicto } from "../lib/maquina.mjs";
import { ENV_DIR, ENV_MARCA, TRAVA, arranqueDe } from "../lib/trava.mjs";
import { psFalso } from "./harness/ps-falso.mjs";

const SCRIPTS = join(import.meta.dirname, "..");
const CLI = join(SCRIPTS, "check-machine.mjs");
const LIB = join(SCRIPTS, "lib/maquina.mjs");
const MARCA = ".agent/scripts/tests/test-";
const SEGREDO = "--token-falso-698";

let passed = 0;
const falhas = [];
async function caso(nome, fn) {
  let p;
  try {
    p = (await fn()) ?? [];
  } catch (err) {
    p = [`rebentou: ${err instanceof Error ? err.message : String(err)}`];
  }
  if (p.length === 0) {
    passed++;
    console.log(`  PASS  ${nome}`);
  } else {
    falhas.push(nome);
    console.log(`  FAIL  ${nome}`);
    for (const m of p) console.log(`          ${m}`);
  }
}
const espera = (cond, msg) => (cond ? [] : [msg]);

/** Uma pasta temporaria, apagada no fim. */
async function numaPasta(fn) {
  const raiz = mkdtempSync(join(tmpdir(), "check-machine-test-"));
  try {
    return await fn(raiz);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}

/** Uma pasta da trava vazia (o `check-machine` so LE a trava): a de quem corre isto nunca entra. Apagada no fim. */
const SEM_TRAVA = mkdtempSync(join(tmpdir(), "check-machine-test-"));

/** O ambiente de quem corre isto, sem o `CI` (no CI esta definido, e o script saia logo 0) e com o que o caso der. */
function ambiente({ bin, max, min, ci, trava = SEM_TRAVA } = {}) {
  const env = { ...process.env, [ENV_DIR]: trava };
  delete env.CI;
  delete env[ENV_MARCA];
  delete env.MACHINE_MAX_LOAD;
  delete env.MACHINE_MIN_FREE_CORES;
  if (bin !== undefined) env.PATH = `${bin}:${process.env.PATH}`;
  if (max !== undefined) env.MACHINE_MAX_LOAD = String(max);
  if (min !== undefined) env.MACHINE_MIN_FREE_CORES = String(min);
  if (ci !== undefined) env.CI = ci === true ? "1" : ci;
  return env;
}

/**
 * Um servidor NOUTRO processo, numa porta que o sistema escolhe (a `0`): esta suite nao abre portas (Guard 19), e a
 * porta 0 nunca colide com outra corrida. Devolve a porta e como o fechar.
 */
async function servidor() {
  const codigo = "const s = require('net').createServer(); s.listen(0, '127.0.0.1', () => console.log(s.address().port));";
  const filho = spawn(process.execPath, ["-e", codigo], { stdio: ["ignore", "pipe", "ignore"] });
  const porta = await new Promise((resolve, reject) => {
    filho.stdout.once("data", (d) => resolve(Number(String(d).trim())));
    filho.once("exit", () => reject(new Error("o servidor saiu antes de abrir a porta")));
  });
  const fecha = () => new Promise((r) => (filho.exitCode !== null ? r() : (filho.once("exit", r), filho.kill("SIGKILL"))));
  return { porta, fecha };
}

const corre = (args, env, cli = CLI) => {
  const t0 = Date.now();
  return { ...spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", env, timeout: 30000 }), ms: Date.now() - t0 };
};
/**
 * MEDIU os nucleos? A amostra espera sempre `AMOSTRA_MS` (`Atomics.wait`), logo quem mede nunca acaba antes. So o limite
 * de baixo: uma maquina lenta nunca reprova o codigo certo. Sem isto, um "livres = todos" (nunca medir) passava, porque os
 * extremos da suite (0 e 1000) dao o mesmo resultado com ou sem a medicao.
 */
const mediu = (r) => r.ms >= AMOSTRA_MS;
const LIVRE = 1e6;
/** O minimo de nucleos livres que nenhuma maquina tem: com `MACHINE_MAX_LOAD=0`, a maquina OCUPADA em qualquer uma. */
const OCUPADO = 1000;

/**
 * Uma copia do script e das libs que ele importa, com `de` trocado por `para` num sitio so: na lib (por defeito) ou no
 * proprio script (`noScript`).
 */
function copiaMutada(raiz, de, para, noScript = false) {
  const alvo = noScript ? CLI : LIB;
  const texto = readFileSync(alvo, "utf8");
  if (texto.split(de).length !== 2) throw new Error(`sitio nao unico em ${alvo}: ${de}`);
  mkdirSync(join(raiz, "copia/lib"), { recursive: true });
  cpSync(CLI, join(raiz, "copia/check-machine.mjs"));
  for (const f of ["maquina.mjs", "suites-em-paralelo.mjs", "eh-main.mjs", "trava.mjs", "tmp-limpo.mjs"]) cpSync(join(SCRIPTS, "lib", f), join(raiz, "copia/lib", f));
  writeFileSync(noScript ? join(raiz, "copia/check-machine.mjs") : join(raiz, "copia/lib/maquina.mjs"), texto.replace(de, para));
  return join(raiz, "copia/check-machine.mjs");
}

console.log("\n=== Testes do check-machine (#698) ===\n");

// --- A lib, sem processos ---

await caso("lib: o `ps` le-se por linha, e uma linha sem a forma ignora-se", () => {
  const p = lePs("  10   1 node a.mjs\nlixo\n 11 10 /bin/zsh -c x y\n");
  return espera(p.length === 2 && p[0].pid === 10 && p[1].ppid === 10 && p[1].args === "/bin/zsh -c x y", JSON.stringify(p));
});
await caso("lib: os ancestrais seguem o `ppid` ate ao fim, e um ciclo nao prende o laco", () => {
  const p = lePs("1 0 init\n5 1 a\n7 5 b\n9 9 ciclo\n");
  const [a, c] = [ancestrais(p, 7), ancestrais(p, 9)];
  // O `0` e o `ppid` do `init`: nao e um processo, e exclui-lo nao muda nada.
  return espera([...a].sort().join() === "0,1,5,7" && [...c].join() === "9", `${[...a]} | ${[...c]}`);
});
await caso("lib: cada pesado da lista e apanhado; vigia: o `vitest` sem `run` e o `playwright test --ui|--debug`; externos: os 4 que nao tomam a trava", () => {
  const cmds = ["node /x/.bin/playwright test", "node /x/next build", "node /x/next-build", "node /x/vitest/vitest.mjs", "node /x/vitest/vitest.mjs run", "node .agent/scripts/mutation-sweep.mjs --diff", "node .agent/scripts/gravar-donos.mjs", "node .agent/scripts/simulate-upgrade.mjs", `node ${MARCA}guards.mjs`, "node /x/.bin/playwright test --ui", "node /x/.bin/playwright test e2e/a.spec.ts --debug", "node /x/.bin/playwright test --uix"];
  // E o que NAO e pesado: o servidor de longa vida das extensoes de editor (#648: esperar por ele era para sempre).
  const nao = pesados(lePs("200 1 node /x/.bin/playwright test-server\n201 1 node /x/.bin/playwright test_x"), new Set());
  const achados = pesados(lePs(cmds.map((c, i) => `${100 + i} 1 ${c}`).join("\n")), new Set());
  const vigias = achados.filter((a) => a.vigia).map((a) => a.pid);
  const ext = achados.filter((a) => a.externo).map((a) => a.pid);
  return [
    ...espera(achados.length === cmds.length, `apanhou ${achados.length} de ${cmds.length}: ${achados.map((a) => a.tipo)}`),
    ...espera(vigias.join() === "103,109,110", `vigia: ${vigias}`),
    ...espera(ext.join() === "100,101,102,103,104,109,110,111", `externos: ${ext}`),
    ...espera(nao.length === 0, `test-server: ${nao.map((a) => a.pid)}`),
  ];
});
await caso("lib: uma shell ou um `grep` que so MENCIONAM o comando nao contam; o excluido tambem nao", () => {
  const p = lePs("20 1 /bin/zsh -c npx playwright test\n21 1 grep -E vitest|simulate-\n22 1 -bash -c next build\n23 1 node /x/vitest/vitest.mjs run\n");
  const a = pesados(p, new Set([23]));
  return espera(a.length === 0, `contou: ${a.map((x) => `${x.pid} ${x.tipo}`)}`);
});
await caso("lib: o `vitest` e so o binario — nao um `vitest.config.ts` num editor, nem os workers; o `npx vitest` conta", () => {
  const p = lePs("30 1 nvim vitest.config.ts\n31 1 node /x/vitest/dist/workers/forks.js\n32 1 node /x/ext/vitest.explorer/out/worker.js\n33 1 npm exec vitest\n");
  const a = pesados(p, new Set());
  return espera(a.map((x) => x.pid).join() === "33" && a[0].vigia, `contou: ${a.map((x) => `${x.pid} ${x.tipo} vigia=${x.vigia}`)}`);
});
await caso("lib: com varias razoes sai o codigo mais baixo, todas ditas; o comando do processo nunca", () => {
  const v = veredicto({ carga: 9, max: 5, livres: 1, min: 5, nucleos: 10, achados: [{ pid: 1, tipo: "vitest", vigia: false, pasta: "/p", args: `vitest ${SEGREDO}` }], ocupadas: [3100] });
  const livre = veredicto({ carga: 1, max: 5, livres: 1, min: 5, nucleos: 10, achados: [], ocupadas: [] });
  return [
    ...espera(v.codigo === SAIDA.carga && v.razoes.map((r) => r.codigo).join() === "3,4,5", JSON.stringify(v)),
    ...espera(!JSON.stringify(v).includes(SEGREDO), "o comando (com o token) foi para o texto"),
    ...espera(livre.codigo === SAIDA.livre && livre.razoes.length === 0 && livre.notas.length === 0, JSON.stringify(livre)),
  ];
});
// Os numeros medidos (#799): o derivado a 24 dez (carga 44, 72% de 10 livres), e esta maquina a 25 dez (6,33 com 9 livres).
await caso("lib: a carga so conta com o CPU ocupado — os numeros medidos, e a fronteira do minimo", () => {
  const v = (carga, livres, achados = []) => veredicto({ carga, max: 5, livres, min: 5, nucleos: 10, achados, ocupadas: [] });
  const pesado = [{ pid: 7, tipo: "playwright test", vigia: false, pasta: "/p" }];
  const casos = [
    ["carga 44, 7 livres, nenhum pesado", v(44, 7), SAIDA.livre, 1],
    ["carga 44, 1 livre", v(44, 1), SAIDA.carga, 0],
    ["carga 2, um pesado", v(2, 10, pesado), SAIDA.processo, 0],
    ["carga 6,33, 9 livres (hoje)", v(6.33, 9), SAIDA.livre, 1],
    ["5 livres com o minimo 5", v(44, 5), SAIDA.livre, 1],
    ["4 livres com o minimo 5", v(44, 4), SAIDA.carga, 0],
    ["carga 44, 7 livres e um pesado: sai 4, e a nota diz-se na mesma", v(44, 7, pesado), SAIDA.processo, 1],
  ];
  const problemas = casos.flatMap(([nome, r, codigo, notas]) => espera(r.codigo === codigo && r.notas.length === notas, `${nome}: ${JSON.stringify(r)}`));
  const nota = v(44, 7).notas[0] ?? "";
  const razao = v(44, 1).razoes[0]?.texto ?? "";
  return [
    ...problemas,
    ...espera(/carga de 1 min 44\.00 >= 5 .*mas 7 de 10 nucleos livres \(>= 5\): e carga do sistema/.test(nota), `a nota: ${nota}`),
    ...espera(/carga de 1 min 44\.00 >= 5 .*e so 1 de 10 nucleos livres \(< 5, MACHINE_MIN_FREE_CORES\)/.test(razao), `a razao: ${razao}`),
  ];
});
await caso("lib: `MACHINE_MIN_FREE_CORES` vazio e metade dos nucleos; um numero >= 0 vale; o resto e erro (`null`)", () => {
  const r = [undefined, "", "0", "2.5", "x", "-1"].map((x) => minLivres(x, 10));
  return espera(JSON.stringify(r) === "[5,5,0,2.5,null,null]", JSON.stringify(r));
});
await caso("lib: `MACHINE_MAX_LOAD` vazio e o defeito; um numero >= 0 vale; o resto e erro (`null`)", () => {
  const r = [undefined, "", "3.5", "0", "x", "-1"].map(cargaMax);
  return espera(JSON.stringify(r) === "[5,5,3.5,0,null,null]", JSON.stringify(r));
});

// --- O script ---

await caso("a carga acima do limite com o CPU ocupado sai 3; so do sistema sai 0 com a NOTE; o limite alto sai 0 sem ela", () =>
  numaPasta((raiz) => {
    const bin = psFalso(raiz, []);
    const [cheia, sistema, livre] = [corre([], ambiente({ bin, max: 0, min: OCUPADO })), corre([], ambiente({ bin, max: 0, min: 0 })), corre([], ambiente({ bin, max: LIVRE }))];
    return [
      ...espera(cheia.status === SAIDA.carga && /\[3\] carga de 1 min .*e so \d+ de \d+ nucleos livres \(< 1000/.test(cheia.stdout), `carga: ${cheia.status} ${cheia.stdout}${cheia.stderr}`),
      ...espera(sistema.status === SAIDA.livre && /NOTE {2}carga de 1 min .*nucleos livres \(>= 0\): e carga do sistema/.test(sistema.stdout) && /OK {4}a maquina esta livre/.test(sistema.stdout), `sistema: ${sistema.status} ${sistema.stdout}${sistema.stderr}`),
      ...espera(livre.status === SAIDA.livre && /OK {4}a maquina esta livre/.test(livre.stdout) && !/NOTE/.test(livre.stdout), `livre: ${livre.status} ${livre.stdout}${livre.stderr}`),
      ...espera(/REGISTO .*carga .*\(max 0\).*memoria livre .* \d+\/\d+ nucleos livres \(min 1000\) · 0 processo/.test(cheia.stdout), `sem a linha de registo: ${cheia.stdout}`),
      ...espera([cheia, sistema, livre].every(mediu), `nao mediu os nucleos (a amostra e de ${AMOSTRA_MS} ms): ${[cheia, sistema, livre].map((r) => r.ms)} ms`),
    ];
  }));

await caso("um processo pesado REAL de outra pasta sai 4, com o PID e a pasta, e sem o comando", () =>
  numaPasta(async (raiz) => {
    const filho = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)", `${MARCA}de-outro-projeto.mjs`, SEGREDO], { cwd: raiz, stdio: "ignore" });
    try {
      await new Promise((r) => setTimeout(r, 300));
      const r = corre([], ambiente({ max: LIVRE }));
      return [
        ...espera(r.status === SAIDA.processo, `saiu ${r.status}: ${r.stdout}${r.stderr}`),
        ...espera(r.stdout.includes(`PID ${filho.pid}, pasta ${realpathSync(raiz)}`), `sem o PID ${filho.pid} e a pasta ${realpathSync(raiz)}: ${r.stdout}`),
        ...espera(!r.stdout.includes(SEGREDO), "imprimiu o comando de um processo alheio (o token)"),
      ];
    } finally {
      filho.kill("SIGKILL");
    }
  }));

await caso("o proprio `check-machine` nao conta, nem quem o lancou (esta suite); o controlo, outro PID, conta", () =>
  numaPasta((raiz) => {
    const proprio = corre([], ambiente({ bin: psFalso(join(raiz, "a"), [`$PPID 1 node ${MARCA}x.mjs`]), max: LIVRE }));
    const outro = corre([], ambiente({ bin: psFalso(join(raiz, "b"), [`4194303 1 node ${MARCA}x.mjs`]), max: LIVRE }));
    const real = corre([], ambiente({ max: LIVRE }));
    return [
      ...espera(proprio.status === SAIDA.livre, `o proprio contou: ${proprio.status} ${proprio.stdout}`),
      ...espera(outro.status === SAIDA.processo && /PID 4194303, pasta desconhecida/.test(outro.stdout), `outro: ${outro.status} ${outro.stdout}`),
      ...espera(!real.stdout.includes(`PID ${process.pid},`), `esta suite (PID ${process.pid}) contou: ${real.stdout}`),
    ];
  }));

await caso("uma shell que so menciona o comando nao conta (sai 0); o mesmo comando num `node` conta (4)", () =>
  numaPasta((raiz) => {
    const shell = corre([], ambiente({ bin: psFalso(join(raiz, "a"), ["4194303 1 /bin/zsh -c npx playwright test"]), max: LIVRE }));
    const node = corre([], ambiente({ bin: psFalso(join(raiz, "b"), ["4194303 1 node /x/.bin/playwright test"]), max: LIVRE }));
    return [...espera(shell.status === SAIDA.livre, `a shell contou: ${shell.status} ${shell.stdout}`), ...espera(node.status === SAIDA.processo, `o node nao contou: ${node.status} ${node.stdout}`)];
  }));

await caso("uma porta ocupada sai 5 (com `--port` repetido, so ela e dita); o controlo, a mesma porta fechada, sai 0", () =>
  numaPasta(async (raiz) => {
    const bin = psFalso(raiz, []);
    const [a, b] = [await servidor(), await servidor()];
    await b.fecha();
    const aberta = corre(["--port", String(b.porta), `--port=${a.porta}`], ambiente({ bin, max: LIVRE }));
    await a.fecha();
    const fechada = corre([`--port=${a.porta}`], ambiente({ bin, max: LIVRE }));
    return [
      ...espera(aberta.status === SAIDA.porta && aberta.stdout.includes(`porta ${a.porta} ocupada`) && !aberta.stdout.includes(`porta ${b.porta} ocupada`), `aberta: ${aberta.status} ${aberta.stdout}`),
      ...espera(fechada.status === SAIDA.livre, `fechada: ${fechada.status} ${fechada.stdout}`),
    ];
  }));

await caso("com `CI` definido sai 0 com uma nota, mesmo com a carga acima do limite; `CI=false` e `CI=0` verificam", () =>
  numaPasta((raiz) => {
    const bin = psFalso(raiz, []);
    const r = corre([], ambiente({ bin, max: 0, min: OCUPADO, ci: true }));
    const naoCI = ["false", "0"].map((ci) => corre([], ambiente({ bin, max: 0, min: OCUPADO, ci })).status);
    return [
      ...espera(r.status === SAIDA.livre && /NOTE {2}check-machine: `CI` definido/.test(r.stdout), `${r.status} ${r.stdout}`),
      ...espera(naoCI.every((s) => s === SAIDA.carga), `CI=false/0 saltaram a verificacao: ${naoCI}`),
    ];
  }));

await caso("um uso errado sai 2 sem verificar nada, cada um pela sua mensagem; `--help` sai 0 com os codigos", () =>
  numaPasta((raiz) => {
    const bin = psFalso(raiz, []);
    const usos = [
      [["--xpto"], {}, /argumento desconhecido: --xpto/],
      [["--port", "abc"], {}, /--port abc nao e uma porta/],
      [["--port"], {}, /--port \(sem valor\) nao e uma porta/],
      [["--port=70000"], {}, /--port 70000 nao e uma porta/],
      [[], { max: "muito" }, /MACHINE_MAX_LOAD=muito nao e um numero/],
      [[], { min: "muito" }, /MACHINE_MIN_FREE_CORES=muito nao e um numero/],
      [[], { bin: psFalso(join(raiz, "x"), [], 1) }, /o `ps` nao correu/],
    ];
    const problemas = usos.flatMap(([args, env, msg]) => {
      const r = corre(args, ambiente({ bin, max: LIVRE, ...env }));
      return espera(r.status === SAIDA.uso && msg.test(r.stderr), `${args.join(" ") || JSON.stringify(env)}: ${r.status} ${r.stderr}`);
    });
    const ajuda = corre(["--help"], ambiente({ bin, max: 0 }));
    return [...problemas, ...espera(ajuda.status === SAIDA.livre && /^uso: /.test(ajuda.stdout) && /3 carga com o CPU ocupado · 4 processo pesado · 5 porta ocupada/.test(ajuda.stdout), `--help: ${ajuda.status} ${ajuda.stdout}`)];
  }));

await caso("`npm run test:e2e` com o check encadeado: a maquina ocupada sai antes do build; o controlo, livre, faz o build", () =>
  numaPasta((raiz) => {
    const bin = psFalso(raiz, []);
    const proj = join(raiz, "proj");
    mkdirSync(proj);
    const build = "require('fs').writeFileSync('build.txt', 'x')";
    writeFileSync(join(proj, "package.json"), JSON.stringify({ name: "p", private: true, scripts: { "test:e2e": `node ${JSON.stringify(CLI)} && node -e ${JSON.stringify(build)}` } }));
    const npm = (max) => {
      rmSync(join(proj, "build.txt"), { force: true });
      const r = spawnSync("npm", ["run", "test:e2e", "--silent"], { cwd: proj, encoding: "utf8", env: ambiente({ bin, max, min: OCUPADO }), timeout: 60000 });
      return { status: r.status, build: existsSync(join(proj, "build.txt")), saida: `${r.stdout}${r.stderr}` };
    };
    const [ocupada, livre] = [npm(0), npm(LIVRE)];
    return [
      ...espera(ocupada.status !== 0 && !ocupada.build, `ocupada: ${ocupada.status}, build ${ocupada.build}: ${ocupada.saida}`),
      ...espera(livre.status === 0 && livre.build, `livre: ${livre.status}, build ${livre.build}: ${livre.saida}`),
    ];
  }));

// --- A trava (#648): o dono vivo conta como um processo pesado ---

/** Um dono vivo da trava: um `sleep` (nunca casa `PESADOS`), e o JSON com a hora de arranque verdadeira. */
async function comDono(raiz, fn) {
  const dono = spawn("sleep", ["60"], { stdio: "ignore" });
  try {
    await new Promise((r) => setTimeout(r, 100));
    const trava = join(raiz, "trava");
    mkdirSync(trava);
    writeFileSync(join(trava, TRAVA.ficheiro), JSON.stringify({ v: 1, pid: dono.pid, arranque: arranqueDe(dono.pid), tipo: "mutation-sweep", pasta: "/outra/pasta", desde: new Date().toISOString() }));
    return await fn(trava, dono.pid);
  } finally {
    // Esperar pelo `exit`: antes dele o `sleep` e um zombie, e um zombie responde ao `kill(pid, 0)` como vivo.
    await new Promise((r) => (dono.exitCode !== null || dono.signalCode !== null ? r() : (dono.once("exit", r), dono.kill("SIGKILL"))));
  }
}
const linhasDoPid = (saida, pid) => saida.split("\n").filter((l) => l.includes(`PID ${pid},`)).length;

await caso("a trava de um dono vivo sai 4 com `trava de <tipo> — PID`, mesmo sem nenhum pesado no `ps`; morto, livre", () =>
  numaPasta(async (raiz) => {
    const bin = psFalso(raiz, []);
    const vivo = await comDono(raiz, (trava, pid) => ({ r: corre([], ambiente({ bin, max: LIVRE, trava })), pid }));
    const morto = corre([], ambiente({ bin, max: LIVRE, trava: join(raiz, "trava") }));
    return [
      ...espera(vivo.r.status === SAIDA.processo && new RegExp(`trava de mutation-sweep — PID ${vivo.pid}, pasta /outra/pasta`).test(vivo.r.stdout), `vivo: ${vivo.r.status} ${vivo.r.stdout}${vivo.r.stderr}`),
      ...espera(morto.status === SAIDA.livre, `morto: ${morto.status} ${morto.stdout}${morto.stderr}`),
    ];
  }));

await caso("o dono da trava que o `ps` ja lista como pesado diz-se UMA vez", () =>
  numaPasta((raiz) =>
    comDono(raiz, (trava, pid) => {
      const r = corre([], ambiente({ bin: psFalso(raiz, [`${pid} 1 node .agent/scripts/mutation-sweep.mjs`]), max: LIVRE, trava }));
      return espera(r.status === SAIDA.processo && linhasDoPid(r.stdout, pid) === 1, `${r.status}, ${linhasDoPid(r.stdout, pid)} linha(s) com o PID ${pid}: ${r.stdout}`);
    })));

// --- Controlos: um sitio tirado, e o caso dele muda de resultado ---

const CONTROLOS = [
  ["sem a recusa da carga, a carga acima do limite com o CPU ocupado sai 0", "if (cpuOcupado(livres, min)) razoes.push(", "if (false) razoes.push(", { max: 0, min: OCUPADO }, [], SAIDA.livre],
  // O controlo pedido no #799: sem a condicao dos nucleos, a carga so do sistema volta a parar um E2E.
  ["sem a condicao dos nucleos, a carga so do sistema sai 3", "if (cpuOcupado(livres, min))", "if (true)", { max: 0, min: 0 }, [], SAIDA.carga],
  ["sem a exclusao do proprio, o `check-machine` acusa-se a si mesmo", "excluir.has(p.pid) || soMenciona", "soMenciona", { max: LIVRE }, ["$PPID 1 node .agent/scripts/tests/test-x.mjs"], SAIDA.processo],
  ["sem o `soMenciona`, uma shell que so menciona o comando conta", "excluir.has(p.pid) || soMenciona(p.args)", "excluir.has(p.pid)", { max: LIVRE }, ["4194303 1 /bin/zsh -c npx playwright test"], SAIDA.processo],
  ["sem a recusa da porta, uma porta ocupada sai 0", "for (const p of ocupadas) razoes.push(", "for (const p of []) razoes.push(", { max: LIVRE, porta: true }, [], SAIDA.livre],
];
for (const [nome, de, para, { max, min, porta }, linhas, esperado] of CONTROLOS) {
  await caso(`controlo: ${nome}`, () =>
    numaPasta(async (raiz) => {
      const cli = copiaMutada(raiz, de, para);
      const bin = psFalso(raiz, linhas);
      const srv = porta ? await servidor() : null;
      try {
        const r = corre(srv ? ["--port", String(srv.porta)] : [], ambiente({ bin, max, min }), cli);
        return espera(r.status === esperado, `o mutante saiu ${r.status} (esperado ${esperado}): ${r.stdout}${r.stderr}`);
      } finally {
        await srv?.fecha();
      }
    }));
}

// Os dois sitios da trava estao no script: o mutante e uma copia dele.
await caso("controlo: sem a leitura da trava, o dono vivo (que nao casa `PESADOS`) sai livre", () =>
  numaPasta((raiz) =>
    comDono(raiz, (trava) => {
      const cli = copiaMutada(raiz, "const dono = donoAtivo(procs, process.pid);", "const dono = null;", true);
      const r = corre([], ambiente({ bin: psFalso(raiz, []), max: LIVRE, trava }), cli);
      return espera(r.status === SAIDA.livre, `o mutante saiu ${r.status} (esperado ${SAIDA.livre}): ${r.stdout}${r.stderr}`);
    })));
await caso("controlo: sem a deduplicacao, o dono que o `ps` ja lista diz-se duas vezes", () =>
  numaPasta((raiz) =>
    comDono(raiz, (trava, pid) => {
      const cli = copiaMutada(raiz, "dono !== null && !achados.some((a) => a.pid === dono.pid)", "dono !== null", true);
      const r = corre([], ambiente({ bin: psFalso(raiz, [`${pid} 1 node .agent/scripts/mutation-sweep.mjs`]), max: LIVRE, trava }), cli);
      return espera(linhasDoPid(r.stdout, pid) === 2, `o mutante deu ${linhasDoPid(r.stdout, pid)} linha(s) (esperado 2): ${r.stdout}${r.stderr}`);
    })));

rmSync(SEM_TRAVA, { recursive: true, force: true });
console.log("");
console.log(`  ${passed} passaram, ${falhas.length} falharam.`);
if (falhas.length) {
  console.log("\n  Um check-machine que diz 'livre' com a maquina ocupada (ou o contrario) e pior do que nenhum.\n");
  process.exit(1);
}
console.log("\n  Todos os testes do check-machine passaram.\n");
process.exit(0);
