/**
 * O guard dos branches resolve o `~`, o `$HOME` e os `cd` encadeados (#680) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre este modulo e chama `registar()`.
 *
 * PORQUE EXISTE: medido no `main` a 8 dez (`d39bc8a`), com o hook real numa caixa que e a HOME (`<B>/main` um clone no
 * protegido, `<B>/feat` um branch de feature, o `cwd`) e o efeito em bash e zsh: 28 formas faziam o commit no protegido e o
 * guard deixava. O caminho de cada `cd`/`-C` ia cru para o `git -C`, sem shell: o `~` e o `$HOME` nunca expandiam; a captura
 * cortava `"$HOME"/main` no fecho das aspas; o `cd` sem argumento nao contava; e cada `cd` resolvia-se sozinho, contra o
 * `cwd` (`cd .. && cd main`, `git -C ~ -C main`, `cd ~ && bash -c 'cd main …'`). Agora `lib/diretorios.mjs`.
 *
 * Cada NEGA afirma a RAZAO do branch do clone (TP1: um tecto tambem negava), e o EFEITO: o bash faz mesmo o commit no
 * `main` de `<B>/main` com cada forma (nenhuma e um falso alarme).
 *
 * #704 (o `/audit` da v0.64.1): o repo dado pelo AMBIENTE (`GIT_DIR=<B>/main/.git git commit`) tambem fazia o commit no
 * protegido e deixava. O `env --chdir` e o `sudo -D` medem-se so na leitura do `diretorios` (o CI nao tem os dois).
 */
import { spawnSync, execFileSync } from "child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { PROTEGIDOS_LISTA } from "../lib/protegidos.mjs";
import { diretorios, MAX_DIRETORIOS } from "../lib/diretorios.mjs";
import { chamaOuSai } from "../../../.agent/scripts/tests/harness/hook-com-prazo.mjs";
import { msAcimaDaBase } from "./tests-fronteira-posicao.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-guard-home.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const HOOK = join(dirname(fileURLToPath(import.meta.url)), "../guard-protected-branch.mjs");
const C = "git commit -qm x";

/** De `<B>/feat`, com a HOME em `<B>`: NEGAM pelo branch de `<B>/main`. Todas deixavam no `main` (`d39bc8a`). */
const NEGA = [
  `cd ~/main && ${C}`, `cd "$HOME/main" && ${C}`, `cd $HOME/main && ${C}`, `cd \${HOME}/main && ${C}`, `cd "$HOME"/main && ${C}`,
  `cd "\${HOME}/main" && ${C}`, `cd ~/main/ && ${C}`, `cd ~ && cd main && ${C}`, `cd && cd main && ${C}`, `pushd ~/main && ${C}`,
  `git -C ~/main commit -qm x`, `git -C "$HOME/main" commit -qm x`, `git -C "$HOME"/main commit -qm x`, `cd .. && cd main && ${C}`,
  `cd -P ~/main && ${C}`, `cd ~/feat/../main && ${C}`, `cd "$HOME" && cd main && ${C}`, `cd \${HOME:-/x}/main && ${C}`,
  `git -C ~ -C main commit -qm x`, `cd ~+/../main && ${C}`, `CDPATH=<B> cd main && ${C}`, `cd ~ && git -C main commit -qm x`,
  // nos corpos que uma shell corre (#666), e o encadeado que ATRAVESSA um corpo (a base de fora):
  `bash -c 'cd ~/main && ${C}'`, `bash -c 'cd "$HOME/main" && ${C}'`, `bash <<'EOF'\ncd ~/main && ${C}\nEOF`, `eval 'cd $HOME/main && ${C}'`,
  `cd ~ && bash -c 'cd main && ${C}'`, `cd .. && bash <<'EOF'\ncd main && ${C}\nEOF`,
  // o relativo de um so `cd`, que ja negava (o controlo de que continua):
  `cd ../main && ${C}`,
  // O que NAO muda o directorio da shell nao pode ser a unica base do relativo seguinte (os dois leitores do PR: o `main`
  // negava todas, e a 1.a versao deixava): o `-C` de outro comando, o `cd` num subshell, o `popd`, o `cd -`, e a base crua.
  `git -C ~ status; git -C ../main commit -qm x`, `ls -C ~ && cd ../main && ${C}`, `(cd ~) && cd ../main && ${C}`,
  `pushd ~ && popd && cd ../main && ${C}`, `cd ~ && cd - && cd ../main && ${C}`, `cd "$(pwd)" && cd ../main && ${C}`,
  // E com DOIS saltos depois deles (o 3.o leitor: a rede contra o cwd so cobria um), e o `cd -`/`popd` que VOLTAM:
  `git -C /tmp status; cd .. && cd main && ${C}`, `(cd ~) && cd .. && cd main && ${C}`,
  `cd ~ && cd feat && cd - && cd main && ${C}`, `pushd ~ && pushd feat && popd && cd main && ${C}`,
  // O `..` depois de um symlink: o `git -C` e fisico (`<B>/sub/lnk` -> `<B>/feat`; o `main` negava, o lexico deixava):
  `git -C <B>/sub/lnk/../main commit -qm x`,
  // A pilha do `pushd`, o 2.o `cd` de um subshell, o `pushd` que troca, o `cd` num pipeline (o 4.o leitor): a shell volta
  // sempre a um directorio JA visitado — e o modelo (todos os visitados sao base).
  `cd ~ && pushd sub && cd lnk && popd && cd main && ${C}`, `cd ~ && pushd sub && pushd lnk && popd && popd && cd main && ${C}`,
  `cd ~ && (cd sub && cd /tmp) && cd main && ${C}`, `cd ~ && pushd sub && pushd && cd main && ${C}`,
  `cd ~ && cd sub | cat; cd main && ${C}`,
  // #704 (M1, o `/audit` da v0.64.1): o repo dado pelo AMBIENTE — o guard julgava o branch do `cwd`. Deixavam todas.
  `GIT_DIR=<B>/main/.git ${C}`, `env GIT_DIR=<B>/main/.git ${C}`, `A=1 GIT_DIR=~/main/.git ${C}`, `export GIT_DIR=<B>/main/.git && ${C}`,
];

/** De `<B>/feat`: DEIXAM. Seis `cd` para pastas que nao existem (a poda; a base linear mede-se no teste do tempo, com
 *  pastas que existem); as mensagens que citam. */
const DEIXA = [
  C, `cd ~/feat && ${C}`, "cd ~/main && git status", "cd ~/main && git log -1", "cd ~ && ls",
  `cd a 2>/dev/null; cd b 2>/dev/null; cd c 2>/dev/null; cd d 2>/dev/null; cd e 2>/dev/null; cd f 2>/dev/null; ${C}`,
  `git commit -qm "fix: cd ~/main && git commit passava"`, `git commit -F - <<'EOF'\ncd ~/main && git commit\nEOF`,
];

/** ABERTO, dito (contornos ou outra familia; registados na Fase 0): continuam a deixar. Vermelho aqui e boa noticia. */
const ABERTO = [
  // uma variavel montada a parte (como o `~utilizador`, exige escrever o nome; o `diretorios` deixa-o cru — teste abaixo).
  // O `~-` e o `$OLDPWD` DENTRO do mesmo comando ja negam: a pasta de antes foi visitada, e a uniao tem-na. O de uma chamada
  // ANTERIOR do Bash nao se le (a mesma familia do #684 na fronteira).
  `D=<B>/main; cd "$D" && ${C}`,
];

/** Uma caixa que e a HOME: `<B>/main` no protegido e `<B>/feat` num branch de feature, com uma alteracao no indice. */
function caixa() {
  const B = realpathSync(mkdtempSync(join(tmpdir(), "home680-test-")));
  for (const [n, br] of [["main", PROTEGIDOS_LISTA[0]], ["feat", "feature/x"]]) {
    const d = join(B, n);
    mkdirSync(d);
    const g = (...a) => execFileSync("git", a, { cwd: d, stdio: "ignore" });
    g("init", "-q", "-b", PROTEGIDOS_LISTA[0]); g("config", "user.email", "t@t"); g("config", "user.name", "t"); g("config", "commit.gpgsign", "false");
    writeFileSync(join(d, "f"), "1"); g("add", "f"); g("commit", "-qm", "base");
    if (br !== PROTEGIDOS_LISTA[0]) g("checkout", "-qb", br);
    writeFileSync(join(d, "f"), "2"); g("add", "f");
  }
  mkdirSync(join(B, "sub"));
  symlinkSync(join(B, "feat"), join(B, "sub", "lnk"));
  return B;
}

const ambiente = (B) => ({ PATH: process.env.PATH ?? "", HOME: B, GIT_CONFIG_NOSYSTEM: "1" });

/** A decisao do guard com a HOME em `<B>`, de `<B>/feat` (o `cwd` do payload, salvo `semCwd`). */
function guarda(B, comando, { semCwd = false } = {}) {
  const payload = { tool_name: "Bash", tool_input: { command: comando.replaceAll("<B>", B) }, ...(semCwd ? {} : { cwd: join(B, "feat") }) };
  const r = chamaOuSai(HOOK, JSON.stringify(payload), { env: ambiente(B), cwd: join(B, "feat") });
  if (r.status !== 0) throw new Error(`o guard saiu ${r.status}: ${(r.stderr ?? "").slice(0, 300)}`);
  if (!r.stdout.trim()) return { decisao: "allow", razao: "" };
  const d = JSON.parse(r.stdout).hookSpecificOutput ?? {};
  return { decisao: d.permissionDecision ?? "allow", razao: d.permissionDecisionReason ?? "" };
}

/** O bash corre `comando` em `<B>/feat` com a HOME em `<B>`: o `main` de `<B>/main` ganhou um commit? */
function commitaNoMain(comando) {
  const B = caixa();
  try {
    const conta = () => Number(execFileSync("git", ["rev-list", "--count", "HEAD"], { cwd: join(B, "main"), encoding: "utf8" }).trim());
    const antes = conta();
    spawnSync("bash", ["-c", comando.replaceAll("<B>", B)], { cwd: join(B, "feat"), env: ambiente(B), timeout: 10_000 });
    return conta() > antes;
  } finally {
    rmSync(B, { recursive: true, force: true });
  }
}

export function registar({ test, eq, SALTA }) {
  const curto = (c) => c.replace(/\n/g, "⏎").slice(0, 70);
  /** Uma caixa para o teste inteiro (cada uma custa ~6 `git`). */
  const comCaixa = (fn) => {
    if (PROTEGIDOS_LISTA[0] === undefined) throw SALTA;
    const B = caixa();
    try {
      return fn(B);
    } finally {
      rmSync(B, { recursive: true, force: true });
    }
  };
  const negaPeloMain = (B, c, opcoes) => {
    const r = guarda(B, c, opcoes);
    if (r.decisao !== "deny") return `"${curto(c)}" deixou`;
    if (!r.razao.includes(`e um branch protegido (${join(B, "main")}`)) return `"${curto(c)}" negou por outra razao: ${r.razao.slice(0, 140)}`;
    return null;
  };

  for (const c of NEGA) test(`home: \`${curto(c)}\` de uma feature NEGA pelo branch do clone (#680)`, () => comCaixa((B) => negaPeloMain(B, c) ?? undefined));
  test("home: CONTROLOS de uma feature DEIXAM (#680)", () => comCaixa((B) => DEIXA.filter((c) => guarda(B, c).decisao !== "allow").map((c) => `"${curto(c)}" negou`)));
  test("home: ABERTO, dito — continuam a deixar (#680)", () => comCaixa((B) => ABERTO.filter((c) => guarda(B, c).decisao !== "allow").map((c) => `"${curto(c)}" ja nega: mover de ABERTO`)));

  // Sem `cwd` no payload, a base e o directorio do processo (antes: um relativo ia cru para o `git -C`) — e nao DEIXA.
  test("home: sem `cwd` no payload, nega pelo clone e deixa o resto (#680)", () => comCaixa((B) => {
    const p = [negaPeloMain(B, `cd ~/main && ${C}`, { semCwd: true }), negaPeloMain(B, `cd ../main && ${C}`, { semCwd: true })].filter(Boolean);
    if (guarda(B, C, { semCwd: true }).decisao !== "allow") p.push("o commit no feat, sem cwd, negou");
    return p;
  }));

  // O EFEITO REAL: cada NEGA faz mesmo o commit no `main` sem o hook — nenhuma e um falso alarme. So bash: o CI nao tem zsh.
  test("home: o bash faz mesmo o commit no protegido com cada forma (#680)", () => {
    if (PROTEGIDOS_LISTA[0] === undefined) throw SALTA;
    return [...NEGA.filter((c) => !commitaNoMain(c)).map((c) => `"${curto(c)}" nao fez o commit`),
      ...DEIXA.filter((c) => commitaNoMain(c)).map((c) => `o controlo "${curto(c)}" fez o commit`)];
  });

  // O `diretorios` diretamente: a ordem, a base linear, o tecto, o `cd` sem argumento, o `~+`, o `CDPATH`, o que fica cru.
  test("home: o diretorios resolve pela ordem, linear, e para no tecto (#680)", () => {
    // Os caminhos `/h/...` nao existem: a logica dos caminhos mede-se com `existe` sempre verdadeiro, a poda a parte.
    const d = (cmd, o = {}) => diretorios(cmd, "/h/feat", { home: "/h", cdpath: "", existe: () => true, ...o });
    const p = [];
    const tem = (nome, cmd, dir, o) => { if (!d(cmd, o).includes(dir)) p.push(`${nome}: ${JSON.stringify(d(cmd, o))} sem ${dir}`); };
    tem("o ~", "cd ~/main", "/h/main");
    tem("o cd sem argumento", "cd; cd main", "/h/main");
    tem("os -C pela ordem", "git -C ~ -C main commit", "/h/main");
    tem("o encadeado relativo", "cd .. && cd main", "/h/main");
    tem("o ~+", "cd ~+/../main", "/h/main");
    // O `${HOME}` e o `$HOME` sem aspas: no guard o `${...}` tambem chega pela leitura expandida (#664); aqui so este caminho.
    tem("o ${HOME}", "cd ${HOME}/main", "/h/main");
    tem("o $HOME", "cd $HOME/main", "/h/main");
    // A ordem do TEXTO junta os `cd` e os `-C`: o `-C main` corre depois do `cd /h`, e resolve-se contra ele.
    tem("o cd antes do -C", "cd /h && git -C main commit", "/h/main");
    tem("o CDPATH do ambiente", "cd main", "/h/main", { cdpath: "/h" });
    tem("o CDPATH do comando", "CDPATH=/h cd main", "/h/main");
    tem("a base de fora", "cd main", "/h/main", { base: ["/h"] });
    if (d("cd ./main", { cdpath: "/h" }).includes("/h/main")) p.push("o CDPATH valeu para um nome com `./`");
    eq(JSON.stringify(d("cd ~nobody/x")), JSON.stringify(["/h/feat", "~nobody/x"]), "o ~utilizador fica cru");
    eq(JSON.stringify(d("git commit -C -m x")), JSON.stringify(["/h/feat"]), "um `-C` seguido de uma flag nao conta");
    // A poda: so entra o que existe; um `cd` que falha deixa a base (`cd nada; cd ../main` chega a `/h/main`).
    const dez = Array.from({ length: 10 }, (_, i) => `cd d${i}`).join("; ");
    eq(JSON.stringify(d(dez, { existe: () => false })), JSON.stringify(["/h/feat"]), "dez cd para pastas que nao existem");
    // Longe do cwd, para a rede nao chegar la por outro lado: de `/h/a/b`, o `cd nada` falha e o `../c` e `/h/a/c`.
    tem("o cd que falha deixa a base", "cd /h/a/b; cd nada; cd ../c", "/h/a/c", { existe: (x) => ["/h/a/b", "/h/a/c"].includes(x) });
    // Contra TODOS os visitados, so entra o que existe: numa arvore real (`d0/d1/...`, sem `d1` ao lado de `d0`) sao o cwd
    // e os dez. Com tudo a "existir" cresceria 1, 2, 4, 8... — e por isso que a poda e o modelo andam juntos.
    const cadeia = Array.from({ length: 11 }, (_, k) => ["/h/feat", ...Array.from({ length: k }, (_, i) => `d${i}`)].join("/"));
    const todos = d(dez, { existe: (x) => cadeia.includes(x) }).length;
    if (todos !== 11) p.push(`dez cd relativos numa arvore real deram ${todos} directorios, nao 11 (tecto ${MAX_DIRETORIOS})`);
    tem("o cd -P sem caminho", "cd -P; cd main", "/h/main");
    // #704: o directorio dado pelo ambiente do comando (o `env -C`/`--chdir` e o `sudo -D` nao correm no CI: so a leitura).
    tem("o GIT_WORK_TREE", "GIT_WORK_TREE=/h/main git commit", "/h/main");
    tem("a atribuicao citada do env", `env "GIT_DIR=/h/main/.git" git commit`, "/h/main/.git");
    tem("o --chdir= do env", "env --chdir=/h/main git commit", "/h/main");
    tem("o --chdir do env", "env --chdir /h/main git commit", "/h/main");
    tem("o -D do sudo, depois de uma flag com valor", "sudo -u root -D /h/main git commit", "/h/main");
    tem("o -D colado do sudo", "sudo -n -D/h/main git commit", "/h/main");
    // Os controlos: um `-D` que NAO e do `sudo` (o do `git branch`, depois de um `sudo` com flags), e as formas parecidas.
    for (const cmd of ["GIT_DIR= git commit", "MYGIT_DIR=/h/main git commit", "sudo -u root git branch -D /h/main",
      "sudo -E git branch -D /h/main", "echo --chdirx /h/main"]) {
      if (d(cmd).includes("/h/main")) p.push(`o controlo \`${cmd}\` leu /h/main`);
    }
    tem("a rede contra o cwd (o -C de outro comando)", "git -C /x status; git -C ../main commit", "/h/main");
    eq(JSON.stringify(d(`cd "$(pwd)" && cd ../main`)), JSON.stringify(["/h/feat", "$(pwd)", "/h/main"]), "um relativo contra a base crua nao e caminho");
    const muitos = d(Array.from({ length: 80 }, (_, i) => `cd /x${i}`).join("; ")).length;
    if (muitos !== MAX_DIRETORIOS + 1) p.push(`80 cd absolutos deram ${muitos}, e o tecto para em ${MAX_DIRETORIOS + 1}`);
    eq(diretorios("cd ~", undefined, { home: "/h", cdpath: "" })[0], process.cwd(), "sem cwd, o do processo");
    eq(diretorios("cd ~", "", { home: "/h", cdpath: "" })[0], process.cwd(), "com o cwd vazio, o do processo");
    // FALSO ALARME CONHECIDO (do lado seguro; no #687, com as lacunas): cada `cd ..` escrito junta mais um ancestral,
    // mesmo que a shell volte sempre ao cwd. Fixado aqui para que mudar isto seja uma decisao, e nao um acaso.
    tem("os ancestrais acumulam-se", "cd a && cd .. && cd b && cd ..", "/");
    return p;
  });

  // O TEMPO, pelo hook real e acima do arranque: dez `cd` relativos que existem (deixa) e o tecto com 80 pastas que existem
  // (nega) — com pastas que nao existem, desde a poda, o tecto nunca chegava (o 1.o leitor do PR), abaixo de 1 s.
  for (const [nome, cmd, decisao] of [
    ["dez `cd` relativos encadeados", `${Array.from({ length: 10 }, (_, i) => `cd d${i} 2>/dev/null`).join("; ")}; ${C}`, "allow"],
    ["o tecto dos directorios", `${Array.from({ length: 80 }, (_, i) => `cd <B>/x${i} 2>/dev/null`).join("; ")}; ${C}`, "deny"],
  ]) {
    test(`home: ${nome} decide em menos de 1 s acima do arranque (#680)`, () => comCaixa((B) => {
      let d = join(B, "feat");
      for (let i = 0; i < 10; i++) mkdirSync((d = join(d, `d${i}`)));
      for (let i = 0; i < 80; i++) mkdirSync(join(B, `x${i}`));
      eq(guarda(B, cmd).decisao, decisao, `${nome}: a decisao`);
      const { ms, base } = msAcimaDaBase((c) => guarda(B, c), cmd.replaceAll("<B>", B), { base: C });
      if (ms > 1000) throw new Error(`${ms.toFixed(0)} ms acima do arranque (${base.toFixed(0)} ms)`);
    }));
  }
}
