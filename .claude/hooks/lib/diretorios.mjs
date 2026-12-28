/**
 * Os directorios onde um comando corre o `git` — {{PROJECT_NAME}}
 *
 * NAO e um hook: e o `diretorios()` do `guard-protected-branch.mjs`, que saiu dele no #680 (o guard estava nas 499 linhas).
 * O guard decide o branch pelo directorio do `git`: o `cwd` do payload e cada `cd`/`pushd`/`-C`/`--git-dir`/`--work-tree` do
 * comando — e, desde o #704, o do AMBIENTE dele (`GIT_DIR=`/`GIT_WORK_TREE=`, `env --chdir`, `sudo -D`; desde o #709, os
 * prefixos do `--chdir` e os grupos `sudo -nD`/`env -iC`). Seguir um `cd` so
 * ACRESCENTA directorios (o `cwd` fica sempre, e o guard nega se QUALQUER for protegido): ler a mais so nega a mais.
 *
 * PORQUE MUDOU (#680): medido a 8 dez com o hook real e o efeito em bash e zsh, 28 formas faziam um commit no protegido a
 * partir de um branch de feature: o `~`/`$HOME`/`${HOME}`/`~+` nunca expandiam (o caminho ia cru para o `git -C`, sem shell),
 * a captura cortava `"$HOME"/main` no fecho das aspas, o `cd` sem argumento (a HOME) nao contava, e cada `cd` resolvia-se
 * sozinho contra o `cwd` — `cd .. && cd main`, `git -C ~ -C main` e `cd ~ && bash -c 'cd main && …'` passavam.
 */
import { realpathSync, statSync } from "fs";
import { homedir } from "os";
import { posix } from "path";
import { expandeInicio } from "./caminhos.mjs";
import { limpo } from "./invocacoes-git.mjs";
import { CHAVES } from "./posicao.mjs";
import { MODIFICADORES_ZSH } from "./fronteira-dados.mjs";

/** Cada directorio distinto e um `git` (9k eram 44 s, leitura do #226): o guard nega acima disto. */
export const MAX_DIRETORIOS = 50;

/** O que pode vir antes de um `cd` que ainda o corre (#606): os modificadores do zsh (a lista unica) e o `builtin`/`command`.
 *  Sem isto, `noglob cd <repo em main> && git commit` lancado de um branch de feature julgava o branch da feature (o 1.o
 *  leitor do #606); o `builtin cd`/`command cd` ja tinham a mesma falha. E o `repeat <contagem>` (#640), com qualquer contagem:
 *  seguir um `cd` so ACRESCENTA directorios (o `cwd` fica sempre), logo ate o `repeat 0` so nega mais. As alternativas da
 *  contagem sao DISJUNTAS pelo 1.o caracter: com `\S+` e `"..."` a casarem o mesmo `"1"`, cada `repeat` tinha duas leituras, e
 *  o retrocesso de um match que falha era exponencial — na thread principal, abaixo dos 4000 caracteres (a 3.a auditoria). */
const CONTAGEM_DO_CD = String.raw`(?:"[^"]*"|'[^']*'|\$\(\([^)]*\)\)|\$\((?!\()[^)]*\)|\$\{[^}]*\}|\$\w+|[^\s"'$]\S*)`;
/** Fora do template de baixo, para ter par na varredura (que le os templates em branco; o 1.o leitor do #640). */
const REPEAT_DO_CD = `|repeat\\s+` + CONTAGEM_DO_CD;
/** O que vem antes de um `cd` que ainda corre na shell atual (#666): as palavras-chave da lista unica (`CHAVES`), varias
 *  seguidas (`if ! cd`, `then if cd`; os dois leitores do PR), o `time` (com o `-p`) e as atribuicoes (`X=1 cd`). So depois de
 *  um separador, para uma mensagem que diga "... if cd x" nao mandar o guard a `x`. Fora do template, para ter par na varredura. */
const PALAVRA_ANTES_DO_CD = `(?:(?:${[...CHAVES].map((w) => w.replace(/[\\^$.*+?()[\]{}|!]/g, "\\$&")).join("|")}|time(?:\\s+-p)?|\\w+=(?:"[^"]*"|'[^']*'|[^\\s"';&|()]*))\\s+)*`;
const ANTES_DO_CD = String.raw`(?:(?:${[...MODIFICADORES_ZSH, "builtin", "command"].join("|")}${REPEAT_DO_CD})\s+)*`;
/** Uma PALAVRA da shell: partes citadas e nao citadas seguidas (#680: `"$HOME"/main` era cortado no fecho das aspas). */
const PALAVRA = String.raw`(?:"[^"]*"|'[^']*'|\\.|[^\s;&|()<>\\"'])+`;
/** Um `-C`/`--git-dir`/`--work-tree` e o caminho dele. */
const OPCAO_DIR = new RegExp(String.raw`(?:-C|--git-dir=?|--work-tree=?)\s*(${PALAVRA})`, "g");
/** O directorio dado pelo AMBIENTE do comando (#704): o `GIT_DIR=`/`GIT_WORK_TREE=` de uma atribuicao (tambem depois de
 *  `env`, `export` ou outra atribuicao), o `--chdir` do `env`/`sudo`, e o `-D` numa cadeia de flags do `sudo`. O branch
 *  julgado era o do `cwd`, e o commit caia noutro repo. Sem `\s*` depois do `=`: `GIT_DIR= git` capturava o `git`. Uma
 *  constante por forma, para cada uma ter o seu par na varredura (que le os templates em branco). */
const DIR_GIT_ENV = String.raw`(?:^|[\s;&|("'])GIT_(?:DIR|WORK_TREE)=`;
const DIR_CHDIR = String.raw`--chdir(?:=|\s+)`;
// #709: o `getopt_long` aceita qualquer prefixo sem ambiguidade (`env --ch=`; no `sudo`, `--chd`), e o curto vem num grupo de
// flags (`sudo -nD /repo`; `env -iC /repo`, medido no macOS a mudar de directorio). Ler a mais so nega a mais. O `C`/`D` do
// grupo e o PRIMEIRO (o `getopt` da-lhe o resto do token: `env -iCmyCode` vai para `myCode`, medido), e o nome pode vir
// depois de um caminho ou de uma aspa (`/usr/bin/env`, `"env"`; o 1.o leitor do PR).
const DIR_CHDIR_PREFIXO = String.raw`--c(?:h(?:di?)?)?(?:=|\s+)`;
const DIR_SUDO = String.raw`(?:^|[\s;&|(])sudo(?:\s+-[^\sD]\S*(?:\s+[^-\s]\S*)?)*\s+-D\s*`;
const DIR_SUDO_GRUPO = String.raw`(?:^|[\s;&|(/"'])sudo["']?(?:\s+-[^\sD]\S*(?:\s+[^-\s]\S*)?)*\s+-[a-zA-Z]+?D\s*`;
const DIR_ENV_GRUPO = String.raw`(?:^|[\s;&|(/"'])env["']?(?:\s+-[^\sC]\S*(?:\s+[^-\s]\S*)?)*\s+-[a-zA-Z]+?C\s*`;
const DIR_DO_AMBIENTE = new RegExp(
  `(?:${DIR_GIT_ENV}|${DIR_CHDIR}|${DIR_CHDIR_PREFIXO}|${DIR_SUDO}|${DIR_SUDO_GRUPO}|${DIR_ENV_GRUPO})(${PALAVRA})`, "g");
/** Um `cd`/`pushd` em posicao de comando (#227: o caminho para nos separadores), com as flags (`-P`, `-L`, `-e`, `-@`, `-q`,
 *  `-s`, `--`, e a linha continuada), e o caminho — ou NENHUM: o `cd` sozinho e a HOME (o `(?=...)` e o fim do comando). O
 *  `pushd` sozinho troca o topo da pilha: lido como a HOME, a mais (so nega a mais). */
const CD = new RegExp(String.raw`(?:(?:^|[;&|({\n)])\s*|\b(?:then|do|else)\s+)${PALAVRA_ANTES_DO_CD}${ANTES_DO_CD}(?:cd|pushd)(?:(?:\s|\\\n)+(?:(?:-[PLe@qs]+|--)(?:\s|\\\n)+)*(${PALAVRA})|(?=\s*(?:$|[;&|)\n])))`, "g");
/** Um `CDPATH=` atribuido no comando (o do ambiente vem do processo do hook, que e o do utilizador). */
const CDPATH_NO_COMANDO = /(?:^|[\s;&|(])CDPATH=("[^"]*"|'[^']*'|[^\s;&|()]*)/g;

/** Fica por resolver (`~utilizador`, `$OUTRA`, `$(...)`): o `git -C` falha e o guard nao decide por ele — contornos. */
const CRU = /^[~$]/;

/** A palavra, resolvida contra o directorio `dir` — os candidatos, por normalizar (o `..` le-se de duas maneiras: ver o
 *  `alcanca`). `null`: o `cd` sem argumento (a HOME). */
function resolve(palavra, dir, { home, cdpath }) {
  if (palavra === null) return home ? [home] : [];
  // O `~+` e o `$PWD` (o `~-` e o `$OLDPWD` ficam com o #684).
  const t0 = limpo(palavra).replace(/^~\+(?=\/|$)/, "$PWD");
  // `cd -P`/`cd --` sem caminho (a flag ficou na captura): a HOME, como o `cd` sozinho. O `cd -` volta a um ja visitado.
  if (/^(?:-[PLe@qs]+|--)$/.test(t0)) return home ? [home] : [];
  if (!t0 || t0.startsWith("-")) return [];
  const t = expandeInicio(t0, { home, dir });
  if (t === null) return [];
  if (t.startsWith("/") || CRU.test(t)) return [t];
  // Um relativo contra uma base crua nao e caminho nenhum (`posix.join("$(pwd)", "../x")` dava `x`, que o `git -C`
  // resolvia contra o processo — o 1.o leitor do PR): a rede contra o `inicio` cobre-o.
  if (CRU.test(dir)) return [];
  // O `CDPATH` (o do ambiente e o do comando) so vale para um nome que nao comeca por `.` (como a shell).
  return [dir, ...(t.startsWith(".") ? [] : cdpath)].map((c) => `${c}/${t}`);
}

/** O caminho FISICO (`realpath`), ou `null` se nao existe. */
const fisicoReal = (d) => {
  try {
    return realpathSync.native(d);
  } catch {
    return null;
  }
};

/** Uma pasta que existe (o `git -C` de uma que nao existe nao decide nada). */
const ehPasta = (d) => {
  try {
    return statSync(d).isDirectory();
  } catch {
    return false;
  }
};

/** Os directorios que o comando pode visitar: o `cwd` (ou o do processo, sem ele) e, pela ORDEM do texto, cada caminho de
 *  um `cd`/`pushd`/`-C`/`--git-dir`/`--work-tree` resolvido contra TODOS os directorios ja visitados — e so o que EXISTE.
 *
 *  PORQUE TODOS (#680, quatro leitores do PR): o directorio da shell em cada momento e um ja visitado, ou um caminho
 *  resolvido a partir dele. Um `cd -`, um `popd` (a qualquer profundidade da pilha), o fim de um subshell `( )`, um `cd`
 *  num pipeline, um `if` que nao corre, o `-C` que so vale no seu `git` — todos voltam a um JA visitado. Por inducao, o
 *  conjunto contem sempre o directorio real. Modelar cada construcao (uma base, a pilha, a profundidade dos parenteses)
 *  nao convergia: cada leitor achava a seguinte. E o `main`, que resolvia cada caminho so contra o `cwd`, e um caso
 *  particular: nunca se le menos do que ele.
 *  O custo: so entra o que existe (um `cd` que falha deixa a shell onde estava, e ja esta no conjunto), logo o conjunto
 *  cresce com pastas reais; acima do `MAX_DIRETORIOS` o guard nega (um falso alarme possivel num script longo de `cd`, do
 *  lado seguro).
 *  `base`: os directorios de um texto de fora (um corpo de `bash -c` herda-os: `cd ~ && bash -c 'cd main && git commit'`).
 *  Nunca lista vazia, que PERMITIA. */
export function diretorios(cmd, cwd, { base = [], home = homedir(), cdpath = process.env.CDPATH, existe = ehPasta, fisico = fisicoReal } = {}) {
  // A base: o `cwd` do payload, ou o do processo SEM ele (antes, um relativo ia cru para o `git -C` e resolvia-se contra o
  // processo). Nunca os dois juntos: nos testes o processo corre no repo (num push ao `main`, no protegido) e cada fixture negava.
  // `||`, nao `??`: um `cwd` vazio tambem cai no do processo (com `""`, `cd sub` dava `/sub` — o 5.o leitor do PR).
  const inicio = [...new Set([cwd || process.cwd(), ...base])];
  const doCdpath = (cdpath ?? "").split(":");
  for (const m of cmd.matchAll(CDPATH_NO_COMANDO)) doCdpath.push(...limpo(m[1]).split(":"));
  // Sem repetidos: `CDPATH=/:/:/...` multiplicava os `statSync` de cada `cd` (o 1.o leitor do PR).
  const caminhos = [...new Set(doCdpath.filter((c) => c.startsWith("/")))];
  const achados = [...[...cmd.matchAll(OPCAO_DIR), ...cmd.matchAll(DIR_DO_AMBIENTE)].map((m) => ({ i: m.index, p: m[1] })), ...[...cmd.matchAll(CD)].map((m) => ({ i: m.index, p: m[1] ?? null }))]
    .sort((a, b) => a.i - b.i);
  // O que um caminho alcanca a partir de `a`: so o que EXISTE, ou o que fica cru (como antes). O `..` le-se das DUAS
  // maneiras: lexical, como o `cd` da shell, e fisica, como o `git -C` e o `cd -P` (depois de um symlink sao pastas
  // diferentes; o 3.o leitor do PR) — a mais, so nega a mais. A fisica tambem tem de ser uma pasta (o 4.o leitor).
  const alcanca = (p, a) => resolve(p, a, { home, cdpath: caminhos }).flatMap((d) => {
    if (!d.startsWith("/")) return [d];
    const n = posix.normalize(d);
    const f = d.includes("..") ? fisico(d) : null;
    return [n, ...(f && f !== n ? [f] : [])].filter(existe);
  });
  const dirs = new Set(inicio);
  for (const { p } of achados) {
    // Contra TODOS os visitados ate aqui (a copia: os deste passo so contam no seguinte).
    for (const a of [...dirs]) for (const d of alcanca(p, a)) dirs.add(d);
    if (dirs.size > MAX_DIRETORIOS) break;
  }
  return [...dirs];
}
