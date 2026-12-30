/**
 * Copiar uma arvore para a raiz do repo reescreve a fronteira sem a nomear — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE (#705, o M2 do `/audit` da `v0.64.1`): o `julgaUm` so olha para um segmento que NOMEIA a fronteira.
 * `cp -R "$TPL/." .`, `rsync -a /tmp/tpl/ ./`, `tar -xf tpl.tgz` e `unzip tpl.zip` nao a nomeiam, e reescrevem o
 * `.claude/` inteiro. Medido no `main` (`7c180ba`): as 17 formas passavam todas.
 *
 * O QUE CONTA: um verbo que copia o CONTEUDO de uma arvore (`cp`/`rsync` recursivos, `tar` a extrair, `unzip` fora da
 * lista, `ditto`) com o destino NA RAIZ: `.`, `./`, `"."`, `$PWD`, `"$(pwd)"`, `"$(git rev-parse --show-toplevel)"`, a raiz
 * absoluta, ou o `cwd` quando o verbo nao diz destino (`tar`, `unzip`). O directorio de cada comando e o do
 * `normalizaCaminhos` (os `cd`, os `pushd`/`popd` e as subshells), logo `cd src && cp -R x/. .` e `cd /tmp/x && tar -xf
 * a.tgz` continuam a passar. No `cp`/`rsync` so conta uma origem que traz CONTEUDO (`x/`, `x/.`, `x/*`, `.`, uma variavel,
 * ou a propria `.claude`): `cp -R docs .` cria `./docs`, e `cp -a f.txt .` e trabalho normal (os leitores do PR).
 * Como o hook le o comando: as continuacoes de linha juntam-se, as palavras simples citadas perdem as aspas, as
 * redireccoes saem dos argumentos, e as atribuicoes, o `{`, o `!`, o `exec` e o `\` antes do verbo saltam-se.
 *
 * O QUE FICA ABERTO (testado como tal no `tests-copia-raiz.mjs`): um destino ANTEPASSADO da raiz (`cp -R x/. ..` a partir
 * da raiz: a copia cai fora do repo, so com `x/<repo>/` dentro chegava la); um destino numa variavel (`cp -R x "$D"`); um
 * directorio incerto (`cd -`, um `popd` sem `pushd`); o `cpio`, o `7z`, o `xargs`/`find -exec`, o `python3 -m zipfile`
 * e o `degit`; e a copia dentro de um `bash -c '...'` ou de um `$(...)` sem aspas. O `git checkout <ref> -- .` e o
 * `git restore` da raiz sao a mesma classe por outro caminho: o `checkout-raiz.mjs` (#711), com uma leitura que falha
 * fechada.
 */
import { normalizaCaminhos, raizEscrita, relativo, semCitacoes } from "./caminhos.mjs";

/** Os verbos, para so pagar a analise quando um deles aparece. */
const VERBOS = /(?:^|[\s;&|(/\\{])(?:cp|rsync|g?tar|bsdtar|unzip|ditto)(?=$|[\s;&|)])/;

/** Uma barra que nao e ela propria escapada, antes do primeiro caracter: o lookbehind das duas regex de aspas. */
const NAO_ESCAPADA = String.raw`(?<=(?:^|[^\\])(?:\\\\)*)`;
/** A raiz citada inteira (`"$(pwd)"` -> `"$PWD"` pelo `raizEscrita`): sem aspas, para o `semCitacoes` nao a apagar. */
const RAIZ_CITADA = new RegExp(String.raw`${NAO_ESCAPADA}"(\$(?:\{PWD\}|PWD|__RAIZ__)(?:\/\.?)?)"`, "g");
/** Uma palavra simples citada (`"."`, `"/abs/repo"`): sem espacos, expansoes nem separadores, as aspas nao mudam nada. */
const PALAVRA_CITADA = new RegExp(String.raw`${NAO_ESCAPADA}(["'])([^\s"'$\x60\\;&|<>()]*)\1`, "g");
/** Uma continuacao de linha (a barra nao escapada antes da mudanca de linha): a shell junta as duas linhas. Tambem do
 *  `checkout-raiz.mjs` (#711). */
export const CONTINUACAO = new RegExp(String.raw`${NAO_ESCAPADA}\\\r?\n`, "g");

/** Uma redireccao (`2>/dev/null`, `>`, `&>`, `2>&1`); sozinha, o alvo e a palavra seguinte. Tambem do `checkout-raiz.mjs`. */
export const REDIRECCAO = /^(?:\d*|&)[<>]{1,2}[&|!]?/;
/** O que fica antes do verbo e nao e ele: uma atribuicao, um grupo, uma negacao, um `exec`. */
const ANTES_DO_VERBO = /^(?:[A-Za-z_]\w*=.*|\{|!|exec)$/;
/** As opcoes do `rsync` com o valor na palavra seguinte (`--exclude node_modules`): o valor nao e um operando. */
const RSYNC_COM_VALOR = new Set(["--exclude", "--include", "--filter", "--exclude-from", "--include-from", "--files-from", "-e", "--rsh", "-f"]);

/** Uma opcao curta agrupada (`-av`, `-xzf`, `-Z1`) com alguma destas letras? */
const temCurta = (args, letras) => args.some((a) => /^-[A-Za-z0-9]+$/.test(a) && [...letras].some((l) => a.includes(l)));

/** Os valores de uma opcao: `-C X`, `-CX`, `--directory X`, `--directory=X`, e no fim de um grupo (`-rt X`, `-xzC X`). */
function valores(args, curta, longa) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === curta || a === longa || (/^-[A-Za-z]+$/.test(a) && a.endsWith(curta.slice(1)))) {
      if (args[i + 1] !== undefined) out.push(args[++i]);
    } else if (longa && a.startsWith(`${longa}=`)) out.push(a.slice(longa.length + 1));
    else if (curta && a.startsWith(curta) && !a.startsWith("--")) out.push(a.slice(curta.length));
  }
  return out;
}

/** Os operandos (o que nao e opcao), sem o valor das opcoes de `comValor`. */
function operandos(args, comValor = new Set()) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    if (comValor.has(args[i])) i++;
    else if (!args[i].startsWith("-")) out.push(args[i]);
  }
  return out;
}

/** Uma origem que traz o CONTEUDO de uma pasta (`x/`, `x/.`, `x/*`, `.`, `..`), uma desconhecida (uma variavel, uma
 *  palavra citada que o `semCitacoes` apagou) ou a propria fronteira. Sem isto, `cp -R docs .` (cria `./docs`) negava. */
const trazConteudo = (o) => /\/\.?$|\*$|^\.{1,2}$|^["$]|(?:^|\/)\.(?:claude|githooks)$/.test(o);

/** O destino do `cp`/`rsync`: o `-t` ou o ultimo operando, se alguma origem trouxer conteudo; senao, nenhum. */
function destinoDaCopia(args, comValor) {
  const t = valores(args, "-t", "--target-directory");
  const ops = operandos(args, comValor);
  // Sem `-t`, as origens sao todos os operandos menos o ultimo (com um so, nenhuma: nao ha copia).
  const origens = t.length ? ops.filter((o) => !t.includes(o)) : ops.slice(0, -1);
  return origens.some(trazConteudo) ? (t.length ? t : [ops.at(-1)]) : [];
}

/** Os destinos de um comando que copia uma arvore; `[]` se nao copia nenhuma. */
export function destinos(toks) {
  let i = 0;
  while (i < toks.length && ANTES_DO_VERBO.test(toks[i])) i++;
  const verbo = (toks[i] ?? "").replace(/^\\/, "").replace(/^.*\//, "");
  const args = [];
  // Sem as redireccoes: em `cp -R x/. . 2>/dev/null` o ultimo operando era o `2>/dev/null` (o 1.o leitor do PR).
  for (let k = i + 1; k < toks.length; k++) {
    const m = toks[k].match(REDIRECCAO);
    if (!m) args.push(toks[k]);
    else if (m[0].length === toks[k].length) k++;
  }
  const longa = (...ls) => args.some((a) => ls.includes(a));
  if (verbo === "cp") return temCurta(args, "rRa") || longa("--recursive", "--archive") ? destinoDaCopia(args) : [];
  if (verbo === "rsync") {
    // Um ensaio (`-n`, `--dry-run`) ou uma lista nao escrevem nada.
    if (temCurta(args, "n") || longa("--dry-run", "--list-only")) return [];
    return temCurta(args, "ra") || longa("--recursive", "--archive") ? destinoDaCopia(args, RSYNC_COM_VALOR) : [];
  }
  if (verbo === "ditto") return ((ops) => (ops.length >= 2 ? [ops.at(-1)] : []))(operandos(args));
  if (/^(?:g|bsd)?tar$/.test(verbo)) {
    // O modo antigo sem hifen (`tar xzf a.tgz`) e o primeiro argumento. Para o stdout (`-O`) nao escreve nada.
    const extrai = longa("--extract", "--get") || temCurta(args, "x") || /^[A-Za-z]*x[A-Za-z]*$/.test(args[0] ?? "");
    if (!extrai || temCurta(args, "O") || longa("--to-stdout")) return [];
    const c = valores(args, "-C", "--directory");
    return c.length ? c : ["."];
  }
  if (verbo === "unzip") {
    // Listar, testar, mostrar ou mandar para o stdout nao escreve nada.
    if (temCurta(args, "lvtZpzc")) return [];
    const d = valores(args, "-d");
    return d.length ? d : ["."];
  }
  return [];
}

/**
 * Este comando copia uma arvore para a raiz do repo?
 * @param {string} texto o comando
 * @param {{raiz?: string, cwd?: string, prefixo?: string, home?: string}} ctx o da fronteira (`contextoFronteira()`)
 * @returns {boolean}
 */
export function copiaParaARaiz(texto, ctx = {}) {
  // A continuacao sai sem deixar nada: a shell junta as duas linhas (`c\<LF>p -R x/. .` e um `cp`; 2.o leitor do #711).
  const junto = texto.replace(CONTINUACAO, "");
  if (!VERBOS.test(junto)) return false;
  let achou = false;
  // O `if (!achou)` e o que faz a cadeia negar: sem ele, o comando seguinte (`cp -R x/. . && ls`) repunha o `false`.
  const visita = (toks, dir) => {
    // Sem a barra final (`./`, `$PWD/`): o `relativo` le `./` como `./`, e nao como a raiz.
    if (!achou) achou = destinos(toks).some((d) => relativo(d.replace(/(?<=.)\/+$/, ""), dir, ctx) === "");
  };
  const lido = raizEscrita(junto).replace(RAIZ_CITADA, "$1").replace(PALAVRA_CITADA, "$2");
  normalizaCaminhos(semCitacoes(lido), { ...ctx, visita });
  return achou;
}
