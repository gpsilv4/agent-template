/**
 * Quem cita um workflow, e como — {{PROJECT_NAME}}
 *
 * Antes de apagar um workflow (`agent-guide.md` §5), a pergunta e "quem manda o agente para ele?". Um guard permanente
 * respondia-a em cada corrida, e num derivado `minimo` dava ~27 NOTEs que ninguem ia ler (medido a 21 dez, #529): a
 * resposta e a pedido, pelo `check-referencias-workflow.mjs`, e a classificacao vive aqui para o teste das frases do
 * fluxo (`tests-docs-essenciais.mjs`) usar a MESMA regra (`TP1`).
 *
 * Cada linha que cita `<w>` e uma de tres:
 *  - `TABELA`  — a linha de uma tabela de entrada (a regra da poda, `citaNaTabela`), ou a LISTA do `AGENTS.md` (a linha
 *                com " · " e o token; a poda tira so o token): mesmo com "se existir" continua a ser TABELA;
 *  - `ISENTA`  — um "se existir"/"if present" ate 120 caracteres ANTES da ocorrencia, ou ate 80 DEPOIS dela. O singular
 *                e de UM workflow: nao isenta se houver outro workflow entre os dois (em `/refactor -> /design-review (se
 *                existir)` o `refactor` e DECIDIR). O plural ("se existirem") cobre a lista que o precede;
 *  - `DECIDIR` — o resto: prosa que manda o agente para o workflow.
 *
 * Sem sitios de recusa: e leitura pura (a recusa vive no script).
 */
import { readdirSync, existsSync } from "fs";
import { join } from "path";
import { leOuNull } from "./ficheiros.mjs";
import { citaNaTabela } from "./ciclo-workflows.mjs";
import { literalEmRegex } from "./regex-literal.mjs";

/** Os PONTOS DE ENTRADA: sem nenhum deles na raiz, "0 referencias" nao quer dizer nada (o script recusa). */
export const PONTOS_DE_ENTRADA = ["CLAUDE.md", "AGENTS.md"];

/** As TABELAS DE ENTRADA que a poda reescreve (`podaWorkflows`); o `AGENTS.md` conta pela lista. */
const TABELAS = ["CLAUDE.md", "GEMINI.md", "src/docs/agent-guide.md"];

/** As formas de "se existir". Exportada: o controlo das linhas do fluxo (`tests-docs-essenciais.mjs`) tira-as (`TP8`). */
export const SE_EXISTIR = /se existir(?:em)?|if (?:it exists|present)/gi;
/** Qualquer workflow citado: `/<nome>` no inicio de uma palavra, ou `.agent/workflows/<nome>.md`. */
const QUALQUER = /(?:^|(?<=[\s`(]))\/[a-z][\w-]*(?![\w-])|\.agent\/workflows\/[\w-]+\.md/g;
export const JANELA = { antes: 120, depois: 80 };

/** As posicoes de `/<w>` no inicio de uma palavra, ou de `.agent/workflows/<w>.md`. `review-why.md` e `/design-review`
 *  nao contam para `review`; `/grill-x` nao conta para `grill`. */
export function ocorrencias(linha, w) {
  // O nome vem da linha de comando: escapado, `gr.ll` e literal e nao casa `/grill` (CodeQL js/regex-injection).
  const e = literalEmRegex(w);
  const re = new RegExp(`(?:^|(?<=[\\s\`(]))/${e}(?![\\w-])|\\.agent/workflows/${e}\\.md`, "g");
  return [...linha.matchAll(re)].map((m) => m.index);
}

/** Alguma das `posicoes` tem um "se existir" na janela (ate 120 antes dela, ate 80 depois)? Um singular com outro
 *  workflow entre os dois e desse outro, nao deste. */
export function isentaPerto(linha, posicoes) {
  const se = [...linha.matchAll(SE_EXISTIR)].map((m) => ({ s: m.index, plural: m[0] === "se existirem" }));
  const todos = [...linha.matchAll(QUALQUER)].map((m) => m.index);
  const entre = (a, b) => todos.some((q) => q > Math.min(a, b) && q < Math.max(a, b));
  return posicoes.some((p) => se.some(({ s, plural }) => s - p <= JANELA.depois && p - s <= JANELA.antes && (plural || !entre(p, s))));
}

/** `TABELA`, `ISENTA`, `DECIDIR`, ou `null` se a linha nao cita `w`. */
export function classifica(rel, linha, w) {
  if (rel === "AGENTS.md" && linha.includes(" · ") && linha.includes(`\`${w}\``)) return "TABELA";
  if (TABELAS.includes(rel) && citaNaTabela(linha, w)) return "TABELA";
  const pos = ocorrencias(linha, w);
  if (pos.length === 0) return null;
  return isentaPerto(linha, pos) ? "ISENTA" : "DECIDIR";
}

/** Os ficheiros de INSTRUCOES que existem na raiz, sem os `*-why.md` e os `*-archive.md` (evidencia, nao instrucao). */
export function ficheirosLidos(raiz) {
  const pasta = (d, ext) => {
    try {
      return readdirSync(join(raiz, d)).filter((f) => f.endsWith(ext)).sort().map((f) => `${d}/${f}`);
    } catch {
      return [];
    }
  };
  return [
    ...pasta(".agent/rules", ".md"),
    ...pasta(".agent/workflows", ".md"),
    "CLAUDE.md",
    "GEMINI.md",
    "AGENTS.md",
    "CONTRIBUTING.md",
    ...pasta(".cursor/rules", ".mdc"),
    ".github/copilot-instructions.md",
    "src/docs/agent-guide.md",
  ].filter((rel) => !/-(?:why|archive)\.md$/.test(rel) && existsSync(join(raiz, rel)));
}

/** Cada linha que cita `w`, classificada: `{ rel, n, linha, tipo }`. O proprio `.agent/workflows/<w>.md` nao conta. */
export function referencias(raiz, w, lidos = ficheirosLidos(raiz)) {
  const r = [];
  for (const rel of lidos) {
    if (rel === `.agent/workflows/${w}.md`) continue;
    (leOuNull(join(raiz, rel)) ?? "").split("\n").forEach((linha, i) => {
      const tipo = classifica(rel, linha, w);
      if (tipo !== null) r.push({ rel, n: i + 1, linha, tipo });
    });
  }
  return r;
}
