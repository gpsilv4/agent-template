/**
 * O que um comando PUBLICA: os textos de um `gh` e de um `git tag`/`git commit`, lidos por posicao — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE (#375b): o `commit-msg` so ve uma mensagem de commit, e o `check-textos-publicos.mjs` so ve o
 * que JA esta publicado. Um titulo de PR, um comentario, o corpo de um squash (`gh pr merge --body`, que fica no
 * `main` para sempre, `TP14`) ou as notas de uma release (o corpo da tag anotada: o `commit-msg` nao corre num
 * `git tag`) saiam sem passar por ninguem. Este modulo diz que textos o comando vai publicar; o hook
 * `guard-textos-publicos.mjs` procura neles os nomes da lista.
 *
 * E PURO: recebe o comando, a pasta, a home e um `ler(caminho)`; o hook da-lhe o disco. Nao decide nada sobre nomes.
 *
 * O QUE NAO LE O TEXTO, e por isso fica em `porLer` (o hook NEGA, `TP2`/`TP6`): um valor com uma expansao que nao
 * se resolve sem correr a shell (`"$BODY"`, `"$(gerador)"`); o stdin que nao e um heredoc (um pipe, um `<<<`); um
 * ficheiro que nao se le (ou que nao e um ficheiro regular), ou relativo depois de um `cd` que nao se resolve ou de
 * uma cabeca que muda a pasta (`env -C`, `sudo -D`, #565). A
 * UNICA expansao resolvida e a forma literal `"$(cat <<'X' ... X)"`, lida do PROPRIO valor pela etiqueta: o lexer
 * fecha um `$(` no primeiro `)`, e um `1)` no corpo escondia o resto dele (leitura independente do #375b).
 * As mensagens do `porLer` dizem a origem e o tipo, nunca o valor: o valor pode ter o nome.
 *
 * UM FICHEIRO ESCRITO NO MESMO TEXTO tambem fica em `porLer` (#396): o hook e um `PreToolUse` e le o disco ANTES de o
 * comando correr, logo `cat > f <<'EOF' ... EOF && gh pr create --body-file f` era verificado com o `f` VELHO. Conta
 * uma escrita (uma redireccao de escrita; um argumento de um comando que nao esta em `LEITORES` — salvo o script
 * do template que so le, `node .githooks/commit-msg`, na raiz do repo, `LEITORES_POR_SCRIPT` (#511); tudo debaixo da
 * pasta de destino de um verbo de `COPIAM`) que venha ANTES do comando que le, no MESMO pipeline, numa redireccao dele proprio, dentro
 * de um `$(...)`, ou num texto com um ciclo (ai a ordem nao vale). Uma redireccao para um alvo que nao se resolve
 * conta como escrita do ficheiro. Nao se tenta ler o texto novo: a razao diz para escrever numa chamada e publicar
 * noutra. Limites, ditos: o `git` e o `gh` contam como leitores (um `git checkout -- f` antes passa); um caminho so
 * dentro de codigo inline (`node -e "...f..."`), num argumento com uma expansao (`cp a "$F"`), colado a uma flag
 * curta (`sort -of`, `curl -of`), ou relativo depois de um `cd` que nao se resolve nao se ve; um `&` (fundo) conta
 * como sequencia. E nega a mais, de proposito: um alvo `'$F'` entre plicas conta como expansao (o lexer da o alvo
 * sem aspas), e um `2>"$X"` no proprio comando que publica conta como escrita de tudo (o lexer nao guarda o
 * descritor). A licao (`PreToolUse` que le do disco o que o proprio comando muda) nao cabe no catalogo dos `TP`,
 * cheio: fica aqui.
 *
 * O ALVO EXTERNO (`alvoExterno`): o comando publica noutro repo (`-R`/`-Rx`/`--repo`, um `GH_REPO=` em qualquer comando
 * do texto, um `gh api` fora de `repos/{owner}/{repo}`, um `graphql` com `mutation`, um gist, um `repo create`, um
 * `repo edit <repo>`, um URL no lugar do issue/PR, `git -C`, um `cd`; #399). Num repo DESLIGADO o hook arma na mesma:
 * desligar e para os nomes legitimos do proprio repo privado, e um `gh issue create -R <repo-publico>` corrido de la
 * publicava-os. Um URL do PROPRIO repo tambem arma (falso positivo aceite). Nao se veem: o `gh repo set-default`
 * (guardado no `.git/config`), um `GH_REPO` ja exportado no ambiente de quem corre, o `--hostname`/`GH_HOST`, uma rota
 * deste repo que cria outro (`repos/{owner}/{repo}/generate`, `/forks`), e um `graphql -F query=@f` com o `f` escrito
 * no mesmo comando (a `mutation` decide-se pelo ficheiro velho; o #396 nega-o so com a lista armada).
 *
 * OS IDENTIFICADORES nao se leem (#399; a verificacao e o #404): o nome de um repo (`gh repo create|rename`), de uma
 * label (`gh label create|edit`, `--name`), de uma tag (`git tag`, `gh release create <tag>`) e de um branch
 * (`gh pr create --head`, `git push`). So os textos.
 *
 * AS CABECAS (#565): toda a palavra com o nome base `gh`/`git` le-se, e nao so o verbo — o valor de uma flag de cabeca
 * (`env -u FOO gh`, `sudo -D ~/src/gh gh`) ja nao a esconde. Falsos positivos aceites: um `gh`/`git` que nao corre
 * (`echo gh issue comment --body N`, `man git commit -F f`) le-se como se corresse (so nega com um nome ou um ficheiro
 * que nao se le). Uma cabeca que muda a pasta (`env -C`/`--chdir`, `sudo -D`/`-i`) manda um ficheiro relativo para o
 * "nao li" e arma o externo; um `GH_REPO=` antes do `gh` tambem arma.
 *
 * Um falso positivo que fica, dito: com uma flag de cabeca com valor antes (`sudo -u eu gh ... --body-file f`), o
 * verbo das escritas e o valor (`eu`), que nao e um `LEITOR`, logo o `f` conta como escrito no mesmo comando e nega com
 * essa razao, mesmo limpo (no `main` passava SEM ser lido). E o `sudo -R`/`--chroot` (muda a raiz) nao se le.
 *
 * OS CORPOS OPACOS (#607, PR 2): o texto que um `sh -c`, `eval`, `su -c`, `sg`, `flock -c`, `script -c`, `watch`, `env -S`, um
 * heredoc ou uma here-string a uma shell correm le-se como um comando, RECURSIVAMENTE (`corpos-opacos.mjs` diz que texto e).
 * Falha fechado (`publica` e uma linha no `porLer`): um corpo ilegivel numa posicao de comando com um `gh`/`git` escrito nele
 * (`sh -c "gh ... $X"`) ou que vem do stdin (`| sh`); mais de `MAX_ANINHADOS` niveis ou de `MAX_CORPOS` corpos; ou uma excecao
 * a le-los. Um `eval "$(ssh-agent -s)"` sem `gh`/`git` no corpo deixa, como no `main` (o limite do filtro, #658). Um corpo
 * herda o stdin do wrapper (`sh -c bash <<EOF`). Um `su` arma o externo (a conta `gh` de outro utilizador). O #396 vale nos
 * dois sentidos: as escritas do corpo sobem para o comando (com o caminho resolvido), e o ficheiro que o corpo le conta
 * como escrito se o comando o escreve antes dele (a ordem, o pipeline, o ciclo).
 *
 * O QUE FICA DE FORA, dito: uma invocacao que nao e esta forma (um alias, `ssh`, `source`, um script num ficheiro, `curl` a
 * API; a lista no `corpos-opacos.mjs`), e um `gh`/`git` que so a shell junta (`g''h`, #658) — o hook so analisa um comando
 * com `gh`/`git` a vista. O hook e uma barreira contra o descuido, nao contra quem a queira contornar (`CLAUDE.md`).
 * E o texto que o `gh` le de um editor (`gh pr create` sem `--body`): esse nao esta no comando. Do interruptor (#397),
 * so o `git config` que NOMEIA a chave: `git config --list`/`-l`/`--get-regexp` (que a mostram), o `--rename-section`,
 * e uma escrita do `.git/config` pela shell ou pelo `Edit` ficam de fora.
 */
import { isAbsolute, resolve, sep } from "path";
import { comandos } from "./comandos.mjs";
import { GIT_GLOBAIS_COM_VALOR, nomeDoComando } from "./fronteira-dados.mjs";
// A CABECA de cada comando e o que muda o `node` vivem a parte desde o #580; aqui fica a extracao dos textos.
import { cabeca, defineGhRepo, mudaAPasta, mudaONode, temExpansao } from "./cabeca-comando.mjs";
import { corposOpacos, MAX_ANINHADOS, MAX_CORPOS, stdinDe } from "./corpos-opacos.mjs";

/** As flags de texto e de ficheiro (`-`, ou um caminho) dos subcomandos que publicam, POR GRUPO: a mesma letra muda
 *  de sentido (o `-d` e o `--draft` do `gh pr create`, o `-m` o `--merge` do `gh pr merge`, o `--comment` do `gh pr
 *  review` um modo sem valor — lidos como texto, engoliam a flag seguinte). Um subcomando fora de `subs` nao publica. */
const TEXTO = ["--title", "-t", "--body", "-b", "--notes", "-n", "--subject"];
const FICHEIRO = ["--body-file", "-F", "--notes-file"];
const FECHO = { texto: [...TEXTO, "--comment", "-c"], ficheiro: FICHEIRO };
const GH = {
  issue: { subs: ["create", "edit", "comment", "close", "reopen"] },
  pr: { subs: ["create", "edit", "comment", "review", "merge", "close", "reopen"] },
  release: { subs: ["create", "edit"] },
  // As flags com valor do `repo edit` (#399): sem elas, o `x` de `--add-topic x` passava pelo repo do posicional.
  repo: { subs: ["create", "edit"], flags: { texto: ["--description", "-d", "--homepage", "-h"], ficheiro: [], comValor: ["--add-topic", "--remove-topic", "--default-branch", "--visibility"] } },
  label: { subs: ["create", "edit"], flags: { texto: ["--description", "-d"], ficheiro: [] } },
  // O `gist` publica os FICHEIROS posicionais: o `-f` (o nome no gist) leva valor, e nao e texto a ler.
  gist: { subs: ["create", "edit"], flags: { texto: ["--desc", "-d"], ficheiro: [], comValor: ["--filename", "-f"] }, posicionais: true },
};
/** O `gh api`: `-f k=v` e texto, `-F k=@caminho` le um ficheiro, `--input` tambem. Com `-X GET`, nao publica. */
const API = { campo: ["-f", "--raw-field", "-F", "--field"], ficheiro: ["--input"], comValor: ["-X", "--method", "-H", "--header", "-q", "--jq", "-t", "--template", "--hostname", "-p", "--preview", "--cache"] };
const GIT = { texto: ["-m", "--message"], ficheiro: ["-F", "--file"] };
/** A chave do interruptor por repo (#397, M4): o `git config` dela e do utilizador, nunca do agente. */
const INTERRUPTOR = /^agent-template\.nomesproibidos(?:=|$)/i;
/** O stdin escrito como ficheiro: o mesmo que `-`. Outro `/dev/fd/N` nao se sabe o que e. */
const STDIN = /^(?:\/dev\/stdin|\/dev\/fd\/0|\/proc\/self\/fd\/0)$/;
/** Os comandos que so LEEM os argumentos (#396): fora daqui, um argumento que e o ficheiro lido conta como escrita.
 *  Local e curta de proposito: a `LEITURA` do `fronteira-piso.mjs` tem `sed`/`awk`/`node`, que escrevem. */
const LEITORES = new Set(["cat", "head", "tail", "wc", "grep", "rg", "diff", "cmp", "ls", "stat", "file", "test", "[", "[[",
  "md5", "md5sum", "shasum", "sha256sum", "less", "more", "realpath", "dirname", "basename", "echo", "printf", "gh", "git",
  "cd", "pushd", "popd"]);
/** Um interpretador a correr um script que so LE os argumentos (#511): o `commit-msg` do template, que se corre sobre
 *  a mensagem antes do `git commit -F` dela. Pelo caminho EXATO e so com a pasta em vigor na RAIZ do repo (pelo
 *  caminho real), com o interpretador pelo nome e sem atribuicoes antes: um `node x.mjs F` qualquer pode escrever o `F`, um
 *  `outro/.githooks/commit-msg` pode ser outro script, e um `NODE_OPTIONS=--import` corre outro codigo. A isencao cai se
 *  o mesmo comando escrever em `.githooks/` ou nas libs que ele importa (`.agent/scripts/lib/`), ou num alvo que nao se
 *  resolve, e se QUALQUER comando do texto mudar o `node`: uma atribuicao a `NODE_*`/`PATH` (`X=`, `X+=`, solta ou de
 *  um `export`), um `export`/`declare` desses nomes mesmo sem `=`, ou uma funcao `node` (#536, #545), e o que o muda
 *  sem uma atribuicao a vista (`semAtribuicaoAVista`, #546, em `cabeca-comando.mjs`). Limites ditos: um `.githooks/commit-msg` mudado NOUTRA
 *  chamada (por um `Edit`) nao se ve; nem uma variavel exportada numa chamada anterior que persista (o `CLAUDE_ENV_FILE`
 *  de um hook `SessionStart`); nem as formas raras `getopts o PATH`, `let PATH=`, `((PATH=))`, o `for a PATH in` do zsh
 *  e o `${X=}` com `set -a`; nem um nome posto por uma variavel noutro sitio que nao um argumento (#546). O hook nao e barreira contra quem o queira contornar. Acrescentar so um script que
 *  so leia (e com teste). */
const LEITORES_POR_SCRIPT = { node: [".githooks/commit-msg", "./.githooks/commit-msg"] };
/** Os que copiam PARA uma pasta: ai a pasta do ficheiro lido tambem conta (`cp x /tmp/` escreve `/tmp/x`). */
const COPIAM = new Set(["cp", "mv", "install", "ln", "rsync"]);
/** As redireccoes que escrevem; e os alvos que nao sao ficheiros (um descritor, o `/dev/null`, o `-` que fecha). */
const ESCREVE = new Set([">", ">>", ">|", ">!", "&>", "&>>", "<>", ">&"]);
const NAO_E_FICHEIRO = /^(?:\d+-?|-|\/dev\/null)$/;
const CICLO = new Set(["for", "while", "until", "select"]);
/** O nome base de uma palavra (`/usr/bin/gh` e `gh`), e os dois que publicam (#565). */
const nomeBase = (t) => t.replace(/^.*\//, "");
const GH_OU_GIT = /^(?:gh|git)$/;
/** Um `gh`/`git` escrito num texto (o filtro de entrada do hook, `guard-textos-publicos.mjs`): o ilegivel so nega com ele. */
const GH_OU_GIT_NO_TEXTO = /\b(?:gh|git)\b/;

/**
 * Os pares `[flag, palavra-do-valor]` de `ws` (desde `ini`) para as flags de `nomes`, e os indices que eles e os
 * `comValor` consumiram. Le `--f v`, `--f=v`, `-f v`, `-fv` e um GRUPO curto (`-am msg`, `-aF/tmp/x`, `-dt titulo`):
 * a letra que leva valor fica com o resto da palavra, ou com a palavra seguinte se for a ultima do grupo.
 */
function valores(ws, ini, nomes, comValor = []) {
  const out = [];
  const usados = new Set();
  const curtas = new Set([...nomes, ...comValor].filter((f) => /^-[A-Za-z]$/.test(f)).map((f) => f[1]));
  for (let i = ini; i < ws.length; i++) {
    const t = ws[i].texto;
    if (t === "--") break;
    const longa = [...nomes, ...comValor].find((f) => f.startsWith("--") && (t === f || t.startsWith(`${f}=`)));
    if (longa) {
      usados.add(i);
      const w = t === longa ? ws[++i] : { texto: t.slice(longa.length + 1), cru: ws[i].cru.slice(longa.length + 1) };
      if (w) { usados.add(i); if (nomes.includes(longa)) out.push([longa, w]); }
      continue;
    }
    if (!/^-[A-Za-z]/.test(t)) continue;
    for (let k = 1; k < t.length; k++) {
      if (!curtas.has(t[k])) continue;
      const f = `-${t[k]}`;
      usados.add(i);
      const w = k + 1 < t.length ? { texto: t.slice(k + 1), cru: ws[i].cru.slice(k + 1) } : ws[++i];
      if (w) { usados.add(i); if (nomes.includes(f)) out.push([f, w]); }
      break;
    }
  }
  return { pares: out, usados };
}

/** O corpo da forma literal `"$(cat <<'X' ... X)"`, lido do proprio valor pela etiqueta, ou `null` se nao e essa forma.
 *  `citado`: a etiqueta tem aspas (o corpo nao expande). Com `<<-`, os tabs do inicio saem, como na shell. */
function corpoDeCat(cru) {
  const m = /^"\$\(\s*cat\s+<<(-?)\s*(['"]?)([A-Za-z_]\w*)\2[ \t]*\n([\s\S]*?)\n[ \t]*\3[ \t]*\n?[ \t]*\)"$/.exec(cru);
  if (!m) return null;
  return { corpo: m[1] ? m[4].replace(/^\t+/gm, "") : m[4], citado: m[2] !== "" };
}

/**
 * Os textos que `texto` publica: `{ publica, alvoExterno, interruptor, textos: [{origem, texto}], porLer: [motivo] }`
 * (`interruptor`: um `git config` da chave do interruptor por repo, que o hook nega sempre, #397). `publica` e
 * verdade se ha UM subcomando destes com uma flag de texto (sem isso o hook nem le a lista).
 * @param {string} texto  o comando
 * @param {{ cwd: string|null, home?: string, ler: (caminho: string) => string }} ctx — e, so na recursao dos corpos opacos
 *   (#607 PR 2): a `profundidade`, as `escritasDeFora` (as do comando de fora que correm antes do wrapper), o `aoEscrever`
 *   (as escritas do corpo, e a pasta dele), o `stdinDeFora` (o stdin do wrapper, que o corpo herda) e o `orcamento`; o
 *   `corpos` e o UNICO ponto de injecao, para o teste da falha fechada
 */
export function textosDoComando(texto, { cwd, home, ler, raiz = () => null, real = (p) => p, profundidade = 0, escritasDeFora = [], aoEscrever = () => {}, stdinDeFora = null, corpos = corposOpacos, orcamento = { resta: MAX_CORPOS } }) {
  const cmds = comandos(texto);
  const out = { publica: false, alvoExterno: false, interruptor: false, textos: [], porLer: [] };
  let dir = cwd;
  // #396: o que cada comando pode ESCREVER (`p: null` = um alvo que nao se resolve), e os ficheiros que o hook leu.
  const escritas = [];
  // #511: os argumentos de um script isento (`LEITORES_POR_SCRIPT`), por contar ate se saber que o comando nao o reescreve.
  const isentos = [];
  const lidos = [];
  // O pipeline de cada comando (os de um pipeline correm juntos) e a ordem; num ciclo a ordem nao vale.
  const pipeline = new Map();
  cmds.filter((c) => !c.dentro).forEach((c, k, fora) => pipeline.set(c, k > 0 && c.pipeDe ? pipeline.get(fora[k - 1]) : k));
  // Um ciclo pode vir depois de uma palavra de controlo (`then for`, `{ while`): ve-se nas palavras ate a que corre.
  const emCiclo = cmds.some((c) => { const { i } = cabeca(c.argv); return c.argv.slice(0, i < 0 ? c.argv.length : i + 1).some((w) => CICLO.has(w.texto)); });
  // Um interior (`$(...)`) vem no fim da lista do lexer: a sua ordem e o seu pipeline sao os do comando que o contem.
  const dono = (c) => (c.dentro && c.dono && cmds.includes(c.dono) ? dono(c.dono) : c);
  // #536: um `export NODE_OPTIONS=...`/`PATH=...` (ou uma funcao `node`) em QUALQUER comando do texto muda o `node` dos
  // outros — sem ordem, como o `GH_REPO` (#399): falhar fechado custa pouco. So o prefixo do proprio `node` era visto.
  // A forma `node() { ... }`: o lexer tira o `()`, e fica um comando so `node`, seguido de um que abre com `{`.
  const defineFuncaoNode = (c, k) => c.argv.length === 1 && c.argv[0].texto === "node" && cmds[k + 1]?.argv[0]?.texto === "{";
  const nodeMudado = cmds.some((c, k) => mudaONode(c.argv) || defineFuncaoNode(c, k));
  let mudouDir = false;
  /** As escritas de `cmd`, com a pasta em vigor nesse ponto. Um interior corre onde esta, mas e lido no fim: depois
   *  de um `cd`, o seu caminho relativo nao se sabe. */
  const escreve = (cmd, ws, h) => {
    const base = cmd.dentro && mudouDir ? null : dir;
    for (const r of cmd.redir) {
      if (!ESCREVE.has(r.op) || NAO_E_FICHEIRO.test(r.alvo)) continue;
      escritas.push({ p: temExpansao(r.alvo) ? null : caminho(r.alvo, base), pasta: false, cmd });
    }
    const nome = h < 0 ? "" : ws[h].texto.replace(/^.*\//, "");
    if (h < 0 || LEITORES.has(nome)) return;
    // #567: `=cp`/`=dd` (o EQUALS do zsh) sao o `cp`/`dd`. So para ACRESCENTAR a pasta e o `of=`: o `LEITORES` fica com o
    // nome do `main`, que nunca da um `=cat` como leitor — ler a mais so nega mais.
    const nomeEq = nomeDoComando(ws[h].texto);
    const args = ws.slice(h + 1);
    const contaArgs = () => args.forEach((w, k) => {
      // `dd of=f` e `--x=f` (o valor colado a flag); a PASTA de um verbo de `COPIAM` e o ultimo argumento ou o `-t`.
      const igual = /^--[\w-]+=/.exec(w.texto);
      const t = (nome === "dd" || nomeEq === "dd") && w.texto.startsWith("of=") ? w.texto.slice(3) : igual ? w.texto.slice(igual[0].length) : w.texto;
      if ((/^-/.test(t) && !igual) || !t || temExpansao(w.cru)) return;
      const p = caminho(t, base);
      const destino = k === args.length - 1 || /^(?:-t|--target-directory)$/.test(args[k - 1]?.texto ?? "") || igual?.[0] === "--target-directory=";
      // Um interior depois de um `cd` nao sabe a pasta: conta como escrita de tudo, como uma redireccao que nao se resolve.
      // #607 PR 2: num corpo opaco sem pasta (`su -`, `env -C`), tambem: senao a escrita perdia-se ao subir.
      if (p !== null || cmd.dentro || (profundidade > 0 && base === null)) escritas.push({ p, pasta: (COPIAM.has(nome) || COPIAM.has(nomeEq)) && destino, cmd });
    });
    // #511: o script do template que so LE (`LEITORES_POR_SCRIPT`), e so quando e de facto ELE que corre: o interpretador
    // pelo nome (nao um `./node`), sem atribuicoes antes (um `NODE_OPTIONS=--import` corre outro codigo), e com a pasta
    // em vigor a ser a RAIZ do repo, pelo caminho real — o que ja cobre um `cd` antes (para outra pasta, ou por um
    // symlink) e um `$(...)`, sem regra propria (um controlo do #511 mostrou-o: tirar um `!mudouDir` nao mudava nada). Fica em espera: se o mesmo comando escrever no que
    // o script corre (`.githooks/` e `.agent/scripts/lib/`, #536) ou num alvo por resolver, os argumentos voltam a contar
    // (no fim, `isentos`); com o `node` mudado noutro comando (`nodeMudado`), nem chega a ficar isento.
    // A raiz por ultimo: custa um `git` (preguicosa, no hook), e so se pergunta a um candidato. Sem `base` (um interior
    // depois de um `cd`, ou um `cd` que nao se resolve) nao ha isencao.
    // Sem flags de uma cabeca antes (#546): `env -P./evil node` procura o `node` noutra pasta, `env -C./o` muda de pasta.
    const isento = base !== null && ws[h].texto === nome && cabeca(ws).atribuicoes.length === 0 && !nodeMudado && ws.slice(0, h).every((w) => !/^-/.test(w.texto)) &&
      (LEITORES_POR_SCRIPT[nome]?.includes(ws[h + 1]?.texto ?? "") ?? false) && ((r) => r !== null && real(base) === r)(raiz());
    // O que o script corre: o `.githooks/` e as libs que o `commit-msg` importa de `.agent/scripts/lib/` (#536; a pasta
    // inteira, e nao so as duas de hoje: uma lib nova importada nao reabria o buraco calada).
    if (isento) isentos.push({ contaArgs, protegidos: [`${base}${sep}.githooks`, `${base}${sep}.agent${sep}scripts${sep}lib`] });
    else contaArgs();
  };
  /** Um caminho escrito, resolvido e NORMALIZADO (`/tmp/` e `/tmp/./x` sao `/tmp` e `/tmp/x`): `~`, absoluto, ou
   *  relativo a `base` (`null`: nao se sabe a pasta). */
  const caminho = (t, base) => {
    if ((t === "~" || t.startsWith("~/")) && home) return resolve(home + t.slice(1));
    if (isAbsolute(t)) return resolve(t);
    return base === null ? null : resolve(base, t);
  };
  /** O conteudo de um valor-ficheiro (ou do stdin), ou um motivo para `porLer`. */
  const doFicheiro = (cmd, w, base, origem) => {
    if (w.texto === "-" || STDIN.test(w.texto)) {
      if (cmd.heredoc && (cmd.heredoc.citado || !temExpansao(cmd.heredoc.corpo, true))) return out.textos.push({ origem, texto: cmd.heredoc.corpo });
      return out.porLer.push(`${origem}: o texto vem do stdin${cmd.pipeDe ? " (um pipe)" : ""}, e nao esta no comando`);
    }
    if (temExpansao(w.cru)) return out.porLer.push(`${origem}: o caminho do ficheiro tem uma expansao`);
    const p = caminho(w.texto, base);
    if (p === null) return out.porLer.push(`${origem}: um caminho relativo numa pasta que o hook nao sabe (um \`cd\` que nao se resolve, ou uma cabeca que muda a pasta)`);
    try {
      const texto = ler(p);
      lidos.push({ p, origem, cmd });
      return out.textos.push({ origem, texto });
    } catch {
      return out.porLer.push(`${origem}: nao consegui ler o ficheiro (em falta, ou nao e um ficheiro regular)`);
    }
  };
  /** Um valor-texto: literal, a forma `"$(cat <<'X' ... X)"`, ou um motivo para `porLer`. */
  const doTexto = (w, origem) => {
    if (!temExpansao(w.cru)) return out.textos.push({ origem, texto: w.texto });
    const cat = corpoDeCat(w.cru);
    if (cat && (cat.citado || !temExpansao(cat.corpo, true))) return out.textos.push({ origem, texto: cat.corpo });
    return out.porLer.push(`${origem}: o valor tem uma expansao que so a shell resolve`);
  };

  /** Os comandos cujos corpos opacos se leem no fim (#607 PR 2), com a pasta em vigor em cada um. */
  const pendentes = [];
  /** O que nao se leu num corpo opaco (#607 PR 2): `publica` TAMBEM — so o `porLer` nao chegava, o hook sai antes dele. */
  const naoLido = (motivo) => {
    out.publica = true;
    out.porLer.push(motivo);
  };
  /** Os corpos opacos de `cmd` (#607 PR 2), lidos como comandos com a pasta EM VIGOR nesse comando (`dirAqui`), e juntos a
   *  este resultado. Corre depois do ciclo dos comandos: as escritas de fora ja estao todas, e filtram-se pelas regras do
   *  `antes` (a ordem, o pipeline, o ciclo, um interior) — o 2.o leitor: so o prefixo perdia o ciclo e o pipeline. */
  const lerCorpos = ({ cmd, dirAqui, mudouAqui }) => {
    let lista;
    try {
      lista = corpos(cmd, stdinDeFora);
    } catch {
      return naoLido("um wrapper opaco: nao consegui ler o corpo dele");
    }
    const deFora = [...escritasDeFora, ...escritas.filter((e) => e.cmd === cmd || correAntes(e.cmd, cmd))];
    for (const b of lista) {
      if (b.outroUtilizador) out.alvoExterno = true;
      let { texto: corpo, legivel } = b;
      // A forma longa habitual (`bash -c "$(cat <<'EOF' ... EOF)"`) le-se como o valor de uma flag, e nao e ilegivel.
      const cat = !legivel && b.cru ? corpoDeCat(b.cru) : null;
      if (cat && (cat.citado || !temExpansao(cat.corpo, true))) [corpo, legivel] = [cat.corpo, true];
      // So nega o ilegivel que pode publicar a vista: um `gh`/`git` escrito nele, ou um stdin que nao esta no comando. Um
      // `eval "$(ssh-agent -s)" && git push` passava no `main` e continua (o 1.o leitor); um `$CMD` que so a shell resolve e
      // o limite do filtro de entrada do hook (#658), como no comando de fora.
      if (!legivel && b.emPosicao && (corpo === null || GH_OU_GIT_NO_TEXTO.test(b.cru ?? corpo)))
        naoLido(`${b.origem}: o corpo de um wrapper opaco tem uma expansao, ou vem do stdin, e so a shell o resolve`);
      if (corpo === null) continue;
      if (profundidade + 1 > MAX_ANINHADOS || orcamento.resta-- <= 0) {
        // Uma linha so por analise: 3000 `watch` davam 700 mil linhas no `porLer` antes do corte do resto do argv.
        if (orcamento.avisado) out.publica = true;
        else naoLido(`${b.origem}: wrappers opacos demais (mais de ${MAX_ANINHADOS} niveis, ou de ${MAX_CORPOS} corpos)`);
        orcamento.avisado = true;
        continue;
      }
      // Um interior depois de um `cd` nao sabe a pasta (a regra do `escreve`), nem um `su -` ou uma cabeca que a muda.
      const base = b.mudaPasta || (cmd.dentro && mudouAqui) ? null : dirAqui;
      try {
        const r = textosDoComando(corpo, {
          cwd: base, home, ler, raiz, real, corpos, orcamento, profundidade: profundidade + 1, escritasDeFora: deFora,
          stdinDeFora: stdinDe(cmd) ?? stdinDeFora,
          // As escritas do corpo sobem com o caminho resolvido; sem pasta, por resolver (o 1.o leitor: `p: null` negava
          // todo o `bash -c 'npm run build' && git commit -F f`).
          aoEscrever: (internas, baseInterna) => internas.forEach((e) => escritas.push({ p: baseInterna === null ? null : e.p, pasta: e.pasta, cmd })),
        });
        out.publica ||= r.publica;
        out.alvoExterno ||= r.alvoExterno;
        out.interruptor ||= r.interruptor;
        for (const t of r.textos) out.textos.push({ origem: `${b.origem} › ${t.origem}`, texto: t.texto });
        for (const m of r.porLer) out.porLer.push(`${b.origem} › ${m}`);
      } catch {
        naoLido(`${b.origem}: nao consegui ler o corpo`);
      }
    }
  };

  // Um `GH_REPO=<repo>` em QUALQUER comando do texto (`export GH_REPO=x && gh ...`, um interior) muda o alvo dos `gh`
  // (#399). Sem ordem: um interior vem no fim da lista do lexer, e falhar fechado custa pouco.
  if (cmds.some((c) => defineGhRepo(c.argv))) out.alvoExterno = true;

  for (const cmd of cmds) {
    const ws = cmd.argv;
    const { i: h } = cabeca(ws);
    escreve(cmd, ws, h);
    // #567: com uma cabeca `=sudo`/`=env` (o EQUALS do zsh), o verbo que escreve e o de depois dela (`=sudo cp a sub`:
    // a pasta `sub`). Uma 2.a passagem a partir desse verbo, por UNIAO: so acrescenta escritas, e uma escrita a mais so
    // nega mais (o `LEITORES` e a isencao desta passagem so podem deixar de acrescentar, nunca tirar as da 1.a).
    const { i: hEq } = cabeca(ws, true);
    if (hEq !== h && hEq >= 0) escreve(cmd, ws, hEq);
    pendentes.push({ cmd, dirAqui: dir, mudouAqui: mudouDir });
    // #565: a pasta onde um `gh`/`git` na palavra `k` le os relativos. Uma cabeca que muda a pasta antes dela tira-lha
    // (um relativo vai para o `porLer`) e arma o externo; um `GH_REPO=` antes dela tambem (`sudo -u eu GH_REPO=o/r gh`).
    const baseDe = (k) => {
      const muda = mudaAPasta(ws, k);
      if (muda || ws.slice(0, k).some((w) => /^GH_REPO\+?=/.test(w.texto))) out.alvoExterno = true;
      return muda ? null : dir;
    };
    // #565: TODA a palavra com o nome base `gh`/`git` despacha-se, e nao so o verbo do `cabeca()` — o valor de uma flag de
    // cabeca (`env -u FOO gh`, `sudo -D ~/src/gh gh`, `env -u cd gh`) escondia-o. ANTES do `cd` e do `h < 0`, de
    // proposito. Uma que nao corre (`echo gh issue comment --body N`) le-se como se corresse: so mais estrito.
    // #567: o nome com o EQUALS do zsh (`=gh`, `=git`) tambem despacha — so ACRESCENTA textos (o `cd` abaixo fica no
    // `nomeBase`: o `=cd` e o `/usr/bin/cd`, que nao muda a pasta, e le-lo como `cd` lia o ficheiro noutra pasta).
    for (let k = 0; k < ws.length; k++) if (k !== h && GH_OU_GIT.test(nomeDoComando(ws[k].texto))) despacha(cmd, ws, k, baseDe(k));
    if (h < 0) continue;
    const nome = nomeBase(ws[h].texto);
    // O `cd` muda a pasta dos caminhos relativos que vem a seguir, e o repo: com uma expansao (ou `-`), nao se sabe qual.
    if (nome === "cd" || nome === "pushd") {
      if (cmd.dentro) continue;
      out.alvoExterno = true;
      mudouDir = true;
      const alvo = ws[h + 1];
      dir = !alvo ? home ?? null : temExpansao(alvo.cru) || alvo.texto === "-" ? null : caminho(alvo.texto, dir);
      continue;
    }
    if (GH_OU_GIT.test(nomeDoComando(ws[h].texto))) despacha(cmd, ws, h, baseDe(h));
  }
  /** O ramo do `gh`/`git` para a palavra `h` do comando (#565: chamado para cada palavra com esse nome, e nao so para o
   *  verbo). `dir` e a pasta onde os relativos se leem — `null` quando uma cabeca a muda. */
  function despacha(cmd, ws, h, dir) {
    const nome = nomeDoComando(ws[h].texto);
    if (nome === "gh") {
      let i = h + 1;
      while (i < ws.length && /^-/.test(ws[i].texto)) i += ws[i].texto === "-R" || ws[i].texto === "--repo" ? 2 : 1;
      const grupo = ws[i]?.texto;
      // `-R x`, `-Ro/r` (colado: so com a `/` de um repo, para um `--title "-Refactor x"` nao contar), `--repo x` e
      // `--repo=x` (#399).
      if (ws.slice(h + 1).some((w) => /^(?:-R|--repo(?:=.*)?|-R[^\s/]+\/\S+)$/.test(w.texto))) out.alvoExterno = true;
      if (grupo === "api") {
        const { pares: metodo } = valores(ws, i + 1, ["-X", "--method"]);
        if (metodo.some(([, w]) => /^get$/i.test(w.texto))) return;
        // A rota e o primeiro posicional que nenhuma flag consumiu (#399): `-f body=x repos/...` nao a desloca.
        const consumidos = new Set([...valores(ws, i + 1, API.campo, [...API.comValor, ...API.ficheiro]).usados, ...valores(ws, i + 1, API.ficheiro, [...API.campo, ...API.comValor]).usados]);
        const rota = ws.slice(i + 1).find((w, k) => !consumidos.has(i + 1 + k) && !/^-/.test(w.texto))?.texto.replace(/^\//, "");
        // So `repos/{owner}/{repo}` e "este repo"; um `gists`, um `user/repos` ou um `repos/{owner}/outro` nao (#399).
        if (rota !== undefined && rota !== "graphql" && !/^repos\/\{owner\}\/\{repo\}(?:\/|$)/.test(rota)) out.alvoExterno = true;
        const antes = out.textos.length;
        for (const [f, w] of valores(ws, i + 1, API.campo, API.comValor).pares) {
          out.publica = true;
          const eq = w.texto.indexOf("=");
          const v = { texto: w.texto.slice(eq + 1), cru: w.cru.slice(w.cru.indexOf("=") + 1) };
          const origem = `gh api ${f} ${w.texto.slice(0, eq)}`;
          if ((f === "-F" || f === "--field") && v.texto.startsWith("@")) doFicheiro(cmd, { texto: v.texto.slice(1), cru: v.cru.replace(/^(["']?)@/, "$1") }, dir, origem);
          else doTexto(v, origem);
        }
        for (const [f, w] of valores(ws, i + 1, API.ficheiro, API.comValor).pares) { out.publica = true; doFicheiro(cmd, w, dir, `gh api ${f}`); }
        // O `graphql` so e externo com uma `mutation` (#399): uma consulta que le o proprio repo nao publica nada
        // noutro sitio. Uma `query` que nao se le (vai para o `porLer`, e nao para os textos), ou um corpo sem ela
        // (`--input`), conta como externo (falha fechado).
        if (rota === "graphql") {
          const consultas = out.textos.slice(antes).filter((t) => / query$/.test(t.origem));
          if (!consultas.length || consultas.some((t) => /\bmutation\b/.test(t.texto))) out.alvoExterno = true;
        }
        return;
      }
      // So as chaves PROPRIAS: um `gh constructor` dava a funcao do prototipo, o `def.subs.includes` lancava, e o `catch`
      // do hook deixava passar o comando inteiro (leitura do diff do #565; ja era assim antes).
      const def = Object.hasOwn(GH, grupo ?? "") ? GH[grupo] : undefined;
      if (!def) return;
      // O subcomando: a primeira palavra que nao e flag depois do grupo (o cobra aceita `gh issue -R o/r close`).
      let j = i + 1;
      while (j < ws.length && /^-/.test(ws[j].texto)) j += ws[j].texto === "-R" || ws[j].texto === "--repo" ? 2 : 1;
      const sub = ws[j]?.texto;
      if (!def.subs.includes(sub)) return;
      const flags = def.flags ?? (/^(?:close|reopen)$/.test(sub) ? FECHO : { texto: TEXTO, ficheiro: FICHEIRO });
      const origem = (f) => `gh ${grupo} ${sub} ${f}`;
      const t = valores(ws, j + 1, flags.texto, [...flags.ficheiro, ...(flags.comValor ?? []), "-R", "--repo"]);
      const fi = valores(ws, j + 1, flags.ficheiro, [...flags.texto, ...(flags.comValor ?? []), "-R", "--repo"]);
      for (const [f, w] of t.pares) { out.publica = true; doTexto(w, origem(f)); }
      for (const [f, w] of fi.pares) { out.publica = true; doFicheiro(cmd, w, dir, origem(f)); }
      // Os posicionais que nenhuma flag consumiu: o repo de `gh repo edit dono/outro`, ou o URL de outro repo (#399).
      // Limite: as flags com valor dos grupos (`--label`, `--assignee`, `--milestone`, `-B`/`-H`, `-r`) nao estao nos
      // `comValor`, logo o valor delas conta como posicional — so pesa se comecar por `https://`, o que e raro.
      const posicionais = ws.slice(j + 1).filter((w, k) => !t.usados.has(j + 1 + k) && !fi.usados.has(j + 1 + k) && !/^-./.test(w.texto));
      // Um gist nao e o repo, e um `repo create` faz um repo novo.
      if (grupo === "gist" || (grupo === "repo" && sub === "create")) out.alvoExterno = true;
      if (grupo === "repo" && sub === "edit" && posicionais.length) out.alvoExterno = true;
      // Um URL conta mesmo quando aponta para este repo: comparar com o `remote` custava um `git` por comando, e o
      // `gh` pode nem usar esse `remote` (`gh repo set-default`). Um falso positivo aceite (#399).
      if (posicionais.some((w) => /^https?:\/\//.test(w.texto))) out.alvoExterno = true;
      if (def.posicionais) {
        for (let k = j + 1; k < ws.length; k++) {
          if (t.usados.has(k) || fi.usados.has(k) || /^-./.test(ws[k].texto)) continue;
          out.publica = true;
          doFicheiro(cmd, ws[k], dir, `gh ${grupo} ${sub} (ficheiro)`);
        }
      }
      return;
    }
    if (nome === "git") {
      let i = h + 1;
      let base = dir;
      while (i < ws.length && /^-/.test(ws[i].texto)) {
        const opt = ws[i].texto;
        if (opt === "-C" || opt === "--git-dir" || opt === "--work-tree" || /^--(?:git-dir|work-tree)=/.test(opt)) out.alvoExterno = true;
        if (opt === "-C") base = !ws[i + 1] || temExpansao(ws[i + 1].cru) ? null : caminho(ws[i + 1].texto, base);
        i += GIT_GLOBAIS_COM_VALOR.includes(opt) ? 2 : 1;
      }
      const sub = ws[i]?.texto;
      // O interruptor (#397, M4): ler ou escrever a chave, por qualquer forma de `git config`, nega antes de o resto.
      if (sub === "config" && ws.slice(i + 1).some((w) => INTERRUPTOR.test(w.texto))) out.interruptor = true;
      if (sub !== "tag" && sub !== "commit") return;
      const comValor = sub === "tag" ? ["-u", "--local-user"] : ["-C", "-c", "--author", "--date", "--fixup", "--squash"];
      for (const [f, w] of valores(ws, i + 1, GIT.texto, [...GIT.ficheiro, ...comValor]).pares) { out.publica = true; doTexto(w, `git ${sub} ${f}`); }
      for (const [f, w] of valores(ws, i + 1, GIT.ficheiro, [...GIT.texto, ...comValor]).pares) { out.publica = true; doFicheiro(cmd, w, base, `git ${sub} ${f}`); }
    }
  }
  // #511: um comando que escreve no que o script isento corre (`protegidos`: o `.githooks/` e as libs que ele importa,
  // #536), ou num alvo que nao se resolve, pode ter trocado o que corre: os argumentos dos isentos voltam a contar como
  // escrita. Quatro formas: o alvo por resolver; a propria pasta (`cp -r d .githooks`); dentro dela; e a pasta de uma
  // copia que a CONTEM (`cp -r outro/.githooks .`) — com o separador, senao `<raiz>/.git` tambem a continha. As tres
  // ultimas tem cada uma o seu caso (#536). A primeira faz duas coisas (#545): guarda o `toca` de um `null` (sem ela, o
  // `startsWith` lancava, e o hook deixava passar — o caso da escrita ANTES da leitura fica vermelho); e e a UNICA que
  // nega uma escrita por resolver DEPOIS da leitura, que o `mesmo` de baixo nao ve (a ordem). Essa ja nao mudou o que o
  // `node` correu: e um aviso a mais, de proposito (falhar fechado), e tem o seu caso.
  // A pasta na forma das escritas (a `base` do isento, que e a raiz), e nao a do `git`, que vem resolvida.
  // #607 PR 2: os corpos opacos, ANTES dos isentos (um corpo que escreve tira a isencao) e depois de todas as escritas de
  // fora — que contam pelas mesmas regras do `antes` dos `lidos` (a ordem, o pipeline, o ciclo, um interior).
  const ordem = (c) => cmds.indexOf(dono(c));
  const correAntes = (a, b) => a.dentro || emCiclo || ordem(a) < ordem(b) || pipeline.get(dono(a)) === pipeline.get(dono(b));
  for (const p of pendentes) lerCorpos(p);
  for (const { contaArgs, protegidos } of isentos) {
    const toca = (e, d) => e.p === d || e.p.startsWith(d + sep) || (e.pasta && d.startsWith(e.p + sep));
    if (escritas.some((e) => e.p === null || protegidos.some((d) => toca(e, d)))) contaArgs();
  }
  for (const l of lidos) {
    const antes = (e) => e.cmd.dentro || emCiclo || ordem(e.cmd) < ordem(l.cmd) || pipeline.get(dono(e.cmd)) === pipeline.get(dono(l.cmd));
    // Numa PASTA de copia (`cp -r d /tmp`), tudo o que esta debaixo dela conta.
    const mesmo = (e) => e.p === null || e.p === l.p || (e.pasta && l.p.startsWith(e.p.endsWith(sep) ? e.p : e.p + sep));
    // #607 PR 2: num corpo opaco, tambem o que o comando de fora escreveu antes do wrapper.
    if (escritas.some((e) => antes(e) && mesmo(e)) || escritasDeFora.some(mesmo))
      out.porLer.push(`${l.origem}: o ficheiro e escrito neste mesmo comando, e o hook le-o ANTES de o comando correr — escrever o ficheiro numa chamada e publicar noutra`);
  }
  if (escritas.length) aoEscrever(escritas, cwd);
  return out;
}
