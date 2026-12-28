/**
 * Os pares da varredura do guard dos BRANCHES que o #704 e o #709 fecharam — {{PROJECT_NAME}}
 *
 * O `/audit` da v0.64.1 achou, a correr o hook, cinco formas de o guard falhar aberto: a cabeca de um heredoc (`${SHELL}
 * <<EOF`), o valor de uma atribuicao com mais de duas palavras, uma sequencia de chavetas acima de 2^53, o repo dado pelo
 * ambiente (`GIT_DIR=`) e as abreviaturas do `push` (`--de`, `--mirr`). Os dois leitores do PR acharam a regressao da
 * palavra (a barra) e onze vizinhas: o valor colado a uma flag, os espacos escapados, o `git -c "a b"`, o resto da linha do
 * `<<`, a crase e a cabeca opaca antes do ultimo comando. Cada par desliga uma dessas correcoes; o vermelho de cada um esta
 * nos `tests-*.mjs` do `test-hooks` (os `#704`, e o controlo do `script` do PR 1b do #607, no do `soCabeca`).
 *
 * A parte do `pares-hooks.mjs` porque ele estava a 499 linhas (o Guard 17); o `pares-hooks.mjs` junta-os no fim do bloco
 * dele, depois dos das chavetas, logo continuam contiguos com os outros pares dos hooks. O par da cabeca opaca do #607 (o
 * `|| opaca(equals)`) mudou-se para aqui com o codigo que o substituiu.
 *
 * Fica SEM par, e e dito: o `?? idx[i]` do `limposDaPalavra` (a aspa que nao fecha): o par do `return null;` do
 * `fimDaPalavra`, no `pares-hooks.mjs`, desliga o mesmo caminho pelos dois lados.
 *
 * Nao tem sitios de recusa — e uma tabela. O formato de cada entrada esta no `pares.mjs`.
 */
const H = ".claude/hooks/";
const SUITE = ".claude/hooks/tests/test-hooks.mjs";

export const PARES_DO_GUARD_DOS_BRANCHES = [
  // A cabeca de um heredoc: a do preambulo (em qualquer comando dele), cada comando do pipe a jusante (so ate ao `;`), as
  // expansoes como o token opaco, e o resto da linha do `<<` como comando.
  ...[[/ \|\| opaca\(equals\);/, ";"],
    [/(?<=const opaca = \(equals\) => )\(aVista\(equals\)\.length === 0 && temCabecaOpaca\(preambulo, equals\)\)/, "false"],
    [/aJusantes\.some\(\(p\) => temCabecaOpaca/, "aJusantes.slice(0, 1).some((p) => temCabecaOpaca"],
    [/(?<=\.slice\(1\)\.map\(\(p\) => )p\.split\(\/\[;&\]\/\)\[0\]/, "p"],
    [/comandosSimples\(t, \{ opaco: true \}\)\.some/, "comandosSimples(t, { opaco: true }).slice(-1).some"],
    [/comandosSimples\(t, \{ opaco: true \}\)/, "comandosSimples(t)"], [/(?<=^ {6}return )`.+`(?=;$)/, "preambulo"],
    // As abreviaturas do `push`, onde o guard as le: o `--mirr` no `eForce`.
    [/^ {8}ehMirror\(a\)$/, "        false"]]
    .map(([sinal, neutro]) => ({ alvo: `${H}guard-protected-branch.mjs`, suite: SUITE, sinal, neutro })),
  // ... e a cabeca le-se SO pela cabeca (um wrapper opaco nao conta: `script -q /tmp/log cat <<EOF` e texto), com o ambiguo
  // a contar; a crase so no modo opaco. A palavra: a barra, o espaco escapado, a atribuicao e o valor nos dois sitios, o
  // valor colado a uma flag nos dois sitios, e o valor das flags globais do `git`.
  ...[[/if \(soCabeca && WRAPPERS_OPACOS\.has\(base\)\) \{/, "if (false) {"],
    [/comandoOpaco\(seg, equals, true\) !== false/, "comandoOpaco(seg, equals, true) === true"],
    [/const expansao = opaco \? EXPANSOES_E_CRASES : EXPANSOES;/, "const expansao = EXPANSOES;"],
    [/if \(barra && c === .{4} && aspa !== .{3}\) \{ j\+\+; continue; \}/, ";"], [/if \(!aspa && j === w\.length\) return k;/, "if (!aspa) return k;"],
    [/if \(ATRIBUICAO_LARGA\.test\(t\)\) \{ toks = toks\.slice\(palavra\(\)\);/, "if (ATRIBUICAO_LARGA.test(t)) { toks = toks.slice(1);"],
    [/^ {8}toks = toks\.slice\(palavra\(\)\);$/, "        toks = toks.slice(1);"],
    [/if \(ATRIBUICAO_LARGA\.test\(t\)\) \{ i \+= resto\(\);/, "if (ATRIBUICAO_LARGA.test(t)) {"],
    [/\{ i \+= resto\(\); anteriorEraFlag = false; continue; \}/, "{ anteriorEraFlag = false; continue; }"],
    [/toks = toks\.slice\(depoisDeSu \|\| viuWrapperOpaco \? 1 : palavra\(\)\)/, "toks = toks.slice(1)"],
    [/if \(t\.startsWith\(.{3}\)\) \{ i \+= resto\(\); anteriorEraFlag = true;/, "if (t.startsWith(\"-\")) { anteriorEraFlag = true;"],
    [/\? 1 \+ palavraEm\(i \+ 1\) : palavraEm\(i\);/, "? 2 : 1;"]]
    .map(([sinal, neutro]) => ({ alvo: `${H}lib/invocacoes-git.mjs`, suite: SUITE, sinal, neutro })),
  // O repo dado pelo ambiente: cada forma, e a ligacao ao conjunto dos directorios.
  ...[[/(?<=const DIR_GIT_ENV = String\.raw)`.+`(?=;)/, "`(?!)`"], [/(?<=const DIR_CHDIR = String\.raw)`.+`(?=;)/, "`(?!)`"],
    [/(?<=const DIR_SUDO = String\.raw)`.+`(?=;)/, "`(?!)`"], [/, \.\.\.cmd\.matchAll\(DIR_DO_AMBIENTE\)/, ""]]
    .map(([sinal, neutro]) => ({ alvo: `${H}lib/diretorios.mjs`, suite: SUITE, sinal, neutro })),
  // As abreviaturas: o prefixo aceite, nao so a palavra inteira; e o `--de` no `temDelete` partilhado.
  ...[[/(?<=export const ehDelete = \(a\) => )a\.length >= 4 && .{10}\.startsWith\(a\)/, 'a === "--delete"'],
    [/(?<=export const ehMirror = \(a\) => )a\.length >= 3 && .{10}\.startsWith\(a\)/, 'a === "--mirror"'],
    [/(?<=export const temDelete = \(args\) => args\.some\(\(a\) => )ehDelete\(a\) \|\| /, ""]]
    .map(([sinal, neutro]) => ({ alvo: `${H}lib/verbos-git.mjs`, suite: SUITE, sinal, neutro })),
  // #709: o prefixo de 3+ (sem o `=valor`) e cada ligacao dele as tabelas; o `-f` do `switch` e o `-c<nome>` colado que nao
  // o e; o `-C` e o um-so-nome do `branch` (e o destino do `-C`, que guarda o `git branch -C main backup`), e o valor
  // separado do `--sort`/`--format` que nao e um nome; a normalizacao do `switch`/`tag`/`symbolic-ref`.
  // O vermelho de cada um esta no `tests-guard-abreviaturas.mjs` (e o `-Cmain`/`-df` no `tests-bypasses.mjs`).
  ...[[/return nome\.length >= 3 && longa\.startsWith\(nome\);/, "return nome === longa;"],
    [/const nome = a\.split\(.{3}\)\[0\];/, "const nome = a;"],
    [/\/\^-\[Cf\]\$\/\.test\(a\) \|\| /, "/^-C$/.test(a) || "],
    [/\[.{9}, .{16}, .{19}\]\.some\(\(l\) => prefixoDe\(l\)\(a\)\)/, "false"],
    [/ctx\?\.normalizaFlags\?\.\(args\.map\(\(a\) => \(\/\^-c\.\/\.test\(a\) \? .{4} : a\)\)\) \?\? args/, "args"],
    [/(?<=normalizaFlags\?\.\()args\.map\(\(a\) => \(\/\^-c\.\/\.test\(a\) \? .{4} : a\)\)/, "args"],
    [/ && !\(i > 0 && consome\(args\[i - 1\]\)\)/, ""],
    [/(?<=return alvos\.length <= 1) \|\| alvos\.some\(protegido\)/, ""],
    [/(?<=return forca && \()alvos\.length === 0 \|\| /, ""],
    [/ \|\| \(longa !== undefined && prefixoDe\(longa\)\(a\)\)/, ""],
    [/tem\(\/\^-\[fDMC\]\$\/, /, "tem(/^-[fDM]$/, "],
    [/return alvos\.length <= 1 \|\| alvos\.some\(protegido\);/, "return alvos.some(protegido);"],
    [/protegido\(alvos\[alvos\.length - 1\]\)/, "alvos.some(protegido)"],
    [/(?<=tag: \(args, ctx\) => )\(ctx\?\.normalizaFlags\?\.\(args\) \?\? args\)/, "(args)"],
    [/ \|\| prefixoDe\(.{10}\)\(a\)(?= \|\| prefixoDe)/, ""],
    [/ \|\| prefixoDe\(.{9}\)\(a\)\),$/, "),"],
    [/(?<=^ {4}if \()\(ctx\?\.normalizaFlags\?\.\(args\) \?\? args\)(?=\.some)/, "(args)"],
    [/ \|\| prefixoDe\(.{10}\)\(a\)\)\) return true;/, ")) return true;"],
    [/(?<=export const ehPrune = )prefixoDe\(.{9}\)/, '(a) => a === "--prune"']]
    .map(([sinal, neutro]) => ({ alvo: `${H}lib/verbos-git.mjs`, suite: SUITE, sinal, neutro })),
  // ... o `--prune` no guard (em qualquer branch), e as tres formas novas do directorio dado pelo ambiente.
  { alvo: `${H}guard-protected-branch.mjs`, suite: SUITE, sinal: /if \(inv\.verbo === .{6} && inv\.args\.some\(ehPrune\)\)/, neutro: "if (false)" },
  ...[[/(?<=const DIR_CHDIR_PREFIXO = String\.raw)`.+`(?=;)/, "`(?!)`"], [/(?<=const DIR_SUDO_GRUPO = String\.raw)`.+`(?=;)/, "`(?!)`"],
    [/(?<=const DIR_ENV_GRUPO = String\.raw)`.+`(?=;)/, "`(?!)`"]]
    .map(([sinal, neutro]) => ({ alvo: `${H}lib/diretorios.mjs`, suite: SUITE, sinal, neutro })),
  // A sequencia acima de 2^53: sem o tecto, o expansor esgota a memoria (o hook morre, e um hook que morre PERMITE).
  { alvo: `${H}lib/chavetas.mjs`, suite: SUITE, sinal: /if \(!\[a, b, passo\]\.every\(Number\.isSafeInteger\)\) throw DEMAIS;/, neutro: ";" },
];
