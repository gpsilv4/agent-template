#!/usr/bin/env node
/**
 * Codigo morto na maquinaria: imports que ninguem usa — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE: o codigo morto **viaja** do template para os derivados e so la aparece, num
 * `/review` de alguem que nao o escreveu. A ronda 4 encontrou quatro casos; medi hoje e sao
 * **dezoito** — e a razao esta identificada: a catraca do Guard 17 obriga a dividir ficheiros, e
 * cada divisao deixa imports para tras. Duas das extracoes de hoje deixaram os seus, e uma delas
 * foi neste mesmo turno.
 *
 * PORQUE NAO O `eslint`: o `core-rules.md` diz que estes verificadores **so precisam de `node`**
 * — sem dependencias, sem `package.json` — e e isso que os faz correr no template nu, em qualquer
 * derivado e para qualquer agente. Trazer uma dependencia npm para o job `guard-tests` quebrava
 * exactamente a propriedade que o torna universal.
 *
 * COMO CONTA, e e aqui que a versao ingenua falha: as ocorrencias contam-se sobre **codigo**, nao
 * sobre texto. Um nome mencionado num comentario ou dentro de uma string nao e uso. A ronda 4
 * reportou `sandbox` e `GUARD` como falsos positivos exactamente por isso — e verificado hoje,
 * **estao mesmo mortos**: as outras ocorrencias eram um comentario e a propria linha de import.
 * Contar texto dava o veredicto errado nos dois sentidos.
 *
 * O QUE NAO MEDE, dito por inteiro: so olha para **imports**. Uma funcao interna que ninguem
 * chama, uma variavel local por usar, um parametro supErfluo, um ramo inalcancavel — nada disso e
 * visto. Prometer mais do que se mede era o defeito que este repo passa a vida a apanhar.
 *
 * E FICA ASSIM — decidido, nao adiado. As rondas 4 e 5 pediram as duas um `eslint` com
 * `no-unused-vars`, que apanharia tambem as locais. A resposta e nao, por tres razoes, e a
 * terceira e a que decide:
 *
 *   1. **A classe que VIAJA esta fechada.** O dano que os relatorios descrevem — codigo morto a
 *      chegar aos derivados — e o dos imports: aparecem no topo do ficheiro, vem em cascata a
 *      cada extraccao (cinco vezes numa so sessao), e o `/upgrade` leva-os a todos os
 *      consumidores. Uma variavel local e **local**: nao cruza fronteiras de ficheiro, nao parte
 *      suites, e o `/review` apanha-a a ler o diff.
 *
 *   2. **"Estender o detector" soa incremental e nao e.** Contar ocorrencias sobre codigo e uma
 *      coisa; saber se uma declaracao e LIDA no seu ambito — sombreamento, closures, destructuring
 *      — e outra ordem de dificuldade. Um analisador de ambito escrito a mao com defeitos e **pior
 *      do que nenhum**: da confianca infundada. Ja custou caro aqui: a primeira versao do
 *      `soCodigo()` comeu 92% de um ficheiro e deu quatro imports em uso como mortos.
 *      E o `eslint` fecharia isso, mas com uma dependencia npm no `guard-tests` — ver a nota
 *      "PORQUE NAO O `eslint`" acima. Opt-in tambem nao serve: nao correria no TEMPLATE, que e
 *      onde o codigo morto nasce antes de viajar.
 *
 *   3. **Duas rondas reportaram isto e nenhuma mediu o dano.** Listam simbolos, nao consequencias.
 *      O unico caso NAO-import que nomeiam — o parametro `base` do `test-test-surface.mjs` — vem
 *      com a nota do proprio revisor: *"o teste calcula a sua propria baseline e devolve-a, logo o
 *      parametro e mesmo superfluo — nao e um sinal de assercao em falta"*. Era ruido, e ruido e
 *      trabalho do `/review`.
 *
 * O QUE MUDARIA ISTO, escrito para nao ter de ser re-discutido a cada ronda: **um caso real em que
 * uma variavel local ou um parametro morto tenham causado um defeito** — nao apenas aparecido numa
 * lista. Uma assercao que nunca corre porque o seu parametro nunca e lido, por exemplo. Com esse
 * caso em maos, a conta muda e vale a pena pagar o custo do ponto 2.
 *
 * Sem dependencias e sem package.json, como os outros scripts de `.agent/scripts/`.
 *
 *   node .agent/scripts/check-codigo-morto.mjs
 *
 * Sai `!= 0` se encontrar algum. Corre no CI, no job `guard-tests`.
 */

import { readdirSync, readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, resolve, join } from "path";
import { literalEmRegex } from "./lib/regex-literal.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Onde vive a maquinaria. O codigo da APP nao entra: cada projeto traz a sua stack e as suas
 *  excecoes legitimas, e um verificador que varresse `src/` era ruido no dia 1. */
const PASTAS = [".agent/scripts", ".claude/hooks", ".githooks"];

/** Uma LINHA com cada template string trocada pelo codigo das suas interpolacoes (`""` se nao tiver nenhuma).
 *
 *  PORQUE NAO UM REGEX (#599): `` /`[^`]*`/ `` acaba na PRIMEIRA crase — a de uma template ANINHADA num `${...}`, ou
 *  uma crase escapada num `String.raw`. O `${createHmac(...).update(`${h}`)...}` ficava cortado antes do `}`, a
 *  interpolacao perdia-se, e o import era dado por morto (duas vezes, e das duas reescreveu-se codigo correto). Aqui
 *  le-se caracter a caracter: o texto sai, o `\x` salta, um `${` conta chavetas ate ao seu `}`, e uma crase la dentro
 *  abre outra template. Uma template SEM fecho na linha fica como estava (codigo): o erro barato, um uso a mais.
 *
 *  E AS STRINGS `'...'`/`"..."`, e o COMENTARIO de fim de linha (#706): o comentario saia antes, por regex, no primeiro
 *  `//` da linha — tambem o de um URL numa template (`` `https://api/${nome}` ``) ou numa string (`"http://x" + nome`).
 *  Um `}` numa string dentro de um `${...}` fechava a interpolacao, e uma crase numa string abria uma template. Com
 *  `aspas`, o mesmo leitor salta cada string inteira (e apaga-a ele, com os escapes: `"a\"" + nome + "b"`) e so corta no
 *  `//` que esta no codigo. Uma string sem fecho fica como codigo, como a template. SEM `aspas` e o leitor do #599, com
 *  o comentario ja tirado por regex: o `soCodigo` corre os DOIS e um nome vivo em qualquer deles conta (o leitor do PR).
 *  Porque os dois: uma aspa num regex literal (`/'/`) emparelha com a de outra string na linha, e o leitor novo sozinho
 *  perdia um uso que o antigo via (`` x.replace(/'/g, "") + `it's` + nome ``) — o erro caro. Com a uniao o erro fica do
 *  lado barato; o preco e o inverso, raro: `/'/; // it's nome` conta o `nome`. E linha a linha: numa template de varias
 *  linhas, um `//` na linha do meio continua a cortar, como antes. */
const ASPAS = "\x27\x22";
/** O indice a seguir a aspa que fecha a string que abre em `i`, ou `-1` se nao fecha na linha. */
function fimDaString(l, i) {
  for (let j = i + 1; j < l.length; j++) {
    if (l[j] === "\\") j++;
    else if (l[j] === l[i]) return j + 1;
  }
  return -1;
}
function semTemplates(l, aspas = true) {
  const template = (j) => {
    let codigo = "";
    while (j < l.length) {
      if (l[j] === "\\") j += 2;
      else if (l[j] === "`") return { codigo, fim: j + 1, fechou: true };
      else if (l[j] === "$" && l[j + 1] === "{") {
        const r = interpolacao(j + 2);
        codigo += ` ${r.codigo} `;
        j = r.fim;
      } else j++;
    }
    return { codigo, fim: j, fechou: false };
  };
  const interpolacao = (j) => {
    let codigo = "";
    let prof = 1;
    while (j < l.length) {
      const c = l[j];
      if (c === "`") {
        const r = template(j + 1);
        codigo += ` ${r.codigo} `;
        j = r.fim;
        continue;
      }
      // Uma string inteira: o `}` dela nao fecha a interpolacao (`${m["}"] + nome}`).
      const f = aspas && ASPAS.includes(c) ? fimDaString(l, j) : -1;
      if (f > 0) {
        codigo += '""';
        j = f;
        continue;
      }
      if (c === "{") prof++;
      else if (c === "}" && --prof === 0) return { codigo, fim: j + 1 };
      codigo += c;
      j++;
    }
    return { codigo, fim: j };
  };
  let out = "";
  let i = 0;
  while (i < l.length) {
    // O comentario de fim de linha, so no codigo: um `//` numa string ou numa template nao o abre.
    if (aspas && l[i] === "/" && l[i + 1] === "/") return out;
    const f = aspas && ASPAS.includes(l[i]) ? fimDaString(l, i) : -1;
    if (f > 0) {
      out += '""';
      i = f;
      continue;
    }
    if (l[i] !== "`") {
      out += l[i++];
      continue;
    }
    const r = template(i + 1);
    if (!r.fechou) return out + l.slice(i);
    out += r.codigo.trim() ? r.codigo : '""';
    i = r.fim;
  }
  return out;
}

/** O texto sem o que NAO e codigo: strings e comentarios.
 *
 *  Nao e cosmetico — e a diferenca entre um veredicto certo e um errado, nos dois sentidos. Um
 *  nome citado num comentario faz um import morto passar por vivo; um nome dentro de uma fixture
 *  (que neste repo sao strings com codigo la dentro) faz o mesmo. Molde: o `semStrings()` do
 *  `check-test-surface.mjs`, que resolveu a mesma classe. */
function soCodigo(src, aspas = true) {
  // LINHA A LINHA, e a ordem importa: tirar o comentario ANTES de tirar as strings, e nunca
  // aplicar o regex de string ao ficheiro inteiro.
  //
  // A primeira versao fazia o contrario e comia **92% do ficheiro**: 27 126 caracteres reduzidos
  // a 2 288. Basta uma aspa solta dentro de um comentario — uma apostrofe em prosa portuguesa — e
  // o regex de string consome ate a aspa seguinte, atravessando dezenas de linhas de codigo real.
  // Resultado: quatro imports em uso dados como mortos, no `guard-protected-branch.mjs`.
  //
  // Por linha, uma aspa solta estraga **essa** linha e mais nenhuma. O dano fica contido, e o
  // modo de falha passa a ser sub-reportar um uso (falso positivo isolado) em vez de apagar
  // blocos inteiros.
  //
  // ## O QUE ISTO NAO TIRA, e e uma limitacao ASSUMIDA: os REGEX LITERAIS
  //
  // Um nome que so apareca dentro de `/.../` conta como uso, e o import fica dado por vivo.
  // Medido com uma fixture de dois imports, um real e outro so dentro de um regex: o detector
  // diz "nenhum import por usar" e sai `0`.
  //
  // **Nao se corrige, e a razao e a direccao do erro.** Tirar mais texto antes de contar so
  // pode BAIXAR a contagem de usos — logo o erro de um stripper mal feito e acusar `MORTO` em
  // codigo VIVO, que e o modo de falha caro. E distinguir um regex de uma divisao com um
  // `replace` linha-a-linha e a mesma aposta que ja custou os 92% acima.
  //
  // Fica escrito aqui e nao numa lista de trabalho pendente: e uma limitacao conhecida, nao um
  // defeito por corrigir. Quem a quiser fechar precisa de um leitor com nocao de contexto e de
  // uma suite nas DUAS direccoes — que apanhe o import escondido, **e** que nao invente nenhum
  // morto nos ficheiros actuais. O segundo lado e o caro.
  return src
    .split("\n")
    .map((l) => {
      if (/^\s*(?:\/\/|\*|\/\*)/.test(l)) return "";
      // As INTERPOLACOES de uma template string sao CODIGO: `${GUARD_MODULES}/x.mjs` USA o nome.
      // Apagar a string inteira dava-o por morto — e este detector acusou dois nomes em uso por
      // causa disso. Um deles partiu uma suite quando eu acreditei nele e o removi. Aninhadas: `semTemplates` (#599).
      // O comentario de fim de linha (`const x = 1; // ver nome` nao e um uso): com `aspas` sai no leitor, so no codigo
      // (#706); sem elas, por regex antes dele, como no #599. Os dois correm: ver o `semTemplates`.
      return semTemplates(aspas ? l : l.replace(/\/\/[^\n]*$/, ""), aspas).replace(/'[^']*'|"[^"]*"/g, '""');
    })
    .join("\n");
}

/** Os nomes que uma linha de `import { ... }` traz. `a as b` conta como `b` — e o nome pelo qual
 *  o ficheiro o usa. */
function importados(src) {
  const nomes = [];
  for (const m of src.matchAll(/^import\s*\{([^}]+)\}\s*from\s*["'][^"']+["'];?\s*$/gm)) {
    for (const bruto of m[1].split(",")) {
      const nome = bruto.trim().split(/\s+as\s+/).pop().trim();
      if (nome) nomes.push({ nome, linha: src.slice(0, m.index).split("\n").length });
    }
  }
  return nomes;
}

function anda(dir, out = []) {
  let entradas;
  try {
    entradas = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entradas) {
    const p = join(dir, e.name);
    if (e.isDirectory()) anda(p, out);
    else if (e.name.endsWith(".mjs")) out.push(p);
  }
  return out;
}

console.log("\n=== Codigo morto: imports por usar ===\n");

const presentes = PASTAS.filter((p) => existsSync(join(ROOT, p)));
if (presentes.length === 0) {
  // Um projeto derivado pode ter removido a maquinaria. "Nao encontrei" tem de o DIZER: um zero
  // lido como "nao ha problemas" e o `TP2`, e este repo tem o script inteiro do sweep por causa
  // disso.
  console.log(`  SKIP  nenhuma das pastas existe (${PASTAS.join(", ")}) — nada a varrer\n`);
  process.exit(0);
}

const ficheiros = presentes.flatMap((p) => anda(join(ROOT, p)));
if (ficheiros.length === 0) {
  console.log(`  SKIP  sem ficheiros .mjs em ${presentes.join(", ")}\n`);
  process.exit(0);
}

let mortos = 0;

/** Um achado. Funcao propria e nao um `console.log` solto, e a razao nao e estilo: **este e o
 *  sitio de recusa deste verificador**, e a varredura de mutacao precisa de o poder desligar
 *  para provar que a suite fica vermelha.
 *
 *  Com o texto dentro de um `console.log`, o sinal nao casava nada: a varredura **tira as
 *  strings** antes de procurar o padrao, e o `MORTO` desaparecia com elas. Deu `SINAL ERRADO`,
 *  que e exactamente o aviso que existe para apanhar um par desactualizado. */
const morto = (m) => {
  console.log(`  MORTO  ${m}`);
  mortos++;
};
for (const abs of ficheiros.sort()) {
  const rel = abs.slice(ROOT.length + 1);
  let src;
  try {
    src = readFileSync(abs, "utf8");
  } catch {
    continue; // ilegivel: nao e o trabalho deste verificador reportar isso
  }
  // As duas leituras (#706): um nome usado em qualquer delas esta vivo. O erro de cada uma e acusar um morto que nao o e.
  const leituras = [soCodigo(src), soCodigo(src, false)];
  for (const { nome, linha } of importados(src)) {
    // `> 1` e nao `> 0`: a propria linha de import conta uma vez.
    const usos = Math.max(...leituras.map((c) => (c.match(new RegExp(`\\b${literalEmRegex(nome)}\\b`, "g")) || []).length));
    if (usos <= 1) morto(`${rel}:${linha} — \`${nome}\` importado e nunca usado`);
  }
}

console.log("");
if (mortos) {
  console.log(`  ${mortos} import(s) por usar. Cada divisao de ficheiro deixa os seus: remover e trabalho de um minuto,`);
  console.log("  e deixa-los viaja para todos os projetos derivados.\n");
  process.exit(1);
}
console.log(`  ${ficheiros.length} ficheiros varridos, nenhum import por usar.\n`);
process.exit(0);
