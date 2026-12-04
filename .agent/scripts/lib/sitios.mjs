/**
 * Os SITIOS de um alvo da varredura de mutacao — so a leitura do texto, sem decidir nada.
 *
 * Saiu do `mutation-sweep.mjs` (#553) para o `gravar-donos.mjs` enumerar os MESMOS sitios sem uma segunda copia
 * (`TP8`). O que se decide sobre eles (`LINHA AMBIGUA`, `SINAL ERRADO`, ...) continua em cada chamador: este modulo
 * devolve dados e nao tem um unico sitio de recusa, logo a fixture do `test-mutation-sweep`, que copia o que o
 * varredor alcanca, nao o reprova com `SEM PAR`.
 */

/** Linhas de COMENTARIO nao sao sitios de aviso. Sem isto, um comentario que MENCIONE o sinal (`... reportados
 *  pelo fatal() daqui`) contava como sitio, a mutacao nao mudava comportamento nenhum, a suite ficava verde e a
 *  varredura dizia INCOMPLETA — mandava escrever um teste para um sitio que nao existe. Aconteceu de facto neste
 *  repo, uma linha depois de o comentario ter sido escrito. */
const comentario = (l) => /^\s*(?:\/\/|\*|\/\*)/.test(l);

/** O conteudo das STRINGS tambem nao e um sitio, pela mesma razao: `skip()` dentro de uma mensagem e texto, nao
 *  uma chamada. Medido no modo `--skips`, na linha do proprio varredor
 *    console.log(`  SEM SKIPS  ${alvo}: nao tem sitios skip()/note() — ...`)
 *  que era contada como DOIS sitios e reportada como `LINHA AMBIGUA` — um verificador a mandar reescrever a sua
 *  propria mensagem de erro.
 *
 *  Substitui por espacos em vez de remover: o comprimento fica igual, logo o indice de cada correspondencia serve
 *  para mutar a linha ORIGINAL. Sem isso, o `replace` sobre o original podia acertar na ocorrencia dentro da string
 *  em vez de na chamada a serio. */
const semStrings = (l) =>
  l.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\\n]|\\.)*`/g, (m) => m[0] + " ".repeat(m.length - 2) + m[m.length - 1]);

/** As linhas do alvo, as mesmas sem comentarios nem strings (`visiveis`), os indices das que casam o `sinal`
 *  (`sitios`) e as que o casam MAIS de uma vez (`ambiguas`, `[{ i, n }]`): `sitios` e indexado por LINHA e a
 *  mutacao nao e global, logo duas chamadas na mesma linha contavam como uma — a segunda nunca era desligada
 *  isoladamente e herdava a cobertura da primeira. Quem chama decide o que isso e. */
export function sitiosDe(src, sinal) {
  const linhas = src.split("\n");
  const visiveis = linhas.map((l) => (comentario(l) ? " ".repeat(l.length) : semStrings(l)));
  const sitios = visiveis.map((l, i) => (sinal.test(l) ? i : -1)).filter((i) => i !== -1);
  const global = new RegExp(sinal.source, sinal.flags.includes("g") ? sinal.flags : sinal.flags + "g");
  const ambiguas = sitios.map((i) => ({ i, n: [...visiveis[i].matchAll(global)].length })).filter((a) => a.n > 1);
  return { linhas, visiveis, sitios, ambiguas };
}
