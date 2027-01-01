#!/usr/bin/env node
/**
 * Simula um PROJETO DERIVADO e corre la as verificacoes — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE: este repo e um template, e a promessa dele e "funciona no teu projeto
 * derivado". Todas as outras suites correm sobre o template **nu** — placeholders por
 * substituir, rules do bootstrap por gerar. Nenhuma testava a promessa.
 *
 * Nao e teorico: a primeira corrida encontrou a checklist do `BOOTSTRAP.md` a mandar deixar o
 * `anti-patterns.md` "sem entradas" — estado em que o consumidor leva exit 1 **no dia 1**. Tres
 * leituras independentes nao viram; uma corrida viu em minutos.
 *
 * NAO E UM `check-*.mjs`, e o nome e deliberado: a descoberta do `mutation-sweep.mjs` exigiria
 * par a um alvo sem sitios de aviso proprios. Este ficheiro **orquestra** verificadores que ja
 * tem par e suite; a logica dele tem suite propria em `test-simulate-derived.mjs`.
 *
 * O QUE FAZ, a espelhar a Fase 2 do `BOOTSTRAP.md`:
 *   1. copia o repo sem `.git` nem o que nao pertence a um clone novo;
 *   2. substitui os placeholders (`{{ ... }}`);
 *   3. cria as rules que o bootstrap GERA (sao o discriminador de "bootstrap concluido"), e da ao derivado o Dependabot
 *      de um repo PRIVADO: o `.github/dependabot.yml` passa a ser o exemplo mensal, como a 2.x manda (#485). Com
 *      `SIMULATE_PRIVADO=1`, tambem o `ci.yml` de um privado: o pacote de um job no modo completo, com a cache e
 *      `modo: completo` na marca (#487); sem ele, o `ci.yml` fica o do template (o estado do bootstrap);
 *   4. corre os verificadores e as suites, e reprova se algum sair != 0.
 *
 * A lista de extensoes do passo 2 nao precisa de estar perfeita para o resultado ser de
 * confianca: se faltar alguma, sobram placeholders e o **Guard 13 dispara** no passo 4. A
 * simulacao denuncia-se a si mesma em vez de passar a medir menos.
 *
 * O LIMITE, dito por inteiro (e o mesmo erro que o `TP7` documenta): isto simula o **estado**
 * "bootstrap concluido", nao **executa a checklist** passo a passo. Aplica os mecanicos (2.1, 2.2
 * e o destrutivo do 2.8). Uma instrucao errada noutro passo so e apanhada a mao: reduz a janela,
 * nao a fecha. Quem acrescentar um passo mecanico a Fase 2 devia acrescenta-lo aqui.
 *
 * Uso:
 *   node .agent/scripts/simulate-derived.mjs             # corre tudo
 *   node .agent/scripts/simulate-derived.mjs --keep      # nao apaga a copia (para inspeccionar)
 *   node .agent/scripts/simulate-derived.mjs --skips     # e a varredura --skips no derivado maduro (#308; no CI, SIMULATE_SKIPS=1)
 *   SIMULATE_PRIVADO=1 node .agent/scripts/simulate-derived.mjs   # o derivado privado, com o CI de um job (#487)
 *   SIMULATE_PRIVACIDADE=nao node .agent/scripts/simulate-derived.mjs   # "nao" a privacidade: so o nivel base (#495)
 *   node .agent/scripts/simulate-derived.mjs --only=check-doc-versions,test-guards
 */

import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync, existsSync } from "fs";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";
import { dirname, resolve, join, sep } from "path";
import { ehDerivado, rulesGeradasDe } from "./lib/derivado.mjs";
import { criaTmp, limpaTmpsAntigos, limpaFixturesDeTeste } from "./lib/tmp-limpo.mjs";
import { leOuNull } from "./lib/ficheiros.mjs";
import { foraDoTemplate } from "./lib/fora-do-template.mjs";
import { comandosDoCI, correNaBateria } from "./lib/medida-upgrade.mjs";
import { comModoCompleto } from "./lib/exemplo-ci.mjs";
import { comHistoria, queConfigurou, comFicheirosGrandes, comoUmDerivadoReal, comOptOuts } from "./lib/derivado-maduro.mjs";
import { comDocsDoProduto, comPrivacidade } from "./lib/derivado-docs.mjs";
import { esperaVez } from "./lib/trava.mjs";
import { codigoDe, correTodas, ehSuite, mataEmCurso, nucleosLivres, opcoesDaBateria, paraEmCurso, quantasDeCadaVez, saidaDe } from "./lib/suites-em-paralelo.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");


/** Tipos que a Fase 2.1 do BOOTSTRAP manda varrer. Se esta lista ficar curta, sobram
 *  placeholders e o Guard 13 reprova no passo 4 — por desenho. */
const SUBSTITUIVEIS = /\.(md|mdc|mjs|json|yml|yaml|toml)$/;
const SUBSTITUIVEIS_SEM_EXT = new Set(["LICENSE", "CODEOWNERS"]);
/** Os hooks do git nao tem extensao (o git exige o nome exacto do evento), logo precisam de
 *  regra propria — e foi por nao a terem que um `{{ PROJECT_NAME }}` la sobrevivia ao bootstrap. */
const substituivel = (rel, nome) =>
  rel.startsWith(".githooks/") || SUBSTITUIVEIS.test(nome) || SUBSTITUIVEIS_SEM_EXT.has(nome);

/** `{{args}}` e um placeholder dos command templates do Gemini, nao do bootstrap. */
const PLACEHOLDER = /\{\{(?!args\})[A-Z_]+\}\}/g;



// Num derivado esta promessa nao se pode verificar: o que o script configura ja esta configurado.
// Corria e falhava a queixar-se de literais, mandando procurar um defeito no template em vez de
// dizer que o script esta no sitio errado. SKIP visivel, como o irmao. Deteccao: `lib/derivado.mjs`.
if (ehDerivado((rel) => leOuNull(join(ROOT, rel)))) {
  console.log("  SKIP  simulacao de projeto derivado — este repo JA e um derivado, nao o template.");
  console.log("        O que este script configura ja esta configurado; mediria outra coisa.\n");
  process.exit(0);
}

let problemas = 0;
const warn = (m) => {
  console.log(`  WARN  ${m}`);
  problemas++;
};
const ok = (m) => console.log(`  OK    ${m}`);
/** Nao consegui medir: reprova na hora. Existe como funcao e nao como `console.log` +
 *  `process.exit` soltos — ver a nota equivalente no `check-test-surface.mjs`. */
/** Onde a copia vive, para o `fatal()` a poder limpar. Sem isto, cada caminho de recusa
 *  depois do passo 1 saia com `process.exit(1)` e deixava a copia do REPO INTEIRO em
 *  `/tmp` — num projeto derivado isso inclui `.env`, `*.pem` e tudo o resto. Medido: 63
 *  copias orfas acumuladas. */
let copiaAtiva = null;
const limpaCopia = () => {
  if (copiaAtiva && !process.argv.includes("--keep")) {
    try {
      rmSync(copiaAtiva, { recursive: true, force: true });
    } catch {
      /* melhor esforco: nao mascarar a razao real da saida */
    }
    copiaAtiva = null;
  }
};
const fatal = (m) => {
  limpaCopia();
  console.log(`  WARN  ${m}`);
  console.log("");
  process.exit(1);
};
// Tambem numa excepcao nao prevista ou num Ctrl-C.
process.on("exit", () => (mataEmCurso(), limpaCopia())); // as suites ainda vivas primeiro (#720)
process.on("SIGINT", async () => {
  await paraEmCurso(); // espera pelas suites, como o `execFileSync` esperava (#720)
  limpaCopia();
  process.exit(130);
});

// Os comandos que um derivado corre, DERIVADOS dos jobs `guard-tests` e `sweep` do `ci.yml` (uma lista a mao
// media menos a cada suite nova). O leitor vive num sitio so, `lib/medida-upgrade.mjs`, com as
// exclusoes e as razoes delas: havia uma segunda copia aqui, e ficou para tras nos tres defeitos
// que a do `lib/` corrigiu — corria passos comentados, lia os jobs seguintes, e nao via os blocos
// `run: |` (#198). A varredura de mutacao fica de fora da bateria; a `--skips` corre-se a parte, com `--skips`.
const COMANDOS = comandosDoCI(ROOT)?.filter(correNaBateria) ?? null;
if (COMANDOS === null || COMANDOS.length === 0) {
  // TP2: "nao consegui ler o ci.yml" != "nao ha comandos a correr". Uma lista vazia faria a
  // simulacao passar sem medir nada.
  console.log("  WARN  nao derivei nenhum comando do job `guard-tests` do ci.yml — o job mudou de nome ou de formato?");
  console.log("");
  process.exit(1);
}

const args = process.argv.slice(2);
const manter = args.includes("--keep");
const only = args.find((a) => a.startsWith("--only="))?.slice("--only=".length);
const selecionados = only
  ? COMANDOS.filter((c) => only.split(",").some((o) => c.includes(o.trim())))
  : [...COMANDOS];

if (selecionados.length === 0) {
  fatal(`--only=${only} nao seleccionou nenhum comando — nada a correr nao e sucesso`);
}
// `--skips` (no CI, `SIMULATE_SKIPS=1`: o comando fica o do `allow`), #308 parte 3: a varredura `--skips`
// sobre o derivado MADURO, como mais um comando da bateria. O R7B-7 (assercoes SKIP/NOTE que passavam
// por acidente) so apareceu no CI de um derivado: nenhum CI do template a corria sobre um derivado com
// historia. Precisa de `.git` na copia, que o passo 4 cria so neste modo.
const comSkips = args.includes("--skips") || process.env.SIMULATE_SKIPS === "1";
// SAI do ambiente logo aqui (leitor do #308): herdada, a suite do simulador que a bateria corre lancava
// simuladores de fixture tambem com a `--skips`, sem varredura nenhuma neles — o passo ficava vermelho.
delete process.env.SIMULATE_SKIPS;
// `SIMULATE_PRIVADO=1` (#487): o derivado PRIVADO com a maquinaria, com o `ci.yml` do pacote de um job (o 3e''). Por
// omissao fica o estado que o BOOTSTRAP produz, com o `ci.yml` do template: as duas formas existem nos derivados reais,
// e o CI corre as duas (leitor do #487: com o pacote sempre, o caso por omissao deixava de ser medido). Sai tambem do
// ambiente, pela razao da `--skips`.
const comPrivado = process.env.SIMULATE_PRIVADO === "1";
delete process.env.SIMULATE_PRIVADO;
// `SIMULATE_PRIVACIDADE=nao` (#495): o "nao" a 1.a pergunta da privacidade (so o nivel base). Por omissao, "sim". Sai
// do ambiente pela mesma razao; um valor que nao seja `sim` nem `nao` recusa, em vez de passar calado a "sim".
const privacidade = process.env.SIMULATE_PRIVACIDADE ?? "sim";
delete process.env.SIMULATE_PRIVACIDADE;
if (comSkips) selecionados.push([".agent/scripts/mutation-sweep.mjs", "--skips"]);

console.log("\n=== Simulacao de projeto derivado ===\n");
await esperaVez("simulate-derived", { nucleosLivres }); // a vez na maquina (#648), antes da limpeza e da copia

// --- 1. copiar -----------------------------------------------------------------
// A copia so se limpa a saida no caso NORMAL: um `SIGKILL` nao se apanha, e foi assim que
// ficaram 33 MB por corrida interrompida. Quem varre o que sobrou e a corrida SEGUINTE, no
// arranque — e so o que ja nao tem dono vivo, porque duas corridas em paralelo acontecem.
const abandonadas = limpaTmpsAntigos("derivado-") + limpaFixturesDeTeste();
if (abandonadas) console.log(`  OK    ${abandonadas} copia(s) de corridas interrompidas apagadas`);
const dir = criaTmp("derivado-");
copiaAtiva = dir;
// O que NAO e do template nao entra na copia: o que o git dele ignora, e nomes de segredo. Era uma
// lista escrita a mao aqui (`TEMPLATE-FIXES*`, `.claude/state`, `.pem`...), uma segunda copia da
// regra do motor do `/upgrade`, e ja tinha divergido do `.gitignore`: os `RELATORIO-*.md` entravam
// (#182). A regra vive num sitio so — `lib/fora-do-template.mjs` — e e o git que responde (`TP8`).
//
// Tem de valer a QUALQUER profundidade, e nao so a raiz: o filtro corria uma vez por entrada de
// topo e o `cpSync` copiava o resto sem perguntar. Medido: `.claude/state` estava na lista e
// entrava sempre, e um `.pem` ou um `.env.local` em qualquer subpasta tambem — e a copia ia parar
// a `/tmp`, onde ficava se o script saisse por `fatal()`.
const { razao: foraDoRepo, erro: semIgnorados } = foraDoTemplate(ROOT);
if (semIgnorados !== undefined) {
  fatal(`nao consegui perguntar ao git o que o template ignora (${semIgnorados}) — sem isso copiava-se o que nao e do template, segredos incluidos`);
}
/** @param rel caminho relativo a ROOT, com `/` (ex: `.claude/state`). O `.git` sai a parte: o git
 *  nao o declara como ignorado, e nao e conteudo do projeto. */
const excluido = (rel) => rel === ".git" || rel.startsWith(".git/") || foraDoRepo(rel) !== null;

let copiados = 0;
for (const e of readdirSync(ROOT, { withFileTypes: true })) {
  if (excluido(e.name)) continue;
  cpSync(join(ROOT, e.name), join(dir, e.name), {
    recursive: true,
    // `src` vem absoluto; reduzir a um caminho relativo a ROOT antes de decidir.
    filter: (src) => !excluido(src.slice(ROOT.length + 1).split(sep).join("/")),
  });
  copiados++;
}
// NAO ha um `if (copiados === 0) fatal(...)` aqui, e a ausencia e deliberada: este script vive
// em `.agent/scripts/`, logo `.agent` esta SEMPRE na raiz e e sempre copiado — `copiados` nunca
// pode ser zero. Era codigo de defesa que nenhum teste podia alcancar.
//
// Quem o apanhou foi a varredura de mutacao, na PRIMEIRA vez que este ficheiro foi medido: ele
// nao casava a convencao `check-*.mjs` da descoberta e por isso nunca tinha sido varrido, apesar
// de ter sitios de recusa e suite propria. Codigo de defesa que nenhum teste cobre e peso morto
// — e a varredura reprova-o, com razao (a mesma nota existe no `check-test-surface.mjs`).

// --- 2.0. marcador de origem. ESTAVA EM FALTA: sem ele `ehDerivado()` da false na copia e o
// Guard 13 — a unica rede de placeholders — saltava em TODAS as corridas (`scripts-guide-why.md`).
// No formato do #722 (o Guard 25 reprova o resto); o `processo:` e o apagar do `TEMPLATE_VERSION` pelo script do §2.6.
writeFileSync(join(dir, ".agent/.template-version"), `commit: ${"0".repeat(40)}\nversao: v0.0.0\ntemplate: https://github.com/simulacao/template.git\ndata: 1970-01-01\n`);
execFileSync(process.execPath, [join(dir, ".agent/scripts/grava-marca.mjs"), "--processo"], { cwd: dir, stdio: "ignore" });
ok("marcador `.agent/.template-version` gravado (Fase 2.0, e o `processo:` do §2.6) — e ele que liga o Guard 13");

// --- 2. substituir placeholders -------------------------------------------------
let tocados = 0;
const anda = (rel) => {
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const sub = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      anda(sub);
      continue;
    }
    if (!substituivel(sub, e.name)) continue;
    const p = join(dir, sub);
    const c = readFileSync(p, "utf8");
    const novo = c.replace(PLACEHOLDER, "ProjetoDerivado");
    if (novo !== c) {
      writeFileSync(p, novo);
      tocados++;
    }
  }
};
anda("");
ok(`${copiados} entrada(s) copiada(s), ${tocados} ficheiro(s) com placeholders substituidos`);

// O invariante que importa nao e "substitui alguma coisa" — e "nao sobrou nada". A primeira
// versao reprovava com `tocados === 0`, e isso era **inalcancavel**: este proprio ficheiro tem
// um placeholder no cabecalho, logo a contagem nunca e zero enquanto ele existir. Pior, o unico
// sitio onde chegaria a ser zero e um projeto ja bootstrapado — onde zero e o estado CORRECTO —
// e o script reprovava em todos os consumidores. E o `TP7` e o `TP3` no mesmo sitio.
//
// Isto, sim, dispara quando a lista de extensoes fica curta: sobra um `{{...}}` na copia e a
// simulacao deixa de ser fiel. O `BOOTSTRAP.md` e o `README.md` ficam de fora porque
// **documentam** os placeholders — e a mesma excecao que o Guard 13 faz.
const DOCUMENTAM = new Set([".agent/BOOTSTRAP.md", "README.md"]);
/** Nao sao texto: um `{{...}}` la dentro nao instrui agente nenhum, e ler binario como utf8 so
 *  produz ruido. */
const BINARIOS = /\.(png|jpe?g|gif|webp|svg|ico|pdf|zip|gz|woff2?|ttf|otf|mp[34]|mov)$/i;
const sobras = [];
const procura = (rel) => {
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const sub = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      procura(sub);
      continue;
    }
    if (DOCUMENTAM.has(sub)) continue;
    // **Sem** o filtro `SUBSTITUIVEIS`, e e o ponto todo: com ele, um tipo de ficheiro que a
    // substituicao nao cobre era tambem ignorado por esta varredura — cega precisamente ao
    // caso que diz apanhar. Apanhado pelo teste, nao pela leitura.
    if (BINARIOS.test(e.name)) continue;
    let c;
    try {
      c = readFileSync(join(dir, sub), "utf8");
    } catch {
      continue; // ilegivel como texto: nao e onde um placeholder engana alguem
    }
    const m = c.match(PLACEHOLDER);
    if (m) sobras.push(`${sub} (${[...new Set(m)].join(", ")})`);
  }
};
procura("");
if (sobras.length) {
  fatal(
    `sobraram placeholders por substituir em ${sobras.length} ficheiro(s) — a simulacao nao e ` +
      `fiel a um projeto bootstrapado. Primeiro: ${sobras[0]}`
  );
}

// --- 3. gerar as rules do bootstrap ----------------------------------------------
// Este simulador so faz sentido NO TEMPLATE: simula derivar um projeto a partir dele. Num
// projeto ja derivado o `BOOTSTRAP.md` foi apagado (a propria documentacao manda apaga-lo),
// e reprovar por isso punha o CI de todos os consumidores vermelho no primeiro PR — medido.
// Sair 0 com a razao VISIVEL, e nao em silencio: "nao se aplica aqui" != "correu e passou".
if (leOuNull(join(ROOT, ".agent/BOOTSTRAP.md")) === null) {
  console.log("\n  SKIP  simulacao de projeto derivado — este repo ja e um derivado (sem .agent/BOOTSTRAP.md).");
  console.log("        A simulacao so se aplica ao template de origem.\n");
  process.exit(0);
}

const geradas = rulesGeradasDe(leOuNull(join(ROOT, ".agent/BOOTSTRAP.md")));
if (geradas.length === 0) {
  fatal("nao derivei nenhuma rule gerada da seccao 2.2 do BOOTSTRAP.md — o formato mudou?");
}
// O caminho do projeto EXISTENTE (#288): a Fase 0-R serve quem adota o template num repo com codigo,
// e a instrucao de arranque (antes da primeira `## Fase`) e o que la leva o agente. Sem uma ou outra,
// o bootstrap de um projeto existente voltava a responder de memoria — e nada o diria. A instrucao tem
// de MANDAR comecar por ela, e a seccao tem de trazer a regra que a torna segura (so leitura).
{
  const b = leOuNull(join(ROOT, ".agent/BOOTSTRAP.md")) ?? "";
  const secao = b.split(/^## Fase 0-R\b/m)[1]?.split(/^## /m)[0] ?? "";
  if (!secao || !/So leitura/.test(secao) || !/comecar pela \*\*Fase 0-R\*\*/.test(b.split(/^## Fase /m)[0])) {
    fatal("o BOOTSTRAP.md perdeu a Fase 0-R (projeto existente) ou a instrucao que la leva — ver o #288");
  }
}
for (const rel of geradas) {
  const p = join(dir, rel);
  mkdirSync(dirname(p), { recursive: true });
  const nome = rel.split("/").pop().replace(".md", "");
  writeFileSync(p, `# ${nome} (ProjetoDerivado)\n\nConteudo gerado no bootstrap deste projeto.\n`);
}
ok(`${geradas.length} rule(s) do bootstrap geradas: ${geradas.map((g) => g.split("/").pop()).join(", ")}`);

// --- 3b. o unico passo DESTRUTIVO da Fase 2 que e mecanico ------------------------
// A 2.8 manda apagar o exemplo comentado do `anti-patterns.md` — e **so** esse. Foi aqui que
// a instrucao esteve errada (mandava deixar o ficheiro sem entradas, o que deixa dezenas de
// citacoes penduradas); simular o passo certo e o que impede a versao errada de voltar sem
// ninguem notar.
{
  const rel = ".agent/rules/anti-patterns.md";
  const p = join(dir, rel);
  const c = leOuNull(p);
  if (c !== null) {
    const semExemplo = c.replace(/<!--[\s\S]*?-->\n*/g, "");
    if (semExemplo !== c) {
      writeFileSync(p, semExemplo);
      ok("exemplo comentado do anti-patterns.md removido (passo 2.8)");
    } else {
      ok("anti-patterns.md sem exemplo comentado a remover");
    }
  }
}

// --- 3c/3d/3e. a MATURIDADE do derivado -------------------------------------------
// Do dia 1 para o dia 100: um anti-padrao proprio, a configuracao preenchida, ficheiros
// grandes seus. Tres dos quatro achados de uma ronda de revisao viviam so aqui — um derivado
// por estrear nao os expoe.
//
// Vivem em `lib/derivado-maduro.mjs` desde que este ficheiro bateu nas 500 linhas do Guard 17.
// Os corpos foram movidos VERBATIM; o que mudou foi a moldura (cada bloco passou a funcao, e
// `dir`/`ok`/`fatal` passaram de fecho de escopo a parametro).
comHistoria({ dir, ok });
queConfigurou({ dir, ok, fatal });
await comFicheirosGrandes({ dir, ok, fatal });
comoUmDerivadoReal({ dir, ok, fatal });
comOptOuts({ dir, ok, fatal });

// --- 3d''. o `docs/` do produto (#585) ------------------------------------------------
// O BOOTSTRAP manda criar o `docs/README.md` (o indice das 8 pastas) a partir do modelo. Deriva-se do TEXTO dele, como
// o Dependabot abaixo — e a ausencia REPROVA: com um `ok` calado, um BOOTSTRAP que perdesse o passo passava verde.
comDocsDoProduto({ ROOT, dir, ok, fatal });
comPrivacidade({ ROOT, dir, ok, fatal, resposta: privacidade });

// --- 3e'. o Dependabot de um derivado PRIVADO: o mensal (#485) ------------------------
// O `BOOTSTRAP.md` manda um repo privado trocar o `.github/dependabot.yml` pelo exemplo mensal. A simulacao ficava com o
// semanal (um derivado publico), e por isso nao viu que o `test-ci-exemplo` reprovava em TODO o derivado privado — os
// derivados reais conhecidos sao privados, e foi um deles que o encontrou, no `/upgrade`. Simula-se o caso que custa.
// O `ci.yml` de um privado (o pacote de um job, com os blocos MODO COMPLETO) vem a seguir, no 3e'' (#487).
{
  const manda = (leOuNull(join(ROOT, ".agent/BOOTSTRAP.md")) ?? "").includes("src/docs/exemplos/dependabot-privado.yml");
  const exemplo = leOuNull(join(dir, "src/docs/exemplos/dependabot-privado.yml"));
  // O BOOTSTRAP manda e o exemplo falta: parar, em vez de seguir calado como um derivado publico.
  if (manda && exemplo === null) fatal("o BOOTSTRAP manda trocar o dependabot.yml pelo src/docs/exemplos/dependabot-privado.yml, e ele nao existe");
  if (manda) {
    writeFileSync(join(dir, ".github/dependabot.yml"), exemplo);
    ok("um derivado privado: o .github/dependabot.yml e o exemplo mensal (BOOTSTRAP, #440)");
  } else {
    ok("o BOOTSTRAP ja nao manda trocar o dependabot.yml num privado — fica o do template");
  }

  // --- 3e''. o CI de um derivado PRIVADO com a maquinaria (#487) ---------------------------------------------------
  // Um privado usa o pacote de um job (`upgrade-derivados-privados.md` §6) com os dois blocos MODO COMPLETO
  // descomentados, e a marca diz `modo: completo`. Com o `ci.yml` do template, as suites que leem o `ci.yml` real nunca
  // viam a forma de um privado — a familia do defeito do #485. So com `SIMULATE_PRIVADO=1`, e com a ordem do
  // Dependabot no BOOTSTRAP (sem ela, nao ha privado a simular: dize-lo, e nao correr o publico como se fosse).
  if (comPrivado && !manda) fatal("SIMULATE_PRIVADO=1 e o BOOTSTRAP ja nao manda nada a um repo privado: nao ha derivado privado a simular");
  if (!comPrivado) ok("o ci.yml fica o do template (o estado do bootstrap); o de um privado simula-se com SIMULATE_PRIVADO=1");
  if (comPrivado) {
    const pacote = leOuNull(join(dir, "src/docs/exemplos/ci-sem-maquinaria.yml"));
    const cache = leOuNull(join(dir, "src/docs/exemplos/cache-sem-maquinaria.yml"));
    if (pacote === null || cache === null) fatal("um derivado privado usa o src/docs/exemplos/ci-sem-maquinaria.yml e o cache-sem-maquinaria.yml, e um deles nao existe");
    const completo = comModoCompleto(pacote);
    if (completo === null) fatal("o ci-sem-maquinaria.yml nao tem os dois blocos MODO COMPLETO (a) e (b) como o comModoCompleto os le");
    writeFileSync(join(dir, ".github/workflows/ci.yml"), completo);
    writeFileSync(join(dir, ".github/workflows/cache.yml"), cache);
    writeFileSync(join(dir, ".agent/.template-version"), `${readFileSync(join(dir, ".agent/.template-version"), "utf8")}modo: completo\n`);
    // O que se corre continua a ser o `guard-tests` do template (e o que se mede); o do pacote tem de ser o mesmo, senao
    // um derivado privado corria menos do que esta simulacao diz que corre.
    const doPacote = comandosDoCI(dir)?.filter(correNaBateria) ?? [];
    const so = (a, b) => a.filter((c) => !b.some((d) => String(d) === String(c))).map(String);
    const diff = [...so(COMANDOS, doPacote).map((c) => `so no template: ${c}`), ...so(doPacote, COMANDOS).map((c) => `so no pacote: ${c}`)];
    if (diff.length) fatal(`o guard-tests do pacote nao e o do template (${diff.join("; ")})`);
    ok(`um derivado privado: o ci.yml e o pacote de um job no modo completo, com a cache e \`modo: completo\` na marca (${doPacote.length} comandos, os do template)`);
  }
}

// --- 3f. apagar o BOOTSTRAP.md, que e o ULTIMO passo da checklist ------------------
// O `ehDerivado()` tem dois sinais: o marcador presente **ou** este ficheiro ausente. Desde o
// #100 a simulacao escrevia o primeiro e nunca apagava o segundo, logo montava um estado que
// nenhum derivado real tem — a propria checklist manda apagar o `BOOTSTRAP.md` no fim, e e por
// isso que ele e um sinal.
//
// POR AQUI E NAO ANTES, e a ordem importa: e o ultimo passo da Fase 2 tal como na checklist. O
// que o le durante a simulacao le o do REPO DE ORIGEM e nao o da copia (a lista de rules a
// gerar, acima), logo apaga-lo aqui nao rouba nada a nenhum passo.
//
// MEDIDO ANTES DE APAGAR, porque um verde depois de remover um ficheiro pode ser "menos coisas
// verificadas" em vez de "tudo continua verificado" — que e o `TP2`. Montou-se o derivado,
// correram-se os guards com e sem o ficheiro, e compararam-se as listas de `SKIP`: **4 e 4,
// identicas**. (Medido de novo no #302: com o derivado maduro montado como esta hoje, o Guard 12e
// da `SKIP` — nenhuma citacao propria do numero de workflows sobra fora deste ficheiro —, e e
// esse o estado de um derivado real. O SKIP e visivel, e uma assercao sobre ele tem de o nomear
// inteiro: `SKIP  Guard 12` casava-o.)
rmSync(join(dir, ".agent/BOOTSTRAP.md"), { force: true });
ok("BOOTSTRAP.md apagado (passo final da checklist) — o segundo sinal do ehDerivado() fica montado");

// --- 4. correr -------------------------------------------------------------------
console.log("");
// A varredura le o repo (a copia nao traz o `.git`): um commit so, o estado montado acima.
if (comSkips) {
  for (const a of [["init", "-q"], ["add", "-A"], ["-c", "user.email=s@s", "-c", "user.name=s", "commit", "-q", "-m", "derivado maduro"]]) {
    execFileSync("git", a, { cwd: dir, stdio: "ignore" });
  }
}
// So as SUITES do template em paralelo (#720), como no `correBateria`: os `check-*` e a varredura `--skips` (que ja usa
// varios nucleos) em serie, depois. As mesmas, todas, e o relatorio pela ordem dada.
const itens = selecionados.map((i) => [].concat(i));
const presentes = itens.filter(([c]) => existsSync(join(dir, c)));
const lote = (juntas) => presentes.filter((i) => (i.length === 1 && ehSuite(i[0])) === juntas);
const corrida = new Map();
for (const [grupo, n] of [[lote(true), quantasDeCadaVez(undefined, undefined, { livres: () => nucleosLivres() })], [lote(false), 1]]) {
  const rs = await correTodas(grupo.map(([c, ...extra]) => [process.execPath, join(dir, c), ...extra]), n, undefined, opcoesDaBateria(dir));
  grupo.forEach((i, k) => corrida.set(i, rs[k]));
}
let corridos = 0;
for (const item of itens) {
  const [c] = item;
  const r = corrida.get(item);
  if (!r) {
    warn(`${c}: ausente na copia — nao consegui correr`);
    continue;
  }
  const code = codigoDe(r);
  const out = saidaDe(r); // o que o `execFileSync` dava: so o stdout, se passou
  corridos++;
  const resumo = (out.match(/^\s*\d+ passaram, \d+ falharam\.$/m) ?? [""])[0].trim();
  if (code === 0) {
    ok(`${c}${resumo ? ` — ${resumo}` : ""}`);
  } else {
    warn(`${c}: exit ${code}${resumo ? ` — ${resumo}` : ""}`);
    // E as linhas da VARREDURA (#308, parte 3): o veredicto dela vem em `INCOMPLETA` e no sitio por
    // cobrir (`L<n>:`), nao em WARN/FAIL — sem isto, um passo vermelho nao dizia qual sitio.
    for (const l of out.split("\n").filter((l) => /^\s*(WARN|FAIL|INCOMPLETA|SEM PAR|SINAL ERRADO|SEM SUITE|ALVO AUSENTE|LINHA AMBIGUA|NADA MEDIDO|BASELINE VERMELHA|TIMEOUT|REBENTOU|VARREDURA NAO CONCLUSIVA|L\d+:)/.test(l)).slice(0, 8)) {
      console.log(`          ${l.trim()}`);
    }
  }
}

if (!manter) limpaCopia();
else console.log(`\n  copia mantida em ${dir}`);

// Zero comandos corridos com uma seleccao valida seria dar OK sem ter medido nada.
if (corridos === 0) fatal("nenhum comando chegou a correr — a simulacao nao mediu nada");

console.log("");
if (problemas > 0) {
  console.log(`WARNING: ${problemas} verificacao(oes) falham num projeto DERIVADO.`);
  console.log("         Passam no template nu — logo o defeito e do bootstrap ou de uma");
  console.log("         assercao que depende do estado deste repo (ver TP3).\n");
  process.exit(1);
}
console.log(`  ${corridos} verificacao(oes) verdes num projeto derivado.\n`);
