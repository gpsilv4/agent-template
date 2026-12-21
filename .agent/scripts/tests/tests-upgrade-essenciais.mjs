/**
 * Testes dos workflows ESSENCIAIS no `/upgrade` (#529) — {{PROJECT_NAME}}
 *
 * A regra do motor e "o que o projeto apagou nao volta" (`tests-upgrade-wrappers.mjs`). Os de `WORKFLOWS_MINIMO` sao a
 * excecao: voltam SEMPRE, com os wrappers, e so para as pastas de wrappers que o projeto tem (`voltaSempre`, em
 * `lib/upgrade-categorias.mjs`). Cada caso do motor tem o seu controlo NO MESMO cenario: o podavel apagado fica apagado.
 * Desligada a excecao (o par `voltaSempre(` em `PARES`), fica vermelho todo o caso que espera um essencial de volta;
 * verdes, so as metades "nao volta" (o podavel, e o wrapper sem a pasta).
 *
 * O penultimo caso e de ponta a ponta, pela 2b (`contraProjeto`), com o `check-doc-versions` e os `guards/` REAIS dos dois
 * lados: o motor repoe o workflow, mas as linhas das tabelas sao do agente, no §2. A 2b anuncia o que passa a reprovar
 * e imprime as linhas a escrever; escritas essas linhas e mais nada, a bateria fica sem um aviso do `review`. Isto
 * prova que a instrucao CHEGA ao agente e que basta. Nao prova que o agente a segue.
 *
 * O ultimo caso e o inverso (#367, 529b): um workflow que SAIU do template sai com as linhas a TIRAR, e a copia da 2b
 * mede-o com elas tiradas. O wrapper de um workflow NOVO num projeto sem a pasta esta no `tests-upgrade-wrappers.mjs`.
 *
 * NAO e um entry point. O `test-simulate-upgrade.mjs` importa-o e chama `registar()`.
 */
import { pathToFileURL, fileURLToPath } from "url";
import { readFileSync, readdirSync, writeFileSync, appendFileSync, cpSync, rmSync } from "fs";
import { join, dirname, resolve } from "path";
import { spawnSync } from "child_process";
import { cenario, limpa, test, contraProjeto, exige } from "./harness/test-upgrade-harness.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-upgrade-essenciais.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-simulate-upgrade.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-simulate-upgrade.mjs";

const W = (w) => `.agent/workflows/${w}.md`;
const C = (w) => `.claude/commands/${w}.md`;
const G = (w) => `.gemini/commands/${w}.toml`;
const wf = (w, v) => `# ${w} (${v})\n`;
const cmd = (w) => `Le e segue \`.agent/workflows/${w}.md\`.\n`;
const toml = (w) => `description = "${w}"\nprompt = "Le .agent/workflows/${w}.md. {{args}}"\n`;
/** O `plan` fica no projeto: e ele que mantem as pastas dos wrappers (o opt-out e a pasta ausente). */
const PLAN = { [W("plan")]: wf("plan", "v1"), [C("plan")]: cmd("plan") };
/** O template com o `review` (essencial) e o `grill` (podavel), os dois MUDADOS desde a tag: igual, um motor que
 *  tratasse o ausente como intacto saia por "nada mudou", e nao se distinguia "apagado" de "intacto". */
const ONTEM = { ...PLAN, [W("review")]: wf("review", "v1"), [C("review")]: cmd("review"), [W("grill")]: wf("grill", "v1"), [C("grill")]: cmd("grill") };
const HOJE = { ...ONTEM, [W("review")]: wf("review", "v2"), [W("grill")]: wf("grill", "v2") };

/** Corre um cenario e devolve os problemas de `verifica(c)`, limpando sempre. */
function mede(opts, verifica) {
  let c;
  try {
    c = cenario(opts);
    return verifica(c);
  } finally {
    limpa(c);
  }
}
const espera = (ok, msg) => (ok ? [] : [msg]);

export function registar() {
  test("um ESSENCIAL que o projeto apagou volta, com o wrapper; o podavel apagado fica apagado (#529)", () =>
    mede({ ontem: ONTEM, hoje: HOJE, consumidor: PLAN }, (c) => [
      ...espera(c.ler(W("review")) === wf("review", "v2"), `o review: ${JSON.stringify(c.ler(W("review")))}, esperado o do template`),
      ...espera(c.ler(C("review")) === cmd("review"), `o wrapper do review: ${JSON.stringify(c.ler(C("review")))}`),
      ...espera(c.ler(W("grill")) === null && c.ler(C("grill")) === null, "controlo: o grill (podavel) apagado voltou"),
      ...espera(c.medido.essenciais?.map((e) => e.caminho).join() === [W("review"), C("review")].sort().join(), `a lista da 2b: ${JSON.stringify(c.medido.essenciais)}`),
    ]));

  test("o wrapper do Claude de um essencial so volta para uma pasta que o projeto tem (#529)", () =>
    mede({ ontem: ONTEM, hoje: HOJE, consumidor: { [W("plan")]: wf("plan", "v1") } }, (c) => [
      ...espera(c.ler(W("review")) === wf("review", "v2"), "o review nao voltou"),
      ...espera(c.ler(C("review")) === null, "o wrapper do Claude voltou num projeto sem .claude/commands (o Guard 6 le a falta como opt-out)"),
    ]));

  test("o wrapper do Gemini de um essencial volta para a pasta do projeto, e so para ela (#529)", () => {
    const ontem = { ...ONTEM, [G("plan")]: toml("plan"), [G("review")]: toml("review") };
    const hoje = { ...HOJE, [G("plan")]: toml("plan"), [G("review")]: toml("review") };
    return [
      ...mede({ ontem, hoje, consumidor: { ...PLAN, [G("plan")]: toml("plan") } }, (c) => espera(c.ler(G("review")) === toml("review"), `com a pasta: ${JSON.stringify(c.ler(G("review")))}`)),
      ...mede({ ontem, hoje, consumidor: PLAN }, (c) => espera(c.ler(G("review")) === null, "sem a pasta do Gemini, o wrapper apareceu")),
    ];
  });

  // A3 da Fase 0: um `TEST_FRAMEWORK` com dois valores legitimos (o bootstrap adapta-o por ficheiro, `lib/intacto.mjs`).
  // Num ficheiro NOVO e um `fatal`; num essencial reposto o placeholder fica, e a 2b lista-o.
  // Montado: um placeholder colado fora do cabecalho reprova a regra da maquinaria (`tests-upgrade-motor.mjs`).
  const TF = "{{" + "TEST_FRAMEWORK}}";
  const doisValores = (a, b) => ({
    ontem: { ...ONTEM, [W("review")]: `Testes: ${TF}\n`, ".agent/rules/a.md": `A: ${TF}\n`, ".agent/rules/b.md": `B: ${TF}\n` },
    hoje: { ...HOJE, [W("review")]: `Testes com ${TF}\n`, ".agent/rules/a.md": `A: ${TF}\n`, ".agent/rules/b.md": `B: ${TF}\n` },
    consumidor: { ...PLAN, ".agent/rules/a.md": `A: ${a}\n`, ".agent/rules/b.md": `B: ${b}\n` },
  });
  test("um essencial reposto com um placeholder em CONFLITO nao aborta: o placeholder fica, e a 2b lista-o (#529)", () =>
    mede(doisValores("vitest", "playwright"), (c) => [
      ...espera(c.ler(W("review")) === `Testes com ${TF}\n`, `o review: ${JSON.stringify(c.ler(W("review")))}`),
      ...espera(c.medido.essenciais?.find((e) => e.caminho === W("review"))?.pendentes.join() === TF, `os pendentes: ${JSON.stringify(c.medido.essenciais)}`),
    ]));
  // Sem valor NENHUM no projeto (o derivado que podou o unico ficheiro intacto que o tinha): o nome de fachada da 2b dava
  // uma medicao verde e um upgrade real vermelho no Guard 13. Fica, e lista-se (o leitor 1 do #529a).
  test("um essencial reposto com um placeholder SEM valor no projeto: fica, e a 2b lista-o (#529)", () =>
    mede({ ontem: { ...ONTEM, [W("review")]: `Testes: ${TF}\n` }, hoje: { ...HOJE, [W("review")]: `Testes com ${TF}\n` }, consumidor: PLAN }, (c) => [
      ...espera(c.ler(W("review")) === `Testes com ${TF}\n`, `o review: ${JSON.stringify(c.ler(W("review")))}`),
      ...espera(c.medido.essenciais?.find((e) => e.caminho === W("review"))?.pendentes.join() === TF, `os pendentes: ${JSON.stringify(c.medido.essenciais)}`),
    ]));
  test("controlo — com um so valor, o essencial reposto recebe-o e nada fica pendente (#529)", () =>
    mede(doisValores("vitest", "vitest"), (c) => [
      ...espera(c.ler(W("review")) === "Testes com vitest\n", `o review: ${JSON.stringify(c.ler(W("review")))}`),
      ...espera(c.medido.essenciais?.every((e) => e.pendentes.length === 0), `os pendentes: ${JSON.stringify(c.medido.essenciais)}`),
    ]));

  test("de ponta a ponta: a 2b anuncia os Guards 7/9 do essencial reposto, e as linhas que imprime bastam (#529)", pontaAPontaDa2b);
  test("de ponta a ponta: um workflow que SAIU do template sai da 2b com as linhas a TIRAR, e a bateria nao reprova (#367)", pontaAPontaDoRetirado);
}

// O inverso do essencial: o `grill` sai do template. A 2b lista-o com os wrappers, imprime as linhas a TIRAR, e mede a
// copia como o §2 a deixa (`aplicaRemovidos`: as linhas e o NUMERO). Os Guards 7/9 so medem workflow -> tabela, logo uma
// linha a mais nao reprova; o que reprova e a citacao do numero num ficheiro do projeto (o Guard 12e). O controlo e a
// copia como a 2b a media antes do #367, so com os ficheiros apagados: o `README.md` do projeto fica a dizer 6.
function pontaAPontaDoRetirado() {
  const COM = [...ESSENCIAIS, "grill"];
  const r = contraProjeto({
    ontem: { ...REAIS, ...CI, ...entradas(COM), "README.md": "# T\n\n6 workflows.\n" },
    hoje: { ...entradas(ESSENCIAIS), [W("grill")]: null, [C("grill")]: null, "README.md": "# T\n\n5 workflows.\n" },
    projeto: { "README.md": "# Meu\n\nOs 6 workflows, adaptados.\n" },
  });
  const anuncio = exige(r, {
    codigo: 0,
    inclui: [W("grill"), C("grill"), `TIRAR de CLAUDE.md:  | grill | \`${W("grill")}\` |`, "TIRAR de AGENTS.md (na lista de workflows, so o token):  `grill`", "TIRAR de src/docs/agent-guide.md:  | `/grill` | grill |"],
    exclui: ["MIGRADO", "mas existem 5 workflows"],
  });
  const linhas = [...r.out.matchAll(/TIRAR de ([^\s:]+)/g)].map((m) => m[1]);
  // O controlo: so os ficheiros apagados, com as tabelas intactas — o que a copia da 2b media antes do #367.
  const dir = `${r.proj}-so-rm`;
  let antes = "";
  try {
    cpSync(r.proj, dir, { recursive: true });
    for (const rel of [W("grill"), C("grill")]) rmSync(join(dir, rel), { force: true });
    antes = spawnSync(process.execPath, [join(dir, ".agent/scripts/check-doc-versions.mjs")], { encoding: "utf8" }).stdout;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return [
    ...anuncio,
    ...espera(linhas.join() === "CLAUDE.md,GEMINI.md,src/docs/agent-guide.md,AGENTS.md", `as linhas a TIRAR: ${linhas.join()}`),
    ...espera(r.out.includes("acerta as citacoes do numero de workflows (Guard 12e)"), "a 2b nao manda acertar o numero"),
    ...espera(antes.includes('README.md diz "6 workflows" mas existem 5 workflows'), `controlo: so com os ficheiros apagados, o Guard 12e devia reprovar: ${antes.slice(0, 300)}`),
  ];
}

// --- De ponta a ponta, pela 2b ------------------------------------------------------------------------------------------

const SCRIPTS = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** O `check-doc-versions` e as pastas de que ele depende, REAIS: e o que os Guards 2, 6, 7, 9 e 25 sao de facto. */
const REAIS = Object.fromEntries([
  [".agent/scripts/check-doc-versions.mjs", readFileSync(join(SCRIPTS, "check-doc-versions.mjs"), "utf8")],
  ...["guards", "lib", "config"].flatMap((p) =>
    readdirSync(join(SCRIPTS, p)).filter((f) => f.endsWith(".mjs")).map((f) => [`.agent/scripts/${p}/${f}`, readFileSync(join(SCRIPTS, p, f), "utf8")])),
]);
const ESSENCIAIS = ["debug", "deploy", "plan", "review", "upgrade"];
/** Os pontos de entrada com a lista `ws`, nas formas que os guards leem (a tabela, os tokens do `AGENTS.md`, `/w`). */
const entradas = (ws) => {
  const tabela = `# P\n\n| Workflow | Ficheiro |\n|---|---|\n${ws.map((w) => `| ${w} | \`.agent/workflows/${w}.md\` |`).join("\n")}\n`;
  return {
    "CLAUDE.md": tabela,
    "GEMINI.md": tabela,
    "AGENTS.md": `# Agentes\n\n${ws.map((w) => `\`${w}\``).join(" · ")}\n`,
    "src/docs/agent-guide.md": `# Guia\n\n| Comando | Uso |\n|---|---|\n${ws.map((w) => `| \`/${w}\` | ${w} |`).join("\n")}\n`,
    ...Object.fromEntries(ws.flatMap((w) => [[W(w), wf(w, "v1")], [C(w), cmd(w)]])),
  };
};
const CI = { ".github/workflows/ci.yml": "jobs:\n  guard-tests:\n    steps:\n      - run: node .agent/scripts/check-doc-versions.mjs\n" };
const DO_REVIEW = /WARN.*(?:"review"|`review`)/;

function pontaAPontaDa2b() {
  const r = contraProjeto({
    ontem: { ...REAIS, ...CI, ...entradas(ESSENCIAIS) },
    hoje: { [W("review")]: wf("review", "v2") },
    projeto: { ...entradas(ESSENCIAIS.filter((w) => w !== "review")), [W("review")]: null, [C("review")]: null },
  });
  const anuncio = exige(r, {
    codigo: 0,
    inclui: ["VOLTAM", `ESCREVER em CLAUDE.md:  | review | \`${W("review")}\` |`, "ESCREVER em AGENTS.md (na lista de workflows, so o token):  `review`", "PASSA A REPROVAR", 'Workflow "review" nao listado na tabela de CLAUDE.md', 'Workflow "review" nao listado em AGENTS.md', 'Workflow "review" nao listado em src/docs/agent-guide.md'],
    exclui: ['Workflow "review" sem wrapper', "essencial em falta"],
  });
  // O §2 a mao: o que o motor repoe (o workflow e o wrapper) e as linhas que a 2b imprimiu, e nada mais.
  const linhas = [...r.out.matchAll(/ESCREVER em (\S+)(?: \([^)]*\))?:  (.*)/g)].map((m) => [m[1], m[2]]);
  const depoisDo2 = (quais, nome) => {
    const dir = `${r.proj}-${nome}`;
    try {
      cpSync(r.proj, dir, { recursive: true });
      for (const rel of [W("review"), C("review")]) writeFileSync(join(dir, rel), readFileSync(join(r.tpl, rel), "utf8"));
      for (const [f, l] of quais) appendFileSync(join(dir, f), `${l}\n`);
      return spawnSync(process.execPath, [join(dir, ".agent/scripts/check-doc-versions.mjs")], { encoding: "utf8" }).stdout;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const todas = depoisDo2(linhas, "todas");
  const nenhuma = depoisDo2([], "nenhuma");
  const soClaude = depoisDo2(linhas.filter(([f]) => f !== "GEMINI.md"), "so-claude");
  return [
    ...anuncio,
    ...espera(linhas.length === 4, `a 2b imprimiu ${linhas.length} linha(s) a escrever, esperadas 4 (CLAUDE, GEMINI, AGENTS, agent-guide)`),
    // E correu mesmo: uma corrida que rebentasse sem output passava a afirmacao negativa (o leitor 1 do #529a).
    ...espera(todas.includes("workflows listados nas tabelas de entrada"), `com as linhas da 2b, o Guard 7 nao deu OK: ${todas.slice(0, 300)}`),
    ...espera(!DO_REVIEW.test(todas) && !todas.includes("DIVERGEM"), `com as linhas da 2b, ainda reprova: ${todas.split("\n").filter((l) => DO_REVIEW.test(l) || l.includes("DIVERGEM")).join(" | ")}`),
    ...espera(nenhuma.includes('Workflow "review" nao listado na tabela'), "controlo: sem nenhuma linha, o Guard 7 devia reprovar"),
    ...espera(soClaude.includes("CLAUDE.md e GEMINI.md DIVERGEM"), "controlo: com a linha so no CLAUDE.md, o Guard 2 devia reprovar"),
  ];
}
