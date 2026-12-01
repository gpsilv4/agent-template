/**
 * Testes do hook `guard-textos-publicos`: o CORPO de um wrapper opaco (#607, PR 2) — {{PROJECT_NAME}}
 *
 * O que se afirma: o texto que um `sh -c`, `eval`, `su -c`, `sg`, `flock -c`, `script -c`, `watch`, `env -S`, um heredoc ou
 * uma here-string a uma shell correm le-se como um comando (no `main` em `b71550a` davam `publica: false` e o nome saia —
 * todas salvo o `eval gh ...` e o `watch -n 1 gh ...` SEM aspas, que o despacho do #565 ja lia: ficam como controlo de que
 * continuam). Cada forma que nega PELO NOME tem o controlo sem o nome a deixar: prova que e o nome que nega, e nao o "nao
 * li" (`TP1`). As que negam por nao se ler tem o controlo sem lista a deixar. Os limites ditos (`DEIXA_ABERTO`) deixam: se
 * um dia negarem, o caso sai daqui e passa para os que negam.
 *
 * NAO e um entry point. O `test-hooks.mjs` descobre-o e chama `registar()`.
 */
import { join } from "path";
import { pathToFileURL } from "url";
import { comandos } from "../lib/comandos.mjs";
import { corposOpacos, leShell, MAX_ANINHADOS } from "../lib/corpos-opacos.mjs";
import { inlineDe } from "../lib/posicao.mjs";
import { textosDoComando } from "../lib/textos-publicos.mjs";
import { afirma, corre, DEIXA, ESCRITO, NEGA } from "./tests-textos-publicos.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-textos-publicos-corpos.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const NOME = "projeto-secreto";
const LIMPO = "texto-limpo";
// O "nao li" (e nao o nome: o `NEGA` exige "o nome da linha 2"). A razao vem do corpo ilegivel, do tecto, ou de um valor
// com expansao DENTRO de um corpo legivel (`sh -c '... "$X"'`), que sobe com a origem prefixada.
const NAO_LEU = { decisao: "deny", inclui: ["Nao consegui ler o texto"] };
const SEM_LISTA = { decisao: "allow", aviso: "nao ha lista" };
const DESL = { desligado: true };
const GH = (t = NOME) => `gh issue comment 1 --body ${t}`;
/** `n` niveis de `sh -c '...'`, com as plicas escapadas como a shell as quer. */
const aninhado = (n, t = NOME) => {
  let x = GH(t);
  for (let i = 0; i < n; i++) x = `sh -c '${x.replaceAll("'", "'\\''")}'`;
  return x;
};

/** As formas legiveis: cada uma, com o nome, nega pelo nome; sem ele, deixa. `t` e o texto do corpo. */
const LEGIVEIS = [
  (t) => `sh -c '${GH(t)}'`, (t) => `bash -c "gh pr create --title x --body '${t}'"`, (t) => `bash -lc '${GH(t)}'`,
  (t) => `zsh -c 'git commit -m ${t}'`, (t) => `/bin/sh -c '${GH(t)}'`, (t) => `=zsh -c '${GH(t)}'`, (t) => `sudo sh -c '${GH(t)}'`,
  (t) => `env -i sh -c '${GH(t)}'`, (t) => `$SHELL -c '${GH(t)}'`, (t) => `$(command -v bash) -c '${GH(t)}'`,
  // As opcoes com valor da shell (a auditoria: o `pipefail` era lido como o corpo).
  (t) => `bash -euo pipefail -c '${GH(t)}'`, (t) => `bash +x -c '${GH(t)}'`, (t) => `zsh -o pipefail -c 'git commit -m ${t}'`,
  (t) => `bash --rcfile x -c '${GH(t)}'`, (t) => `bash -c -l '${GH(t)}'`,
  (t) => `eval "${GH(t)}"`, (t) => `eval ${GH(t)}`,
  (t) => `su -c '${GH(t)}'`, (t) => `su -s /bin/sh eu -c '${GH(t)}'`, (t) => `runuser -u eu -- sh -c '${GH(t)}'`,
  (t) => `sg staff -c '${GH(t)}'`, (t) => `sg staff '${GH(t)}'`, (t) => `flock /tmp/l -c '${GH(t)}'`, (t) => `flock /tmp/l --command='${GH(t)}'`,
  (t) => `script -q -c '${GH(t)}' /dev/null`, (t) => `watch -n 1 '${GH(t)}'`, (t) => `watch -n 1 ${GH(t)}`,
  (t) => `env -S '${GH(t)}'`, (t) => `env -iS '${GH(t)}'`, (t) => `env --split-string='${GH(t)}'`,
  (t) => `bash <<'EOF'\n${GH(t)}\nEOF`, (t) => `bash <<< '${GH(t)}'`, (t) => `bash /dev/stdin <<'EOF'\n${GH(t)}\nEOF`,
  (t) => `bash -s <<'EOF'\n${GH(t)}\nEOF`, (t) => `sg staff <<'EOF'\n${GH(t)}\nEOF`, (t) => `script -q /dev/null <<'EOF'\n${GH(t)}\nEOF`,
  (t) => `find . -exec sh -c '${GH(t)}' \\;`, (t) => `find . -exec $SHELL -c '${GH(t)}' \\;`, (t) => `flock /tmp/l $SHELL -c '${GH(t)}'`,
  (t) => `xargs sh -c '${GH(t)}'`, (t) => `bash -c "$(cat <<'EOF'\n${GH(t)}\nEOF\n)"`,
  (t) => `sh -c "bash -c '${GH(t)}'"`, (t) => aninhado(MAX_ANINHADOS, t),
  // Os dois leitores do PR: o stdin herdado, o `sudo -s`/`-i` e o `doas -s`, o `fish --command`/`-C`, o `--emulate` do zsh,
  // as longas do `env` por prefixo, o `su eu -- -c`, e um `eval` fora de posicao que nao esconde o `sh` a seguir.
  (t) => `sh -c bash <<'EOF'\n${GH(t)}\nEOF`, (t) => `eval bash <<'EOF'\n${GH(t)}\nEOF`, (t) => `su -c bash <<'EOF'\n${GH(t)}\nEOF`,
  (t) => `sudo -s <<'EOF'\n${GH(t)}\nEOF`, (t) => `sudo -u eu -i <<'EOF'\n${GH(t)}\nEOF`, (t) => `doas -s <<'EOF'\n${GH(t)}\nEOF`,
  (t) => `fish --command='${GH(t)}'`, (t) => `fish --command '${GH(t)}'`, (t) => `fish -C '${GH(t)}'`,
  (t) => `zsh --emulate sh <<'EOF'\n${GH(t)}\nEOF`, (t) => `env --split '${GH(t)}'`, (t) => `su eu -- -c '${GH(t)}'`,
  (t) => `find . -name eval -exec sh -c '${GH(t)}' \\;`, (t) => `fish --init-command '${GH(t)}'`, (t) => `sudo --shell <<'EOF'\n${GH(t)}\nEOF`,
  (t) => `sudo --user eu -s <<'EOF'\n${GH(t)}\nEOF`, (t) => `env --unset X --split-string='${GH(t)}'`,
];

/** As que nao se leem: negam com ou sem nome, e deixam sem lista. */
const ILEGIVEIS = [
  `sh -c "gh issue comment 1 --body $X"`, `echo '${GH(LIMPO)}' | sh`, `printf '${GH(LIMPO)}' | sh -c bash`, `echo '${GH(LIMPO)}' | sudo -i`,
  `git status; env -S"gh issue comment 1 --body $X"`, `find . -name eval -exec sh -c "gh issue comment 1 --body $X" \\;`,
  `sg staff -c "gh issue comment 1 --body '$X'"`, `flock /tmp/l -c "gh issue comment 1 --body '$X'"`,
  `script -q -c "gh issue comment 1 --body '$X'" /dev/null`, `sh -c 'gh issue comment 1 --body "$X"'`,
  `watch -n 1 "gh issue comment 1 --body '$X'"`,
  `bash <<EOF\n${GH("$X")}\nEOF`, `bash <<< "gh issue comment 1 --body $X"`,
  aninhado(MAX_ANINHADOS + 1, LIMPO), "eval ".repeat(100) + GH(LIMPO),
];

/** Os falsos positivos que a auditoria mediu (o stdin e o ilegivel so nas posicoes de comando): deixam. */
const NAO_CORREM = [
  `git ls-files | grep sh`, `git log | grep su`, `git ls-files | grep script`, `git ls-files | grep -n sg src`, `git grep eval "$PAT"`,
  `git log | $PAGER`, `git log --grep ${NOME} | grep sh`,
  // Um corpo ilegivel SEM `gh`/`git` escrito nele deixa, como no `main` (o 1.o leitor: o `eval "$(ssh-agent -s)"` e comum).
  `eval "$(ssh-agent -s)" && git push`, `eval "$(brew shellenv)"; git status`, `sh -c "$CMD"; git status`, `git status; eval "$X"`,
  // O `runuser -u eu -- cmd` corre o `cmd` sem shell: o heredoc e do `cat`, e nao se le como comando.
  `runuser -u eu -- cat <<'EOF'\n${GH()}\nEOF`,
  // Um `sudo -s` COM comando corre-o (o comando le-se a vista): o stdin do pipe e do `grep`, e nao de uma shell.
  `git log | sudo -s grep x`,
];

/** Os limites ditos (`corpos-opacos.mjs`, `textos-publicos.mjs`): com o nome, DEIXAM. */
const DEIXA_ABERTO = [
  `ssh h '${GH()}'`, `bash pub.sh`, `source pub.sh`, `trap '${GH()}' EXIT`, `bash <(echo '${GH()}')`,
  `git -c alias.x='!${GH()}' x`, `gh alias set --shell x '${GH()}'`, `node -e "require('child_process').execSync('${GH()}')"`,
  `base64 -d <<< Z2ggaXNzdWU= | sh`, `g''h issue comment 1 --body ${NOME}`,
];

export function registar({ test }) {
  test("textos-publicos: o corpo de um wrapper opaco le-se — com o nome nega, sem ele deixa (#607 PR 2)", () => {
    const falhas = [];
    for (const f of LEGIVEIS) {
      for (const [t, esperado] of [[NOME, NEGA], [LIMPO, DEIXA]]) {
        try {
          afirma(corre(f(t)), esperado);
        } catch (e) {
          falhas.push(`${JSON.stringify(f(t))}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    }
    if (falhas.length) throw new Error(falhas.join("\n"));
  });
  test("textos-publicos: um corpo que nao se le nega com lista, e deixa sem ela (#607 PR 2)", () => {
    const falhas = [];
    for (const c of ILEGIVEIS) {
      for (const [opcoes, esperado] of [[{}, NAO_LEU], [{ lista: null }, SEM_LISTA]]) {
        try {
          afirma(corre(c, opcoes), esperado);
        } catch (e) {
          falhas.push(`${JSON.stringify(c.slice(0, 80))} ${opcoes.lista === null ? "sem lista" : "com lista"}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    }
    if (falhas.length) throw new Error(falhas.join("\n"));
  });
  test("textos-publicos: um sh/su/script/sg/eval que nao corre (grep sh, git grep eval) nao nega (#607 PR 2, a auditoria)", () => {
    for (const c of NAO_CORREM) afirma(corre(c), DEIXA);
  });
  test("textos-publicos: os limites ditos dos corpos opacos continuam a deixar (#607 PR 2)", () => {
    for (const c of DEIXA_ABERTO) afirma(corre(c, { ficheiros: { "pub.sh": `${GH()}\n` } }), DEIXA);
  });
  // O #396 nos dois sentidos: o corpo que escreve, e o comando de fora que escreveu antes do corpo ler.
  test("textos-publicos: um ficheiro escrito dentro ou fora do corpo, e lido do outro lado, nega (#607 PR 2, #396)", () => {
    const f = { ficheiros: { "pr.md": "texto limpo\n" } };
    afirma(corre(`sh -c 'printf x > pr.md' && gh pr create --title t --body-file pr.md`, f), ESCRITO);
    afirma(corre(`printf x > pr.md; sh -c 'gh pr create --title t --body-file pr.md'`, f), ESCRITO);
    // CONTROLO: o corpo que nao escreve, e o corpo que le sem ninguem escrever antes.
    afirma(corre(`sh -c 'true' && gh pr create --title t --body-file pr.md`, f), DEIXA);
    afirma(corre(`sh -c 'gh pr create --title t --body-file pr.md'`, f), DEIXA);
    afirma(corre(`sh -c 'gh pr create --title t --body-file pr.md'`, { ficheiros: { "pr.md": `${NOME}\n` } }), NEGA);
    // O 2.o leitor: num ciclo, a escrita DEPOIS do corpo tambem conta (a ordem nao vale).
    afirma(corre(`for i in 1 2; do sh -c 'gh pr create --title t --body-file pr.md'; printf x > pr.md; done`, f), ESCRITO);
    // Um corpo SEM pasta (uma cabeca que a muda) que escreve um relativo como ARGUMENTO (`cp a pr.md`; uma redireccao ja
    // dava "por resolver"): nao se sabe qual, conta como escrita de tudo — sem isto, perdia-se ao subir (a varredura).
    afirma(corre(`env -C /o sh -c 'cp a pr.md' && gh pr create --title t --body-file pr.md`, f), ESCRITO);
    // CONTROLO dos dois leitores: um corpo que escreve OUTRO ficheiro (com o caminho resolvido) nao nega o que se le.
    afirma(corre(`sh -c 'mkdir -p out' && gh pr create --title t --body-file pr.md`, f), DEIXA);
    afirma(corre(`bash -c 'npm run build' && gh pr create --title t --body-file pr.md`, f), DEIXA);
  });
  test("textos-publicos: o interruptor dentro de um corpo opaco nega, com ou sem lista (#607 PR 2, #397)", () => {
    for (const opcoes of [{}, { lista: null }])
      afirma(corre(`sh -c 'git config agent-template.nomesproibidos desligado'`, opcoes), { decisao: "deny", inclui: ["interruptor dos nomes proibidos"] });
  });
  test("textos-publicos: num repo DESLIGADO, um su ou um cd dentro do corpo armam a lista; um sh -c nao (#607 PR 2)", () => {
    for (const c of [`su eu -c '${GH()}'`, `runuser -u eu -- ${GH()}`, `sh -c 'cd /tmp && ${GH()}'`]) afirma(corre(c, DESL), NEGA);
    afirma(corre(`sh -c '${GH()}'`, DESL), { decisao: "allow", aviso: "DESLIGADA neste repo" });
  });

  // --- Unidade -------------------------------------------------------------------------------------------------
  const um = (c) => comandos(c)[0];
  test("corpos-opacos: as opcoes da shell (com valor, com +, --, -s, /dev/stdin)", () => {
    const casos = [
      ["-c x", { corpo: "x", stdin: false }], ["-euo pipefail -c x", { corpo: "x", stdin: false }], ["+x -c x", { corpo: "x", stdin: false }],
      ["-o a -O b -c x", { corpo: "x", stdin: false }], ["--rcfile r -c x", { corpo: "x", stdin: false }], ["-c -l x", { corpo: "x", stdin: false }],
      ["-c -- x", { corpo: "x", stdin: false }], ["", { corpo: null, stdin: true }], ["-s a b", { corpo: null, stdin: true }],
      ["/dev/stdin", { corpo: null, stdin: true }], ["x.sh", { corpo: null, stdin: false }], ["-e x.sh", { corpo: null, stdin: false }],
      // O `--`/`-` fecham as opcoes (o par que sobrevivia), o `--emulate` leva valor, e o `--command` do fish e um `-c`.
      ["-", { corpo: null, stdin: true }], ["-c -- -x", { corpo: "-x", stdin: false }], ["--emulate sh", { corpo: null, stdin: true }],
      ["--command=x", { corpo: "x", stdin: false }, "fish"], ["--command x", { corpo: "x", stdin: false }, "fish"],
    ];
    for (const [args, esperado, nome = "sh"] of casos) {
      const s = leShell(args ? um(`${nome} ${args}`).argv.slice(1) : [], nome);
      const obtido = { corpo: s.corpo?.texto ?? null, stdin: s.stdin };
      if (JSON.stringify(obtido) !== JSON.stringify(esperado)) throw new Error(`sh ${args}: ${JSON.stringify(obtido)}, esperado ${JSON.stringify(esperado)}`);
    }
  });
  test("corpos-opacos: cada wrapper da o seu corpo, e o su de login muda a pasta", () => {
    const casos = [
      [`sh -c 'a b'`, ["a b"]], [`eval a "b c"`, ["a b c"]], [`eval eval x`, ["eval x"]], [`su - eu -c 'a'`, ["a", null]],
      [`sg - staff -c a`, ["a"]], [`flock -w 5 /tmp/l -c a`, ["a"]], [`watch -d -n1 a b`, ["a b"]], [`env -u X -S 'a b'`, ["a b"]],
      [`echo sh -c a`, ["a"]], [`ls`, []],
      // O resto do argv (`eval`, `watch`) fora de uma posicao le-se UMA vez: o 2.o ja esta no corpo do 1.o.
      [`echo eval a eval b`, ["a eval b"]], [`echo watch a watch b`, ["a watch b"]],
    ];
    for (const [c, esperado] of casos) {
      const obtido = corposOpacos(um(c)).map((b) => b.texto);
      if (JSON.stringify(obtido) !== JSON.stringify(esperado)) throw new Error(`${c}: ${JSON.stringify(obtido)}, esperado ${JSON.stringify(esperado)}`);
    }
    const su = corposOpacos(um(`su - eu -c 'a'`))[0];
    if (!su.mudaPasta || !su.outroUtilizador) throw new Error(`su - : ${JSON.stringify(su)}`);
    if (corposOpacos(um(`su eu -c 'a'`))[0].mudaPasta) throw new Error("su sem login nao muda a pasta");
    for (const c of [`su -l eu -c 'a'`, `su --login eu -c 'a'`, `su --log eu -c 'a'`])
      if (!corposOpacos(um(c))[0].mudaPasta) throw new Error(`${c}: e de login, muda a pasta`);
    if (corposOpacos(um(`echo sh -c a`))[0].emPosicao) throw new Error("o sh de um echo nao e uma posicao de comando");
  });
  // A fronteira le o `su` pelo `lerCom` (`posicao.mjs`), os textos publicos pelo `corpoDe`: as duas leituras nao divergem.
  test("corpos-opacos: todo o su de que se extrai um corpo, a fronteira da como shell (as duas leituras do su)", () => {
    for (const c of [`su -c a`, `su eu -c a`, `su -lc a`, `su -ca`, `su --command=a`, `su --command a`, `su --com a`, `su -s /bin/sh eu -c a`,
      `su --session-command=a`, `runuser -u eu -c a`, `su - eu -c a`]) {
      const cmd = um(c);
      if (!corposOpacos(cmd).some((b) => b.texto === "a")) throw new Error(`${c}: o corpoDe nao o le`);
      if (inlineDe(cmd) !== "shell") throw new Error(`${c}: a fronteira da ${inlineDe(cmd)}, e nao shell`);
    }
  });
  test("textos-publicos: uma excecao a ler os corpos falha fechada, e o gh a vista continua lido (#607 PR 2)", () => {
    const r = textosDoComando(`${GH()}; sh -c x`, { cwd: "/tmp", home: "/tmp", ler: () => "", corpos: () => { throw new Error("x"); } });
    if (!r.publica || !r.porLer.length || !r.textos.some((t) => t.texto.includes(NOME))) throw new Error(JSON.stringify(r));
  });
  test("textos-publicos: os corpos opacos tem tecto de custo — 100 eval negam, 200 corpos e 4000 palavras leem-se depressa (#607 PR 2)", () => {
    const ctx = { cwd: "/tmp", home: "/tmp", ler: () => "" };
    const t0 = performance.now();
    const fundo = textosDoComando("eval ".repeat(100) + GH(), ctx);
    const largo = textosDoComando(Array.from({ length: 200 }, (_, i) => `sh -c 'gh issue comment ${i} --body ok'`).join("; "), ctx);
    const longo = textosDoComando(`eval ${GH()} ${Array.from({ length: 4000 }, (_, i) => `w${i}`).join(" ")}`, ctx);
    // O `watch` repetido (os leitores: 3000 davam 230 s) e os que leem as opcoes em qualquer posicao (`script`, `su`).
    for (const c of ["echo " + "watch ".repeat(4000) + "git status", "watch ".repeat(4000) + GH(), "script ".repeat(4000) + GH(), "su ".repeat(2000) + GH()])
      textosDoComando(c, ctx);
    const ms = performance.now() - t0;
    if (!fundo.publica || !fundo.porLer.length) throw new Error(`100 eval: ${JSON.stringify(fundo).slice(0, 200)}`);
    // O orcamento (`MAX_CORPOS`): 300 corpos limpos, a um nivel so, passam dele — e falha fechado.
    const demais = textosDoComando(Array.from({ length: 300 }, () => `sh -c 'true'`).join("; "), ctx);
    // Uma linha so no `porLer`, por mais que se passe do tecto (3000 `watch` davam 700 mil).
    if (!demais.publica || demais.porLer.length !== 1) throw new Error(`300 corpos: ${JSON.stringify(demais).slice(0, 200)}`);
    if (largo.textos.length !== 200 || !longo.textos.length) throw new Error(`largura: ${largo.textos.length}, ${longo.textos.length}`);
    // Medido: ~50 ms juntos numa maquina livre. O tecto e 10x, para a suite nao ficar vermelha com a maquina carregada.
    if (ms > 2000) throw new Error(`demorou ${ms.toFixed(0)} ms`);
  });
  test("textos-publicos: um corpo relativo depois de um su de login, ou de uma cabeca que muda a pasta, nao se le (#607 PR 2)", () => {
    for (const c of [`su - eu -c 'gh pr create --title t --body-file f'`, `env -C /o sh -c 'gh pr create --title t --body-file f'`]) {
      const r = textosDoComando(c, { cwd: join("/tmp"), home: "/tmp", ler: () => "texto limpo" });
      if (!r.porLer.length) throw new Error(`${c}: ${JSON.stringify(r)}`);
    }
  });
}
