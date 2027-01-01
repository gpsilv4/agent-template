/**
 * A bateria dos simuladores em paralelo (#720): as opcoes do `correTodas` (`lib/suites-em-paralelo.mjs`) que os
 * simuladores usam. Os casos do `correBateria` (`lib/medida-upgrade.mjs`) vivem no `tests-medida-bateria.mjs`, da suite
 * do upgrade — a dona desse alvo nos pares (com duas suites, o `--skips` exigia as `note()` dele as duas).
 *
 * NAO e um entry point: o `test-guards.mjs` descobre este modulo e chama `registar()`.
 *
 * O que tem de ser verdade para o paralelo nao custar validacao: a suite corre na copia (`cwd`), e nao na pasta de quem
 * chama; no grupo de processos de quem chama (`separado: false`), para um Ctrl-C lhe chegar como chegava ao
 * `execFileSync`; sem o bloco de saida de cada uma (`blocos: false`), mas com a linha de progresso; o tecto de saida
 * na soma dos dois canais; e o `codigoDe`/`saidaDe`. Cada caso corre num processo a parte: o `registarResultado` e sincrono, e uma promessa passava sempre.
 */
import { pathToFileURL } from "url";
import { execFileSync } from "child_process";
import { mkdtempSync, mkdirSync, writeFileSync, realpathSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { registarResultado, ROOT } from "./harness/test-harness.mjs";
import { codigoDe, opcoesDaBateria, saidaDe, TECTO_SAIDA } from "../lib/suites-em-paralelo.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error(
    "tests-bateria-paralela.mjs nao e um entry point: nao corre testes por si.\n" +
      "Correr `node .agent/scripts/tests/test-guards.mjs`."
  );
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

const RUNNER = pathToFileURL(join(ROOT, ".agent/scripts/lib/suites-em-paralelo.mjs")).href;

/** Corre `prog` (um modulo, como texto) num processo a parte, em `cwd`; devolve o que ele imprimiu. */
const programa = (prog, cwd) => execFileSync(process.execPath, ["--input-type=module", "-e", prog], { cwd, encoding: "utf8", env: { ...process.env, GITHUB_ACTIONS: "" } });

/** O grupo de processos de um PID (o `ps` do macOS e o do Linux aceitam os dois). */
const PGID = `async (pid) => (await import("child_process")).execFileSync("ps", ["-o", "pgid=", "-p", String(pid)], { encoding: "utf8" }).trim()`;

export function registar() {
  const caixa = realpathSync(mkdtempSync(join(tmpdir(), "bateria-test-")));
  try {
    const copia = join(caixa, "copia");
    mkdirSync(copia);
    const script = (nome, corpo) => writeFileSync(join(copia, nome), corpo);
    script("onde.mjs", "console.log('CWD=' + process.cwd());\n");
    script("grupo.mjs", `const pgid = ${PGID};\nconsole.log('PGID=' + await pgid(process.pid));\n`);
    script("fala.mjs", "console.log('a saida da suite');\n");

    // `cwd`: a suite corre na copia. O controlo e sem a opcao: corre na pasta de quem chama (a caixa).
    const onde = (opcoes) => programa(`import { correTodas } from ${JSON.stringify(RUNNER)};\nconst [r] = await correTodas([[process.execPath, ${JSON.stringify(join(copia, "onde.mjs"))}]], 1, () => {}${opcoes});\nconsole.log(r.saida.trim());\n`, caixa).trim();
    registarResultado("bateria paralela: com `cwd`, a suite corre na copia; sem ele, na pasta de quem chama (o controlo)", [
      ...(onde(`, { cwd: ${JSON.stringify(copia)} }`) === `CWD=${copia}` ? [] : [`com cwd: ${onde(`, { cwd: ${JSON.stringify(copia)} }`)}`]),
      ...(onde("") === `CWD=${caixa}` ? [] : [`sem cwd: ${onde("")}`]),
    ]);

    // `separado: false`: a suite fica no grupo de quem chama (um Ctrl-C chega-lhe). O controlo e o defeito: grupo proprio.
    const grupos = (opcoes) => programa(`import { correTodas } from ${JSON.stringify(RUNNER)};\nconst pgid = ${PGID};\nconst [r] = await correTodas([[process.execPath, ${JSON.stringify(join(copia, "grupo.mjs"))}]], 1, () => {}${opcoes});\nconsole.log(JSON.stringify([await pgid(process.pid), r.saida.trim().replace("PGID=", "")]));\n`, caixa);
    const [paiJunto, filhoJunto] = JSON.parse(grupos(", { separado: false }"));
    const [paiSeparado, filhoSeparado] = JSON.parse(grupos(""));
    registarResultado("bateria paralela: com `separado: false`, a suite fica no grupo de quem chama; por omissao, num grupo proprio (o controlo)", [
      ...(paiJunto !== "" && paiJunto === filhoJunto ? [] : [`separado: false — pai ${paiJunto}, filho ${filhoJunto}`]),
      ...(paiSeparado !== filhoSeparado ? [] : [`por omissao — pai e filho no mesmo grupo (${paiSeparado})`]),
    ]);

    // `blocos: false`: so a linha de progresso, sem a saida da suite. O controlo e o defeito: a saida sai.
    const escrito = (opcoes) => programa(`import { correTodas } from ${JSON.stringify(RUNNER)};\nlet t = "";\nawait correTodas([[process.execPath, ${JSON.stringify(join(copia, "fala.mjs"))}]], 1, (l) => (t += l)${opcoes});\nconsole.log(t);\n`, caixa);
    const semBlocos = escrito(", { blocos: false }");
    const comBlocos = escrito("");
    registarResultado("bateria paralela: com `blocos: false`, sai a linha de progresso e nao a saida da suite; por omissao, as duas (o controlo)", [
      ...(/\[1\/1\] .*fala\.mjs passou/.test(semBlocos) ? [] : [`sem a linha de progresso: ${JSON.stringify(semBlocos)}`]),
      ...(!semBlocos.includes("a saida da suite") ? [] : ["blocos: false deixou sair a saida da suite"]),
      ...(comBlocos.includes("a saida da suite") ? [] : ["por omissao, a saida da suite devia sair"]),
    ]);

    // O nome no progresso: com `cwd`, o comando sem o `node` e sem a pasta da copia (o `--skips` sozinho nao dizia qual).
    // O controlo e sem `cwd`: so o ultimo argumento, como no `Guard Suites`.
    const nome = (opcoes) => programa(`import { correTodas } from ${JSON.stringify(RUNNER)};\nlet t = "";\nawait correTodas([[process.execPath, ${JSON.stringify(join(copia, "fala.mjs"))}, "--x"]], 1, (l) => (t += l), { blocos: false${opcoes} });\nconsole.log(t);\n`, caixa);
    registarResultado("bateria paralela: com `cwd`, o progresso nomeia o comando relativo a copia; sem ele, o ultimo argumento (o controlo)", [
      ...(nome(`, cwd: ${JSON.stringify(copia)}`).includes("[1/1] fala.mjs --x passou") ? [] : [`com cwd: ${nome(`, cwd: ${JSON.stringify(copia)}`).trim()}`]),
      ...(nome("").includes("[1/1] --x passou") ? [] : [`sem cwd: ${nome("").trim()}`]),
    ]);

    // O tecto de saida (o `maxBuffer` do `execFileSync`, 1 MiB por canal): acima dele a suite morre e REPROVA, mesmo com
    // exit 0. O controlo e sem `maxSaida` (o `Guard Suites`): passa.
    script("enorme.mjs", "process.stdout.write('x'.repeat(2 * 1024 * 1024));\n");
    const tecto = (opcoes) => JSON.parse(programa(`import { correTodas, codigoDe } from ${JSON.stringify(RUNNER)};\nconst [r] = await correTodas([[process.execPath, ${JSON.stringify(join(copia, "enorme.mjs"))}]], 1, () => {}${opcoes});\nconsole.log(JSON.stringify([codigoDe(r), r.stderr.slice(-120)]));\n`, caixa).trim());
    const [comTecto, porque] = tecto(", { maxSaida: 1024 * 1024 }");
    const [semTecto] = tecto("");
    // E sobre a SOMA dos dois canais, como o `execFileSync` (medido): 600 KB em cada um reprova; 900 KB so num passa.
    script("dois-canais.mjs", "process.stdout.write('x'.repeat(600 * 1024));\nprocess.stderr.write('y'.repeat(600 * 1024));\n");
    script("um-canal.mjs", "process.stdout.write('x'.repeat(900 * 1024));\n");
    const soma = (f) => JSON.parse(programa(`import { correTodas, codigoDe } from ${JSON.stringify(RUNNER)};\nconst [r] = await correTodas([[process.execPath, ${JSON.stringify(join(copia, f))}]], 1, () => {}, { maxSaida: 1024 * 1024 });\nconsole.log(codigoDe(r));\n`, caixa).trim());
    registarResultado("bateria paralela: acima do tecto de saida a suite reprova e diz porque, e o tecto e sobre a soma dos dois canais; sem o tecto, passa (o controlo)", [
      ...(comTecto === 1 && porque.includes("saida acima de 1048576 bytes") ? [] : [`com o tecto: exit ${comTecto}, ${JSON.stringify(porque)}`]),
      ...(semTecto === 0 ? [] : [`sem o tecto: exit ${semTecto}`]),
      ...(soma("dois-canais.mjs") === 1 ? [] : ["600 KB em cada canal devia reprovar (o execFileSync soma os dois)"]),
      ...(soma("um-canal.mjs") === 0 ? [] : ["900 KB so num canal devia passar"]),
    ]);

    // O exit e a saida que o `execFileSync` dava (o `codigoDe` e o `saidaDe`, dos dois simuladores).
    const r = (codigo, sinal = null) => ({ codigo, sinal, stdout: "O", stderr: "E" });
    registarResultado("bateria paralela: codigoDe e saidaDe dao o que o execFileSync dava — sinal e arranque falhado sao 1; o stderr so numa reprovacao", [
      ...[[r(0), 0], [r(3), 3], [r(-1, "SIGKILL"), 1], [r(-1), 1]].filter(([x, e]) => codigoDe(x) !== e).map(([x, e]) => `codigoDe(${JSON.stringify(x)}) devia ser ${e}, deu ${codigoDe(x)}`),
      ...[[r(0), "O"], [r(2), "OE"], [r(-1, "SIGTERM"), "OE"]].filter(([x, e]) => saidaDe(x) !== e).map(([x, e]) => `saidaDe(${JSON.stringify(x)}) devia ser ${e}, deu ${saidaDe(x)}`),
    ]);

    // As opcoes que os DOIS simuladores passam (`opcoesDaBateria`): a copia como `cwd`, o grupo de quem chama, sem
    // blocos, e o tecto do `execFileSync` (1 MiB). Cada uma tem o seu caso acima; aqui, que e isso que chega ao `correTodas`.
    const opcoes = opcoesDaBateria("/copia");
    const esperadas = { cwd: "/copia", separado: false, blocos: false, maxSaida: 1024 * 1024 };
    registarResultado("bateria paralela: opcoesDaBateria da a copia como cwd, o grupo de quem chama, sem blocos e o tecto de 1 MiB", [
      ...(JSON.stringify(opcoes) === JSON.stringify(esperadas) ? [] : [`deu ${JSON.stringify(opcoes)}`]),
      ...(TECTO_SAIDA === 1024 * 1024 ? [] : [`TECTO_SAIDA e ${TECTO_SAIDA}, e o maxBuffer do execFileSync e 1 MiB`]),
    ]);
  } finally {
    rmSync(caixa, { recursive: true, force: true });
  }
}
