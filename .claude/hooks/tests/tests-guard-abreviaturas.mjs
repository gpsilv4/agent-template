/**
 * O guard dos branches le as abreviaturas das opcoes longas e as flags que faltavam (#709) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre este modulo e chama `registar()`.
 *
 * PORQUE EXISTE: medido a 27 dez no git 2.54, em repos descartaveis, cada forma da tabela `NEGA` faz o que o nome diz (apaga,
 * move, sobrescreve, descarta) e o guard deixava-a passar num branch protegido: as tabelas do `branch`/`switch`/`tag`/
 * `symbolic-ref` comparavam as opcoes longas por igualdade (o git aceita qualquer prefixo sem ambiguidade: `--d`, `--forc`,
 * `--force-c=x`), o `switch -f` (o sinonimo do `--discard-changes`) nao estava na tabela, o `branch -m novo` (um so nome)
 * renomeia o branch ATUAL, e o `symbolic-ref -qd` nao era normalizado. O `push --prune` com um curinga apagaria o `main`
 * remoto a partir de um branch de feature (medido com `--dry-run --porcelain`). O `env -iC <dir>` muda de directorio (medido
 * no macOS). Os dois leitores do PR acharam, e mediu-se: o valor separado de um `--sort`/`--format` contava como um nome
 * (`git branch -m novo --sort refname` renomeou o `main`), e o `git switch -cfix` (cria o `fix`) passava a ser negado.
 *
 * Cada NEGA afirma a RAZAO (TP1: outra regra tambem negava): o verbo, o `--prune`, ou o directorio protegido. O `LEGITIMOS`
 * e o reverso: formas que o git aceita e que nao mexem no protegido — o `git branch -C main backup` deixa o `main` intacto
 * (medido), e o prefixo de 3 nao pode apanhar uma opcao que so COMECA como a destrutiva (`--format`, `--merged`, `--detach`).
 *
 * O `sudo -nD` e o `env --ch=` (GNU) nao se medem no CI (o `sudo` pede password; o `env` do macOS nao tem `--chdir`): so a
 * leitura do `diretorios`, como os do #704 no `tests-guard-home.mjs`.
 */
import { rmSync } from "fs";
import { pathToFileURL } from "url";
import { PROTEGIDOS_LISTA } from "../lib/protegidos.mjs";
import { diretorios } from "../lib/diretorios.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-guard-abreviaturas.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

/** Num branch protegido, e negadas pelo VERBO (o 3.o campo e o que a razao tem de dizer). `P` e o 1.o protegido do projeto. */
const NEGA = [
  ["branch: o prefixo do --force sobre um protegido", "git branch --forc P HEAD~1", "branch"],
  ["branch: o prefixo do --move", "git branch --mo x P", "branch"],
  ["branch: o -m com um so nome renomeia o atual", "git branch -m novo", "branch"],
  ["branch: o prefixo do --move com um so nome", "git branch --mov novo", "branch"],
  ["branch: o --d (ja unico) de um protegido", "git branch --d P", "branch"],
  ["branch: o --dele de um protegido", "git branch --dele P", "branch"],
  ["branch: o -m de um so nome com o valor separado de um --sort", "git branch -m novo --sort refname", "branch"],
  ["branch: o prefixo do --move de um so nome com o valor separado de um --format", "git branch --mov novo --form x", "branch"],
  ["branch: o -C por cima de um protegido", "git branch -C x P", "branch"],
  ["branch: o -C por cima de um protegido com o valor separado de um --sort", "git branch -C x P --sort refname", "branch"],
  ["branch: o -C sem nome nenhum", "git branch -C", "branch"],
  ["branch: o --copy com o prefixo do --force por cima de um protegido", "git branch --cop --forc x P", "branch"],
  ["tag: o prefixo do --delete", "git tag --d v1", "tag"],
  ["tag: o prefixo do --force", "git tag --forc v1 HEAD~1", "tag"],
  ["symbolic-ref: o prefixo do --delete", "git symbolic-ref --d refs/heads/s", "symbolic-ref"],
  ["symbolic-ref: o -d num grupo", "git symbolic-ref -qd HEAD", "symbolic-ref"],
  ["switch: o --force-create", "git switch --force-create P HEAD~1", "switch"],
  ["switch: o prefixo do --force-create com o valor colado", "git switch --force-c=x", "switch"],
  ["switch: o --force- (prefixo do --force-create)", "git switch --force- x", "switch"],
  ["switch: o prefixo do --discard-changes", "git switch --di x", "switch"],
  ["switch: o -f (o sinonimo do --discard-changes)", "git switch -f x", "switch"],
];

/** Num branch protegido, e PERMITIDAS: o git aceita-as e nenhuma mexe no protegido. */
const LEGITIMOS = [
  "git switch x", "git switch -c novo", "git switch --detach", "git switch --de HEAD~1", "git switch --create novo",
  "git switch -cfix", "git switch -cfeat HEAD~1", "git branch -d fix/x", "git branch --forc x HEAD", "git branch --copy x y",
  "git branch -C P backup", "git branch -c P backup", "git branch --cop --forc P backup", "git branch -C P backup --sort x",
  "git branch --sort refname", "git branch --merged",
  "git branch --format=%(refname) --list", "git branch --contains HEAD", "git branch -u origin/x x",
  "git tag v1.0.0", "git tag --list", "git tag --format=%(refname)", "git tag -a v2 -m nota",
  "git symbolic-ref HEAD", "git symbolic-ref --short HEAD", "git push origin v1.0.0",
];

export function registar({ test, corre, repo, eq, SALTA }) {
  const P = PROTEGIDOS_LISTA[0];
  const comP = (c) => { if (P === undefined) throw SALTA; return c.replace(/\bP\b/g, P); };
  const noProtegido = (c) => {
    const d = repo();
    try {
      return corre({ tool_input: { command: comP(c) }, cwd: d });
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  };

  for (const [nome, cmd, verbo] of NEGA) {
    test(`abreviaturas (#709): ${nome}`, () => {
      const r = noProtegido(cmd);
      eq(r.decisao, "deny", `"${cmd}" tinha de ser negado num protegido`);
      if (!r.razao.includes(`\`git ${verbo}\``)) throw new Error(`"${cmd}" negado por outra razao: ${r.razao.slice(0, 160)}`);
    });
  }

  test("abreviaturas (#709): as formas legitimas continuam a passar num protegido", () => {
    const falsos = LEGITIMOS.filter((c) => noProtegido(c).decisao !== "allow");
    if (falsos.length) throw new Error(`negadas sem mexer no protegido: ${falsos.join(" | ")}`);
  });

  // Em qualquer branch: o `--prune` (e o prefixo) com a sua mensagem, e o push normal de uma feature continua a passar.
  test("abreviaturas (#709): o --prune e negado num branch de feature, com a sua razao", () => {
    const d = repo("feature/x");
    try {
      for (const c of ["git push --prune origin 'refs/heads/*:refs/heads/*'", "git push --pru origin", "git push --prune=x origin"]) {
        const r = corre({ tool_input: { command: c }, cwd: d });
        eq(r.decisao, "deny", `"${c}" tinha de ser negado`);
        if (!r.razao.includes("--prune")) throw new Error(`"${c}" negado por outra razao: ${r.razao.slice(0, 160)}`);
      }
      for (const c of ["git push origin feature/x", "git push --progress origin feature/x", "git push --porcelain origin feature/x"]) {
        eq(corre({ tool_input: { command: c }, cwd: d }).decisao, "allow", `"${c}" nao devia ser negado`);
      }
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  // O `env -iC` com o hook real: de um branch de feature, o commit iria para o repo protegido.
  test("abreviaturas (#709): o env -iC <protegido> e julgado pelo directorio do protegido", () => {
    const prot = repo();
    const feat = repo("feature/x");
    try {
      const r = corre({ tool_input: { command: `env -iC ${prot} git commit -qm x` }, cwd: feat });
      eq(r.decisao, "deny", "o env -iC para o protegido tinha de ser negado");
      if (!r.razao.includes(prot)) throw new Error(`negado por outra razao: ${r.razao.slice(0, 160)}`);
    } finally {
      rmSync(prot, { recursive: true, force: true });
      rmSync(feat, { recursive: true, force: true });
    }
  });

  // A leitura do `diretorios` (o `sudo` e o `env` GNU nao correm no CI): cada forma nova, e os controlos que nao podem ler.
  test("abreviaturas (#709): o diretorios le o --chdir por prefixo e os grupos do sudo e do env", () => {
    const d = (cmd) => diretorios(cmd, "/h/feat", { home: "/h", cdpath: "", existe: () => true });
    const p = [];
    for (const cmd of ["env --ch=/h/main git commit", "env --chd /h/main git commit", "env --c=/h/main git commit",
      "sudo --chd=/h/main git commit", "sudo -nD /h/main git commit", "sudo -nD/h/main git commit",
      "sudo -u root -nD /h/main git commit", "env -iC /h/main git commit", "env -u X -iC /h/main git commit",
      "/usr/bin/env -iC /h/main git commit", `"env" -iC /h/main git commit`, "/usr/bin/sudo -nD /h/main git commit"]) {
      if (!d(cmd).includes("/h/main")) p.push(`"${cmd}" nao leu /h/main: ${JSON.stringify(d(cmd))}`);
    }
    // O valor colado vai para o PRIMEIRO `C`/`D` do grupo (como o `getopt`), e nao para o ultimo.
    for (const [cmd, dir] of [["env -iCmyCode git commit", "/h/feat/myCode"], ["sudo -nDmyDir git commit", "/h/feat/myDir"]]) {
      if (!d(cmd).includes(dir)) p.push(`"${cmd}" nao leu ${dir}: ${JSON.stringify(d(cmd))}`);
    }
    for (const cmd of ["echo --chdirx /h/main", "echo --cx /h/main", "sudo -u root git branch -nD /h/main",
      "sudo -E git branch -nD /h/main", "env -i git branch -iC /h/main", "printenv -iC /h/main"]) {
      if (d(cmd).includes("/h/main")) p.push(`o controlo "${cmd}" leu /h/main`);
    }
    if (p.length) throw new Error(p.join("\n          "));
  });
}
