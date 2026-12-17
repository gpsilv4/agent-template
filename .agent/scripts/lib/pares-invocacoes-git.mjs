/**
 * Os pares da varredura para o `.claude/hooks/lib/invocacoes-git.mjs` — {{PROJECT_NAME}}
 *
 * O verbo que e ele proprio `git` (#639) e os wrappers do guard do branch (`sg`, `flock`, a cabeca que nao se le:
 * #607). A parte do `pares-hooks.mjs` porque ele estava a 500 linhas (o Guard 17, #719); o `pares-hooks.mjs`
 * junta-os NO MESMO SITIO da ordem em que estavam — a varredura corre pela ordem da tabela, e a ordem e semantica.
 *
 * Nao tem sitios de recusa — e uma tabela. O formato de cada entrada esta no `pares.mjs`.
 */
export const PARES_DAS_INVOCACOES_GIT = [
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
    // No `fimDaPalavra` (#704): o mutante "junta ate ao fim" como o defeito original, na `contagem` e na atribuicao.
    sinal: /^ {2}return null;$/,
    neutro: "  return crus.length - 1;",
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
];
