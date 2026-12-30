/**
 * Os pares da varredura da COPIA PARA A RAIZ que o #705 fechou — {{PROJECT_NAME}}
 *
 * O `/audit` da v0.64.1 (o M2) mediu 17 formas de copiar uma arvore para a raiz do repo (`cp -R`, `rsync -a`, `tar -x`,
 * `unzip`) que reescreviam o `.claude/` sem o nomear, e passavam. Os dois leitores do PR acharam mais formas (uma
 * redireccao no fim, a continuacao de linha, o destino citado, o que vem antes do verbo) e negacoes a mais (`cp -R docs .`).
 * Cada par desliga uma peca do `lib/copia-raiz.mjs` ou a ligacao dela (o `julgaUm`, o directorio de cada comando no
 * `normalizaCaminhos`, a nota da razao); o vermelho de cada um esta no `tests-copia-raiz.mjs` do `test-hooks`.
 * Tambem os da excecao do guard dos textos publicos (o Baixo do mesmo M2): a classificacao grosseira do `catch`, nos dois
 * sentidos; o `negar(` dele ja e um sitio do par de todos os `negar(` do hook, no `pares-hooks.mjs`. O vermelho destes
 * esta no `tests-textos-publicos-falha.mjs`.
 *
 * A parte do `pares-hooks.mjs`, que ficou a 500 linhas (o limite do Guard 17) so com a linha que o junta: o proximo par
 * dos hooks ja nao cabe la. As strings do alvo leem-se mascaradas (o `semStrings`), por isso o conteudo delas e `.{n}`.
 *
 * Fica SEM par, e e dito: o portao `if (!VERBOS.test(texto))` (so poupa trabalho; o par do `VERBOS` desliga-o pelo outro
 * lado), e cada alternativa do `trazConteudo` (um par troca o regex inteiro pelo da barra final).
 *
 * Nao tem sitios de recusa — e uma tabela. O formato de cada entrada esta no `pares.mjs`.
 */
const H = ".claude/hooks/";
const SUITE = ".claude/hooks/tests/test-hooks.mjs";

export const PARES_DA_COPIA_PARA_A_RAIZ = [
  // O verbo e o que o torna uma copia de ARVORE, e o que nao escreve nada (o ensaio do `rsync`, o `-O` do `tar`, a lista
  // do `unzip`).
  ...[[/(?<=if \(verbo === .{4}\) return )temCurta\(args, .{5}\) \|\| longa\(.{13}, .{11}\) \? destinoDaCopia\(args\) : \[\]/, "destinoDaCopia(args)"],
    [/if \(temCurta\(args, .{3}\) \|\| longa\(.{11}, .{13}\)\) return \[\];/, ";"],
    [/(?<=return )temCurta\(args, .{4}\) \|\| longa\(.{13}, .{11}\) \? destinoDaCopia\(args, RSYNC_COM_VALOR\) : \[\]/, "destinoDaCopia(args, RSYNC_COM_VALOR)"],
    [/if \(verbo === .{7}\) return /, "if (false) return "],
    [/if \(!extrai \|\| /, "if ("],
    [/(?<=if \(!extrai \|\| )temCurta\(args, .{3}\) \|\| longa\(.{13}\)/, "false"],
    [/(?<=const extrai = )longa\(.{11}, .{7}\) \|\| /, ""],
    [/\/\^\[A-Za-z\]\*x\[A-Za-z\]\*\$\/\.test\(args\[0\] \?\? .{2}\)/, "false"],
    [/if \(temCurta\(args, .{9}\)\) return \[\];/, ";"],
    // O que se le antes do verbo (as atribuicoes, o grupo, o `\`, o caminho) e as redireccoes.
    [/while \(i < toks\.length && ANTES_DO_VERBO\.test\(toks\[i\]\)\) i\+\+;/, ";"],
    [/\.replace\(\/\^\\\\\/, .{2}\)/, ""],
    [/\.replace\(\/\^\.\*\\\/\/, .{2}\)/, ""],
    [/const m = toks\[k\]\.match\(REDIRECCAO\);/, "const m = null;"],
    [/else if \(m\[0\]\.length === toks\[k\]\.length\) k\+\+;/, ";"],
    // A origem que traz CONTEUDO, as origens com `-t`, e os valores do `rsync`.
    [/(?<=return )origens\.some\(trazConteudo\) \? \(t\.length \? t : \[ops\.at\(-1\)\]\) : \[\]/, "t.length ? t : [ops.at(-1)]"],
    [/(?<=const trazConteudo = \(o\) => )\/.+\/(?=\.test\(o\))/, "/\\/\\.?$/"],
    [/(?<=const origens = )t\.length \? ops\.filter\(\(o\) => !t\.includes\(o\)\) : /, ""],
    [/if \(comValor\.has\(args\[i\]\)\) i\+\+;/, "if (false) i++;"],
    // O destino: o `cwd` quando o `tar`/`unzip` nao dizem outro, e os valores das opcoes (no fim de um grupo, com `=`, colado).
    [/return c\.length \? c : \[.{3}\];/, "return c;"],
    [/return d\.length \? d : \[.{3}\];/, "return d;"],
    [/ \|\| \(\/\^-\[A-Za-z\]\+\$\/\.test\(a\) && a\.endsWith\(curta\.slice\(1\)\)\)/, ""],
    [/else if \(longa && a\.startsWith\(.{11}\)\) out\.push/, "else if (false) out.push"],
    [/else if \(curta && a\.startsWith\(curta\) && !a\.startsWith\(.{4}\)\) out\.push/, "else if (false) out.push"],
    // Como o texto se le: os verbos, a continuacao, a raiz e as palavras citadas, a aspa escapada, a barra final, a cadeia.
    [/(?<=const VERBOS = )\/.+\/(?=;)/, "/(?!)/"],
    [/(?<=const junto = )texto\.replace\(CONTINUACAO, .{2}\)/, "texto"],
    [/\.replace\(RAIZ_CITADA, .{4}\)/, ""],
    [/\.replace\(PALAVRA_CITADA, .{4}\)/, ""],
    [/(?<=const NAO_ESCAPADA = String\.raw).+(?=;)/, "``"],
    [/d\.replace\(.+?\)(?=, dir, ctx\))/, "d"],
    [/if \(!achou\) achou = /, "achou = "]]
    .map(([sinal, neutro]) => ({ alvo: `${H}lib/copia-raiz.mjs`, suite: SUITE, sinal, neutro })),
  // A ligacao: o `julgaUm` pergunta, o `normalizaCaminhos` da o directorio de cada comando, e a razao diz que foi a copia.
  { alvo: `${H}lib/fronteira.mjs`, suite: SUITE, sinal: /if \(copiaParaARaiz\(texto, ctx\)\) return nega\(.{19}\);/, neutro: ";" },
  { alvo: `${H}lib/caminhos.mjs`, suite: SUITE, sinal: /ctx\.visita\?\.\(toks, dir\);/, neutro: ";" },
  { alvo: `${H}lib/fronteira-dados.mjs`, suite: SUITE, sinal: /\? NOTA_COPIA : /, neutro: '? "" : ' },
  // O `catch` dos textos publicos: sem a classificacao nega tudo (o `git status` com a analise avariada), e com ela vazia
  // deixa publicar.
  ...["/(?!)/", "/[\\s\\S]/"].map((neutro) => ({ alvo: `${H}guard-textos-publicos.mjs`, suite: SUITE, sinal: /(?<=const PODE_PUBLICAR = )\/.+\/(?=;)/, neutro })),
];
