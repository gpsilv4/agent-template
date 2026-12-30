/**
 * Um `git checkout`/`git restore` de um pathspec que cobre a fronteira sem a nomear — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE (#711, achado pelo 1.o leitor do PR do #705): o `julgaUm` so chega ao `GIT_QUE_ESCREVE` quando o segmento
 * NOMEIA a fronteira. `git checkout tpl/main -- .` e `git restore --source=tpl .` nao a nomeiam, e trazem o `.claude/` e o
 * `.githooks/` da ref. Medido no `main` (`c05193f`): 41 formas passavam. O 1.o rascunho lia o comando pela leitura do #705
 * (que adivinha), e os dois leitores mediram mais 33 que passavam e 6 falsos alarmes: esta leitura FALHA FECHADA.
 *
 * COMO LE (a adenda da Fase 0 no #711):
 * - As invocacoes vem do leitor do guard dos branches (`invocacoes`, as duas leituras): separadores, `eval`, `bash -c`, `&`,
 *   `while`, `case`, funcoes, aspas no verbo, `=git`. Os corpos de heredoc saem antes.
 * - Cada palavra le-se como a shell (`palavras`, no `palavras-shell.mjs`): aspas, `$'...'`, barras; o `""` e uma palavra. Reduzem-se o
 *   `$PWD`, o `~+`, o `$HOME`, o `~` e a raiz escrita por um comando; outra expansao torna-a DESCONHECIDA, e uma desconhecida
 *   num pathspec nega (salvo o 1.o operando de um `checkout` sem `--`: `git checkout "$B"` e uma ref).
 *   A ref com chavetas (`stash@{0}`) e o binario do verbo (`git-checkout`) reescrevem-se antes.
 * - A pergunta: ha um ficheiro da fronteira que um pathspec positivo case e nenhuma exclusao tire? O glob e o `wildmatch`
 *   do git (`glob-git.mjs`: o `*` atravessa `/` sem a magia `glob`; uma barra tambem faz um glob), e o que nao se sabe casa
 *   num positivo e nunca tira numa exclusao. Os ficheiros sao os da lista unica, com os de `.claude/hooks/` e `.githooks/`
 *   lidos do disco. So exclusoes: o positivo implicito e o TOPO; o `-p` sem pathspec tambem. O `icase` vem da magia, do
 *   `--icase-pathspecs` ou do `GIT_ICASE_PATHSPECS`; com um modo `--(no)glob`/`--literal-pathspecs`, nenhuma exclusao tira.
 * - O directorio so e preciso quando e CERTO: sem `cd`, o `cwd`; com `cd`/`chdir` numa linha recta, o que ela segue, se
 *   existir e nao for um symlink, e so ate ao 1.o `;` (ou linha nova) depois dele. Com um `||`, um `|`, um `&`, um bloco,
 *   uma funcao, uma shell, um `eval`, um `CDPATH`, um prefixo antes do `cd` (`noglob`), um `pushd` que roda a pilha, um `cd
 *   velho novo`, um `-C` que nao existe ou com glob, ou o `--work-tree`/`--git-dir`/`GIT_DIR`, e DESCONHECIDO: o `.`, um
 *   `..` a mais, o `:/` e um glob que case a fronteira negam, um nome nega se for o de uma pasta dela, e so as exclusoes do
 *   topo tiram. O que o git executa (um alias `!`) corre na raiz.
 * - O `restore` so do indice (`--staged`) nao escreve a arvore: isento, com TODAS as opcoes numa lista fechada.
 *
 * NEGA A MAIS, dito: um glob sem aspas le-se como o git o leria se a shell nao casasse nada (`git checkout tpl -- *.json`);
 * o `.` com o directorio desconhecido (`env -C src git checkout tpl -- .`, `cd src; git checkout tpl -- .`); o `':/.'` como
 * ref; um `for`/`done` dentro de uma string num comando com `cd` (o `TORTO` le o texto todo). A saida e nomear as pastas.
 *
 * O QUE FICA ABERTO: um alias (o de uma `-c` e julgado pelo #253); o verbo (numa variavel, num `$(...)`, pelo stdin do
 * `xargs`, ou corrigido pelo `help.autocorrect`: #823), ou a ref sem `--` numa variavel; um heredoc dado a uma shell; o
 * `find -exec`; um caminho absoluto que chega a raiz por um symlink; o `.claude/agents/`, fora da lista (#789); e os verbos
 * que reescrevem a arvore inteira por desenho (`git checkout <ramo>`, `checkout -f`, `switch`, `stash`, `reset --hard`,
 * `merge`, `checkout-index`, `read-tree -u`; e `apply`, `am`, `cherry-pick`, `revert`, `pull`, `rebase`: #824) — testados
 * como tal no `tests-checkout-raiz.mjs`. Sem teste, porque nao se escrevem num comando: uma opcao da shell definida antes
 * (`AUTO_CD`), o `help.autocorrect` na config global, e um ficheiro da fronteira que so existe na ref.
 */
import { readdirSync, realpathSync } from "fs";
import { posix } from "path";
import { expandeInicio, raizEscrita, relativo, semCorposDeHeredoc } from "./caminhos.mjs";
import { CONTINUACAO, REDIRECCAO } from "./copia-raiz.mjs";
import { CAMINHOS_FRONTEIRA, GIT_GLOBAIS_COM_VALOR, MODIFICADORES_ZSH, nomeDoComando, SHELL_POR_ARGUMENTO, SHELLS, SU } from "./fronteira-dados.mjs";
import { casaGlob } from "./glob-git.mjs";
import { invocacoes } from "./invocacoes-git.mjs";
import { DESCONHECIDA, palavras } from "./palavras-shell.mjs";
import { prefixoDe } from "./verbos-git.mjs";

export { DESCONHECIDA, palavras };

/** O prefixo do directorio desconhecido: o que vem a seguir e o caminho relativo a ele (`-C src` a partir de la). */
const DESCONHECIDO = "\u0003";
/** As magias longas que a lib conhece (`attr:` e um prefixo); as outras negam. */
const MAGIAS = /^(?:top|literal|glob|icase|exclude|attr:.*)$/;
/** As opcoes com valor na palavra seguinte, por verbo: as curtas (letra) e as longas (para o `prefixoDe`). */
const COM_VALOR = {
  checkout: { curtas: "bB", longas: ["--orphan", "--conflict", "--pathspec-from-file"] },
  restore: { curtas: "s", longas: ["--source", "--conflict", "--pathspec-from-file"] },
};
/** O que pode vir antes do `git` sem mudar o directorio: atribuicoes, `!`, `{`, e os prefixos que correm o argv tal qual
 *  (os modificadores do zsh da lista unica: o `TP8`). Antes de um `cd`, so os de `CD_CERTO` o deixam ser um `cd` certo. */
const TRANSPARENTES = new RegExp(String.raw`^(?:[A-Za-z_]\w*=.*|!|\{|exec|command|builtin|nohup|time|-p|${MODIFICADORES_ZSH.join("|")})$`, "s");
const CD_CERTO = /^(?:[A-Za-z_]\w*=.*|builtin|command)$/s;
/** Os que mudam o directorio (`chdir` e o `cd` do zsh). */
const MUDAM = new Set(["cd", "pushd", "chdir"]);
/** Os modos globais dos pathspecs (na opcao ou no ambiente): mudam o que uma exclusao tira. */
const MODO_PATHSPECS = /GIT_(?:NOGLOB|GLOB|LITERAL)_PATHSPECS/;
/** Um pathspec absoluto (ou da home, ou da raiz escrita): nao e relativo ao directorio. */
const ABSOLUTO = /^(?:[/~]|\$\{?HOME\}?|\$__RAIZ__)/;
/** O tamanho maximo da lista da fronteira (um `.claude/hooks/` real tem ~100 ficheiros). Corta a lista, nao a leitura do disco. */
const LIMITE = 5000;
/** A lista da fronteira por raiz: o hook julga cada leitura das chavetas, e o disco le-se uma vez. */
const LIDAS = new Map();
/** `stash@{0}`, `tpl^{commit}`: chavetas sem `,` nem `..` sao parte da ref (a shell nao as expande), e o leitor das invocacoes
 *  parte nelas. Trocam-se por `_`: a ref nao se le. */
const REF_COM_CHAVETAS = /([@^])\{((?:(?!\.\.)[^{}\s,])*)\}/g;
/** O binario do verbo (`git-checkout`, `.../git-core/git-restore`) e o mesmo verbo. So no inicio de uma palavra: comecar
 *  em cada `/` recuava a palavra inteira de cada vez (medido: 4 s numa palavra de 60 KB). */
const VERBO_COM_HIFEN = /(^|[\s;&|()<>=\x60\x22\x27])(?:[^\s;&|()<>\x60\x22\x27]*\/)?git-(checkout|restore)(?![\w-])/g;

/** O texto muda o directorio? Entao so se segue numa linha recta (`TORTO`), e sem nada que o torne `INCERTO`. */
const MUDA_DIR = /(?:^|[^\w-])(?:cd|pushd|popd|chdir)(?![\w-])/;
/** Separadores e blocos em que o `cd` pode nao correr, ou correr noutra shell: o directorio passa a desconhecido. */
const TORTO = /\||(?<![&>|<])&(?![&>])|[(){}]|\$\(|\x60|\b(?:if|then|else|elif|fi|case|esac|for|while|until|do|done|select|repeat)\b|CDPATH/;
/** O que corre texto que o hook nao segue (uma shell, um `eval`, um `source`, uma funcao, uma cabeca numa variavel). */
const INCERTAS = ["source", "eval", "alias", "setopt", "shopt", "trap", "function", "coproc", "xargs", "ssh", "doas", "parallel",
  ...SHELLS, ...SU, ...SHELL_POR_ARGUMENTO];
const INCERTO = new RegExp(String.raw`(?:^|[\s;&|({\x60"'=/])(?:${INCERTAS.join("|")})(?=$|[\s;&|)"'])|(?:^|[;&|({\n])\s*(?:\.(?=\s)|["']?\$)|\w\s*\(\s*\)`);

/** Uma invocacao a partir do `git` (`ws[0]`): o verbo, os `-C`, as opcoes (com o valor colado, se o tiver) e os operandos.
 *  `null` se nao e um verbo daqui. O `--work-tree`/`--git-dir` (`outra`) pode ser esta arvore (`--work-tree=.`, medido):
 *  o directorio passa a desconhecido. Um modo global dos pathspecs (`semExc`) muda o que uma exclusao tira. */
export function invocacao(ws) {
  const dirs = [];
  let [icase, outra, semExc] = [false, false, false];
  let i = 1;
  for (; i < ws.length && ws[i].startsWith("-"); i++) {
    const [nome, valor] = [ws[i].split("=")[0], ws[i].includes("=")];
    if (nome === "--work-tree" || nome === "--git-dir") outra = true;
    if (/^--(?:no)?glob-pathspecs$|^--literal-pathspecs$/.test(nome)) semExc = true;
    if (nome === "--icase-pathspecs") icase = true;
    if (GIT_GLOBAIS_COM_VALOR.includes(nome) && !valor) {
      if (nome === "-C") dirs.push(ws[i + 1] ?? "");
      i++;
    }
  }
  const verbo = ws[i];
  if (!Object.hasOwn(COM_VALOR, verbo ?? "")) return null;
  const { curtas, longas } = COM_VALOR[verbo];
  const opcoes = [];
  const antes = [];
  const depois = [];
  let duplo = false;
  for (let k = i + 1; k < ws.length; k++) {
    const a = ws[k];
    if (duplo) depois.push(a);
    else if (!a.startsWith("-")) antes.push(a);
    else if (a === "--") duplo = true;
    else if (a.startsWith("--")) {
      const leva = !a.includes("=") && longas.some((l) => prefixoDe(l)(a));
      opcoes.push(leva ? `${a}=${ws[++k] ?? ""}` : a);
    } else {
      // Um grupo de curtas (`-SW`, `-stpl`, `-fb x`): a letra com valor leva o resto, ou a palavra seguinte.
      const p = [...a.slice(1)].findIndex((c) => curtas.includes(c));
      opcoes.push(p >= 0 && p === a.length - 2 ? `${a}${ws[++k] ?? ""}` : a);
    }
  }
  return { verbo, dirs, opcoes, antes, depois, duplo, icase, outra, semExc };
}

/** O `-p`/`--patch` (tambem num grupo de curtas, antes da letra com valor): sem pathspec, cobre a arvore inteira (medido). */
function patch({ verbo, opcoes }) {
  const curta = (o) => {
    const l = [...o.slice(1)];
    const k = l.findIndex((c) => COM_VALOR[verbo].curtas.includes(c));
    return l.slice(0, k < 0 ? l.length : k).includes("p");
  };
  return opcoes.some((o) => (o.startsWith("--") ? prefixoDe("--patch")(o) : curta(o)));
}

/** Os conjuntos de pathspecs a julgar. O `restore` nao tem ref: todos os operandos. O `checkout` com `--`: so os de depois.
 *  Sem `--`: todos (`git checkout . src` e do indice) E todos menos o primeiro (a ref de `git checkout tpl ':!x'`) — salvo
 *  uma ref numa variavel (`git checkout "$B"`), que nao se le como pathspec (ABERTO). */
export function pathspecs({ verbo, antes, depois, duplo }) {
  if (verbo === "restore") return [[...antes, ...depois]];
  if (duplo) return [depois];
  return antes[0]?.startsWith(DESCONHECIDA) ? [antes.slice(1)] : [antes, antes.slice(1)];
}

/** O `restore` so do indice: um `--staged`/`-S`, e TODAS as opcoes numa lista fechada que nao toca na arvore (o `--source`
 *  e o `-s` com o valor, o `--quiet`/`-q`, a lista de um ficheiro). Uma grafia fora da lista (`--wor`, `-SW`) escreve. */
export function soDoIndice({ verbo, opcoes }) {
  if (verbo !== "restore") return false;
  let staged = false;
  const permitida = (o) => {
    if (o.startsWith("--")) {
      if (prefixoDe("--staged")(o)) return (staged = true);
      return ["--source", "--quiet", "--pathspec-from-file", "--pathspec-file-nul"].some((l) => prefixoDe(l)(o));
    }
    // Um grupo de curtas: o `s` leva o resto como valor.
    for (const c of o.slice(1)) {
      if (c === "s") return true;
      if (c === "S") staged = true;
      else if (c !== "q") return false;
    }
    return true;
  };
  return opcoes.every(permitida) && staged;
}

/** Um pathspec: `{ tudo }` (casa tudo: desconhecido), `{ exclui, nada }` (uma exclusao que nao se le), ou as magias e o
 *  `resto`. A magia curta e `/!^`; a longa e `:(a,b)`. */
export function lePathspec(p) {
  if (p.startsWith(DESCONHECIDA)) return /^:(?:\/*[!^]|\(exclude)/.test(p.slice(1)) ? { exclui: true, nada: true } : { tudo: true };
  if (!p.startsWith(":")) return { resto: p };
  if (p.startsWith(":(")) {
    const f = p.indexOf(")");
    const magias = f < 0 ? ["?"] : p.slice(2, f).split(",").map((m) => m.trim()).filter(Boolean);
    if (!magias.every((m) => MAGIAS.test(m))) return { tudo: true };
    const exclui = magias.includes("exclude");
    // Um atributo nao se le: positivo casa tudo, e a exclusao nao tira nada.
    if (magias.some((m) => m.startsWith("attr:"))) return exclui ? { exclui, nada: true } : { tudo: true };
    const tem = (m) => magias.includes(m);
    return { exclui, top: tem("top"), literal: tem("literal"), glob: tem("glob"), icase: tem("icase"), resto: p.slice(f + 1) };
  }
  const curta = /^:([/!^]*):?(.*)$/s.exec(p);
  return { exclui: /[!^]/.test(curta[1]), top: curta[1].includes("/"), resto: curta[2] };
}

/** O pathspec relativo a raiz (`""` e a raiz), ou `null` fora dela. Com o directorio desconhecido, o `..` a mais e a raiz. */
function alvo(resto, dir, ctx) {
  const p = resto.replace(/(?<=.)\/+$/, "");
  if (!dir?.startsWith(DESCONHECIDO)) return relativo(p, dir, ctx);
  const t = p.replace(/^\$\{?PWD\}?(?=\/|$)/, ".");
  if (ABSOLUTO.test(t)) return relativo(t, "", ctx);
  const r = posix.normalize(posix.join(dir.slice(1) || ".", t || "."));
  return r.replace(/^(?:\.\.(?:\/|$))+/, "").replace(/^\.$/, "");
}

/** O pathspec lido (`lePathspec`) casa o ficheiro `f` (relativo a raiz)? `true`, `false`, ou `null` = nao se sabe: um
 *  positivo conta-o como casado, uma exclusao nao tira com ele (o `glob-git.mjs` diz porque). A letra, casa ele e o que esta
 *  dentro dele — o git tenta-o tambem num padrao com glob — e, com glob, o caminho inteiro. */
function casa(l, f, dir, ctx, icase) {
  const base = dir === null ? null : l.top ? "" : dir;
  if (base === null || l.nada) return false;
  if (l.tudo) return true;
  const a = alvo(l.resto, base, ctx);
  // Fora da raiz, mas com um glob: a shell pode expandi-lo para a propria raiz (`"$PWD"/../repo?`, 2.o leitor). Nao se sabe.
  if (a === null) return /[*?[]/.test(l.resto) ? null : false;
  const ic = icase || l.icase;
  const r = casaEm(a, f, l, ic);
  // Com o directorio desconhecido, um nome relativo pode ser de qualquer pasta (`cd .cl?ude && git checkout tpl -- hooks`,
  // 2.o leitor): casa tambem a partir de cada pasta do ficheiro, e isso nao se sabe.
  if (r !== false || !base.startsWith(DESCONHECIDO) || ABSOLUTO.test(l.resto)) return r;
  for (let k = f.indexOf("/"); k >= 0; k = f.indexOf("/", k + 1)) if (casaEm(a, f.slice(k + 1), l, ic) !== false) return null;
  return false;
}

/** O pathspec `a` (relativo a raiz) casa `f`: a letra, ele e o que esta dentro dele — o git tenta-o tambem num padrao com
 *  glob — e, com glob, o caminho inteiro. */
function casaEm(a, f, l, ic) {
  const [p, ff] = ic ? [a.toLowerCase(), f.toLowerCase()] : [a, f];
  if (p === "" || ff === p || ff.startsWith(`${p}/`)) return true;
  // Uma barra tambem faz um glob (medido: `'\.claude'` nao casa nada, e `':!\.githooks'` nao tira nada): o caminho inteiro.
  // O padrao vai sem baixar: com o `icase`, o que baixa e o que nao baixa e do `wildmatch` (o `glob-git.mjs`).
  return !l.literal && /[*?[\\]/.test(a) ? casaGlob(a, f, l.glob, ic) : false;
}

/** Os ficheiros da fronteira: os da lista unica (`CAMINHOS_FRONTEIRA`) e, nas pastas, os do disco e um representante. */
function ficheirosDaFronteira(ctx) {
  const out = new Set();
  for (const f of CAMINHOS_FRONTEIRA) {
    if (!f.endsWith("/")) { out.add(f); continue; }
    out.add(`${f}x.mjs`);
    try {
      for (const n of readdirSync(posix.join(ctx.raiz, f), { recursive: true })) if (out.size < LIMITE) out.add(f + n);
    } catch { /* sem a pasta no disco: fica o representante */ }
  }
  return [...out];
}

/** Este conjunto de pathspecs toca a fronteira? Ha um ficheiro dela que um positivo case e nenhuma exclusao tire. */
export function tocaAFronteira(specs, dir, ctx, fronteira, icase = false, semExc = false) {
  if (!specs.length) return false;
  const lidos = specs.map(lePathspec);
  const exc = lidos.filter((l) => l.exclui);
  // So exclusoes: o pathspec implicito e o TOPO, em qualquer directorio (medido em `src/`).
  const pos = exc.length === lidos.length ? [{ top: true, resto: "" }] : lidos.filter((l) => !l.exclui);
  const c = (l, f) => casa(l, f, dir, ctx, icase);
  // Com o directorio desconhecido, nao se sabe o que uma exclusao relativa tira: so a do topo conta (falha fechada). Com um
  // modo global (`--glob-pathspecs`, `--noglob-pathspecs`, `--literal-pathspecs`), `':!.cl*'` nao tira nada (medido): nenhuma.
  const tira = semExc ? [] : dir?.startsWith(DESCONHECIDO) ? exc.filter((l) => l.top) : exc;
  // Um positivo casa com `true` ou `null`; uma exclusao so tira com `true` — o que nao se sabe nunca tira a fronteira.
  return fronteira.some((f) => pos.some((l) => c(l, f) !== false) && !tira.some((l) => c(l, f) === true));
}

/** Um passo de directorio (um `-C`, o alvo de um `cd`): `{ abs }` ou, desconhecido, `{ sub }` (relativo ao desconhecido). */
function passo(dir, c, ctx) {
  if (c.startsWith(DESCONHECIDA)) return { sub: "" };
  const t = expandeInicio(c.replace(/^\$__RAIZ__(?=\/|$)/, () => ctx.raiz), { home: ctx.home, dir: dir.abs ?? "." });
  if (t.startsWith("/")) return { abs: posix.normalize(t) };
  return dir.abs !== undefined ? { abs: posix.join(dir.abs, t) } : { sub: posix.join(dir.sub, t) };
}

/** O caminho FISICO de um absoluto (o `git -C` resolve os symlinks), relativo a raiz: `""`, `null` fora, `undefined` se nao existe. */
function fisico(abs, ctx) {
  const real = (p) => { try { return realpathSync.native(p); } catch { return undefined; } };
  const r = real(abs);
  if (r === undefined) return undefined;
  const raiz = real(ctx.raiz) ?? ctx.raiz;
  return r === raiz ? "" : r.startsWith(`${raiz}/`) ? r.slice(raiz.length + 1) : null;
}

/** O directorio do pathspec: o da invocacao com os `-C` por cima. Relativo a raiz, `null` fora, ou `DESCONHECIDO + sub`. */
function diretorio(dir, cs, ctx) {
  // O `-C ""` e o proprio directorio (medido): o `posix.join` com `""` ja o da. Um `-C` que nao existe nao se sabe: um
  // symlink criado no mesmo comando (`ln -s . lk && git -C lk`, medido), ou um glob que a shell expande (`../repo?`) — com a
  // raiz no disco; sem ela (um teste), le-se o texto.
  const raizExiste = fisico(ctx.raiz, ctx) !== undefined;
  for (const c of cs) {
    dir = passo(dir, c, ctx);
    if (dir.abs !== undefined && raizExiste && fisico(dir.abs, ctx) === undefined) dir = { sub: "" };
  }
  if (dir.sub !== undefined) return DESCONHECIDO + dir.sub;
  const f = fisico(dir.abs, ctx);
  return f !== undefined ? f : relativo(dir.abs, "", ctx);
}

/** O `cd`/`pushd` de uma linha recta: so um destino que EXISTE e nao passa por um symlink fica certo (um `cd` que falha
 *  deixa a shell onde estava; depois de um symlink, o `..` da shell e o do git sao pastas diferentes). */
function muda(dir, verbo, ws, ctx) {
  // As redireccoes (`>/dev/null`, `2> x`) nao sao destinos: saem, com o alvo se vier separado (pelo texto cru: `">x"` e um nome).
  const args = [];
  for (let j = 0; j < ws.length; j++) {
    const m = REDIRECCAO.exec(ws[j].cru);
    if (!m) args.push(ws[j].t);
    else if (m[0] === ws[j].cru) j++;
  }
  let k = 0;
  while (k < args.length && /^(?:-[PLe@]+|--)$/.test(args[k])) k++;
  // O `pushd` sem destino (ou `+N`/`-N`) roda a pilha; o `cd velho novo` do zsh substitui no `$PWD`: nao se sabem.
  if (args.length > k + 1 || (verbo === "pushd" && (args[k] === undefined || /^[+-]\d+$/.test(args[k])))) return { sub: "" };
  const a = args[k] ?? ctx.home;
  if (a === undefined || a === "-") return { sub: "" };
  const d = passo(dir, a, ctx);
  if (d.abs === undefined) return d;
  try {
    return realpathSync.native(d.abs) === d.abs ? d : { sub: "" };
  } catch {
    return { sub: "" };
  }
}

/** Os comandos de uma linha recta (so `&&`, `;` e mudancas de linha: o `TORTO` tirou o resto), cada um com o directorio.
 *  Depois de um `cd`, um `;` (ou uma linha nova) desliga o que vem a seguir do exito dele: `false && cd src; git ...` e
 *  `cd ficheiro; git ...` correm o `git` onde a shell ja estava. Dai em diante, o directorio e desconhecido. */
function linhaRecta(t, ctx, inicio) {
  const cmds = [{ ws: [], sep: "" }];
  for (const w of palavras(t)) if (w.sep) cmds.push({ ws: [], sep: w.sep }); else cmds.at(-1).ws.push(w);
  let dir = inicio;
  let mudou = false;
  const out = [];
  for (const { ws: c, sep } of cmds) {
    if (mudou && sep !== "&") dir = { sub: "" };
    if (!c.length) continue;
    let i = 0;
    // Antes do `cd`: as atribuicoes, o `builtin` e o `command` deixam-no certo; outro prefixo (`noglob`, `nocorrect`, `time`,
    // `command -p`; 2.o leitor) torna o directorio desconhecido — falha fechada, e nao uma lista de quem corre o `cd` (`TP6`).
    let duvida = false;
    for (; i < c.length && TRANSPARENTES.test(c[i].t); i++) duvida ||= !CD_CERTO.test(c[i].t);
    const v = c[i]?.t;
    const args = () => c.slice(i + 1).map((w) => ({ t: w.t, cru: t.slice(w.ini, w.fim) }));
    if (MUDAM.has(v)) [dir, mudou] = [duvida ? { sub: "" } : muda(dir, v, args(), ctx), true];
    else if (v === "popd") dir = { sub: "" };
    else out.push({ texto: t.slice(c[0].ini, c.at(-1).fim), dir });
  }
  return out;
}

/** As leituras de uma invocacao: a partir de cada `git` do segmento; dentro de um wrapper que reinterpreta (`bash -c '...'`),
 *  tambem dentro das palavras dele. `stdin`: os operandos vem do `xargs`. */
function* candidatos(seg, opaco, prof = 0) {
  const ws = palavras(seg).filter((w) => !w.sep).map((w) => w.t);
  let achou = false;
  for (let g = 0; g < ws.length; g++) {
    const antes = ws.slice(0, g);
    const cabeca = antes.every((w) => TRANSPARENTES.test(w));
    // O binario numa expansao (`$G checkout`, `"$(command -v git)" restore`, `"$(...)"/git-checkout` do `git-core`; 2.o leitor)
    // na cabeca do comando: le-se como um `git`. Se o verbo nao for daqui, a `invocacao` devolve `null`.
    const desconhecida = cabeca && ws[g].startsWith(DESCONHECIDA);
    if (nomeDoComando(ws[g]) !== "git" && !desconhecida) continue;
    achou = true;
    // Um wrapper antes do `git` pode mudar o directorio (`env -C ..`, `sudo -D`): so os transparentes o deixam certo. Um
    // `GIT_DIR=`/`GIT_WORK_TREE=` pode ser esta arvore (como o `--work-tree=.`): desconhecido tambem.
    // Dentro de uma palavra (`bash -c '...'`) tambem e desconhecido, mas ai o `INCERTO` (a shell) ja o fez.
    const dentro = !cabeca || antes.some((w) => /^GIT_(?:DIR|WORK_TREE)=/.test(w));
    yield { ws: ["git", ...ws.slice(g + 1)], stdin: antes.some((w) => nomeDoComando(w) === "xargs"), dentro };
  }
  if (!achou && opaco && prof < 3) for (const w of ws) if (/\s/.test(w) && w.includes("git")) yield* candidatos(w, true, prof + 1);
}

/** Os comandos cuja cabeca e uma expansao (`G=git; $G checkout`, `"$(command -v git)" checkout`): o leitor das invocacoes
 *  so ve um `git` literal, e estes nunca la chegavam (2.o leitor). */
function cabecasDesconhecidas(t) {
  const cmds = [[]];
  for (const w of palavras(t)) if (w.sep) cmds.push([]); else cmds.at(-1).push(w);
  return cmds.filter((c) => c.find((w) => !TRANSPARENTES.test(w.t))?.t.startsWith(DESCONHECIDA))
    .map((c) => t.slice(c[0].ini, c.at(-1).fim));
}

/** Uma leitura reescreve a fronteira? */
function reescreve({ ws, stdin, dentro }, dir, ctx, fronteira, { icase, semExc }) {
  const inv = invocacao(ws);
  if (!inv || soDoIndice(inv)) return false;
  const d = diretorio(dentro || inv.outra ? { sub: "" } : dir, inv.dirs, ctx);
  // Os operandos do `xargs` e de um ficheiro nao se veem: um pathspec desconhecido.
  const extra = stdin || inv.opcoes.some(prefixoDe("--pathspec-from-file")) ? [DESCONHECIDA] : [];
  // O `-p` sem pathspec e a arvore inteira (`git checkout -p tpl`, medido): o topo.
  const todo = patch(inv) ? [":/"] : [];
  return pathspecs(inv).some((conjunto) => tocaAFronteira([...(conjunto.length ? conjunto : todo), ...extra], d, ctx, fronteira(),
    inv.icase || icase, inv.semExc || semExc));
}

/**
 * Este comando faz um `git checkout`/`git restore` de um pathspec que cobre a fronteira?
 * @param {string} texto o comando
 * @param {{raiz?: string, cwd?: string, prefixo?: string, home?: string, env?: object}} ctx o da fronteira (`contextoFronteira()`;
 *   o `env` e o do processo se faltar — os testes dao-no, para nao escreverem no `process.env`)
 * @returns {boolean}
 */
export function restauraARaiz(texto, ctx = {}) {
  // A continuacao sai sem deixar nada: a shell junta as duas linhas (`git chec\<LF>kout`, medido; 2.o leitor).
  const t0 = raizEscrita(semCorposDeHeredoc(texto).replace(CONTINUACAO, ""))
    .replace(REF_COM_CHAVETAS, "$1_$2_");
  const t = t0.includes("git-") ? t0.replace(VERBO_COM_HIFEN, "$1git $2") : t0;
  if (!/checkout|restore/.test(t.replace(/[\x22\x27\\]/g, "")) && !t.includes("$\x27")) return false;
  // Sem contexto (um teste), a raiz e o `/`, como o `relativo` a le com `""`.
  const c = ctx.raiz ? ctx : { ...ctx, raiz: ctx.cwd ?? "/", cwd: ctx.cwd ?? "/" };
  const env = c.env ?? process.env;
  const fronteira = () => LIDAS.get(c.raiz) ?? LIDAS.set(c.raiz, ficheirosDaFronteira(c)).get(c.raiz);
  // O `GIT_ICASE_PATHSPECS` (no comando ou no ambiente) torna todos os pathspecs `icase`: com qualquer valor, falha fechada.
  const icase = /GIT_ICASE_PATHSPECS/.test(t) || env.GIT_ICASE_PATHSPECS !== undefined;
  // Os outros modos globais, idem: nenhuma exclusao tira.
  const semExc = MODO_PATHSPECS.test(t) || Object.keys(env).some((k) => MODO_PATHSPECS.test(k));
  const modos = { icase, semExc };
  const segs = (pedaco) => [false, true].flatMap((equals) => invocacoes(pedaco, { equals })
    .map((inv) => [inv.seg, inv.viaWrapperOpaco])).concat(cabecasDesconhecidas(pedaco).map((s) => [s, false]));
  const julga = (pedaco, dir) => segs(pedaco).some(([seg, opaco]) => [...candidatos(seg, opaco)]
    .some((cand) => reescreve(cand, dir, c, fronteira, modos)));
  const desconhecido = { sub: "" };
  // O `GIT_DIR`/`GIT_WORK_TREE` do ambiente da sessao pode ser esta arvore, vista de outro sitio.
  if (INCERTO.test(t) || env.GIT_DIR !== undefined || env.GIT_WORK_TREE !== undefined) return julga(t, desconhecido);
  const inicio = { abs: c.cwd ?? posix.join(c.raiz, c.prefixo ?? "") };
  // O `c''d ..` tambem e um `cd`: as aspas e as barras saem antes de procurar.
  if (!MUDA_DIR.test(t.replace(/[\x22\x27\\]/g, ""))) return julga(t, inicio);
  if (TORTO.test(t) || env.CDPATH) return julga(t, desconhecido);
  return linhaRecta(t, c, inicio).some(({ texto: p, dir }) => julga(p, dir));
}
