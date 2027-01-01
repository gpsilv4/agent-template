/**
 * Caminho tocado -> o que o verifica — {{PROJECT_NAME}}
 *
 * PORQUE VIVE AQUI: esta tabela nasceu dentro do `.claude/hooks/stop-verify.mjs`, que e
 * **so-Claude-Code**. Mas o conhecimento nao e dele: "mexer em X obriga a correr Y" vale para
 * qualquer agente, e o `mutation-sweep.mjs` — que so precisa de `node` — precisa do mesmo mapa
 * para derivar o que varrer a partir de um diff.
 *
 * Escrever um segundo mapa la dentro eram **dois campos a ter de concordar a mao, sem nada a
 * verifica-los** — o `TP1` que este repo documenta. Um mapa, dois consumidores.
 *
 * O COMANDO E DERIVADO e nao escrito: cada regra diz **o que verifica** (`verifica`) e, se for
 * caso disso, que fatia da varredura lhe corresponde (`only`). A string que o `stop-verify`
 * mostra sai daqui montada. Guardar as duas coisas lado a lado era a mesma duplicacao a entrar
 * outra vez, um nivel abaixo.
 *
 * Os modulos `tests-*.mjs` casam regra (mais abaixo), espelhando o `entryPoint` que cada um
 * declara. Um teste do mapa compara as duas coisas, e outro exige regra para todo o ficheiro.
 *
 * CONFIGURAR AO PROJETO: e esta a tabela que um projeto derivado adapta. A **ordem importa** —
 * a primeira regra que casa e a que vale.
 */

// As suites vivem em `tests/`, os harnesses em `tests/harness/`, e os verificadores na raiz.
// O helper decide pelo NOME em vez de obrigar cada regra a escrever a pasta: assim uma suite que
// mude de sitio muda aqui, num sitio so.
const S = (n) => (/^tests?-/.test(n) ? `.agent/scripts/tests/${/harness\.mjs$/.test(n) ? "harness/" : ""}${n}` : `.agent/scripts/${n}`);

export const SUITES = [
  // O Guard 23 (#595) e tambem a recusa da adocao: mexer nele corre as duas. ANTES da regra generica dos guards.
  { re: /^\.agent\/scripts\/guards\/env-example\.mjs$/, verifica: [S("test-guards.mjs"), S("test-adotar-template.mjs")], only: "guards" },
  { re: /^\.agent\/scripts\/guards\//, verifica: [S("test-guards.mjs")], only: "guards" },
  { re: /^\.agent\/scripts\/check-doc-versions\.mjs$/, verifica: [S("test-guards.mjs")], only: "check-doc" },
  // Quem cita um workflow (#529): a mao, sem gate; a suite e o `tests-referencias-workflow`, descoberto pelo `test-guards`.
  { re: /^\.agent\/scripts\/check-referencias-workflow\.mjs$/, verifica: [S("test-guards.mjs")] },
  // O config do E2E (#745): a pedido, no `/upgrade` §3; a suite e o `tests-check-e2e-config`, descoberto pelo `test-guards`.
  { re: /^\.agent\/scripts\/check-e2e-config\.mjs$/, verifica: [S("test-guards.mjs")] },
  // O `check-backlog`, o `minutos-ci`, os hooks e o `.githooks/` vem no modo parcial (#429): mexer num pode acrescentar
  // uma dependencia que a lista do `upgrade-parcial.md` nao tem, e e o `test-modo-upgrade` que calcula o fecho.
  { re: /^\.agent\/scripts\/check-backlog\.mjs$/, verifica: [S("test-backlog.mjs"), S("test-backlog-corrige.mjs"), S("test-backlog-regras.mjs"), S("test-modo-upgrade.mjs")], only: "backlog" },
  // O harness dele (#191): decide o veredicto dos testes, e a fixture e o que eles medem. Serve tambem o `--corrigir` (#431).
  { re: /^\.agent\/scripts\/tests\/harness\/test-backlog-harness\.mjs$/, verifica: [S("test-backlog.mjs"), S("test-backlog-corrige.mjs"), S("test-backlog-regras.mjs"), S("test-backlog-board.mjs"), S("test-backlog-board-cli.mjs")] },
  // O calculo e a reescrita do backlog sairam do checker (#431): as duas suites, e ANTES da regra geral de `lib/`
  // (que so corria o `test-registo`).
  { re: /^\.agent\/scripts\/lib\/backlog-(?:calculo|corrige)\.mjs$/, verifica: [S("test-backlog-board.mjs"), S("test-backlog.mjs"), S("test-backlog-corrige.mjs"), S("test-backlog-itens.mjs"), S("test-backlog-regras.mjs"), S("test-modo-upgrade.mjs"), S("test-backlog-board-cli.mjs")], only: "backlog" },
  // O leitor partilhado (#445): o calculo le por ele (as duas suites do checker), e a suite dele congela o resultado.
  // As libs do backlog vem no `/upgrade` parcial: um `import` novo muda o fecho, que e o `test-modo-upgrade` que mede.
  { re: /^\.agent\/scripts\/lib\/backlog-itens\.mjs$/, verifica: [S("test-backlog-itens.mjs"), S("test-backlog-regras.mjs"), S("test-backlog-board.mjs"), S("test-backlog.mjs"), S("test-backlog-corrige.mjs"), S("test-modo-upgrade.mjs"), S("test-backlog-board-cli.mjs")], only: "backlog" },
  // As regras que nao sao contagens (#445 PR 2): a suite delas, o `CONGELADO` (no `test-backlog-itens`) e o caso de
  // ponta a ponta (no `test-backlog`); e o fecho do parcial, porque o `calcula` as importa.
  { re: /^\.agent\/scripts\/lib\/backlog-regras\.mjs$/, verifica: [S("test-backlog-regras.mjs"), S("test-backlog-itens.mjs"), S("test-backlog.mjs"), S("test-backlog-corrige.mjs"), S("test-modo-upgrade.mjs"), S("test-backlog-board.mjs"), S("test-backlog-board-cli.mjs")], only: "backlog" },
  { re: /^\.agent\/scripts\/tests\/test-backlog-regras\.mjs$/, verifica: [S("test-backlog-regras.mjs")] },
  { re: /^\.agent\/scripts\/tests\/test-backlog-itens\.mjs$/, verifica: [S("test-backlog-itens.mjs")] },
  // A vista do backlog (#446): o gerador e os assets pela suite dele (sem processos); o CLI e o `--vigiar` pela outra; o
  // sprint sem tickets na vista (#712) pela das regras.
  { re: /^\.agent\/scripts\/lib\/backlog-vista(?:-assets|-pecas)?\.mjs$/, verifica: [S("test-backlog-board.mjs"), S("test-backlog-board-cli.mjs"), S("test-backlog-regras.mjs")], only: "backlog-vista" },
  { re: /^\.agent\/scripts\/backlog-board\.mjs$/, verifica: [S("test-backlog-board-cli.mjs")], only: "backlog-board" },
  { re: /^\.agent\/scripts\/tests\/test-backlog-board\.mjs$/, verifica: [S("test-backlog-board.mjs")] },
  { re: /^\.agent\/scripts\/tests\/test-backlog-board-cli\.mjs$/, verifica: [S("test-backlog-board-cli.mjs")] },
  // Os minutos de CI (#429): a CLI e as contas puras dela. A CLI tem par na varredura (as recusas).
  { re: /^\.agent\/scripts\/minutos-ci\.mjs$/, verifica: [S("test-minutos-ci.mjs"), S("test-modo-upgrade.mjs")], only: "minutos-ci" },
  { re: /^\.agent\/scripts\/lib\/minutos-calculo\.mjs$/, verifica: [S("test-minutos-ci.mjs")] },
  // O custo por PR (#517): vem no modo parcial com o `minutos-ci`, e o `test-modo-upgrade` calcula o fecho.
  { re: /^\.agent\/scripts\/lib\/minutos-por-pr\.mjs$/, verifica: [S("test-minutos-ci.mjs"), S("test-modo-upgrade.mjs")] },
  { re: /^\.agent\/scripts\/tests\/harness\/casos-minutos-por-pr\.mjs$/, verifica: [S("test-minutos-ci.mjs")] },
  // Os limites de cada job (#542): vem no modo parcial com o `minutos-ci`, e o `test-modo-upgrade` calcula o fecho. O
  // leitor de jobs saiu do `estrutura-workflow` para la (o gate reexporta-o): mexer nele corre as suites dos dois.
  { re: /^\.agent\/scripts\/lib\/limites-ci\.mjs$/, verifica: [S("test-minutos-ci.mjs"), S("test-modo-upgrade.mjs")] },
  { re: /^\.agent\/scripts\/lib\/jobs-workflow\.mjs$/, verifica: [S("test-minutos-ci.mjs"), S("test-modo-upgrade.mjs"), S("test-guards.mjs"), S("test-test-surface.mjs"), S("test-ci-exemplo.mjs")] },
  { re: /^\.agent\/scripts\/tests\/harness\/casos-limites-ci\.mjs$/, verifica: [S("test-minutos-ci.mjs")] },
  // A espera de um PR (#554): vem no modo parcial com o `minutos-ci`, e o `test-modo-upgrade` calcula o fecho.
  { re: /^\.agent\/scripts\/lib\/espera-ci\.mjs$/, verifica: [S("test-minutos-ci.mjs"), S("test-modo-upgrade.mjs")] },
  { re: /^\.agent\/scripts\/tests\/harness\/casos-espera\.mjs$/, verifica: [S("test-minutos-ci.mjs")] },
  { re: /^\.agent\/scripts\/tests\/harness\/casos-derivado-docs\.mjs$/, verifica: [S("test-simulate-derived.mjs")] },
  // O modo parcial do `/upgrade` (#429): a regra (os casos no `test-modo-upgrade`, a ponta no `test-simulate-upgrade`),
  // o fecho (o `harness/fecho-parcial.mjs`, do `test-modo-upgrade`) e o doc, cuja ordem e lista a suite verifica. O
  // `listaDoDoc` do fecho e tambem o do `tests-fronteira-parcial` (#723, no `test-guards`): os caminhos do §1 parcial.
  { re: /^\.agent\/scripts\/lib\/modo-upgrade\.mjs$/, verifica: [S("test-modo-upgrade.mjs"), S("test-simulate-upgrade.mjs"), S("test-ci-exemplo.mjs"), S("test-minutos-ci.mjs")], only: "modo-upgrade" },
  { re: /^\.agent\/scripts\/tests\/harness\/fecho-parcial\.mjs$/, verifica: [S("test-modo-upgrade.mjs"), S("test-guards.mjs")] },
  // As fixtures do §4 (#723, sairam da suite para lhe dar espaco); o `git` e o `escreve` delas servem tambem o
  // `tests-fronteira-parcial` (no `test-guards`).
  { re: /^\.agent\/scripts\/tests\/harness\/modo-upgrade-fixtura\.mjs$/, verifica: [S("test-modo-upgrade.mjs"), S("test-guards.mjs")] },
  // A marca (#722): o escritor e corrido pelo `test-modo-upgrade` (o §4, o bootstrap) e pelo `simulate-derived` (o
  // `--processo`); a lib e lida pelo escritor e pelo Guard 25.
  { re: /^\.agent\/scripts\/grava-marca\.mjs$/, verifica: [S("test-modo-upgrade.mjs"), S("test-simulate-derived.mjs")], only: "grava-marca" },
  { re: /^\.agent\/scripts\/lib\/marca\.mjs$/, verifica: [S("test-modo-upgrade.mjs"), S("test-guards.mjs"), S("test-simulate-derived.mjs")], only: "marca" },
  // As frases dos essenciais (#529) estao presas pelo `tests-docs-essenciais` (no `test-guards`), nos quatro sitios.
  { re: /^src\/docs\/upgrade-parcial\.md$/, verifica: [S("test-modo-upgrade.mjs"), S("check-doc-versions.mjs"), S("test-guards.mjs")] },
  // O §4 e corrido pela suite, e o §1 tambem (a extracao do SHA).
  // ...e o `test-simulate-upgrade`: o `tests-medida-2b` corre o loop do §1 contra `SINAIS_DO_TEMPLATE` (#820).
  { re: /^\.agent\/workflows\/upgrade\.md$/, verifica: [S("test-modo-upgrade.mjs"), S("check-doc-versions.mjs"), S("test-guards.mjs"), S("test-simulate-upgrade.mjs")] },
  { re: /^\.agent\/rules\/propagation\.md$/, verifica: [S("check-doc-versions.mjs"), S("test-guards.mjs")] },
  // A frase do processo minimo e lida pelo `derivado-maduro` (as duas listas) e comparada com `WORKFLOWS_MINIMO` no
  // `tests-marca`; a recusa da §2.6 e uma das frases dos essenciais.
  { re: /^\.agent\/BOOTSTRAP\.md$/, verifica: [S("check-doc-versions.mjs"), S("test-guards.mjs"), S("test-derivado-maduro.mjs"), S("test-simulate-derived.mjs")] },
  // O exemplo de CI de um derivado sem a maquinaria (#429): nenhum gate o le, e esta suite e a unica protecao dele.
  // O par do `cache.yml` (#439) e os leitores e casos que sairam da suite pelo tamanho, tambem.
  { re: /^src\/docs\/exemplos\/(?:cache-sem-maquinaria|dependabot-privado)\.yml$/, verifica: [S("test-ci-exemplo.mjs")] },
  // O CI de um job e lido tambem pela 2b de ponta a ponta (#477: o modo completo do pacote, no `tests-medida-2b-modo`).
  // O `test-guards` le-o tambem (#545): o Guard 22 tem de ler os `runs-on:` dos blocos MODO COMPLETO do exemplo REAL.
  { re: /^src\/docs\/exemplos\/ci-sem-maquinaria\.yml$/, verifica: [S("test-ci-exemplo.mjs"), S("test-simulate-upgrade.mjs"), S("test-guards.mjs")] },
  { re: /^\.agent\/scripts\/tests\/harness\/(?:casos-salto-cache|casos-dependabot-exemplo|casos-modo-completo)\.mjs$/, verifica: [S("test-ci-exemplo.mjs")] },
  // O `gitIsolado` (#611) e das fixtures git de todas as suites que o importam (#707), e das do `repo-descartavel`, que
  // o usa: o `test-guards` (nomes proibidos, portao do CI), o `test-test-surface` e o `test-simulate-upgrade`. O #715 levou-o
  // as restantes (o commit-msg, o simulador do derivado, a vista, a varredura) e ao `escreveNoIsco`, que elas chamam.
  { re: /^\.agent\/scripts\/tests\/harness\/git-isolado\.mjs$/, verifica: [S("test-ci-exemplo.mjs"), S("test-adotar-template.mjs"), S("test-release-da-tag.mjs"), S("test-textos-publicos.mjs"), S("test-guards.mjs"), S("test-test-surface.mjs"), S("test-simulate-upgrade.mjs"), S("test-modo-upgrade.mjs"), S("test-commit-msg.mjs"), S("test-simulate-derived.mjs"), S("test-backlog-board-cli.mjs"), S("test-mutation-sweep.mjs")] },
  { re: /^\.agent\/scripts\/tests\/harness\/expressoes-ci\.mjs$/, verifica: [S("test-ci-exemplo.mjs")] },
  // O `comModoCompleto` (#487: saiu do harness para o simulador o poder importar) serve o exemplo, o caso de ponta a ponta
  // da 2b (#477), o derivado privado do `simulate-derived` (#487) e o Guard 22 (#534, os marcadores desde o #545): os
  // quatro leem-no.
  { re: /^\.agent\/scripts\/lib\/exemplo-ci\.mjs$/, verifica: [S("test-ci-exemplo.mjs"), S("test-simulate-upgrade.mjs"), S("test-simulate-derived.mjs"), S("test-guards.mjs")] },
  // O `dependabot-privado.yml` tem de ser o do template com duas diferencas: mexer no do template corre a suite (#440).
  // O Guard 13 tambem le o `dependabot.yml` (os placeholders): mexer nele pede os dois.
  { re: /^\.github\/dependabot\.yml$/, verifica: [S("test-ci-exemplo.mjs"), S("check-doc-versions.mjs")] },
  // O bloco MODO COMPLETO do exemplo de CI copia a lista de suites do `ci.yml` (#472): mudar a lista aqui obriga a mudar
  // a do exemplo, e o `test-ci-exemplo` compara-as.
  { re: /^\.github\/workflows\/ci\.yml$/, verifica: [S("test-ci-exemplo.mjs"), S("check-doc-versions.mjs"), S("test-guards.mjs"), S("test-simulate-upgrade.mjs")] },
  // O simulador do `/upgrade` e o motor dele. O motor vive em `lib/` e e o que ESCREVE por
  // cima dos ficheiros de um consumidor: mexer nele sem correr a suite e a divida mais cara
  // que este mapa pode deixar passar.
  // A `projeto-de-ontem.mjs` entra aqui e nao na generica de `lib/`: e a fixture do modo template,
  // e esta suite e a unica que a exercita. A `medida-upgrade.mjs` (o instrumento da 2b, dos DOIS
  // lados) tem regra propria abaixo: o `test-guards` tambem a exercita, desde o #374a.
  // O filtro do que NAO e do template tem DOIS consumidores — o motor do `/upgrade` e o
  // `simulate-derived` (#182) — e a primeira regra que casa vence. Na regra do upgrade, mexer nele
  // deixava a copia do derivado sem ninguem a medir.
  // O "intacto a menos dos placeholders" (#176): os seus casos estao no `tests-intacto.mjs` (corre no
  // `test-guards`) e o motor do upgrade usa-o — mexer nele manda correr os dois.
  { re: /^\.agent\/scripts\/lib\/intacto\.mjs$/, verifica: [S("test-guards.mjs"), S("test-simulate-upgrade.mjs")] },
  // As sondas do Guard 11 e a comparacao do `deny`/`ask` com o template (#301): o guard as usa (e o
  // anti-`TP8` vive no `tests-settings.mjs`), e a 2b imprime a lista.
  { re: /^\.agent\/scripts\/lib\/permissoes\.mjs$/, verifica: [S("test-guards.mjs"), S("test-simulate-upgrade.mjs")] },
  // As formas de um segredo literal (#595): os Guards 16 e 23 usam-nas, e os casos vivem no `test-guards`.
  { re: /^\.agent\/scripts\/lib\/segredos\.mjs$/, verifica: [S("test-guards.mjs"), S("test-adotar-template.mjs")] },
  // O plano do CI (#347, C1): o dono no `test-guards` (a CLI, o desvio face a descoberta, as regex do `ci.yml`).
  { re: /^\.agent\/scripts\/lib\/plano-ci\.mjs$/, verifica: [S("test-guards.mjs")] },
  // As notas da forma do `ci.yml` na 2b (#347, C0): o dono no `test-guards` (unitarios, rapidos), e a 2b de ponta a ponta.
  { re: /^\.agent\/scripts\/lib\/medida-upgrade-ci\.mjs$/, verifica: [S("test-guards.mjs"), S("test-simulate-upgrade.mjs"), S("test-ci-exemplo.mjs")] },
  { re: /^\.agent\/scripts\/lib\/fora-do-template\.mjs$/, verifica: [S("test-simulate-upgrade.mjs"), S("test-simulate-derived.mjs")] },
  // O que os dois modos do `/upgrade` imprimem: a ordem e a promessa tem casos puros no
  // `tests-saida-upgrade.mjs` (corre no `test-guards`), e o simulador imprime-o de ponta a ponta.
  { re: /^\.agent\/scripts\/lib\/saida-upgrade\.mjs$/, verifica: [S("test-guards.mjs"), S("test-simulate-upgrade.mjs")], only: "upgrade" },
  // As tres libs com regex do runner ou do caminho de uma suite (#374a): o `tests-regex-runner.mjs`, do `test-guards`,
  // prende-as umas as outras, logo mexer numa corre tambem o `test-guards`. Antes dos grupos: a primeira regra vence.
  // A guarda da origem (#490) decide tambem a adocao (#512): mexer nela obriga a correr as duas suites.
  { re: /^\.agent\/scripts\/lib\/origem-upgrade\.mjs$/, verifica: [S("test-simulate-upgrade.mjs"), S("test-adotar-template.mjs")], only: "upgrade" },
  { re: /^\.agent\/scripts\/lib\/medida-upgrade\.mjs$/, verifica: [S("test-simulate-upgrade.mjs"), S("test-guards.mjs"), S("test-ci-exemplo.mjs")], only: "upgrade" },
  { re: /^\.agent\/scripts\/lib\/(passo-paralelo|surface-patterns)\.mjs$/, verifica: [S("test-test-surface.mjs"), S("test-guards.mjs")] },
  // Os tres scripts que tomam a trava (#648) levam tambem o `test-guards`: o `tests-trava-sitios` prova que esperam antes
  // de limpar e copiar. (O `gravar-donos` e a bateria ja o levavam.)
  { re: /^\.agent\/scripts\/simulate-upgrade\.mjs$/, verifica: [S("test-simulate-upgrade.mjs"), S("test-guards.mjs")], only: "upgrade" },
  {
    re: /^\.agent\/scripts\/(simulate-upgrade\.mjs|lib\/(?:upgrade-mecanico|upgrade-categorias|projeto-de-ontem|fronteira-upgrade)\.mjs)$/,
    verifica: [S("test-simulate-upgrade.mjs")],
    only: "upgrade",
  },
  // O `surface-patterns.mjs` e os dois harnesses nao casavam nenhuma regra: mexer neles nao
  // gerava divida nenhuma, ao contrario de mexer no `check-test-surface.mjs`. E sao eles que
  // DECIDEM — as tabelas de padroes e o veredicto de ~280 testes.
  //
  // E a razao pela qual o varredor NAO deriva este mapa do `PARES`: estes tres nao sao alvos
  // nem suites, logo uma derivacao a partir do `PARES` ficava cega a eles. Ja aconteceu uma vez.
  // A `config/superficie-de-teste.mjs` decide que globs contam como teste: muda o que ele mede (#188).
  { re: /^\.agent\/scripts\/(check-test-surface|config\/superficie-de-teste)\.mjs$/, verifica: [S("test-test-surface.mjs")] },
  // O harness leva TAMBEM o `test-guards`: e la que o contrato do fail-fast afirma que a suite sai
  // sem deixar a sandbox (`tests-fail-fast.mjs`) — e desde o #308 a limpeza do repo-modelo depende
  // do `exit` do processo, que so esse contrato mede (leitor do #308).
  { re: /^\.agent\/scripts\/tests\/harness\/test-surface-harness\.mjs$/, verifica: [S("test-test-surface.mjs"), S("test-guards.mjs")] },
  // A baseline saiu do verificador quando ele chegou a 499 linhas, e traz a sua suite. Leva
  // TAMBEM a do ficheiro de origem: mexer aqui muda o que ele mede, e essa e a afirmacao
  // que so a suite dele faz.
  { re: /^\.agent\/scripts\/lib\/baseline-superficie\.mjs$/, verifica: [S("test-baseline-superficie.mjs"), S("test-test-surface.mjs")] },
  // O harness dos doc guards e o construtor de fixture que o Guard 21 obriga a ter. O segundo
  // nao casa a convencao `test-*` (nao e uma suite, e um construtor), logo precisa de nome
  // proprio aqui — sem ele, mexer-lhe nao gerava obrigacao nenhuma e ele DECIDE se uma fixture
  // esta bem montada.
  // O `relatorio.mjs` entrou quando o `test-harness.mjs` chegou as 510 linhas contra um limite
  // de 500 — e nao e um mero anexo dele: e quem **decide o exit code** de toda a suite, e agora
  // tambem quem implementa o MODO FAIL-FAST. Mexer nele sem correr o `test-guards.mjs` era
  // exactamente o buraco que este mapa existe para fechar. E o `test-hooks.mjs` importa o
  // `FAIL_FAST` dele, de outra arvore: regra propria, para nao ficar de fora (#241).
  { re: /^\.agent\/scripts\/tests\/harness\/relatorio\.mjs$/, verifica: [S("test-guards.mjs"), ".claude/hooks/tests/test-hooks.mjs"] },
  { re: /^\.agent\/scripts\/tests\/harness\/(test-harness|recongelar-contexto|projeto-derivado|guard-direto)\.mjs$/, verifica: [S("test-guards.mjs")] },
  // Os tres jobs dos simuladores e os seus comandos (#460): o `tests-estrutura-workflow` e o `tests-plano-ci` leem-nos.
  { re: /^\.agent\/scripts\/tests\/harness\/simuladores-ci\.mjs$/, verifica: [S("test-guards.mjs")] },
  // O repo descartavel do portao (#372) tambem e importado pelo harness da superficie (#379) e, com o git que traduz, pelo
  // caso sem git do upgrade (#400): mexer nele corre as tres.
  { re: /^\.agent\/scripts\/tests\/harness\/repo-descartavel\.mjs$/, verifica: [S("test-guards.mjs"), S("test-test-surface.mjs"), S("test-simulate-upgrade.mjs")] },
  // O `lib/alcance.mjs` deriva do git que pastas e ficheiros cada guard tem de varrer, e o
  // `tests-alcance.mjs` (que corre no `test-guards.mjs`) e quem o exercita. Sem esta regra,
  // mexer nele nao gerava obrigacao nenhuma — no modulo cuja unica razao de existir e impedir
  // que uma lacuna de alcance passe em silencio.
  { re: /^\.agent\/scripts\/lib\/alcance\.mjs$/, verifica: [S("test-guards.mjs")] },
  // A guarda de entry point partilhada (#373): o `tests-eh-main.mjs` (no `test-guards.mjs`) e quem a exercita.
  // Sem esta regra, a generica de `lib/` mandava-a para o `test-registo`, que nao a mede. E o `test-adotar-template.mjs`
  // tambem: a CLI da adocao decide pela guarda, e a suite dela corre-a de um tmpdir (o `/var` do macOS, um symlink).
  { re: /^\.agent\/scripts\/lib\/eh-main\.mjs$/, verifica: [S("test-guards.mjs"), S("test-adotar-template.mjs")] },
  // O parser do `tools:` dos agentes (#238): o Guard 11 e o hook `guard-subagent-bash` leem-no.
  { re: /^\.agent\/scripts\/lib\/agentes\.mjs$/, verifica: [S("test-guards.mjs"), ".claude/hooks/tests/test-hooks.mjs"] },
  // O harness do simulador de `/upgrade`, extraido quando a suite passou as 500 linhas. Sem
  // esta regra nao casava nada e mexer nele nao gerava obrigacao nenhuma — a mesma classe do
  // `pares.mjs` acima, e um harness DECIDE o veredicto de toda a suite que o usa. E o `test-guards`
  // tambem (#317): o contrato do fail-fast dele ("sai sem deixar a sandbox") vive em `tests-fail-fast.mjs`.
  { re: /^\.agent\/scripts\/tests\/harness\/test-upgrade-harness\.mjs$/, verifica: [S("test-simulate-upgrade.mjs"), S("test-guards.mjs")] },
  // O construtor de fixture do simulador de derivado, extraido pela mesma catraca (#198).
  { re: /^\.agent\/scripts\/tests\/harness\/test-derived-harness\.mjs$/, verifica: [S("test-simulate-derived.mjs")] },
  // O harness do verificador de bundles, extraido pela mesma catraca. E a `config/` do
  // projeto: mexer na configuracao obriga a correr quem a le.
  { re: /^\.agent\/scripts\/(tests\/harness\/(?:test-bundle-harness|casos-bundle-grupos)\.mjs|config\/bundles\.mjs)$/, verifica: [S("test-bundle-sizes.mjs")] },
  // Os guards e os pares PROPRIOS do projeto (#176): o `check-doc-versions` chama-os e o
  // `lib/pares.mjs` junta-os a varredura. Mexer na lista obriga a correr os dois.
  { re: /^\.agent\/scripts\/config\/guards-do-projeto\.mjs$/, verifica: [S("test-guards.mjs"), S("test-mutation-sweep.mjs")] },
  // A lista dos SDKs de analytics (#495): o Guard 24 le-a, e o `tests-sdks-analytics.mjs` (no `test-guards`) mede-a.
  { re: /^\.agent\/scripts\/config\/sdks-de-analytics\.mjs$/, verifica: [S("test-guards.mjs")] },
  { re: /^\.agent\/scripts\/(check-codigo-morto|tests\/test-codigo-morto)\.mjs$/, verifica: [S("test-codigo-morto.mjs")] },
  // A lista de NOMES PROIBIDOS (#375): o `tests-nomes-proibidos.mjs` (no `test-guards`) mede-a, e os tres que a leem
  // tambem — o `commit-msg` (o `test-commit-msg`), o comando de varredura (o `test-textos-publicos`) e o hook
  // `guard-textos-publicos` (o `test-hooks`, #375b).
  { re: /^\.agent\/scripts\/lib\/nomes-proibidos\.mjs$/, verifica: [S("test-guards.mjs"), S("test-commit-msg.mjs"), S("test-textos-publicos.mjs"), ".claude/hooks/tests/test-hooks.mjs"] },
  { re: /^\.agent\/scripts\/(check-textos-publicos|tests\/test-textos-publicos)\.mjs$/, verifica: [S("test-textos-publicos.mjs")] },
  // O PREFIXO Conventional Commits (#394): o `tests-commit-msg-prefixo.mjs` (no `test-guards`) mede-o, e o `commit-msg` le-o.
  { re: /^\.agent\/scripts\/lib\/prefixo-commit\.mjs$/, verifica: [S("test-guards.mjs"), S("test-commit-msg.mjs")] },
  // E a tabela `### Types` que ele le (#394): mexer no `CONTRIBUTING.md` pode tirar-lhe a lista de types.
  { re: /^CONTRIBUTING\.md$/, verifica: [S("test-guards.mjs"), S("test-commit-msg.mjs")] },
  // A estrutura do gate (#382), os passos que saltam por uma variavel (#353) e os passos novos antes das suites
  // (#362): o dono no `test-guards` (a funcao pura), e o gate de ponta a ponta.
  // O `estrutura-workflow` le tambem os passos do exemplo de CI (#429): a primeira regra que casa ganha.
  { re: /^\.agent\/scripts\/lib\/estrutura-workflow\.mjs$/, verifica: [S("test-guards.mjs"), S("test-test-surface.mjs"), S("test-ci-exemplo.mjs")] },
  { re: /^\.agent\/scripts\/lib\/(?:saltos-variavel|passos-novos)\.mjs$/, verifica: [S("test-guards.mjs"), S("test-test-surface.mjs")] },
  // Os modos da varredura (#317): as formas de YAML leem-se pela estrutura, no `tests-estrutura-workflow.mjs` (#382).
  { re: /^\.agent\/scripts\/lib\/gate-modos\.mjs$/, verifica: [S("test-guards.mjs"), S("test-test-surface.mjs")] },
  // O gate do `check-test-surface` (#285): o trigger e as linhas da maquinaria de um workflow.
  { re: /^\.agent\/scripts\/(lib\/superficie-gate|lib\/superficie-contaveis|tests\/tests-surface-gate)\.mjs$/, verifica: [S("test-test-surface.mjs")] },
  // A adocao num projeto existente (#288): escreve no projeto de outra pessoa.
  { re: /^\.agent\/scripts\/(adotar-template|tests\/test-adotar-template)\.mjs$/, verifica: [S("test-adotar-template.mjs")] },
  // Os casos da origem de uma adocao (#538): chamados no lugar pelo `test-adotar-template`.
  { re: /^\.agent\/scripts\/tests\/harness\/casos-adotar-origem\.mjs$/, verifica: [S("test-adotar-template.mjs")] },
  { re: /^\.agent\/scripts\/tests\/harness\/casos-adotar-env\.mjs$/, verifica: [S("test-adotar-template.mjs")] },
  // O criador de Releases (#277) vive em `.github/scripts/`, fora de `.agent/`: um erro nele so se
  // via no Release seguinte, ja publicado.
  { re: /^(\.github\/scripts\/release-da-tag\.sh|\.agent\/scripts\/tests\/test-release-da-tag\.mjs)$/, verifica: [S("test-release-da-tag.mjs")] },
  // A limpeza de `tmpdir` decide se uma copia de trabalho e apagada — e uma decisao errada aqui
  // apaga a copia de uma corrida VIVA. Regra propria, antes da generica de `lib/`, porque a
  // suite dela e a unica que exercita o contra-caso (o processo vivo que nao se toca).
  { re: /^\.agent\/scripts\/(lib\/tmp-limpo|tests\/test-tmp-limpo)\.mjs$/, verifica: [S("test-tmp-limpo.mjs")] },
  // A maquina livre (#698): o `check-machine` e a lib de que a trava (#648) le os processos — os `tests-trava*` no `test-guards`.
  { re: /^\.agent\/scripts\/(check-machine|tests\/test-check-machine)\.mjs$/, verifica: [S("test-check-machine.mjs")] },
  { re: /^\.agent\/scripts\/lib\/maquina\.mjs$/, verifica: [S("test-check-machine.mjs"), S("test-guards.mjs")] },
  // A trava entre projetos (#648): os `tests-trava*.mjs` (no `test-guards`), o `check-machine` que a le, e a varredura que a
  // toma (o `test-mutation-sweep` corre-a como fixture). O `ps` falso serve o `check-machine` e a trava.
  { re: /^\.agent\/scripts\/lib\/trava\.mjs$/, verifica: [S("test-guards.mjs"), S("test-check-machine.mjs"), S("test-mutation-sweep.mjs")] },
  { re: /^\.agent\/scripts\/tests\/(?:tests-trava(?:-sitios|-ficheiro)?\.mjs|harness\/trava-caixa\.mjs)$/, verifica: [S("test-guards.mjs")] },
  { re: /^\.agent\/scripts\/tests\/harness\/ps-falso\.mjs$/, verifica: [S("test-check-machine.mjs"), S("test-guards.mjs")] },
  { re: /^\.agent\/scripts\/check-bundle-sizes\.mjs$/, verifica: [S("test-bundle-sizes.mjs")] },
  // Os casos da prosa contra a atribuicao sairam do `test-commit-msg` para o harness (#400): a suite importa-os.
  { re: /^\.agent\/scripts\/tests\/harness\/casos-commit-msg-prosa\.mjs$/, verifica: [S("test-commit-msg.mjs")] },
  // Os casos dos modos (`--list`, `--diff`) sairam da suite para o harness (#400): a suite importa-os.
  { re: /^\.agent\/scripts\/mutation-sweep\.mjs$/, verifica: [S("test-mutation-sweep.mjs"), S("test-guards.mjs")] },
  { re: /^\.agent\/scripts\/tests\/harness\/casos-(?:modos|rebentou)\.mjs$/, verifica: [S("test-mutation-sweep.mjs")] },
  // A suite falsa MEDIDA da fixture (#553) tambem e a sandbox do `tests-gravar-donos.mjs`, do `test-guards`.
  { re: /^\.agent\/scripts\/tests\/harness\/fixture-ordem\.mjs$/, verifica: [S("test-mutation-sweep.mjs"), S("test-guards.mjs")] },
  // Os DONOS MEDIDOS (#553): o script que os grava, e o JSON que ele gera (o `tests-donos-medidos` le o do repo).
  { re: /^\.agent\/scripts\/(gravar-donos\.mjs|donos-medidos\.json)$/, verifica: [S("test-guards.mjs")] },
  // A fixture da varredura (e a do REBENTOU, #674, e a base, #719, que ela importa) e tambem usada pelo `tests-varredura-shards.mjs`, do `test-guards` (#308).
  { re: /^\.agent\/scripts\/tests\/harness\/(?:test-sweep-harness|sweep-base|fixture-rebenta)\.mjs$/, verifica: [S("test-mutation-sweep.mjs"), S("test-guards.mjs")] },
  // O hook com PRAZO (#650): testado no `tests-hook-com-prazo.mjs` (do `test-guards`), e usado pelo `corre` da `test-hooks`.
  { re: /^\.agent\/scripts\/tests\/harness\/hook-com-prazo\.mjs$/, verifica: [S("test-guards.mjs"), ".claude/hooks/tests/test-hooks.mjs", S("test-modo-upgrade.mjs")] },
  // ESTE ficheiro, e a regra vem ANTES da generica de `lib/` — a ordem da tabela e a
  // semantica. Sem ela, mexer no mapa mandava correr a suite do registo, que nao o mede.
  { re: /^\.agent\/scripts\/(lib\/mapa-suites|tests\/test-mapa-suites)\.mjs$/, verifica: [S("test-mapa-suites.mjs")] },
  // O `pares.mjs` decide **o que a varredura mede de todo**, e caia na generica de `lib/` — ia
  // para o `test-registo.mjs`, que nao lhe toca (menciona `PARES` zero vezes; o
  // `test-mutation-sweep.mjs` menciona-o vinte). Exactamente a armadilha que a regra de cima
  // evita, escrita ali, e nao aplicada aqui.
  //
  // E mais grave do que parecer: uma entrada perdida no `PARES` nao produz vermelho nenhum —
  // a varredura passa a medir um conjunto mais pequeno e **reporta 100% sobre ele**.
  //
  // E a juncao `PARES_DO_TEMPLATE` + `PARES_DO_PROJETO` e testada no `tests-pares.mjs`, que corre
  // no `test-guards.mjs`: o `pares.mjs` obriga aos dois (#241). O `pares-hooks.mjs` e parte dele (#243).
  // E quem o IMPORTA tambem (#271): o mapa de suites (a ligacao ao `PARES`) e a cobertura da superficie.
  { re: /^\.agent\/scripts\/lib\/pares(?:-hooks|-chavetas|-branches|-copia-raiz|-checkout-raiz|-invocacoes-git|-publicos|-simuladores|-guards|-harnesses)?\.mjs$/, verifica: [S("test-mutation-sweep.mjs"), S("test-guards.mjs"), S("test-mapa-suites.mjs"), S("test-test-surface.mjs")] },
  // O `varredura-paralela.mjs` tambem e importado pelo `tests-fail-fast.mjs`, do `test-guards` (#271); e o `varredura-tempos.mjs`
  // (#374b) alcanca-o o `tests-varredura-shards.mjs`, do mesmo `test-guards`, ao correr o varredor; o `causa-rebentou` (#674) e dele, e o `varredura-corrida` (#719) saiu dele.
  { re: /^\.agent\/scripts\/lib\/varredura-(?:paralela|corrida|tempos)\.mjs$/, verifica: [S("test-mutation-sweep.mjs"), S("test-guards.mjs")] },
  // O `test-modo-upgrade` mede o fecho do modo parcial, que le a causa (#707, como no `hook-com-prazo`).
  { re: /^\.agent\/scripts\/lib\/causa-rebentou\.mjs$/, verifica: [S("test-mutation-sweep.mjs"), S("test-guards.mjs"), S("test-modo-upgrade.mjs")] },
  // Os shards da varredura (#308). A fatia vai na fixture do `test-mutation-sweep` (o varredor
  // importa-a) e e testada no `tests-varredura-shards.mjs`; o portao so no segundo.
  // O `--diff` da varredura, que saiu do `mutation-sweep.mjs` (#317): quem o exercita e a suite dele e o
  // `tests-varredura-shards` (no `test-guards`). Pela regra generica de `lib/` ia para o `test-registo`.
  { re: /^\.agent\/scripts\/lib\/varredura-diff\.mjs$/, verifica: [S("test-mutation-sweep.mjs"), S("test-guards.mjs")] },
  { re: /^\.agent\/scripts\/lib\/varredura-fatia\.mjs$/, verifica: [S("test-mutation-sweep.mjs"), S("test-guards.mjs")] },
  { re: /^\.agent\/scripts\/lib\/varredura-shards\.mjs$/, verifica: [S("test-guards.mjs")] },
  // As suites em paralelo do `Guard Suites` (#337): testadas no `tests-suites-em-paralelo.mjs`, do `test-guards`. E importado pelo
  // `mutation-sweep.mjs` (#652: os nucleos livres), que o `test-mutation-sweep` corre como fixture, e pelo `check-machine.mjs`
  // (#799: os nucleos livres decidem o codigo 3), e pelos dois simuladores (#720: a bateria em paralelo).
  { re: /^\.agent\/scripts\/lib\/suites-em-paralelo\.mjs$/, verifica: [S("test-mutation-sweep.mjs"), S("test-guards.mjs"), S("test-check-machine.mjs"), S("test-simulate-derived.mjs"), S("test-simulate-upgrade.mjs")] },
  // A descoberta tambem e lida pelo teste cruzado do plano do CI (`tests-plano-ci.mjs`, #347 C1): mexer nela corre os dois.
  { re: /^\.agent\/scripts\/lib\/alvos-no-disco\.mjs$/, verifica: [S("test-mutation-sweep.mjs"), S("test-guards.mjs")] },
  { re: /^\.agent\/scripts\/tests\/test-mutation-sweep\.mjs$/, verifica: [S("test-mutation-sweep.mjs")] },
  // Os modulos `tests-*.mjs` nao casavam regra NENHUMA: edita-los nao gerava obrigacao de
  // verificacao. O `registo.mjs` falha fechado num modulo sem `registar()` e o CI descobre-os
  // todos, logo o custo era so nao haver aviso local — mas duas linhas fecham-no. O entry point
  // de cada um esta declarado no proprio ficheiro; estas regras espelham-no.
  { re: /^\.agent\/scripts\/tests\/tests-surface-[\w-]+\.mjs$/, verifica: [S("test-test-surface.mjs")] },
  // As marcas e a forma do `PLANO_JOB` (#400): os testes do portao e a nota da 2b (no `test-guards`, e de ponta a ponta no
  // `test-simulate-upgrade`) leem-na tambem.
  { re: /^\.agent\/scripts\/lib\/marcas-yaml\.mjs$/, verifica: [S("test-test-surface.mjs"), S("test-guards.mjs"), S("test-simulate-upgrade.mjs"), S("test-ci-exemplo.mjs")] },
  // O `dono/repo` do `origin` (#455, saiu do `marcas-yaml`): o `minutos-ci` e o `check-test-surface` usam-no.
  { re: /^\.agent\/scripts\/lib\/repo-origin\.mjs$/, verifica: [S("test-minutos-ci.mjs"), S("test-test-surface.mjs")] },
  // O `concurrency:` de topo (#455, saiu do `marcas-yaml`): a 2b (`test-guards` e `test-simulate-upgrade`), o teste do
  // `ci.yml` (no `test-guards`) e o do exemplo sem a maquinaria.
  { re: /^\.agent\/scripts\/lib\/concurrency-ci\.mjs$/, verifica: [S("test-guards.mjs"), S("test-simulate-upgrade.mjs"), S("test-ci-exemplo.mjs")] },
  // O escape de um literal (#400): a fonte; as duas copias e a guarda vivem no `tests-regex-literal` (no `test-guards`).
  // O `limites-ci.mjs` importa-o desde o #542 (o `moldeDoNome`), e esta no fecho do modo parcial: as duas suites dele
  // tambem (M2 do `/audit` da v0.63.6).
  { re: /^\.agent\/scripts\/lib\/regex-literal\.mjs$/, verifica: [S("test-guards.mjs"), S("test-codigo-morto.mjs"), S("test-bundle-sizes.mjs"), S("test-minutos-ci.mjs"), S("test-modo-upgrade.mjs")] },
  // Os modulos `tests-*` do simulador de /upgrade: declaram outro entry point, e a regra generica
  // abaixo mandava-os para o `test-guards`. Apanhado pelo teste do mapa que compara a regra com o
  // `entryPoint` que o proprio modulo declara — uma regra que manda para a suite errada nao da
  // erro nenhum, so deixa de gerar a obrigacao certa.
  // O dono das notas da forma do CI (#347, C0) corre no `test-guards`: o nome segue o alvo (`tests-<alvo>.mjs`, a
  // convencao do dono na varredura), e por isso casava a regra de baixo — a primeira que casa vence.
  { re: /^\.agent\/scripts\/tests\/tests-medida-upgrade-ci\.mjs$/, verifica: [S("test-guards.mjs")] },
  { re: /^\.agent\/scripts\/tests\/tests-(upgrade|medida)-[\w-]+\.mjs$/, verifica: [S("test-simulate-upgrade.mjs")], only: "upgrade" },
  { re: /^\.agent\/scripts\/tests\/tests-[\w-]+\.mjs$/, verifica: [S("test-guards.mjs")] },

  // Uma suite de entry point verifica-se A SI PROPRIA. Oito das dez nao casavam regra nenhuma:
  // mexer no `test-guards.mjs` — 245 testes — nao gerava obrigacao de o correr. Escapou porque
  // as regras foram escritas a pensar em "o que verifica ESTE ficheiro de producao", e uma suite
  // e produto de si mesma.
  //
  // Vem DEPOIS das especificas de proposito: o `test-mutation-sweep` e o `test-mapa-suites` ja
  // tem regra propria acima, e a ordem da tabela e a semantica.
  //
  // Apanhado pelo aviso dos ficheiros sem regra, um minuto depois de esse aviso deixar de ser
  // engolido — que e o argumento inteiro a favor de o tornar visivel.
  { re: /^\.agent\/scripts\/tests\/(test-[\w-]+)\.mjs$/, verifica: [], suiteDeSi: true },
  // ANTES da regra generica de `lib/`: a ordem da tabela e a semantica, e o `lib/` generico
  // manda tudo para a suite do registo — que nao toca nestes dois.
  // O `lib/ficheiros.mjs` serve os dois simuladores: o `blocoDaConstante` mudou-se para la (#179).
  // E os dois, com o `lib/derivado.mjs`, servem tambem o `tests-settings-sondas.mjs` (#301), que
  // decide "template ou derivado" pela mesma regra do resto da maquinaria.
  // ...e o `harness/test-surface-harness.mjs` e o `tests-surface-blocos.mjs` (#308), pela mesma razao; no `test-guards`,
  // tambem o `tests-estrutura-workflow.mjs` (#382). E o `test-backlog-corrige` (#431), que le o backlog real do template, e o `test-ci-exemplo` (#429).
  { re: /^\.agent\/scripts\/lib\/ficheiros\.mjs$/, verifica: [S("test-simulate-derived.mjs"), S("test-simulate-upgrade.mjs"), S("test-guards.mjs"), S("test-test-surface.mjs"), S("test-backlog-corrige.mjs"), S("test-ci-exemplo.mjs"), S("test-modo-upgrade.mjs"), S("test-exemplo-playwright.mjs")] },
  // Os blocos ```ts``` de um `.md` (#675a-2): a suite do exemplo do 675a-1 e o caso do exemplo do Guard 26 (`test-guards`).
  { re: /^\.agent\/scripts\/lib\/blocos-md\.mjs$/, verifica: [S("test-exemplo-playwright.mjs"), S("test-guards.mjs")] },
  { re: /^\.agent\/scripts\/lib\/derivado\.mjs$/, verifica: [S("test-simulate-derived.mjs"), S("test-guards.mjs"), S("test-test-surface.mjs"), S("test-backlog-corrige.mjs"), S("test-ci-exemplo.mjs"), S("test-modo-upgrade.mjs"), S("test-simulate-upgrade.mjs"), S("test-exemplo-playwright.mjs")] },
  { re: /^\.agent\/scripts\/simulate-derived\.mjs$/, verifica: [S("test-simulate-derived.mjs"), S("test-guards.mjs")] },
  // O `patch.mjs` e importado tambem por dois modulos do `test-guards` (#271).
  { re: /^\.agent\/scripts\/lib\/patch\.mjs$/, verifica: [S("test-simulate-derived.mjs"), S("test-guards.mjs")] },
  // A maturidade saiu do simulador quando ele bateu nas 500 linhas, e traz a sua suite. A
  // regra vem ANTES da geral de `lib/` porque o mapa decide pela primeira que casa.
  // A poda e as duas listas do processo minimo (#529) tambem servem os casos do Guard 25 (`tests-marca`, no `test-guards`).
  { re: /^\.agent\/scripts\/lib\/derivado-maduro\.mjs$/, verifica: [S("test-derivado-maduro.mjs"), S("test-simulate-derived.mjs"), S("test-guards.mjs")] },
  // A poda saiu do `derivado-maduro` para o `/upgrade` a reutilizar num workflow que sai (#367, #529): os tres que a usam.
  { re: /^\.agent\/scripts\/lib\/ciclo-workflows\.mjs$/, verifica: [S("test-simulate-upgrade.mjs"), S("test-simulate-derived.mjs"), S("test-guards.mjs")] },
  // A classificacao do script E das linhas do fluxo presas no `tests-docs-essenciais` (#529): ambos no `test-guards`.
  { re: /^\.agent\/scripts\/lib\/referencias-workflow\.mjs$/, verifica: [S("test-guards.mjs")] },
  // A leitura do config do E2E (#745): o Guard 26 e o `check-e2e-config` leem com ela — as duas suites no `test-guards`.
  // Sem esta regra, a generica de `lib/` levava-a a outra suite.
  { re: /^\.agent\/scripts\/lib\/e2e-config-ler\.mjs$/, verifica: [S("test-guards.mjs")], only: "e2e-config" },
  // E as tres do 745b (o texto JS, o alvo, o `package.json` e o `e2e.yml`): so o `check-e2e-config` (e, o texto, a de
  // cima) as usa, e as suites sao o `tests-check-e2e-projeto` e o `tests-check-e2e-config`, no `test-guards`.
  { re: /^\.agent\/scripts\/lib\/e2e-(?:js-texto|alvo-ler|projeto-ler)\.mjs$/, verifica: [S("test-guards.mjs")], only: "e2e-" },
  { re: /^\.agent\/scripts\/lib\/derivado-docs\.mjs$/, verifica: [S("test-simulate-derived.mjs")] },
  // A ordem por alvo (#156) e lida pelo REGISTO e pelo MOTOR da varredura: as duas suites.
  // A descoberta por disco: as suites que a usam correm se ela mudar (#271) — um defeito aqui muda
  // quantos modulos cada uma regista.
  { re: /^\.agent\/scripts\/lib\/registo\.mjs$/, verifica: [S("test-registo.mjs"), S("test-guards.mjs"), S("test-test-surface.mjs"), ".claude/hooks/tests/test-hooks.mjs"] },
  { re: /^\.agent\/scripts\/lib\/ordem-por-alvo\.mjs$/, verifica: [S("test-registo.mjs"), S("test-mutation-sweep.mjs"), S("test-guards.mjs"), S("test-test-surface.mjs"), ".claude/hooks/tests/test-hooks.mjs"] },
  // As funcoes puras dos donos medidos (#553): lidas pelo registo e pelo motor, e testadas no `tests-donos-medidos`; o
  // `test-modo-upgrade` mede o fecho do modo parcial, que as le (#707).
  { re: /^\.agent\/scripts\/lib\/donos-medidos\.mjs$/, verifica: [S("test-registo.mjs"), S("test-mutation-sweep.mjs"), S("test-guards.mjs"), S("test-test-surface.mjs"), ".claude/hooks/tests/test-hooks.mjs", S("test-modo-upgrade.mjs")] },
  // Os sitios de um alvo (#553), que sairam do `mutation-sweep.mjs` para o `gravar-donos.mjs` medir os MESMOS.
  { re: /^\.agent\/scripts\/lib\/sitios\.mjs$/, verifica: [S("test-mutation-sweep.mjs"), S("test-guards.mjs")] },
  { re: /^\.agent\/scripts\/lib\//, verifica: [S("test-registo.mjs")] },
  // A tesoura vive na lib: o `test-guards` descobre o `tests-commit-msg-tesoura.mjs` (os commits verdadeiros, #399).
  // O `test-hooks` tambem (#536): a isencao do `guard-textos-publicos` (#511) assenta em o `commit-msg` so LER a mensagem.
  { re: /^\.githooks\/lib\/commit-msg\.mjs$/, verifica: [S("test-commit-msg.mjs"), S("test-guards.mjs"), S("test-modo-upgrade.mjs"), ".claude/hooks/tests/test-hooks.mjs"] },
  { re: /^\.githooks\//, verifica: [S("test-commit-msg.mjs"), ".claude/hooks/tests/test-hooks.mjs"] },
  // A copia do escape na folha da fronteira (#400) esta presa pelo `tests-regex-literal` (no `test-guards`).
  { re: /^\.claude\/hooks\/lib\/fronteira-dados\.mjs$/, verifica: [".claude/hooks/tests/test-hooks.mjs", S("test-guards.mjs")] },
  { re: /^\.claude\/hooks\//, verifica: [".claude/hooks/tests/test-hooks.mjs", S("test-modo-upgrade.mjs")] },
  // As linhas que decidem o fluxo e citam um workflow podavel estao presas pelo `tests-docs-essenciais` (no
  // `test-guards`, #529), e as receitas do agent-guide §5 tambem; o `tests-trazer-de-volta` le os pontos de entrada, os
  // workflows que traz de volta (`grill`, `audit`, `e2e-tests`) e os wrappers. ANTES das regras genericas abaixo.
  // O `e2e-tests.md` tem regra sua: e tambem o ponteiro que o `test-exemplo-playwright` le (#675), e so ele o pede.
  { re: /^\.agent\/workflows\/e2e-tests\.md$/, verifica: [S("check-doc-versions.mjs"), S("test-guards.mjs"), S("test-exemplo-playwright.mjs")] },
  { re: /^(?:\.agent\/rules\/(?:process-rules|ticket-method)\.md|\.agent\/workflows\/(?:setup|grill|audit)\.md|src\/docs\/agent-guide\.md|(?:CLAUDE|GEMINI|AGENTS)\.md)$/, verifica: [S("check-doc-versions.mjs"), S("test-guards.mjs")] },
  { re: /^(?:\.claude\/commands\/[^/]+\.md|\.gemini\/commands\/[^/]+\.toml)$/, verifica: [S("check-doc-versions.mjs"), S("test-guards.mjs")] },
  { re: /^\.agent\/(rules|workflows)\//, verifica: [S("check-doc-versions.mjs")] },
  // Qualquer `.md` na RAIZ de `.agent/` — hoje nenhum: o `BOOTSTRAP.md` tem regra propria acima (#529), e e lido por
  // tres guards (12, 13 e 15). A regra e por pasta e nao pelo nome do ficheiro de proposito: escrita
  // a nome, um `.agent/QUALQUER.md` novo voltava a nao gerar obrigacao nenhuma, que e o mesmo
  // buraco outra vez.
  { re: /^\.agent\/[^/]+\.md$/, verifica: [S("check-doc-versions.mjs")] },
  { re: /^(CLAUDE|GEMINI|AGENTS|README)\.md$/, verifica: [S("check-doc-versions.mjs")] },
  // `src/docs/` e a casa da evidencia, e DOIS guards a varrem por inteiro, nao ficheiro a
  // ficheiro: o Guard 12 (`listDir("src/docs", ".md")`, numeros citados na prosa) e o Guard 15
  // (citacoes de anti-padroes que tem de resolver). Mexer aqui podia partir qualquer um deles e
  // nao gerava obrigacao nenhuma — o `--diff` apontou-o com `sem regra no mapa` ao ver o
  // `upgrade-why.md` a ser tocado.
  // O config de referencia do E2E (#675) e EXECUTADO pela sua suite — antes da regra generica abaixo.
  // E o caso 36 do Guard 26 (#675a-2) le o mesmo bloco: o `test-guards` tambem.
  { re: /^src\/docs\/exemplos\/playwright-config\.md$/, verifica: [S("test-exemplo-playwright.mjs"), S("check-doc-versions.mjs"), S("test-guards.mjs")] },
  { re: /^src\/docs\/.+\.md$/, verifica: [S("check-doc-versions.mjs")] },
  // O backlog verifica-se pelos DOIS: o `check-backlog.mjs` recalcula os contadores, e o
  // Guard 21 (dentro do `check-doc-versions.mjs`) exige que no template ele esteja por estrear.
  // Sem o segundo, editar o backlog aqui nao gerava obrigacao de correr quem o congela.
  { re: /^\.agent\/context\/backlog/, verifica: [S("check-backlog.mjs"), S("check-doc-versions.mjs")] },
  // **Se acrescentares um verificador a regra da pasta abaixo, acrescenta-o tambem na do
  // backlog acima.** A primeira regra que casa vence (`regraDe`), logo a do backlog nao herda
  // nada desta — e uma divergencia entre as duas nao produz erro nenhum, so deixa de gerar a
  // obrigacao certa para os dois ficheiros do backlog.
  //
  // Os OUTROS cinco ficheiros de contexto nao casavam regra NENHUMA — `implementation_plan.md`,
  // `session.md`, `task.md`, `walkthrough.md`, `decisions.md`. Tocar-lhes nao gerava obrigacao de
  // verificar coisa nenhuma, e foi exactamente num deles que se escreveram 189 linhas que nada
  // travou. A regra e por PASTA e nao por nome (`TP9`): um `.agent/context/X.md` novo tem de
  // casar a partir do primeiro dia, que e quando o Guard 21 tem de o ver.
  { re: /^\.agent\/context\//, verifica: [S("check-doc-versions.mjs")] },
  { re: /^\.claude\/settings\.json$/, verifica: [S("test-guards.mjs")] },
];

/** A linha de comando de uma regra, montada a partir do que ela declara. */
export function comandoDe(regra, ficheiro) {
  // O CASO EM QUE NAO HA COMANDO A MONTAR, dito em vez de interpolado.
  //
  // O segundo parametro so e preciso nas regras `suiteDeSi`, e nasceu depois delas. Um
  // consumidor que tenha ficado com a chamada antiga — `comandoDe(regra)` — produzia
  // literalmente `node undefined` como instrucao de verificacao. Um `undefined` interpolado
  // nao da erro: da uma ordem inutil, com ar de ordem. Medido num derivado real.
  //
  // PORQUE NAO LANCA, que era a forma obvia: o unico consumidor em producao e o hook
  // `stop-verify`, e ele tem um `catch` de ultimo recurso que sai `0` em silencio — de
  // proposito, para um hook avariado nunca bloquear trabalho legitimo. Lancar aqui fazia UMA
  // regra mal chamada engolir o aviso INTEIRO do fim do turno, incluindo a divida dos outros
  // ficheiros. Trocava uma instrucao inutil por nenhuma instrucao, que e pior (`TP2`).
  //
  // A string comeca por `#` para nao poder ser copiada como comando, e diz o remedio.
  if (regra.suiteDeSi && !ficheiro) {
    return "# ERRO: regra `suiteDeSi` sem o caminho tocado — quem chama tem de usar `comandoDe(regra, ficheiro)`";
  }
  // `suiteDeSi`: a regra nao sabe QUAL suite e, so que e ela propria. O ficheiro tocado e que
  // o diz — e por isso o comando so se pode montar com ele a mao.
  const alvos = regra.suiteDeSi ? [ficheiro] : regra.verifica;
  const partes = alvos.map((v) => `node ${v}`);
  if (regra.only) partes.push(`node ${S("mutation-sweep.mjs")} --only=${regra.only}`);
  return partes.join(" && ");
}

/** A primeira regra que casa `ficheiro`, ou `null`. A ORDEM da tabela e a semantica. */
export const regraDe = (ficheiro) => SUITES.find((s) => s.re.test(ficheiro)) ?? null;

/** Os caminhos que verificam `ficheiros`, sem repetidos, com os ficheiros que motivam cada um.
 *
 *  Devolve tambem os que **nao casaram nenhuma regra**: quem chama precisa deles para os poder
 *  mostrar. Engoli-los era transformar uma lacuna do mapa em silencio — e uma lacuna silenciosa
 *  num mapa de cobertura e pior do que nao ter mapa, porque parece cobertura. */
export function verificadoresDe(ficheiros) {
  const porVerificador = new Map(); // caminho -> ficheiros que o motivam
  const semRegra = [];
  for (const f of ficheiros) {
    const regra = regraDe(f);
    if (regra === null) {
      semRegra.push(f);
      continue;
    }
    for (const v of (regra.suiteDeSi ? [f] : regra.verifica)) {
      if (!porVerificador.has(v)) porVerificador.set(v, []);
      porVerificador.get(v).push(f);
    }
  }
  return { porVerificador, semRegra };
}
