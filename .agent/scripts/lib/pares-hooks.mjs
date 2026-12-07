/**
 * Os pares da varredura para os HOOKS (`.claude/hooks/` e o `lib/` deles) — {{PROJECT_NAME}}
 *
 * Saiu do `lib/pares.mjs` quando ele chegou as 498 linhas (#243): os pares do template crescem a
 * cada verificador, e os dos hooks sao a familia maior. O `pares.mjs` junta-os no MESMO sitio da
 * ordem em que estavam — a varredura corre pela ordem da tabela, e a ordem e semantica.
 *
 * Nao tem sitios de recusa — e uma tabela. O formato de cada entrada esta no `pares.mjs`.
 */
import { PARES_DAS_CHAVETAS } from "./pares-chavetas.mjs"; // os das chavetas (#656), no fim deste bloco
export const PARES_DOS_HOOKS = [
  {
    // O sinal de um guard-hook e a negacao. Mutar `negar(` deixa o hook a permitir tudo em
    // silencio, que e exatamente a falha que uma suite tem de apanhar.
    alvo: ".claude/hooks/lib/fronteira.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    // As condicoes da decisao, marcadas com `nega(` para terem a forma que a varredura ja
    // le. Sem o marcador, o sinal teria de casar tres sintaxes de `return` — string literal,
    // template literal e um ternario — sem casar o `return null`, e isso e fragil ao ponto de
    // ser o proximo `TP8`. O neutro devolve `null`, que e a forma de PERMITIR deste ficheiro:
    // mutar um sitio deixa a fronteira a autorizar exactamente uma classe de escrita.
    //
    // `(?<!const\s)` pela mesma razao que o `(?<!function\s)` do vizinho: mutar a DEFINICAO da
    // erro de sintaxe, a suite fica vermelha pela razao errada, e a varredura conta-o como
    // cobertura. Aqui a definicao e uma arrow atribuida a `const`.
    sinal: /(?<![\w.$])(?<!const\s)nega\(/,
    neutro: "((x) => null)(",
  },
  {
    // A outra metade de `hooks/lib/`: o que conta como invocacao DESTRUTIVA de git. A recusa
    // aqui e `return true` — o ficheiro responde a "isto e perigoso?", logo o `true` e que nega.
    // O neutro e `return false`: cada mutacao deixa passar uma forma insegura de cada vez.
    alvo: ".claude/hooks/lib/verbos-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<=^\s*(?:if \(.*\) )?)return true(?=;)/,
    neutro: "return false",
  },
  {
    // O modulo-FOLHA da fronteira (#243): o que E a fronteira e qual e o verbo real de um segmento.
    // Nao nega — decide. Os sitios sao as tres perguntas, e o neutro responde sempre "nao": um
    // caminho da fronteira deixa de o ser, uma flag passa a engolir o alvo, uma cabeca deixa de o ser.
    alvo: ".claude/hooks/lib/fronteira-dados.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])(?:CAMINHOS_FRONTEIRA\.some|FRONTEIRA\.test|CABECAS\.has)\(/,
    neutro: "((x) => false)(",
  },
  {
    // A terceira peca (#185): os caminhos escritos de outra maneira. Nao nega — reescreve, e o
    // `fronteira.mjs` nega pelo texto reescrito. O sinal e `formaCanonica(`: o sitio que diz "isto
    // da na fronteira". O neutro devolve `null` (FORA): cada mutacao deixa uma forma de escrever o
    // caminho, ou o directorio de um `cd`, por reconhecer. A definicao e uma `const` atribuida,
    // e `formaCanonica =` nao casa.
    alvo: ".claude/hooks/lib/caminhos.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])formaCanonica\(/,
    neutro: "((x) => null)(",
  },
  {
    // O LEXER (#336; em `comandos.mjs` desde o #580). Nao nega: diz onde acaba uma substituicao, umas aspas ou um heredoc. O neutro
    // devolve o FIM do texto — a mutacao engole o resto do comando numa palavra (ou num corpo de heredoc), e
    // os casos de estrutura do `tests-posicao.mjs` tem de ficar vermelhos. Auto-contido de proposito: um nome
    // que nao existisse no ambito lancava, caia no `erro-ao-analisar`, e contava como morto pela razao errada.
    // As DEFINICOES (`const fechaSubst =`, `function fechaHeredoc(`) nao casam. Ficam de fora os ciclos que
    // seguem as aspas SIMPLES (o `indexOf`), as CRASES (dentro e fora de aspas duplas) e o `$'...'` — e dito,
    // para nao se ler "o lexer coberto" a mais. O `aritmetica()` usa o `fechaSubst(`, e entra.
    alvo: ".claude/hooks/lib/comandos.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])(?<!function\s)(?:fechaSubst|fechaAspas|fechaHeredoc)\(/,
    neutro: "((t) => t.length)(",
  },
  {
    // #639: o verbo que e ele proprio `git` (o 1.o era o valor de uma flag ou de uma atribuicao) resolve-se outra vez. O sinal e a
    // condicao do ciclo (sem o literal: a varredura le as strings em branco, e `"git"` sao 5 caracteres); o neutro `false`
    // desliga-o — e os `FORCES` do #639 (`sudo -u git git push --force`...) voltam a passar.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<=while \(i < toks\.length && )nome\(toks\[i\]\) === .{5}(?= && !aliasGit\) \{)/,
    neutro: "false",
  },
  {
    // #639, o 2.o leitor: com um `alias.git` no comando, o ciclo acima NAO corre (o `git git status` corre o alias). O neutro
    // `true` ignora o alias — e os `GIT_CONFIG_PARAMETERS="'alias.git=commit ...'" git git status` voltam a passar.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<=nome\(toks\[i\]\) === .{5} && )!aliasGit(?=\) \{)/,
    neutro: "true",
  },
  // --- #640: o `repeat N` do zsh. Um par por regra; cada um tem o seu caso vermelho no `tests-repeat.mjs`. As strings sao
  // lidas em branco pela varredura: `"repeat"` sao 8 caracteres, `"git"` 5, `"'"` 3, `"$'"` 4.
  {
    // O ramo do `repeat`, no ciclo das `invocacoes` E no `comandoOpaco` (dois sitios): sem ele, `repeat 1 git commit` passa, e
    // `repeat 1 sh -c 'cd r && git push --force'` nao parte o `&&` citado.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<=if \()t === .{8}(?=\) \{)/,
    neutro: "false",
  },
  {
    // A abertura das aspas: DOIS sitios, a `contagem` e o `zonasCitadas` (a mesma linha; a varredura le uma linha de cada vez,
    // e um sinal com `\n` nunca casava — o 1.o leitor). Sem a da `contagem`, `repeat "1 + 1" git push --force` le o `"1` como
    // numero e o `+` para o ciclo.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /else if \(c === .{3} \|\| c === .{3}\) aspa = c;/,
    neutro: "else if (false) aspa = c;",
  },
  {
    // A palavra comeca no cru a seguir ao `repeat`, e nao no do limpo seguinte: `repeat " 1 + 1" git push --force` passa.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /contagem\(crus, idx\[i \+ o\] \+ 1\)/,
    neutro: "contagem(crus, idx[i + o + 1])",
  },
  {
    // As tres formas da lista fechada, cada uma com o seu `git --version` (que so deixa com a contagem conhecida): o numero e
    // as variaveis (`repeat 1`), o `$(...)` (`repeat $(echo 1)`) e a aritmetica entre aspas (`repeat "1 + 1"`).
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<=if \()CONTAGEM_SIMPLES\.test\(nu\)/,
    neutro: "false",
  },
  {
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<=if \()CONTAGEM_OPACA\.test\(/,
    neutro: "false && (",
  },
  {
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /conhecida: ABRE_ASPAS\.test\(palavra\) && ARITMETICA\.test\(nu\)/,
    neutro: "conhecida: false",
  },
  {
    // So a aritmetica: sem ela, `repeat "a;b" git --version` e uma contagem conhecida, e deixa num protegido.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<=&& )ARITMETICA\.test\(nu\)/,
    neutro: "true",
  },
  {
    // O `repeat` na posicao do UTILIZADOR de um `su` nao e o builtin: sem isto, `su repeat -c'git push --force'` passa.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /!\(depoisDeSu && !utilizador && !anteriorEraFlag\)/,
    neutro: "true",
  },
  // Fica SEM par, e e dito: o `idx.splice` do `-c` colado de um `su`. Medido numa copia sem ele: `su -c'repeat " 1 + 1" git
  // push --force'` continua a negar (o avanco depois de uma contagem desconhecida apanha o push), logo nenhum caso o separa.
  {
    // Uma aspa que nao fecha ocupa so o 1.o cru: juntar ate ao fim do segmento escondia o `git` (`repeat 1"x git commit`).
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /if \(aspa\) return \{ fim: ic, conhecida: false \};/,
    neutro: ";",
  },
  {
    // O `)` que o `$((...))` deixa: sem o consumir, `sh -c 'repeat $(( n + 1 )) git push --force'` para no `)`.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<=RESTO_DO_ARITMETICO\.test\(crus\[k \+ 1\] \?\? ..\)\) )k\+\+;/,
    neutro: "k;",
  },
  {
    // O `repeat` sai SOZINHO antes de um `git` ou de um `WRAPPERS_OPACOS`: sem isso, `sudo -u repeat git commit` le o `git`
    // como contagem (e nao ha invocacao), e `sudo -u repeat sh -c 'git status; git push --force'` perde a opacidade.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /nome\(c\) === .{5} \|\| WRAPPERS_OPACOS\.has\(nome\(c\)\)/,
    neutro: "false",
  },
  {
    // O `repeat` sozinho fica OPACO: sem isso, `bash -c x; repeat git bash <<EOF` cria uma invocacao visivel, e o corpo do
    // heredoc (com um force-push) deixa de ser varrido.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<=proximo: i \+ 1, )opaco: true/,
    neutro: "opaco: false",
  },
  {
    // Depois de uma contagem DESCONHECIDA, avanca ate ao `git`: sem isso, `sh -c "repeat \"1 + 1\" git push --force"` para no `+`.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /if \(!conhecida\) while/,
    neutro: "if (false) while",
  },
  {
    // O avanco para noutro `repeat`: sem isso, `repeat 1+1 repeat $N git push --force` salta o 2.o e para no `$N` (o P3 (e)).
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /\|\| \(t === .{8} && crus\[idx\[k \+ o\]\] === .{8}\) (?=\|\| t\.startsWith)/,
    neutro: "",
  },
  {
    // ... so num `repeat` CRU: sem isso, `repeat 1+1 X="a repeat" $SHELL -c 'cd r && git push --force'` para no fim do valor.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: / && crus\[idx\[k \+ o\]\] === .{8}(?=\) \|\| t\.startsWith)/,
    neutro: "",
  },
  {
    // A contagem desconhecida marca a invocacao como OPACA: sem isso, `repeat 1+1 git --version` deixa num protegido.
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /if \(r\.opaco\) viuWrapperOpaco = true;/,
    neutro: ";",
  },
  // #607 (PR 1a): o `sg`, o `flock` e uma cabeca que nao se le no guard do branch. Cada par desliga um ramo; o caso que fica
  // vermelho esta no `tests-wrappers-shell.mjs` (entre parenteses: o que passa a deixar).
  ...[
    [/if \(t\.startsWith\(.{3}\) \|\| t\.includes\(OPACO\)\) \{/, "if (false) {"], // a cabeca `$X` e wrapper (`$SHELL -c 'git commit'`)
    // ... e OPACO (a invocacao de `$SHELL -c 'git push'` deixa de vir opaca)
    [/\[viuWrapper, viuWrapperOpaco, anteriorEraFlag\] = \[true, true, false\];/, "[viuWrapper, viuWrapperOpaco, anteriorEraFlag] = [true, false, false];"],
    [/if \(COM_POSICIONAL\.includes\(base\)\)/, "if (false)"], // o posicional (`flock -w 5 /tmp/l -c 'git commit'`)
    [/\.\.\.COM_POSICIONAL, \.\.\.SHELL_POR_ARGUMENTO,/, ""], // nos `WRAPPERS` (o ciclo para no `sg`/`flock`)
    [/(?<=, .{6}, )\.\.\.SHELL_POR_ARGUMENTO\]\);/, "]);"], // nos `WRAPPERS_OPACOS` (atras de um `flock -c`, a vista)
    [/(?<=\.\.\.SHELLS, .{5}, )\.\.\.SU, (?=.{6}, \.\.\.SHELL_POR_ARGUMENTO)/, ""], // o `su` opaco pela lista unica
    // As DUAS leituras de uma cabeca ambigua (`sudo -u sg git push -o "a;b" --force`, a regressao do 1.o leitor), e o inteiro
    // junto ao partido (sem ele, o `--force` sai do segmento).
    [/if \(anteriorEraFlag && \(WRAPPERS_OPACOS\.has\(base\) \|\| t\.startsWith\(.{3}\) \|\| t\.includes\(OPACO\)\)\) return AMBOS;/, ";"],
    [/o === AMBOS \? seg \+ .{4} \+ parte\(seg\) :/, "o === AMBOS ? parte(seg) :"],
  ].map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/invocacoes-git.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // O heredoc dado a uma cabeca que nao se le (`$SHELL <<EOF`, `cat <<EOF | $SHELL`; o 1.o leitor).
  ...[[/ \|\| opaca\(equals\);/, ";"], [/(?<=const opaca = \(equals\) => )\(aVista\(equals\)\.length === 0 && CABECA_VARIAVEL\.test\(quem\)\) \|\| /, ""]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/guard-protected-branch.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // As listas: o `sg`/`flock`/`script` no posicional; o `sg`/`flock` na lista unica (perdem a opacidade: o teste do
  // `viaWrapperOpaco` mata-o); o `sg` no stdin (o corpo de `sg g <<EOF` deixa de se varrer).
  ...[[/(?<=export const COM_POSICIONAL = \[\.\.\.SU), .{4}, .{7}, .{8}(?=\];)/, ""],
    [/(?<=export const SHELL_POR_ARGUMENTO = \[).{4}, .{7}, (?=.{8}, .{7}\];)/, ""], [/(?<=export const SHELL_DO_STDIN = \[\.\.\.SU), .{4}(?=\];)/, ""]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/fronteira-dados.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  {
    // O `cd` atras de um `repeat` e seguido no guard: sem isso, `repeat 1 cd <repo em main> && git commit` (de uma feature) passa.
    alvo: ".claude/hooks/guard-protected-branch.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<=const REPEAT_DO_CD = ).{13} \+ CONTAGEM_DO_CD/,
    neutro: '""',
  },
  // #607 (PR 1b): a fronteira le o `sg`/`flock`/`script`/`watch` (o `corpoDe`). Cada par desliga um ramo; o vermelho esta no
  // `tests-fronteira-shell-argumento.mjs` (o codigo de shell, o stdin, as regras do `corpoDe`) ou no `tests-wrappers-shell.mjs`.
  ...[[/if \(corpoDe\(base, argv\.slice\(p \+ 1\)\)\.comandos\.length\) return .{7};/, ";"], // o codigo de shell e opaco
    [/ \|\| SHELL_POR_ARGUMENTO\.includes\(nomeBase\(w\)\)\)/, ")"]] // depois de um executor
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/posicao.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  ...[[/if \(SHELL_POR_ARGUMENTO\.includes\(base\) && recebePorArgumento\(argv, v\)\) return true;/, ";"], // `| sg staff` no verbo
    [/argv\.some\(\(w, k\) => k > v && SHELL_POR_ARGUMENTO\.includes\(nomeBase\(w\)\) && recebePorArgumento\(argv, k\)\);/, "false;"], // `| caffeinate sg g`
    [/return c\.semComando \|\| /, "return "], [/ \|\| \(c\.comandos\.length > 0 && valoresRecebem\(c\.comandos\)\);/, ";"]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/recebe.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  ...[[/ \|\| scriptSemComando\(quem\)\)/, ")"], [/ \|\| scriptSemComando\(aJusante\)/, ""],
    // Os do #666 (os corpos no `diretorios`) vivem no `pares-publicos.mjs`, ao lado dos do `corposQueCorrem`.
  ]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/guard-protected-branch.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  ...[[/if \(args\[k\]\?\.texto === .{4}\) k\+\+;/, ";"], // o `--` e o `-c` do `sg` (dois sitios)
    [/if \(m\) \{/, "if (false) {"], // o `-c` logo a seguir ao lock do `flock`
    [/!o\.letras\.includes\(.{3}\) && /, ""], [/o\.posicionais\.length <= 1/, "true"], // o `script -p` e o `script` com comando
    [/, opcoes\(args, .{8}, .{3}\)\]/, "]"], // as duas leituras do `-t` (`script -t -p`)
    [/if \(o\.letras\.includes\(.{3}\) \|\| /, "if ("], [/if \(cands\.length === 1 && cands\[0\]\.includes\(.{3}\)\) vistas \+= .{3};/, ";"], // `-x`/`--exec`
    [/if \(l === .{3} && valor !== undefined\) poe\(valor, k\);/, ";"], [/if \(cands\.some\(\(a\) => a\.includes\(.{3}\)\) && valor !== undefined\) poe\(valor, k\);/, ";"],
    [/cands\.some\(\(a\) => a\[0\] === .{3}\) \? args\[\+\+k\]\?\.texto : undefined/, "undefined"], [/if \(opt\.includes\(l\)\) break;/, ";"], // `--w 5`, `-dx`
    [/if \(t === .{4}\) \{/, "if (false) {"], [/if \(!t\.startsWith\(.{3}\) \|\| t === .{3}\) \{/, "if (false) {"], [/if \(!permuta\) break;/, ";"]]
    // o `--`, os posicionais, e o `script` que le opcoes depois deles
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/shell-por-argumento.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  // #640: o `resto()` consome o `repeat 1` (sem isso, `repeat 1 cat <f>` nega e o `repeat 1 cd` nao e seguido); antes de um
  // `cd`, so com `1` (`repeat 2 cd /tmp && rm x.mjs` seguia o `cd`); e o `repeat` nos `EXECUTORES` (`| repeat 1+1 bash`; uma
  // linha so com o `"repeat"` em branco — a varredura le uma linha de cada vez).
  ...[[/(?<=if \()t === .{8}(?= && )/, "false"], [/toks\[1\] === .{3} \|\| /, "true || "]]
    .map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/fronteira-dados.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  ...[[/^ {2}.{8},$/, ""]].map(([sinal, neutro]) => ({ alvo: ".claude/hooks/lib/posicao.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal, neutro })),
  {
    // O PISO da fronteira (#631: saiu do `fronteira.mjs`). E quase so dados (a `LEITURA` e as regex); o que decide
    // e o `saidasDoGit`, para onde ESCREVE uma invocacao do `git` (#237). O sinal sao os tres sitios que juntam uma
    // saida; o neutro empurra para um array deitado fora — cada mutacao deixa um `--output=`, um `bundle create` ou um
    // `git init` para a fronteira por ver (`tests-fronteira-descuidos.mjs`).
    alvo: ".claude/hooks/lib/fronteira-piso.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])saidas\.push\(/,
    neutro: "[].push(",
  },
  {
    // Quem RECEBE codigo pelo stdin, por posicao (#566, #600; em `recebe.mjs` desde o #631). Os sitios sao as duas
    // perguntas que decidem — o script E o stdin? (`leStdin`) e o `su` corre-o? (`suRecebe`) —; o neutro responde
    // "nao", e cada mutacao deixa um `| bash`, um `| $SHELL` ou um `| su` por negar. A definicao `function leStdin(`
    // fica de fora pelo lookbehind; a do `suRecebe` e uma `const` atribuida, e nao casa.
    alvo: ".claude/hooks/lib/recebe.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])(?<!function\s)(?:leStdin|suRecebe)\(/,
    neutro: "((..._) => false)(",
  },
  {
    // A entrada, a saida e o PRAZO do guard (#227). Os sitios de chamada de `negar(` sao dois: o
    // prazo esgotado, e a negacao que o worker passa ao processo principal. Mutado um, o guard
    // permite o que devia negar. A definicao (`export function negar(`) nao conta.
    alvo: ".claude/hooks/lib/resposta.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])(?<!function\s)negar\(/,
    neutro: "(() => {})(",
  },
  {
    // O parser do `git status --porcelain -z` (A3 do #195), partilhado pelo `stop-verify` e pelo
    // `session-context`. Nao nega nem avisa: o seu sinal e o caminho que ENTREGA — mutado, um hook
    // deixa de ver os ficheiros tocados, e a divida desaparece em silencio.
    alvo: ".claude/hooks/lib/porcelain.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])caminhos\.push\(/,
    neutro: "(() => {})(",
  },
  {
    // O ambito do Bash de um subagente (S-01 do #195). O sinal e o `return false` que recusa um
    // comando composto ou com `--output`: mutado para `true`, esse comando passa. A recusa fora dos
    // prefixos vem do `.some(...)` e mede-se pelos testes de ponta a ponta, nao por este par.
    alvo: ".claude/hooks/lib/ambito-agente.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /return false(?=;)/,
    neutro: "return true",
  },
  {
    // Os branches protegidos numa so fonte (#257). O sinal e o default de quando o JSON falta ou e invalido:
    // mutado para `[]`, um hook sem config deixava de proteger qualquer branch — falha aberta.
    alvo: ".claude/hooks/lib/protegidos.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /lista: PROTEGIDOS_POR_OMISSAO(?=, estado)/,
    neutro: "lista: []",
  },
  {
    // O hook que liga o ambito ao payload. Um so sitio de `negar(`: mutado, nada nega.
    alvo: ".claude/hooks/guard-subagent-bash.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])(?<!function\s)negar\(/,
    neutro: "(() => {})(",
  },
  {
    // O hook dos nomes proibidos nos textos publicados (#375b). Cada `negar(` e um estado: a lib em falta, a lista
    // que nao serve, o texto por ler, o nome achado. Mutado um, esse caso publica.
    alvo: ".claude/hooks/guard-textos-publicos.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])(?<!function\s)negar\(/,
    neutro: "(() => {})(",
  },
  {
    // ...e o que ele le (#375b). O que NAO se consegue ler vai para o `porLer` (o hook nega): desligado um, uma
    // expansao ou um pipe passavam a texto lido, e o nome dentro deles publicava-se.
    alvo: ".claude/hooks/lib/textos-publicos.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])out\.porLer\.push\(/,
    neutro: "(() => {})(",
  },
  {
    // ...e o que ele LE: desligado um `out.textos.push(`, esse texto (um ficheiro, um heredoc) nao era procurado.
    alvo: ".claude/hooks/lib/textos-publicos.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])out\.textos\.push\(/,
    neutro: "(() => {})(",
  },
  {
    // ...e para ONDE publica (#399): desligado um `out.alvoExterno = true`, um repo DESLIGADO publicava noutro repo
    // sem verificacao. O neutro mantem o valor (`falhou = falhou;`): um `false` desfaria o `true` de outro sitio.
    alvo: ".claude/hooks/lib/textos-publicos.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])out\.alvoExterno = true/,
    neutro: "out.alvoExterno = out.alvoExterno",
  },
  {
    alvo: ".claude/hooks/guard-protected-branch.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    // `(?<!function\s)`: sem isto o padrao casava a DEFINICAO `function negar(razao)`, e
    // mutar uma definicao da erro de sintaxe — a suite ficava vermelha pela razao errada e a
    // varredura contava-o como cobertura. So os sitios de CHAMADA sao mutacoes com sentido.
    sinal: /(?<![\w.$])(?<!function\s)negar\(/,
    neutro: "(() => {})(",
  },
  {
    // Estes dois nao negam: informam. O seu sinal e o `console.log` do payload — mutado, o
    // hook fica mudo, e uma suite que afirme o conteudo tem de ficar vermelha.
    alvo: ".claude/hooks/session-context.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])console\.log\(/,
    neutro: "(() => {})(",
  },
  {
    alvo: ".claude/hooks/stop-verify.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])console\.log\(/,
    neutro: "(() => {})(",
  },
  // --- As ATRIBUICOES (#546): as duas definicoes de `fronteira-dados.mjs`, em cada sitio que as CHAMA (a definicao nao e
  // um sitio). O neutro responde "nao e atribuicao": a palavra deixa de se saltar, e o perigo que vinha a seguir (o `git`,
  // o `GIT_PAGER`, o interpretador) ou o verbo da allowlist deixa de se ver. Ficam de fora, e e dito: a LARGA no
  // `RECEBE_CODIGO` (`fronteira-piso.mjs`, #631), dentro de uma template string que a varredura nao le — um controlo manual do
  // #546 (a regex antiga) ficou vermelho no `env X+=1 $C <<EOF`; as linhas
  // `.every(...)` do `defineGhRepo`/`mudaONode` (ensombradas pelo `cabeca()`), e o `nomeDaAtribuicao(` nos argumentos
  // de um `export` (um argumento sem `=` com `[`/`+` nem e valido em bash: o mutante e equivalente). O do guard dos
  // branches esta no `invocacoes-git.mjs` desde o #580.
  ...[".claude/hooks/lib/invocacoes-git.mjs", ".claude/hooks/lib/verbos-git.mjs", ".claude/hooks/lib/posicao.mjs"].map((alvo) => ({
    alvo,
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])ATRIBUICAO_LARGA\.test\(/,
    neutro: "((x) => false)(",
  })),
  // A do BASH onde decide o verbo (a allowlist do `levaMarcador`, so com o indice literal desde o M3 do `/audit` da
  // v0.63.6; a leitura nova do `verboEm`) e, no `cabeca-comando` (era o `textos-publicos` ate ao #580), so a do `cabeca()`
  // pelo CRU: os outros dois do ficheiro sao os `.every(...)` ensombrados, acima.
  ...[[".claude/hooks/lib/caminhos.mjs", /(?<![\w.$])ATRIBUICAO_BASH_LITERAL\.test\(/], [".claude/hooks/lib/posicao.mjs", /(?<![\w.$])ATRIBUICAO_BASH\.test\(/],
    [".claude/hooks/lib/cabeca-comando.mjs", /(?<![\w.$])ATRIBUICAO_BASH\.test\((?=ws\[i\]\.cru\))/]].map(([alvo, sinal]) => ({
    alvo,
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal,
    neutro: "((x) => false)(",
  })),
  // A LARGA depois de um `env`/`sudo`: no `depoisDeAtribuidora` (duas seguidas, `env A-B=1 C-D=1 $N`) e no `cabeca()`.
  ...[".claude/hooks/lib/fronteira-dados.mjs", ".claude/hooks/lib/cabeca-comando.mjs"].map((alvo) => ({
    alvo,
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])ATRIBUICAO_LARGA\.test\(/,
    neutro: "((x) => false)(",
  })),
  {
    // Cada forma que muda o `node` e tira a isencao do `commit-msg` (#536, #545, #546), uma por linha: desligada uma,
    // essa forma passava a deixar o `node .githooks/commit-msg` isento depois de mudar o `node`. Casa tambem a 1.a linha
    // do `defineGhRepo` (o `GH_REPO` que o `cabeca()` recolhe), a mesma forma: desligada, um `sudo GH_REPO=o/r gh` publicava.
    // Em `cabeca-comando.mjs` desde o #580.
    alvo: ".claude/hooks/lib/cabeca-comando.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /^ {2}if \((?=.+\) return true;$)/,
    neutro: "  if (false && ",
  },
  {
    // #565: as duas cabecas que mudam a pasta (`env -C`/`--chdir`, `sudo -D`/`-i`/`--login`), uma por linha: desligada
    // uma, um `-F f` relativo desse `gh` lia-se no cwd do hook e publicava-se o de outra pasta (o caso da pasta mudada).
    alvo: ".claude/hooks/lib/cabeca-comando.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    // O sinal sem o literal (a varredura le as linhas com o conteudo das strings em branco, `"env"` vira `"   "`).
    sinal: /^ {4}if \((?=vistas\.has\()/,
    neutro: "    if (false && ",
  },
  {
    // #565: o despacho das palavras `gh`/`git` que NAO sao o verbo do `cabeca()` (a do verbo despacha-se noutra linha).
    // Desligado, volta-se exatamente ao `main`: o valor de uma flag de cabeca esconde o `gh` (`env -u FOO gh`,
    // `sudo -u eu git commit`), e so os casos do #565 ficam vermelhos.
    alvo: ".claude/hooks/lib/textos-publicos.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])despacha\(cmd, ws, k,/,
    neutro: "(() => {})(cmd, ws, k,",
  },
  {
    // O `+=` literal das variaveis que o git executa e do `NODE_OPTIONS` com `data:`: tirado, o `GIT_PAGER+=cmd` e o
    // `NODE_OPTIONS+='--import=data:...'` deixavam de se ler.
    alvo: ".claude/hooks/lib/verbos-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<=_\\d\+\)|GIT_CONFIG_PARAMETERS)\\\+\?(?==)/,
    neutro: "",
  },
  {
    alvo: ".claude/hooks/lib/posicao.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<=NODE_OPTIONS)\\\+\?(?==)/,
    neutro: "",
  },
  // --- O `/audit` da v0.64.0 (#605): cada decisao nova do guard do branch e da fronteira, com o seu vermelho ---------
  // O `comandoOpaco` por segmento: desligado, nenhum segmento parte as aspas, e o `-c` composto esconde o force-push.
  // O `su`/`runuser` do #600 no ciclo das invocacoes (o `-c` colado e o salto do utilizador), que ficaram sem par no #580.
  // E os da 2.a passagem dos leitores: a barra literal nas plicas (`echo 'C:\'; git push --force`), a cabeca que nao se
  // le (`$SHELL -c`), e o pedaco NAO VAZIO do `ultimoComando` (`bash -c x && (git commit -F -) <<EOF` passava a negar).
  // Ficam de fora, e e dito: a remocao das redireccoes e das expansoes no `ultimoComando` (regex literais, provadas pelos
  // controlos `2>&1`/`&>`/`${X}`/`$(...)` do `tests-opaco-segmento.mjs`), e o fim `[\s;&|)]` do `ehShell`, numa template
  // string que a varredura le em branco (provado por `| bash;` e `| bash)`).
  ...[[/(?<![\w.$])comandoOpaco\(seg, equals\);/, "false;"], [/(?<![\w.$])SU_C_COLADO\.exec\(/, "/(?!)/.exec("],
    // (O `su`/`runuser` como posicional passou a `COM_POSICIONAL` no #607, e o par dele e o do `if (COM_POSICIONAL...)`.)
    [/ && aspa !== .{3}(?=\) \{ z\[k \+ 1\])/, ""],
    [/return t\.startsWith\(.{3}\) \|\| t\.includes\(OPACO\);/, "return false;"],
    [/\.filter\(\(p\) => p\.trim\(\)\)/, ".filter(() => true)"]].map(([sinal, neutro]) => ({
    alvo: ".claude/hooks/lib/invocacoes-git.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal,
    neutro,
  })),
  {
    // Quem recebe o corpo do heredoc e o ULTIMO comando do preambulo: desligado (o preambulo inteiro), um git antes da
    // shell (`git stripspace | bash <<EOF`) volta a fazer do corpo texto.
    alvo: ".claude/hooks/guard-protected-branch.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])ultimoComando\(preambulo\)/,
    neutro: "(preambulo)",
  },
  {
    // O fallback do `main`: a shell vista no preambulo inteiro. Desligado, `while read l; do bash -s; done <<EOF` (o `quem`
    // e o `done`) deixava de varrer o corpo com o force-push.
    alvo: ".claude/hooks/guard-protected-branch.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: / \|\| ehShell\(preambulo, equals\)/,
    neutro: "",
  },
  // O `$'...'` descodificado e o `$"..."` lido como aspas duplas, no `desaspa`: desligado um, a forma dele volta a apagar o
  // caminho da fronteira (`rm -r $'.claude/hooks'`, `rm -r $".claude/hooks"`).
  ...[[/(?<![\w.$])ansiC\(t\.slice\(k \+ 2, j\)\)/, "(t.slice(0, 0))"], [/\{ k \+= 1; continue; \}/, "{}"]].map(([sinal, neutro]) => ({
    alvo: ".claude/hooks/lib/caminhos.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal,
    neutro,
  })),
  ...PARES_DAS_CHAVETAS,
];
