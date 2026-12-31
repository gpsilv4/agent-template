import { createHash } from "crypto";
import { execFileSync } from "child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

/**
 * O ambiente de um `git` de fixture, isolado de quem corre a suite (#611).
 *
 * Uma fixture cria o seu proprio repo num tmp. Sem isto, o `git` dela herdava tudo do processo pai: um `GIT_DIR` ou
 * um `GIT_WORK_TREE` (de um hook, de um simulador) apontava-o para OUTRO repo, e a config global da maquina (um
 * `core.hooksPath`, um `init.templateDir`, uma assinatura) corria hooks e templates de quem a corre. O resultado do
 * caso passava a depender da maquina, e nao do codigo. O #707 trouxe-lhe os cinco sitios que o `/audit` da v0.64.1
 * achou (tres sem tirar os `GIT_*`); outras fixtures git ainda herdam o ambiente, e nao sao destas.
 */
const semGit = (base) => Object.fromEntries(Object.entries(base).filter(([k]) => !/^GIT_/.test(k)));

export function gitIsolado(base = process.env) {
  const limpo = semGit(base);
  return { ...limpo, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
}

/** O conteudo de um `.git`, numa linha: cada ficheiro com o seu hash. */
function foto(gitDir) {
  const h = createHash("sha256");
  for (const f of readdirSync(gitDir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath ?? e.path, e.name)).sort()) {
    // Um ficheiro que some entre a listagem e a leitura (um `.lock`) entra so pelo nome: a lista ja o conta.
    let conteudo = "";
    try { conteudo = readFileSync(f); } catch (e) { if (!(e instanceof Error && "code" in e && e.code === "ENOENT")) throw e; }
    h.update(`${f}\0`).update(conteudo);
  }
  return h.digest("hex");
}

/**
 * Se uma fixture escreve num repo que nao e o dela quando herda um `GIT_DIR` (#715). Cria um repo ISCO com um commit,
 * da a `corre` um ambiente-base com o `GIT_DIR` a apontar para ele, e compara o `.git` do isco antes e depois. O
 * ambiente vai por ARGUMENTO, e nao pelo `process.env` (o Guard 19: uma suite nao escreve no ambiente do processo);
 * por isso a fixture tem de aceitar a base, e passa-la ao `gitIsolado(base)`. Sem o isolamento, um `config`, um `add`
 * ou um `commit` da fixture iam para o isco — num hook ou num simulador, o clone real.
 * @param {(base: NodeJS.ProcessEnv) => void} corre  monta a fixture com esta base
 * @returns {{ mudou: boolean, erro: string | null }}  `erro`: o que a fixture lancou (com o isco, pode falhar)
 */
export function escreveNoIsco(corre) {
  const caixa = mkdtempSync(join(tmpdir(), "isco-git-"));
  try {
    const isco = join(caixa, "isco");
    const env = gitIsolado();
    execFileSync("git", ["init", "-q", isco], { env, stdio: "ignore" });
    execFileSync("git", ["-C", isco, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "isco"], { env, stdio: "ignore" });
    // Sem manutencao automatica no isco: o commit do controlo sem isolamento lancava-a em segundo plano, e ela criava e
    // apagava um `maintenance.lock` enquanto o `foto` lia (ENOENT no CI, #715).
    for (const [k, v] of [["maintenance.auto", "false"], ["gc.auto", "0"]]) execFileSync("git", ["-C", isco, "config", k, v], { env, stdio: "ignore" });
    const gitDir = join(isco, ".git");
    const antes = foto(gitDir);
    let erro = null;
    try {
      // So o `GIT_DIR` do isco: os outros `GIT_*` de quem corre (um `GIT_INDEX_FILE` de um hook) ficam de fora, senao o
      // lado sem isolamento do controlo escrevia no index real.
      corre({ ...semGit(process.env), GIT_DIR: gitDir });
    } catch (e) {
      erro = e instanceof Error ? e.message : String(e);
    }
    return { mudou: foto(gitDir) !== antes, erro };
  } finally {
    rmSync(caixa, { recursive: true, force: true });
  }
}
