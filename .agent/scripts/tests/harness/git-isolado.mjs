/**
 * O ambiente de um `git` de fixture, isolado de quem corre a suite (#611).
 *
 * Uma fixture cria o seu proprio repo num tmp. Sem isto, o `git` dela herdava tudo do processo pai: um `GIT_DIR` ou
 * um `GIT_WORK_TREE` (de um hook, de um simulador) apontava-o para OUTRO repo, e a config global da maquina (um
 * `core.hooksPath`, um `init.templateDir`, uma assinatura) corria hooks e templates de quem a corre. O resultado do
 * caso passava a depender da maquina, e nao do codigo. E o mesmo padrao que o `test-textos-publicos.mjs` e o
 * `tests-nomes-proibidos.mjs` ja usam inline.
 */
export function gitIsolado(base = process.env) {
  const limpo = Object.fromEntries(Object.entries(base).filter(([k]) => !/^GIT_/.test(k)));
  return { ...limpo, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
}
