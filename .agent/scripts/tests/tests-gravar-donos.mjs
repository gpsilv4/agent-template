/**
 * O `gravar-donos.mjs` (#553): mede, prova e so depois grava os conjuntos de donos das suites medidas.
 *
 * NAO e um entry point: o `test-guards.mjs` descobre este modulo e chama `registar()`.
 *
 * Corre o script REAL numa sandbox do `test-sweep-harness.mjs` com a suite falsa MEDIDA (`fixture-ordem.mjs`,
 * `medida: true`): uma `test-hooks.mjs` que honra o `SWEEP_DONOS` e imprime as marcas. Cada caso afirma uma
 * decisao da Fase 0 v3 e falha sem ela:
 *   - o conjunto certo, pela ordem normal, e os alvos de FORA do pedido intactos (o merge com o JSON anterior);
 *   - um conjunto que so fica verde com outro modulo antes -> a prova do prefixo recusa com a causa e a carga;
 *   - a baseline em todos os workers ao mesmo tempo (o limite dos sitios vem da carga com que eles correm);
 *   - um sitio cujo veredicto muda com a ordem -> o P9 recusa, e nada gravado;
 *   - `--diff`/`--shard`/`--skips` recusados (mediam parte de um alvo), e um JSON ilegivel recusado (gravar por
 *     cima apagava os outros alvos).
 * "Nada gravado" mede-se pelo ficheiro, nao pela mensagem: o JSON anterior fica byte a byte.
 */
import { execFileSync } from "child_process";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join, resolve, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { registarResultado } from "./harness/test-harness.mjs";
import { sandbox } from "./harness/test-sweep-harness.mjs";
import { escreveNoIsco, gitIsolado } from "./harness/git-isolado.mjs";
import { DONOS_JSON, MARCA_MODULO, MARCA_FIM_DOS_MODULOS } from "../lib/ordem-por-alvo.mjs";
import { donoVivo, escreveDono } from "./harness/trava-caixa.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-gravar-donos.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

const SCRIPTS = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIDA = ".agent/scripts/tests/test-hooks.mjs";
const ALVO = ".agent/scripts/fake-check.mjs";

/** A sandbox com a suite medida, o `gravar-donos.mjs` e os `lib/` que ele importa e a sandbox ainda nao tem (o
 *  `pares.mjs` sintetico da fixture nunca e substituido). `donos` (texto) e o JSON que ja existia. */
function monta(variante, { segundoSitio = true, donos = null, sandboxOpcoes = {}, suite = null, extra = null, pares = null } = {}) {
  const dir = sandbox({ suite: MEDIDA, segundoSitio, ...sandboxOpcoes, ordem: { variante, medida: true, donos } });
  if (suite !== null) writeFileSync(join(dir, MEDIDA), suite); // uma suite medida que NAO cumpre o protocolo
  if (extra) writeFileSync(join(dir, ".agent/scripts/tests", extra.nome), extra.src);
  if (pares) writeFileSync(join(dir, ".agent/scripts/lib/pares.mjs"), pares);
  copyFileSync(join(SCRIPTS, "gravar-donos.mjs"), join(dir, ".agent/scripts/gravar-donos.mjs"));
  const src = readFileSync(join(SCRIPTS, "gravar-donos.mjs"), "utf8");
  for (const [, nome] of src.matchAll(/from\s+"\.\/lib\/([\w-]+\.mjs)"/g)) {
    if (!existsSync(join(dir, ".agent/scripts/lib", nome))) copyFileSync(join(SCRIPTS, "lib", nome), join(dir, ".agent/scripts/lib", nome));
  }
  return dir;
}

/** Corre o script na sandbox, sem as variaveis da varredura que esteja a correr ESTA suite; `extra` (um `undefined` tira). */
function grava(dir, args, tmp, extra = {}) {
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("SWEEP_"))), TMPDIR: tmp, TEMP: tmp, TMP: tmp };
  for (const [k, v] of Object.entries(extra)) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  try {
    return { code: 0, out: execFileSync("node", [join(dir, ".agent/scripts/gravar-donos.mjs"), "--workers=2", ...args], { cwd: dir, encoding: "utf8", stdio: "pipe", timeout: 120_000, env }) };
  } catch (err) {
    return { code: err.status ?? 1, out: String(err.stdout ?? "") + String(err.stderr ?? "") };
  }
}

const json = (dir) => (existsSync(join(dir, DONOS_JSON)) ? readFileSync(join(dir, DONOS_JSON), "utf8") : null);

/** Um caso: monta, corre num TMPDIR SEU, avalia, e apaga a sandbox mesmo que a avaliacao lance. Em TODOS os casos o
 *  TMPDIR tem de ficar vazio: as copias do repo e os TMPDIR dos workers saem, tambem numa recusa (leitores do #553:
 *  o `process.exit` dentro do `try` saltava o `finally`). Contar num tmpdir PROPRIO, nunca no do sistema (#157). */
function caso(nome, variante, opcoes, args, avalia) {
  const dir = monta(variante, opcoes);
  opcoes.antes?.(dir); // o que se faz a sandbox montada, antes de gravar (ex: commitar tudo)
  const tmp = mkdtempSync(join(tmpdir(), "sweep-test-gravar-"));
  try {
    const r = grava(dir, args, tmp, opcoes.env);
    const restos = readdirSync(tmp);
    registarResultado(nome, [...avalia(r, json(dir)), ...(restos.length ? [`ficou no tmpdir: ${restos.join(", ")}`] : [])], r.out);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(tmp, { recursive: true, force: true });
  }
}

const sai = (r, code, ...marcas) => [...(r.code === code ? [] : [`exit ${r.code}, esperado ${code}`]),
  ...marcas.filter((m) => !r.out.includes(m)).map((m) => `falta na saida: ${m}`)];
const intacto = (antes, depois) => (depois === antes ? [] : [`o JSON mudou e nao devia: ${depois}`]);

export function registar() {
  // O merge: o alvo pedido e SUBSTITUIDO (o membro velho sai), o outro alvo da mesma suite e a outra suite ficam.
  const antes = JSON.stringify({ donos: { "test-hooks.mjs": { [ALVO]: ["tests-velho.mjs"], "outro/alvo.mjs": ["tests-x.mjs"] }, "outra.mjs": { "y.mjs": ["tests-y.mjs"] } } });
  // Num repo git cujos modulos de teste nao estao commitados, o commit leva `-dirty` (L5 do #553): mediu-se outra coisa.
  caso("gravar-donos: grava o conjunto medido, pela ordem normal, e deixa os alvos fora do pedido como estavam", "foraDoDono", { donos: antes, sandboxOpcoes: { comGit: true } }, ["--only=fake-check"], (r, depois) => {
    const lido = (() => {
      try {
        return JSON.parse(depois ?? "null");
      } catch {
        return null;
      }
    })();
    const esperado = { "test-hooks.mjs": { [ALVO]: ["tests-fake-check.mjs", "tests-outro.mjs"], "outro/alvo.mjs": ["tests-x.mjs"] }, "outra.mjs": { "y.mjs": ["tests-y.mjs"] } };
    return [...sai(r, 0, "1 conjunto(s) gravados", "P9 2 sitios, 0 diferencas", "ordem normal: 2/2 sitios", "ordem nova: 2/2 sitios"),
      ...(JSON.stringify(lido?.donos) === JSON.stringify(esperado) ? [] : [`donos: esperado ${JSON.stringify(esperado)}, obtido ${JSON.stringify(lido?.donos)}`]),
      ...(/^[0-9a-f]{7,}-dirty$/.test(lido?.commit ?? "") && /^\d{4}-\d\d-\d\d$/.test(lido?.data ?? "") ? [] : [`o commit (com -dirty) e a data: ${lido?.commit} ${lido?.data}`])];
  });
  const velho = JSON.stringify({ donos: { "test-hooks.mjs": { [ALVO]: ["tests-velho.mjs"] } } });
  // O contra-caso do `-dirty` (leitor 3 do #553): a arvore commitada e SO o JSON alterado -> sem `-dirty`. Sem ele, um
  // `-dirty` sempre, ou sem o `:(exclude)` do JSON, passava o caso de cima.
  const limpa = (dir, base = process.env) => {
    const g = (...a) => execFileSync("git", a, { cwd: dir, stdio: "ignore", env: gitIsolado(base) });
    g("add", "-A");
    g("commit", "-qm", "tudo");
    writeFileSync(join(dir, DONOS_JSON), velho);
  };
  caso("gravar-donos: numa arvore commitada, so o JSON alterado nao faz o commit `-dirty`", "foraDoDono", { donos: antes, sandboxOpcoes: { comGit: true }, antes: limpa }, ["--only=fake-check"], (r, depois) => {
    const commit = (() => { try { return JSON.parse(depois ?? "null")?.commit; } catch { return null; } })();
    return [...sai(r, 0, "1 conjunto(s) gravados"), ...(/^[0-9a-f]{7,}$/.test(commit ?? "") ? [] : [`commit esperado sem -dirty, obtido ${commit}`])];
  });
  // A prova do prefixo que reprova UMA vez (a carga) repete-se sozinha e grava, como no motor (leitor 3 do #553).
  caso("gravar-donos: a prova do prefixo que reprova uma vez so e repetida sozinha, e grava", "provaFalhaUmaVez", { segundoSitio: false }, [], (r) =>
    sai(r, 0, "passou repetida sozinha", "1 conjunto(s) gravados"));
  // A recusa diz a CAUSA de cada alvo (as linhas FAIL) e a carga de agora: sem isso, uma maquina carregada e uma
  // dependencia de ordem davam a mesma mensagem, e cada uma pede outra coisa (#553, 3 dez).
  caso("gravar-donos: um conjunto que so fica verde com outro modulo antes -> a prova do prefixo recusa com o FAIL e a carga, e nada gravado", "dependente", { segundoSitio: false, donos: velho }, [], (r, depois) =>
    [...sai(r, 1, "PROVA DO PREFIXO reprovada", `${ALVO} (`, "): FAIL", "Carga de 1 min agora", "ORDEM DEPENDENTE"), ...intacto(velho, depois)]);
  // A baseline corre em TODOS os workers (o limite sai da mais lenta, como os sitios correm). A suite conta as corridas
  // SEM fail-fast — so a baseline as faz. O que se prova e uma por worker; a simultaneidade e o `Promise.all` do codigo.
  const conta = mkdtempSync(join(tmpdir(), "sweep-test-gravar-conta-"));
  const contador = join(conta, "baselines");
  const suiteQueConta = `import { appendFileSync } from "fs";\nif (!process.env.SWEEP_FAIL_FAST) appendFileSync(${JSON.stringify(contador)}, "b\\n");\n` +
    `console.log(${JSON.stringify(MARCA_MODULO + "tests-a.mjs --")});\nconsole.log(${JSON.stringify(MARCA_FIM_DOS_MODULOS)});\n`;
  try {
    caso("gravar-donos: a baseline corre uma vez em CADA worker (--workers=2 -> 2), e nao uma so", "foraDoDono", { suite: suiteQueConta }, [], (r) => {
      const n = existsSync(contador) ? readFileSync(contador, "utf8").split("\n").filter(Boolean).length : 0;
      return [...sai(r, 0, "0 conjunto(s) gravados"), ...(n === 2 ? [] : [`a baseline correu ${n} vez(es), esperadas 2 (--workers=2)`])];
    });
  } finally {
    rmSync(conta, { recursive: true, force: true });
  }
  caso("gravar-donos: um veredicto que muda com a ordem -> o P9 recusa (DIFERENTE), e nada gravado", "diverge", { donos: velho }, [], (r, depois) =>
    [...sai(r, 1, "DIFERENTE", `${ALVO}:`, "veredicto diferente na ordem nova"), ...intacto(velho, depois)]);
  caso("gravar-donos: --diff mede parte de um alvo -> recusado antes de correr, e nada gravado", "foraDoDono", { donos: velho }, ["--diff"], (r, depois) =>
    [...sai(r, 1, "--diff nao se aplica"), ...intacto(velho, depois)]);
  caso("gravar-donos: um JSON anterior ilegivel -> recusado (gravar por cima apagava os outros alvos)", "foraDoDono", { donos: "{ nao e json" }, [], (r, depois) =>
    [...sai(r, 1, "ilegivel"), ...intacto("{ nao e json", depois)]);
  caso("gravar-donos: um --only que nao casa nenhum alvo medido -> recusado, sem JSON", "foraDoDono", {}, ["--only=nada-disto"], (r, depois) =>
    [...sai(r, 1, "casa --only=nada-disto"), ...(depois === null ? [] : ["escreveu um JSON"])]);
  // DUAS entradas de PARES do mesmo alvo cujos sinais casam as MESMAS linhas (como no `pares-hooks.mjs`): sao quatro
  // mutantes, e o P9 compara os quatro. Com a chave `alvo:linha` eram dois slots, e o P9 dizia 2 (leitor 1 do #553).
  const sinal2 = "/(?<![\\w.$])warn\\((?=\")/";
  const duasEntradas = `export const PARES = [\n  { alvo: "${ALVO}", suite: "${MEDIDA}", sinal: /(?<![\\w.$])warn\\(/, neutro: "(() => {})(" },\n` +
    `  { alvo: "${ALVO}", suite: "${MEDIDA}", sinal: ${sinal2}, neutro: "(() => {})(" },\n];\n`;
  // E a prova do prefixo e UMA, por (suite, alvo): a corrida so depende dos dois (P8 do #553).
  caso("gravar-donos: duas entradas de PARES na mesma linha sao mutantes distintos — o P9 compara os quatro, com uma prova so", "foraDoDono", { pares: duasEntradas }, [], (r) =>
    sai(r, 0, "P9 4 sitios, 0 diferencas", "1 conjunto(s) provados"));
  // Um modulo que REBENTA (sai 2, sem `FAIL`) so quando corre depois do dono: na ordem nova o `zzz` rebenta, na normal
  // fica verde. Nao e "diferente" — e instavel, e tambem nao se grava.
  const rebenta = { nome: "tests-a-rebenta.mjs", src: 'export function registar() { if (globalThis.donoCorreu) process.exit(2); t("antes do dono", true); }\n' };
  caso("gravar-donos: um sitio que rebenta numa das ordens -> INSTAVEL, e nada gravado", "nenhuma", { donos: velho, extra: rebenta }, [], (r, depois) =>
    [...sai(r, 1, "INSTAVEL", "a medir outra vez", "tambem medidos outra vez sozinhos"), ...intacto(velho, depois)]);
  // Um sitio que rebenta UMA vez so (a carga, #674): medido outra vez, sozinho, da o mesmo veredicto nas duas ordens e
  // grava. O modulo rebenta na 1.a corrida mutada (com fail-fast: nunca a baseline) e deixa uma marca para nao repetir.
  // A marca cria-se em EXCLUSIVO (`wx`): com `existsSync` e depois `writeFileSync`, os dois workers liam "nao existe" no
  // mesmo instante e rebentavam OS DOIS — sem conjunto, a ordem nova copiava a normal e nada se media outra vez (medido
  // a 4 dez: 1 corrida em 8 vermelha, e os dois `ja:false` no rasto).
  const marcas = mkdtempSync(join(tmpdir(), "sweep-test-gravar-uma-vez-"));
  const umaVez = { nome: "tests-a-uma-vez.mjs", src: `import { writeFileSync } from "fs";\nexport function registar() {\n` +
    `  if (process.env.SWEEP_FAIL_FAST) { try { writeFileSync(${JSON.stringify(join(marcas, "ja"))}, "x", { flag: "wx" }); process.exit(2); } catch {} }\n` +
    `  t("rebenta so uma vez", true);\n}\n` };
  try {
    caso("gravar-donos: um sitio instavel uma vez so -> medido outra vez, sozinho, e grava (sem deitar fora a corrida)", "foraDoDono", { extra: umaVez }, [], (r) =>
      sai(r, 0, "a medir outra vez", "1 instavel(eis) medido(s) outra vez", "P9 2 sitios, 0 diferencas"));
  } finally {
    rmSync(marcas, { recursive: true, force: true });
  }
  // O mesmo, mas so a ORDEM NOVA rebenta uma vez: quem rebenta e um membro do CONJUNTO (o `tests-outro`, que mata o
  // `zzz`), so com o `SWEEP_DONOS` e fora da prova do prefixo. A nova medicao tem de correr as duas ordens, e nao so a
  // normal (leitor 1 do #553). Um modulo de fora do conjunto nunca correria: o conjunto mata os dois sitios antes.
  const marcasNova = mkdtempSync(join(tmpdir(), "sweep-test-gravar-uma-vez-nova-"));
  const umaVezNova = { nome: "tests-outro.mjs", src: `export const entryPoint = "test-hooks.mjs";\nimport { execFileSync } from "child_process";\nimport { writeFileSync } from "fs";\n` +
    `const avisou = () => { try { execFileSync("node", [new URL("../fake-check.mjs", import.meta.url).pathname, "zzz"]); return false; } catch (e) { return String(e.stdout).includes("encontrei 'zzz'"); } };\n` +
    `export function registar() {\n  if (process.env.SWEEP_DONOS && !process.env.SWEEP_SO_DONO) { try { writeFileSync(${JSON.stringify(join(marcasNova, "ja"))}, "x", { flag: "wx" }); process.exit(2); } catch {} }\n` +
    `  t("fora: avisa no zzz", avisou());\n}\n` };
  try {
    caso("gravar-donos: so a ordem nova rebenta, uma vez -> medido outra vez nas duas ordens, e grava", "foraDoDono", { extra: umaVezNova }, [], (r) =>
      sai(r, 0, "a medir outra vez", "1 instavel(eis) medido(s) outra vez", "P9 2 sitios, 0 diferencas"));
  } finally {
    rmSync(marcasNova, { recursive: true, force: true });
  }
  // Um instavel que, medido outra vez, da veredictos MEDIDOS diferentes: recusa como DIFERENTE, e nada gravado. O modulo
  // rebenta uma vez na ordem normal com o `zzz` mutado; a 2.a medicao da a divergencia da variante `diverge`.
  // `rebentaNo(palavra, pasta)`: rebenta UMA vez (marca `wx`), na ordem normal com fail-fast, com o sitio da `palavra`
  // mutado. Ordena antes do dono (`tests-a-...`), logo corre antes de ele matar o sitio.
  const rebentaNo = (palavra, pasta) => ({ nome: "tests-a-uma-vez.mjs", src: `import { readFileSync, writeFileSync } from "fs";\n` +
    `const mutado = () => readFileSync(new URL("../fake-check.mjs", import.meta.url), "utf8").includes(${JSON.stringify(`(() => {})("encontrei '${palavra}'")`)});\n` +
    `export function registar() {\n  if (process.env.SWEEP_FAIL_FAST && !process.env.SWEEP_DONOS && mutado()) { try { writeFileSync(${JSON.stringify(join(pasta, "ja"))}, "x", { flag: "wx" }); process.exit(2); } catch {} }\n` +
    `  t("rebenta uma vez no ${palavra}", true);\n}\n` });
  const marcasDif = mkdtempSync(join(tmpdir(), "sweep-test-gravar-dif-"));
  try {
    caso("gravar-donos: um instavel que, medido outra vez, diverge -> DIFERENTE, e nada gravado", "diverge", { donos: velho, extra: rebentaNo("zzz", marcasDif) }, [], (r, depois) =>
      [...sai(r, 1, "a medir outra vez", "DIFERENTE", "veredicto diferente na ordem nova"), ...intacto(velho, depois)]);
  } finally {
    rmSync(marcasDif, { recursive: true, force: true });
  }
  // Um DIFERENTE ao lado de um instavel recusa JA, sem medir o instavel outra vez (leitor 1 do #553): o `zzz` diverge, e
  // o DONO (o unico que corre no `mau` na ordem nova) rebenta uma vez nela, com o `mau` mutado — instavel.
  const marcasJa = mkdtempSync(join(tmpdir(), "sweep-test-gravar-ja-"));
  const donoQueRebenta = { nome: "tests-fake-check.mjs", src: `export const entryPoint = "test-hooks.mjs";\nimport { execFileSync } from "child_process";\nimport { writeFileSync } from "fs";\n` +
    `const avisou = () => { try { execFileSync("node", [new URL("../fake-check.mjs", import.meta.url).pathname, "isto e mau"]); return false; } catch (e) { return String(e.stdout).includes("encontrei 'mau'"); } };\n` +
    `export function registar() {\n  if (process.env.SWEEP_DONOS && !process.env.SWEEP_SO_DONO && !avisou()) { try { writeFileSync(${JSON.stringify(join(marcasJa, "ja"))}, "x", { flag: "wx" }); process.exit(2); } catch {} }\n` +
    `  t("dono: avisa no mau", avisou());\n  globalThis.donoCorreu = true;\n}\n` };
  try {
    caso("gravar-donos: um DIFERENTE recusa logo, sem medir os instaveis outra vez", "diverge", { donos: velho, extra: donoQueRebenta }, [], (r, depois) =>
      [...sai(r, 1, "DIFERENTE", "veredicto diferente na ordem nova"), ...(r.out.includes("a medir outra vez") ? ["mediu os instaveis antes de recusar"] : []), ...intacto(velho, depois)]);
  } finally {
    rmSync(marcasJa, { recursive: true, force: true });
  }
  // O que se decide sem correr nada: as mesmas recusas que a varredura faz, com o nome do que corrigir.
  caso("gravar-donos: um alvo de PARES que nao existe -> recusado", "foraDoDono", { sandboxOpcoes: { semAlvo: true } }, [], (r, depois) =>
    [...sai(r, 1, `${ALVO} nao existe`), ...(depois === null ? [] : ["escreveu um JSON"])]);
  caso("gravar-donos: uma linha com dois avisos -> recusado (LINHA AMBIGUA na varredura)", "foraDoDono", { sandboxOpcoes: { doisNaMesmaLinha: true } }, [], (r, depois) =>
    [...sai(r, 1, "avisos na mesma linha"), ...(depois === null ? [] : ["escreveu um JSON"])]);
  caso("gravar-donos: um sinal que nao casa nada -> recusado", "foraDoDono", { sandboxOpcoes: { sinal: "/(?<![\\w.$])nunca\\(/" } }, [], (r, depois) =>
    [...sai(r, 1, "nao casa nada"), ...(depois === null ? [] : ["escreveu um JSON"])]);
  // A vez na maquina (#648): com a trava ocupada (um `sleep` vivo) e `--sem-esperar`, sai 4 ANTES de ler os alvos — a
  // recusa do alvo que nao existe nao aparece. O controlo, a espera movida para depois da leitura, mostra-a.
  const dono = donoVivo();
  const trava = mkdtempSync(join(tmpdir(), `trava-test-${process.pid}-`));
  try {
    escreveDono(trava, dono);
    const env = { AGENT_TEMPLATE_TRAVA_DIR: trava, AGENT_TEMPLATE_TRAVA: undefined, CI: undefined };
    const naTrava = (r) => [...sai(r, 4, "OCUPADA  gravar-donos: trava de mutation-sweep"), ...(r.out.includes("nao existe") ? ["leu os alvos antes da trava"] : [])];
    caso("gravar-donos: com a trava ocupada espera ANTES de ler os alvos (#648)", "foraDoDono", { sandboxOpcoes: { semAlvo: true }, env }, ["--sem-esperar"], naTrava);
    const VEZ = 'await esperaVez("gravar-donos", { nucleosLivres });\n';
    const depois = (dir) => {
      const f = join(dir, ".agent/scripts/gravar-donos.mjs");
      const src = readFileSync(f, "utf8");
      // Os DOIS sitios unicos: sem o 2.o, o `replace` tirava a trava sem a repor, e o controlo passava sem trava nenhuma.
      const LIMPA = 'limpaTmpsAntigos("mutation-sweep-");';
      if (src.split(VEZ).length !== 2 || src.split(LIMPA).length !== 2) throw new Error("o sitio da trava (ou da limpeza) mudou no gravar-donos.mjs");
      writeFileSync(f, src.replace(VEZ, "").replace(LIMPA, `${VEZ}${LIMPA}`));
    };
    caso("gravar-donos: controlo — a trava depois da leitura deixa a recusa do alvo aparecer", "foraDoDono", { sandboxOpcoes: { semAlvo: true }, env, antes: depois }, ["--sem-esperar"], (r) =>
      (naTrava(r).includes("leu os alvos antes da trava") ? [] : [`o mutante nao leu os alvos antes: ${r.code} ${r.out.slice(-400)}`]));
  } finally {
    dono.mata();
    rmSync(trava, { recursive: true, force: true });
  }
  // Um `GIT_DIR` herdado (#715): o repo da sandbox (`init`, `config`, `add`, `commit`) e o commit do `limpa` ficam nela,
  // e o do `GIT_DIR` nao muda.
  {
    const r = escreveNoIsco((base) => {
      const dir = sandbox({ comGit: true, gitBase: base });
      try {
        writeFileSync(join(dir, "novo.txt"), "x\n"); // o `limpa` commita: sem nada novo, o commit falhava
        limpa(dir, base);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
    registarResultado("gravar-donos: a sandbox com git e o `limpa` nao escrevem no repo de um `GIT_DIR` herdado (#715)", !r.mudou && !r.erro ? [] : [JSON.stringify(r)]);
  }
  // A suite medida tem de estar verde e de imprimir as marcas: sem uma ou outra, todo o dono seria falso.
  caso("gravar-donos: a baseline da suite medida vermelha -> recusado", "foraDoDono", { suite: 'console.log("  FAIL  ja vermelha");\nprocess.exit(1);\n' }, [], (r, depois) =>
    [...sai(r, 1, "nao fica verde"), ...(depois === null ? [] : ["escreveu um JSON"])]);
  caso("gravar-donos: uma suite medida sem as marcas dos modulos -> recusado", "foraDoDono", { suite: 'console.log("ok");\n' }, [], (r, depois) =>
    [...sai(r, 1, "nao imprimiu as marcas"), ...(depois === null ? [] : ["escreveu um JSON"])]);
}
