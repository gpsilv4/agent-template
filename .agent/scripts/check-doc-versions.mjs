/**
 * Doc Guards — {{PROJECT_NAME}}
 *
 * Guards de consistencia de documentacao que correm SEMPRE (sem config):
 *   1. Orcamento de bytes das rules sempre-carregadas (`.agent/rules/*`) — o contexto
 *      do agente e finito; rules que incham degradam foco e custam tokens a cada sessao.
 *   2. Paridade CLAUDE.md === GEMINI.md (normalizando a diferenca de sintaxe `@./`) —
 *      sao espelhos; tocar so num e erro recorrente.
 *   3. Versao do `package.json` === ultima entrada de `src/docs/CHANGELOG.md`.
 *   4. Scanner de termos obsoletos/banidos nos docs vivos (config em BANNED).
 *   5. .nvmrc existe e tem uma versao plausivel.
 *   6. Paridade workflows <-> wrappers (.claude/commands + .gemini/commands): cada workflow
 *      tem os dois wrappers e vice-versa — apanha "adicionei um workflow e esqueci o wrapper".
 *   7. Cada workflow esta listado na tabela de CLAUDE.md/GEMINI.md — apanha drift da lista.
 *
 * E guards CONFIGURAVEIS (opcional): versoes de dependencias documentadas vs package.json (config em CHECKS).
 *
 * DOIS PRINCIPIOS, aprendidos de defeitos reais:
 *   a) Caminhos ancorados a RAIZ DO REPO, nao ao cwd. Antes, correr o script de um
 *      subdiretorio desligava todos os guards e imprimia "todos passaram" com exit 0.
 *   b) Skip e SEMPRE visivel. Um guard que nao corre imprime `SKIP`; nunca desaparece.
 *      "Nao havia nada para verificar" nao pode ser indistinguivel de "verifiquei e esta bem".
 *
 * Uso:
 *   node .agent/scripts/check-doc-versions.mjs
 *
 * Sai com codigo != 0 se houver warnings (pode funcionar como gate no CI).
 * Testes: node .agent/scripts/tests/test-guards.mjs
 * Correr antes de commit e apos merge de Dependabot PRs. Opt-in no CI (descomentar em .github/workflows/ci.yml).
 */

import { readFileSync, readdirSync, existsSync } from "fs";
import { fileURLToPath, pathToFileURL } from "url";
import { dirname, resolve, join } from "path";
import { guardSettings } from "./guards/settings.mjs";
import { guardChangelogVersion, guardDependencyVersions, guardTemplateVersion } from "./guards/versions.mjs";
import { guardDerivedCounts } from "./guards/derived-counts.mjs";
import { guardMarca } from "./guards/marca.mjs";
import { guardRunners } from "./guards/runners.mjs";
import { guardPlaceholders } from "./guards/placeholders.mjs";
import { guardContextVirgem } from "./guards/context-virgem.mjs";
import { guardMcp } from "./guards/mcp.mjs";
import { guardEnvExemplo } from "./guards/env-example.mjs";
import { guardSdksDeAnalytics } from "./guards/sdks-analytics.mjs";
import { guardE2eConfig } from "./guards/e2e-config.mjs";
import { guardAntiPatternRefs, guardAntiPatternEvidence } from "./guards/anti-patterns.mjs";
import { guardFileSizes } from "./guards/sizes.mjs";
import { ehDerivado as ehDerivadoDe } from "./lib/derivado.mjs";
import { guardIsolamento } from "./guards/isolamento.mjs";
import { guardCitacoes } from "./guards/citacoes.mjs";
import { guardBudgets } from "./guards/budgets.mjs";
import { guardsDoProjeto } from "./guards/ligacao-proprios.mjs";

// --- Ancoragem a raiz do repo -------------------------------------------------
// Este ficheiro vive em <raiz>/.agent/scripts/, logo a raiz esta dois niveis acima.
// Sem isto, todos os caminhos abaixo eram relativos ao cwd e o script "passava"
// sem verificar nada quando corrido de qualquer outro diretorio.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

function listDir(path, ext) {
  try {
    return readdirSync(join(ROOT, path))
      .filter((f) => f.endsWith(ext))
      .map((f) => (ext ? f.slice(0, -ext.length) : f)) // sem extensao, o nome inteiro (`slice(0, -0)` e "", #749)
      .sort();
  } catch {
    return null; // pasta inexistente
  }
}

/** Caminhos (relativos a ROOT) de todos os ficheiros com `ext` dentro de `path`, em
 *  profundidade. `listDir` devolve nomes de UM nivel e sem extensao — serve os guards de
 *  paridade; este serve quem precisa de varrer uma arvore (ex: `guards/sizes.mjs`). */
function listTree(path, ext) {
  const base = join(ROOT, path);
  const out = [];
  const desce = (rel) => {
    let entradas;
    try {
      entradas = readdirSync(join(base, rel), { withFileTypes: true });
    } catch {
      // So a RAIZ ausente e "nao ha nada a varrer". Uma SUBPASTA que nao se consegue ler
      // desaparecia da varredura sem nada no ecra — "nao consegui ler" a passar por "nao ha
      // nada", que e o `TP2`. Aqui sobe, e quem chama decide.
      if (rel === "") return null;
      throw new Error(`nao consegui ler ${path}/${rel}`);
    }
    for (const e of entradas.sort((a, b) => a.name.localeCompare(b.name))) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) desce(r);
      else if (e.name.endsWith(ext)) out.push(`${path}/${r}`);
    }
    return out;
  };
  return desce("") === null ? null : out;
}

function read(path) {
  try {
    return readFileSync(join(ROOT, path), "utf8");
  } catch {
    return null; // ficheiro inexistente (distinto de ficheiro vazio, que devolve "")
  }
}

/** Le um ficheiro que TEM de ter conteudo. Vazio, so espacos ou so BOM avisa na hora e
 *  devolve `null`, para que os guards a jusante o tratem como ausente em vez de correrem
 *  sobre uma string vazia. Uma versao anterior acumulava os avisos e fazia flush num ponto
 *  fixo, pelo que qualquer chamada abaixo desse ponto ficava silenciosa; e `"   "` era
 *  truthy, activando guards que depois cuspiam avisos espurios. */
const blankPaths = new Set();
function readMeaningful(path) {
  const c = read(path);
  if (c === null) return null;
  if (c.replace(/^\uFEFF/, "").trim() === "") {
    warn(`${path} existe mas esta VAZIO — os guards que dependem dele nao tem o que verificar`);
    blankPaths.add(path);
    return null;
  }
  return c;
}
/** Mensagem honesta para um SKIP: distingue "nao existe" de "existe mas esta vazio". */
const why = (path) => (blankPaths.has(path) ? `${path} esta vazio` : `sem ${path}`);

let hasWarnings = false;
let guardsRun = 0;
let guardsSkipped = 0;
const warn = (msg) => {
  console.log(`  WARN  ${msg}`);
  hasWarnings = true;
};
const ok = (msg) => console.log(`  OK    ${msg}`);
const note = (msg) => console.log(`  NOTE  ${msg}`);
const skip = (msg) => {
  console.log(`  SKIP  ${msg}`);
  guardsSkipped++;
};

console.log("\n=== Doc Guards ===\n");
console.log(`  raiz: ${ROOT}\n`);

// --- Guards 1/1b/1c/1d: os orcamentos de bytes ---
// O que o agente carrega a cada sessao e o que ele paga a cada sessao. Extraidos para
// `guards/budgets.mjs` (o bloco mais coeso deste ficheiro, que passou o flag das 500 linhas);
// a entrada em `PARES` de `lib/pares.mjs` e obrigatoria, senao a varredura mede este
// ficheiro e reporta 100% a mentir.
/**
 * O projeto ja passou pelo bootstrap? E o discriminador PARTILHADO entre os guards que se
 * comportam de forma diferente no template e num projeto derivado.
 *
 * Porque nao `.agent/rules/business-logic.md` (a versao anterior): essa rule e um artefacto
 * de DOMINIO, gerado na Fase 2.2, e ha projetos legitimos que nao a geram (uma CLI, uma
 * lib). Medido: substituir os placeholders sem gerar as rules dava exit 0 com dois
 * `@import` pendurados e o Guard 13 — a unica rede de placeholders — desligado para sempre.
 *
 * `.agent/.template-version` e escrito pelo bootstrap no PRIMEIRO passo da Fase 2 e nao
 * depende de nenhuma escolha de dominio. A ausencia do `BOOTSTRAP.md` conta como segundo
 * sinal: o bootstrap manda apaga-lo no fim, e um projeto que o fez ja nao e o template.
 */
// A deteccao vive em `lib/derivado.mjs`: estava escrita aqui e no simulador de /upgrade,
// a mao, e o `simulate-derived.mjs` ia levar a terceira copia (`TP8`).
const ehDerivado = () => ehDerivadoDe(read);

// A config do PROJETO para os guards: os seus guards proprios e as suas pastas de scripts. Vive em
// `config/`, que o `/upgrade` nunca substitui (#176). Ausente (uma sandbox minima), fica o default.
const CFG_GUARDS = join(ROOT, ".agent/scripts/config/guards-do-projeto.mjs");
const { GUARDS = [], PASTAS_DE_SCRIPTS = [] } = existsSync(CFG_GUARDS) ? await import(pathToFileURL(CFG_GUARDS).href) : {};

guardsRun += guardBudgets({ read, warn, note, ok, skip, listDir, ehDerivado });

// --- Guard 2: CLAUDE.md === GEMINI.md (normalizando sintaxe de import) ---
// Gemini usa `@./path`, Claude/Cursor usa `@path`. Normalizar antes de comparar
// para apanhar drift de CONTEUDO sem falsos positivos na diferenca de sintaxe.
//
// A versao anterior normalizava `@[path]` — uma forma que **nao existe** na documentacao do
// Gemini CLI (o Memory Import Processor define `@./file.md`, `@../file.md` e `@/abs/path`).
// Consequencia provavel: o Gemini carregava o `GEMINI.md` e ZERO das rules importadas, e
// quatro guards certificavam a "paridade" sem que nada verificasse que ele carrega alguma
// coisa — paridade textual lida como paridade funcional, que e o `TP2`. O guard defendia a
// sintaxe errada como invariante.
//
// VERIFICADO com o `@google/gemini-cli` 0.59.0 (#40): a forma `@./` e honrada — os dois `ENOENT`
// que ele imprime num template por estrear sao a prova (`BOOTSTRAP.md`). Fica por verificar a forma
// `@x` sem `./`, que o `normalize` abaixo aceita (#195).
const claude = readMeaningful("CLAUDE.md");
const gemini = readMeaningful("GEMINI.md");
if (claude !== null && gemini !== null) {
  // Normaliza a sintaxe de import (@./x -> @x) e colapsa espacamento/padding
  // (as celulas do Gemini sao mais largas, logo o alinhamento das tabelas difere de forma cosmetica).
  const normalize = (s) =>
    s
      .replace(/^@\.\/(?=\S)/gm, "@")
      .split("\n")
      .map((l) => {
        const c = l.replace(/[ \t]+/g, " ").trimEnd();
        // Linhas separadoras de tabela (| --- | :--: |): colapsar traços para o nº nao importar
        return /^\|[\s:|-]+\|?$/.test(c.trim()) ? c.replace(/-+/g, "-") : c;
      })
      .join("\n");
  if (normalize(claude) === normalize(gemini)) {
    ok("CLAUDE.md === GEMINI.md (modulo sintaxe @./ do Gemini)");
  } else {
    warn("CLAUDE.md e GEMINI.md DIVERGEM (alem da sintaxe @./ do Gemini) — sao espelhos, sincroniza-os");
  }
  guardsRun++;
} else if (claude !== null || gemini !== null) {
  warn("Existe CLAUDE.md ou GEMINI.md mas nao o par — ambos devem existir");
  guardsRun++;
} else {
  warn("CLAUDE.md e GEMINI.md nao encontrados — sao os entry points do projeto");
  guardsRun++;
}

// --- Guard 3: package.json version === ultima versao do CHANGELOG ---
// Extraido para `guards/versions.mjs`.
guardsRun += guardChangelogVersion({ read, warn, ok, note, skip });
guardsRun += guardTemplateVersion({ read, warn, ok, skip, ehDerivado });
// --- Guard 25: a marca `.agent/.template-version` no formato de `lib/marca.mjs` (#722) ---
guardsRun += guardMarca({ read, warn, note, ok, skip, ehDerivado, listDir });
// --- Guard 4: termos obsoletos/banidos nos docs vivos ---
// Adicionar entradas conforme forem renomeados ficheiros/termos ou mudarem contagens.
// Exclui historico (*-archive.md, CHANGELOG.md).
const BANNED = [
  // { re: /nome-antigo-do-ficheiro/g, msg: "renomeado para nome-novo" },
];
const LIVING_DOCS = [
  "README.md",
  "CLAUDE.md",
  "GEMINI.md",
  ".agent/rules/core-rules.md",
  ".agent/rules/process-rules.md",
  ".agent/rules/anti-patterns.md",
];
if (BANNED.length === 0) {
  skip("Guard 4 (termos banidos) — lista BANNED vazia");
} else {
  for (const file of LIVING_DOCS) {
    const content = read(file);
    if (content === null) {
      skip(`Guard 4 em ${file} — ficheiro nao encontrado`);
      continue;
    }
    const lines = content.split("\n");
    for (const { re, msg } of BANNED) {
      // Regex NOVA por ficheiro: reutilizar um objeto com flag /g faz `.test()`
      // avancar `lastIndex` e perder matches nos ficheiros seguintes.
      const rx = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
      lines.forEach((line, i) => {
        rx.lastIndex = 0;
        if (rx.test(line)) warn(`${file}:${i + 1}: termo obsoleto encontrado — ${msg}`);
      });
    }
  }
  guardsRun++;
}

// --- Guard 5: .nvmrc existe e tem conteudo plausivel ---
// `read()` devolve "" para ficheiro vazio e null para inexistente — distinguir os dois,
// e validar o conteudo: um .nvmrc invalido quebra `node-version-file` nos 3 jobs de CI.
const nvmrc = read(".nvmrc");
if (nvmrc === null) {
  warn(".nvmrc nao encontrado — e a fonte unica da versao Node (CI le-a via node-version-file)");
} else {
  const v = nvmrc.trim();
  if (v === "") warn(".nvmrc esta vazio — `node-version-file` vai falhar no CI");
  else if (!/^(v?\d+(\.\d+)*|lts\/\*|lts\/[a-z]+|node)$/i.test(v)) warn(`.nvmrc = "${v}" — nao parece uma versao Node valida`);
  else ok(`.nvmrc = ${v}`);
}
guardsRun++;

// --- Guard 6: paridade workflows <-> wrappers (.claude/commands + .gemini/commands) ---
// So corre se as pastas de wrappers existirem (um projeto pode optar por nao as usar),
// mas a ausencia e SKIP visivel: antes, apagar uma pasta era indistinguivel do opt-out.
// Assume wrappers FLAT (sem subpastas de namespacing); ficheiros nao-comando nessas pastas
// contam como wrappers. Se usares namespacing/helpers, ajusta este guard.
const workflows = listDir(".agent/workflows", ".md");
const claudeCmds = listDir(".claude/commands", ".md");
const geminiCmds = listDir(".gemini/commands", ".toml");
if (!workflows) {
  warn(".agent/workflows/ nao encontrado — e a fonte unica dos comandos");
  guardsRun++;
} else {
  if (!claudeCmds) skip(".claude/commands — pasta ausente (opt-out?)");
  if (!geminiCmds) skip(".gemini/commands — pasta ausente (opt-out?)");
  if (claudeCmds || geminiCmds) {
    const wf = new Set(workflows);
    const checkSet = (cmds, label) => {
      if (!cmds) return;
      for (const w of workflows) if (!cmds.includes(w)) warn(`Workflow "${w}" sem wrapper em ${label}`);
      for (const c of cmds) if (!wf.has(c)) warn(`Wrapper "${c}" em ${label} sem workflow correspondente em .agent/workflows/`);
    };
    checkSet(claudeCmds, ".claude/commands");
    checkSet(geminiCmds, ".gemini/commands");
    if (claudeCmds && geminiCmds && claudeCmds.join() === geminiCmds.join() && claudeCmds.join() === workflows.join()) {
      ok(`workflows <-> wrappers em paridade (${workflows.length})`);
    }
    guardsRun++;
  }
}

// --- Guard 7: cada workflow esta listado na tabela de CLAUDE.md (== GEMINI.md via Guard 2) ---
// Fecha o drift da lista de workflows: o Guard 6 apanha wrappers em falta, este apanha
// um workflow adicionado mas esquecido na tabela dos ficheiros de entrada.
//
// Procura o CAMINHO COMPLETO, nao o nome do ficheiro. Com match por substring,
// "review.md" era satisfeito por "design-review.md" e "plan.md" por
// "implementation_plan.md" (importado em CLAUDE.md) — os dois workflows mais usados
// do fluxo ficavam permanentemente exemptos deste guard.
if (workflows && claude) {
  let missing = 0;
  for (const w of workflows) {
    if (!claude.includes(`.agent/workflows/${w}.md`)) {
      warn(`Workflow "${w}" nao listado na tabela de CLAUDE.md/GEMINI.md (esperado o caminho \`.agent/workflows/${w}.md\`)`);
      missing++;
    }
  }
  if (missing === 0) ok(`workflows listados nas tabelas de entrada (${workflows.length})`);
  guardsRun++;
} else {
  skip(`Guard 7 (workflows nas tabelas) — falta .agent/workflows/ ou ${why("CLAUDE.md")}`);
}

// --- Guard 8: os `@imports` de CLAUDE.md resolvem ---
// Um caminho com gralha era silencioso: o agente carregava menos contexto do que
// pensava, sem sinal nenhum. As duas rules geradas no bootstrap sao a excecao esperada — so no
// template: num derivado e um bootstrap a meio (#190).
const BOOTSTRAP_GENERATED = new Set([
  ".agent/rules/business-logic.md",
  ".agent/rules/pages-architecture.md",
]);
if (claude) {
  const imports = [...claude.matchAll(/^@(\S+)/gm)].map((m) => m[1]);
  if (imports.length === 0) {
    warn("CLAUDE.md sem nenhum `@import` — os ficheiros de regras/contexto nao serao carregados");
  } else {
    let broken = 0;
    let pending = 0;
    for (const path of imports) {
      if (read(path) !== null) continue;
      if (BOOTSTRAP_GENERATED.has(path) && !ehDerivado()) {
        skip(`@${path} — gerado no bootstrap, ainda nao existe`);
        pending++;
      } else {
        warn(`CLAUDE.md importa \`@${path}\` mas o ficheiro NAO EXISTE`);
        broken++;
      }
    }
    // Contar so os que RESOLVEM: antes dizia "11 @imports resolvem" logo a seguir a
    // dois SKIP de imports que nao resolviam.
    if (broken === 0) ok(`${imports.length - pending} de ${imports.length} @imports de CLAUDE.md resolvem`);
  }
  guardsRun++;
} else {
  skip(`Guard 8 (@imports) — ${why("CLAUDE.md")}`);
}

// --- Guard 9: workflows listados em AGENTS.md e agent-guide.md ---
// O Guard 7 cobre so o par CLAUDE/GEMINI. Estes dois ficheiros duplicam a mesma lista
// e nao tinham rede nenhuma. Os nomes sao delimitados por backticks nos dois formatos,
// o que da a fronteira exata (`review` nao casa com `design-review`).
const agentsMd = readMeaningful("AGENTS.md");
if (workflows && agentsMd) {
  let missing = 0;
  for (const w of workflows) {
    if (!agentsMd.includes(`\`${w}\``)) {
      warn(`Workflow "${w}" nao listado em AGENTS.md (esperado o token \`${w}\`)`);
      missing++;
    }
  }
  if (missing === 0) ok(`workflows listados em AGENTS.md (${workflows.length})`);
  guardsRun++;
} else {
  skip(`Guard 9a — ${why("AGENTS.md")}`);
}

const agentGuide = readMeaningful("src/docs/agent-guide.md");
if (workflows && agentGuide) {
  let missing = 0;
  for (const w of workflows) {
    if (!agentGuide.includes(`\`/${w}\``)) {
      warn(`Workflow "${w}" nao listado em src/docs/agent-guide.md (esperado \`/${w}\`)`);
      missing++;
    }
  }
  if (missing === 0) ok(`workflows listados em agent-guide.md (${workflows.length})`);
  guardsRun++;
} else {
  skip(`Guard 9b — ${why("src/docs/agent-guide.md")}`);
}

// --- Guard 10: cada wrapper aponta para o SEU workflow ---
// O Guard 6 valida existencia; este valida conteudo. Um wrapper vazio, ou a apontar
// para o workflow errado, passava — e core-rules.md exige ponteiros finos, verificavel.
if (workflows && (claudeCmds || geminiCmds)) {
  const WRAPPER_MAX_BYTES = 1000;
  let bad = 0;
  const checkPointer = (file, w, label) => {
    const content = read(file);
    if (content === null) return; // ausencia ja e apanhada pelo Guard 6
    if (!content.includes(`.agent/workflows/${w}.md`)) {
      warn(`Wrapper ${label} nao aponta para \`.agent/workflows/${w}.md\` — ponteiro fino em falta`);
      bad++;
    }
    // FINO tambem no tamanho (G-08 do #195): apontar nao chegava, e um wrapper com a logica copiada
    // la dentro passava. O maior tinha 434 bytes; acima do tecto, quase de certeza duplica o workflow.
    if (Buffer.byteLength(content) > WRAPPER_MAX_BYTES) {
      warn(`Wrapper ${label} tem ${Buffer.byteLength(content)} bytes (> ${WRAPPER_MAX_BYTES}) — a logica vive em \`.agent/workflows/${w}.md\`, nao no wrapper`);
      bad++;
    }
  };
  for (const w of workflows) {
    if (claudeCmds?.includes(w)) checkPointer(`.claude/commands/${w}.md`, w, `.claude/commands/${w}.md`);
    if (geminiCmds?.includes(w)) checkPointer(`.gemini/commands/${w}.toml`, w, `.gemini/commands/${w}.toml`);
  }
  if (bad === 0) ok("wrappers apontam para o workflow correspondente");
  guardsRun++;
} else {
  skip("Guard 10 (conteudo dos wrappers) — sem pastas de wrappers");
}

// --- Guard 11: sanidade do .claude/settings.json ---
// Extraido para `guards/settings.mjs` (eram 266 linhas). Os avisos vivem la, logo esse
// ficheiro esta registado em `PARES` no mutation-sweep.mjs.
guardsRun += guardSettings({ read, warn, ok, note, skip, listDir, ehDerivado });

// --- Guards 12 e 12c: contagens citadas em prosa como dados DERIVADOS ---
// Extraidos para `guards/derived-counts.mjs`.
guardsRun += guardDerivedCounts({ read, readMeaningful, warn, ok, skip, why, listDir, ehDerivado });
// --- Guard 13: placeholders esquecidos apos o bootstrap ---
// A unica verificacao que TODO projeto derivado precisa e a unica que era manual (um
// `git grep` na checklist do BOOTSTRAP). Extraida para `guards/placeholders.mjs`.
guardsRun += guardPlaceholders({ read, warn, ok, note, skip, listDir, ehDerivado });

// --- Guard 22: os runners do CI do template num so rotulo fixo (#488) ---
guardsRun += guardRunners({ read, warn, ok, skip, listDir, ehDerivado });

// --- Guard 21: no TEMPLATE, `.agent/context/` esta por estrear ---
// O par do Guard 13, e o inverso dele: aquele so corre DEPOIS do bootstrap, este so ANTES.
// Nada media a promessa central deste repo — um agente escreveu 189 linhas de planeamento no
// `implementation_plan.md` e nenhuma rede disparou. Ver o cabecalho de `guards/context-virgem.mjs`.
guardsRun += guardContextVirgem({ read, warn, ok, skip, listTree, ehDerivado });

// --- Guard 20: um ficheiro citado numa instrucao existe, e e um so ---
// Uma citacao morta nao da erro: fica a mentir ate alguem a seguir.
guardsRun += guardCitacoes({ read, warn, ok, skip, listDir, listTree, pastasDoProjeto: PASTAS_DE_SCRIPTS });

// --- Guard 19: as suites sao isoladas (e o que torna o paralelismo seguro) ---
// A propriedade era verdade por acidente e nada a verificava. Ver o cabecalho do modulo.
guardsRun += guardIsolamento({ read, warn, ok, skip, listTree });

// --- Guard 17: o flag das 500 linhas mede-se ---
// `core-rules.md` declarava-o e nada media; quatro ficheiros deste repo estavam acima.
guardsRun += guardFileSizes({ read, warn, ok, skip, note, listTree });

// --- Guard 16: a configuracao MCP respeita a politica ---
guardsRun += guardMcp({ read, warn, ok, skip });

// --- Guard 23: os exemplos do `.env` que o agente escreve nao trazem um segredo real (#595) ---
guardsRun += guardEnvExemplo({ warn, ok, skip, note, ROOT });

// --- Guard 24: um SDK de analytics no `package.json` (#495) — so NOTE; a lista e do projeto, em `config/` ---
const CFG_SDKS = join(ROOT, ".agent/scripts/config/sdks-de-analytics.mjs");
const { SDKS_DE_ANALYTICS } = existsSync(CFG_SDKS) ? await import(pathToFileURL(CFG_SDKS).href) : {};
guardsRun += guardSdksDeAnalytics({ read, note, ok, skip, sdks: SDKS_DE_ANALYTICS });

// --- Guard 26: o reuse do servidor e a porta 3000 nos configs do Playwright da raiz (#675a-2) ---
guardsRun += guardE2eConfig({ warn, ok, skip, note, ROOT });

// --- Guard 15: as referencias a anti-padroes RESOLVEM ---
// Uma citacao de anti-padrao errada manda o leitor a uma entrada REAL com outro significado,
// e nada no ecra a denuncia. Extraido para `guards/anti-patterns.mjs` (o maior bloco deste
// ficheiro, que passou o flag das 500 linhas); a entrada em `PARES` de `lib/pares.mjs` e
// obrigatoria, senao a varredura mede este ficheiro e reporta 100% a mentir.
guardsRun += guardAntiPatternRefs({ read, warn, ok, skip, note, listDir });
guardsRun += guardAntiPatternEvidence({ read, warn, ok, skip });


// --- Guards CONFIGURAVEIS: versoes de dependencias documentadas ---
// Extraidos para `guards/versions.mjs`. Configurar o `CHECKS` la.
guardsRun += guardDependencyVersions({ read, warn, ok, skip });

// --- Os guards PROPRIOS do projeto, declarados em `config/guards-do-projeto.mjs` (#176) ---
// Em `guards/ligacao-proprios.mjs` (#539; nao `do-projeto.mjs`, que e o nome que um derivado da ao SEU guard). O detetor de guards desligados le os imports DESTE ficheiro: passa-se o texto.
guardsRun += await guardsDoProjeto({
  fonte: readFileSync(fileURLToPath(import.meta.url), "utf8"),
  GUARDS,
  ctx: { read, readMeaningful, warn, ok, note, skip, listDir, listTree, ehDerivado, ROOT, join, existsSync, readdirSync },
});

console.log("");
console.log(`  ${guardsRun} guard(s) executado(s), ${guardsSkipped} saltado(s).`);
if (hasWarnings) {
  console.log("\nWARNING: ha divergencias/avisos de documentacao. Corrigir antes de commit.\n");
} else {
  console.log("\nTodos os guards de documentacao passaram.\n");
}
// Exit != 0 em caso de warning para poder funcionar como gate no CI.
process.exit(hasWarnings ? 1 : 0);
