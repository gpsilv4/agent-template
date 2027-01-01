/**
 * A tabela de pares do `mutation-sweep.mjs` — {{PROJECT_NAME}}
 *
 * Vive a parte por uma razao medida, e nao por gosto: o `mutation-sweep.mjs` passou as 500
 * linhas (o flag que `core-rules.md` torna obrigatorio e que o **Guard 17** verifica), e
 * destas 513 a tabela eram 186 — dados, nao logica. Separar os dados do motor deixa os dois
 * abaixo do limite e torna obvio onde se acrescenta um par.
 *
 * NAO e um entry point: nao corre nada. O `mutation-sweep.mjs` importa `PARES` daqui.
 *
 * Ao acrescentar um verificador ao repo, acrescentar a sua entrada AQUI — a descoberta em
 * disco do varredor reprova quem nao estiver nesta lista, que e o que impede um verificador
 * novo de entrar sem rede nenhuma.
 */

import { existsSync } from "fs";
import { PARES_DOS_HOOKS } from "./pares-hooks.mjs";
import { PARES_DOS_TEXTOS_PUBLICOS } from "./pares-publicos.mjs";
import { PARES_DOS_SIMULADORES } from "./pares-simuladores.mjs";
import { PARES_DOS_GUARDS } from "./pares-guards.mjs";
import { PARES_DOS_HARNESSES } from "./pares-harnesses.mjs";

// A config e OBRIGATORIA aqui (#243): sem ela a varredura media menos e reportava 100% (o
// `check-doc-versions` tolera-a, e la um guard por ligar da WARN). Decide-se pela EXISTENCIA: um
// import em falta DENTRO da config tambem a nomeia, e "trazer o do template" apagava a do projeto.
const CFG = new URL("../config/guards-do-projeto.mjs", import.meta.url);
if (!existsSync(CFG)) throw new Error("falta .agent/scripts/config/guards-do-projeto.mjs — a varredura precisa dele para saber os pares " +
  "do projeto. Trazer o do template (exporta GUARDS e PARES_DO_PROJETO, vazios por omissao).");
const { PARES_DO_PROJETO } = await import(CFG.href);

// Cada verificador tem de ter a sua suite E declarar como sinaliza um problema — nem todos
// sinalizam da mesma forma, e um regex global daria "0 sitios, nada a varrer" a um
// verificador inteiro (o mesmo silencio que este repo passou a sessao a eliminar).
//
// `sinal` casa a chamada que faz o verificador reprovar; `neutro` e o que a substitui para
// a DESLIGAR sem quebrar a sintaxe. Numa TABELA de padroes o sitio e a entrada (ver as do #183).
//
// O que isto mede, exatamente: se **algum teste nota a falta daquele aviso**. Para os pares
// `warn(`/`flag(` o `neutro` faz a mensagem DESAPARECER — nao e a variante do `TP1` em que a
// mensagem fica e so o gate cai (`warn(` -> `note(`). Nestes verificadores as duas coisas sao
// o mesmo mecanismo (`hasWarnings`/`warnings`), logo a distincao nao e explorável aqui; mas
// nao se deve ler a varredura como prova de que o VEREDICTO esta afirmado, so a mensagem.
//
// `skip(` fica de fora de proposito: um SKIP nao e um achado, e o que o dispara e a
// ausencia de um ficheiro, nao a linha em si.
const PARES_DO_TEMPLATE = [
  // ESTE ficheiro: o `throw` da config em falta e um sitio de recusa, e o `tests-pares.mjs` mede-o.
  { alvo: ".agent/scripts/lib/pares.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$])throw new Error\(/, neutro: "(() => {})(" },
  // O PLANO do CI (#347, C1): as tres recusas da CLI. Uma que nao fica vermelha e um "false" por nao ter lido — a
  // varredura deixava de correr num PR que a pedia (no C2). O dono e o `tests-plano-ci.mjs`.
  { alvo: ".agent/scripts/lib/plano-ci.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )recusa\(/, neutro: "(() => {})(" },
  // As isencoes da marca do `if:` (#347, C2): nao recusam, mas desligada uma, a forma exacta passava a contar — e a
  // forma alargada a passar calada se o caso "nao conta" faltasse. Cada chamada e um sitio: a do agregador, a do
  // merge num privado, a do plano. O neutro devolve a linha como estava (a isencao nao se aplica).
  { alvo: ".agent/scripts/lib/marcas-yaml.mjs", suite: ".agent/scripts/tests/test-test-surface.mjs", sinal: /(?<![\w.$]|function )isenta\(/, neutro: "((l) => l)(" },
  // Os blocos ```ts``` de um `.md` (#675a-2): neutralizado, o caso do exemplo no `test-exemplo-playwright` reprova. Sem o
  // lookbehind dos outros pares: aqui o `matchAll` vem sempre depois de um `.`, e o lookbehind dava 0 sitios.
  { alvo: ".agent/scripts/lib/blocos-md.mjs", suite: ".agent/scripts/tests/test-exemplo-playwright.mjs", sinal: /\.matchAll\(/, neutro: ".split(" },
  // A guarda de entry point partilhada (#373): sem sitio de recusa, ficava isenta — mas e a logica que, errada, CALA
  // as CLIs que decidem um veredicto (`TP2`). Cada `realpathSync(` desligado tem de pintar um caso do `tests-eh-main.mjs`.
  { alvo: ".agent/scripts/lib/eh-main.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$])realpathSync\(/, neutro: "(() => undefined)(" },
  // O PORTAO dos shards da varredura (#308): cada recusa e um shard em falta, repetido ou a
  // discordar — desligar uma deixava a perna completa passar com sitios por medir.
  { alvo: ".agent/scripts/lib/varredura-shards.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$])problemas\.push\(/, neutro: "(() => {})(" },
  // As suites em paralelo (#337): o UNICO sitio de recusa e o `reprova()`. Desligado, o passo do CI ficava
  // verde com uma suite vermelha — a falha aberta que correr em paralelo nao pode trazer.
  { alvo: ".agent/scripts/lib/suites-em-paralelo.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )reprova\(/, neutro: "(() => {})(" },
  // #652: os nucleos LIVRES. Cada regra com o seu caso vermelho no `tests-suites-em-paralelo.mjs` e no
  // `tests-varredura-workers.mjs` (ambos do `test-guards`). As strings leem-se em branco: `"true"` sao 6 caracteres.
  ...[[/env\.CI === .{6} \? deHoje : /, ""], [/Math\.min\(deHoje, livres\(\)\)/, "deHoje"],
    [/total > 0 \? ocioso \/ total : 1/, "1"], [/Math\.round\(nucleos \* fracaoLivre\(antes, cpus\(\)\)\)/, "nucleos"],
    [/if \(antes\.length !== depois\.length\) return 1;/, ";"]]
    .map(([sinal, neutro]) => ({ alvo: ".agent/scripts/lib/suites-em-paralelo.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal, neutro })),
  // #720: as opcoes da bateria dos simuladores, e o `correBateria` em paralelo — os casos no `tests-bateria-paralela.mjs` e no `tests-medida-bateria.mjs`.
  ...[["suites-em-paralelo", /\{ cwd, stdio: /, "{ stdio: "], ["suites-em-paralelo", /detached: separado/, "detached: true"], ["suites-em-paralelo", /if \(!blocos\) return;/, ";"],
    ["suites-em-paralelo", /\? r\.stdout : r\.stdout \+ r\.stderr\)/, "? r.stdout : r.stderr + r.stdout)"], ["suites-em-paralelo", /r\.sinal \|\| r\.codigo < 0 \? 1 : r\.codigo/, "r.codigo"],
    ["suites-em-paralelo", /so\.excedeu = true;/, ";"], ["medida-upgrade", /if \(!r\) return \[\[c, .{18}\]\];/, "if (!r) return [];"],
    ["medida-upgrade", /(?<=!ehSuite\(c\)\), )1(?=\]\])/, "4"], ["medida-upgrade", /paralelo \? (?=quantasDeCadaVez)/, "true ? "],
    ["suites-em-paralelo", /\+ Buffer\.byteLength\(so\.err\) <= maxSaida/, "<= maxSaida && Buffer.byteLength(so.err) <= maxSaida"],
    ["suites-em-paralelo", /\{ cwd: dir, separado/, "{ cwd: undefined, separado"], ["suites-em-paralelo", /maxSaida: TECTO_SAIDA \}/, "maxSaida: 0 }"]]
    // O `medida-upgrade` pela SUA suite (`tests-medida-bateria.mjs`): com uma segunda, o `--skips` exigia-lhe as `note()`.
    .map(([f, sinal, neutro]) => ({ alvo: `.agent/scripts/lib/${f}.mjs`, suite: `.agent/scripts/tests/${f === "medida-upgrade" ? "test-simulate-upgrade" : "test-guards"}.mjs`, sinal, neutro })),
  { alvo: ".agent/scripts/lib/varredura-paralela.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /Math\.min\(teto - 1, livres\(\)\)/, neutro: "teto - 1" },
  // Os pares dos harnesses vivem em `pares-harnesses.mjs` (#719), no mesmo sitio da ordem.
  ...PARES_DOS_HARNESSES,
  // Os pares dos simuladores vivem em `pares-simuladores.mjs` (#400), no mesmo sitio da ordem.
  ...PARES_DOS_SIMULADORES,
  {
    alvo: ".agent/scripts/guards/sizes.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    // Guard 20 (citacoes de ficheiro nas instrucoes). Le PROSA, e uma citacao morta nao da erro
    // nenhum — fica a mentir ate alguem a seguir. Se este guard deixar de avisar, volta-se ao
    // estado em que nada verificava isso.
    alvo: ".agent/scripts/guards/citacoes.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    // Guard 19 (isolamento das suites). E o guard que torna a varredura PARALELA segura: se
    // ele deixar de avisar, o paralelismo continua a parecer funcionar e passa a dar vermelhos
    // que nao sao reais. Um verificador cuja falha e invisivel precisa desta rede mais do que
    // qualquer outro.
    alvo: ".agent/scripts/guards/isolamento.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    // Guard 22 (#488): os runners do CI do template num so rotulo. Um `warn(` que deixe de disparar deixava um
    // `ubuntu-latest` voltar sem ninguem ver — a classe que o #400 ja pagou num derivado.
    alvo: ".agent/scripts/guards/runners.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    alvo: ".agent/scripts/guards/mcp.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    // O Guard 23 (#595): os exemplos do `.env` que o agente passou a escrever nao trazem um segredo real.
    alvo: ".agent/scripts/guards/env-example.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    // Falha aberta por desenho (esta no caminho de CADA prompt), logo nao tem `warn(`.
    // O sitio que DECIDE e o `console.log` do lembrete.
    alvo: ".claude/hooks/prompt-fase0.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])console\.log\(/,
    neutro: "(() => {})(",
  },
  // O lembrete sem `/grill` num projeto que o podou (#529): sempre "com grill", o caso "sem grill" cai.
  { alvo: ".claude/hooks/prompt-fase0.mjs", suite: ".claude/hooks/tests/test-hooks.mjs", sinal: /(?<![\w.$])existsSync\(/, neutro: "(() => true)(" },
  {
    // O hook nao tem `warn(`/`fatal(`: falha aberta por desenho. O sitio que DECIDE e o
    // `console.log` da reinjeccao — desliga-lo faz o hook nao entregar nada, que e
    // exactamente o defeito que os testes tem de apanhar.
    alvo: ".claude/hooks/reinject-fronteiras.mjs",
    suite: ".claude/hooks/tests/test-hooks.mjs",
    sinal: /(?<![\w.$])console\.log\(/,
    neutro: "(() => {})(",
  },
  {
    // O MOTOR da varredura. Estava isento da descoberta por nao ter um unico sitio de recusa —
    // devolvia um booleano e mais nada. Ganhou um: o `REBENTOU`, que decide se um vermelho conta
    // como cobertura. E o sitio mais consequente do repo: desligado, uma suite que **rebenta**
    // volta a contar como testada, e a varredura certifica o nada em silencio — exactamente o
    // defeito que o `pares.mjs` (este ficheiro) ja documentou duas vezes, e que so foi remendado
    // com lookbehinds a mao.
    //
    // `console.log(` como sinal, pelo mesmo motivo dos hooks: este modulo nao reprova, INFORMA —
    // quem reprova e o `mutation-sweep.mjs` a partir do que ele devolve.
    alvo: ".agent/scripts/lib/varredura-paralela.mjs",
    suite: ".agent/scripts/tests/test-mutation-sweep.mjs",
    sinal: /(?<![\w.$])console\.log\(/,
    neutro: "(() => {})(",
  },
  {
    // A seleccao do runner (TP4, invariante 2). Vive em `lib/` e nao em `guards/` porque
    // nao e um guard de documentacao — mas tem sitios de recusa, logo tem de ter rede.
    alvo: ".agent/scripts/lib/registo.mjs",
    suite: ".agent/scripts/tests/test-registo.mjs",
    sinal: /(?<![\w.$])fatal\(/,
    neutro: "(() => {})(",
  },
  {
    // O que um teste devolve (#539): o neutro julga tudo como "passou", que e a regra antiga do `test-hooks`.
    alvo: ".agent/scripts/lib/registo.mjs",
    suite: ".agent/scripts/tests/test-registo.mjs",
    sinal: /(?<=export const falhaDoRetorno = \(r\) => )\(/,
    neutro: "null && (",
  },
  // Os pares dos GUARDS do `check-doc-versions` vivem em `pares-guards.mjs` (#495), no mesmo sitio da ordem.
  ...PARES_DOS_GUARDS,
  // Os pares do `commit-msg` e dos nomes proibidos vivem em `pares-publicos.mjs` (#375), no mesmo sitio da ordem.
  ...PARES_DOS_TEXTOS_PUBLICOS,
  {
    alvo: ".agent/scripts/check-test-surface.mjs",
    suite: ".agent/scripts/tests/test-test-surface.mjs",
    // `fatal(` entra ao lado do `warn(`: os tres sitios de "nao consegui medir" eram
    // `console.log` + `process.exit` soltos, logo ficavam fora desta contagem e a varredura
    // anunciava cobertura completa a medir metade. Ver a nota no cabecalho do `fatal`.
    sinal: /(?<![\w.$])(?:warn|fatal)\(/,
    neutro: "(() => {})(",
  },
  // As TABELAS da superficie (#183): aqui o "sitio" e uma entrada, e nao uma chamada. Desligar
  // cada uma deixava 17 de 47 com a suite verde, e uma entrada nova nascia sem teste. O sinal tem
  // comprimento ZERO e fica logo antes do regex; o neutro insere `/(?!)/ || `, que deixa a entrada
  // a nunca casar e o JavaScript valido (`{ re: /(?!)/ || /x/ }`, `/(?!)/ || /x/i,`).
  // O passo das SUITES EM PARALELO como um conjunto (#341): os dois regexes do modulo, desligados como os do
  // `surface-patterns.mjs` (o neutro `/(?!)/ || `). Sem o do runner, o passo volta a uma unidade; sem o da suite,
  // tudo vai para a fixa — e os casos "nao avisa" do `tests-surface-blocos.mjs` ficam vermelhos. LIMITE: um regex
  // que aceita TUDO (uma fixa vazia) nao se exprime aqui; e o controlo 2 da Fase 0, medido a mao.
  {
    alvo: ".agent/scripts/lib/passo-paralelo.mjs",
    suite: ".agent/scripts/tests/test-test-surface.mjs",
    sinal: /(?<=^export const (?:RUNNER|SUITE) = )(?=\/)/,
    neutro: "/(?!)/ || ",
  },
  // ...e a LOGICA da cadeia (leitura adversarial do #341): as partes da fixa (o `...antes`/`...depois`, cada uma
  // numa linha) e o `continua` da cadeia. Sem estes, tirar o `...antes` da fixa deixava um `exit 0` antes do runner
  // passar calado, e nenhuma varredura o via.
  {
    alvo: ".agent/scripts/lib/passo-paralelo.mjs",
    suite: ".agent/scripts/tests/test-test-surface.mjs",
    sinal: /(?<=^\s+\.\.\.)(?=(?:antes|depois),$)/,
    neutro: "[] || ",
  },
  {
    alvo: ".agent/scripts/lib/passo-paralelo.mjs",
    suite: ".agent/scripts/tests/test-test-surface.mjs",
    sinal: /(?<=&& )(?=continua\(corpo\[k - 1\]\))/,
    neutro: "true || ",
  },
  {
    alvo: ".agent/scripts/lib/surface-patterns.mjs",
    suite: ".agent/scripts/tests/test-test-surface.mjs",
    sinal: /(?<=^\s+(?:\{\s*)?(?:re:\s*)?)(?=\/(?![\/*]))/,
    neutro: "/(?!)/ || ",
  },
  // Os GLOBS do proprio verificador: uma segunda entrada para o mesmo alvo, com outro sinal. A
  // `config/superficie-de-teste.mjs` fica FORA de proposito: os globs dela sao do projeto, e um par
  // exigiria ao template um teste para cada um. Os que ainda sao os do template tem teste chaveado
  // pelo texto (`tests-surface-cobertura.mjs`); os do projeto, testa-os ele (parte C do #183). No `--skips` o sinal e o mesmo para todos os pares, logo este alvo
  // mede o seu `note(` uma vez so, com o neutro de uma chamada (#630: o motor salta o par repetido).
  {
    alvo: ".agent/scripts/check-test-surface.mjs",
    suite: ".agent/scripts/tests/test-test-surface.mjs",
    sinal: /(?<=^\s+)(?=\/(?![\/*]))/,
    neutro: "/(?!)/ || ",
  },
  {
    // Os globs CONTAVEIS, que sairam do verificador para a lib (#400): os mesmos sitios, com o mesmo sinal, logo
    // a soma dos dois alvos fica igual (a contagem NAO se escreve aqui: envelhecia). Sem esta entrada deixavam de
    // ser medidos, e a varredura continuava a dizer "completa": uma lib sem `warn`/`fatal` fica isenta de par.
    alvo: ".agent/scripts/lib/superficie-contaveis.mjs",
    suite: ".agent/scripts/tests/test-test-surface.mjs",
    sinal: /(?<=^\s+)(?=\/(?![\/*]))/,
    neutro: "/(?!)/ || ",
  },
  {
    // A baseline e a exigencia de superficie, extraidas do `check-test-surface.mjs` quando ele
    // chegou a 499 linhas. As cinco recusas vieram com elas — sem esta entrada a varredura
    // media so o ficheiro de origem e anunciava cobertura sobre sitios que ja la nao estao.
    //
    // Sao as recusas de "NAO CONSEGUI MEDIR", e e por isso que importam mais do que parecem:
    // um verificador que falhe ABERTO ao nao conseguir medir da por intacta uma superficie que
    // nunca leu. Mesmo `sinal` do ficheiro de origem, onde `fatal(` entra ao lado do `warn(`.
    alvo: ".agent/scripts/lib/baseline-superficie.mjs",
    suite: ".agent/scripts/tests/test-baseline-superficie.mjs",
    sinal: /(?<![\w.$])(?:warn|fatal)\(/,
    neutro: "(() => {})(",
  },
  // Os pares de `.claude/hooks/` e do `lib/` deles vivem em `pares-hooks.mjs` (#243), no mesmo sitio da ordem.
  ...PARES_DOS_HOOKS,
  {
    alvo: ".agent/scripts/check-bundle-sizes.mjs",
    suite: ".agent/scripts/tests/test-bundle-sizes.mjs",
    // Unico par opcional: um projeto sem bundler pode apagar este verificador. Todos os
    // outros sao do nucleo do template — a sua ausencia e um erro, nao uma configuracao.
    opcional: true,
    // Este nao usa `warn()`: imprime ERROR/FAILED e reprova com `process.exit(1)`.
    sinal: /process\.exit\(1\)/,
    neutro: "process.exit(0)",
  },
  // Os route groups (#673): sem a descida, as rotas de um grupo ficam por resolver; aceitando o primeiro de dois
  // candidatos, um `.next/` ambiguo passa a medir um deles. O `process.exit(1)` acima nao mede nenhum dos dois.
  { alvo: ".agent/scripts/check-bundle-sizes.mjs", suite: ".agent/scripts/tests/test-bundle-sizes.mjs", opcional: true, sinal: /^  desce\(base, segs\);$/m, neutro: "  void desce;" },
  { alvo: ".agent/scripts/check-bundle-sizes.mjs", suite: ".agent/scripts/tests/test-bundle-sizes.mjs", opcional: true, sinal: /(?<=achados\.length )===(?= 1 \?)/, neutro: ">=" },
  {
    // O detector de codigo morto. Teve TRES defeitos antes de estar certo, e nenhum apareceu
    // numa leitura: o regex de string a comer 92% do ficheiro, as interpolacoes de template
    // string tratadas como texto, e a limpeza automatica que juntou nomes. Um verificador com
    // este historico e o ultimo que devia entrar sem rede.
    alvo: ".agent/scripts/check-codigo-morto.mjs",
    suite: ".agent/scripts/tests/test-codigo-morto.mjs",
    sinal: /(?<![\w.$])morto\(/,
    neutro: "(() => {})(",
  },
  // As templates aninhadas (#599): o texto de uma template nao e codigo, e uma template dentro de um `${...}` le-se
  // como template (e nao como codigo). O `morto(` acima nao mede nenhum dos dois.
  { alvo: ".agent/scripts/check-codigo-morto.mjs", suite: ".agent/scripts/tests/test-codigo-morto.mjs", sinal: /(?<=\} )else j\+\+;/, neutro: "else codigo += l[j++];" },
  { alvo: ".agent/scripts/check-codigo-morto.mjs", suite: ".agent/scripts/tests/test-codigo-morto.mjs", sinal: /template\(j \+ 1\)/, neutro: "({ codigo: l[j], fim: j + 1 })" },
  // As strings e o comentario de fim de linha (#706): o `//` so corta no codigo, uma string salta-se (e apaga-se) no topo
  // e num `${...}`, a aspa escapada nao a fecha, e as DUAS leituras contam (a antiga com o comentario tirado por regex).
  // As strings do alvo leem-se mascaradas, por isso o `"/"` e `.{3}`.
  ...[[/if \(aspas && l\[i\] === .{3} && l\[i \+ 1\] === .{3}\) return out;/, ";"],
    [/(?<=const f = aspas && )ASPAS\.includes\(l\[i\]\) \? fimDaString\(l, i\) : -1/, "false ? 0 : -1"],
    [/(?<=const f = aspas && )ASPAS\.includes\(c\) \? fimDaString\(l, j\) : -1/, "false ? 0 : -1"], [/if \(l\[j\] === .{4}\) j\+\+;/, "if (false) j++;"],
    [/(?<=^ {6})out \+= .{4};$/, "out += l.slice(i, f);"], [/(?<=^ {8})codigo \+= .{4};$/, "codigo += l.slice(j, f);"],
    [/aspas \? l : l\.replace\(.+?\), aspas\)/, "l, aspas)"], [/Math\.max\(\.\.\.leituras\.map/, "Math.max(...leituras.slice(0, 1).map"]]
    .map(([sinal, neutro]) => ({ alvo: ".agent/scripts/check-codigo-morto.mjs", suite: ".agent/scripts/tests/test-codigo-morto.mjs", sinal, neutro })),
  {
    // O gate do `check-test-surface` (#285): o `on:` e os passos da maquinaria. O sitio e o `warn(`
    // injetado — desliga-lo deixava passar `paths-ignore: ['**']`.
    alvo: ".agent/scripts/lib/superficie-gate.mjs",
    suite: ".agent/scripts/tests/test-test-surface.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    // O trailer `Test-Surface:` que ACEITA (#491 nas marcas de um workflow; #638 numa config de runner): o sitio que pode
    // afrouxar. O neutro responde "sem trailer" (`null`), e cada chamada tem o seu vermelho — as marcas nos testes do gate,
    // a config nos casos `trailer:` do `test-test-surface`. O alvo e o verificador, e nao a lib: la o sinal casava a
    // DEFINICAO, e o neutro dava JS invalido; o import nao tem `(` e nao casa.
    alvo: ".agent/scripts/check-test-surface.mjs",
    suite: ".agent/scripts/tests/test-test-surface.mjs",
    sinal: /(?<![\w.$])motivoDoTrailer\(/,
    neutro: "((..._) => null)(",
  },
  {
    // A ESTRUTURA do gate (#382): cada `defeito(` e um workflow que desliga o gate sem tocar num teste. O dono
    // (`tests-estrutura-workflow.mjs`) corre primeiro no `test-guards`: a funcao e pura, cada sitio custa milissegundos.
    alvo: ".agent/scripts/lib/estrutura-workflow.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$]|function )defeito\(/,
    neutro: "(() => {})(",
  },
  {
    // Os passos que saltam por uma variavel (#353): cada `suspeito(` e um passo que deixa de correr sem marca. O dono
    // (`tests-saltos-variavel.mjs`) corre primeiro no `test-guards`: a funcao e pura, cada sitio custa milissegundos.
    alvo: ".agent/scripts/lib/saltos-variavel.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$]|function )suspeito\(/,
    neutro: "(() => {})(",
  },
  {
    // Os passos novos antes das suites (#362): cada `novo(` e um passo que pode desligar as suites antes de correrem.
    alvo: ".agent/scripts/lib/passos-novos.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$]|function )novo\(/,
    neutro: "(() => {})(",
  },
  {
    // A adocao num projeto existente (#288). Os sitios de recusa sao os `throw`: cada um impede
    // escrever num sitio errado (o proprio template, um projeto ja adotado, um ficheiro que
    // apareceu entretanto). Desligar um deixa a copia seguir em frente sobre o que nao devia.
    alvo: ".agent/scripts/adotar-template.mjs",
    suite: ".agent/scripts/tests/test-adotar-template.mjs",
    sinal: /(?<![\w.$])throw new Error\(/,
    neutro: "(() => {})(",
  },
  {
    // Os minutos de CI (#429): nao e um `check-*` (a descoberta nao o ve), mas TEM sitios de recusa — e cada um e o que
    // impede um total falso (sem gh, nao-JSON, uma lista cortada, mais de 1000 runs, sem repo, argumentos errados).
    // Desligado, o script seguia e imprimia "0 min". A suite afirma cada recusa pela SUA mensagem.
    alvo: ".agent/scripts/minutos-ci.mjs",
    suite: ".agent/scripts/tests/test-minutos-ci.mjs",
    sinal: /(?<![\w.$]|function )fatal\(/,
    neutro: "(() => {})(",
  },
  {
    // Os DONOS MEDIDOS (#553): cada `fatal(` e o que impede gravar um conjunto falso — um veredicto que muda com a
    // ordem (o P9), um conjunto que so fica verde com outro antes, um JSON ilegivel por cima do qual se gravava, um
    // `--diff` que media parte de um alvo. Desligado, o JSON nascia sem prova. A suite mede-o pelo FICHEIRO.
    alvo: ".agent/scripts/gravar-donos.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$]|function )fatal\(/,
    neutro: "(() => {})(",
  },
  {
    // Os LIMITES de cada job (#542): cada `aviso(` (o corte, o iminente, o crescimento) e uma linha `LIMITE:` que um
    // job a encostar ao limite tem de produzir — desligado, o job seria cortado sem aviso, como o do PR #541. Os
    // limiares (as constantes) nao sao sitios: provam-se na suite com casos NA fronteira (`casos-limites-ci.mjs`).
    alvo: ".agent/scripts/lib/limites-ci.mjs",
    suite: ".agent/scripts/tests/test-minutos-ci.mjs",
    sinal: /(?<![\w.$]|function )aviso\(/,
    neutro: "(() => {})(",
  },
  {
    // O MODO do `/upgrade` (#429): nao recusa, DECIDE — como o `eh-main.mjs` e o `marcas-yaml.mjs`. Cada `resultado(` e
    // uma linha da tabela; o neutro devolve um modo que nao existe, e o caso dessa linha tem de ficar vermelho.
    alvo: ".agent/scripts/lib/modo-upgrade.mjs",
    suite: ".agent/scripts/tests/test-modo-upgrade.mjs",
    sinal: /(?<![\w.$]|function )resultado\(/,
    neutro: '(() => ({ modo: "?", porque: "" }))(',
  },
  {
    // O ESCRITOR da marca (#722): o §4 do `/upgrade`, o §2.0 e o fim do §2.6 do `BOOTSTRAP.md`. Cada `fatal(` e uma
    // marca que sairia errada (o SHA ou o template do projeto, um clone sujo, um comentario apagado sem destino).
    alvo: ".agent/scripts/grava-marca.mjs",
    suite: ".agent/scripts/tests/test-modo-upgrade.mjs",
    sinal: /(?<![\w.$]|function )fatal\(/,
    neutro: "(() => {})(",
  },
  // O aviso do §4 (#529): um essencial em falta. Num projeto parcial, sem o Guard 25, e o unico sitio onde se ve.
  { alvo: ".agent/scripts/grava-marca.mjs", suite: ".agent/scripts/tests/test-modo-upgrade.mjs", sinal: /(?<![\w.$]|function )avisaEssenciais\(/, neutro: "(() => {})(" },
  {
    alvo: ".agent/scripts/check-backlog.mjs",
    suite: ".agent/scripts/tests/test-backlog.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  // O calculo do backlog saiu do checker (#431): os avisos vivem agora aqui, e a suite do checker mata-os.
  { alvo: ".agent/scripts/lib/backlog-calculo.mjs", suite: ".agent/scripts/tests/test-backlog.mjs", sinal: /(?<![\w.$])warn\(/, neutro: "(() => {})(" },
  // As recusas do `--corrigir` (#431): desligada uma, ele escrevia com um aviso que nao e uma contagem.
  { alvo: ".agent/scripts/lib/backlog-corrige.mjs", suite: ".agent/scripts/tests/test-backlog-corrige.mjs", sinal: /(?<![\w.$])problemas\.push\(/, neutro: "(() => {})(" },
  // O CLI da vista (#446): as recusas dos argumentos e do `.gitignore` (sem esta, a vista ficava publicavel).
  { alvo: ".agent/scripts/backlog-board.mjs", suite: ".agent/scripts/tests/test-backlog-board-cli.mjs", sinal: /(?<![\w.$]|function )fatal\(/, neutro: "(() => {})(" },
  // A vista do backlog (#446): nao recusa, ESCAPA — como o `eh-main.mjs`, decide sem avisar, e errada abria a pagina a
  // um `<script>` de uma descricao. Cada escape desligado (a identidade) tem de pintar um caso do `test-backlog-board`.
  // As chamadas estao numa linha propria, fora de template literals: a varredura apaga as strings antes do sinal.
  { alvo: ".agent/scripts/lib/backlog-vista.mjs", suite: ".agent/scripts/tests/test-backlog-board.mjs", sinal: /(?<![\w.$]|function )escapa\(/, neutro: "((x) => String(x ?? \"\"))(" },
  // As pecas (#468 dividiu o gerador): o texto das descricoes e os links escapam-se aqui.
  { alvo: ".agent/scripts/lib/backlog-vista-pecas.mjs", suite: ".agent/scripts/tests/test-backlog-board.mjs", sinal: /(?<![\w.$]|function )escapa\(/, neutro: "((x) => String(x ?? \"\"))(" },
  { alvo: ".agent/scripts/lib/backlog-vista-pecas.mjs", suite: ".agent/scripts/tests/test-backlog-board.mjs", sinal: /(?<![\w.$]|function )urlSegura\(/, neutro: "((x) => x)(" },
  { alvo: ".agent/scripts/lib/backlog-vista.mjs", suite: ".agent/scripts/tests/test-backlog-board.mjs", sinal: /(?<![\w.$]|function )jsonSeguro\(/, neutro: "((x) => JSON.stringify(x))(" },
  // O sprint sem tickets (#712): o que e "vazio" (so cabecalho e separador; o modelo `| | |` nao conta), o nome comparado
  // com o indice (cada passo da chave), a regra e a NOTE (que se imprime e nao conta), e a vista. A suite e a das regras.
  { alvo: ".agent/scripts/lib/backlog-itens.mjs", suite: ".agent/scripts/tests/test-backlog-regras.mjs", sinal: /(?<=vazio: )t\.linhas\.length === 0 && t\.placeholders === 0/, neutro: "false" },
  { alvo: ".agent/scripts/lib/backlog-itens.mjs", suite: ".agent/scripts/tests/test-backlog-regras.mjs", sinal: /(?<=vazio: t\.linhas\.length === 0) && t\.placeholders === 0/, neutro: "" },
  { alvo: ".agent/scripts/lib/backlog-regras.mjs", suite: ".agent/scripts/tests/test-backlog-regras.mjs", sinal: /(?<![\w.$]|function )sprintVazio\(/, neutro: "(() => null)(" },
  { alvo: ".agent/scripts/lib/backlog-regras.mjs", suite: ".agent/scripts/tests/test-backlog-regras.mjs", sinal: /^ {4}\.replace\(\/\^/, neutro: "    .replace(/(?!)" },
  { alvo: ".agent/scripts/lib/backlog-regras.mjs", suite: ".agent/scripts/tests/test-backlog-regras.mjs", sinal: /\.split\(\/\\s\+\[—\(\]\/\)\[0\]/, neutro: "" },
  // Decide o heading (o leitor do #712): a 2.a tabela nao se diz a parte, e uma tabela com tickets no mesmo heading cala-o.
  { alvo: ".agent/scripts/lib/backlog-regras.mjs", suite: ".agent/scripts/tests/test-backlog-regras.mjs", sinal: / \|\| headingDe\(bloco\.titulo\) !== bloco\.titulo(?=\) return null;)/, neutro: "" },
  { alvo: ".agent/scripts/lib/backlog-regras.mjs", suite: ".agent/scripts/tests/test-backlog-regras.mjs", sinal: /(?<=headingDe\(b\.titulo\) === bloco\.titulo) && !b\.vazio/, neutro: " && false" },
  { alvo: ".agent/scripts/lib/backlog-vista.mjs", suite: ".agent/scripts/tests/test-backlog-regras.mjs", sinal: /(?<![\w.$]|function )sprintVazio\(/, neutro: "(() => null)(" },
  { alvo: ".agent/scripts/check-backlog.mjs", suite: ".agent/scripts/tests/test-backlog-regras.mjs", sinal: /(?<=for \(const n of calc\.notas\) )console\.log\(.*\)(?=;$)/, neutro: "void 0" },
  // Quem cita um workflow (#529): cada recusa sai por `fatal(` (exit 2: um "0 referencias" sem ter lido nada nao e um zero).
  { alvo: ".agent/scripts/check-referencias-workflow.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )fatal\(/, neutro: "(() => {})(" },
  // O config do E2E (#745): cada uso errado sai 2 por `fatal(` (um "0 sugestoes" sem ter lido nada nao e um zero); e o
  // OK so sai com tudo lido (`tudoLido(`) — neutralizado, um `NAO LI` deixava sair o OK, lido como "esta conforme".
  { alvo: ".agent/scripts/check-e2e-config.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )fatal\(/, neutro: "(() => {})(" },
  { alvo: ".agent/scripts/check-e2e-config.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )tudoLido\(/, neutro: "(() => true)(" },
  // A leitura (#745, saida do Guard 26): cada evento (`evento(`) e cada ponto por ler (`nota(`). Tirado um, o guard
  // ou o script calava um reuse ligado, uma porta, uns workers — ou dava OK sem ter lido.
  { alvo: ".agent/scripts/lib/e2e-config-ler.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )(evento|nota)\(/, neutro: "(() => {})(" },
  // O alvo, o `check-machine` e os tectos (#745, 745b): cada sugestao, `nao-li` e `info` nasce num `evento(`. Tirado
  // um, o script calava um `.env` antes do alvo, um E2E sem o `check-machine`, um tecto sem medicao — ou dava OK.
  { alvo: ".agent/scripts/lib/e2e-alvo-ler.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )evento\(/, neutro: "(() => {})(" },
  { alvo: ".agent/scripts/lib/e2e-projeto-ler.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )evento\(/, neutro: "(() => {})(" },
  // A maquina livre (#698): um uso errado sai 2 por `fatal(` — sem ele, um `--port abc` verificava e dizia "livre".
  { alvo: ".agent/scripts/check-machine.mjs", suite: ".agent/scripts/tests/test-check-machine.mjs", sinal: /(?<![\w.$]|function )fatal\(/, neutro: "(() => {})(" },
  // Cada razao (a carga, um processo, uma porta) e um `razoes.push(`: tirada uma, a maquina ocupada dizia-se livre.
  { alvo: ".agent/scripts/lib/maquina.mjs", suite: ".agent/scripts/tests/test-check-machine.mjs", sinal: /(?<![\w.$])razoes\.push\(/, neutro: "(() => {})(" },
  // Uma shell que so MENCIONA o comando: contada, duas sessoes em ciclo esperavam uma pela outra para sempre.
  { alvo: ".agent/scripts/lib/maquina.mjs", suite: ".agent/scripts/tests/test-check-machine.mjs", sinal: /(?<![\w.$])soMenciona\(/, neutro: "(() => false)(" },
  // A carga so conta com o CPU ocupado (#799): neutralizado, a carga do Spotlight voltava a parar um E2E horas.
  { alvo: ".agent/scripts/lib/maquina.mjs", suite: ".agent/scripts/tests/test-check-machine.mjs", sinal: /(?<![\w.$])cpuOcupado\(/, neutro: "(() => true)(" },
  // A trava entre projetos (#648): cada decisao e uma chamada. Tirada uma, um filho esperava pelo pai, uma suite tomava a
  // trava, uma trava morta prendia para sempre, um `--sem-esperar` esperava, ou a trava ficava depois de sair.
  { alvo: ".agent/scripts/lib/trava.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<=\(d\) => )donoVivo\(/, neutro: "(() => false)(" },
  { alvo: ".agent/scripts/lib/trava.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )quebraSeMorto\(/, neutro: "(() => false)(" },
  { alvo: ".agent/scripts/lib/trava.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )ehReentrante\(/, neutro: "(() => false)(" },
  { alvo: ".agent/scripts/lib/trava.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )fixturePor\(/, neutro: "(() => false)(" },
  { alvo: ".agent/scripts/lib/trava.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )externos\(/, neutro: "(() => [])(" },
  // O neutro e "sempre sem esperar": o contrario pendurava cada caso ate ao prazo, e o limite (6) ja reprova com ele.
  { alvo: ".agent/scripts/lib/trava.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )semEsperar\(/, neutro: "(() => true)(" },
  { alvo: ".agent/scripts/lib/trava.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )libertaSeMinha\(/, neutro: "(() => {})(" },
  // O `check-machine` le a trava: sem a leitura, o dono que nao casa `PESADOS` dava a maquina livre.
  { alvo: ".agent/scripts/check-machine.mjs", suite: ".agent/scripts/tests/test-check-machine.mjs", sinal: /(?<![\w.$]|function )donoAtivo\(/, neutro: "(() => null)(" },
  // A lib nao recusa, CLASSIFICA: sem a janela do "se existir", nada e ISENTA e o caso ISENTA cai.
  { alvo: ".agent/scripts/lib/referencias-workflow.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<![\w.$]|function )isentaPerto\(/, neutro: "(() => false)(" },
  // As regras do backlog que nao sao contagens (#445 PR 2): desligada uma, a Ordem, o "Depende de" ou um riscado passavam.
  { alvo: ".agent/scripts/lib/backlog-regras.mjs", suite: ".agent/scripts/tests/test-backlog-regras.mjs", sinal: /(?<![\w.$])problemas\.push\(/, neutro: "(() => {})(" },
  {
    // Este ficheiro. Estava isento por omissao — e reprova quem nao tem suite, o que fazia
    // dele o unico verificador sem medida no repo. Muta uma COPIA, logo varrer-se a si
    // proprio e seguro: a instancia em execucao nunca e tocada.
    alvo: ".agent/scripts/mutation-sweep.mjs",
    suite: ".agent/scripts/tests/test-mutation-sweep.mjs",
    // Nao usa `warn()`: acumula em `falhou` e reprova no `process.exit(falhou ? 1 : 0)`.
    // O lookbehind `(?<=^\s*)` nao e cosmetico: exige que a atribuicao seja o INICIO da
    // instrucao. Sem ele o padrao casava com esta propria linha de declaracao (e com
    // qualquer comentario que a citasse) — linhas que nao sao sitios de reprovacao e que
    // apareceriam para sempre como "nao cobertas".
    sinal: /(?<=^\s*)falhou = true;/,
    neutro: "falhou = falhou;",
  },
  // O `--skips` com o neutro de uma chamada e cada alvo uma vez (#630): cada neutro devolve o motor de antes.
  { alvo: ".agent/scripts/mutation-sweep.mjs", suite: ".agent/scripts/tests/test-mutation-sweep.mjs", sinal: /(?<=const neutro = )modoSkips \? NEUTRO_SKIPS : /, neutro: "" },
  { alvo: ".agent/scripts/mutation-sweep.mjs", suite: ".agent/scripts/tests/test-mutation-sweep.mjs", sinal: /if \(modoSkips && jaNoSkips/, neutro: "if (false && jaNoSkips" },
];

// Os pares dos guards PROPRIOS do projeto vivem na config, que o `/upgrade` nunca substitui. Este
// ficheiro e do template e o upgrade substitui-o: os pares escritos aqui por um derivado perdiam-se,
// e a descoberta reprovava os modulos dele com `SEM PAR` (ronda 7, R7-A, #176).
export const PARES = [...PARES_DO_TEMPLATE, ...PARES_DO_PROJETO];
