/**
 * Copias de trabalho em `tmpdir` que nao sobrevivem ao dono — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE: os verificadores que copiam o repo (`mutation-sweep`, os dois simuladores)
 * deixam a copia para tras quando a corrida e interrompida. Nao e descuido: o cabecalho do
 * `mutation-sweep.mjs` ja explica que **"um handler nao apanha `SIGKILL` nem a morte do grupo
 * de processos"**, e foi por isso que a mutacao passou a acontecer numa copia — para uma morte
 * brutal nao poder sujar o repo. A contrapartida ficou por fazer: a copia fica la.
 *
 * Medido: `tmpdir` a **2,6 GB** depois de duas corridas interrompidas, e 1580 pastas ao todo.
 * O custo nao e so disco — uma acumulacao destas ja inflou uma medicao de tempo em **3x**,
 * porque o indexador do SO percorre tudo o que la esta.
 *
 * DESENHO: limpar no ARRANQUE, e nao a saida. E a unica altura que sobrevive a um `SIGKILL`:
 * a corrida seguinte varre o que a anterior deixou. Handlers de `exit`/`SIGINT` continuam a
 * fazer sentido para o caso normal, e nao sao substituidos — sao complementados.
 *
 * O QUE NAO SE PODE FAZER, e e o que torna isto menos trivial do que parece: apagar a cego.
 * **Duas corridas em paralelo aconteceram** (duas sessoes do agente, o mesmo comando, o mesmo
 * projeto, cada uma com a sua copia de 33 MB). Uma limpeza cega apagava a copia de trabalho de
 * uma corrida VIVA — deixava de ser limpeza e passava a ser uma forma nova de partir coisas, e
 * das piores: o sintoma apareceria como um ficheiro em falta a meio de uma medicao, longe da
 * causa.
 *
 * Por isso cada copia guarda o PID de quem a criou, e so se apaga o que ja nao tem dono.
 */

import { mkdtempSync, readdirSync, rmSync, statSync, cpSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

/** O dono vai no NOME da pasta (`prefixo-<pid>-XXXXXX`), e nao num ficheiro la dentro.
 *
 *  A primeira versao escrevia um `.dono-pid` **dentro** da copia. Parecia inofensivo e nao era:
 *  tudo o que inspecciona a copia passou a ver um ficheiro a mais. O simulador deteta "o archive
 *  saiu vazio" com `readdirSync(dir).length === 0`, e essa condicao deixou de poder acontecer —
 *  um caminho de recusa desligado em silencio, que so apareceu porque tres suites ficaram
 *  vermelhas. Uma marca de gestao nao pertence ao que esta a ser medido.
 *
 *  No nome nao ha ficheiro nenhum a acrescentar, e o `mkdtemp` continua a garantir a unicidade. */
const DONO = /^(\d+)-/;

/** Quanto tempo uma copia SEM dono legivel no nome tem de ter para ser considerada abandonada.
 *  Existe para as copias deixadas por versoes anteriores a este modulo, cujo nome nao traz pid.
 *  Apagar uma copia sem dono **de imediato** fechava essa porta em cima de quem esta a nascer. */
const IDADE_SEM_DONO_MS = 60 * 60 * 1000;

/** O processo `pid` ainda existe?
 *
 *  `process.kill(pid, 0)` nao envia sinal nenhum: so pergunta. Lanca `ESRCH` quando nao ha
 *  processo — e `EPERM` quando existe mas nao e nosso, que para esta decisao conta como VIVO.
 *  Tratar `EPERM` como morto era apagar a copia de uma corrida de outro utilizador. */
export function processoVivo(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}

/**
 * Cria uma copia de trabalho e declara-lhe o dono.
 *
 * @param {string} prefixo o prefixo do `mkdtemp` (ex: `"mutation-sweep-"`)
 * @returns {string} o caminho da copia
 */
export function criaTmp(prefixo) {
  // A copia sai EXACTAMENTE como sairia sem este modulo: nada e escrito la dentro.
  return mkdtempSync(join(tmpdir(), `${prefixo}${process.pid}-`));
}

/** Uma copia do repo onde a mutacao acontece, sem `.git` (grande e irrelevante), `node_modules`
 *  e `.next`. Saiu do `mutation-sweep.mjs` quando ele chegou as 500 linhas (#308), e do
 *  `lib/varredura-paralela.mjs` pela mesma razao (#674; ele reexporta-a); quem limpa as
 *  copias de corridas interrompidas, e o diz, continua a ser o `mutation-sweep.mjs`.
 * @param {string} raiz o repo real
 * @returns {string} a pasta da copia */
export function copiaDoRepo(raiz) {
  const dir = criaTmp("mutation-sweep-");
  const excluir = new Set([".git", "node_modules", ".next", ".DS_Store"]);
  for (const entrada of readdirSync(raiz)) {
    if (!excluir.has(entrada)) cpSync(join(raiz, entrada), join(dir, entrada), { recursive: true });
  }
  return dir;
}

/** Os prefixos que as SUITES usam para as suas fixtures.
 *
 *  PORQUE EXISTE: as fixtures de teste nao sao residuais — as 1580 pastas que ocuparam **2,5 GB**
 *  eram `sim-up-root`/`sim-up-cons` do `cenario()`, e nao copias de scripts. No caminho normal as
 *  suites limpam-nas; ficam quando uma corrida e interrompida, e a varredura de mutacao corre as
 *  suites dezenas de vezes, o que multiplica qualquer interrupcao.
 *
 *  PORQUE UMA LISTA, e nao uma chamada em cada suite: eram catorze sitios a lembrar-se, e um
 *  sitio que se esqueca nao da sinal nenhum. Uma lista a mao seria o `TP8` — por isso o
 *  `test-tmp-limpo.mjs` varre `tests/` em disco e REPROVA se aparecer um prefixo que nao esteja
 *  aqui. A lista e mantida a mao; a divergencia e que nao passa. */
export const PREFIXOS_DE_TESTE = [
  "sweep-test-",
  "pares-test-",
  "bundle-test-",
  "surface-test-",
  "morto-test-",
  "sim-up-",
  "guard-test-",
  "guard-synth-",
  "commit-msg-test-",
  // Do `escreveNoIsco` (`tests/harness/git-isolado.mjs`, #715): o repo isco que uma fixture git nao pode tocar.
  "isco-git-",
  // Do `tests-varredura-shards.mjs` (#308): o portao pela linha de comando le relatorios de uma pasta.
  "shards-test-",
  // Do `tests-portao-ci.mjs` (#347, PR B): o shell do portao `Guard Tests` corre num repo git descartavel.
  "portao-ci-test-",
  // Do `tests-plano-ci.mjs` (#347, C1): a CLI do plano sobre um ficheiro de caminhos.
  "plano-ci-test-",
  // Do `tests-portao-sombra.mjs` (#347, C1): o shell do portao num repo de fixture com base e HEAD.
  "portao-sombra-test-",
  // Do `tests-plano-passo.mjs` (#347, C2): o passo do plano num repo de fixture com base e HEAD.
  "plano-passo-test-",
  // Do `tests-eh-main.mjs` (#373): as CLIs corridas atras de um symlink que o teste cria.
  "eh-main-test-",
  // Do `tests-regex-runner.mjs` (#374a): o `ci.yml` de fixture que o `repetidosPorJob` le.
  "regex-runner-test-",
  // Do `tests-nomes-proibidos.mjs` (#375): a lista de nomes, e o repo onde ela nao pode estar.
  "nomes-proibidos-test-",
  // Do `test-backlog-board-cli.mjs` (#446): o CLI da vista e o `--vigiar`, num repo git descartavel.
  "board-test-",
  // Do `test-check-machine.mjs` (#698): o `ps` falso, a copia mutada e o projeto do `npm test`.
  "check-machine-test-",
  // Dos `tests-trava*.mjs` (#648): a caixa de cada prova (a pasta da trava, o TMPDIR e o HOME).
  "trava-test-",
  "exemplo-playwright-test-",
  // Do `tests-bateria-paralela.mjs` (#720): a copia falsa da bateria dos simuladores.
  "bateria-test-",
  // Do `test-textos-publicos.mjs` (#375): a lista, e o repo onde ela nao pode estar.
  "textos-publicos-test-",
  // Do `tests-textos-publicos.mjs` dos hooks (#375b) e dos `tests-textos-publicos-*.mjs` (#580, #565): o cwd do payload,
  // a lista, e a copia do hook sem a lib.
  "textos-hook-test-",
  // Do `tests-fronteira-chavetas.mjs` (#656): a caixa onde o bash corre as formas com chavetas, para provar que escrevem.
  "chavetas-test-",
  // Do `tests-fronteira-pwd.mjs` (#669): a caixa (um repo git, para o `rev-parse`) onde o bash corre as formas com a raiz.
  "pwd669-test-",
  // Do `tests-copia-raiz.mjs` (#705): a caixa onde o bash copia uma arvore para a raiz, para provar que reescreve.
  "copia705-test-",
  // Do `tests-checkout-raiz.mjs` (#711): o repo git onde o `checkout`/`restore` da raiz reescreve a fronteira.
  "checkout711-test-",
  // Do `tests-donos-medidos.mjs` (#553): as duas copias falsas e a suite que diz o TMPDIR de cada worker.
  "donos-corredor-",
  // Do `tests-suites-em-paralelo.mjs` (#337): as suites falsas e o registo partilhado. A simulacao de
  // derivado disse-o primeiro, outra vez — ela corre todas as suites, e eu tinha corrido so as minhas.
  "paralelo-test-",
  // Da suite do `lib/derivado-maduro.mjs`, que saiu do simulador quando ele bateu nas 500
  // linhas. Entrou aqui porque o teste desta lista o exigiu — e foi a **simulacao de derivado**
  // a dize-lo primeiro, por correr todas as suites: eu tinha criado a fixture e nao corrido
  // esta. Composto como os irmaos, nunca uma palavra solta.
  "derivado-maduro-teste-",
  // `registo-test-` e nao `registo-`: a limpeza apaga pastas, e um prefixo que e uma PALAVRA
  // comum podia casar o que outra ferramenta escreveu em `tmpdir`. Os irmaos todos sao
  // compostos (`guard-test-`, `sweep-test-`); este era o unico elo fraco.
  "registo-test-",
  // Os DOIS da suite dos hooks (`.claude/hooks/tests/`). Faltavam desde sempre, e nao por
  // descuido de quem escreveu a lista: o teste que existe para ela nao envelhecer so varria
  // `.agent/scripts/tests/`, logo nunca viu esta pasta. Encontrados quando ele passou a varrer
  // as duas — e a prova estava em disco, uma `hook-test-*` de tres dias que ninguem limpava.
  //
  // `naorepo-` e composto e nao ambiguo: as fixtures que montam uma pasta que NAO e um repo git.
  "hook-test-",
  // A suite do criador de Releases (`test-release-da-tag.mjs`, #277).
  "release-test-",
  "naorepo-",
  // O repo com o `.git/HEAD` num FIFO (#227): o `git` que o le pendura, e e o que o teste mede.
  "hook-fifo-",
  // Os hooks falsos do hook com PRAZO (#650: `tests-hook-com-prazo.mjs`).
  "hook-com-prazo-",
  // Do `tests-referencias-workflow.mjs` (#529): o projeto falso que o `check-referencias-workflow` le,
  // e do `tests-prompt-fase0.mjs` dos hooks (#529): a raiz com e sem `grill.md`.
  "refs-wf-",
  "hook-fase0-",
  // Do `tests-check-e2e-config.mjs` (#745): o projeto falso com o config do Playwright que o script le.
  "e2e-cfg-",
  // Do `tests-check-e2e-projeto.mjs` (#745, 745b): o projeto falso com o config, o `package.json` e o `e2e.yml`.
  "e2e-prj-",
  // O projeto com `.claude/agents/` do `guard-subagent-bash` (S-01 do #195).
  "hook-ambito-",
  // As configs da leitura dos branches protegidos (#257).
  "hook-protegidos-",
  // Os repos com o `session-context` copiado e um hook vazio (a rede de arranque, #589).
  "hook-vazio-",
  // A HOME de fixture do guard dos branches, com um clone no protegido e outro numa feature (#680).
  "home680-test-",
  // Da suite do MODO FAIL-FAST, que monta uma suite falsa em tmpdir para medir a saida
  // antecipada. Entrou aqui pela mesma razao que o `derivado-maduro-teste-` acima, e pela mesma
  // ordem de acontecimentos: eu criei a fixture, nao corri esta suite, e foi a **simulacao de
  // derivado** a dize-lo — por correr todas. A licao ja estava escrita seis linhas acima, e
  // mesmo assim voltou a morder; e o que esta lista custa por ser mantida a mao (`TP8`).
  //
  // Composto, como os irmaos: `fail-fast-` sozinho ainda e generico para uma pasta em `tmpdir`.
  "fail-fast-test-",
  // Do `test-ci-exemplo.mjs` (#429): o passo `scope` do exemplo de CI corre num repo git de fixture.
  "ci-exemplo-test-",
  // Do `test-minutos-ci.mjs` (#429): o `gh` falso e as paginas de JSON que ele serve.
  "minutos-ci-test-",
  // Do `test-modo-upgrade.mjs` (#429): o template e o projeto de fixture onde o §4 do `upgrade.md` corre.
  "modo-upgrade-test-",
  // Do `tests-fronteira-parcial.mjs` (#723): o template v1 < v2 < v3 onde o §1 parcial corre.
  "fronteira-parcial-test-",
  "backlog-test-",
  "t-limpo-",
  "sim-test-",
  "fuga-2b-",
  // A suite da adocao num projeto existente (#288).
  "adotar-test-",
  // O caso da pasta ilegivel do Guard 23 (#595): corre fora da sandbox, para repor a permissao antes de a apagar.
  "g23-",
];

/**
 * Apaga as copias de `prefixo` que ja nao tem dono vivo. Corre-se no ARRANQUE.
 *
 * Nunca lanca: uma limpeza que rebente impede a corrida que ela devia servir, e o objectivo
 * dela e o disco, nao o veredicto. Quem chama fica a saber quantas apagou.
 *
 * @returns {number} quantas copias foram removidas
 */
export function limpaTmpsAntigos(prefixo, base = tmpdir()) {
  let apagadas = 0;
  let entradas;
  try {
    entradas = readdirSync(base);
  } catch {
    return 0;
  }
  for (const nome of entradas) {
    if (!nome.startsWith(prefixo)) continue;
    const dir = join(base, nome);
    try {
      if (!statSync(dir).isDirectory()) continue;
      const marca = DONO.exec(nome.slice(prefixo.length));
      if (marca === null) {
        // Sem dono legivel no nome: so a partir de uma idade. E residuo de uma versao anterior.
        if (Date.now() - statSync(dir).mtimeMs < IDADE_SEM_DONO_MS) continue;
      } else if (processoVivo(Number(marca[1]))) {
        continue; // tem dono e o dono esta vivo — e uma corrida a decorrer
      }
      rmSync(dir, { recursive: true, force: true });
      apagadas++;
    } catch {
      /* melhor esforco: uma copia que nao se consegue ler ou apagar nao trava a corrida */
    }
  }
  return apagadas;
}

/**
 * Varre as fixtures de teste abandonadas. Chamada pelos scripts no arranque: sao eles que
 * correm com frequencia, e a varredura de mutacao corre as suites dezenas de vezes.
 *
 * As fixtures de teste nao levam o PID no nome (nao passam pelo `criaTmp`), logo caem todas no
 * ramo da IDADE — o que e o comportamento certo: uma fixture com mais de uma hora nao pertence
 * a nenhuma corrida a decorrer, e uma recente pode pertencer a uma suite que esta a correr ao
 * lado. Apagar por PID exigia mudar catorze sitios; apagar por idade nao exige nenhum.
 *
 * @returns {number} quantas foram removidas
 */
export function limpaFixturesDeTeste(base = tmpdir()) {
  let n = 0;
  for (const p of PREFIXOS_DE_TESTE) n += limpaTmpsAntigos(p, base);
  return n;
}
