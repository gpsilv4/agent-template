/**
 * Os pares da varredura do que chega a um TEXTO PUBLICO (#375): o `commit-msg` (e o prefixo que ele verifica, #394),
 * a lista de nomes proibidos e o comando que varre os textos publicos — {{PROJECT_NAME}}
 *
 * Saiu do `lib/pares.mjs` quando ele chegou as 511 linhas (o Guard 17), como os dos hooks (#243). O `pares.mjs`
 * junta-os no sitio onde estavam os do `commit-msg`: a varredura corre pela ordem da tabela.
 *
 * Nao tem sitios de recusa — e uma tabela. O formato de cada entrada esta no `pares.mjs`.
 */
export const PARES_DOS_TEXTOS_PUBLICOS = [
  {
    // O PREFIXO Conventional Commits do `commit-msg` (#394): cada razao sai por `invalido(`, e quem chama le
    // `undefined` como "passa" — o neutro deixa passar o que devia recusar. Dono barato: o
    // `tests-commit-msg-prefixo.mjs`, no `test-guards` (a precedencia do `novo(` do `passos-novos`).
    alvo: ".agent/scripts/lib/prefixo-commit.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$]|function )invalido\(/,
    neutro: "(() => {})(",
  },
  {
    // O hook `commit-msg` do git. Nao vive em `.claude/hooks/` porque nao e so-Claude-Code: e
    // o git que o corre, logo vale para qualquer ferramenta e qualquer pessoa. O `sinal` e o
    // `recusar(` — e por ai que ele explica a recusa antes de sair `!= 0`. O alvo e o MODULO:
    // o `.githooks/commit-msg` e so um ponteiro que o importa (#278).
    alvo: ".githooks/lib/commit-msg.mjs",
    suite: ".agent/scripts/tests/test-commit-msg.mjs",
    // : sem isto o padrao casava a DEFINICAO, e mutar uma definicao da erro
    // de sintaxe — a suite ficava vermelha pela razao errada e contava como cobertura.
    sinal: /(?<![\w.$])(?<!function\s)recusar\(/,
    neutro: "(() => {})(",
  },
  {
    // O PONTEIRO que o git chama pelo nome (#278). O unico sitio e a chamada ao modulo: sem ela o
    // hook sai 0 com qualquer mensagem — e a suite, que o corre como o git, tem de o notar.
    alvo: ".githooks/commit-msg",
    suite: ".agent/scripts/tests/test-commit-msg.mjs",
    sinal: /(?<![\w.$])correr\(/,
    neutro: "(() => {})(",
  },
  {
    // A lista de NOMES PROIBIDOS (#375). Cada estado que nao e `ok` passa por `recusa(r, estado)`: desligado,
    // o fluxo segue sem rebentar e da outro estado — uma lista DENTRO do repo passava por `vazia`, ou por `ok`.
    alvo: ".agent/scripts/lib/nomes-proibidos.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])(?<!function\s)recusa\(/,
    neutro: "(() => {})(",
  },
  {
    // O comando que varre os textos publicos (#375). Os "nao consegui medir" saem por `fatal(` (sem lista, o
    // `gh` a falhar, uma leitura cortada): desligado um, o comando dizia "limpo" sem ter lido (`TP2`).
    alvo: ".agent/scripts/check-textos-publicos.mjs",
    suite: ".agent/scripts/tests/test-textos-publicos.mjs",
    sinal: /(?<![\w.$])(?<!function\s)fatal\(/,
    neutro: "(() => {})(",
  },
  {
    // ...e cada achado num texto editavel sai por `achado(`: desligado, o nome passava calado.
    alvo: ".agent/scripts/check-textos-publicos.mjs",
    suite: ".agent/scripts/tests/test-textos-publicos.mjs",
    sinal: /(?<![\w.$])(?<!function\s)achado\(/,
    neutro: "(() => {})(",
  },
  // #626: o que vem de fora (o url de um achado e o do repo, o nome de uma tag) sai por `mascara(`: desligada, sai
  // `undefined` no lugar do url, e o nome da lista no url passava a ser escrito. Cada chamada fora de um template literal.
  ...[/(?<![\w.$])(?<!function\s)mascara\(/,
    // ...e num repo PRIVADO com achados, a saida prevista (o interruptor, so do utilizador) sai por `sugereInterruptor(`.
    /(?<![\w.$])(?<!function\s)sugereInterruptor\(/]
    .map((sinal) => ({ alvo: ".agent/scripts/check-textos-publicos.mjs", suite: ".agent/scripts/tests/test-textos-publicos.mjs", sinal, neutro: "(() => {})(" })),
  // #607 PR 2: os textos publicos leem o CORPO de um wrapper opaco. Aqui, e nao no `pares-hooks.mjs` (que esta a 495 linhas
  // do Guard 17): e o que chega a um texto publico. O vermelho esta no `tests-textos-publicos-corpos.mjs` (no `test-hooks`).
  // As opcoes da shell (`--`, as longas e as letras com valor, o `-c`/`-s`, o `/dev/stdin`, o `--command`/`-C` do fish):
  ...[[/if \(t === .{4} \|\| t === .{3}\) \{ k\+\+; break; \}/, "if (false) { k++; break; }"], [/if \(longa === .{9}\) \[c, corpo\] = /, "if (false) [c, corpo] = "],
    [/else if \(fish && longa === .{14}\) outros\.push\(/, "else if (false) outros.push("], [/else if \(SHELL_LONGAS_COM_VALOR\.has\(longa\) && igual < 0\) k\+\+;/, ";"],
    [/if \(fish && t\[0\] === .{3} && t\.includes\(.{3}\)\) \{/, "if (false) {"], [/if \(t\[0\] === .{3} && t\.includes\(.{3}\)\) [cs] = true;/, ";"],
    [/if \(SHELL_LETRAS_COM_VALOR\.test\(t\.slice\(1\)\)\) k\+\+;/, ";"], [/ \|\| STDIN\.test\(primeiro\.texto\)/, ""],
    // O `sudo`/`doas` que abrem uma shell, e as opcoes deles com valor:
    [/if \(ELEVA_SHELL\.test\(t\)\) /, "if (false) "], [/if \(!t\.includes\(.{3}\) && longa\.length > 0 && SUDO_LONGAS_COM_VALOR/, "if (false && SUDO_LONGAS_COM_VALOR"],
    [/if \(t\[i\] === .{3} \|\| t\[i\] === .{3}\) \[shell, login\]/, "if (false) [shell, login]"], [/if \(comValor\.includes\(t\[i\]\)\) \{/, "if (false) {"],
    [/return \{ shell, login, comando: true \};/, "return { shell, login, comando: false };"],
    [/if \(e\.shell && !e\.comando && \(verbo < 0 \|\| k < verbo\)\) \{/, "if (false) {"], [/^ {8}emPos\.add\(k\);$/, ""],
    // O `env -S` (por prefixo, depois de opcoes com valor, colado):
    [/if \(.{14}\.startsWith\(longa\)\) return/, "if (false) return"], [/if \(igual < 0 && \(.{7}\.startsWith\(longa\) \|\| .{7}\.startsWith\(longa\)\)\) k\+\+;/, ";"],
    [/if \(t\[i\] === .{3}\) return i \+ 1/, "if (false) return i + 1"], [/if \(ENV_COM_VALOR\.includes\(t\[i\]\)\) \{/, "if (false) {"],
    // O stdin (so numa posicao de comando; o herdado do wrapper), o resto do argv, e cada wrapper:
    [/if \(!emPos\.has\(k\) \|\| !stdin\) return;/, "if (!stdin) return;"], [/ \?\? fora;/, ";"],
    [/else if \(stdin\.aqui\) out\.push\(/, "else if (false) out.push("], [/else if \(stdin\.pipeDe\) out\.push\(/, "else if (false) out.push("],
    [/if \(s\.corpo\) daPalavra\(/, "if (false) daPalavra("], [/for \(const w of s\.outros\) daPalavra\(/, "for (const w of []) daPalavra("],
    [/if \(!s\.corpo && s\.stdin && !variavel\) doStdin\(/, "if (!s.corpo && s.stdin) doStdin("],
    [/if \(restoLido \|\| !palavras\.length\) return false;/, "if (!palavras.length) return false;"], [/return emPos\.has\(k\);/, "return false;"],
    [/if \(resto\(k, .{6}, args\)\) break;/, "if (false) break;"], [/if \(restoLido\) continue;/, ";"],
    [/c\.comandos\.forEach\(/, "[].forEach("], [/if \(c\.semComando\) doStdin\(/, "if (false) doStdin("],
    [/if \(su && emPos\.has\(k\)\) out\.push\(/, "if (false) out.push("], [/\.\.\.\(c\.login \? \{ mudaPasta: true \} : \{\}\)/, ""]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/corpos-opacos.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // O `corpoDe` do PR 1b: o `su`/`runuser`, o login, e o `cru` de cada corpo (sem ele, `"... '$X'"` relia-se literal).
  ...[[/^REGRAS\.runuser = REGRAS\.su;$/, ""], [/crus: \[cru\(args\[k\]\)\]/, "crus: [args[k].texto]"], [/crus\.push\(args\[k\]\?\.cru \?\? /, "crus.push("],
    [/o\.crus\.push\(m\[1\] !== undefined \? cru\(args\[lock \+ 1\]\) : args\[lock \+ 2\] \? cru\(args\[lock \+ 2\]\) : .{2}\);/, "o.crus.push(o.comandos.at(-1));"],
    [/crus: \[args\.slice\(de\)\.map\(cru\)\.join\(.{3}\)\]/, 'crus: [""]'], [/const crus = comandos\.map\(/, "const crus = comandos || [].map("],
    [/const login = o\.letras\.includes\(.{3}\) \|\| /, "const login = "], [/ \|\| o\.posicionais\.some\(\(k\) => args\[k\]\.texto === .{3}\)/, ""],
    // O `su eu -- -c 'x'` (os argumentos depois do utilizador vao para a shell), e o `runuser -u eu -- cmd` sem shell.
    [/if \(pos\.length >= 3 && /, "if (false && "], [/\? 0 : 1\);/, "? 1 : 1);"]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/shell-por-argumento.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // O `textosDoComando`: a falha fechada (excecao, ilegivel, tecto, orcamento), a pasta, o que se junta, e o #396 nos dois sentidos.
  ...[[/return naoLido\(.*\);/, "return;"], [/if \(b\.outroUtilizador\) out\.alvoExterno = true;/, ";"],
    [/if \(cat && \(cat\.citado \|\| !temExpansao\(cat\.corpo, true\)\)\) \[corpo, legivel\] = \[cat\.corpo, true\];/, ";"],
    [/if \(!legivel && b\.emPosicao && /, "if (false && "], [/corpo === null \|\| GH_OU_GIT_NO_TEXTO\.test\(b\.cru \?\? corpo\)/, "true"],
    [/profundidade \+ 1 > MAX_ANINHADOS \|\| /, ""], [/ \|\| orcamento\.resta-- <= 0/, ""], [/^ {8}orcamento\.avisado = true;$/, ""],
    [/const base = b\.mudaPasta \|\| /, "const base = "], [/out\.publica \|\|= r\.publica;/, ";"], [/out\.alvoExterno \|\|= r\.alvoExterno;/, ";"],
    [/out\.interruptor \|\|= r\.interruptor;/, ";"], [/for \(const t of r\.textos\) out\.textos\.push\(/, "for (const t of []) out.textos.push("],
    [/for \(const m of r\.porLer\) out\.porLer\.push\(/, "for (const m of []) out.porLer.push("],
    [/aoEscrever: \(internas, baseInterna\) => internas\.forEach\(/, "aoEscrever: () => [].forEach("], [/ \|\| escritasDeFora\.some\(mesmo\)/, ""],
    [/if \(escritas\.length\) aoEscrever\(escritas, cwd\);/, ";"], [/^ {4}pendentes\.push\(/, "    [].push("], [/for \(const p of pendentes\) lerCorpos\(p\);/, ";"],
    // O stdin herdado (passado a recursao e lido pelo `corpos`), as escritas de fora pela ordem, e um corpo sem pasta.
    [/stdinDeFora: stdinDe\(cmd\) \?\? stdinDeFora,/, "stdinDeFora: null,"], [/lista = corpos\(cmd, stdinDeFora\);/, "lista = corpos(cmd, null);"],
    [/ \|\| correAntes\(e\.cmd, cmd\)\)\]/, ")]"], [/ \|\| \(profundidade > 0 && base === null\)/, ""]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/textos-publicos.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // O `corposQueCorrem` do #666 (o guard dos branches segue um `cd` num corpo): so em posicao, o stdin herdado, a recursao,
  // o tecto e a sua subida; e o `env -S` a contar como posicao. O vermelho esta no `tests-guard-cd-corpos.mjs`.
  ...[[/if \(!b\.emPosicao && !viaXargs\) continue;/, ";"], [/ && !viaXargs\) continue;/, ") continue;"],
    [/fora: stdinDe\(cmd\) \?\? fora, orcamento/, "fora, orcamento"], [/^ {8}out\.demais = true;$/, ""],
    [/const dentro = corposQueCorrem\(/, "const dentro = ((..._) => ({ textos: [], demais: false }))("],
    [/out\.demais \|\|= dentro\.demais;/, ";"], [/if \(verbo < 0 \|\| k < verbo\) emPos\.add\(k\);/, ";"],
    [/(?<=corposQueCorrem\(corpo, \{ fora: stdinDe\(cmd\) \?\? fora, )orcamento/, "orcamento: { resta: MAX_CORPOS }"]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/corpos-opacos.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // E no guard: os corpos no `diretorios`, os executaveis (crus e expandidos), a leitura expandida, o texto lido uma vez, o
  // orcamento partilhado, e as palavras antes do `cd` (o template inteiro: a varredura le-o em branco).
  ...[[/\.\.\.\[\.\.\.citados, \.\.\.doCd\]/, "...[...citados]"], [/const doCd = \[\.\.\.executaveis, /, "const doCd = ["], [/, \.\.\.\(chavetas \? E\.corposExecutaveis\.map\(exp\) : \[\]\)\];/, "];"],
    [/\.\.\.\(chavetas \? \[E\.texto\] : \[\]\), /, ""], [/if \(vistos\.has\(t\.trim\(\)\)\) continue;/, ";"],
    [/corposQueCorrem\(t, \{ orcamento \}\)/, "corposQueCorrem(t)"], [/, \{ base: deFora \}/, ""]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/guard-protected-branch.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // O `diretorios` (#680; saiu do guard): as palavras antes do `cd` (#666), a palavra por partes, o `~+`, a ordem do texto, o
  // `cwd` do processo sem payload, o `CDPATH` (ambiente, comando, so sem `.`), a poda do que nao existe (e o `cd` que falha
  // fica), o cru, a base crua, o fisico, o modelo (contra TODOS os visitados: nem so o ultimo, nem so o `inicio`), o
  // `cd` sozinho e o `cd -P` sem caminho, o tecto, o `-` e o relativo. O vermelho
  // esta no `tests-guard-home.mjs`.
  ...[[/(?<=const PALAVRA_ANTES_DO_CD = )`.+`(?=;)/, '""'], [/(?<=const PALAVRA = String\.raw)`.+`(?=;)/, "`[^\\s;&|()<>]+`"],
    [/(?<=limpo\(palavra\))\.replace\(.+\)(?=;)/, ""], [/^\s*\.sort\(\(a, b\) => a\.i - b\.i\)/, ""], [/cwd \|\| process\.cwd\(\)/, 'cwd || "/"'],
    [/(?<=cwd )\|\|(?= process\.cwd\(\))/, "??"],
    [/\(cdpath \?\? .{2}\)/, '("")'], [/for \(const m of cmd\.matchAll\(CDPATH_NO_COMANDO\)\)/, "for (const m of [])"],
    [/t\.startsWith\(.{3}\) \? \[\] : cdpath/, "cdpath"], [/return statSync\(d\)\.isDirectory\(\);/, "return false;"],
    [/if \(!d\.startsWith\(.{3}\)\) return \[d\];/, "if (!d.startsWith(\"/\")) return [];"],
    [/if \(CRU\.test\(dir\)\) return \[\];/, ";"], [/const f = d\.includes\(.{4}\) \? fisico\(d\) : null;/, "const f = null;"],
    [/\]\.filter\(existe\);/, "];"], [/for \(const a of \[\.\.\.dirs\]\)/, "for (const a of [...dirs].slice(-1))"],
    [/for \(const a of \[\.\.\.dirs\]\)/, "for (const a of inicio)"],
    [/if \(palavra === null\) return home \? \[home\] : \[\];/, "if (palavra === null) return [];"],
    [/\[cwd \|\| process\.cwd\(\), \.\.\.base\]/, "[cwd || process.cwd()]"],
    [/\$\/\.test\(t0\)\) return home \? \[home\] : \[\];/, "$/.test(t0)) return [];"],
    [/if \(dirs\.size > MAX_DIRETORIOS\) break;/, ";"], [/ \|\| t0\.startsWith\(.{3}\)/, ""], [/return \[dir, \.\.\./, "return [..."]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/diretorios.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // O inicio partilhado em `lib/caminhos.mjs` (#680): o `~` e o `${HOME}` (o `$HOME` sem chavetas fica no `\{?`).
  ...[[/if \(home && \(t === .{3} \|\| t\.startsWith\(.{4}\)\)\)/, "if (false)"], [/(?<=if \(home && \/\^).{12}(?=\(\?=)/, "\\$HOME"]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/caminhos.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
];
