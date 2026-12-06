/**
 * A CAUSA de uma corrida que rebentou (#674) — so funcoes puras.
 *
 * Uma corrida da suite que sai != 0 sem nenhum `FAIL` e REBENTOU: nao houve teste a apanhar nada. A varredura dizia so
 * "saiu != 0 sem nenhum FAIL", e os REBENTOU que mudavam de sitio entre corridas (P8 do #553, 4 dez) nao se podiam
 * explicar: um hook que pendurou no prazo do arnes (`harness/hook-com-prazo.mjs`, sai 3 com `PENDUROU`), um erro que
 * subiu ao topo, ou o tecto de saida (o motor corta-a e devolve `transbordou`). Esta linha diz qual.
 *
 * Fora do `varredura-paralela.mjs` porque ele esta no limite das 500 linhas (Guard 17), e porque e pura: le texto.
 */

/** Quantos caracteres da linha da causa se citam: chega para reconhecer o hook e o teste, sem afogar o relatorio. */
export const TECTO_CAUSA = 160;

/** A linha que explica o rebentamento: a 1.a `PENDUROU`, senao a 1.a com um erro, senao a ultima nao vazia. */
const EXPLICA = [/PENDUROU/, /\b(?:Error|ERR_[A-Z_]+|TypeError|RangeError|SyntaxError|ReferenceError)\b/];

/** A causa de uma corrida `{ codigo, out, transbordou }`: o codigo de saida e a linha que a explica — ou o tecto.
 * @param {{ codigo?: number|null, out?: string, transbordou?: boolean }} r
 * @returns {string} */
export function causaDoRebentamento(r) {
  if (r.transbordou) return `exit ${r.codigo ?? "?"}: a saida passou o tecto e a corrida foi cortada`;
  const linhas = String(r.out ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const linha = EXPLICA.map((re) => linhas.find((l) => re.test(l))).find(Boolean) ?? linhas[linhas.length - 1] ?? "(sem saida)";
  return `exit ${r.codigo ?? "?"}: ${linha.slice(0, TECTO_CAUSA)}`;
}
