/**
 * Os DONOS MEDIDOS da varredura de mutacao (#553) — so dados e funcoes puras.
 *
 * O que e: numa suite em `MEDIDAS` (`ordem-por-alvo.mjs`), o dono de um alvo nao e o `tests-<alvo>.mjs` da
 * convencao (#156) — e o CONJUNTO de modulos que, numa varredura na ordem normal, deu o primeiro `FAIL` de
 * cada sitio desse alvo. Medido no `test-hooks` (sonda do #553, 3 dez): so 5 dos 25 alvos tinham um modulo
 * com o nome deles, e os caros eram mortos por modulos por TEMA (`tests-guard-chavetas`, `tests-repeat`).
 * Com o conjunto a frente, os mutantes da amostra desceram 78%, com o mesmo veredicto.
 *
 * PORQUE E PURO, sem um unico sitio de recusa: o motor (`varredura-paralela.mjs`) importa-o, e a fixture do
 * `test-mutation-sweep` copia o que o motor alcanca com um `pares.mjs` sintetico — um modulo com recusas
 * reprovava-a com `SEM PAR` (o precedente do `ordem-por-alvo.mjs`). Quem le o JSON de disco, avisa e grava
 * e o `mutation-sweep.mjs` e o `gravar-donos.mjs`; aqui so se transforma texto em dados e de volta.
 *
 * O JSON e GERADO (`gravar-donos.mjs`), nunca escrito a mao. Desatualizado custa tempo (o motor confirma na
 * ordem normal tudo o que nao venha do conjunto provado, e um conjunto cujos membros ja nao existem e `null` — a
 * ordem normal), e num caso pode esconder um REBENTOU: um modulo novo que rebenta ANTES do conjunto na ordem normal
 * nao corre na nova, se o conjunto der `FAIL` primeiro (#676). Por isso regenera-se no fecho de cada tag.
 */
import { MARCA_MODULO, MARCA_FIM_DOS_MODULOS, MARCA_FIM_DO_DONO } from "./ordem-por-alvo.mjs";

/** O que o 1.o `FAIL` prova (a mesma forma do `PROVA_DE_FALHA` do motor, que nao se importa daqui: o motor
 *  importa ESTE modulo, e o contrario fazia um ciclo). */
const FAIL = /^\s*FAIL\s/;

/** Quantas linhas `FAIL` a causa de uma prova reprovada cita: chegam para reconhecer a causa, sem afogar a recusa. */
export const TECTO_FAIL = 3;

/** Le o texto do JSON. `{ ok: true, donos }` com `donos[suite][alvo] = [modulos]`; `{ ok: false, erro }` se
 *  nao for o formato. Ausente e o chamador que decide (nao ha texto). */
export function leDonos(texto) {
  let j;
  try {
    j = JSON.parse(texto);
  } catch (err) {
    return { ok: false, erro: `nao e JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
  const d = j?.donos;
  if (!d || typeof d !== "object" || Array.isArray(d)) return { ok: false, erro: "falta o objeto `donos`" };
  for (const [suite, alvos] of Object.entries(d)) {
    if (!alvos || typeof alvos !== "object" || Array.isArray(alvos)) return { ok: false, erro: `\`donos.${suite}\` nao e um objeto` };
    for (const [alvo, lista] of Object.entries(alvos)) {
      if (!Array.isArray(lista) || lista.some((n) => typeof n !== "string")) return { ok: false, erro: `\`donos.${suite}.${alvo}\` nao e uma lista de nomes` };
    }
  }
  return { ok: true, donos: d };
}

/** O conjunto a usar: os membros de `lista` que EXISTEM entre os `modulos` desta suite, pela ordem
 *  NORMAL (a dos `modulos`, alfabetica). Vazio -> `null`: sem conjunto, a ordem normal (o achado 1 da
 *  Fase 0: um conjunto vazio nao tem marca, e a prova do prefixo dava `ORDEM DEPENDENTE`). */
export function filtraConjunto(lista, modulos) {
  if (!Array.isArray(lista)) return null;
  const membros = modulos.filter((n) => lista.includes(n));
  return membros.length ? membros : null;
}

/** O modulo do 1.o `FAIL` de uma corrida com as marcas (`ENV_MARCAS`): `"inline"` antes da 1.a marca,
 *  `"inline-depois"` depois do fim dos modulos, o nome do modulo entre marcas, `null` sem `FAIL`. */
export function atribui(out) {
  let atual = "inline";
  for (const l of String(out).split("\n")) {
    if (l.startsWith(MARCA_MODULO)) atual = l.slice(MARCA_MODULO.length).replace(/ --$/, "");
    else if (l === MARCA_FIM_DOS_MODULOS) atual = "inline-depois";
    else if (FAIL.test(l)) return atual;
  }
  return null;
}

/** Os conjuntos a gravar, a partir das atribuicoes `[{ alvo, modulo }]` de uma corrida na ordem normal.
 *  So modulos (nunca `inline`/`inline-depois`/`null`), sem repetidos, pela ordem normal dos `modulos`.
 *  Um alvo sem nenhum modulo nao tem entrada. */
export function conjuntos(atribuicoes, modulos) {
  const por = new Map();
  for (const { alvo, modulo } of atribuicoes) {
    if (!modulos.includes(modulo)) continue;
    if (!por.has(alvo)) por.set(alvo, new Set());
    por.get(alvo).add(modulo);
  }
  return Object.fromEntries([...por].sort(([a], [b]) => (a < b ? -1 : 1)).map(([alvo, s]) => [alvo, modulos.filter((n) => s.has(n))]));
}

/** A causa de uma PROVA DO PREFIXO reprovada (o conjunto a correr primeiro e sozinho, sem mutacao), ou `null` se
 *  passou: verde e com a marca do fim do dono. Separa o que a recusa tem de separar — so um `FAIL` aponta para a
 *  ordem, e mesmo esse pode ser a carga (os hooks tem timeouts de 2-5 s nas chamadas ao `git`). A 3 dez, duas
 *  corridas de ~3 h recusaram so com "ORDEM DEPENDENTE", sem dizer o que falhou, e era a carga da maquina. */
export function causaDoPrefixo(r, limiteMs) {
  const out = String(r.out ?? "");
  if (r.ok && out.includes(MARCA_FIM_DO_DONO)) return null;
  if (r.timeout) return `timeout: nao terminou em ${Math.round(limiteMs / 1000)} s`;
  if (r.ok) return "verde mas sem a marca do fim do dono";
  const falhas = out.split("\n").filter((l) => FAIL.test(l)).slice(0, TECTO_FAIL).map((l) => l.trim());
  return falhas.length ? falhas.join(" | ") : "saiu sem nenhum FAIL (rebentou)";
}

/** O conselho para uma causa de `causaDoPrefixo`: so um `FAIL` ou um timeout apontam para a ordem ou para a carga;
 *  "sem a marca" e o registo da suite a nao cumprir o protocolo, e um rebentamento pode ser os dois (leitor 1 do #553). */
export function conselhoDoPrefixo(causa) {
  if (causa.startsWith("verde mas sem a marca")) return "o registo da suite nao imprimiu a marca do fim do dono — ver o protocolo do lib/registo.mjs";
  if (causa.startsWith("saiu sem nenhum FAIL")) return "a suite saiu a meio sem FAIL — a carga (#674) ou um modulo que sai; correr a suite com SWEEP_ALVO/SWEEP_DONOS/SWEEP_SO_DONO para ver";
  return "correr de novo com a maquina livre: se repetir, e ORDEM DEPENDENTE (falta no conjunto um modulo que corre antes dele); se nao, foi a carga";
}

/** O P9: compara, sitio a sitio, os veredictos da ordem normal com os da ordenada (`Map` de
 *  `"alvo:linha"` -> veredicto). Devolve as diferencas; as de `timeout`/`rebentou` vem a parte, MESMO quando
 *  as duas ordens dao o mesmo: um timeout nas duas nao mediu nada, e contava como igual (M3 do leitor 2 do #553). */
export function compara(normal, ordenada) {
  const diferentes = [], instaveis = [];
  for (const [k, v] of normal) {
    const o = ordenada.get(k);
    const linha = { sitio: k, normal: v, ordenada: o ?? "ausente" };
    if ([v, o].some((x) => x === "timeout" || x === "rebentou")) instaveis.push(linha);
    else if (o !== v) diferentes.push(linha);
  }
  for (const k of ordenada.keys()) if (!normal.has(k)) diferentes.push({ sitio: k, normal: "ausente", ordenada: ordenada.get(k) });
  return { diferentes, instaveis };
}
