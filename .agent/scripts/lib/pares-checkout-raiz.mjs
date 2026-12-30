/**
 * Os pares da varredura do CHECKOUT DA RAIZ que o #711 fechou — {{PROJECT_NAME}}
 *
 * O 1.o leitor do PR do #705 achou `git checkout tpl/main -- .`: reescreve o `.claude/` sem o nomear, pelo git em vez do
 * `cp`. Medido no `main` (`c05193f`), 41 formas passavam; os dois leitores do 1.o rascunho mediram mais 33, e a leitura
 * passou a falhar fechada (a adenda da Fase 0 no #711); os da 2.a leitura mediram mais 8, e os da 3.a (30 dez) o glob a
 * letra, o directorio e o binario. Cada par desliga uma peca do `lib/checkout-raiz.mjs` (a invocacao, o pathspec, a
 * fronteira, o directorio), do `lib/palavras-shell.mjs` (as palavras) ou do `lib/glob-git.mjs` (as fichas, a classe e o
 * automato), ou a ligacao dela (o `julga` da fronteira, a nota da razao); o vermelho de cada um esta no
 * `tests-checkout-raiz.mjs` do `test-hooks`. As strings do alvo leem-se mascaradas (o `semStrings`), por isso o conteudo
 * delas e `.{n}`, com as aspas.
 *
 * Fica SEM par, e e dito: o portao do texto sem `checkout`/`restore` (so poupa trabalho), o `prof < 3` (um tecto), o `ctx`
 * sem raiz (so os testes de outras suites), o `inicio` sem `cwd` (o `contextoFronteira` da-o sempre), o `LIMITE` (um
 * tecto), a memoria `LIDAS` (so poupa disco), o separador do `cabecasDesconhecidas` (so junta comandos que se julgam a
 * seguir), o texto cru das redireccoes do `cd` (`">x"` e um nome: nenhum comando real), o `git` que troca a cabeca (a
 * `invocacao` nao le o `ws[0]`), e o `r !== false` do `casa` (com o directorio desconhecido, o que casa `true` tambem casa
 * `null` pelo sufixo vazio). No glob: o `MAX_GLOB` e o fora do ASCII numa EXCLUSAO (`null` e `false` nao tiram), a barra no
 * fim (o padrao ja nao casava), a negacao que salta o `!` (le-se como membro, com o mesmo efeito nos casos), o `]` sem fecho
 * depois de um `[:` (a classe aborta de qualquer forma), a barra no fim de uma gama, o caminho que baixa no `icase` (os da
 * fronteira sao minusculos), a memoria `LIDOS` e a saida antecipada sem estados (so poupam trabalho). Nas palavras: o fecho
 * das expansoes (`ate`, `fimSubst`) que os pares das expansoes desligam pelo outro lado, e os cantos que nenhum comando real
 * escreve: o `~` sozinho, a aspa que nao fecha, as barras dentro do `$'...'`, o `:(` sem fecho, a `,`/`..` que a ref com
 * chavetas recusa (o `expandeShell` le essas), e o `normalize` do directorio desconhecido.
 *
 * Nao tem sitios de recusa — e uma tabela. O formato de cada entrada esta no `pares.mjs`.
 */
const H = ".claude/hooks/";
const SUITE = ".claude/hooks/tests/test-hooks.mjs";
const par = (alvo) => ([sinal, neutro]) => ({ alvo: `${H}lib/${alvo}`, suite: SUITE, sinal, neutro });

export const PARES_DO_CHECKOUT_DA_RAIZ = [
  ...[
    // As constantes: as magias, o que vem antes do `git` (e do `cd`), quem muda o directorio, os modos, o absoluto.
    [/(?<=const MAGIAS = )\/.+\/(?=;)/, "/(?!)/"],
    [/(?<=const TRANSPARENTES = )new RegExp\(.+\)(?=;)/, "/(?!)/"],
    [/(?<=const CD_CERTO = )\/.+\/s(?=;)/, "/(?!)/"],
    [/(?<=const MUDAM = )new Set\(\[.+\]\)/, "new Set()"],
    [/(?<=const MODO_PATHSPECS = )\/.+\/(?=;)/, "/(?!)/"],
    [/(?<=const ABSOLUTO = )\/.+\/(?=;)/, "/(?!)/"],
    [/(?<=const MUDA_DIR = )\/.+\/(?=;)/, "/(?!)/"],
    // A invocacao: a outra arvore, os modos globais, o `icase` global, as globais com valor, o `-C`, o verbo, o `--` e os
    // valores.
    [/if \(nome === .{13} \|\| nome === .{11}\) outra = true;/, ";"],
    [/if \(\/\^--\(\?:no\)\?glob-pathspecs\$\|\^--literal-pathspecs\$\/\.test\(nome\)\) semExc = true;/, ";"],
    [/if \(nome === .{19}\) icase = true;/, ";"],
    [/if \(GIT_GLOBAIS_COM_VALOR\.includes\(nome\) && !valor\) \{/, "if (false) {"],
    [/if \(nome === .{4}\) dirs\.push\(/, "if (false) dirs.push("],
    [/if \(!Object\.hasOwn\(COM_VALOR, verbo \?\? .{2}\)\) return null;/, ";"],
    [/if \(duplo\) depois\.push\(a\);/, "if (false) depois.push(a);"],
    [/else if \(a === .{4}\) duplo = true;/, "else if (false) duplo = true;"],
    [/const leva = .+;/, "const leva = false;"],
    [/p >= 0 && p === a\.length - 2 \?/, "false ?"],
    // O `-p`: a longa, a curta, e so as letras antes da que leva valor (`-b p` nao e um `-p`).
    [/\? prefixoDe\(.{9}\)\(o\) : /, "? false : "],
    [/ : curta\(o\)\)\);/, " : false));"],
    [/return l\.slice\(0, k < 0 \? l\.length : k\)\.includes\(.{3}\);/, "return l.includes(\"p\");"],
    // Os conjuntos: o `restore` sem ref, o `checkout` com `--`, a ref numa variavel, e o sem `--` (todos menos a ref).
    [/if \(verbo === .{9}\) return \[\[\.\.\.antes, \.\.\.depois\]\];/, ";"],
    [/if \(duplo\) return \[depois\];/, ";"],
    [/antes\[0\]\?\.startsWith\(DESCONHECIDA\) \? \[antes\.slice\(1\)\] : /, ""],
    [/, antes\.slice\(1\)\];/, "];"],
    // O `--staged`: so o `restore`, a lista fechada das longas e das curtas, e o `staged` exigido.
    [/if \(verbo !== .{9}\) return false;/, ";"],
    [/if \(prefixoDe\(.{10}\)\(o\)\) return \(staged = true\);/, ";"],
    [/return \[.+\]\.some\(\(l\) => prefixoDe\(l\)\(o\)\);/, "return true;"],
    [/if \(c === .{3}\) return true;/, ";"],
    [/else if \(c !== .{3}\) return false;/, "else if (false) return false;"],
    [/opcoes\.every\(permitida\) && staged/, "opcoes.every(permitida)"],
    // O pathspec: a palavra desconhecida (e a exclusao dela), a magia longa (desconhecida, exclusao, atributo, top, literal,
    // glob, icase) e a curta (exclusao, topo).
    [/if \(p\.startsWith\(DESCONHECIDA\)\) return .+;/, ";"],
    [/(?<=return )\/\^:\(\?:\\\/\*\[!\^\]\|\\\(exclude\)\//, "/(?!)/"],
    [/if \(!p\.startsWith\(.{3}\)\) return \{ resto: p \};/, ";"],
    [/if \(!magias\.every\(\(m\) => MAGIAS\.test\(m\)\)\) return \{ tudo: true \};/, ";"],
    [/const exclui = magias\.includes\(.{9}\);/, "const exclui = false;"],
    [/if \(magias\.some\(\(m\) => m\.startsWith\(.{7}\)\)\) return .+;/, ";"],
    [/top: tem\(.{5}\)/, "top: false"],
    [/literal: tem\(.{9}\)/, "literal: false"],
    [/glob: tem\(.{6}\)/, "glob: false"],
    [/icase: tem\(.{7}\)/, "icase: false"],
    [/exclui: \/\[!\^\]\/\.test\(curta\[1\]\)/, "exclui: false"],
    [/top: curta\[1\]\.includes\(.{3}\)/, "top: false"],
    // O alvo: a barra final, o directorio desconhecido (o `$PWD`, um absoluto, o `..` a mais, o `.`).
    [/(?<=const p = )resto\.replace\(.+\)(?=;)/, "resto"],
    [/if \(!dir\?\.startsWith\(DESCONHECIDO\)\) return/, "return"],
    [/(?<=const t = )p\.replace\(.+\)(?=;)/, "p"],
    [/if \(ABSOLUTO\.test\(t\)\) return relativo\(t, .{2}, ctx\);/, ";"],
    [/r\.replace\(\/\^\(\?:\\\.\\\.\(\?:\\\/\|\$\)\)\+\/, .{2}\)/, "r"],
    [/\.replace\(\/\^\\\.\$\/, .{2}\)/, ""],
    // O casamento: o topo de outro repo, a exclusao que nao se le, o desconhecido, o fora (e o glob que sai), o `icase`
    // (global e magia), o nome da fronteira com o directorio desconhecido (e nao com um absoluto, nem a partir da raiz), o
    // literal (a pasta e o que esta dentro) e o glob (tambem pela barra).
    [/dir === null \? null : /, ""],
    [/ \|\| l\.nada\) return false;/, ") return false;"],
    [/if \(l\.tudo\) return true;/, ";"],
    [/(?<=if \(a === null\) return )\/\[\*\?\[\]\/\.test\(l\.resto\) \? null : false/, "false"],
    [/icase \|\| (?=l\.icase;)/, ""],
    [/ \|\| l\.icase(?=;)/, ""],
    [/ \|\| !base\.startsWith\(DESCONHECIDO\)/, ""],
    [/ \|\| ABSOLUTO\.test\(l\.resto\)\) return r;/, ") return r;"],
    [/for \(let k = f\.indexOf\(.{3}\); .+\) return null;/, ";"],
    [/ \|\| ff\.startsWith\(.{7}\)/, ""],
    [/return !l\.literal && .+ : false;/, "return false;"],
    [/return !l\.literal && /, "return "],
    [/(?<=\/\[\*\?\[)\\\\(?=\]\/\.test\(a\))/, ""],
    // A fronteira: os ficheiros fixos, o representante de cada pasta, e os do disco.
    [/if \(!f\.endsWith\(.{3}\)\) \{ out\.add\(f\); continue; \}/, "if (!f.endsWith(\"/\")) continue;"],
    [/out\.add\(.{11}\);/, ";"],
    [/for \(const n of readdirSync\(.+\)\) if \(out\.size < LIMITE\) out\.add\(f \+ n\);/, ";"],
    // A pergunta: sem pathspec nao ha nada, so exclusoes e o topo, o positivo que nao se sabe casa, a exclusao so tira com
    // `true`, o modo global e o directorio desconhecido.
    [/if \(!specs\.length\) return false;/, ";"],
    [/exc\.length === lidos\.length \? \[\{ top: true, resto: .{2} \}\] : /, ""],
    [/pos\.some\(\(l\) => c\(l, f\) !== false\)/, "pos.some((l) => c(l, f) === true)"],
    [/ && !tira\.some\(\(l\) => c\(l, f\) === true\)/, ""],
    [/tira\.some\(\(l\) => c\(l, f\) === true\)/, "tira.some((l) => c(l, f) !== false)"],
    [/semExc \? \[\] : /, ""],
    [/dir\?\.startsWith\(DESCONHECIDO\) \? exc\.filter\(\(l\) => l\.top\) : exc/, "exc"],
    [/exc\.filter\(\(l\) => l\.top\)/, "[]"],
    // O directorio: o `-C` desconhecido, a raiz escrita, o absoluto, o relativo ao desconhecido, o fisico, o `-C` que nao
    // existe (so com a raiz no disco), o desconhecido.
    [/if \(c\.startsWith\(DESCONHECIDA\)\) return \{ sub: .{2} \};/, ";"],
    [/c\.replace\(\/\^\\\$__RAIZ__\(\?=\\\/\|\$\)\/, \(\) => ctx\.raiz\)/, "c"],
    [/if \(t\.startsWith\(.{3}\)\) return \{ abs: posix\.normalize\(t\) \};/, ";"],
    [/\{ sub: posix\.join\(dir\.sub, t\) \}/, "{ sub: \"\" }"],
    [/if \(r === undefined\) return undefined;/, ";"],
    [/const raiz = real\(ctx\.raiz\) \?\? ctx\.raiz;/, "const raiz = ctx.raiz;"],
    [/return r === raiz \? .{2} : .+;/, "return null;"],
    [/dir = passo\(dir, c, ctx\);/, ";"],
    [/if \(dir\.abs !== undefined && raizExiste && .+\) dir = \{ sub: .{2} \};/, ";"],
    [/ && raizExiste && /, " && "],
    [/if \(dir\.sub !== undefined\) return DESCONHECIDO \+ dir\.sub;/, ";"],
    [/return f !== undefined \? f : relativo\(dir\.abs, .{2}, ctx\);/, "return f;"],
    // O `cd`: as redireccoes (e o alvo separado), as flags, o `cd velho novo`, o `pushd` sem destino e o `+N`, a home, o
    // `-`, o desconhecido, o symlink, e o que nao existe.
    [/if \(!m\) args\.push\(ws\[j\]\.t\);/, "args.push(ws[j].t);"],
    [/else if \(m\[0\] === ws\[j\]\.cru\) j\+\+;/, ";"],
    [/while \(k < args\.length && .+\) k\+\+;/, ";"],
    [/if \(args\.length > k \+ 1 \|\| /, "if ("],
    [/args\[k\] === undefined \|\| /, ""],
    [/ \|\| \/\^\[\+-\]\\d\+\$\/\.test\(args\[k\]\)/, ""],
    [/args\[k\] \?\? ctx\.home/, "args[k]"],
    [/ \|\| a === .{3}/, ""],
    [/if \(d\.abs === undefined\) return d;/, ";"],
    [/=== d\.abs \? d : \{ sub: .{2} \}/, "=== d.abs ? d : d"],
    [/^\s*return \{ sub: .{2} \};$/, "return d;"],
    // A linha recta: os separadores, o `;` depois de um `cd`, os prefixos antes do `cd` (e os que o deixam certo), o
    // `cd`/`pushd`/`chdir`, o `popd`.
    [/if \(w\.sep\) cmds\.push\(\{ ws: \[\], sep: w\.sep \}\); else/, "if (false) cmds.push(0); else"],
    [/if \(mudou && sep !== .{3}\) dir = \{ sub: .{2} \};/, ";"],
    [/, ctx\), true\];/, ", ctx), false];"],
    [/for \(; i < c\.length && TRANSPARENTES\.test\(c\[i\]\.t\); i\+\+\) duvida \|\|= .+;/, ";"],
    [/duvida \|\|= !CD_CERTO\.test\(c\[i\]\.t\)/, "duvida ||= false"],
    [/duvida \? \{ sub: .{2} \} : /, ""],
    [/if \(MUDAM\.has\(v\)\)/, "if (false)"],
    [/else if \(v === .{6}\) dir = \{ sub: .{2} \};/, "else if (false) dir = { sub: \"\" };"],
    // Os candidatos: o `git`, o binario numa expansao na cabeca, o wrapper que muda o directorio, o `GIT_DIR=`, o `xargs`,
    // e dentro de um `bash -c '...'`.
    [/(?<=const desconhecida = )cabeca && ws\[g\]\.startsWith\(DESCONHECIDA\)/, "false"],
    [/(?<=const desconhecida = )cabeca && /, ""],
    [/if \(nomeDoComando\(ws\[g\]\) !== .{5} && !desconhecida\) continue;/, "continue;"],
    [/(?<=const dentro = )!cabeca \|\| /, ""],
    [/ \|\| antes\.some\(\(w\) => \/\^GIT_\(\?:DIR\|WORK_TREE\)=\/\.test\(w\)\)/, ""],
    [/stdin: antes\.some\(.+?\), dentro/, "stdin: false, dentro"],
    [/if \(!achou && opaco && prof < 3\)/, "if (false)"],
    // As cabecas numa expansao: so a 1.a palavra que nao e transparente.
    [/(?<=c\.find\(\(w\) => )!TRANSPARENTES\.test\(w\.t\)/, "true"],
    // Uma leitura: o `--staged`, o directorio desconhecido (e a outra arvore), os operandos que nao se veem, o `-p` sem
    // pathspec, e o `icase` e os modos globais.
    [/ \|\| soDoIndice\(inv\)/, ""],
    [/dentro \|\| inv\.outra \? \{ sub: .{2} \} : dir/, "dir"],
    [/ \|\| inv\.outra/, ""],
    [/stdin \|\| /, ""],
    [/inv\.opcoes\.some\(prefixoDe\(.{22}\)\)/, "false"],
    [/(?<=const todo = )patch\(inv\) \? \[.{4}\] : \[\]/, "[]"],
    [/conjunto\.length \? conjunto : todo/, "conjunto"],
    [/inv\.icase \|\| (?=icase,)/, ""],
    [/(?<=inv\.icase) \|\| icase,/, ","],
    [/inv\.semExc \|\| (?=semExc\))/, ""],
    [/(?<=inv\.semExc) \|\| semExc\)/, ")"],
    // O comando: os heredocs, as continuacoes, a raiz escrita, a ref com chavetas, o binario do verbo, o `icase`, os modos
    // e o `CDPATH` do ambiente (e os do comando), o `GIT_DIR`/`GIT_WORK_TREE` da sessao, o EQUALS, as cabecas numa
    // expansao, e o directorio (incerto, sem `cd`, o `cd` com aspas, torto, recto).
    [/semCorposDeHeredoc\(texto\)/, "texto"],
    [/\.replace\(CONTINUACAO, .{2}\)/, ""],
    [/(?<=const t0 = )raizEscrita/, ""],
    [/\.replace\(REF_COM_CHAVETAS, .{8}\)/, ""],
    [/\.replace\(VERBO_COM_HIFEN, .{10}\)/, ""],
    [/(?<=const env = )c\.env \?\? /, ""],
    [/(?<=const icase = )\/GIT_ICASE_PATHSPECS\/\.test\(t\) \|\| /, ""],
    [/ \|\| env\.GIT_ICASE_PATHSPECS !== undefined/, ""],
    [/(?<=const semExc = )MODO_PATHSPECS\.test\(t\) \|\| /, ""],
    [/ \|\| Object\.keys\(env\)\.some\(\(k\) => MODO_PATHSPECS\.test\(k\)\)/, ""],
    [/\[false, true\]\.flatMap\(\(equals\)/, "[false].flatMap((equals)"],
    [/\.concat\(cabecasDesconhecidas\(pedaco\)\.map\(.+\)\);/, ";"],
    [/if \(INCERTO\.test\(t\) \|\| .+\) return julga\(t, desconhecido\);/, ";"],
    [/(?<=if \()INCERTO\.test\(t\) \|\| /, ""],
    [/ \|\| env\.GIT_DIR !== undefined/, ""],
    [/ \|\| env\.GIT_WORK_TREE !== undefined/, ""],
    [/if \(!MUDA_DIR\.test\(.+\)\) return julga\(t, inicio\);/, ";"],
    [/(?<=MUDA_DIR\.test\()t\.replace\(\/\[\\x22\\x27\\\\\]\/g, .{2}\)/, "t"],
    [/if \(TORTO\.test\(t\) \|\| /, "if ("],
    [/ \|\| env\.CDPATH/, ""],
    [/return linhaRecta\(t, c, inicio\)\.some\(.+\);/, "return julga(t, inicio);"]]
    .map(par("checkout-raiz.mjs")),
  // As palavras (`lib/palavras-shell.mjs`, partido do `checkout-raiz.mjs` no #711): o desconhecido, a reducao so no inicio,
  // as expansoes, os separadores, o comentario, as aspas e o til.
  ...[
    [/(?<=const REDUZ = )new Set\(\[.+\]\)/, "new Set()"],
    [/\(w\.desc \? DESCONHECIDA : .{2}\) \+ /, ""],
    [/m && w\.t === .{2} && REDUZ/, "m && REDUZ"],
    [/if \(r\[0\] === .{3}\) return \[\(w\.desc = true\), fimSubst\(s, i\)\]\[1\];/, ";"],
    [/if \(r\[0\] === .{3}\) return \[\(w\.desc = true\), ate\(/, "if (false) return [(w.desc = true), ate("],
    [/if \(\/\^\[\\d@\*#\?\$!-\]\/\.test\(r\)\) return .+;/, ";"],
    [/if \(!\(r\[0\] === .{3} && !dentro\)\) /, ""],
    [/out\.push\(\{ sep: c \}\);/, ";"],
    [/if \(c === .{3} && !w\) \{/, "if (false) {"],
    [/if \(c === .{4}\) \{ if \(s\[i \+ 1\]/, "if (false) { if (s[i + 1]"],
    [/else if \(c === .{3}\) \{ const f = s\.indexOf\(/, "else if (false) { const f = s.indexOf("],
    [/else if \(c === .{3} && s\[i \+ 1\] === .{3}\) \{/, "else if (false) {"],
    [/\} else if \(c === .{3}\) \{/, "} else if (false) {"],
    [/ && ESCAPA_NAS_DUPLAS\.has\(s\[j \+ 1\]\)/, " && false"],
    [/j = expansao\(j, true\);/, ";"],
    [/\[w\.desc, j\] = \[true, /, "[w.desc, j] = [false, "],
    [/else if \(s\[j\] === .{8}\) w\.desc = true;/, "else if (false) w.desc = true;"],
    [/i = expansao\(i, false\);/, ";"],
    [/\[w\.desc, i\] = \[true, /, "[w.desc, i] = [false, "],
    [/else if \(c === .{8}\) w\.desc = true;/, "else if (false) w.desc = true;"],
    [/else if \(c === .{3} && i === w\.ini\) \{/, "else if (false) {"],
    [/else if \(m\[1\] === .{3}\) w\.t \+= .{6};/, "else if (false) w.t += \"\";"],
    [/if \(c === .{3} && \/\^\\\{.+\.test\(s\.slice\(i\)\)\) w\.desc = true;/, ";"]]
    .map(par("palavras-shell.mjs")),
  // O glob (`lib/glob-git.mjs`, o `wildmatch` do git a letra, a 30 dez): as fichas (a barra, a sequencia de `*`, as pastas,
  // o tudo, o `?`, a classe), a classe (a negacao, a gama e a maiuscula, o `[:nome:]`, o anterior), e o automato (o que
  // nao se sabe, o padrao que nunca casa, o literal que baixa, a classe e o `*` e o `?` que nao atravessam `/` com a
  // magia, as pastas, o tudo, o fecho e o fim).
  ...[
    [/out\.push\(\{ lit: p\[\+\+i\], cru: true \}\);/, "out.push({ lit: p[i] });"],
    [/, cru: true \}/, " }"],
    [/while \(p\[i \+ 1\] === .{3}\) i\+\+;/, ";"],
    [/(?<=const junto = )i > ini && /, ""],
    [/ \|\| p\[ini - 1\] === .{3}\);/, ");"],
    [/(?<=const barra = )p\[i \+ 1\] === .{3} \? 1 : .+ : 0(?=;)/, "0"],
    [/ : p\[i \+ 1\] === .{4} && p\[i \+ 2\] === .{3} \? 2 : 0;/, " : 0;"],
    [/if \(junto && barra\) \{/, "if (false) {"],
    [/\{ k: junto && i \+ 1 === p\.length \? .{6} : .{9} \}/, "{ k: \"estrela\" }"],
    [/else if \(c === .{3}\) out\.push\(\{ k: .{4} \}\);/, "else if (false) ;"],
    [/out\.push\(\{ classe: cl\.teste \}\);/, ";"],
    [/(?<=const neg = )c === .{3} \|\| c === .{3}/, "false"],
    [/ \|\| c === .{3};/, ";"],
    [/\} else if \(c === .{3} && prev !== null && .+\) \{/, "} else if (false) {"],
    [/ \|\| \(ic && \/\[a-z\]\/\.test\(t\) && .+\)\);/, ");"],
    [/\} else if \(c === .{3} && p\[j \+ 1\] === .{3}\) \{/, "} else if (false) {"],
    [/if \(k < j \+ 3 \|\| p\[k - 1\] !== .{3}\) membros\.push/, "if (false) membros.push"],
    [/if \(!re\) return null;/, ";"],
    [/nome === .{7} \? \(t, ic\) => re\.test\(t\) \|\| \(ic && \/\[a-z\]\/\.test\(t\)\) : /, ""],
    [/\[j, c\] = \[k, null\];/, ";"],
    [/prev = c;/, "prev = null;"],
    [/\)\) !== neg \}/, ")) }"],
    [/if \(cl === null\) return LIDOS\.set\(p, NUNCA\)\.get\(p\);/, ";"],
    [/p\.length > MAX_GLOB \|\| /, ""],
    [/ \|\| \/\[\^\\x00-\\x7f\]\/\.test\(p \+ f\)/, ""],
    [/if \(fs === NUNCA\) return false;/, ";"],
    [/icase && !x\.cru \? x\.lit\.toLowerCase\(\) : /, ""],
    [/!\(pathname && ch === .{3}\) && /, ""],
    [/if \(x\.k === .{9}\) \{ if \(!\(pathname && barra\)\) prox\.add\(e\); \}/, "if (x.k === \"estrela\") { prox.add(e); }"],
    [/else if \(x\.k === .{6}\) prox\.add\(e\);/, "else if (x.k === \"tudo\") ;"],
    [/else if \(x\.k === .{8}\) \{ prox\.add\(e \+ 1\); if \(barra\) prox\.add\(2 \* i \+ 2\); \}/, "else if (x.k === \"pastas\") {}"],
    [/else if \(x\.k === .{4}\) \{ if \(!\(pathname && barra\)\) prox\.add\(2 \* i \+ 2\); \}/, "else if (x.k === \"um\") { prox.add(2 * i + 2); }"],
    [/(?<=const t = )pathname \? fs : .+(?=;)/, "fs"],
    [/if \(e & 1\) \{ prox\.add\(e\); if \(barra\) prox\.add\(2 \* i \+ 2\); continue; \}/, "if (e & 1) { prox.add(e); continue; }"],
    [/\[.{9}, .{6}, .{8}\]\.includes\(t\[e >> 1\]\?\.k\)/, "[].includes(0)"],
    [/return atual\.has\(2 \* t\.length\);/, "return true;"]]
    .map(par("glob-git.mjs")),
  // A ligacao: o `julga` pergunta por ultimo (e em cada leitura das chavetas), o que o git executa corre na raiz, e a razao
  // diz que foi o checkout.
  { alvo: `${H}lib/fronteira.mjs`, suite: SUITE, sinal: /return leituras\.some\(\(t\) => restauraARaiz\(t, ctxR\)\) \? nega\(.{18}\) : null;/, neutro: "return null;" },
  { alvo: `${H}lib/fronteira.mjs`, suite: SUITE, sinal: /(?<=const ctxR = )dentroDoGit && ctx\?\.raiz \? .+ : ctx(?=;)/, neutro: "ctx" },
  { alvo: `${H}lib/fronteira.mjs`, suite: SUITE, sinal: /leituras\.push\(t\);/, neutro: ";" },
  { alvo: `${H}lib/fronteira-dados.mjs`, suite: SUITE, sinal: /\? NOTA_CHECKOUT : /, neutro: '? "" : ' },
];
