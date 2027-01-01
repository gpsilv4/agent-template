/**
 * O `correBateria` (`lib/medida-upgrade.mjs`) com as suites em paralelo (#720): a ordem DADA, o ausente, o repetido, o
 * `exit N` sem aviso, o tecto, so as suites em paralelo, e tudo em serie por omissao (a 2b de um derivado).
 *
 * NAO e um entry point: o `test-simulate-upgrade.mjs` importa este modulo e chama `registar()`.
 *
 * Vive na suite do upgrade, e nao no `test-guards` com as opcoes do `correTodas` (`tests-bateria-paralela.mjs`), porque
 * e ela a dona do `medida-upgrade.mjs` nos pares: com uma segunda suite, o `--skips` passava a exigir-lhe tambem as
 * `note()` deste alvo (medido no CI do #720: 0/6, e ~27 min de CPU a mais). Cada caso corre num processo a parte.
 */
import { pathToFileURL, fileURLToPath } from "url";
import { execFileSync } from "child_process";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, realpathSync, rmSync } from "fs";
import { dirname, join } from "path";
import { tmpdir } from "os";
import { test } from "./harness/test-upgrade-harness.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error(
    "tests-medida-bateria.mjs nao e um entry point: nao corre testes por si.\n" +
      "Correr `node .agent/scripts/tests/test-simulate-upgrade.mjs`."
  );
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-simulate-upgrade.mjs";

const MEDIDA = pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), "../lib/medida-upgrade.mjs")).href;

/** Corre `prog` (um modulo, como texto) num processo a parte, em `cwd`; devolve o que ele imprimiu. */
const programa = (prog, cwd) => execFileSync(process.execPath, ["--input-type=module", "-e", prog], { cwd, encoding: "utf8", env: { ...process.env, GITHUB_ACTIONS: "" } });

export function registar() {
  const caixa = realpathSync(mkdtempSync(join(tmpdir(), "bateria-test-")));
  try {
    const copia = join(caixa, "copia");
    const T = ".agent/scripts/tests";
    mkdirSync(join(copia, T), { recursive: true });
    const script = (nome, corpo) => writeFileSync(join(copia, nome), corpo);

    // A ordem DADA, e nao a de chegada (a `test-b` e a mais lenta e vem primeiro), o ausente na sua posicao, o `exit N`
    // de quem reprova sem linha de aviso, e o repetido com a SUA corrida em cada posicao (cada corrida da `test-b` diz o
    // seu numero: com o resultado da 1.a nas duas, o numero repetia-se). Uma linha que so CONTEM "WARN" a meio nao e
    // aviso. E so as SUITES em paralelo: os `check-*` (como um comando de um projeto, que pode escrever na copia) em
    // serie — os dois guardam quando correram, e nao se sobrepoem.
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
    test("bateria paralela: o correBateria devolve as linhas pela ordem dada, com o ausente, o exit sem aviso, o tecto, e o repetido com a sua corrida", () => [
      ...(JSON.stringify(semNumero) === JSON.stringify(esperado) ? [] : [`devolveu ${JSON.stringify(bateria)}`]),
      ...(corridas === "1,2" ? [] : [`as duas corridas do repetido deviam ser a 1 e a 2; foram ${corridas || "nenhuma"}`]),
      ...(existsSync(join(copia, "b-1")) && !existsSync(join(caixa, "b-1")) ? [] : ["a test-b nao correu na copia (o `b-1` devia estar la, e nao na caixa)"]),
    ]);
    const [p, q] = ["check-p", "check-q"].map((n) => JSON.parse(readFileSync(join(copia, `${n}.mjs.json`), "utf8")));
    test("bateria paralela: o correBateria corre o que nao e suite em serie (um comando de um projeto pode escrever na copia)", () =>
      p[1] <= q[0] || q[1] <= p[0] ? [] : [`os dois check-* sobrepuseram-se: ${JSON.stringify({ p, q })}`]);

    // Por omissao (a 2b de um derivado, com suites de uma versao antiga), TUDO em serie: duas suites nao se sobrepoem.
    script(`${T}/test-p.mjs`, quando);
    script(`${T}/test-q.mjs`, quando);
    programa(`import { correBateria } from ${JSON.stringify(MEDIDA)};\nawait correBateria({ dir: ${JSON.stringify(copia)}, comandos: [${JSON.stringify(`${T}/test-p.mjs`)}, ${JSON.stringify(`${T}/test-q.mjs`)}] });\n`, caixa);
    const [sp, sq] = ["test-p", "test-q"].map((n) => JSON.parse(readFileSync(join(copia, T, `${n}.mjs.json`), "utf8")));
    test("bateria paralela: sem `paralelo`, o correBateria corre ate as suites em serie (a 2b de um derivado)", () =>
      sp[1] <= sq[0] || sq[1] <= sp[0] ? [] : [`as duas suites sobrepuseram-se: ${JSON.stringify({ sp, sq })}`]);
  } finally {
    rmSync(caixa, { recursive: true, force: true });
  }
}
