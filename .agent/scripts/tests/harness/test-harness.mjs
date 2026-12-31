/**
 * Testes dos Doc Guards — {{PROJECT_NAME}}
 *
 * Testes NEGATIVOS: para cada guard, quebra-se deliberadamente o que ele promete
 * verificar e afirma-se que avisa E sai != 0. Um guard que passa quando devia falhar
 * e pior que guard nenhum, porque produz confianca infundada — foi exatamente assim
 * que dois guards deste ficheiro ficaram anos sem apanhar nada.
 *
 * Sem dependencias e sem package.json (o template nao traz nenhum, por desenho):
 * corre com `node`, como os restantes scripts de `.agent/scripts/`.
 *
 * Cada teste corre numa COPIA em tmp, nunca no repo. O guard ancora-se a raiz
 * derivada da sua propria localizacao, logo copiar o script para a sandbox faz com
 * que ele valide a sandbox — e por isso que os testes conseguem mutar os inputs.
 *
 * Uso:
 *   node .agent/scripts/tests/test-guards.mjs
 *
 * Sai != 0 se algum teste falhar. Corre em cada PR, e em cada push salvo o de um merge num privado (#347), no
 * job `guard-tests` do ci.yml
 * (sem `package.json` e sem depender do passo `Projeto` do `Code Quality` — o template puro e exatamente o caso coberto).
 */

import { cpSync, mkdtempSync, mkdirSync, rmSync, readFileSync, readdirSync, writeFileSync, existsSync } from "fs";
import { execFileSync } from "child_process";
import { fileURLToPath, pathToFileURL } from "url";
import { dirname, resolve, join } from "path";
import { tmpdir } from "os";
import { TETOS } from "../../guards/sizes.mjs";
import { NOMES_DE_EXEMPLO } from "../../lib/permissoes.mjs";
import { WORKFLOWS_MINIMO } from "../../lib/marca.mjs";
// Re-exportado para as suites nao terem de conhecer dois caminhos: quem monta uma fixture
// importa tudo do harness.
import { recongelarContexto } from "./recongelar-contexto.mjs";
// Contadores e relatorio: sairam daqui quando o ficheiro passou as 510 linhas e o Guard 17
// poe o limite em 500. `TETOS` e catraca, nao isencao.
import { falhou, passou, registarResultado, contagem, resumo, FAIL_FAST } from "./relatorio.mjs";
export { recongelarContexto };

// NAO e um entry point. Corrido diretamente, este ficheiro imprimia o cabecalho de uma
// suite e saia 0 sem executar uma unica assercao — um ficheiro chamado `tests-*.mjs` que
// "passa" sem correr nada e a forma canonica do TP2 ("zero resultados lido como zero
// problemas"). Achado do leitor independente (Fase 4).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error(
    `test-harness.mjs nao e um entry point: nao corre testes por si.\n` +
      "Correr `node .agent/scripts/tests/test-guards.mjs`, que importa este modulo e chama registar()."
  );
  process.exit(1);
}


const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const GUARD = ".agent/scripts/check-doc-versions.mjs";
// Modulos que o GUARD importa. Copiar a pasta INTEIRA, e nao ficheiro a ficheiro: ao
// extrair o Guard 11 para `guards/settings.mjs`, o sandbox sintetico deixou de resolver o
// import e a suite abortou. Com a pasta, extrair mais modulos nao volta a quebrar isto.
const GUARD_MODULES = ".agent/scripts/guards";

// Conjunto minimo que os guards leem. Copiado a cada teste para isolar mutacoes.
const FIXTURE_PATHS = [
  ".agent/rules",
  ".agent/workflows",
  // O `BOOTSTRAP.md` nao estava aqui, logo qualquer guard que o leia ficava sem teste — foi
  // o que aconteceu ao 12d (contagem de guards numerados), que o cita.
  ".agent/BOOTSTRAP.md",
  // A MARCA de derivado (#177). Sem ela, um derivado que guardasse o `BOOTSTRAP.md` (o bootstrap
  // permite-o) via a sandbox como TEMPLATE, e os guards que dependem disso (o 21, o 12d/e)
  // mediam outro estado. No template nao existe, e a copia salta-a.
  ".agent/.template-version",
  // A versao do template (M6 do #195). Sem ela, o guard que a le avisava na sandbox: no template o
  // aviso ficava na linha de base, e num derivado os testes que forcam o template (`comoTemplate`)
  // ganhavam-no como novo e reprovavam — o `simulate-derived` apanhou-o (`TP3`).
  ".agent/TEMPLATE_VERSION",
  ".agent/context",
  ".agent/scripts",
  ".claude/commands",
  // Os hooks nao estavam aqui, pelo mesmo motivo que o `BOOTSTRAP.md` nao estava: ninguem
  // os lia. O Guard 17 (tamanho de ficheiro) le-os, e dois dos quatro tetos congelados sao
  // ficheiros desta pasta — sem ela, o guard reportava-os como "nao existe" em TODOS os
  // testes e a fixture media o oposto do repo.
  ".claude/hooks",
  // Os subagentes: o Guard 13 passou a varre-los (tem `{{ PROJECT_NAME }}` como todos), e sem
  // eles na fixture o teste falhava por o ficheiro nao existir, nao por o guard estar errado.
  ".claude/agents",
  ".claude/settings.json",
  ".cursor/rules",
  ".github/copilot-instructions.md",
  ".gemini/commands",
  // O `README.md` e um dos `LIVING_DOCS` do Guard 4. Sem ele na fixture, o guard emitia um
  // skip de "ficheiro nao encontrado" a cada corrida e nunca varria um dos seis ficheiros
  // que promete varrer.
  "README.md",
  "CLAUDE.md",
  "GEMINI.md",
  "AGENTS.md",
  ".nvmrc",
  "src/docs/CHANGELOG.md",
  "src/docs/agent-guide.md",
  // O par do catalogo de anti-padroes: as instrucoes vivem na rule, a evidencia aqui. Sem ele
  // na fixture, o Guard 18 dava SKIP em TODOS os testes — e um guard que salta sempre passa
  // por verde sem nunca ter sido medido.
  "src/docs/anti-patterns-why.md",
  // Os `-why` para onde os ponteiros de racional apontam (a CONTAGEM nao se escreve: esta lista
  // cresce, e um numero ao lado dela envelhece). O Guard 20 verifica que a SECCAO citada existe
  // no destino (#112); sem eles na fixture, os ponteiros do repo apontam para ficheiros ausentes
  // e o guard avisa em TODOS os testes — a mesma armadilha que o `anti-patterns-why.md` acima ja
  // documenta, e esta e a TERCEIRA vez que ela morde. A causa (uma lista a mao) e o #125.
  "src/docs/upgrade-why.md",
  "src/docs/scripts-guide-why.md",
  "src/docs/review-why.md",
  "src/docs/privacy-why.md",
  "src/docs/ai-features-why.md",
];

/** As sandboxes ainda por apagar, apagadas no `exit` (#157). O fail-fast sai no primeiro `FAIL`
 *  DENTRO do `try` do `test()` — o `process.exit` salta o `finally`, e cada mutante apanhado
 *  deixava uma pasta (627 numa tarde de varreduras). O `exit` e sincrono, logo o `rmSync` corre.
 *  So cobre `process.exit` e o fim normal: um `SIGKILL` (o timeout da varredura) ou um sinal sem
 *  handler nao passam por aqui — essas sobras varre-as a corrida SEGUINTE (`lib/tmp-limpo.mjs`). */
const vivas = new Set();
process.on("exit", () => vivas.forEach((d) => rmSync(d, { recursive: true, force: true })));

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), "guard-test-"));
  vivas.add(dir);
  for (const p of FIXTURE_PATHS) {
    const src = join(ROOT, p);
    if (!existsSync(src)) continue;
    const dest = join(dir, p);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(src, dest, { recursive: true });
  }
  return dir;
}

function runGuard(dir, cwd) {
  try {
    // `stdio` explicito: o ramo de erro concatenava stdout+stderr e o de sucesso so
    // devolvia stdout, logo um aviso em stderr com exit 0 era invisivel.
    const stdout = execFileSync(process.execPath, [join(dir, GUARD)], {
      stdio: ["ignore", "pipe", "pipe"],
      // `cwd` e relativo a sandbox. Uma versao anterior passava `cwd ?? dir` com um
      // `expect.cwd` sempre `undefined`, pelo que os testes de cwd corriam na raiz e
      // eram copias exatas do baseline — passavam com o defeito reintroduzido.
      cwd: cwd ? join(dir, cwd) : dir,
      encoding: "utf8",
    });
    return { code: 0, out: stdout };
  } catch (err) {
    return { code: err.status ?? -1, out: (err.stdout ?? "") + (err.stderr ?? "") };
  }
}

/**
 * O VEREDICTO de um teste, isolado do que o produz. Recebe o que o guard fez (`code`, `out`),
 * o que o teste esperava (`expect`, `extra`) e o baseline, e devolve a lista de problemas.
 *
 * PORQUE VIVE SEPARADO: a varredura de mutacao mediu 0/9 neste ficheiro. Desligar uma
 * assercao do harness so torna os testes MAIS permissivos — as suites ficam verdes e o ecra
 * continua a dizer "todos passaram". O ficheiro que decide o veredicto de ~280 testes era o
 * unico sem rede, e estar em `PARES` nao chegava: nao havia nada que uma mutacao partisse.
 *
 * Isolada e pura, esta funcao pode ser chamada com entradas fabricadas — e e o que o
 * `tests-test-harness.mjs` faz: cada `problems.push` aqui tem um caso que o exige. Desligue-se
 * um, e essa suite fica vermelha.
 */
export function avaliar({ code, out, expect, extra = {}, base }) {
  const problems = [];
  if (!out.includes("=== Doc Guards ===")) {
    problems.push(`o guard nao produziu output (rebentou?): ${out.slice(0, 160)}`);
  }
  // Afirmacao por DIFERENCA face ao baseline, nao pelo exit code absoluto. Uma versao
  // anterior saltava os testes `code: 0` quando o repo tinha avisos — desligava 17 dos
  // 64 em silencio, com exit 0 e a dizer "todos passaram". Agora todos correm sempre.
  // INVARIANTE, verificada em cada corrida: o exit code tem de refletir os avisos.
  // Sem isto, trocar a ultima linha do guard por `process.exit(1)` dava 84/84 verde —
  // as assercoes diferenciais falam de mensagens e nao do veredicto.
  const temWarn = out.includes("  WARN  ");
  if (temWarn && code === 0) problems.push("imprimiu WARN mas saiu 0");
  if (!temWarn && code !== 0) problems.push(`nao imprimiu WARN mas saiu ${code}`);
  const novos = [...warnsOf(out)].filter((w) => !base.has(w));
  if (expect.code === 0) {
    if (novos.length) problems.push(`nao devia acrescentar avisos; acrescentou ${novos.length}: ${novos[0]}`);
  } else {
    if (novos.length === 0) {
      // Dizer PORQUE nao ha aviso novo. A causa mais comum nao e o guard: e o repo ja
      // estar a avisar disto **antes** da mutacao, e ai o teste diferencial nao tem como
      // ver nada de novo. Medido num projeto derivado meio-atualizado: dois testes do
      // Guard 12d falhavam com esta mensagem sem que ela dissesse que a culpa era do
      // BOOTSTRAP.md do projeto estar desalinhado. Sem esta explicacao, quem le vai
      // procurar o defeito no guard.
      const esperados = [...(expect.includes ?? []), ...(extra.includes ?? [])];
      const jaNoBaseline = esperados.filter((t) => [...base].some((w) => w.includes(chaveWarn(t))));
      problems.push(
        jaNoBaseline.length
          ? `devia acrescentar um aviso novo e nao acrescentou: o baseline JA avisava disto ` +
              `(${jaNoBaseline[0]}). Corrigir o repo antes de correr a suite — o teste e ` +
              `diferencial e nao tem como ver como novo um aviso que ja la estava`
          : "devia acrescentar pelo menos um aviso novo — nao acrescentou nenhum"
      );
    }
    if (code === 0) problems.push("devia sair != 0");
  }
  // CAUSA-RAIZ de quatro rondas de defeitos: `out.includes(...)` nao olha ao NIVEL da
  // linha. Um teste `code: 1` era satisfeito por uma linha `NOTE` com o mesmo texto, ou
  // pelo WARN de OUTRO guard que a mutacao tambem disparava — e sabotar o guard sob teste
  // ficava invisivel. Um teste que espera aviso afirma-se contra as linhas WARN e mais
  // nada; um que espera sucesso pode afirmar OK/SKIP/NOTE, logo usa o output inteiro.
  const alvo = expect.code === 0 ? out : out.split("\n").filter((l) => l.trimStart().startsWith("WARN")).join("\n");
  const ondeAlvo = expect.code === 0 ? "output" : "linhas WARN";
  for (const s of [...(expect.includes ?? []), ...(extra.includes ?? [])]) {
    if (!alvo.includes(s)) problems.push(`${ondeAlvo} devia conter "${s}"`);
  }
  // `anyOut`: para afirmar linhas que NAO sao WARN (OK/SKIP/NOTE) num teste que
  // ainda assim espera exit != 0.
  for (const s of expect.anyOut ?? []) {
    if (!out.includes(s)) problems.push(`output devia conter "${s}"`);
  }
  // `excludes` tambem tem de ser DIFERENCIAL, pela mesma razao que o `includes`: era
  // testado contra o output absoluto, logo um WARN de baseline sem relacao nenhuma —
  // por exemplo o orcamento de bytes num projeto que acrescentou regras de dominio as
  // rules, que e o uso normal — fazia falhar testes de CRLF e de placeholders, apontando
  // o diagnostico para o sitio errado. Uma linha que ja estava no baseline nao e culpa
  // desta mutacao.
  for (const s of [...(expect.excludes ?? []), ...(extra.excludes ?? [])]) {
    if (!out.includes(s)) continue;
    const novaOcorrencia = out
      .split("\n")
      .filter((l) => l.includes(s))
      .some((l) => !base.has(chaveWarn(l)));
    if (novaOcorrencia) problems.push(`output NAO devia conter "${s}" (ocorrencia nova, nao de baseline)`);
  }
  return problems;
}

/**
 * @param name    descricao do cenario
 * @param mutate  (dir) => void — a quebra a aplicar; omitir para o baseline
 * @param expect  {
 *   code,                 exit esperado (0 ou 1)
 *   includes?: string[],  afirmado contra as linhas WARN quando code=1, senao contra o output
 *   anyOut?: string[],    afirmado sempre contra o output inteiro (linhas OK/SKIP/NOTE)
 *   excludes?: string[],  nao pode aparecer em nenhum sitio do output
 *   cwd?: string,         subdiretorio da sandbox de onde correr o guard
 *   synthetic?: boolean,  partir da fixture limpa por construcao em vez da copia do repo
 * }
 * `mutate` pode devolver { includes?, excludes? } extra, para expectativas calculadas.
 */
function test(name, mutate, expect) {
  // `synthetic: true` parte da fixture limpa por construcao, em vez de uma copia do
  // repo. Necessario para testes cuja mutacao produz um aviso que o repo real pode ja
  // ter — nesse caso o aviso nao seria "novo" e o teste media o estado do repo.
  const dir = expect.synthetic ? syntheticSandbox() : sandbox();
  const base = expect.synthetic ? syntheticBaselineWarns : baselineWarns;
  try {
    // Um `throw` no setup abortava o processo a meio: os testes seguintes nunca corriam
    // e nao havia linha de resumo. O ficheiro irmao ja tinha esta guarda; este nao.
    let extra = {};
    if (mutate) {
      try {
        extra = mutate(dir) ?? {};
      } catch (err) {
        falhou(name, [`setup rebentou: ${err.message}`], "");
        return;
      }
    }
    const { code, out } = runGuard(dir, expect.cwd);
    const problems = avaliar({ code, out, expect, extra, base });
    if (problems.length) {
      falhou(name, problems, out);
    } else {
      passou(name);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Helpers de mutacao
const file = (dir, p) => join(dir, p);
const readF = (dir, p) => readFileSync(file(dir, p), "utf8");
// Cria a pasta-pai. Sem isto, escrever num caminho que o template nao traz (ex:
// `.vscode/mcp.json`) rebentava com ENOENT no setup — e o teste que falhava era o do
// ficheiro que ainda nao existe, que e exatamente o caso que se quer cobrir.
const writeF = (dir, p, s) => {
  const alvo = file(dir, p);
  mkdirSync(dirname(alvo), { recursive: true });
  writeFileSync(alvo, s);
};
const patchSettings = (dir, fn) => {
  const cfg = JSON.parse(readF(dir, ".claude/settings.json"));
  fn(cfg);
  writeF(dir, ".claude/settings.json", JSON.stringify(cfg, null, 2));
};

/** Linhas de tabela com o caminho de cada workflow, para um CLAUDE.md sintetico nao
 *  disparar o Guard 7 (que exige todos os workflows listados). */
const listWorkflowRows = (dir) =>
  readdirSync(join(dir, ".agent/workflows"))
    .filter((f) => f.endsWith(".md"))
    .map((f) => `| ${f.slice(0, -3)} | \`.agent/workflows/${f}\` |`);
const dropLinesContaining = (dir, p, needle) =>
  writeF(dir, p, readF(dir, p).split("\n").filter((l) => !l.includes(needle)).join("\n"));

/** Repo minimo e LIMPO POR CONSTRUCAO, montado do zero — nao e copia do repo real.
 *  Existe porque as assercoes diferenciais nao conseguem afirmar o exit code: num
 *  baseline que ja avisa, "nao acrescentou avisos" e satisfeito por um guard que
 *  falha sempre. Aqui sabemos que o veredicto correcto e exit 0, logo podemos exigi-lo. */
function syntheticSandbox() {
  const dir = mkdtempSync(join(tmpdir(), "guard-synth-"));
  vivas.add(dir);
  const w = (rel, body) => {
    const full = join(dir, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, body);
  };
  mkdirSync(join(dir, ".agent", "scripts"), { recursive: true });
  cpSync(join(ROOT, GUARD), join(dir, GUARD));
  if (existsSync(join(ROOT, GUARD_MODULES))) {
    cpSync(join(ROOT, GUARD_MODULES), join(dir, GUARD_MODULES), { recursive: true });
    // O verificador importa modulos de `lib/` (hoje, a deteccao de repo derivado e a leitura que
    // devolve `null`). Sem eles o import rebenta ANTES de qualquer guard correr, e a suite inteira
    // morre por uma razao que nada tem a ver com o que ela mede.
    cpSync(join(ROOT, ".agent/scripts/lib"), join(dir, ".agent/scripts/lib"), { recursive: true });
    // E a `config/`, que diz quais dos `guards/` sao do PROJETO (#176). Copiar os guards sem ela
    // punha os de um derivado como "nao chamados por ninguem" — vermelho num derivado que os
    // declarou, e verde no template, que nao tem nenhum.
    if (existsSync(join(ROOT, ".agent/scripts/config"))) {
      cpSync(join(ROOT, ".agent/scripts/config"), join(dir, ".agent/scripts/config"), { recursive: true });
    }
  }

  // Os ficheiros que o Guard 17 congelou em `TETOS`. A fixture copia o verificador e os seus
  // modulos, mas nao as suites — e entao os tetos que apontam para `.agent/scripts/*` viam
  // ficheiros "desaparecidos" numa pasta que existe. O stub tem EXATAMENTE as linhas do teto:
  // derivado da lista real, nao fixado aqui, para nao envelhecer quando um teto mudar.
  // (Os tetos de `.claude/hooks/` ficam de fora de propósito: a fixture nao tem essa camada,
  // e o guard reporta-a como fora do alcance — que e o caso de um derivado sem Claude Code.)
  for (const [alvo, teto] of Object.entries(TETOS)) {
    if (!alvo.startsWith(".agent/scripts/")) continue;
    if (existsSync(join(dir, alvo))) continue;
    w(alvo, "// stub da fixture\n".repeat(teto));
  }

  for (const r of ["core-rules", "process-rules", "anti-patterns"]) {
    // O `anti-patterns.md` da fixture **define** os anti-padroes que os scripts copiados para
    // ca citam. Sem isso, o Guard 15 (referencias que resolvem) reprovava a fixture "limpa
    // por construcao": os proprios comentarios dos verificadores citam anti-padroes, e o
    // guard varre os `.agent/scripts/` — incluindo-se a si mesmo. A lista e **derivada** do
    // ficheiro real, para nao envelhecer quando se acrescentar um anti-padrao novo.
    if (r === "anti-patterns") {
      // Os DOIS ficheiros de definicoes, **cada um com o seu prefixo**: `TP` no do template,
      // `AP` no do projeto. Derivar so do primeiro dava todas as citacoes dos scripts como
      // mortas na fixture "limpa por construcao"; despeja-las todas no do projeto punha os
      // `TPn` definidos no ficheiro errado, e a fixture "limpa" passava a ensinar ao contrario
      // do que o guard reprova.
      for (const [f, pre] of [["anti-patterns.md", "AP"], ["anti-patterns-template.md", "TP"]]) {
        const alvo = `.agent/rules/${f}`;
        const real = existsSync(join(ROOT, alvo)) ? readFileSync(join(ROOT, alvo), "utf8") : "";
        const entradas = [...real.matchAll(new RegExp(`^#{2,3}\\s+(${pre}\\d+\\b.*)$`, "gm"))].map((m) => `## ${m[1]}`);
        w(alvo, `# ${f}\n\nConteudo minimo.\n\n${entradas.join("\n\n")}\n`);
      }
      continue;
    }
    w(`.agent/rules/${r}.md`, `# ${r}\n\nConteudo minimo.\n`);
  }
  // O `BOOTSTRAP.md` da fixture cita as contagens que os guards 12d/12e recalculam. Os
  // numeros sao DERIVADOS do que esta fixture acabou de copiar/escrever — fixa-los aqui
  // envelheceria a cada guard ou workflow novo, que e o defeito que esses guards existem
  // para apanhar.
  const nGuards = new Set(
    [GUARD, ...(existsSync(join(ROOT, GUARD_MODULES)) ? readdirSync(join(ROOT, GUARD_MODULES)).map((f) => `${GUARD_MODULES}/${f}`) : [])]
      .flatMap((f) => [...readFileSync(join(ROOT, f), "utf8").matchAll(/^\s*\/\/ --- (?:Guard )?(\d+[a-z]?):/gm)].map((m) => m[1]))
  ).size;
  // E a tabela 2.2, como a real: e dela que o `bootstrapado()` tira as rules a gerar (#190).
  w(".agent/BOOTSTRAP.md", `# Bootstrap\n\nO checker corre ${nGuards} guards numerados.\nO template traz ${WORKFLOWS_MINIMO.length} workflows.\n\n### 2.2 Ficheiros a GERAR\n\n| \`.agent/rules/business-logic.md\` |\n| \`.agent/rules/pages-architecture.md\` |\n\n### 2.3 Fim\n`);
  // Os ESSENCIAIS, e so eles (#529): um derivado sem um deles reprova no Guard 25, e esta fixture tem de dar derivados limpos.
  for (const wf of WORKFLOWS_MINIMO) w(`.agent/workflows/${wf}.md`, `# /${wf}\n`);
  // O template declara a sua versao (M6 do #195): sem ela, o guard da versao avisa.
  w(".agent/TEMPLATE_VERSION", "v1.0.0\n");
  for (const wf of WORKFLOWS_MINIMO) {
    w(`.claude/commands/${wf}.md`, `---\ndescription: x\n---\n\nLer \`.agent/workflows/${wf}.md\`.\n`);
    w(`.gemini/commands/${wf}.toml`, `description = "x"\nprompt = "Le .agent/workflows/${wf}.md"\n`);
  }
  w(".agent/context/session.md", "# Session\n");
  const entry = [
    "# Entry",
    "",
    "@.agent/rules/core-rules.md",
    "@.agent/rules/process-rules.md",
    "@.agent/rules/anti-patterns.md",
    // Importadas mas NAO criadas: e o estado do template antes do bootstrap, e da aos
    // guards 1 e 8 o `SKIP` que dois testes afirmam. SKIP nao e WARN, logo a fixture
    // continua limpa.
    "@.agent/rules/business-logic.md",
    "@.agent/rules/pages-architecture.md",
    "@.agent/context/session.md",
    "",
    "| Workflow | Ficheiro |",
    "|---|---|",
    ...WORKFLOWS_MINIMO.map((wf) => `| ${wf} | \`.agent/workflows/${wf}.md\` |`),
  ].join("\n") + "\n";
  w("CLAUDE.md", entry);
  w("GEMINI.md", entry.replace(/^@(.*)$/gm, "@./$1"));
  w("AGENTS.md", `# Agents\n\nWorkflows: ${WORKFLOWS_MINIMO.map((wf) => `\`${wf}\``).join(" · ")}\n`);
  w("src/docs/agent-guide.md", `# Guia\n\n${WORKFLOWS_MINIMO.map((wf) => `| **\`/${wf}\`** | ${wf} |`).join("\n")}\n`);
  w(".nvmrc", "24\n");
  w(".claude/settings.json", JSON.stringify({
    permissions: {
      // Deny e ask completos: a fixture tem de satisfazer a cobertura que o Guard 11
      // exige, senao deixa de estar "limpa por construcao".
      deny: ["Read(./.env)", "Read(./.env.*)", "Read(./**/.env)", "Read(./**/.env.*)", "Edit(./**/.env*)", "Write(./**/.env*)",
        // Os exemplos do `.env` abertos (#595), logo a seguir as regras do `.env` — e ANTES de outra regra de caminho
        // que um `!` pudesse cortar (o `secrets/**`). Ver `ABERTAS` em `lib/permissoes.mjs`.
        ...["Read", "Edit", "Write"].flatMap((f) => [...NOMES_DE_EXEMPLO].map((n) => `${f}(!${n})`)),
        "Read(./**/*.pem)", "Read(./**/*.key)", "Read(./**/id_rsa*)", "Read(./**/.npmrc)", "Read(./**/credentials*)", "Read(./**/secrets/**)",
        "Read(./**/id_*)", "Read(./**/.envrc)", "Read(./**/.netrc)", "Read(./**/.pgpass)", "Read(./**/.git-credentials)", "Read(./**/*.p12)", "Read(./**/*.pfx)", "Read(./**/*.jks)",
        "Read(~/.ssh/**)", "Read(~/.aws/**)", "Read(~/.npmrc)", "Read(~/.config/gh/**)",
        "Edit(./.claude/settings*.json)", "Write(./.claude/settings*.json)",
        "Bash(git push --force:*)", "Bash(git push -f:*)", "Bash(git push --force-with-lease:*)", "Bash(git reset --hard:*)", "Bash(rm -rf:*)", "Bash(rm -fr:*)", "Bash(rm -Rf:*)", "Bash(rm -fR:*)", "Bash(rm -r -f:*)", "Bash(rm -f -r:*)", "Bash(rm --recursive --force:*)",
        "Bash(rm -R -f:*)", "Bash(rm -f -R:*)", "Bash(rm -r --force:*)", "Bash(rm --force --recursive:*)"],
      ask: ["Bash(git commit:*)", "Bash(git push:*)", "Bash(git merge:*)", "Bash(gh pr merge:*)", "Bash(npm:*)", "Bash(pnpm:*)", "Bash(yarn:*)", "Bash(bun:*)", "Bash(pip install:*)", "Bash(git checkout:*)", "Bash(git switch -c:*)", "Bash(git branch:*)",
        // O #800: os `git` que deitam fora trabalho por commitar (o `npm:*` ja cobre os atalhos do npm).
        "Bash(git clean:*)", "Bash(git restore:*)", "Bash(git stash drop:*)", "Bash(git stash clear:*)", "Bash(git switch -f:*)", "Bash(git switch --force:*)", "Bash(git switch --discard-changes:*)",
        "Edit(./.claude/hooks/**)", "Write(./.claude/hooks/**)", "Edit(./.githooks/**)", "Write(./.githooks/**)", "Edit(./.claude/agents/**)", "Write(./.claude/agents/**)"],
      allow: ["Read(./.agent/**)", "Bash(npx tsc --noEmit)"],
    },
  }, null, 2));
  recongelarContexto(dir);
  return dir;
}

console.log("\n=== Testes dos Doc Guards ===\n");

// A sandbox e uma COPIA do repo real. Em vez de assumir que o repo esta limpo (ou de
// saltar testes quando nao esta), captura-se o conjunto de WARN do baseline UMA vez e
// tudo se afirma por diferenca. Assim os 64 testes correm sempre e o veredicto e sobre
// o guard, nao sobre o estado do repo.
/** Chave de comparacao de um aviso, com os NUMEROS normalizados.
 *
 *  Sem isto, a comparacao diferencial era fragil a qualquer mensagem que carregue um numero:
 *  um teste que acrescenta bytes a uma rule muda o aviso do orcamento de `= 12868 bytes` para
 *  `= 12915 bytes`, e o texto exato deixava de casar o baseline — o aviso aparecia como NOVO e
 *  o teste falhava a apontar para o sitio errado (foi o que quebrou quatro testes de CRLF e de
 *  placeholders num projeto com rules maiores, que e o uso normal).
 *
 *  O que se quer saber e se apareceu um aviso de tipo NOVO, nao se um numero mudou de valor. */
const chaveWarn = (l) => l.trim().replace(/\d+/g, "N");
const warnsOf = (out) =>
  new Set(out.split("\n").filter((l) => l.trimStart().startsWith("WARN")).map(chaveWarn));
let baselineWarns;
let syntheticBaselineWarns;
{
  const dir = sandbox();
  try {
    const base = runGuard(dir);
    if (!base.out.includes("=== Doc Guards ===")) {
      console.log("  ERRO  o guard nao produziu output no baseline — abortar:\n" + base.out);
      process.exit(1);
    }
    baselineWarns = warnsOf(base.out);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const synth = syntheticSandbox();
  try {
    const baseSynth = runGuard(synth);
    if (!baseSynth.out.includes("=== Doc Guards ===")) {
      console.log("  ERRO  o guard nao produziu output na fixture sintetica — abortar:\n" + baseSynth.out);
      process.exit(1);
    }
    syntheticBaselineWarns = warnsOf(baseSynth.out);
  } finally {
    rmSync(synth, { recursive: true, force: true });
  }
  if (baselineWarns.size > 0) {
    console.log(`  NOTA  o repo tem ${baselineWarns.size} aviso(s) no baseline dos doc guards.`);
    console.log("        Todos os testes correm: as assercoes sao por DIFERENCA face a esse baseline.");
    console.log("        Corre `node .agent/scripts/check-doc-versions.mjs` para os ver.\n");
  }
}


// Reexportado, e nao movido para o importador: o `test-guards.mjs` pede estes tres a este
// modulo desde sempre, e a divisao do ficheiro nao e razao para lhe mudar os imports.
export { registarResultado, contagem, resumo, FAIL_FAST };

export { test, sandbox, syntheticSandbox, runGuard, file, readF, writeF, patchSettings,
         listWorkflowRows, dropLinesContaining, GUARD, GUARD_MODULES, ROOT };
