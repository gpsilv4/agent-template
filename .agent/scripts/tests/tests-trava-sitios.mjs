/**
 * A trava entre projetos (#648), nos sitios: P10 da Fase 0 v4 — os scripts REAIS esperam pela vez antes de limpar,
 * copiar ou correr, e as recusas por argumento, o `--list` e o SKIP nao esperam. O `gravar-donos` tem o seu caso no
 * `tests-gravar-donos.mjs` (la ja ha a sandbox dele); a bateria, no `tests-trava.mjs`.
 *
 * NAO e um entry point: o `test-guards.mjs` descobre este modulo e chama `registar()`.
 *
 * Cada caso: a trava ocupada por um `sleep` (vivo, nao ancestral) e `--sem-esperar` — o script sai 4 na trava — com um
 * orfao SEMEADO no `TMPDIR` da caixa com o prefixo do script e um PID morto (o que a limpeza dele apagaria). O orfao
 * tem de SOBREVIVER, e nada de novo pode nascer. O controlo de cada um e uma copia do repo com a limpeza posta ANTES
 * da trava: o orfao desaparece. Num derivado, os casos dos simuladores sao SKIP visivel (registado: o `registo.mjs`
 * aborta um modulo que nao regista nada) — la eles saem 0 pelo SKIP deles; os da varredura e da bateria correm.
 */
import { spawnSync } from "child_process";
import { mkdirSync, readdirSync, writeFileSync } from "fs";
import { join } from "path";
import { pathToFileURL } from "url";
import { registarResultado, ROOT } from "./harness/test-harness.mjs";
import { psFalso } from "./harness/ps-falso.mjs";
import { copiaMutada, donoVivo, envDe, escreveDono, numaCaixa, pidMorto } from "./harness/trava-caixa.mjs";
import { ehDerivado } from "../lib/derivado.mjs";
import { leOuNull } from "../lib/ficheiros.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-trava-sitios.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

/** O que a copia do repo leva: os scripts, o `ci.yml` (o `simulate-derived` le-o antes da trava) e o BOOTSTRAP (sem ele
 *  a copia era um derivado, e os simuladores saiam pelo SKIP). */
const COPIA = [".agent/scripts", ".github/workflows", ".agent/BOOTSTRAP.md"];
const ORFAOS = ["mutation-sweep-", "upgrade-", "upgrade-2b-", "derivado-"];
const espera = (cond, msg) => (cond ? [] : [msg]);

/**
 * Corre `rel` (de `raiz`) com a trava ocupada e os orfaos semeados; devolve o codigo, a saida, os orfaos que
 * sobreviveram e o que nasceu de novo no `TMPDIR`.
 */
function corre(cx, raiz, rel, args) {
  const morto = pidMorto();
  const semeados = ORFAOS.map((p) => `${p}${morto}-semeado`);
  for (const s of semeados) mkdirSync(join(cx.tmp, s));
  const antes = new Set(readdirSync(cx.tmp));
  const env = envDe(cx, { PATH: `${psFalso(cx.raiz, [])}:${process.env.PATH}`, GITHUB_ACTIONS: "", SIMULATE_SKIPS: undefined, SIMULATE_PRIVADO: undefined, SIMULATE_PRIVACIDADE: undefined });
  const r = spawnSync(process.execPath, [join(raiz, rel), ...args], { cwd: raiz, encoding: "utf8", env, timeout: 60000 });
  const depois = readdirSync(cx.tmp);
  return {
    code: r.status,
    out: `${r.stdout ?? ""}${r.stderr ?? ""}`,
    vivos: Object.fromEntries(ORFAOS.map((p, i) => [p, depois.includes(semeados[i])])),
    novos: depois.filter((f) => !antes.has(f) && f !== "node-compile-cache"),
  };
}

/** Com a trava ocupada por um dono vivo: `fn(cx, dono)`. */
function ocupada(fn) {
  return numaCaixa((cx) => {
    const d = donoVivo();
    try {
      escreveDono(cx.trava, d);
      return fn(cx, d);
    } finally {
      d.mata();
    }
  });
}

/** O script esperou (saiu 4 pela trava, com a linha), a limpeza nao correu e nada nasceu. */
const esperou = (r, quem, prefixos) => [
  ...espera(r.code === 4 && new RegExp(`OCUPADA {2}${quem}: trava de mutation-sweep — PID \\d+`).test(r.out), `nao esperou: ${r.code} ${r.out.slice(-600)}`),
  ...prefixos.flatMap((p) => espera(r.vivos[p], `limpeza: o orfao ${p}* foi apagado antes da trava`)),
  ...espera(r.novos.length === 0, `nasceu antes da trava: ${r.novos.join(", ")}`),
];
/** O script saiu SEM esperar (uma recusa, um `--list`). */
const naoEsperou = (r, codigo, nome) => espera(r.code === codigo && !/OCUPADA|ESPERA/.test(r.out), `${nome}: esperou (ou saiu ${r.code}, esperado ${codigo}): ${r.out.slice(-600)}`);

/** Um caso no script real, e o controlo numa copia mutada (o mesmo caso tem de reprovar em `re`). */
function sitio(nome, rel, de, para, re, afirma) {
  registarResultado(`trava nos sitios: ${nome}`, ocupada((cx, d) => afirma(cx, ROOT, d)));
  const p = ocupada((cx, d) => {
    const repo = join(cx.raiz, "repo");
    copiaMutada(ROOT, repo, COPIA, rel, de, para);
    return afirma(cx, repo, d);
  });
  registarResultado(`trava nos sitios: controlo — ${nome}`, p.some((m) => re.test(m)) ? [] : [`o mutante nao reprovou na assercao (${re}): ${p.join(" | ") || "passou"}`]);
}

const SWEEP = ".agent/scripts/mutation-sweep.mjs";
const UPGRADE = ".agent/scripts/simulate-upgrade.mjs";
const DERIVED = ".agent/scripts/simulate-derived.mjs";
const BATERIA = ".agent/scripts/lib/suites-em-paralelo.mjs";
const SWEEP_VEZ = "if (!listarSo && selecionados.length > 0) await esperaVez(";
const UPGRADE_VEZ = '  await esperaVez("simulate-upgrade", { nucleosLivres });\n';
const DERIVED_VEZ = 'await esperaVez("simulate-derived", { nucleosLivres });';

export function registar() {
  const derivado = ehDerivado((rel) => leOuNull(join(ROOT, rel)));
  sitio("a varredura espera antes de limpar os orfaos e de copiar", SWEEP, SWEEP_VEZ, `limpaTmpsAntigos("mutation-sweep-"); ${SWEEP_VEZ}`, /^limpeza/, (cx, raiz) =>
    esperou(corre(cx, raiz, SWEEP, ["--only=lib/maquina.mjs", "--sem-esperar"]), "mutation-sweep", ["mutation-sweep-"]));
  sitio("a varredura nao espera no `--list` nem num `--only` sem alvos", SWEEP, SWEEP_VEZ, "await esperaVez(", /^--list/, (cx, raiz) => [
    ...naoEsperou(corre(cx, raiz, SWEEP, ["--list", "--only=lib/maquina.mjs", "--sem-esperar"]), 0, "--list"),
    ...naoEsperou(corre(cx, raiz, SWEEP, ["--only=nao-existe-648", "--sem-esperar"]), 1, "--only sem alvos"),
  ]);
  sitio("a bateria nao espera com um argumento invalido", BATERIA, "  if (erros.length) {", '  await esperaVez("suites-em-paralelo", { nucleosLivres });\n  if (erros.length) {', /^argumento/, (cx, raiz) =>
    naoEsperou(corre(cx, raiz, BATERIA, ["--xpto", "--sem-esperar", "--", "node", ".agent/scripts/tests/test-a.mjs"]), 1, "argumento invalido"));
  if (derivado) {
    registarResultado("trava nos sitios: SKIP dos simuladores — este repo e um derivado: eles saem 0 pelo SKIP deles, e a prova mediria outra coisa", []);
    return;
  }
  sitio("o simulate-upgrade espera antes de limpar os orfaos dos dois prefixos", UPGRADE, UPGRADE_VEZ, `  for (const p of ["upgrade-", "upgrade-2b-"]) limpaTmpsAntigos(p);\n${UPGRADE_VEZ}`, /^limpeza/, (cx, raiz) =>
    esperou(corre(cx, raiz, UPGRADE, ["--sem-esperar"]), "simulate-upgrade", ["upgrade-", "upgrade-2b-"]));
  sitio("o simulate-upgrade `--projeto` espera depois de validar a pasta; uma pasta invalida nao espera", UPGRADE, 'console.log("\\n=== Impacto deste upgrade no projeto (seccao 2b) ===\\n");', 'console.log("\\n=== Impacto deste upgrade no projeto (seccao 2b) ===\\n"); await vezELimpa();', /^--projeto invalido/, (cx, raiz) => {
    const proj = join(cx.raiz, "derivado");
    mkdirSync(join(proj, ".agent"), { recursive: true });
    writeFileSync(join(proj, ".agent/.template-version"), "versao: v0.0.0\n"); // um sinal do template: so a pasta e uma ADOCAO (#820)
    return [
      ...esperou(corre(cx, raiz, UPGRADE, [`--projeto=${proj}`, "--sem-esperar"]), "simulate-upgrade", ["upgrade-", "upgrade-2b-"]),
      ...naoEsperou(corre(cx, raiz, UPGRADE, [`--projeto=${join(cx.raiz, "nao-existe")}`, "--sem-esperar"]), 1, "--projeto invalido"),
    ];
  });
  sitio("o simulate-derived espera antes de limpar e de copiar; um `--only` sem comandos nao espera", DERIVED, DERIVED_VEZ, `limpaTmpsAntigos("derivado-"); ${DERIVED_VEZ}`, /^limpeza/, (cx, raiz) => [
    ...esperou(corre(cx, raiz, DERIVED, ["--sem-esperar"]), "simulate-derived", ["derivado-"]),
    ...naoEsperou(corre(cx, raiz, DERIVED, ["--only=nao-existe-648", "--sem-esperar"]), 1, "--only sem comandos"),
  ]);
  skipNaoEspera();
}

/** Uma copia SEM o `BOOTSTRAP.md` e um derivado: os dois simuladores saem 0 pelo SKIP, ANTES da trava (com ela ocupada). */
function skipNaoEspera() {
  const SEM_BOOTSTRAP = COPIA.filter((p) => p !== ".agent/BOOTSTRAP.md");
  const afirma = (cx, de, para) => {
    const repo = join(cx.raiz, "repo");
    copiaMutada(ROOT, repo, SEM_BOOTSTRAP, UPGRADE, de, para);
    return [UPGRADE, DERIVED].flatMap((rel) => {
      const r = corre(cx, repo, rel, ["--sem-esperar"]);
      return espera(r.code === 0 && /SKIP {2}simulac/.test(r.out) && !/OCUPADA/.test(r.out), `skip: ${rel} ${r.code} ${r.out.slice(-400)}`);
    });
  };
  registarResultado("trava nos sitios: o SKIP de derivado dos dois simuladores sai antes da trava", ocupada((cx) => afirma(cx, null, null)));
  const p = ocupada((cx) => afirma(cx, "const bootstrapCorreu = ", "await vezELimpa();\nconst bootstrapCorreu = "));
  registarResultado("trava nos sitios: controlo — a trava antes do SKIP do simulate-upgrade espera num derivado", p.some((m) => /^skip: .*simulate-upgrade/.test(m)) ? [] : [`o mutante nao reprovou: ${p.join(" | ") || "passou"}`]);
}
