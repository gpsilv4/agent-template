/**
 * A bateria dos simuladores em paralelo (#720): as opcoes do `correTodas` (`lib/suites-em-paralelo.mjs`) que os
 * simuladores usam, e o `correBateria` (`lib/medida-upgrade.mjs`), que passou a correr as suites em paralelo.
 *
 * NAO e um entry point: o `test-guards.mjs` descobre este modulo e chama `registar()`.
 *
 * O que tem de ser verdade para o paralelo nao custar validacao: a suite corre na copia (`cwd`), e nao na pasta de quem
 * chama; no grupo de processos de quem chama (`separado: false`), para um Ctrl-C lhe chegar como chegava ao
 * `execFileSync`; sem o bloco de saida de cada uma (`blocos: false`), mas com a linha de progresso; e o `correBateria`
 * devolve as linhas pela ORDEM dada, e nao pela de chegada, com o ausente, o repetido e o `exit N` de quem reprova sem
 * linha de aviso. Cada caso corre num processo a parte: o `registarResultado` e sincrono, e uma promessa passava sempre.
 */
import { pathToFileURL } from "url";
import { execFileSync } from "child_process";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, realpathSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { registarResultado, ROOT } from "./harness/test-harness.mjs";
import { codigoDe, saidaDe } from "../lib/suites-em-paralelo.mjs";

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
const MEDIDA = pathToFileURL(join(ROOT, ".agent/scripts/lib/medida-upgrade.mjs")).href;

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

    // O `correBateria`: a ordem DADA, e nao a de chegada (a `test-b` e a mais lenta e vem primeiro), o ausente na sua
    // posicao, o `exit N` de quem reprova sem linha de aviso, e o repetido com a SUA corrida em cada posicao (cada
    // corrida da `test-b` diz o seu numero: com o resultado da 1.a nas duas, o numero repetia-se). Uma linha que so
    // CONTEM "WARN" a meio nao e aviso. E so as SUITES em paralelo: os `check-*` (como um comando de um projeto, que
    // pode escrever na copia) em serie — os dois guardam quando correram, e nao se sobrepoem.
    const T = ".agent/scripts/tests";
    mkdirSync(join(copia, T), { recursive: true });
    script(`${T}/test-a.mjs`, "console.log('tudo bem');\n");
    // O stderr CHEGA primeiro, e o relatorio le o stdout primeiro (como o `execFileSync` dava): pela ordem de chegada,
    // o `FAIL` vinha antes do `WARN`.
    script(`${T}/test-b.mjs`, "import { openSync } from 'fs';\nlet k = 1;\ntry { openSync('b-1', 'wx'); } catch { k = 2; }\nawait new Promise((r) => setTimeout(r, 300));\nconsole.error('  FAIL  b dois');\nawait new Promise((r) => setTimeout(r, 150));\nconsole.log(`  WARN  b corrida ${k}`);\nconsole.log('isto nao e WARN');\nprocess.exit(1);\n");
    script("check-c.mjs", "process.exit(3);\n");
    const quando = "import { writeFileSync } from 'fs';\nconst t0 = Date.now();\nawait new Promise((r) => setTimeout(r, 300));\nwriteFileSync(process.argv[1] + '.json', JSON.stringify([t0, Date.now()]));\n";
    script("check-p.mjs", quando);
    script("check-q.mjs", quando);
    // As opcoes da bateria (`opcoesDaBateria`) tambem pelo `correBateria`: uma suite acima do tecto reprova (`exit 1`, sem
    // linha de aviso), e a `test-b` escreve o `b-1` relativo ao cwd — na copia, e nao na pasta de quem chama.
    script("check-e.mjs", "process.stdout.write('x'.repeat(2 * 1024 * 1024));\n");
    const lista = [`${T}/test-b.mjs`, "falta.mjs", `${T}/test-a.mjs`, "check-c.mjs", `${T}/test-b.mjs`, "check-p.mjs", "check-q.mjs", "check-e.mjs"];
    const bateria = JSON.parse(programa(`import { correBateria } from ${JSON.stringify(MEDIDA)};\nconsole.log(JSON.stringify(await correBateria({ dir: ${JSON.stringify(copia)}, comandos: ${JSON.stringify(lista)}, paralelo: true })));\n`, caixa).trim().split("\n").at(-1));
    const corridas = bateria.filter(([, l]) => l.startsWith("WARN  b corrida")).map(([, l]) => l.at(-1)).sort().join(",");
    const semNumero = bateria.map(([c, l]) => [c, l.replace(/corrida \d$/, "corrida N")]);
    const b = `${T}/test-b.mjs`;
    const esperado = [[b, "WARN  b corrida N"], [b, "FAIL  b dois"], ["falta.mjs", "ausente na copia"], ["check-c.mjs", "exit 3"], [b, "WARN  b corrida N"], [b, "FAIL  b dois"], ["check-e.mjs", "exit 1"]];
    registarResultado("bateria paralela: o correBateria devolve as linhas pela ordem dada, com o ausente, o exit sem aviso, o tecto, e o repetido com a sua corrida", [
      ...(JSON.stringify(semNumero) === JSON.stringify(esperado) ? [] : [`devolveu ${JSON.stringify(bateria)}`]),
      ...(corridas === "1,2" ? [] : [`as duas corridas do repetido deviam ser a 1 e a 2; foram ${corridas || "nenhuma"}`]),
      ...(existsSync(join(copia, "b-1")) && !existsSync(join(caixa, "b-1")) ? [] : ["a test-b nao correu na copia (o `b-1` devia estar la, e nao na caixa)"]),
    ]);
    const [p, q] = ["check-p", "check-q"].map((n) => JSON.parse(readFileSync(join(copia, `${n}.mjs.json`), "utf8")));
    registarResultado("bateria paralela: o correBateria corre o que nao e suite em serie (um comando de um projeto pode escrever na copia)",
      p[1] <= q[0] || q[1] <= p[0] ? [] : [`os dois check-* sobrepuseram-se: ${JSON.stringify({ p, q })}`]);

    // Por omissao (a 2b de um derivado, com suites de uma versao antiga), TUDO em serie: duas suites nao se sobrepoem.
    script(`${T}/test-p.mjs`, quando);
    script(`${T}/test-q.mjs`, quando);
    programa(`import { correBateria } from ${JSON.stringify(MEDIDA)};\nawait correBateria({ dir: ${JSON.stringify(copia)}, comandos: [${JSON.stringify(`${T}/test-p.mjs`)}, ${JSON.stringify(`${T}/test-q.mjs`)}] });\n`, caixa);
    const [sp, sq] = ["test-p", "test-q"].map((n) => JSON.parse(readFileSync(join(copia, T, `${n}.mjs.json`), "utf8")));
    registarResultado("bateria paralela: sem `paralelo`, o correBateria corre ate as suites em serie (a 2b de um derivado)",
      sp[1] <= sq[0] || sq[1] <= sp[0] ? [] : [`as duas suites sobrepuseram-se: ${JSON.stringify({ sp, sq })}`]);
  } finally {
    rmSync(caixa, { recursive: true, force: true });
  }
}
