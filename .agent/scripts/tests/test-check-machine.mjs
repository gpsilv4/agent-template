#!/usr/bin/env node
/**
 * Testes NEGATIVOS do `check-machine.mjs` e da `lib/maquina.mjs` (#698) — {{PROJECT_NAME}}
 *
 * O que se afirma: cada razao (a carga, um processo pesado, uma porta) da o SEU codigo; a maquina livre da 0, e o
 * `CI` tambem; o proprio processo e os que o lancaram nao contam, nem uma shell que so menciona o comando; o comando de
 * um processo alheio (que pode levar um token) nunca se imprime; um `npm run test:e2e` com o check encadeado sai antes do "build";
 * e o `avisaSeOcupada()` avisa sem mudar o codigo de quem o chama.
 *
 * A maquina de quem corre isto tem outra carga e outros processos (outras suites em paralelo, o E2E de outro projeto).
 * Por isso cada caso que precisa de uma maquina LIVRE poe um `ps` FALSO a frente no `PATH` e um `MACHINE_MAX_LOAD`
 * alto: o codigo de producao nao ganha nenhuma porta de teste. Os casos que precisam de uma maquina OCUPADA usam o
 * que e verdade em qualquer maquina (`MACHINE_MAX_LOAD=0`; um processo lancado aqui; uma porta aberta aqui).
 *
 * Os CONTROLOS correm uma copia com UM sitio tirado, e o caso dele tem de mudar de resultado.
 *
 *   node .agent/scripts/tests/test-check-machine.mjs
 */
import { spawn, spawnSync } from "child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { SAIDA, ancestrais, cargaMax, lePs, pesados, veredicto } from "../lib/maquina.mjs";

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

/** Um `ps` falso numa pasta `bin/`: imprime `linhas` (o `$PPID` dele e o `check-machine` que o chamou). */
function psFalso(raiz, linhas, saida = 0) {
  const bin = join(raiz, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "ps"), `#!/bin/sh\n${linhas.map((l) => `echo "${l}"`).join("\n")}\nexit ${saida}\n`);
  chmodSync(join(bin, "ps"), 0o755);
  return bin;
}

/** O ambiente de quem corre isto, sem o `CI` (no CI esta definido, e o script saia logo 0) e com o que o caso der. */
function ambiente({ bin, max, ci } = {}) {
  const env = { ...process.env };
  delete env.CI;
  delete env.MACHINE_MAX_LOAD;
  if (bin !== undefined) env.PATH = `${bin}:${process.env.PATH}`;
  if (max !== undefined) env.MACHINE_MAX_LOAD = String(max);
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

const corre = (args, env, cli = CLI) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", env, timeout: 30000 });
const LIVRE = 1e6;

/** Uma copia do script e da lib com `de` trocado por `para` na lib (um sitio de cada vez). */
function copiaMutada(raiz, de, para) {
  const lib = readFileSync(LIB, "utf8");
  if (lib.split(de).length !== 2) throw new Error(`sitio nao unico na lib: ${de}`);
  mkdirSync(join(raiz, "copia/lib"), { recursive: true });
  cpSync(CLI, join(raiz, "copia/check-machine.mjs"));
  writeFileSync(join(raiz, "copia/lib/maquina.mjs"), lib.replace(de, para));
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
await caso("lib: cada pesado da lista e apanhado; o `vitest` sem `run` e vigia, com `run` nao", () => {
  const cmds = ["node /x/.bin/playwright test", "node /x/next build", "node /x/next-build", "node /x/vitest/vitest.mjs", "node /x/vitest/vitest.mjs run", "node .agent/scripts/mutation-sweep.mjs --diff", "node .agent/scripts/gravar-donos.mjs", "node .agent/scripts/simulate-upgrade.mjs", `node ${MARCA}guards.mjs`];
  const achados = pesados(lePs(cmds.map((c, i) => `${100 + i} 1 ${c}`).join("\n")), new Set());
  const vigias = achados.filter((a) => a.vigia).map((a) => a.pid);
  return [...espera(achados.length === cmds.length, `apanhou ${achados.length} de ${cmds.length}: ${achados.map((a) => a.tipo)}`), ...espera(vigias.join() === "103", `vigia: ${vigias}`)];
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
  const v = veredicto({ carga: 9, max: 5, achados: [{ pid: 1, tipo: "vitest", vigia: false, pasta: "/p", args: `vitest ${SEGREDO}` }], ocupadas: [3100] });
  const livre = veredicto({ carga: 1, max: 5, achados: [], ocupadas: [] });
  return [
    ...espera(v.codigo === SAIDA.carga && v.razoes.map((r) => r.codigo).join() === "3,4,5", JSON.stringify(v)),
    ...espera(!JSON.stringify(v).includes(SEGREDO), "o comando (com o token) foi para o texto"),
    ...espera(livre.codigo === SAIDA.livre && livre.razoes.length === 0, JSON.stringify(livre)),
  ];
});
await caso("lib: `MACHINE_MAX_LOAD` vazio e o defeito; um numero >= 0 vale; o resto e erro (`null`)", () => {
  const r = [undefined, "", "3.5", "0", "x", "-1"].map(cargaMax);
  return espera(JSON.stringify(r) === "[5,5,3.5,0,null,null]", JSON.stringify(r));
});

// --- O script ---

await caso("a carga acima do limite sai 3; o controlo, com o limite alto, sai 0 (a maquina livre)", () =>
  numaPasta((raiz) => {
    const bin = psFalso(raiz, []);
    const [cheia, livre] = [corre([], ambiente({ bin, max: 0 })), corre([], ambiente({ bin, max: LIVRE }))];
    return [
      ...espera(cheia.status === SAIDA.carga && /\[3\] carga de 1 min/.test(cheia.stdout), `carga: ${cheia.status} ${cheia.stdout}${cheia.stderr}`),
      ...espera(livre.status === SAIDA.livre && /OK {4}a maquina esta livre/.test(livre.stdout), `livre: ${livre.status} ${livre.stdout}${livre.stderr}`),
      ...espera(/REGISTO .*carga .*\(max 0\).*memoria livre/.test(cheia.stdout), `sem a linha de registo: ${cheia.stdout}`),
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
    const r = corre([], ambiente({ bin, max: 0, ci: true }));
    const naoCI = ["false", "0"].map((ci) => corre([], ambiente({ bin, max: 0, ci })).status);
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
      [[], { bin: psFalso(join(raiz, "x"), [], 1) }, /o `ps` nao correu/],
    ];
    const problemas = usos.flatMap(([args, env, msg]) => {
      const r = corre(args, ambiente({ bin, max: LIVRE, ...env }));
      return espera(r.status === SAIDA.uso && msg.test(r.stderr), `${args.join(" ") || JSON.stringify(env)}: ${r.status} ${r.stderr}`);
    });
    const ajuda = corre(["--help"], ambiente({ bin, max: 0 }));
    return [...problemas, ...espera(ajuda.status === SAIDA.livre && /^uso: /.test(ajuda.stdout) && /3 carga · 4 processo pesado · 5 porta ocupada/.test(ajuda.stdout), `--help: ${ajuda.status} ${ajuda.stdout}`)];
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
      const r = spawnSync("npm", ["run", "test:e2e", "--silent"], { cwd: proj, encoding: "utf8", env: ambiente({ bin, max }), timeout: 60000 });
      return { status: r.status, build: existsSync(join(proj, "build.txt")), saida: `${r.stdout}${r.stderr}` };
    };
    const [ocupada, livre] = [npm(0), npm(LIVRE)];
    return [
      ...espera(ocupada.status !== 0 && !ocupada.build, `ocupada: ${ocupada.status}, build ${ocupada.build}: ${ocupada.saida}`),
      ...espera(livre.status === 0 && livre.build, `livre: ${livre.status}, build ${livre.build}: ${livre.saida}`),
    ];
  }));

await caso("`avisaSeOcupada()` avisa e quem o chama segue com o seu codigo; livre ou com `CI`, calado", () =>
  numaPasta((raiz) => {
    const bin = psFalso(raiz, []);
    const comPesado = psFalso(join(raiz, "p"), [`4194303 1 node /x/.bin/playwright test ${SEGREDO}`]);
    const filho = `import { avisaSeOcupada } from ${JSON.stringify(LIB)}; avisaSeOcupada("teste"); console.log("SEGUIU");`;
    const r = (env) => spawnSync(process.execPath, ["--input-type=module", "-e", filho], { encoding: "utf8", env, timeout: 30000 });
    const [cheia, livre, ci] = [r(ambiente({ bin: comPesado, max: 0 })), r(ambiente({ bin, max: LIVRE })), r(ambiente({ bin, max: 0, ci: true }))];
    return [
      ...espera(cheia.status === 0 && /AVISO teste: a maquina nao esta livre/.test(cheia.stdout) && /SEGUIU/.test(cheia.stdout), `cheia: ${cheia.status} ${cheia.stdout}${cheia.stderr}`),
      // O aviso nao procura a pasta: diz o PID e nada sobre a pasta (nem "desconhecida"), e nunca o comando.
      ...espera(/playwright test — PID 4194303\n/.test(cheia.stdout) && !/pasta|token-falso/.test(cheia.stdout), `o aviso: ${cheia.stdout}`),
      ...espera(livre.status === 0 && !/AVISO/.test(livre.stdout), `livre: ${livre.stdout}`),
      ...espera(ci.status === 0 && !/AVISO/.test(ci.stdout), `CI: ${ci.stdout}`),
    ];
  }));

// --- Controlos: um sitio tirado, e o caso dele muda de resultado ---

const CONTROLOS = [
  ["sem a recusa da carga, a carga acima do limite sai 0", "if (carga >= max) razoes.push(", "if (false) razoes.push(", { max: 0 }, [], SAIDA.livre],
  ["sem a exclusao do proprio, o `check-machine` acusa-se a si mesmo", "excluir.has(p.pid) || soMenciona", "soMenciona", { max: LIVRE }, ["$PPID 1 node .agent/scripts/tests/test-x.mjs"], SAIDA.processo],
  ["sem o `soMenciona`, uma shell que so menciona o comando conta", "excluir.has(p.pid) || soMenciona(p.args)", "excluir.has(p.pid)", { max: LIVRE }, ["4194303 1 /bin/zsh -c npx playwright test"], SAIDA.processo],
  ["sem a recusa da porta, uma porta ocupada sai 0", "for (const p of ocupadas) razoes.push(", "for (const p of []) razoes.push(", { max: LIVRE, porta: true }, [], SAIDA.livre],
];
for (const [nome, de, para, { max, porta }, linhas, esperado] of CONTROLOS) {
  await caso(`controlo: ${nome}`, () =>
    numaPasta(async (raiz) => {
      const cli = copiaMutada(raiz, de, para);
      const bin = psFalso(raiz, linhas);
      const srv = porta ? await servidor() : null;
      try {
        const r = corre(srv ? ["--port", String(srv.porta)] : [], ambiente({ bin, max }), cli);
        return espera(r.status === esperado, `o mutante saiu ${r.status} (esperado ${esperado}): ${r.stdout}${r.stderr}`);
      } finally {
        await srv?.fecha();
      }
    }));
}

console.log("");
console.log(`  ${passed} passaram, ${falhas.length} falharam.`);
if (falhas.length) {
  console.log("\n  Um check-machine que diz 'livre' com a maquina ocupada (ou o contrario) e pior do que nenhum.\n");
  process.exit(1);
}
console.log("\n  Todos os testes do check-machine passaram.\n");
process.exit(0);
