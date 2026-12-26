/**
 * Ler o TEXTO de um ficheiro JS/TS sem o correr: as linhas, os comentarios e as strings (#745) — {{PROJECT_NAME}}
 *
 * PORQUE E UM MODULO: a leitura do config do Playwright (`./e2e-config-ler.mjs`, o Guard 26 e o `check-e2e-config`) e a
 * do alvo (`./e2e-alvo-ler.mjs`) precisam das mesmas tres coisas — as linhas, o `//` do fim de uma linha fora de uma
 * string, e a profundidade de `{[(`. Viviam na primeira, que estava a 395 linhas; o alvo pedia ainda os `/* ... *\/` de
 * varias linhas (o JSDoc dos scaffolds cita o `dotenv`). As tres primeiras sairam de la TAL COMO ESTAVAM.
 *
 * So funcoes puras: nada le o disco, nada escreve. Nunca importa o ficheiro que le (correria codigo do projeto).
 */

/** Uma data `AAAA-MM-DD` com mes e dia possiveis (`2026-13-45` nao): a das medicoes e decisoes escritas (745b). */
export const DATA = String.raw`\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])`;

/** As linhas em bruto: sem BOM, com LF. */
export const brutas = (bruto) => bruto.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n");

/** Cada caracter de `texto` com a profundidade de `{[(` em que esta, sem contar o que esta dentro de uma string
 *  (`'...'`, `"..."`, `` `...` ``) nem de um `//` ate ao fim da linha: um `// 1) build` nao fecha um bloco. */
export function* comProfundidade(texto, fundo = 0) {
  let aspa = "";
  for (let k = 0; k < texto.length; k++) {
    const c = texto[k];
    if (c === "\n") aspa = ""; // uma string nao atravessa linhas: um apostrofo num comentario nao arrasta o resto
    else if (aspa) {
      if (c === "\\") k++;
      else if (c === aspa) aspa = "";
    } else if (c === "'" || c === '"' || c === "`") aspa = c;
    else if (c === "/" && texto[k + 1] === "/") {
      const nl = texto.indexOf("\n", k);
      k = (nl === -1 ? texto.length : nl) - 1;
      continue;
    } else if ("{[(".includes(c)) fundo++;
    else if ("}])".includes(c)) fundo--;
    yield [k, c, fundo, aspa !== ""];
  }
}

/** A linha sem o `//` do fim, quando fora de uma string (um `http://` numa string fica). */
export function semComentario(linha) {
  let aspa = "";
  for (let k = 0; k < linha.length; k++) {
    const c = linha[k];
    if (aspa) {
      if (c === "\\") k++;
      else if (c === aspa) aspa = "";
    } else if (c === "'" || c === '"' || c === "`") aspa = c;
    else if (c === "/" && linha[k + 1] === "/") return linha.slice(0, k);
  }
  return linha;
}

/** As linhas sem os comentarios: o `//` do fim e cada `/* ... *\/`, tambem de varias linhas, trocado por espacos (as
 *  colunas e o numero de linhas ficam). Um `/*` dentro de uma string nao abre nada; so a crase atravessa linhas (um
 *  `serve build/*` na 2.a linha de um template nao abre um comentario). `aberto`: a linha onde a leitura deixou de ser
 *  de confianca, -1 se nenhuma — um `/*` que nunca fecha, um `/*` depois de uma `\` (um regex, `/e2e\/*.ts/`: nao abre,
 *  e um JSDoc mais abaixo ja nao o fecha em silencio), ou uma crase que nunca fecha (uma crase num regex). Nao se
 *  percebe o regex: quem le diz `nao-li`. */
export function semComentarios(linhas) {
  let bloco = false;
  let abriu = -1;
  let crase = false;
  let craseAbriu = -1;
  let duvida = -1;
  const limpas = linhas.map((linha, i) => {
    let out = "";
    let aspa = crase ? "`" : "";
    for (let k = 0; k < linha.length; k++) {
      const c = linha[k];
      if (bloco) {
        if (c === "*" && linha[k + 1] === "/") (bloco = false, (out += "  "), k++);
        else out += " ";
      } else if (aspa) {
        out += c;
        if (c === "\\" && k + 1 < linha.length) out += linha[++k];
        else if (c === aspa) aspa = "";
      } else if (c === "/" && linha[k + 1] === "/") {
        crase = false;
        return out;
      } else if (c === "/" && linha[k + 1] === "*" && linha[k - 1] === "\\") {
        if (duvida === -1) duvida = i;
        out += c;
      } else if (c === "/" && linha[k + 1] === "*") (bloco = true, (abriu = i), (out += "  "), k++);
      else {
        if (c === "`" && !crase) craseAbriu = i;
        if (c === "'" || c === '"' || c === "`") aspa = c;
        out += c;
      }
    }
    crase = aspa === "`";
    return out;
  });
  if (crase && duvida === -1) duvida = craseAbriu;
  return { linhas: limpas, aberto: bloco ? abriu : duvida };
}
