/**
 * Testes da receita "trazer de volta um workflow" (`src/docs/agent-guide.md` §5, #529, #367) — {{PROJECT_NAME}}
 *
 * A receita e prosa que o AGENTE segue; aqui aplica-se COMO ESTA ESCRITA (os passos 3, 4, 5 e 7: copiar do `$TPL`, as
 * linhas pelo `grep` ancorado em tabela, os placeholders, a contagem), sobre um derivado que a poda da §2.6 deixou sem
 * o workflow (`podaWorkflows`, `lib/ciclo-workflows.mjs`), e o `check-doc-versions` real diz se o projeto ficou inteiro.
 * O `$TPL` e esta raiz: so o template tem os workflows podaveis E os placeholders por substituir.
 *
 * Quatro workflows, cada um por uma razao: o `grill` (o caso do #529), o `audit` (citado tambem FORA das tabelas — o
 * `grep` ancorado nao o pode trazer duas vezes), o `e2e-tests` (a linha dele no guia traz um placeholder: sem o
 * substituir na linha, o Guard 13 reprova) e o `setup` (o 1.o de cada tabela e da lista do `AGENTS.md`: o ramo "sem
 * nenhuma anterior" da receita). O derivado e como um real: sem o `BOOTSTRAP.md`; e um caso sem a pasta do Gemini.
 * A posicao segue a receita so pela tabela (a linha anterior que exista, ou o separador); o passo 6 (as adaptacoes da
 * §2.6) e o 8 (`grava-marca`) nao se provam aqui — o 6 e prosa, o 8 tem as suas suites.
 *
 * Controlos, cada um tira UM passo: sem os wrappers (Guard 6), sem a linha do `CLAUDE.md` (Guard 7), sem o token do
 * `AGENTS.md` (Guard 9a), sem a contagem (Guard 12e), com o placeholder na linha do guia (Guard 13).
 *
 * Limite, escrito: prova que a receita CHEGA, nao que o agente a segue.
 *
 * Num derivado salta, visivel e contado: este projeto nao tem a fonte (o template com os placeholders).
 *
 * NAO e um entry point: o `test-guards.mjs` descobre-o em disco e chama `registar()`.
 */
import { join, dirname } from "path";
import { pathToFileURL } from "url";
import { readFileSync, writeFileSync, existsSync, readdirSync, rmSync } from "fs";
import { test, registarResultado, ROOT } from "./harness/test-harness.mjs";
import { bootstrapado } from "./harness/projeto-derivado.mjs";
import { leOuNull } from "../lib/ficheiros.mjs";
import { ehDerivado } from "../lib/derivado.mjs";
import { podaWorkflows } from "../lib/ciclo-workflows.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-trazer-de-volta.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

/** O valor que o `bootstrapado()` pos em cada placeholder: o "valor que o projeto ja usa" da receita. */
const VALOR = "VALOR";
/** A regex do Guard 13, escapada (o literal nao se escreve num `.mjs`: o bootstrap substitui-o). O `{{args}}` fica. */
const PLACEHOLDER = /\{\{(?!args\})[A-Z_]+\}\}/g;

/** O separador de uma tabela markdown (`| --- | :--- |`). */
const SEPARADOR = /^\|[\s:|-]+$/;
const tpl = (rel) => readFileSync(join(ROOT, rel), "utf8");
const subst = (s) => s.replace(PLACEHOLDER, VALOR);
const conta = (dir) => readdirSync(join(dir, ".agent/workflows")).filter((f) => f.endsWith(".md")).length;

/** Os `.md` que o `grep` da contagem (`BOOTSTRAP.md` §2.6) varre: `README.md .agent/ src/docs/ *.md`. */
function mdsDaContagem(dir) {
  const r = [];
  const anda = (rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const sub = `${rel}/${e.name}`;
      if (e.isDirectory()) anda(sub);
      else if (e.name.endsWith(".md")) r.push(sub);
    }
  };
  for (const d of [".agent", "src/docs"]) if (existsSync(join(dir, d))) anda(d);
  return [...r, ...readdirSync(dir).filter((f) => f.endsWith(".md"))];
}

/**
 * A receita, passo a passo. `salta` tira UM passo (o controlo): `wrappers`, `claude`, `agents`, `contagem`, ou
 * `placeholder-na-linha` (as linhas do passo 4 copiadas sem o passo 5).
 */
export function trazDeVolta(dir, w, salta = null) {
  const antes = conta(dir);
  // Passo 3: o workflow e os wrappers, so para as pastas que o projeto tem (o passo 5 ja aplicado ao copiar).
  writeFileSync(join(dir, `.agent/workflows/${w}.md`), subst(tpl(`.agent/workflows/${w}.md`)));
  if (salta !== "wrappers") {
    for (const rel of [`.claude/commands/${w}.md`, `.gemini/commands/${w}.toml`]) {
      if (!existsSync(join(dir, dirname(rel))) || !existsSync(join(ROOT, rel))) continue;
      writeFileSync(join(dir, rel), subst(tpl(rel)));
    }
  }
  // Passo 4: as linhas, pelo `grep` da receita, cada uma a seguir a do workflow que a precede no template.
  const ancoras = {
    "CLAUDE.md": new RegExp(`^\\|.*\\.agent/workflows/${w}\\.md`),
    "GEMINI.md": new RegExp(`^\\|.*\\.agent/workflows/${w}\\.md`),
    "src/docs/agent-guide.md": new RegExp(`^\\|.*\`/${w}\``),
  };
  for (const [rel, re] of Object.entries(ancoras)) {
    if (rel === "CLAUDE.md" && salta === "claude") continue;
    const proj = leOuNull(join(dir, rel));
    if (proj === null) continue;
    const linhas = proj.split("\n");
    const doTpl = tpl(rel).split("\n");
    doTpl.forEach((l, i) => {
      if (!re.test(l)) return;
      const nova = salta === "placeholder-na-linha" ? l : subst(l);
      // Para tras, SO pela tabela: a linha que a precede la; faltando, a anterior; sem nenhuma, depois do separador.
      for (let j = i - 1; j > 0 && doTpl[j].startsWith("|"); j--) {
        if (SEPARADOR.test(doTpl[j])) {
          const k = linhas.indexOf(subst(doTpl[j - 1]));
          if (k >= 0 && SEPARADOR.test(linhas[k + 1] ?? "")) {
            linhas.splice(k + 2, 0, nova);
            return;
          }
          break;
        }
        const k = linhas.indexOf(subst(doTpl[j]));
        if (k >= 0) {
          linhas.splice(k + 1, 0, nova);
          return;
        }
      }
      throw new Error(`${rel}: a tabela do template nao tem onde por a linha de ${w} no projeto`);
    });
    writeFileSync(join(dir, rel), linhas.join("\n"));
  }
  // O token do `AGENTS.md`, a seguir ao que o precede na lista do template.
  if (salta !== "agents") {
    const lista = tpl("AGENTS.md").split("\n").find((l) => l.includes(`\`${w}\``) && l.includes(" · "));
    const tokens = [...lista.matchAll(/`([\w-]+)`/g)].map((m) => m[1]);
    const antesDele = tokens.slice(0, tokens.indexOf(w)).reverse();
    const proj = readFileSync(join(dir, "AGENTS.md"), "utf8").split("\n");
    const i = proj.findIndex((l) => l.includes(" · ") && tokens.some((t) => t !== w && l.includes(`\`${t}\``)));
    if (i < 0) throw new Error(`AGENTS.md: sem a lista de workflows para o token de ${w}`);
    const p = antesDele.find((x) => proj[i].includes(`\`${x}\``));
    // Sem nenhum antes dele (o 1.o da lista), entra antes do primeiro token.
    if (p !== undefined) proj[i] = proj[i].replace(`\`${p}\``, `\`${p}\` · \`${w}\``);
    else proj[i] = proj[i].replace(/`[\w-]+`/, (t) => `\`${w}\` · ${t}`);
    writeFileSync(join(dir, "AGENTS.md"), proj.join("\n"));
  }
  // Passo 7: a contagem "N workflows" sobe 1, nos `.md` que o `grep` da §2.6 varre.
  if (salta !== "contagem") {
    const depois = conta(dir);
    const re = new RegExp(`\\b${antes} (workflows|comandos|commands)\\b`, "g");
    for (const rel of mdsDaContagem(dir)) {
      const c = readFileSync(join(dir, rel), "utf8");
      const novo = c.replace(re, `${depois} $1`);
      if (novo !== c) writeFileSync(join(dir, rel), novo);
    }
  }
}

/** O projeto tem o `w` de volta, nos quatro sitios (sem isto, o derivado podado tambem dava 0 avisos). */
function deVolta(dir, w) {
  const falta = [];
  if (!existsSync(join(dir, `.agent/workflows/${w}.md`))) falta.push("o workflow");
  if (!readFileSync(join(dir, "CLAUDE.md"), "utf8").includes(`.agent/workflows/${w}.md`)) falta.push("a linha do CLAUDE.md");
  if (!readFileSync(join(dir, "AGENTS.md"), "utf8").includes(`\`${w}\``)) falta.push("o token do AGENTS.md");
  if (!readFileSync(join(dir, "src/docs/agent-guide.md"), "utf8").includes(`\`/${w}\``)) falta.push("a linha do guia");
  if (falta.length) throw new Error(`${w} nao voltou: falta ${falta.join(", ")}`);
}

/** Um derivado do template, podado sem `w`, e a receita aplicada (com `salta`, sem um passo). Como um derivado real,
 *  sem o `BOOTSTRAP.md` (apagado no fim do bootstrap: a §2.6 vem do `$TPL`); `semGemini`, sem a pasta do Gemini. */
const cenario = (w, salta = null, { semGemini = false } = {}) => (dir) => {
  bootstrapado(dir, VALOR);
  rmSync(join(dir, ".agent/BOOTSTRAP.md"), { force: true });
  if (semGemini) rmSync(join(dir, ".gemini"), { recursive: true, force: true });
  podaWorkflows(dir, [w]);
  if (existsSync(join(dir, `.agent/workflows/${w}.md`))) throw new Error(`a poda nao tirou o ${w}`);
  trazDeVolta(dir, w, salta);
  // Num controlo, o passo tirado falta de proposito: ai so se exige o workflow de volta.
  if (salta === null) deVolta(dir, w);
  else if (!existsSync(join(dir, `.agent/workflows/${w}.md`))) throw new Error(`${w} nao voltou`);
};

export function registar() {
  const ler = (rel) => leOuNull(join(ROOT, rel));
  const CASOS = 10;
  if (ehDerivado(ler)) {
    console.log(`  SKIP  trazer de volta: ${CASOS} casos — a prova corre no template: este projeto nao tem a fonte (os workflows podaveis com os placeholders)`);
    // Um modulo que nao regista nada reprova no registo de suites — e o salto e uma decisao que
    // se afirma: aqui o projeto e derivado (o `ehDerivado` acima), e os casos nao correram.
    registarResultado("trazer de volta: num derivado salta com SKIP visivel, e nenhum caso corre", ehDerivado(ler) ? [] : ["nao e derivado"]);
    return;
  }
  let corridas = 0;
  const caso = (nome, mutate, expect) => {
    corridas++;
    test(nome, mutate, expect);
  };
  // O `setup` e o 1.o de cada tabela: a linha entra logo depois do separador (o ramo "sem nenhuma" da receita).
  for (const w of ["grill", "audit", "e2e-tests", "setup"]) {
    caso(`trazer de volta: o \`${w}\` podado volta pela receita, e os doc guards ficam calados`, cenario(w), { code: 0 });
  }
  caso("trazer de volta: num projeto sem `.gemini/`, so o wrapper do Claude, e calado", cenario("grill", null, { semGemini: true }), { code: 0, includes: [".gemini/commands — pasta ausente"], excludes: ["sem wrapper em .gemini/commands"] });
  caso("trazer de volta: controlo — sem os wrappers, o Guard 6 reprova", cenario("grill", "wrappers"), { code: 1, includes: ['Workflow "grill" sem wrapper em .claude/commands', 'Workflow "grill" sem wrapper em .gemini/commands'] });
  caso("trazer de volta: controlo — sem a linha do CLAUDE.md, o Guard 7 reprova", cenario("grill", "claude"), { code: 1, includes: ['Workflow "grill" nao listado na tabela de CLAUDE.md/GEMINI.md'] });
  caso("trazer de volta: controlo — sem o token do AGENTS.md, o Guard 9a reprova", cenario("grill", "agents"), { code: 1, includes: ['Workflow "grill" nao listado em AGENTS.md'] });
  caso("trazer de volta: controlo — sem a contagem, o Guard 12e reprova", cenario("grill", "contagem"), { code: 1, includes: ["workflows\" mas existem"] });
  caso("trazer de volta: controlo — o placeholder deixado na linha do guia, o Guard 13 reprova", cenario("e2e-tests", "placeholder-na-linha"), { code: 1, includes: ["src/docs/agent-guide.md: placeholder(s) nao substituido(s)"] });
  // O controlo do SKIP: no template nunca salta.
  registarResultado(`trazer de volta: no template correu (${CASOS} casos, cada um com o check-doc-versions real)`, corridas === CASOS ? [] : [`correram ${corridas} de ${CASOS}`]);
}
