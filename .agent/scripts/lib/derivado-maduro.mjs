/**
 * A MATURIDADE do derivado, na simulacao — {{PROJECT_NAME}}
 *
 * Os tres passos que levam o projeto simulado do **dia 1** ao **dia 100**: um anti-padrao
 * proprio, a configuracao preenchida, e ficheiros grandes seus. Extraidos do
 * `simulate-derived.mjs`, que estava em 500 linhas exactas — o limite do Guard 17 — e onde
 * uma alteracao funcional de duas linhas ja tinha exigido tres passagens a cortar comentario.
 *
 * OS CORPOS ESTAO VERBATIM, indentacao original incluida, pela mesma razao que o
 * `guards/derived-counts.mjs` e o `guards/settings.mjs`: o refactor tem de ser auditavel como
 * um MOVIMENTO — o output do simulador fica igual — e nao como uma reescrita onde um erro se
 * esconde. O que mudou foi a moldura: cada bloco `{ ... }` passou a funcao, e o que era
 * fechado por escopo (`dir`, `ok`, `fatal`) passa a parametro.
 *
 * PORQUE E UM MODULO E NAO UM HARNESS DE TESTE: isto e maquinaria de producao. Corre no CI,
 * em `.agent/scripts/`, e nao dentro de uma suite. Os harnesses vivem em `tests/harness/`.
 *
 * As recusas vivem aqui, logo este ficheiro leva a sua entrada em `PARES` no
 * `mutation-sweep.mjs` — sem ela a varredura cobria so o ficheiro de origem e reportava 100%
 * a mentir, porque os `fatal()` passaram a viver neste.
 *
 * @param dir    raiz da copia onde o derivado esta a ser montado
 * @param ok     reporter de sucesso do simulador
 * @param fatal  recusa do simulador: avisa e sai `!= 0` na hora
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, unlinkSync } from "fs";
import { pathToFileURL } from "url";
import { join, dirname } from "path";
import { aplica } from "./patch.mjs";
import { leOuNull } from "./ficheiros.mjs";

// --- 3c. o derivado com HISTORIA, e nao so o dia 1 --------------------------------
// PORQUE EXISTE: este simulador validava o **dia 1**. O derivado que ele construia tinha zero
// anti-padroes proprios, os TETOS do template e nenhum ficheiro seu acima de 500 linhas — e
// por isso tres dos quatro achados da terceira ronda de revisao escaparam-lhe. Todos vivem no
// **dia 100**: so aparecem depois de o projeto escrever a primeira entrada `APn` sua, o
// primeiro teto seu, ou o primeiro ficheiro grande.
//
// O que se acrescenta aqui e a MATURIDADE: o derivado passa a ter um anti-padrao proprio, com
// um numero que NAO colide, e os guards tem de continuar verdes. Se um dia colidir — ou se o
// Guard 15 deixar de detetar a colisao — esta simulacao passa a reprovar sozinha, em vez de
// esperar que alguem corra o `/upgrade` num projeto real e o descubra.
export function comHistoria({ dir, ok }) {
  const rel = ".agent/rules/anti-patterns.md";
  const p2 = join(dir, rel);
  const c = leOuNull(p2);
  if (c !== null) {
    // O proximo ID livre no prefixo do PROJETO, e so nesse. Os `TPn` do template NAO entram
    // na conta: e essa a razao de ser dos prefixos separados — a numeracao do template nao
    // consome a do projeto, logo um derivado comeca no primeiro numero com o espaco todo
    // livre. Derivar daqui, em vez de escrever um numero a mao, e o que faz esta simulacao
    // reprovar sozinha no dia em que isso deixar de ser verdade.
    const usados = new Set();
    for (const m of c.matchAll(/^#{2,3}\s+AP(\d+)\b/gm)) usados.add(Number(m[1]));
    const livre = usados.size ? Math.max(...usados) + 1 : 1;
    writeFileSync(
      p2,
      c +
        `\n### AP${livre} — Entrada propria deste projeto (simulacao de derivado maduro)\n\n` +
        `- **Origem**: simulacao\n- **Anti-padrao**: o que nao fazer\n` +
        `- **Correto**: o que fazer\n- **Detecao em review**: \`grep -rn "exemplo" src/\`\n`
    );
    ok(`derivado com historia: anti-padrao proprio AP${livre} acrescentado (o proximo ID livre)`);
  }
}

// --- 3d. o derivado que CONFIGUROU -----------------------------------------------
// PORQUE EXISTE: um template por estrear tem a configuracao VAZIA, e nenhum teste que leia
// essas listas em vez de as MONTAR pode falhar aqui. E o `TP3` do lado do simulador. A medicao
// que o prova esta em `src/docs/scripts-guide-why.md`.
export function queConfigurou({ dir, ok, fatal }) {
  /** Substitui um literal na copia, e REPROVA se nao casar. Um patch que nao aplica deixa a
   *  simulacao a medir o template por estrear outra vez, em silencio — que e o defeito que
   *  este bloco existe para fechar. Falhar alto e a unica alternativa honesta. */
  const configura = (rel, padrao, novo, o_que) => {
    const p = join(dir, rel);
    const c = leOuNull(p);
    if (c === null) fatal(`${rel} nao existe na copia — nao consigo simular ${o_que}`);
    // `ja-estava` NAO e falha — porque, em `lib/patch.mjs`.
    const r = aplica(c, padrao, novo);
    if (r.estado === "sem-alvo") fatal(`nao consegui configurar ${o_que} em ${rel} — o literal mudou de forma`);
    if (r.estado === "aplicado") writeFileSync(p, r.texto);
  };

  // (a) `CHECKS` — o opt-in dos guards de versoes. Vazia, o guard SALTA; preenchida, corre. Um
  //     teste que assuma a lista vazia fica vermelho em qualquer projeto que a preencha.
  configura(
    ".agent/scripts/guards/versions.mjs",
    /const CHECKS = \[[\s\S]*?\n\];/,
    'const CHECKS = [\n  { name: "Framework", pkg: "framework-do-projeto", pattern: /Framework\\s+(\\d+)/g, files: ["README.md"] },\n];',
    "os guards de versoes de dependencias"
  );

  // (b) `BANNED` — os termos obsoletos deste projeto. O template deixa-a vazia.
  configura(
    ".agent/scripts/check-doc-versions.mjs",
    /const BANNED = \[/,
    'const BANNED = [\n  { re: /NomeAntigoDoProjeto/g, msg: "nome anterior ao rebrand" },',
    "os termos obsoletos"
  );

  // (c) O gate dos bundles SUSPENSO. E a posicao que um derivado toma quando liga a medicao a
  //     serio e encontra os alvos acima — e o interruptor existe para isso. Um teste que so
  //     saiba ir de `true` para `false` rebenta aqui, que foi exactamente o que aconteceu.
  // Na `config/`, que e onde a DECISAO agora vive — e nao no ficheiro da logica, que o upgrade
  // substitui. Foi esta mudanca de casa que fechou a classe: preservar por nome era mitigacao.
  configura(
    ".agent/scripts/config/bundles.mjs",
    /export const ALVOS_REPROVAM = (?:true|false);/,
    "export const ALVOS_REPROVAM = false;",
    "o gate dos bundles suspenso"
  );

  // (d) A PROSA reescrita. Um derivado nao mantem a redaccao do template: reescreve-a a sua
  //     maneira. Uma fixture que ancore na redaccao do template nao casa nada aqui — e uma
  //     fixture que nao muta nada da um teste verde que nao mediu coisa nenhuma.
  configura(
    ".agent/rules/process-rules.md",
    /passa por 6 fases/,
    "atravessa seis fases (0 a 5)",
    "a prosa reescrita pelo projeto"
  );

  ok("derivado que CONFIGUROU: CHECKS, BANNED, gate dos bundles suspenso e prosa reescrita");
}

// --- 3e. o derivado com ficheiros GRANDES seus -----------------------------------
// A terceira dimensao que o comentario do 3c nomeia e nao implementa. Os `TETOS` do Guard 17
// sao por natureza do PROJETO — contagens de linhas dos ficheiros dele — e qualquer derivado
// os reescreve. Um teste que crave o nome de um ficheiro congelado pelo TEMPLATE rebenta no
// setup do consumidor com `ENOENT`, e foi assim que quatro testes ficaram vermelhos numa ronda.
export async function comFicheirosGrandes({ dir, ok, fatal }) {
  const rel = ".agent/scripts/check-dominio.mjs";
  // Um sitio de recusa REAL (#308, parte 3): um verificador do projeto sem nenhum era um ficheiro grande
  // a fingir de verificador, e a varredura do derivado nao tinha o que medir nele.
  const corpo = 'const warn = (m) => { console.log(`  WARN  ${m}`); process.exitCode = 1; };\nif (process.argv.includes("--falha")) warn("dominio: falha pedida");\n';
  writeFileSync(join(dir, rel), "#!/usr/bin/env node\n// Verificador proprio deste projeto.\n" + corpo + "// linha\n".repeat(540));
  const relGuard = ".agent/scripts/guards/sizes.mjs";
  const p = join(dir, relGuard);
  const c = leOuNull(p);
  if (c === null) fatal(`${relGuard} nao existe na copia`);
  // A contagem vem do GUARD, nao de uma copia local: reimplementada aqui media +1 e congelava
  // este ficheiro em 543 tendo 542 — a TERCEIRA copia do mesmo defeito, e o cabecalho do
  // `contaLinhas` diz porque foi exportado. DINAMICO pela razao da 2b: um `import` no topo
  // tornava a ausencia do guard um crash em vez do `fatal` acima, que a reporta.
  const { contaLinhas } = await import(pathToFileURL(p).href);
  const n = contaLinhas(readFileSync(join(dir, rel), "utf8"));
  // ACRESCENTA, nao substitui. Um derivado fica com os ficheiros grandes do template (que
  // copiou) **e** os seus — os dois conjuntos, nao um deles. Substituir simulava um projeto que
  // apagou os ficheiros do template, que nao e um derivado: e outra coisa. Medido — a versao
  // que substituia punha o Guard 17 a reclamar de tres ficheiros do proprio template.
  const depois = c.replace(/export const TETOS = \{/, `export const TETOS = {\n  ${JSON.stringify(rel)}: ${n},`);
  if (depois === c) fatal(`nao consegui reescrever os TETOS em ${relGuard} — o literal mudou de forma`);
  writeFileSync(p, depois);
  ok(`derivado com ficheiros grandes seus: ${rel} (${n} linhas) congelado, TETOS do projeto`);
}

// --- 3f. o derivado como os REAIS ficam ------------------------------------------
// PORQUE EXISTE: cada um destes partiu um teste do template num derivado real (ronda 7, R7-F),
// e nenhum existia no projeto que este simulador montava — o CI do template estava verde e o do
// derivado vermelho, sem nada partido em nenhum dos dois (#177). Com eles aqui, o proximo teste
// que dependa do conteudo do template fica vermelho NO TEMPLATE, e nao numa ronda 8.
//  - (b) um guard PROPRIO declarado na config, que salta na copia e declara o SKIP com a razao;
//  - (c) um CHANGELOG com historia: um intervalo de anti-padroes que ja nao e o de hoje;
//  - (d) ficheiros do projeto no `.agent/context/`, e decisoes escritas;
//  - (e) o `README.md` substituido (a §2.7 do bootstrap manda-o) e o `review.md` reescrito sem
//    citar o intervalo do template.
//  - (f) uma rule CARREGADA perto do tecto (#302, R7B-7): o dominio cresce nas rules do projeto, e
//    num derivado real ha sempre uma — a NOTE dela tem a mesma frase que a dos workflows, e uma
//    assercao que so dizia "perto do limite" passava com o sitio dos workflows calado. HOJE e so
//    REALISMO da fixture: o defeito so aparece na `--skips`, e o simulador nao corre a varredura
//    (medido a mao no #302; correr a `--skips` sobre este derivado e a parte 3 do #308).
export function comoUmDerivadoReal({ dir, ok, fatal }) {
  const w = (rel, txt) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), txt);
  };
  // Com uma recusa REAL alem do SKIP (#308, parte 3): um guard de projeto que so salta nao media nada.
  w(".agent/scripts/guards/do-projeto.mjs",
    'export function guardDoProjeto({ read, skip, warn }) {\n  const dados = read("dados/projeto.json");\n  if (dados === null) {\n    skip("Guard do projeto (simulacao) — sem dados na copia");\n    return 0;\n  }\n  if (!dados.includes("ok")) warn("Guard do projeto (simulacao): os dados nao dizem ok");\n  return 1;\n}\n');
  // A SUITE desses dois verificadores, como um derivado real a escreve: um modulo descoberto pelo
  // `test-guards`, um caso por sitio de recusa. Sem ela, e sem os pares abaixo, a varredura do
  // derivado dava `SEM PAR` aos dois (medido no #308, parte 3) e nao media nada nele.
  w(".agent/scripts/tests/tests-do-projeto.mjs", [
    'import { execFileSync } from "child_process";',
    'import { join } from "path";',
    'import { registarResultado, ROOT } from "./harness/test-harness.mjs";',
    'import { guardDoProjeto } from "../guards/do-projeto.mjs";',
    'export const entryPoint = "test-guards.mjs";',
    'export function registar() {',
    '  const ditos = { skip: [], warn: [] };',
    '  const ctx = (dados) => ({ read: () => dados, skip: (m) => ditos.skip.push(m), warn: (m) => ditos.warn.push(m) });',
    '  guardDoProjeto(ctx(null));',
    '  registarResultado("do-projeto: sem dados, anuncia o SKIP", ditos.skip.length === 1 ? [] : ["o SKIP nao foi anunciado"]);',
    '  guardDoProjeto(ctx("mau"));',
    '  registarResultado("do-projeto: dados maus, avisa", ditos.warn.length === 1 ? [] : ["o WARN nao foi dado"]);',
    '  let out = "";',
    '  try { execFileSync("node", [join(ROOT, ".agent/scripts/check-dominio.mjs"), "--falha"], { encoding: "utf8", stdio: "pipe" }); } catch (e) { out = String(e.stdout); }',
    '  registarResultado("check-dominio: a falha pedida avisa e sai != 0", out.includes("dominio: falha pedida") ? [] : ["o check-dominio nao avisou"]);',
    '}',
    '',
  ].join("\n"));
  const relCfg = ".agent/scripts/config/guards-do-projeto.mjs";
  const cfg = leOuNull(join(dir, relCfg));
  if (cfg === null) fatal(`${relCfg} nao existe na copia — sem ela o derivado nao declara os seus guards`);
  const comGuard = aplica(cfg, "export const GUARDS = [", 'export const GUARDS = [{ modulo: "./guards/do-projeto.mjs", funcao: "guardDoProjeto" }, ');
  const comSkip = comGuard.estado === "sem-alvo" ? comGuard
    : aplica(comGuard.texto, "export const SKIPS_DO_PROJETO = [", 'export const SKIPS_DO_PROJETO = [{ chave: "Guard do projeto (simulacao) — sem dados", razao: "a copia nao tem dados" }, ');
  const par = (alvo) => `{ alvo: ".agent/scripts/${alvo}", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\\w.$])warn\\(/, neutro: "(() => {})(" }, `;
  const comPares = comSkip.estado === "sem-alvo" ? comSkip
    : aplica(comSkip.texto, "export const PARES_DO_PROJETO = [", `export const PARES_DO_PROJETO = [${par("guards/do-projeto.mjs")}${par("check-dominio.mjs")}`);
  if (comPares.estado === "sem-alvo") fatal(`nao consegui declarar o guard do projeto em ${relCfg} — a lista mudou de forma`);
  w(relCfg, comPares.texto);
  const relLog = "src/docs/CHANGELOG.md";
  w(relLog, `${leOuNull(join(dir, relLog)) ?? "# Changelog\n"}\n## [v0.1.0] - primeira release\n\n- Os anti-padroes do template eram os \`TP1\`-\`TP2\`.\n`);
  w(".agent/context/backlog-detail.md", "# Detalhe do backlog\n\nNotas do projeto.\n");
  w(".agent/context/decisions.md", "# Decisoes\n\n## 2026-01-01 — Uma decisao do projeto\n\nVer os `TP1`-`TP2`.\n");
  w("README.md", "# Projeto Simulado\n\nO README deste projeto, escrito no bootstrap (§2.7).\n");
  const relReview = ".agent/workflows/review.md";
  const review = leOuNull(join(dir, relReview));
  if (review !== null) w(relReview, review.replace(/`TP\d+`-`TP\d+`/g, "os do template"));
  const relRule = ".agent/rules/business-logic.md";
  let rule = leOuNull(join(dir, relRule));
  if (rule === null) fatal(`${relRule} nao existe na copia — o bootstrap gera-a, e sem ela nao ha rule do projeto a crescer`);
  while (Buffer.byteLength(rule) < 11700) rule += "\n- Regra de dominio do projeto, escrita ao longo de cem dias de trabalho.";
  w(relRule, rule);
  // (f') AS RULES DO TEMPLATE E O CONTEXTO NO LIMITE EXATO (#556, a ronda 11 do derivado B): um derivado real vai
  // enchendo o `core-rules.md`, o `process-rules.md` e o `anti-patterns.md` com o seu dominio, e o contexto com os
  // seus planos. Sete testes do template acrescentavam bytes a esses ficheiros e exigiam `code: 0` — no template
  // passavam sempre, num derivado perto do tecto caiam pelo Guard 1 (um guard que nao e o que medem). Com os
  // ficheiros a 12 000 bytes EXATOS (o Guard 1 so avisa com `> 12000`), QUALQUER acrescento de um teste passa o
  // limite, e o proximo teste desta classe cai aqui, no CI do template. O enchimento e um comentario HTML NEUTRO:
  // nenhum guard o le como conteudo (sem identificadores, sem caminhos, sem marcas de contagem).
  // Os bytes como o Guard 1 os conta: com o CRLF normalizado (`guards/budgets.mjs`), senao num checkout com
  // `core.autocrlf` o ficheiro ficava a 12 000 em bruto e abaixo disso para o guard.
  const bytes = (t) => Buffer.byteLength(t.replace(/\r\n/g, "\n"), "utf8");
  const FECHO = " -->\n";
  const encheAte = (rel, alvo, oque) => {
    const t = leOuNull(join(dir, rel));
    if (t === null) fatal(`${rel} nao existe na copia — sem ele nao ha ${oque} a encher ate ao limite`);
    const base = `${t}\n<!-- `;
    const falta = alvo - bytes(base) - bytes(FECHO);
    if (falta < 0) fatal(`${rel} (${bytes(t)} bytes) ja nao cabe em ${alvo} com o enchimento — ${oque} cresceu: a rede tem de ser revista`);
    // O tamanho fica EXATO por aritmetica (bytes do texto + do comentario); a suite (`test-derivado-maduro`) afirma-o
    // ficheiro a ficheiro — a rede nao fica vazia em silencio (`TP2`).
    w(rel, `${base}${"x".repeat(falta)} -->\n`);
  };
  for (const rel of [".agent/rules/core-rules.md", ".agent/rules/process-rules.md", ".agent/rules/anti-patterns.md"]) encheAte(rel, 12000, "a rule do template");
  // O contexto IMPORTADO pelo `CLAUDE.md` (o que o Guard 1c soma) perto dos 48 000: no plano, que e do projeto.
  const claude = leOuNull(join(dir, "CLAUDE.md")) ?? "";
  const importados = claude.split("\n").filter((l) => l.startsWith("@.agent/context/")).map((l) => l.slice(1).trim());
  const plano = ".agent/context/implementation_plan.md";
  if (!importados.includes(plano)) fatal(`o CLAUDE.md da copia nao importa o ${plano} — o contexto nao se enche onde o Guard 1c o conta`);
  const outros = importados.filter((r) => r !== plano).reduce((s, r) => s + bytes(leOuNull(join(dir, r)) ?? ""), 0);
  // Os OUTROS ficheiros importados ja podem ter o contexto perto do limite, e entao o plano nao tem onde crescer: e o
  // contexto da copia que mudou, e nao o plano — a mensagem diz isso, e nao "o plano cresceu".
  if (outros >= 47990) fatal(`o contexto importado sem o plano ja tem ${outros} bytes (>= 47990) — o template encheu o contexto: a rede tem de ser revista`);
  encheAte(plano, 47990 - outros, "o plano de implementacao");
  ok("derivado como os reais: guard proprio com SKIP declarado e par na varredura, CHANGELOG com historia, contexto e README do projeto, uma rule perto do tecto, e as rules carregadas e o contexto no limite exato");
}

// --- 3g. o derivado que usa os OPT-OUTS ------------------------------------------
// O template oferece-os e as suites nao os aguentavam (#189): o processo minimo da §2.6 (podar nove
// workflows) deixava o `test-guards` com 3 falhas, e dispensar o Cursor juntava mais 5. As
// suites do template correm sobre o proprio repo, com o inventario COMPLETO; esta simulacao e o
// caso oposto — o derivado que dispensou o que e opcional —, e e por isso que os dois juntos
// cobrem os dois extremos.
//
// A lista a podar vem do PROPRIO `BOOTSTRAP.md` (a frase do processo minimo), e nao escrita aqui:
// escrita a mao, envelhecia no primeiro workflow novo, e a simulacao podava outra coisa.
export function comOptOuts({ dir, ok, fatal }) {
  const { podar } = listasDoMinimo(leOuNull(join(dir, ".agent/BOOTSTRAP.md")));
  if (podar.length === 0) fatal("nao derivei os workflows do processo minimo do BOOTSTRAP.md (§2.6) — a frase mudou de forma?");
  const n = podaWorkflows(dir, podar);
  rmSync(join(dir, ".cursor"), { recursive: true, force: true });
  ok(`derivado com os opt-outs: processo minimo (${podar.length} workflows podados, ficam ${n}) e sem .cursor/`);
}

/** As DUAS listas da frase do processo minimo (`BOOTSTRAP.md` §1, a decisao de arranque): os essenciais e os que se
 *  podam, lidas num so sitio (#529). Um teste no template compara os essenciais com `WORKFLOWS_MINIMO`. Uma lista
 *  vazia e a frase que mudou de forma. */
export function listasDoMinimo(bootstrap) {
  const lista = (re) => {
    const m = re.exec(bootstrap ?? "");
    return m ? [...m[1].matchAll(/`([\w-]+)`/g)].map((x) => x[1]) : [];
  };
  return { essenciais: lista(/workflows essenciais \(([^)]*?)(?: —|\))/), podar: lista(/remover os restantes\*\* \(([^)]*?)(?: —|\))/) };
}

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
      if (c !== null) writeFileSync(join(dir, rel), c.split("\n").filter((l) => !l.includes(`workflows/${w}.md`) && !l.includes(`\`/${w}\``)).join("\n"));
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
