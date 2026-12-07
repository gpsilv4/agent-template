/**
 * O texto que um wrapper OPACO corre numa shell: o corpo de um `sh -c`, de um `eval`, de um `su -c`... — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE (#607, PR 2): o `textosDoComando` (`textos-publicos.mjs`) so despachava uma palavra chamada `gh`/`git`, e o
 * corpo de um `-c` e uma palavra so (`gh issue comment 1 --body N`) que nao se chama assim. `sh -c '...'`, `eval "..."`,
 * `su -c`, `sg`, `flock -c`, `script -c`, `watch`, `env -S`, `sudo -s`, o heredoc e a here-string dados a uma shell publicavam
 * sem verificacao (medido no `main` em `b71550a`: `publica: false`). Isto diz QUE TEXTO cada um corre; o `textosDoComando`
 * le-o como um comando, recursivamente.
 *
 * DUAS REGRAS DE ALCANCE (a auditoria da Fase 0):
 *  - um corpo LEGIVEL le-se em QUALQUER palavra, como o despacho do #565: so acrescenta textos (um `echo sh -c '...'` le-se
 *    como se corresse — nega a mais, e so com um nome da lista);
 *  - o ILEGIVEL e o STDIN so contam nas POSICOES DE COMANDO (`emPosicao`: o verbo, depois de um `{`, do `-exec`, de um
 *    executor — o `posicoes` de `posicao.mjs`). Senao `git ls-files | grep sh`, `grep -n sg src` e `git grep eval "$PAT"`
 *    negavam (o precedente do `grep -rn watch` no PR 1b).
 *
 * O STDIN HERDADO (o 1.o leitor): um corpo corre com o stdin do wrapper — `sh -c bash <<EOF`, `eval bash <<EOF`. O
 * `textosDoComando` passa-o a recursao (`fora`), e um comando do corpo sem stdin proprio usa-o.
 *
 * O RESTO DO ARGV (`eval`, `watch`): o corpo deles sao TODAS as palavras seguintes. Numa posicao de comando, a leitura do
 * comando para ai (as palavras seguintes estao no corpo, e a recursao le-as); fora dela, le-se o corpo UMA vez e as
 * palavras seguintes continuam a ser vistas (`find . -name eval -exec sh -c ...`: o `sh` esta numa posicao). Sem isto,
 * `eval eval ... gh` e `echo watch watch ... git` multiplicavam as leituras (medido: 230 s e o heap esgotado).
 *
 * AS OPCOES (`leShell`, `leEleva`, `valorDoEnvS`): as que levam valor consomem a palavra seguinte (`bash -euo pipefail -c`,
 * `zsh --emulate sh`, `sudo -u eu -s`, `env -u X -S`), e as longas leem-se por prefixo (`env --split`), como o `getopt`. O
 * `sg`/`flock`/`script`/`watch`/`su` leem-se pelo `corpoDe` (`shell-por-argumento.mjs`), com o `cru` de cada corpo.
 *
 * O QUE FICA DE FORA, dito (e com teste): `ssh`, o `xargs`/`parallel` com o comando no stdin, um alias ou funcao, `source`,
 * um script num ficheiro, `bash <(...)`, `trap`, o `!` de um alias do git, `git rebase -x`/`submodule foreach`, `gh alias
 * set --shell`, um interpretador com `system()`, e o stdin de uma cabeca que expande (`git log | $PAGER` nao e lido).
 */
import { cabeca, mudaAPasta, temExpansao } from "./cabeca-comando.mjs";
import { comandos } from "./comandos.mjs";
import { ELEVAM, NOMES_SHELL, SHELL_POR_ARGUMENTO, SU, SUDO_LOGIN_SRC, SUDO_SHELL_SRC, nomeDoComando } from "./fronteira-dados.mjs";
import { expande, posicoes, verboEm } from "./posicao.mjs";
import { corpoDe } from "./shell-por-argumento.mjs";

/** Quantos niveis de wrappers aninhados se leem; passado isto, o `textosDoComando` falha fechado. */
export const MAX_ANINHADOS = 4;
/** Quantos corpos se leem, ao todo, numa analise (em largura e em profundidade); passado isto, falha fechado. E o tecto
 *  que impede qualquer forma de multiplicar as leituras (o `eval` encadeado esgotou o heap antes dele). */
export const MAX_CORPOS = 256;
/** O nome de uma shell, com qualquer sufixo (`bash5.2`, `zsh-5.9`), como o `EH_INTERPRETADOR` da fronteira. */
const EH_SHELL = new RegExp(`^(?:${NOMES_SHELL})(?:[-.@\\d][\\w.@-]*)?$`);
/** As opcoes de uma shell que levam valor na palavra seguinte: `-o`/`+o` (bash, zsh, ksh, dash), `-O`/`+O` (bash), e as
 *  longas do bash e do zsh. Uma tabela so para todas: a mais, so se le um corpo a menos quando o valor e o 1.o posicional. */
const SHELL_LETRAS_COM_VALOR = /[oO]/;
const SHELL_LONGAS_COM_VALOR = new Set(["rcfile", "init-file", "emulate"]);
/** O stdin escrito como ficheiro (o mesmo do `textos-publicos.mjs`). */
const STDIN = /^(?:\/dev\/stdin|\/dev\/fd\/0|\/proc\/self\/fd\/0)$/;
/** O `sudo`/`doas` que abrem uma shell (`-s`, `-i`, `--shell`, `--login`), e as opcoes deles que levam valor. */
const ELEVA_SHELL = new RegExp(`^--(?:${SUDO_SHELL_SRC}|${SUDO_LOGIN_SRC})$`);
const ELEVA_LOGIN = new RegExp(`^--${SUDO_LOGIN_SRC}$`);
const ELEVA_COM_VALOR = { sudo: "ugCDhprtTUR", doas: "uC" };
const SUDO_LONGAS_COM_VALOR = ["user", "group", "chdir", "host", "prompt", "role", "type", "other-user", "close-from", "command-timeout", "chroot"];

/** O valor depois do `=` de uma palavra (`--command='x'`): o `cru` so se corta se o prefixo estiver escrito sem aspas —
 *  senao fica o `cru` inteiro, e uma expansao dentro dele ainda se ve (falha fechado; o 2.o leitor: `-S"$CMD"`). */
function depois(w, de) {
  const prefixo = w.texto.slice(0, de);
  return { texto: w.texto.slice(de), cru: w.cru.startsWith(prefixo) ? w.cru.slice(de) : w.cru };
}

/**
 * As opcoes de uma shell: o corpo do `-c` (ou do `--command`), os do `-C`/`--init-command` do fish, e se le do stdin.
 * @param {{texto: string, cru: string}[]} args as palavras depois do nome
 * @param {string} [nome] o nome da shell (o `-C` so e do fish)
 */
export function leShell(args, nome = "sh") {
  const fish = /^fish/.test(nome);
  let c = false;
  let s = false;
  let corpo = null;
  const outros = [];
  let k = 0;
  for (; k < args.length; k++) {
    const t = args[k].texto;
    if (t === "--" || t === "-") { k++; break; }
    if (t.startsWith("--")) {
      const igual = t.indexOf("=");
      const longa = igual < 0 ? t.slice(2) : t.slice(2, igual);
      const valor = () => (igual >= 0 ? depois(args[k], igual + 1) : args[++k] ?? null);
      if (longa === "command") [c, corpo] = [true, valor()];
      else if (fish && longa === "init-command") outros.push(valor());
      else if (SHELL_LONGAS_COM_VALOR.has(longa) && igual < 0) k++;
      continue;
    }
    if (!/^[-+][A-Za-z]/.test(t)) break;
    if (fish && t[0] === "-" && t.includes("C")) { outros.push(args[++k] ?? null); continue; }
    if (t[0] === "-" && t.includes("c")) c = true;
    if (t[0] === "-" && t.includes("s")) s = true;
    if (SHELL_LETRAS_COM_VALOR.test(t.slice(1))) k++;
  }
  const primeiro = args[k] ?? null;
  return { corpo: corpo ?? (c ? primeiro : null), outros: outros.filter(Boolean), stdin: !c && (s || primeiro === null || STDIN.test(primeiro.texto)) };
}

/** O `sudo`/`doas`: se abre uma shell (`-s`, `-i`, `--shell`, `--login`), se e de login, e se ha um comando a seguir. */
export function leEleva(args, nome) {
  const comValor = ELEVA_COM_VALOR[nome] ?? "";
  let shell = false;
  let login = false;
  for (let k = 0; k < args.length; k++) {
    const t = args[k].texto;
    if (t === "--") return { shell, login, comando: k + 1 < args.length };
    if (t.startsWith("--")) {
      if (ELEVA_SHELL.test(t)) [shell, login] = [true, login || ELEVA_LOGIN.test(t)];
      const longa = t.slice(2);
      if (!t.includes("=") && longa.length > 0 && SUDO_LONGAS_COM_VALOR.some((n) => n.startsWith(longa))) k++;
      continue;
    }
    if (!/^-[A-Za-z]/.test(t)) return { shell, login, comando: true };
    for (let i = 1; i < t.length; i++) {
      if (t[i] === "s" || t[i] === "i") [shell, login] = [true, login || t[i] === "i"];
      if (comValor.includes(t[i])) {
        if (i === t.length - 1) k++;
        break;
      }
    }
  }
  return { shell, login, comando: false };
}

/** As posicoes de comando do `argv` (o verbo e as do `posicoes`, nas duas leituras do verbo). Passado o tecto, todas. */
function posicoesDeComando(ws) {
  const todas = new Set();
  for (const novo of [true, false]) {
    const v = verboEm(ws, 0, novo);
    const ps = v < 0 ? null : posicoes(ws, v, false, novo);
    if (ps === null) return new Set(ws.map((_, k) => k));
    for (const p of ps) todas.add(p);
  }
  return todas;
}

/** As letras do `env` (coreutils; o `-P` do BSD) que levam valor: o resto do grupo, ou a palavra seguinte. */
const ENV_COM_VALOR = "uCP";

/** O valor do `-S`/`--split-string` de um `env` — separado, colado, num grupo (`-iS`), depois de opcoes com valor
 *  (`env -u X -S ...`), ou por prefixo (`--split`) —, ou `null`. Le as letras como o `getopt`. */
function valorDoEnvS(args) {
  for (let k = 0; k < args.length; k++) {
    const t = args[k].texto;
    if (t === "--") return null;
    if (t.startsWith("--")) {
      const igual = t.indexOf("=");
      const longa = igual < 0 ? t.slice(2) : t.slice(2, igual);
      if ("split-string".startsWith(longa)) return igual >= 0 ? depois(args[k], igual + 1) : args[k + 1] ?? null;
      if (igual < 0 && ("unset".startsWith(longa) || "chdir".startsWith(longa))) k++;
      continue;
    }
    if (!/^-[A-Za-z]/.test(t)) return null;
    for (let i = 1; i < t.length; i++) {
      if (t[i] === "S") return i + 1 < t.length ? depois(args[k], i + 1) : args[k + 1] ?? null;
      if (ENV_COM_VALOR.includes(t[i])) {
        if (i === t.length - 1) k++;
        break;
      }
    }
  }
  return null;
}

/** O stdin de um comando do lexer — o heredoc, a here-string, ou um pipe —, ou `null`. */
export function stdinDe(cmd) {
  const aqui = cmd.redir.find((r) => r.op === "<<<") ?? null;
  return cmd.heredoc || aqui || cmd.pipeDe ? { heredoc: cmd.heredoc, aqui, pipeDe: cmd.pipeDe } : null;
}

/**
 * Os corpos opacos de um comando do lexer.
 * @param {{argv: {texto: string, cru: string}[], redir: {op: string, alvo: string}[], heredoc: {corpo: string, citado: boolean}|null, pipeDe: boolean}} cmd
 * @param {ReturnType<typeof stdinDe>} [fora] o stdin do wrapper de fora, quando `cmd` vem de um corpo (o stdin herdado)
 * @returns {{texto: string|null, cru: string|null, legivel: boolean, origem: string, emPosicao: boolean, mudaPasta: boolean, outroUtilizador: boolean}[]}
 *   `texto` nulo quando o corpo nao esta no comando (um pipe); `cru` e a palavra tal como escrita (para o `corpoDeCat`)
 */
export function corposOpacos(cmd, fora = null) {
  const ws = cmd.argv;
  const out = [];
  const emPos = posicoesDeComando(ws);
  const stdin = stdinDe(cmd) ?? fora;
  /** Um corpo que e uma palavra (ou varias, juntas). */
  const daPalavra = (k, origem, texto, cru, extra = {}) =>
    out.push({ texto, cru, legivel: !temExpansao(cru), origem, emPosicao: emPos.has(k), mudaPasta: mudaAPasta(ws, k), outroUtilizador: false, ...extra });
  /** O stdin de quem le uma shell dele, numa posicao de comando: o heredoc, a here-string, ou um pipe (ilegivel). */
  const doStdin = (k, origem, extra = {}) => {
    if (!emPos.has(k) || !stdin) return;
    const base = { cru: null, origem, emPosicao: true, mudaPasta: mudaAPasta(ws, k), outroUtilizador: false, ...extra };
    if (stdin.heredoc) out.push({ ...base, texto: stdin.heredoc.corpo, legivel: stdin.heredoc.citado || !temExpansao(stdin.heredoc.corpo, true) });
    else if (stdin.aqui) out.push({ ...base, texto: stdin.aqui.alvo, legivel: !temExpansao(stdin.aqui.alvo) });
    else if (stdin.pipeDe) out.push({ ...base, texto: null, legivel: false });
  };
  /** Ja se leu um corpo que e o resto do argv (`eval`, `watch`) fora de uma posicao: os seguintes estao dentro dele. */
  let restoLido = false;
  /** Um corpo que e o RESTO do argv: numa posicao de comando a leitura para (`true`); fora dela, le-se uma vez. */
  const resto = (k, origem, palavras) => {
    if (restoLido || !palavras.length) return false;
    daPalavra(k, origem, palavras.map((w) => w.texto).join(" "), palavras.map((w) => w.cru).join(" "));
    restoLido = !emPos.has(k);
    return emPos.has(k);
  };
  for (let k = 0; k < ws.length; k++) {
    const nome = nomeDoComando(ws[k].texto);
    const args = ws.slice(k + 1);
    // Uma cabeca que so a shell conhece (`$SHELL -c`, `$(command -v bash) -c`), numa posicao de comando: le-se como uma
    // shell, mas so o `-c` (o stdin de um `| $PAGER` nao e lido: e o falso positivo caro).
    const variavel = emPos.has(k) && expande(ws[k]);
    if (EH_SHELL.test(nome) || variavel) {
      const s = leShell(args, nome);
      if (s.corpo) daPalavra(k, `${variavel ? "$…" : nome} -c`, s.corpo.texto, s.corpo.cru);
      for (const w of s.outros) daPalavra(k, `${nome} -C`, w.texto, w.cru);
      if (!s.corpo && s.stdin && !variavel) doStdin(k, `${nome} (stdin)`);
      continue;
    }
    if (nome === "eval") {
      if (resto(k, "eval", args)) break;
      continue;
    }
    if (nome === "env") {
      const v = valorDoEnvS(args);
      // Como o `sudo` abaixo: o `env` e uma CABECA, e conta como posicao se esta antes do verbo (#666 — o corpo do `-S`
      // corre; sem isto, o guard dos branches nao lia o `cd` de `env -S 'sh -c "cd <repo> && git commit"'`).
      if (!v) continue;
      const { i: verbo } = cabeca(ws);
      if (verbo < 0 || k < verbo) emPos.add(k);
      daPalavra(k, "env -S", v.texto, v.cru);
      continue;
    }
    // O `sudo`/`doas` e uma CABECA (o `verboEm` consome-o): conta como posicao de comando se esta antes do verbo.
    if (ELEVAM.includes(nome)) {
      const e = leEleva(args, nome);
      const { i: verbo } = cabeca(ws);
      if (e.shell && !e.comando && (verbo < 0 || k < verbo)) {
        emPos.add(k);
        doStdin(k, `${nome} -s`, e.login ? { mudaPasta: true } : {});
      }
      continue;
    }
    if (nome === "watch") {
      if (restoLido) continue;
      const c = corpoDe(nome, args);
      if (c.comandos.length) {
        daPalavra(k, nome, c.comandos[0], c.crus[0]);
        if (emPos.has(k)) break;
        restoLido = true;
      }
      continue;
    }
    const su = SU.includes(nome);
    if (su || SHELL_POR_ARGUMENTO.includes(nome)) {
      const c = corpoDe(nome, args);
      const extra = su ? { outroUtilizador: true, ...(c.login ? { mudaPasta: true } : {}) } : {};
      c.comandos.forEach((texto, i) => daPalavra(k, nome, texto, c.crus[i], extra));
      if (c.semComando) doStdin(k, `${nome} (stdin)`, extra);
      // Um `su`/`runuser` numa posicao de comando troca de utilizador mesmo sem corpo proprio (`runuser -u eu -- gh ...`):
      // um registo sem texto, que so arma o externo.
      if (su && emPos.has(k)) out.push({ texto: null, cru: null, legivel: true, origem: nome, emPosicao: true, mudaPasta: false, outroUtilizador: true });
    }
  }
  return out;
}

/**
 * Os textos que uma SHELL corre dentro de `texto`, recursivamente (#666): o guard dos branches le neles os `cd`, que antes so
 * via no comando de topo (`bash -c 'cd <repo-no-main> && git commit'` passava a partir de um branch de feature).
 *
 * So os corpos EM POSICAO DE COMANDO: um corpo legivel le-se em qualquer palavra (a regra de alcance do cabecalho), e para
 * um `cd` isso mandava o guard a um directorio onde nada corre (`echo sh -c 'cd <repo>' >> notas && git commit`; a auditoria
 * da Fase 0). Os ilegiveis leem-se tambem, como o topo (um `cd $R` nao se resolve em nenhum dos dois). O stdin do wrapper
 * de fora passa a recursao (`sh -c bash <<EOF`), e o orcamento e partilhado entre os niveis, como no `textosDoComando`.
 * @param {string} texto o comando (cru: com os heredocs)
 * @param {{fora?: ReturnType<typeof stdinDe>, orcamento?: {resta: number}, profundidade?: number}} [o]
 * @returns {{textos: string[], demais: boolean}} `demais`: passou o `MAX_ANINHADOS` ou o `MAX_CORPOS` (quem chama falha fechado)
 */
export function corposQueCorrem(texto, { fora = null, orcamento = { resta: MAX_CORPOS }, profundidade = 0 } = {}) {
  const out = { textos: [], demais: false };
  for (const cmd of comandos(texto)) {
    // Com o `xargs` a correr, os corpos do comando contam todos (`echo | xargs bash -c 'cd <repo> && git commit'`; o 2.o leitor
    // do PR): o `xargs` nao e um executor do `posicao.mjs`, de proposito para a fronteira. Por excesso (`xargs echo sh -c 'cd x'`)
    // so pode negar a mais.
    // O `cabeca` so com um `xargs` escrito: e quadratico nas atribuicoes (12k `X=1` custavam 5 s a cada commit perigoso).
    const viaXargs = cmd.argv.some((w) => nomeDoComando(w.texto) === "xargs") && nomeDoComando(cmd.argv[cabeca(cmd.argv).i]?.texto ?? "") === "xargs";
    for (const b of corposOpacos(cmd, fora)) {
      if (!b.emPosicao && !viaXargs) continue;
      // A forma longa `bash -c "$(cat <<'EOF' ... EOF)"` nao precisa do `corpoDeCat`: o `separa` do guard ja ve o heredoc
      // dado a uma shell (o controlo C7 do #666 mediu-o).
      const corpo = b.texto;
      if (corpo === null) continue;
      if (profundidade + 1 > MAX_ANINHADOS || orcamento.resta-- <= 0) {
        out.demais = true;
        continue;
      }
      const dentro = corposQueCorrem(corpo, { fora: stdinDe(cmd) ?? fora, orcamento, profundidade: profundidade + 1 });
      out.textos.push(corpo, ...dentro.textos);
      out.demais ||= dentro.demais;
    }
  }
  return out;
}
