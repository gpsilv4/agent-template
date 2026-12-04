/**
 * A ORDEM POR ALVO da varredura de mutacao (#156) — o que o registo e o motor partilham.
 *
 * PORQUE E UM MODULO A PARTE, e so de dados e funcoes puras: o motor
 * (`lib/varredura-paralela.mjs`) e o registo (`lib/registo.mjs`) precisam das MESMAS constantes,
 * e uma segunda copia seria o `TP8`. Elas viviam no `registo.mjs`, e o motor passou a importa-lo
 * — o que trouxe para a fixture do `test-mutation-sweep` um modulo com sitios de recusa que o
 * `pares.mjs` sintetico nao declara, e a descoberta reprovou-a com `SEM PAR` (catorze testes
 * vermelhos de uma vez). Um modulo sem um unico sitio de recusa e isento de par por desenho, e
 * nao arrasta nada consigo.
 *
 * O que e: na corrida mutada, o modulo DONO do alvo corre primeiro. O fail-fast (#140) sai no
 * primeiro `FAIL`, mas o teste que mata um mutante de `guards/settings.mjs` vivia no
 * `tests-settings.mjs` — descoberto por ordem alfabetica, quase no fim. E ORDENACAO, nunca
 * filtragem (#102): o dono corre primeiro e depois correm TODOS os outros.
 */

/** Os entry points que honram o `ENV_ALVO`. O `test-simulate-upgrade` e o `test-test-surface` entram
 *  com as partes 2-3 do #553. */
export const ORDENA_POR_ALVO = ["test-guards.mjs", "test-hooks.mjs"];
/** As suites cujo dono e MEDIDO (#553): um CONJUNTO de modulos por alvo, gravado pelo `gravar-donos.mjs`
 *  em `DONOS_JSON`. Nelas a convencao `donoDe` fica DESLIGADA: sem conjunto, a ordem normal — um JSON
 *  ausente, ilegivel ou velho nunca cai num dono por convencao que ninguem provou (a D5 do #553). */
export const MEDIDAS = ["test-hooks.mjs"];
export const DONOS_JSON = ".agent/scripts/donos-medidos.json";
export const ENV_ALVO = "SWEEP_ALVO";
/** O conjunto medido do alvo, separado por virgulas. So vale com `ENV_ALVO` (quem o le e o registo). */
export const ENV_DONOS = "SWEEP_DONOS";
/** Com "1", o registo marca o INICIO de cada modulo e o FIM dos modulos — so na gravacao, para
 *  atribuir cada `FAIL` ao modulo que o deu. As marcas nao contem `FAIL` nem a `MARCA_FIM_DO_DONO`. */
export const ENV_MARCAS = "SWEEP_MARCAS";
export const MARCA_MODULO = "  -- varredura: modulo ";
export const MARCA_FIM_DOS_MODULOS = "  -- varredura: fim dos modulos --";
/** A PROVA DO PREFIXO: correr so o dono, sem mutacao, e sair. Ver o motor. */
export const ENV_SO_DONO = "SWEEP_SO_DONO";
/** Impressa depois do dono. O motor le-a: um `FAIL` SEM ela veio do dono (o fail-fast sai antes
 *  de a imprimir); um `FAIL` depois dela veio de fora, e e confirmado na ordem normal. Nao
 *  contem `FAIL` de proposito: nao pode casar o `PROVA_DE_FALHA`. */
export const MARCA_FIM_DO_DONO = "  -- varredura: fim do modulo dono --";
/** O que e um modulo de teste descoberto. Uma so definicao para quem descobre e para quem
 *  calcula o dono sem correr nada. */
export const EH_MODULO_DE_TESTE = /^tests-.*\.mjs$/;

/** O dono de um alvo, POR CONVENCAO (decisao do #102, nunca uma tabela a mao):
 *  `<pasta>/X.mjs` -> `tests-X.mjs`, se existir entre os modulos DESTE entry point. */
export function donoDe(alvo, nomesDesteEntryPoint) {
  const nome = `tests-${String(alvo).split("/").pop()}`;
  return nomesDesteEntryPoint.includes(nome) ? nome : null;
}
