/**
 * O ciclo de vida de um workflow num projeto: podar, e o que sai com ele — {{PROJECT_NAME}}
 *
 * Um workflow nao e so o `.agent/workflows/<w>.md`: tem os dois wrappers, uma linha em cada tabela dos pontos de
 * entrada (Guards 7, 9a, 9b), e entra nas citacoes do NUMERO de workflows (Guard 12e). Tirar um e tirar tudo isso,
 * senao o projeto fica vermelho. Vivem aqui as tres maneiras de o fazer, para serem UMA (`TP1`):
 *  - `podaWorkflows`: a poda do `BOOTSTRAP.md` §2.6, que o `simulate-derived` e os testes do Guard 25 reproduzem
 *    (movido de `lib/derivado-maduro.mjs`, que o importa daqui, #529);
 *  - `workflowRetirado`: o que a 2b manda TIRAR das tabelas quando um workflow sai do template (#367), lido do projeto
 *    ANTES de nada mudar;
 *  - `aplicaRemovidos`: as remocoes propostas, aplicadas na COPIA da 2b e do simulador (num projeto real aprovam-se uma
 *    a uma). Saindo um workflow, TODAS as citacoes do numero passam ao total do disco, as recem-copiadas incluidas: e o
 *    que o §2 manda, e por isso um 12e com outra causa (um workflow novo) nao aparece na 2b — sem nenhum a sair, aparece.
 *
 * Nao tem sitios de recusa: le e escreve so na copia que lhe passam.
 */
import { writeFileSync, readdirSync, rmSync, unlinkSync } from "fs";
import { join } from "path";
import { leOuNull } from "./ficheiros.mjs";

/** O nome do workflow em `.agent/workflows/<w>.md`, ou `null` noutro caminho. */
export const workflowDe = (caminho) => /^\.agent\/workflows\/([\w-]+)\.md$/.exec(caminho)?.[1] ?? null;

/** O workflow de um wrapper (`.claude/commands/<w>.md`, `.gemini/commands/<w>.toml`), ou `null` noutro caminho. */
export const workflowDoWrapper = (caminho) => /^\.(?:claude\/commands\/([\w-]+)\.md|gemini\/commands\/([\w-]+)\.toml)$/.exec(caminho)?.slice(1).find(Boolean) ?? null;

/** Uma LINHA DE TABELA que cita o workflow `w`: pelo caminho (CLAUDE, GEMINI) ou por `/<w>` (o guia). So as que comecam
 *  por `|`: a prosa que o cita (o paragrafo "Como sao invocados" do guia cita o `/plan`) nao e uma linha a tirar. */
export const citaNaTabela = (l, w) => l.trimStart().startsWith("|") && (l.includes(`workflows/${w}.md`) || l.includes(`\`/${w}\``));

/** Poda workflows como a §2.6 manda: o ficheiro, os dois wrappers, as linhas das tabelas, e as citacoes do NUMERO
 *  (o Guard 12e reprova se ficarem). Devolve quantos ficam. */
export function podaWorkflows(dir, podar) {
  const apaga = (rel) => {
    try {
      unlinkSync(join(dir, rel));
    } catch {
      /* um wrapper que a copia nao tem: nada a podar */
    }
  };
  for (const w of podar) {
    for (const rel of [`.agent/workflows/${w}.md`, `.claude/commands/${w}.md`, `.gemini/commands/${w}.toml`]) apaga(rel);
    for (const rel of ["CLAUDE.md", "GEMINI.md", "src/docs/agent-guide.md"]) {
      const c = leOuNull(join(dir, rel));
      if (c !== null) writeFileSync(join(dir, rel), c.split("\n").filter((l) => !citaNaTabela(l, w)).join("\n"));
    }
    const agents = leOuNull(join(dir, "AGENTS.md"));
    if (agents !== null) writeFileSync(join(dir, "AGENTS.md"), agents.replace(`\`${w}\` · `, "").replace(` · \`${w}\``, ""));
  }
  // A §2.6 manda acertar as citacoes do NUMERO de workflows; o Guard 12e reprova se ficarem.
  let n = 0;
  try {
    n = readdirSync(join(dir, ".agent/workflows")).filter((f) => f.endsWith(".md")).length;
  } catch {
    /* uma copia sem a pasta (a fixture minima): nada a contar, nada a acertar */
  }
  if (n > 0) for (const rel of ["README.md", ".agent/BOOTSTRAP.md", ".agent/rules/scripts-guide.md", "CLAUDE.md", "GEMINI.md", "AGENTS.md", "src/docs/agent-guide.md"]) {
    const c = leOuNull(join(dir, rel));
    if (c !== null) writeFileSync(join(dir, rel), c.replace(/\b\d+ (workflows|comandos|commands)\b/g, `${n} $1`));
  }
  return n;
}

/**
 * Um workflow que SAIU do template (#367), como a 2b o lista: as linhas do PROJETO que o citam nas tabelas de entrada,
 * que o §2 tem de TIRAR (o motor nao escreve nos pontos de entrada, que sao do projeto). No `AGENTS.md`, uma lista numa
 * so linha, so o token. Lido antes de qualquer remocao; `{}` para um caminho que nao e um workflow.
 * @returns {{linhas?: {ficheiro: string, linha: string, onde?: string}[]}}
 */
export function workflowRetirado(dir, caminho) {
  const w = workflowDe(caminho);
  if (w === null) return {};
  const linhas = [];
  for (const ficheiro of ["CLAUDE.md", "GEMINI.md", "src/docs/agent-guide.md"]) {
    for (const l of (leOuNull(join(dir, ficheiro)) ?? "").split("\n")) if (citaNaTabela(l, w)) linhas.push({ ficheiro, linha: l });
  }
  if ((leOuNull(join(dir, "AGENTS.md")) ?? "").includes(`\`${w}\``)) linhas.push({ ficheiro: "AGENTS.md", linha: `\`${w}\``, onde: "na lista de workflows, so o token" });
  return { linhas };
}

/** As remocoes propostas, aplicadas numa COPIA: um ficheiro sai; um workflow sai com as linhas e o numero (a poda). */
export function aplicaRemovidos(dir, removidos) {
  for (const { caminho } of removidos) rmSync(join(dir, caminho), { force: true });
  const ws = removidos.map(({ caminho }) => workflowDe(caminho)).filter((w) => w !== null);
  if (ws.length) podaWorkflows(dir, ws);
}
