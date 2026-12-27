/**
 * Um `ps` FALSO numa pasta `bin/`, para por a frente no `PATH` (#698, #648) — {{PROJECT_NAME}}
 *
 * Responde as duas formas que a maquinaria usa:
 *   - a LISTA (`ps -A -ww -o pid= -o ppid= -o args=`, `lib/maquina.mjs`): imprime `linhas` e sai `saida`. Cada linha
 *     passa por um `echo` da shell, logo `$PPID` e o processo que chamou o `ps` (o script testado);
 *   - a HORA DE ARRANQUE (`ps -o lstart= -p <pid>`, `lib/trava.mjs`): delega no `ps` verdadeiro, pelo caminho absoluto
 *     lido ao criar. Uma trava de um dono real (um `sleep` da prova) tem de se ler como VIVA; um `ps` que respondesse a
 *     lista as duas perguntas dava uma hora "diferente" e o dono "morto".
 *
 * Usado pelo `test-check-machine.mjs` e pelo `tests-trava.mjs` (sem copia: um so sitio para as duas formas).
 */
import { execFileSync } from "child_process";
import { chmodSync, mkdirSync, writeFileSync } from "fs";
import { join } from "path";

/** O `ps` verdadeiro, pelo caminho absoluto: o falso vai a frente no `PATH`, e chamar `ps` la dentro chamava-se a si. */
function psVerdadeiro() {
  return execFileSync("sh", ["-c", "command -v ps"], { encoding: "utf8" }).trim();
}

/** Cria `<raiz>/bin/ps` e devolve a pasta `bin` (para `PATH=<bin>:$PATH`). */
export function psFalso(raiz, linhas, saida = 0) {
  const bin = join(raiz, "bin");
  mkdirSync(bin, { recursive: true });
  const real = psVerdadeiro();
  const corpo = [
    "#!/bin/sh",
    `case "$*" in *lstart=*) exec ${JSON.stringify(real)} "$@" ;; esac`,
    ...linhas.map((l) => `echo "${l}"`),
    `exit ${saida}`,
  ];
  writeFileSync(join(bin, "ps"), `${corpo.join("\n")}\n`);
  chmodSync(join(bin, "ps"), 0o755);
  return bin;
}
