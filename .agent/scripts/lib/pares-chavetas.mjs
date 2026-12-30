/**
 * Os pares da varredura das CHAVETAS da fronteira (#656) — {{PROJECT_NAME}}
 *
 * O `lib/chavetas.mjs` e as ligacoes dele no `fronteira.mjs` e no `fronteira-dados.mjs`.
 *
 * A parte do `pares-hooks.mjs` porque ele estava a 495 linhas (o Guard 17); o `pares-hooks.mjs` junta-os no fim do bloco
 * dele, logo continuam contiguos com os outros pares dos hooks. O vermelho de cada um esta no
 * `tests-fronteira-chavetas.mjs` (no `test-hooks`).
 *
 * Nao tem sitios de recusa — e uma tabela. O formato de cada entrada esta no `pares.mjs`.
 */
export const PARES_DAS_CHAVETAS = [
  // O expansor: as palavras como a shell (o escape, as aspas simples, o `$'...'`, as duplas e crases, o `$(`/`${` e as aspas
  // la dentro), as sequencias (o colapso, o tecto, o zero a esquerda, o passo, as letras), os grupos (o fundo, as virgulas,
  // a ordem, a deteccao da sequencia), o tecto por palavra e o retry, os interiores (o filtro, o `'` dentro de `"`, a
  // aritmetica, o fundo, o `demais` de dentro), o tecto global, as vazias, os heredocs e os `corpos`.
  // Cada string do alvo e `.{n}` (o comprimento com as aspas): a varredura le a linha com as strings em branco.
  ...[[/if \(c === .{4}\) return Math\.min\(i \+ 2, s\.length\);/, ";"], [/if \(c === .{3}\) \{/, "if (false) {"],
    [/if \(c === .{3} && s\[i \+ 1\] === .{3}\) \{/, "if (false) {"], [/if \(c === .{3} \|\| c === .{3}\) \{/, "if (false) {"],
    [/if \(c === .{3} && \(s\[i \+ 1\] === .{3} \|\| s\[i \+ 1\] === .{3}\)\) \{/, "if (false) {"],
    [/if \(d === .{4} \|\| d === .{3} \|\| d === .{3} \|\| d === .{3}\) \{/, "if (false) {"],
    [/if \(colapsa\) return \[fmt\(a\)\];/, ";"], [/if \(Math\.abs\(b - a\) \/ passo \+ 1 > MAX_PALAVRAS\) throw DEMAIS;/, ";"],
    [/\? Math\.max\(m\[1\]\.length, m\[2\]\.length\) : 0/, "? 0 : 0"], [/const passo = Math\.abs\(\+\(m\[3\] \?\? 1\)\) \|\| 1;/, "const passo = 1;"],
    [/m = SEQ_LETRA\.exec\(d\);/, "m = null;"], [/if \(pilha\.length >= MAX_FUNDO\) throw DEMAIS;/, ";"],
    [/else if \(w\[i\] === .{3} && pilha\.length\) /, "else if (false) "], [/grupos\.sort\(\(x, y\) => x\.ini - y\.ini\);/, ";"],
    [/\/\^\[\\w\+-\]\+\\\.\\\.\[\\w\+-\]\+\(\?:\\\.\\\.\[\+-\]\?\\d\+\)\?\$\/\.test\(dentro\) \?/, "false ?"],
    [/if \(out\.length > MAX_PALAVRAS\) throw DEMAIS;/, ";"],
    [/if \(!w\.includes\(.{4}\) && !w\.includes\(.{3}\)\) return w;/, "return w;"], [/if \(!dq && \(/, "if (("],
    [/if \(c === .{3}\) dq = !dq;/, ";"], [/ && w\[i \+ 2\] !== .{3}/, ""], [/if \(conta\.fundo >= MAX_FUNDO\) \{/, "if (false) {"],
    [/st\.demais \|\|= r\.demais;/, ";"], [/ws = expandePalavra\(w, \{ bytes: 0 \}, true\);/, "throw e;"], [/^ {8}demais = true;$/, ""],
    [/if \(conta\.total > MAX_BYTES\) return/, "if (false) return"], [/\.filter\(\(x\) => x !== ""\)/, ""],
    [/texto\.replace\(HEREDOC, /, "texto.replace(/(?!)/g, "], [/if \(corpos\) \{/, "if (false) {"],
    // Os leitores do PR: as aspas duplas saltam o `$(`/crase, o comentario, a aspa sem fecho, os 9 grupos, so o que expandiu
    // conta para o tecto, o corpo de um heredoc sem aspas.
    [/else if \(c === .{3} && \(d === .{3}/, "else if (false && (d === \"`\""], [/if \(s\[i\] === .{3}\) \{/, "if (false) {"],
    [/if \(j > s\.length\) demais = true;/, ";"], [/if \(!pilha\.length && g\.virgulas\.length && \+\+disjuntos > 8\) throw DEMAIS;/, ";"],
    [/if \(ws\.length > 1 \|\| ws\[0\] !== w\) conta\.total/, "conta.total"],
    [/: executadosDoCorpo\(corpo, conta\);/, ": { out: corpo, demais: false };"]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/chavetas.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // As ligacoes no `julga`: as duas leituras, o `demais`, a leitura expandida, e o portao do ramo citado (so na expandida,
  // sem as aspas, com os corpos).
  // (Desde o #664 a leitura expandida e a do `expandeShell`: o `demais` e o ciclo das leituras tem os pares mais abaixo.)
  // (Desde o #711 o portao e um bloco: as leituras juntam-se para o checkout da raiz, que pergunta por ultimo.)
  ...[[/if \(cru\.includes\(.{3}\)\) \{/, "if (false) {"],
    [/const r2 = julgaUm\(t, ctx, dentroDoGit, true\);/, "const r2 = null;"], [/expandida && citadoExpande\(texto, ctx\)/, "false"],
    [/expandeChavetas\(semAspas\(texto\)/, "expandeChavetas((texto)"], [/\{ corpos: true \}\)\);/, "{ corpos: false }));"],
    [/\(\(e\) => e\.demais \|\| /, "((e) => "]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/fronteira.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // A raiz escrita (#669): o portao sem chavetas (o `citadoNormaliza`: o `NOMEIA` sobre o texto sem aspas, a normalizacao),
  // e o `semAspas` (a raiz, as barras, as aspas). O vermelho esta no `tests-fronteira-pwd.mjs`.
  ...[[/ && !citadoNormaliza\(texto, ctx\)/, ""], [/\(\(s\) => NOMEIA\.test\(s\) && /, "((s) => NOMEIA.test(texto) && "],
    [/FRONTEIRA\.test\(normalizaCaminhos\(s, ctx \?\? \{\}\)\)\)\(semAspas/, "FRONTEIRA.test(s))(semAspas"],
    [/=> raizEscrita\(texto\.replace\(/, "=> ((x) => x)(texto.replace("], [/raizEscrita\(texto\.replace\(\/\\\\\/g, .{2}\)\)/, "raizEscrita(texto)"],
    [/\)\.replace\(\/\[\\x27\\x22\]\/g, .{2}\);$/, ");"]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/fronteira.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // ... e no `caminhos.mjs`: o `raizEscrita` no topo, cada forma da substituicao (o `$(pwd)`, o `-P`, o `rev-parse`, a
  // crase), a raiz de cada uma, a aspa antes da barra, e o `$__RAIZ__` no `simples` do `desaspa`. Sem par, equivalente nos
  // veredictos (so poupa trabalho): o atalho `!/pwd|PWD|show-toplevel/.test(t) ? t`.
  ...[[/desaspa\(raizEscrita\(semCorposDeHeredoc\(/, "desaspa((semCorposDeHeredoc("], [/\(\?:pwd\(\?:\\s\+-\[LP\]\)\?\|git/, "(?:pwdQQQ|git"],
    [/pwd\(\?:\\s\+-\[LP\]\)\?\|git/, "pwd|git"], [/\|git rev-parse --show-toplevel\)/, "|git rev-parse --show-toplevelQQQ)"],
    [/\\s\*\\\)\|.{18}\/g;$/, "\\s*\\)/g;"], [/\(m\) => \(m\.includes\(.{15}\) \? /, "(m) => (false ? "],
    [/^ {4}\.replace\(\/.+\);$/, ");"], [/\(\?:\\s\+2>\\s\*\\\/dev\\\/null\)\?/, ""], [/\$\\\(\\s\*\(\?:pwd/, "$\\((?:pwd"],
    [/\(\?<=\(\?:\^\|\[\^\\\\\]\)\(\?:\\\\\\\\\)\*\)/, ""], [/\(\?:.{2}\|''\)\*\(\?=/, "(?="], [/\(\?:HOME\|PWD\|__RAIZ__\)/, "(?:HOME|PWD)"]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/caminhos.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // O guard dos branches (#662): o portao, a 2.a passagem do `separa` e os corpos dela, a uniao, o EQUALS nas leituras novas,
  // o codigo citado (em todo o lado; so o que a expansao criou; a recursao), os tectos que negam, os directorios (os do
  // citado tambem) e a mensagem sem repetidos. Sem par, equivalentes nos veredictos (so poupam trabalho): a memoria
  // `lidos.has(t)` e o atalho `x === cmd` da 2.a passagem.
  ...[[/const chavetas = cmd\.includes\(.{3}\);/, "const chavetas = false;"], [/: separa\(x\)\)\)\(exp\(cmd\)\)/, ": { texto, corposExecutaveis }))(exp(cmd))"],
    [/E\.corposExecutaveis\.map\(exp\)\),$/, "E.corposExecutaveis),"], [/leitura\(false, E\.texto, /, "leitura(false, texto, "],
    [/\.\.\.\(comEq\(E\.texto\) \? leitura\(true, E\.texto, E\.corposExecutaveis\.map\(exp\)\) : \[\]\),/, ""],
    [/\.\.\.\(comEq\(t\) \? invocacoes\(t, \{ equals: true \}\) : \[\]\)/, ""],
    [/\[cmd, E\.texto, \.\.\.corposExecutaveis, \.\.\.E\.corposExecutaveis\.map\(exp\)\]\.flatMap/, "[cmd].flatMap"],
    [/\.flatMap\(\(t\) => doCitado\(t\)\)\];/, ".flatMap(() => [])];"], [/novas\(lerEq\(b\.texto\), lerEq\(x\)\)/, "lerEq(x)"],
    [/, \.\.\.doCitado\(x, fundo \+ 1\)/, ""], [/if \(fundo > MAX_ANINHADOS\) \{/, "if (false) {"],
    [/if \(\+\+corposLidos > MAX_CORPOS\) \{/, "if (false) {"], [/if \(demaisCitado\) negar\(/, "if (false) negar("],
    [/citados\.push\(x\);/, ";"], [/, \.\.\.extra\]/, "]"], [/, \.\.\.\(chavetas \? diretorios\(E\.texto, payload\?\.cwd\) : \[\]\)/, ""],
    [/\.\.\.\[\.\.\.citados, \.\.\.doCd\]/, "...[...doCd]"], [/\[\.\.\.new Set\(perigosas\.map/, "[...(perigosas.map"]] // os citados ao lado dos corpos do #666
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/guard-protected-branch.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // Os parametros (#664), no `chavetas.mjs`: o atalho, os heredocs (citados e sem aspas), as duas leituras, as chavetas da
  // palavra (e o tecto delas), o fundo, o `\$` num texto literal, o comentario, as plicas, a descida pelas aspas duplas e
  // pelo `$(...)`, cada operador, e a leitura do valor (e o `:+` nela).
  ...[[/\|\| !ch\.texto\.includes\(.{4}\)\) return \{ leituras/, "|| true) return { leituras"],
    [/const masc = ch\.texto\.replace\(HEREDOC, /, "const masc = ch.texto.replace(/(?!)/g, "], [/guardados\[\+i\]\.citado \? /, "true ? "],
    [/\[.{9}, .{7}\]\.map\(le\)/, '["palavra"].map(le)'], [/const de = expandeChavetas\(t\);/, "const de = { texto: t, demais: false };"],
    [/st\.demais \|\|= de\.demais;/, ";"], [/if \(literal && c === .{4} && s\[i \+ 1\] === .{3} && s\[i \+ 2\] === .{3}\) \{/, "if (false) {"],
    [/if \(ch\.texto\.includes\(.{8}\)\) return \{ leituras: \[ch\.texto\], demais: true \};/, ";"],
    [/if \(fundo > MAX_FUNDO\) \{/, "if (false) {"], [/const corpo = sub === 1 \? dentro\.replace\(.+\) : dentro;/, "const corpo = dentro;"],
    [/\} else if \(!literal && c === .{3} && inicio\) \{/, "} else if (false) {"],
    [/\} else if \(!literal && \(c === .{3} \|\| \(c === .{3} && s\[i \+ 1\] === .{3}\)\)\) \{/, "} else if (false) {"],
    [/\} else if \(!literal && c === .{3}\) \{/, "} else if (false) {"],
    [/\} else if \(\(c === .{3} && s\[i \+ 1\] === .{3} && s\[i \+ 2\] !== .{3}\) \|\| c === .{3}\) \{/, "} else if (false) {"],
    [/\} else if \(c === .{3} && s\[i \+ 1\] === .{3}\) \{$/, "} else if (false) {"],
    [/if \(modo === .{7} && !ind && !indice && CONHECIDOS\.has\(nome\)\) return/, "if (false) return"],
    [/return mais \? w\(mais\[1\]\) : .{10};/, "return `$${nome}`;"], [/if \(op\) return w\(op\[1\]\);/, ";"],
    [/if \(\/\^:\?\\\?\/\.test\(resto\)\) return .{2};/, ";"], [/if \(sub\) return w\(sub\[2\]\);/, ";"],
    [/if \(\/\^:\\s\*-\?\\d\/\.test\(resto\)\) return .{2};/, ";"]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/chavetas.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // ... no guard, o `exp` (sem ele, nem as chavetas nem os parametros); o `demais` nao se le no guard — a fronteira corre
  // primeiro e nega o mesmo, e a varredura do PR mediu o `negar` dele como um sitio que nunca decidia ...
  ...[[/const exp = \(t\) => expandeShell\(t\)\.leituras\.join\(.{4}\);/, "const exp = (t) => t;"]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/guard-protected-branch.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // ... e as ligacoes na fronteira (as duas leituras, o `demais`, o portao e a normalizacao nele).
  ...[[/for \(const t of sh\.leituras\) \{/, "for (const t of sh.leituras.slice(0, 1)) {"], [/if \(sh\.demais\) return nega\(.{17}\);/, ";"],
    [/p\.demais \|\| p\.leituras\.some\(\(t\) => FRONTEIRA\.test\(t\) \|\| FRONTEIRA\.test\(normalizaCaminhos\(t, ctx \?\? \{\}\)\)\)/, "p.demais"],
    [/ \|\| FRONTEIRA\.test\(normalizaCaminhos\(t, ctx \?\? \{\}\)\)\)\)\(expandeShell/, "))(expandeShell"]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/fronteira.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // O `chavetas-demais` nas OPACAS (a razao de nao conseguir ver), e a nota que diz que foram as chavetas.
  ...[[/.{22}, .{17},$/, '"substituicoes-demais",'], [/\? NOTA_CHAVETAS : ""/, '? "" : ""']]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/fronteira-dados.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
];
