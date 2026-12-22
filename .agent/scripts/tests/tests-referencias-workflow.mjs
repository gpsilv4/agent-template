/**
 * Testes do `check-referencias-workflow.mjs` e da sua lib (`lib/referencias-workflow.mjs`) (#529) — {{PROJECT_NAME}}
 *
 * O script responde "quem cita este workflow?" antes de o apagar. O que custa, se estiver errado, e um "0 a decidir"
 * lido como "pode apagar": por isso cada recusa (uso errado, gralha, raiz errada) tem o seu caso, e afirma a MENSAGEM,
 * para um `fatal` desligado nao ser mascarado por outro que sai com o mesmo codigo.
 *
 * As fixtures sao projetos sinteticos em `tmpdir`, limpos no fim: nunca as instrucoes deste repo (`TP3`). So o ultimo
 * caso le o repo, e so no template: `--em-falta` da 0 (tem os 14).
 *
 * NAO e um entry point: o `test-guards.mjs` descobre-o em disco e chama `registar()`.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { spawnSync } from "child_process";
import { pathToFileURL } from "url";
import { registarResultado, ROOT } from "./harness/test-harness.mjs";
import { classifica, ocorrencias } from "../lib/referencias-workflow.mjs";
import { ehDerivado } from "../lib/derivado.mjs";
import { leOuNull } from "../lib/ficheiros.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-referencias-workflow.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

const SCRIPT = join(ROOT, ".agent/scripts/check-referencias-workflow.mjs");
const espera = (ok, msg) => (ok ? [] : [msg]);

/** Um projeto sintetico com `ficheiros`, o script corrido nele com `args`, e a pasta apagada. */
function corre(ficheiros, args) {
  const raiz = mkdtempSync(join(tmpdir(), "refs-wf-"));
  try {
    for (const [rel, c] of Object.entries(ficheiros)) {
      mkdirSync(dirname(join(raiz, rel)), { recursive: true });
      writeFileSync(join(raiz, rel), c);
    }
    const r = spawnSync(process.execPath, [SCRIPT, `--projeto=${raiz}`, ...args], { encoding: "utf8" });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}

const TABELA_CLAUDE = "| grill | `.agent/workflows/grill.md` |";
const PROSA = "Num ticket L, correr o `/grill` antes do plano.";
const ISENTA = "Num ticket L, o `/grill` (se existir) antes do plano.";
const BASE = {
  "CLAUDE.md": `# P\n\n| Workflow | Ficheiro |\n|---|---|\n${TABELA_CLAUDE}\n`,
  "AGENTS.md": "# A\n\n`plan` · `grill`\n",
  ".agent/workflows/grill.md": "# grill\n",
  ".agent/workflows/plan.md": "# plan\n",
};

export function registar() {
  // --- A classificacao (a lib) ---------------------------------------------------------------------------------------
  registarResultado("refs: a linha de tabela e TABELA, a prosa e DECIDIR, com 'se existir' perto e ISENTA (#529)", [
    ...espera(classifica("CLAUDE.md", TABELA_CLAUDE, "grill") === "TABELA", "a linha da tabela do CLAUDE.md"),
    ...espera(classifica("AGENTS.md", "`plan` · `grill`", "grill") === "TABELA", "o token do AGENTS.md"),
    ...espera(classifica("CLAUDE.md", `${TABELA_CLAUDE} (se existir)`, "grill") === "TABELA", "TABELA ganha ao 'se existir'"),
    ...espera(classifica(".agent/rules/x.md", PROSA, "grill") === "DECIDIR", "a prosa"),
    ...espera(classifica(".agent/rules/x.md", ISENTA, "grill") === "ISENTA", "a prosa com 'se existir'"),
    ...espera(classifica("CONTRIBUTING.md", "the `/grill` (if present) first", "grill") === "ISENTA", "'if present'"),
  ]);
  // O controlo da janela, contado do inicio de cada um: o "se existir" a 80 caracteres DEPOIS do `/grill` isenta, a 81
  // ja nao; a 120 ANTES ainda, a 121 nao. (`/grill ` sao 7 caracteres, `se existir ` 11; o espaco antes do `/grill` e o
  // que o faz ocorrencia.)
  const depois = (n) => `/grill ${"x".repeat(n)} se existir`;
  const antes = (n) => `se existir ${"x".repeat(n)} /grill`;
  registarResultado("refs: controlo — a janela e 120 antes e 80 depois, e fora dela e DECIDIR", [
    ...espera(depois(72).indexOf("se existir") === 80 && antes(108).indexOf("/grill") === 120, "as distancias do proprio teste"),
    ...espera(classifica("r.md", depois(72), "grill") === "ISENTA", "a 80 depois"),
    ...espera(classifica("r.md", depois(73), "grill") === "DECIDIR", "a 81 depois"),
    ...espera(classifica("r.md", antes(108), "grill") === "ISENTA", "a 120 antes"),
    ...espera(classifica("r.md", antes(109), "grill") === "DECIDIR", "a 121 antes"),
  ]);
  // As tres tabelas de entrada, cada uma (tirar uma de `TABELAS` cai aqui), e o `AGENTS.md` so pela LISTA: uma frase
  // dele que mande para o `/grill` e DECIDIR, e uma com o token fora da lista nao e TABELA.
  registarResultado("refs: TABELA no GEMINI e no guia; no AGENTS.md so a lista, a prosa vai a DECIDIR (#529)", [
    ...espera(classifica("GEMINI.md", TABELA_CLAUDE, "grill") === "TABELA", "a linha da tabela do GEMINI.md"),
    ...espera(classifica("src/docs/agent-guide.md", "| **`/grill`** | Interrogar | x |", "grill") === "TABELA", "a linha da tabela do guia"),
    ...espera(classifica("AGENTS.md", "Num ticket L, corre o `/grill` antes do plano.", "grill") === "DECIDIR", "a prosa do AGENTS.md"),
    ...espera(classifica("AGENTS.md", "Comeca pelo `setup` deste projeto.", "setup") === null, "o token fora da lista"),
    // Controlo: a mesma prosa noutro ficheiro tambem e DECIDIR (a regra e a mesma), e fora das tabelas nao e TABELA.
    ...espera(classifica(".agent/rules/x.md", "| **`/grill`** | Interrogar | x |", "grill") === "DECIDIR", "uma tabela fora das de entrada"),
  ]);
  // O singular e de UM workflow: com outro entre os dois, isenta esse e nao este. O plural cobre a lista.
  registarResultado("refs: um \"se existir\" singular nao isenta o workflow vizinho; o plural cobre a lista", [
    ...espera(classifica("r.md", "`/refactor` -> `/design-review` (se existir)", "refactor") === "DECIDIR", "o refactor antes do design-review"),
    ...espera(classifica("r.md", "`/refactor` -> `/design-review` (se existir)", "design-review") === "ISENTA", "o design-review"),
    ...espera(classifica("r.md", "o `/audit` e o `/security-tests` correm se existirem", "audit") === "ISENTA", "o plural"),
    // Controlo do plural: o mesmo texto no singular ja nao cobre o primeiro.
    ...espera(classifica("r.md", "o `/audit` e o `/security-tests` correm se existir", "audit") === "DECIDIR", "o singular"),
  ]);
  // `TP1`: a isencao e por workflow. Um `/refactor` a 200 caracteres do "se existir" do `/grill` conta a parte.
  const linhaDupla = `o \`/grill\` (se existir) ${"y".repeat(200)} e o \`/refactor\` depois`;
  registarResultado("refs: a isencao e por workflow, nao por linha (TP1)", [
    ...espera(classifica("r.md", linhaDupla, "grill") === "ISENTA", "o grill"),
    ...espera(classifica("r.md", linhaDupla, "refactor") === "DECIDIR", "o refactor, longe do 'se existir'"),
  ]);
  registarResultado("refs: `review-why.md`, `/design-review` e `/grill-x` nao contam para outro nome", [
    ...espera(ocorrencias("ver src/docs/review-why.md", "review").length === 0, "review-why.md"),
    ...espera(ocorrencias("o `/design-review` depois", "review").length === 0, "/design-review"),
    ...espera(ocorrencias("o /grill-x novo", "grill").length === 0, "/grill-x"),
    ...espera(ocorrencias("o `/review` e o `.agent/workflows/review.md`", "review").length === 2, "controlo: as duas formas contam"),
  ]);
  // O nome vem da linha de comando (CodeQL js/regex-injection): e literal, nunca um padrao.
  registarResultado("refs: o nome e literal — `gr.ll` nao casa `/grill`, e `(a+)+` nao rebenta", [
    ...espera(ocorrencias("o /grill aqui", "gr.ll").length === 0, "gr.ll casou /grill"),
    ...espera(ocorrencias("o /gr.ll aqui", "gr.ll").length === 1, "controlo: o literal /gr.ll conta"),
    ...espera(ocorrencias("o /aaaa aqui", "(a+)+").length === 0, "(a+)+ casou"),
  ]);

  // --- O script --------------------------------------------------------------------------------------------------------
  const grill = corre({ ...BASE, ".agent/rules/x.md": `${PROSA}\n${ISENTA}\n` }, ["grill"]);
  registarResultado("refs: o script lista os tres grupos e conta os DECIDIR (#529)", [
    ...espera(grill.code === 0, `exit ${grill.code}: ${grill.out.slice(0, 300)}`),
    ...espera(/TABELA[^\n]*\n\s+CLAUDE\.md:5 /.test(grill.out), "a linha da tabela do CLAUDE.md em TABELA"),
    ...espera(/ISENTA[^\n]*\n\s+\.agent\/rules\/x\.md:2 /.test(grill.out), "a linha com 'se existir' em ISENTA"),
    ...espera(/DECIDIR[^\n]*\n\s+\.agent\/rules\/x\.md:1 /.test(grill.out), "a prosa em DECIDIR"),
    ...espera(grill.out.includes("/grill: 1 a decidir"), "a contagem"),
    ...espera(!grill.out.includes("essencial"), "controlo do essencial: o grill nao e essencial"),
  ]);
  const plan = corre(BASE, ["plan"]);
  registarResultado("refs: um essencial corre, com a linha 'nao se apaga'", espera(plan.code === 0 && plan.out.includes("essencial — nao se apaga"), plan.out.slice(0, 300)));

  const semGrill = { ...BASE };
  delete semGrill[".agent/workflows/grill.md"];
  const falta = corre(semGrill, ["--em-falta"]);
  const naoFalta = corre(BASE, ["--em-falta"]);
  registarResultado("refs: --em-falta lista o que o projeto nao tem; controlo — com ele, nao", [
    ...espera(falta.code === 0 && /em falta: \d+ workflow\(s\) do template \([^)]*\bgrill\b/.test(falta.out), falta.out.slice(0, 300)),
    ...espera(naoFalta.code === 0 && !/em falta: [^\n]*\bgrill\b/.test(naoFalta.out), naoFalta.out.slice(0, 300)),
  ]);

  // As recusas: exit 2 E a mensagem de cada uma. Cada uma com o caso que passa ao lado.
  const recusa = (nome, r, texto) => registarResultado(`refs: recusa — ${nome}`, espera(r.code === 2 && r.out.includes(texto), `exit ${r.code}: ${r.out.slice(0, 300)}`));
  recusa("sem argumentos", corre(BASE, []), "sem argumentos");
  recusa("--help (#730)", corre(BASE, ["--help"]), "argumento desconhecido: --help");
  recusa("--xpto", corre(BASE, ["--xpto", "grill"]), "argumento desconhecido: --xpto");
  recusa("--em-falta com um nome", corre(BASE, ["--em-falta", "grill"]), "use um ou o outro");
  recusa("um nome que nao e workflow (gralha)", corre(BASE, ["gril"]), "`gril` nao e um workflow do template nem deste projeto");
  recusa("uma raiz sem pontos de entrada", corre({ ".agent/workflows/grill.md": "# g\n" }, ["grill"]), "nao encontrei os pontos de entrada");
  // O controlo das duas ultimas: um workflow so do projeto (nao do template) corre; com o AGENTS.md so, tambem.
  const doProjeto = corre({ ...BASE, ".agent/workflows/meu.md": "# meu\n" }, ["meu"]);
  const soAgents = corre({ "AGENTS.md": "`grill`\n", ".agent/workflows/grill.md": "# g\n" }, ["grill"]);
  registarResultado("refs: controlo — um workflow do projeto corre, e uma raiz so com o AGENTS.md tambem", [
    ...espera(doProjeto.code === 0, `meu: exit ${doProjeto.code}`),
    ...espera(soAgents.code === 0, `so AGENTS.md: exit ${soAgents.code}`),
  ]);

  // No template, os 14 existem: `--em-falta` da 0. Num derivado nao se afirma (um `minimo` tem falta de nove).
  if (!ehDerivado((rel) => leOuNull(join(ROOT, rel)))) {
    const t = spawnSync(process.execPath, [SCRIPT, "--em-falta"], { encoding: "utf8" });
    registarResultado("refs: no template, --em-falta da 0", espera(t.status === 0 && t.stdout.includes("em falta: 0 workflow(s)"), `${t.status}: ${t.stdout.slice(0, 300)}`));
  }
}
