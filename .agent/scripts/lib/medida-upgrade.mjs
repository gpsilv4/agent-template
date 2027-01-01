/**
 * Medir o impacto de um upgrade numa arvore — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE: a pergunta da seccao 2b do `/upgrade` — *"o que e que este upgrade faz
 * reprovar num projeto que estava verde?"* — poe-se dos DOIS lados. Do lado do template,
 * contra um consumidor montado a partir de uma tag; do lado de um projeto derivado, contra a
 * arvore que ele tem hoje. A pergunta e a mesma, logo o instrumento tambem tem de ser: duas
 * copias disto a concordar a mao eram o `TP8`, e a que estivesse do lado menos corrido
 * envelhecia sem ninguem reparar.
 *
 * O QUE DA:
 *   - `comandosDoCI(raiz)` — os verificadores que os jobs `guard-tests` e `sweep` correm, DERIVADOS do
 *     `ci.yml` dessa raiz e nao escritos a mao;
 *   - `correBateria({dir, comandos})` — corre-os dentro de uma copia e devolve os que reprovam;
 *   - `adapta2bGuard17({dir, fatal})` — a unica adaptacao da 2b que e mecanica.
 *
 * A RAIZ E PARAMETRO e nao uma constante: quem mede do lado do template quer os comandos do
 * template; quem mede dentro de um derivado quer, para o ANTES, os que o projeto corre hoje, e
 * para o DEPOIS os que o template novo traz. Cravar a raiz aqui obrigava um dos dois lados a
 * medir a lista do outro — e a medir bem uma coisa que ninguem lhe perguntou.
 */

import { execFileSync } from "child_process";
import { readFileSync, readdirSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import { pathToFileURL } from "url";
import { leOuNull } from "./ficheiros.mjs";
import { codigoDe, correTodas, ehSuite, nucleosLivres, opcoesDaBateria, quantasDeCadaVez, saidaDe } from "./suites-em-paralelo.mjs";
import { andaFicheiros, aplicaUpgradeMecanico } from "./upgrade-mecanico.mjs";
import { imprimeAntesDeAprovar } from "./saida-upgrade.mjs";
import { aplicaRemovidos } from "./ciclo-workflows.mjs";
import { agentesDesatualizados } from "./agentes.mjs";
import { regrasEmFalta } from "./permissoes.mjs";
import { fronteiraDa2b, validaFronteiraEm, notasDaLigacaoParcial } from "./fronteira-upgrade.mjs";
import { notasDaFormaDoCi } from "./medida-upgrade-ci.mjs";
import { modoDoProjeto, mensagemDoModo, textoDoJob } from "./modo-upgrade.mjs";
import { comoClonar, confirmaTemplateLimpoNumaTag, confirmaSemDowngrade, projetoDe } from "./origem-upgrade.mjs";

/** A fronteira de permissoes (#301, R7B-1): o que o `settings.json` do template tem e o do projeto nao. O motor nao
 *  toca no `settings.json` (e do projeto), e a tabela do `/upgrade` mandava "trazer regras novas" em prosa: um derivado
 *  passou varias rondas sem o `ask` dos hooks. Lista LITERAL, para copiar. Usada pela 2b (as tres listas) e pelo modo
 *  parcial (#429: so `deny`/`ask`, o `allow` em falta e o da maquinaria que ele nao traz). */
function notasDasPermissoes({ raiz, template, note, listas }) {
  const [setAqui, setLa] = [leOuNull(join(raiz, ".claude/settings.json")), leOuNull(join(template, ".claude/settings.json"))];
  const falta = regrasEmFalta(setAqui, setLa);
  // Os dois existem e nao se comparam (um nao e JSON valido): dize-lo — "nao comparei" nao e "nao falta
  // nada" (auditoria do #308). Sem o do projeto e um projeto sem Claude Code: nada a dizer.
  if (falta === null && setAqui !== null && setLa !== null) note(`nao consegui comparar o \`${listas.join("`/`")}\` com o do template: um dos settings.json nao e JSON valido`);
  for (const lista of listas) {
    if (falta?.[lista].length) {
      // O `allow` em falta nao tira protecao: sem ele, cada verificador da maquinaria pede aprovacao (#317).
      const qual = lista === "allow" ? " da maquinaria" : "";
      const como = lista === "allow" ? "nem cobre por um prefixo" : "literalmente";
      note(`o \`${lista}\` do settings.json do template tem ${falta[lista].length} regra(s)${qual} que o deste projeto nao tem, ${como}: ${falta[lista].join(", ")} — trazer, ou decidir que nao`);
    }
  }
  // Um `!` (#595) corta as regras de caminho ANTERIORES: a lista acima e plana, e no fim do `deny` abria o `secrets/**`.
  if (listas.includes("deny") && falta?.deny.some((r) => /^\w+\(\s*!/.test(r))) note("as regras com `!` (os exemplos do `.env`, #595) inserem-se LOGO A SEGUIR as regras do `.env` e antes de qualquer outra regra de caminho — no fim do `deny` abriam tambem o `secrets/.env.example`; e as `Edit`/`Write(./**/.env*)` que estejam mais abaixo SOBEM para cima delas (um `!` antes da regra larga nao abre nada); correr antes o Guard 23, que reprova um exemplo com um segredo real (BOOTSTRAP §2.9)");
}

/** Os comandos que o consumidor corre, DERIVADOS dos jobs `guard-tests` e `sweep` do `ci.yml` de `raiz` —
 *  e nao escritos a mao. Uma lista a mao mede menos a cada suite nova, em silencio.
 *  Devolve `null` quando o job nao aparece: "nao derivei nada" e "nao ha nada" pedem accoes
 *  diferentes, e quem chama e que decide (`TP2`). */
export function comandosDoCI(raiz) {
  const porJob = comandosPorJob(raiz);
  return porJob && [...new Set(Object.values(porJob).flat())];
}

/** Os jobs que a 2b le: o `guard-tests`, e o `sweep` (#308), para onde a varredura saiu dele. */
export const JOBS_DA_2B = ["guard-tests", "sweep"];

/** Os comandos de `comandosDoCI`, POR JOB (#308): `{ "guard-tests": [...], sweep: [...] }`, ou `null`
 *  sem `guard-tests`. A uniao nao chega: um derivado com a varredura ainda no `guard-tests` dava o
 *  mesmo conjunto que o template com ela no `sweep` — e a 2b nao via que ela corre duas vezes, ou
 *  fora do check que a protecao exige (leitura independente do #308). */
export function comandosPorJob(raiz) {
  const jobs = textosDosJobs(raiz);
  return jobs && Object.fromEntries(JOBS_DA_2B.map((n) => [n, comandosDe(jobs[n])]));
}

/** O texto de cada job da 2b, ou `null` sem `guard-tests`. */
function textosDosJobs(raiz) {
  const ci = leOuNull(join(raiz, ".github/workflows/ci.yml"));
  // O leitor de um job vive no `modo-upgrade.mjs` (#517): o `minutos-ci --por-pr` le o modo pela mesma regra.
  const doJob = (nome) => textoDoJob(ci, nome);
  if (!doJob("guard-tests")) return null;
  return Object.fromEntries(JOBS_DA_2B.map((n) => [n, doJob(n) ?? ""]));
}

/** As SUITES (`tests/test-*.mjs`) que aparecem MAIS DE UMA VEZ no mesmo job: `{ "guard-tests": [...], sweep: [...] }`,
 *  ou `null` sem `guard-tests` (#337). O passo das suites em paralelo SUBSTITUI um passo por suite: um
 *  derivado que o traga e deixe os antigos corre cada suite duas vezes, verde — e nada mais o via (o
 *  `comandosDe` tira os repetidos, e a contagem da superficie SOBE em vez de descer). So as suites: a varredura
 *  aparece duas vezes no `sweep` do template DE PROPOSITO, em dois ramos de um `if` (completa / `--diff`). */
export function repetidosPorJob(raiz) {
  const jobs = textosDosJobs(raiz);
  if (!jobs) return null;
  return Object.fromEntries(
    JOBS_DA_2B.map((n) => {
      const todos = nodesDe(jobs[n]).filter((c) => /(?:^|\/)tests\/test-[\w-]+\.mjs$/.test(c));
      return [n, [...new Set(todos.filter((c, i) => todos.indexOf(c) !== i))]];
    })
  );
}

/** Os `node X.mjs` dos `run:` de um job (o texto dele), sem repetidos e sem os EXCLUIDOS. */
function comandosDe(job) {
  // EXCLUSOES, cada uma por uma razao concreta:
  //  - `check-test-surface`: precisa de um `.git` com historia, e um archive nao traz nenhum;
  //  - os dois simuladores: correriam DENTRO da copia e voltariam a copiar — recursao;
  //  - o `suites-em-paralelo` (#337): e um DESPACHANTE, e as suites que ele corre estao nas linhas seguintes
  //    e leem-se uma a uma. Sozinho, sem argumentos, so sabe reprovar.
  //  - o `plano-ci` (#347, C2): o passo do plano no `guard-tests` corre uma COPIA da base em `$RUNNER_TEMP`, nao um
  //    verificador do repo. Lido, entrava na bateria como `"$RUNNER_TEMP/plano/plano-ci.mjs` (medido, leitura 2 do
  //    C2): "ausente na copia" no `simulate-derived`, e um REPROVA falso em cada `/upgrade`.
  const EXCLUIR = ["check-test-surface", "simulate-derived", "simulate-upgrade", "suites-em-paralelo", "plano-ci"];
  return [...new Set(nodesDe(job))].filter((c) => !EXCLUIR.some((x) => c.includes(x)));
}

/** TODOS os `node X.mjs` dos `run:` de um job, pela ordem e com repetidos. */
function nodesDe(job) {
  // LINHA A LINHA, e as COMENTADAS ficam de fora. Um passo comentado no `ci.yml` e uma
  // DECISAO do projeto — desligou-o —, e o regex corrido sobre o texto inteiro nao distinguia
  // `run:` de `#   run:`. Num projeto real isso poe a medicao a correr a varredura de mutacao
  // que o projeto tinha desligado: **duas vezes**, ~14 min cada, com as suites aninhadas la
  // dentro. Medido num consumidor com nove releases de atraso; no template nunca apareceu,
  // porque o `ci.yml` dele nao tem nenhuma linha `run:` comentada no `guard-tests`.
  //
  // So conta o `#` que ABRE a linha: `run: node x.mjs  # nota` e um passo activo com um
  // comentario ao lado, e excluir a linha inteira ai era trocar um falso positivo por um
  // falso negativo — a medicao passaria a nao correr um passo que o projeto corre.
  //
  // E os blocos `run: |` CONTAM (#184). A varredura de mutacao do template vive num, dentro de um
  // `if`, e so o `run: node X` numa linha era lido: a NOTE escrita para o caso das seis rondas com
  // a varredura comentada nunca a nomeava. Uma linha pertence ao bloco enquanto estiver mais
  // indentada do que o `run:` que o abre.
  const NODE = /(?:^|[\s;&|(])node\s+(\S+\.mjs)/g;
  const achados = [];
  let bloco = -1;
  for (const l of job.split("\n")) {
    if (/^\s*#/.test(l)) continue;
    const ind = l.match(/^\s*/)[0].length;
    if (bloco >= 0 && (l.trim() === "" || ind > bloco)) {
      for (const m of l.matchAll(NODE)) achados.push(m[1]);
      continue;
    }
    bloco = -1;
    const run = l.match(/^\s*(?:-\s+)?run:\s*(.*)$/);
    if (!run) continue;
    if (/^[|>][+-]?\s*$/.test(run[1])) bloco = ind;
    else for (const m of run[1].matchAll(NODE)) achados.push(m[1]);
  }
  return achados;
}

/** Os que a BATERIA nao corre, embora contem para a comparacao com o template. A varredura de
 *  mutacao demora minutos (dezenas num derivado privado) e mede as suites, nao o projeto: corre-la
 *  duas vezes por medicao era o custo que a 2b existe para poupar. Fica de fora DITO, nunca calado. */
//  Pelo NOME do ficheiro, e nao por substring: `includes("mutation-sweep")` tirava tambem o
//  `test-mutation-sweep.mjs`, que e uma suite rapida e tem de correr.
const SO_COMPARAR = ["mutation-sweep.mjs"];
export const correNaBateria = (c) => !SO_COMPARAR.includes(c.split("/").pop());

/** Uma linha de aviso, sem a de RESUMO: `WARNING: ha divergencias...` casava `^WARN` e, numa
 *  comparacao linha a linha, passaria a contar como um achado. */
const AVISO = /^\s*(WARN|FAIL)\b/;

/**
 * Corre a bateria dentro de `dir`. Devolve, dos que sairam `!= 0`, **todas** as linhas de aviso —
 * um par por linha. Guardava so a primeira, e a 2b de um derivado real mostrou 2 linhas onde a
 * bateria tinha 19 (#175): entre as escondidas estava um guard proprio do projeto desligado.
 * Um comando que reprova sem nenhuma linha de aviso (um crash) da `exit N`, para nao sumir.
 *
 * Um comando AUSENTE na copia entra na lista em vez de ser ignorado: e quase sempre um
 * verificador que o template novo traz e o projeto ainda nao tem, e ler isso como "passou" e
 * o `TP2` — zero resultados lidos como zero problemas.
 *
 * Os mesmos, todos (#720), e EM SERIE por omissao: a 2b de um derivado corre suites de uma versao antiga, talvez sem o
 * isolamento do Guard 19, e um vermelho espurio no "antes" escondia um real no "depois". Com `paralelo` (o simulador,
 * sobre as suites do template), as SUITES correm em paralelo e o resto em serie. A lista sai pela ordem dada, e cada
 * posicao com a SUA corrida (um repetido corre duas vezes). @returns {Promise<Array<[string, string]>>} `[comando, linha]`
 */
export async function correBateria({ dir, comandos, paralelo = false }) {
  const presentes = comandos.map((c, i) => [c, i]).filter(([c]) => existsSync(join(dir, c)));
  const rs = new Map();
  for (const [lote, n] of [[presentes.filter(([c]) => ehSuite(c)), paralelo ? quantasDeCadaVez(undefined, undefined, { livres: () => nucleosLivres() }) : 1], [presentes.filter(([c]) => !ehSuite(c)), 1]]) {
    const feitas = await correTodas(lote.map(([c]) => [process.execPath, join(dir, c)]), n, undefined, opcoesDaBateria(dir));
    lote.forEach(([, i], k) => rs.set(i, feitas[k]));
  }
  return comandos.flatMap((c, i) => {
    const r = rs.get(i);
    if (!r) return [[c, "ausente na copia"]];
    if (codigoDe(r) === 0) return [];
    const linhas = saidaDe(r).split("\n").filter((l) => AVISO.test(l)).map((l) => l.trim());
    return (linhas.length ? linhas : [`exit ${codigoDe(r)}`]).map((linha) => [c, linha]);
  });
}

/**
 * O que reprova DEPOIS e nao reprovava ANTES, **linha a linha** e com repeticoes (#175).
 *
 * O "antes" era um conjunto de COMANDOS: um comando que ja reprovasse por uma razao escondia
 * tudo o que passasse a reprovar por outras. Agora subtrai-se o multiconjunto das linhas.
 *
 * A comparacao e pela linha EXACTA. Normalizar os numeros esconderia `existem 31 -> 33`, que e
 * uma regressao; quando a unica diferenca sao numeros, a linha sai na mesma, ANOTADA. Ruido
 * aceita-se, supressao nao. O limite que fica: a mesma linha antes e depois, com uma causa nova,
 * continua escondida — e a classe que o `upgrade-why.md` ja admite.
 *
 * @returns {Array<[string, string, string]>} `[comando, linha, nota]`
 */
export function novasLinhas(antes, depois) {
  const chave = (c, l) => `${c}\0${l}`;
  const sobra = new Map();
  for (const [c, l] of antes) sobra.set(chave(c, l), (sobra.get(chave(c, l)) ?? 0) + 1);
  const soNumeros = (l) => l.replace(/\d+/g, "N");
  const novos = [];
  for (const [c, l] of depois) {
    const n = sobra.get(chave(c, l)) ?? 0;
    if (n > 0) {
      sobra.set(chave(c, l), n - 1);
      continue;
    }
    const parecida = antes.find(([ca, la]) => ca === c && soNumeros(la) === soNumeros(l));
    novos.push([c, l, parecida ? `   (mudou so em numeros; antes: ${parecida[1]})` : ""]);
  }
  return novos;
}

/**
 * A versao do template de onde ESTE projeto saiu, lida de `.agent/.template-version`.
 *
 * O campo util e o `commit:` — um SHA, que o `git` do template resolve exactamente como
 * resolve uma tag. Desde o #722 o `grava-marca.mjs` escreve os dois a par (o commit da tag e a
 * tag); numa marca de antes, o `versao:` pode estar velho (o §4 de entao larga-o, #429) ou
 * faltar: ao lado de um commit novo, um `versao:` velho era a baseline errada. Por isso o `commit`
 * e o primario e o `versao` a alternativa, e nao ao contrario.
 *
 * `desconhecido` nao e uma versao: e o que o BOOTSTRAP.md manda escrever quando nao conseguiu
 * apurar o SHA, e e exactamente o caso do **Modo B** do `/upgrade` — julgamento, nao mecanica.
 * Devolver isso como se fosse uma baseline media contra um ponto que nao existe.
 *
 * Devolve OS DOIS, por ordem, e nao so o primeiro: numa marca de "Use this template" de antes do
 * #722 o `commit:` e um SHA do PROJETO, que o template nao tem — e o `versao:` o resolve (M6 do #195). Quem chama
 * escolhe o primeiro que existe no template, como o bash da seccao 1 do `/upgrade`.
 *
 * @returns {string[]} as referencias candidatas — vazio quando nao ha marca utilizavel
 */
export function versaoDeOrigem(raiz) {
  const marca = leOuNull(join(raiz, ".agent/.template-version"));
  if (marca === null) return [];
  const refs = [];
  for (const campo of ["commit", "versao"]) {
    const v = new RegExp(`^${campo}:\\s*(\\S+)\\s*$`, "m").exec(marca)?.[1];
    if (v && v !== "desconhecido" && v !== "desconhecida") refs.push(v);
  }
  return refs;
}

/**
 * "Limiar apertado" (Guard 17): os ficheiros do projeto ja acima do limite entram em `TETOS`
 * com a contagem do dia da migracao. E catraca, nao isencao: podem encolher, crescer reprova.
 * Mais do que uma adaptacao, isto verifica que a receita escrita na 2b FUNCIONA.
 *
 * @returns {{congelados: number, limite: number}}
 */
export async function adapta2bGuard17({ dir, fatal }) {
  const relGuard = ".agent/scripts/guards/sizes.mjs";
  const p = join(dir, relGuard);
  const c = leOuNull(p);
  if (c === null) fatal(`${relGuard} nao existe na copia — nao consigo aplicar a adaptacao do Guard 17`);
  // A contagem e o limite vem do GUARD que esta adaptacao serve, e nao de uma copia local.
  // Reimplementados aqui eram duas copias da mesma regra a ter de concordar a mao — e nao
  // concordavam: esta contava sem aparar o newline final, logo media +1 em todos os ficheiros e
  // congelava em `TETOS` ficheiros que o guard considera dentro do limite. Nunca deu sinal, ate
  // um ficheiro cair em EXACTAMENTE 500.
  //
  // DINAMICO e nao estatico, e depois do guarda acima: um `import` no topo tornava a ausencia do
  // guard um crash no arranque, e e precisamente essa ausencia que a linha anterior existe para
  // reportar com uma razao. E le-se o guard do CONSUMIDOR, que e quem tem a palavra sobre o
  // proprio limite.
  const { contaLinhas, LIMITE } = await import(pathToFileURL(p).href);
  const grandes = [];
  for (const base of [".agent/scripts", ".claude/hooks"]) {
    andaFicheiros(join(dir, base), (sub, nome) => {
      if (!nome.endsWith(".mjs")) return;
      const rel = `${base}/${sub}`;
      const n = contaLinhas(readFileSync(join(dir, rel), "utf8"));
      if (n > LIMITE && !c.includes(`"${rel}"`)) grandes.push([rel, n]);
    });
  }
  if (grandes.length) {
    const entradas = grandes.map(([rel, n]) => `  ${JSON.stringify(rel)}: ${n},`).join("\n");
    writeFileSync(p, c.replace(/^export const TETOS = \{$/m, `export const TETOS = {\n${entradas}`));
  }
  return { congelados: grandes.length, limite: LIMITE };
}

/**
 * A medicao da seccao 2b **de dentro de um projeto derivado**: *o que e que este upgrade faz
 * reprovar neste projeto?*
 *
 * PORQUE EXISTE: a 2b nomeia um comando, e o comando que ela nomeava saltava aqui — os dois
 * simuladores recusam-se a correr num derivado, e bem (as tags daqui sao as releases DESTE
 * projeto). O `/upgrade`, porem, **so** se corre num derivado. A rede que devia apanhar a
 * classe "upgrade que poe um projeto verde a vermelho" estava desligada no unico sitio onde
 * essa classe ocorre, e ninguem sabia porque o comando existe e parece funcionar.
 *
 * O ANTES E DEPOIS SAO AMBOS MEDIDOS, e a lista e a DIFERENCA. Um projeto real pode ja estar
 * vermelho por razoes suas; imputar isso ao upgrade era culpa-lo do que ele nao fez, e quem
 * lesse a lista aprendia a desconfiar dela. O que a 2b promete e o que **passa** a reprovar.
 *
 * AS LISTAS DE COMANDOS SAO DUAS, de proposito: o ANTES corre os verificadores que o projeto
 * tem hoje, o DEPOIS corre os que o template novo traz. Um verificador NOVO nao pode ter
 * estado verde antes — nao existia —, logo tudo o que ele acuse e efeito deste upgrade.
 *
 * O QUE ISTO NAO E: nao aplica nada ao projeto. Corre sobre uma copia em `tmpdir`, e o
 * projeto nao e tocado. E por isso que sai `0` mesmo com lista cheia: uma lista cheia e o
 * OUTPUT esperado da 2b, nao uma reprovacao. So a impossibilidade de MEDIR sai `!= 0`.
 *
 * @returns {number} o codigo de saida
 */
export async function medeImpactoAqui({ raiz, template, dir, git, ok, note, fatal, fronteiraEm = null }) {
  validaFronteiraEm(fronteiraEm, [raiz, template], fatal);
  // O $TPL limpo numa tag ANTES de ler o disco dele, e antes da recusa do Modo B (#490): quem le essa
  // recusa copia a mao do $TPL, e tem de saber ja que ele nao serve.
  // A instrucao leva o nome do PROJETO (#589): o clone e por projeto, e o `cwd` aqui e o template.
  ok(`template: ${confirmaTemplateLimpoNumaTag(template, fatal, { instrucao: (t) => comoClonar(t, projetoDe(raiz)) }).tag}, limpo`);
  const refs = versaoDeOrigem(raiz);
  if (refs.length === 0) {
    fatal(
      "sem `.agent/.template-version` utilizavel — isto e o Modo B do /upgrade (decidir por " +
        "categoria, com julgamento), e o Modo B nao se mede: mede-se o que e mecanico"
    );
  }
  // A referencia tem de existir NO TEMPLATE. Sem esta recusa, o motor lia `git show <ref>:x` a
  // falhar em todos os ficheiros, interpretava cada falha como "nao existia na tag" e concluia
  // que o template inteiro e novo — uma lista enorme e completamente errada, sem um unico erro
  // no ecra (`TP2`).
  const existe = (r) => {
    try {
      git(["rev-parse", "--verify", `${r}^{commit}`], template);
      return true;
    } catch {
      return false;
    }
  };
  const ref = refs.find(existe);
  if (ref === undefined) {
    fatal(
      `a marca deste projeto aponta para ${refs.join(" / ")}, que nao existe no template em ${template} — ` +
        "num clone raso falta `git fetch --unshallow`; um commit de um branch fundido por squash nao existe — por a tag de onde saiu em `commit:`"
    );
  }
  // ANTES da recusa do modo (#509): no parcial o `diff <marca>..<tag>` faz-se a mao, e um downgrade la passava em silencio.
  confirmaSemDowngrade(template, ref, fatal);
  // O modo (#429) so se le com uma marca utilizavel: o parcial e uma variante do Modo A. Sai != 0 nos dois casos, porque
  // um 0 que nao mediu nada era um portao a passar sobre nada.
  const modo = modoDoProjeto({ marca: leOuNull(join(raiz, ".agent/.template-version")), temGuardTests: comandosDoCI(raiz) !== null });
  if (modo.modo !== "completo") {
    // O `deny`/`ask` vem na mesma: e a fronteira, e no parcial so isto o compara (o Guard 11 nao vem, e um `node -e` a
    // mao que cite o `settings.json` e negado pelo proprio hook). O `allow` em falta e o da maquinaria: nao conta.
    notasDasPermissoes({ raiz, template, note, listas: ["deny", "ask"] });
    // A ligacao dos hooks (#454), so no PARCIAL: as notas citam os passos do `upgrade-parcial.md`, e na contradicao nao se sabe o modo.
    if (modo.modo === "parcial") notasDaLigacaoParcial({ raiz, template, note });
    fatal(mensagemDoModo(modo));
  }

  let erro = null;
  try {
    execFileSync("sh", ["-c", `git archive HEAD | tar -x -C ${JSON.stringify(dir)}`], { cwd: raiz, stdio: "pipe" });
  } catch (err) {
    erro = err.message.split("\n")[0];
  }
  if (erro !== null || readdirSync(dir).length === 0) {
    fatal(`nao consegui copiar a arvore deste projeto${erro ? `: ${erro}` : " — o archive saiu vazio"}`);
  }
  ok(`copia deste projeto (HEAD), a comparar com o template em ${ref.slice(0, 12)}`);

  const cmdAntes = comandosDoCI(raiz);
  const cmdDepois = comandosDoCI(template);
  if (!cmdAntes?.length) fatal("nao derivei comandos do job `guard-tests` do ci.yml DESTE projeto");
  if (!cmdDepois?.length) fatal(`nao derivei comandos do job \`guard-tests\` do ci.yml de ${template}`);

  // O QUE O TEMPLATE CORRE E ESTE PROJETO NAO. Sao dois conjuntos ja calculados; faltava
  // subtrai-los.
  //
  // PORQUE EXISTE: um consumidor real ficou SEIS RONDAS com a varredura de mutacao desligada.
  // Ela estava **comentada** no `ci.yml` dele, com uma justificacao escrita ao lado. A categoria
  // `.github/workflows/*` do `/upgrade` manda trazer "so os jobs em falta", e quem comparou fez
  // exactamente isso — passo a passo, contra o que la estava. **Um passo comentado nao aparece
  // como em falta: aparece como presente.**
  //
  // O `comandosDoCI` ja deita fora as linhas comentadas dos DOIS lados, logo um passo desligado
  // simplesmente nao entra no `cmdAntes` — e ate hoje ninguem dizia nada. E a mesma leitura que
  // esta ronda fez nos ficheiros ao separar migracao de limpeza, um nivel abaixo:
  // **desactivado nao e o mesmo que decidido.**
  //
  // NOTE e nao `warn`: pode ser uma decisao legitima do projeto, e um gate que reprova por uma
  // escolha alheia e desligado na primeira semana. O que nao pode e ser invisivel.
  const soNoTemplate = cmdDepois.filter((c) => !cmdAntes.includes(c));
  const [jobsAntes, jobsDepois] = [comandosPorJob(raiz), comandosPorJob(template)];
  const ondeCorre = (porJob, c) => JOBS_DA_2B.filter((j) => porJob[j].includes(c));
  if (soNoTemplate.length) {
    note(
      `o template corre ${soNoTemplate.length} verificacao(oes) que o ci.yml deste projeto nao corre: ` +
        `${soNoTemplate.map((c) => `${c} (job \`${ondeCorre(jobsDepois, c).join("`, `")}\`)`).join(", ")} — se alguma esta COMENTADA aqui, conta como ausente`
    );
  }
  // A COLOCACAO (#308): o mesmo comando noutro job, ou em dois. A varredura saiu do `guard-tests`
  // para o `sweep`; um derivado que a deixe no antigo corre-a DUAS vezes se trouxer o `sweep`.
  for (const c of cmdDepois.filter((x) => cmdAntes.includes(x))) {
    const [aqui, la] = [ondeCorre(jobsAntes, c), ondeCorre(jobsDepois, c)];
    if (aqui.join() !== la.join()) {
      note(
        `${c} corre no job \`${aqui.join("` e `")}\` deste projeto, e no \`${la.join("` e `")}\` do template — ` +
          "um passo que o template moveu sai do job antigo (senao corre 2x); o `check-test-surface` reprova os estados que tiram a varredura do check exigido"
      );
    }
  }
  // As notas da FORMA do `ci.yml` (um passo substituido, o paralelo, os shards, os jobs da app, o salto do merge):
  // vivem em `lib/medida-upgrade-ci.mjs` (#347, C0). Os textos leem-se aqui; o modulo e puro.
  const [ciAqui, ciLa] = [raiz, template].map((r) => leOuNull(join(r, ".github/workflows/ci.yml")) ?? "");
  notasDaFormaDoCi({ ciAqui, ciLa, guardAqui: textosDosJobs(raiz)?.["guard-tests"] ?? "", guardLa: textosDosJobs(template)?.["guard-tests"] ?? "", repetidos: repetidosPorJob(raiz), sweepAqui: jobsAntes.sweep, note });

  notasDasPermissoes({ raiz, template, note, listas: ["deny", "ask", "allow"] });

  const naoCorre = [...new Set([...cmdAntes, ...cmdDepois].filter((c) => !correNaBateria(c)))];
  if (naoCorre.length) {
    note(`${naoCorre.join(", ")} conta(m) na comparacao mas nao corre(m) aqui (minutos, e mede as suites e nao o projeto) — correr a parte`);
  }
  const antes = await correBateria({ dir, comandos: cmdAntes.filter(correNaBateria) });
  ok(`estado actual: ${new Set(antes.map(([c]) => c)).size} de ${cmdAntes.length} verificacao(oes) ja reprovam antes do upgrade`);

  // O upgrade MECANICO, o mesmo motor e as mesmas categorias que o outro modo usa.
  //
  // O `substituto` e um nome de fachada, e ja nao decide nada (#179). Este comentario dizia que o
  // nome "nao muda resposta nenhuma", e era FALSO: o motor comparava contra a tag com a fachada
  // posta, e lia como customizado todo o documento com o nome real — no derivado real, 2 docs
  // trazidos onde eram 7, e um FAIL do G18 que era da medicao. Agora a comparacao e a menos dos
  // placeholders, e os valores reais saem dos ficheiros intactos; a fachada so preenche um `X`
  // que nunca apareca intacto.
  // O `dir` e a COPIA num tmp: o nome do clone vem do projeto real (#589, o leitor 2).
  const medido = aplicaUpgradeMecanico({ dir, root: template, tag: ref, fatal, substituto: "EsteProjeto", projeto: projetoDe(raiz) });
  ok(
    `upgrade mecanico aplicado a copia: ${medido.repostas} constante(s) preservada(s), ` +
      `${medido.trazidos} doc(s) actualizado(s)`
  );
  // O que se le antes de aprovar: a mesma funcao e a mesma ordem que o simulador (#243). Escritas
  // aqui a parte, as migracoes ja se tinham perdido neste modo, o que um consumidor real corre
  // (#176). Os agentes sao os que o motor NAO actualizou (os CUSTOMIZADOS: trazer o `tools:` a mao, #240);
  // os intactos, que ele actualizou na copia, saem no bloco da FRONTEIRA abaixo (#304). Os removidos
  // pertencem a esta lista porque uma MIGRACAO adiada deixa as duas estruturas e poe o gate
  // vermelho — e a lista e lida ANTES de aplicar.
  // A fronteira MEDE-SE aqui, sobre a copia como o motor a deixou; imprime-se no fim (`lib/fronteira-upgrade.mjs`).
  const fronteira2b = fronteiraDa2b({ raiz, template, dir, medido, ref, fronteiraEm, git, ok, note, fatal });
  imprimeAntesDeAprovar({ medido, agentes: agentesDesatualizados(dir, template), desde: ref.slice(0, 12), sai: fronteira2b.sai }, ok);
  if (medido.removidos.length) {
    // A copia e que fica sem eles — o projeto nao e tocado. Sem isto mediamos o MEIO da
    // migracao, um estado que ninguem deve ficar a ter, e a lista vinha cheia de ruido que
    // desaparece assim que as remocoes forem aprovadas.
    aplicaRemovidos(dir, medido.removidos); // um workflow sai com as linhas e o numero (#367)
  }

  const depois = await correBateria({ dir, comandos: cmdDepois.filter(correNaBateria) });
  const novos = novasLinhas(antes, depois);

  console.log("\n  --- O que ESTE upgrade faz reprovar NESTE projeto ---\n");
  if (novos.length === 0) {
    console.log("  (nenhuma) — para este projeto, este upgrade e puramente aditivo.\n");
  } else {
    for (const [c, linha, nota] of novos) console.log(`  PASSA A REPROVAR  ${c}\n                    ${linha}${nota}`);
    console.log("");
  }

  // As adaptacoes mecanicas que a 2b prescreve, e o que sobra DEPOIS delas. O que sobra e o que
  // precisa de julgamento — e e essa a lista que vai a aprovacao, nao a de cima.
  const { congelados, limite } = await adapta2bGuard17({ dir, fatal });
  ok(
    congelados
      ? `adaptacao 2b (Guard 17): ${congelados} ficheiro(s) deste projeto a congelar em TETOS`
      : `adaptacao 2b (Guard 17): nenhum ficheiro acima das ${limite} linhas por congelar`
  );
  const sobra = novasLinhas(antes, await correBateria({ dir, comandos: cmdDepois.filter(correNaBateria) }));
  if (sobra.length) {
    console.log("\n  Depois das adaptacoes mecanicas, continuam a reprovar:\n");
    for (const [c, linha, nota] of sobra) console.log(`  DECIDIR  ${c}\n           ${linha}${nota}`);
    console.log("\n  Estas exigem decisao: acrescentar o que falta, ou nao trazer o guard.");
    console.log("  Nunca trazer e deixar vermelho.\n");
  } else if (novos.length) {
    console.log("\n  As adaptacoes mecanicas da 2b resolvem tudo o que passou a reprovar.\n");
  }

  // A FRONTEIRA por ultimo (#317): so com a medicao inteira de pe se cria o staging e se dao os comandos.
  fronteira2b.imprime();
  console.log("  Nada foi aplicado a este projeto: a medicao correu sobre uma copia.\n");
  return 0;
}
