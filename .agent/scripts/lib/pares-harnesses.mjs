/**
 * Os pares da varredura para os HARNESSES dos testes (`tests/harness/`) — {{PROJECT_NAME}}
 *
 * Saiu do `pares.mjs` quando ele chegou as 497 linhas (#719, a folga 2): os itens da `v0.64.2` acrescentam-lhe
 * pares (o #698, um script novo). O `pares.mjs` junta-os no MESMO sitio da ordem em que estavam — a varredura corre
 * pela ordem da tabela, e a ordem e semantica.
 *
 * Nao tem sitios de recusa — e uma tabela. O formato de cada entrada esta no `pares.mjs`.
 */
export const PARES_DOS_HARNESSES = [
  // #650: o hook com PRAZO nos testes (`harness/hook-com-prazo.mjs`), cada regra com o seu vermelho no
  // `tests-hook-com-prazo.mjs`: o prazo (sem ele, o hook "parado" volta aos 3 s e nao "pendurou"), a deteccao, e a saida
  // com 3 (sem ela, a suite segue e escreve um FAIL). `"SIGKILL"` sao 9 caracteres e `"ETIMEDOUT"` 11, em branco.
  // E a LIGACAO (os dois leitores): o `chamaOuSai` sai com um pendurado, e o `decisaoDoGuard` passa por ele — sem um ou sem
  // o outro, o `decisaoDoGuard` real volta a LANCAR (um FAIL dentro de um `test()`); o exit != 0 lanca; e o eco sem U+2028.
  ...[[/timeout: prazoMs, killSignal: .{9}/, ""], [/r\.error\?\.code === .{11}/, "false"], [/process\.exit\(CODIGO_PENDUROU\);/, ";"],
    [/if \(r\.pendurou\) saiPorquePendurou\(hook, input, prazoMs\);/, ";"],
    [/chamaOuSai\(hook, JSON\.stringify\(payload\), \{ prazoMs \}\)/, "chamaComPrazo(hook, JSON.stringify(payload), { prazoMs })"],
    [/if \(r\.status !== 0\) throw new Error\(.+\);$/, ";"], [/\.replace\(\/\[\\r\\n\\u2028\\u2029\]\/g, .{3}\)/, ""]]
    .map(([sinal, neutro]) => ({ alvo: ".agent/scripts/tests/harness/hook-com-prazo.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal, neutro })),
  {
    // Os HARNESSES nao estavam em `PARES` nem na descoberta — zero cobertura de mutacao nos
    // ficheiros que decidem o veredicto de ~260 testes. Medido: reverter a assercao ao nivel
    // da linha WARN, apagar as invariantes WARN<->exit, ou apagar o `if (code !== expect.code)`
    // deixavam tudo verde.
    alvo: ".agent/scripts/tests/harness/test-harness.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])problems\.push\(/,
    neutro: "(() => {})(",
  },
  {
    // O harness dos testes do varredor. Extraido pela catraca do Guard 17, e TEM sitios de
    // recusa (e ele que compara output e exit code), logo nao cabe na isencao dos harnesses
    // que so montam fixtures. Desligar um deles faz a suite do medidor aceitar tudo — e o
    // medidor e a unica coisa que afirma que as outras suites afirmam alguma coisa.
    alvo: ".agent/scripts/tests/harness/test-sweep-harness.mjs",
    suite: ".agent/scripts/tests/test-mutation-sweep.mjs",
    sinal: /(?<![\w.$])problems\.push\(/,
    neutro: "(() => {})(",
  },
  {
    // O harness do simulador de `/upgrade`, extraido quando a suite passou as 500 linhas e a
    // catraca do Guard 17 exigiu a divisao. Entrou na descoberta no momento em que ganhou o
    // prefixo `test-` da convencao — e a descoberta reclamou logo, com razao: um harness DECIDE
    // o veredicto de toda a suite que o usa.
    //
    // O `sinal` e o `throw`, e nao um `warn(`/`problemas.push(`: este harness nao reporta, ele
    // PARA. A unica recusa que tem e a do `fatal` injectado no motor — desliga-la faz um `cenario`
    // que devia reprovar seguir em frente e a suite passar a medir outra coisa.
    alvo: ".agent/scripts/tests/harness/test-upgrade-harness.mjs",
    suite: ".agent/scripts/tests/test-simulate-upgrade.mjs",
    sinal: /(?<![\w.$])throw new Error\(/,
    neutro: "(() => {})(",
  },
  {
    // A fixture da ordem por alvo (#156/#553). UM sitio de recusa, o "o ENTRY_MEDIDA nao aplicou" (`confereMedida`):
    // sem ele, um `replace` que deixasse de aplicar punha os testes do dono medido a medir o runner da convencao.
    alvo: ".agent/scripts/tests/harness/fixture-ordem.mjs",
    suite: ".agent/scripts/tests/test-mutation-sweep.mjs",
    sinal: /(?<![\w.$])throw new Error\(/,
    neutro: "(() => {})(",
  },
  // As fixtures do §4 do `/upgrade` (#723, sairam do `test-modo-upgrade`): o `git` que para num comando falhado. Calado,
  // um `rev-parse` falhado dava um SHA vazio, e os casos do §4 comparavam a marca com nada.
  { alvo: ".agent/scripts/tests/harness/modo-upgrade-fixtura.mjs", suite: ".agent/scripts/tests/test-modo-upgrade.mjs", sinal: /(?<![\w.$])throw new Error\(/, neutro: "(() => {})(" },
  // O `git` das fixtures e o `bash` do §4 com o ambiente inteiro de quem corre: o `GIT_DIR` herdado volta (#611).
  { alvo: ".agent/scripts/tests/harness/modo-upgrade-fixtura.mjs", suite: ".agent/scripts/tests/test-modo-upgrade.mjs", sinal: /(?<=env: )gitIsolado\(\)(?= \}\))/, neutro: "process.env" },
  // A escolha do §4 pela marca (#723): sem ela, uma marca parcial corria o §4 do `upgrade.md`, sem a flag.
  { alvo: ".agent/scripts/tests/harness/modo-upgrade-fixtura.mjs", suite: ".agent/scripts/tests/test-modo-upgrade.mjs", sinal: /(?<=: )ehParcial\(marca\)(?= \?)/, neutro: "false" },
  // O ambiente isolado do `git` das fixtures (#611): sem o filtro, um `GIT_DIR` herdado aponta a fixture para outro
  // repo; sem a config global a `/dev/null`, o `~/.gitconfig` de quem corre (um `core.hooksPath`) entra nela.
  { alvo: ".agent/scripts/tests/harness/git-isolado.mjs", suite: ".agent/scripts/tests/test-ci-exemplo.mjs", sinal: /!\/\^GIT_\/\.test\(k\)/, neutro: "true" },
  { alvo: ".agent/scripts/tests/harness/git-isolado.mjs", suite: ".agent/scripts/tests/test-ci-exemplo.mjs", sinal: /(?<=\.\.\.limpo, )GIT_CONFIG_GLOBAL(?=:)/, neutro: "GIT_IGNORADA" },
  // O isco (#715): sem comparar o `.git` ou sem lhe dar o `GIT_DIR`, todo o caso do isco passava calado — o controlo (o
  // repo sem isolar, que escreve) vive no `test-commit-msg`. E cada fixture com o ambiente de quem corre: o isco muda.
  { alvo: ".agent/scripts/tests/harness/git-isolado.mjs", suite: ".agent/scripts/tests/test-commit-msg.mjs", sinal: /(?<=mudou: )foto\(gitDir\) !== antes/, neutro: "false" },
  { alvo: ".agent/scripts/tests/harness/git-isolado.mjs", suite: ".agent/scripts/tests/test-commit-msg.mjs", sinal: /(?<=corre\(\{ \.\.\.semGit\(process\.env\)), GIT_DIR: gitDir(?= \}\))/, neutro: "" },
  { alvo: ".agent/scripts/tests/harness/test-surface-harness.mjs", suite: ".agent/scripts/tests/test-test-surface.mjs", sinal: /(?<=env: )gitIsolado\(base\)(?= \}\)\.trim\(\);)/, neutro: "base" },
  { alvo: ".agent/scripts/tests/harness/test-derived-harness.mjs", suite: ".agent/scripts/tests/test-simulate-derived.mjs", sinal: /(?<=env: )gitIsolado\(gitBase\)(?= \}\);)/, neutro: "gitBase" },
  { alvo: ".agent/scripts/tests/harness/test-sweep-harness.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<=env: )gitIsolado\(gitBase\)(?= \}\);)/, neutro: "gitBase" },
  { alvo: ".agent/scripts/tests/harness/test-upgrade-harness.mjs", suite: ".agent/scripts/tests/test-simulate-upgrade.mjs", sinal: /(?<=env: )gitIsolado\(base\)(?= \}\);)/, neutro: "base" },
  // O `gitEm` e o `correCorpo` do `repo-descartavel` com o ambiente inteiro de quem corre (#707): o `GIT_DIR` herdado volta.
  { alvo: ".agent/scripts/tests/harness/repo-descartavel.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<=env: )gitIsolado\(\)(?= \}\);)/, neutro: "{ ...process.env, ...ISOLADO }" },
  { alvo: ".agent/scripts/tests/harness/repo-descartavel.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<=const herdado = )gitIsolado\(\)/, neutro: "{ ...process.env, ...ISOLADO }" },
  {
    // O construtor de fixture do Guard 21. Tem UM sitio de recusa — o "o patch nao aplicou" —
    // e ele nao e decorativo: sem ele, uma fixture que nao consegue re-congelar segue em frente
    // e o teste passa a medir um aviso do Guard 21 em vez do que afirma. Mesma forma de recusa
    // (`throw`) e mesma razao que o harness do simulador de `/upgrade`.
    alvo: ".agent/scripts/tests/harness/recongelar-contexto.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])throw new Error\(/,
    neutro: "(() => {})(",
  },
  {
    // As provas da trava (#648): o `troca` recusa um sitio ausente ou repetido. Sem a recusa, um mutante que nao muda
    // nada (o codigo mudou e a string ficou velha) passava a "controlo" de coisa nenhuma — o controlo verde por nao ter
    // mutado, e nao por o teste afirmar algo.
    alvo: ".agent/scripts/tests/harness/trava-caixa.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])throw new Error\(/,
    neutro: "(() => {})(",
  },
  {
    alvo: ".agent/scripts/tests/harness/test-surface-harness.mjs",
    suite: ".agent/scripts/tests/test-test-surface.mjs",
    sinal: /(?<![\w.$])problemas\.push\(/,
    neutro: "(() => {})(",
  },
  {
    // O `throw` da fixture que se declara invalida (#379): desligado, um objeto empacotado passava por apagado.
    alvo: ".agent/scripts/tests/harness/test-surface-harness.mjs",
    suite: ".agent/scripts/tests/test-test-surface.mjs",
    sinal: /(?<![\w.$])throw new Error\(/,
    neutro: "(() => {})(",
  },
];
