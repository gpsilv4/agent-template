/**
 * O motor de medicao da varredura de mutacao — {{PROJECT_NAME}}
 *
 * Extraido do `mutation-sweep.mjs` quando este passou as 500 linhas (Guard 17). A fronteira nao e
 * so de tamanho, e a mesma do `lib/upgrade-mecanico.mjs`: **este modulo MEDE, quem o chama JULGA
 * e REPORTA**. Ele nao sabe o que e um veredicto e nao decide exit codes — devolve numeros. So
 * imprime o que nao cabe nos numeros: a ordem dependente, o veredicto que a ordem mudou, o
 * timeout e o rebentamento. Assim pode ser exercitado sem montar uma varredura inteira.
 *
 * PORQUE E PARALELO, e o que isso nao muda: os sitios sao embaracosamente independentes — cada um
 * e "desliga esta linha, corre esta suite, ve se fica vermelha". Corriam em serie por nenhuma
 * razao. Cada medicao continua a lancar um `node` real e a ler um exit code real do sistema;
 * **nenhuma assercao enfraquece**. O que se paralelizou foi a espera.
 *
 * PORQUE UMA COPIA POR WORKER — e esta e a linha que tem de existir ANTES do paralelismo, nao
 * depois: dois workers a mutarem ficheiros DIFERENTES da mesma arvore pisam-se entre a escrita e
 * a leitura. Foi medido num prototipo com 17 sitios e 8 workers: **11 alvos contaminados e 2
 * veredictos errados**, todos falsos `INCOMPLETA` — ou seja, a acusar cobertura que existe. Com
 * uma copia por worker: zero contaminacoes, e output byte-a-byte igual ao sequencial em 6
 * corridas repetidas.
 *
 * O custo dessa correccao: o repo sao ~1 MB e uma copia demora 0,06s. A copia unica nunca foi
 * optimizacao — era 0,03% do tempo de corrida, e pagava-se em correccao do resultado. Um vermelho
 * que nao e real ensina a re-correr em vez de investigar, e ai a rede deixou de valer.
 *
 * O QUE MANTEM O RESULTADO DETERMINISTICO: os sitios sao enumerados **antes** de haver
 * concorrencia, e cada resultado e indexado por `(alvo, linha)`. A ordem por que os workers
 * acabam nunca entra no que se devolve.
 *
 * A INVARIANTE DE QUE ISTO DEPENDE — que as suites sao isoladas umas das outras (tmpdir proprio,
 * sem portas, sem escrita em `process.env`) — era verdade por acidente e nada a verificava. Passou
 * a ser o **Guard 19** (`guards/isolamento.mjs`).
 */

import { writeFileSync, readFileSync, readdirSync } from "fs";
export { copiaDoRepo } from "./tmp-limpo.mjs"; // vivia aqui; saiu pelas 500 linhas (#674), e quem a importa daqui nao muda
// A corrida de UMA suite vivia aqui; saiu pelas 500 linhas (#719), e quem a importa daqui nao muda.
import { FATOR_TIMEOUT, PISO_TIMEOUT_MS, TETO_BASELINE_MS, FAIL_FAST_ENV, corredorPorWorker } from "./varredura-corrida.mjs";
export { FATOR_TIMEOUT, PISO_TIMEOUT_MS, FAIL_FAST_ENV, corredorPorWorker } from "./varredura-corrida.mjs";
import { availableParallelism, loadavg } from "os";
import { join, dirname, basename } from "path";
import { ORDENA_POR_ALVO, MEDIDAS, ENV_ALVO, ENV_DONOS, ENV_SO_DONO, MARCA_FIM_DO_DONO, EH_MODULO_DE_TESTE, donoDe } from "./ordem-por-alvo.mjs";
import { filtraConjunto, causaDoPrefixo } from "./donos-medidos.mjs";
import { causaDoRebentamento } from "./causa-rebentou.mjs";

/** Quantos processos em paralelo, a partir do que o utilizador pediu.
 *
 *  Medido neste repo: a curva satura a ~3,9x, e o gargalo **e CPU** — a 8 workers a varredura
 *  consome 743% (0,93 por worker, sem espera ociosa). Acima de 8 paga-se contencao por ~7% de
 *  ganho. A medicao, e a frase anterior que a contradizia: `scripts-guide-why.md`.
 *
 *  `1` devolve o comportamento sequencial por inteiro, e existe para quem precise de comparar um
 *  resultado sem mudar mais nada.
 *
 *  NUMA MAQUINA PESSOAL deixa um core livre (#327): a formula antiga ocupava todos ate 8, e com os
 *  processos que cada worker lanca (`node`, `git`) uma maquina de 8 cores ou menos ficava sem folga
 *  nenhuma durante 7-15 min — visto num M1 Pro (8+2 cores) a 8 workers. No CI (`CI=true`, maquina
 *  dedicada) usa todos. `SWEEP_WORKERS` fixa a preferencia uma vez; `--workers` ganha a tudo.
 *  `availableParallelism()` e nao `cpus().length`: conta o que o sistema diz que o processo pode
 *  usar (a afinidade de CPU), e nao a maquina inteira. A prioridade e por VALIDADE (leitor do #327):
 *  um `--workers=` vazio ou mal escrito nao apaga o `SWEEP_WORKERS`.
 * @param {string|undefined} pedido o valor de `--workers=`
 * @param {{env?: Record<string, string|undefined>, nucleos?: number, livres?: () => number}} [o] para os testes; `livres`, os
 *  nucleos livres medidos (#652), so se chama numa maquina pessoal sem valor explicito
 * @returns {number} */
export function quantosWorkers(pedido, { env = process.env, nucleos = availableParallelism(), livres = () => Infinity } = {}) {
  const valido = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
  const n = valido(pedido) ?? valido(env.SWEEP_WORKERS);
  if (n !== null) return Math.max(1, Math.min(8, n));
  const teto = Math.max(1, Math.min(8, nucleos));
  // #652: numa maquina pessoal, tambem nunca acima dos nucleos LIVRES (`nucleosLivres`, em `lib/suites-em-paralelo.mjs`): com
  // outro projeto a varrer, este usa menos. O valor de hoje e o teto — com a maquina livre, nada muda.
  return env.CI === "true" ? teto : Math.max(1, Math.min(teto - 1, livres()));
}

/** A PROVA de que a suite ficou vermelha porque um TESTE apanhou a mutacao, e nao porque
 *  rebentou. As treze suites deste repo imprimem a mesma forma — medido, nao assumido. */
export const PROVA_DE_FALHA = /^\s*FAIL\s/m; // exportado (#650): o teste do hook com prazo prova que NAO a casa

/** O veredicto de UMA corrida mutada, para comparar a ordem nova com a normal (#156; exportado para o P9 do
 *  `gravar-donos.mjs`, #553). */
export const veredicto = (r) => (r.timeout ? "timeout" : r.ok ? "verde" : PROVA_DE_FALHA.test(r.out) ? "coberto" : "rebentou");

/** N tarefas de cada vez, cada worker com um indice FIXO — e o indice e que lhe da a copia.
 *  Sem indice fixo, duas tarefas concorrentes podiam cair na mesma arvore, que e precisamente a
 *  contaminacao que este desenho existe para evitar. */
export async function emParalelo(lista, n, fn) {
  let proximo = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, lista.length) }, async (_, w) => {
      for (let k = proximo++; k < lista.length; k = proximo++) await fn(lista[k], w);
    })
  );
}

/** A linha `i` do alvo com o sinal trocado pelo neutro. Pelo INDICE achado na linha sem strings, e nao por
 *  `replace` sobre a original: assim a substituicao acerta sempre na chamada e nunca num literal de texto. */
export function mutaLinha(m, i) {
  const match = m.visiveis[i].match(m.sinal);
  const mut = [...m.linhas];
  mut[i] = m.linhas[i].slice(0, match.index) + m.neutro + m.linhas[i].slice(match.index + match[0].length);
  return mut.join("\n");
}

/**
 * Mede a cobertura de mutacao dos alvos de `medir`.
 *
 * @param medir   alvos ja resolvidos: `{ alvo, suite, src, linhas, visiveis, sitios, sinal, neutro }`.
 *                Tudo o que se decide SEM correr nada (alvo ausente, sinal errado, sem suite,
 *                linha ambigua) ja foi decidido por quem chama — aqui so entra o que e para medir.
 * @param copias  uma copia do repo por worker. `copias.length` **e** o grau de paralelismo.
 * @param donos   os conjuntos medidos (#553), `donos[suite][alvo]`, ja lidos por quem chama (`lib/donos-medidos.mjs`).
 * @returns {Promise<{baselinesVermelhas: Array<{suite, falhas: string[]}>, ordemDependente: string[],
 *          msBaselines: number,
 *          resultados: Array<{alvo, suite, total, ms, corridas, naoCobertos, ordemLigada, confirmacoes, divergencias}>}>}
 *          `resultados` vem na ordem de `medir` — nunca na ordem por que os workers acabaram.
 */
export async function medeCobertura({ medir, copias, pisoMs = PISO_TIMEOUT_MS, donos = {} }) {
  const workers = copias.length;
  const { corre, limpa } = corredorPorWorker(copias);

  // --- 1. Baselines, uma por SUITE -------------------------------------------
  // A baseline e a mesma medicao para todos os alvos que partilham a suite, e corria uma vez por
  // ALVO: no repo real sao 28 alvos para 10 suites distintas — **18 corridas a medir o que ja
  // tinha sido medido**, das quais 10 do `test-guards.mjs` (~28s cada), perto de cinco minutos.
  //
  // Vem antes da fila: um alvo cuja suite ja esta vermelha nao se mede de todo, e sabe-lo primeiro
  // evita gastar workers a produzir vermelhos que nao significam nada.
  const suites = [...new Set(medir.map((m) => m.suite))];
  const baseline = new Map();
  await emParalelo(suites, workers, async (suite, w) => {
    // GUARDA-SE O `{ok, out}` INTEIRO, e nao so o `.ok`. O `passa()` (`varredura-corrida.mjs`) devolve o texto da corrida
    // desde o #114, e este `.ok` deitava-o fora AQUI — quando chegava ao reporte ja so havia
    // nomes de suite, e a mensagem `BASELINE VERMELHA` so podia dizer que algo falhou, nunca o
    // que. A unica accao disponivel perante ela era RECORRER, que e o habito que um falso
    // vermelho num portao ensina.
    baseline.set(suite, await corre(w, join(copias[w], suite)));
  });

  // Leva a RAZAO consigo, ja extraida. A extraccao vive aqui e nao em quem reporta porque e
  // MEDICAO — ler o output e dele tirar as linhas que interessam. O cabecalho do `mede()` no
  // `mutation-sweep.mjs` diz onde fica a fronteira: a medicao em `lib/`, a decisao sobre o que
  // cada numero significa la, que e onde vive o exit code. Deixar o filtro la passava o ficheiro
  // das 500 linhas do Guard 17, e teria sido a razao errada para o dividir.
  //
  // O TECTO DE CINCO e deliberado: uma suite vermelha pode ter dezenas de falhas, e despejar
  // todas afoga o resto do relatorio. Cinco chegam para reconhecer a causa; quem quiser o resto
  // corre a suite.
  const baselinesVermelhas = suites
    .filter((s) => !baseline.get(s).ok)
    .map((suite) => ({
      suite,
      falhas: baseline.get(suite).timeout
        ? [`nao terminou em ${TETO_BASELINE_MS / 60_000} min — a suite pendura sem mutacao nenhuma`]
        : (baseline.get(suite).out ?? "").split("\n").filter((l) => PROVA_DE_FALHA.test(l)).slice(0, 5).map((l) => l.trim()),
    }));
  const medidos = medir.filter((m) => baseline.get(m.suite).ok);
  const limiteDe = (m) => Math.max(pisoMs, FATOR_TIMEOUT * baseline.get(m.suite).ms);

  // --- 1b. Ordem por alvo: a PROVA DO PREFIXO (#156) ---------------------------
  // Para os alvos cuja suite honra a ordem (`ORDENA_POR_ALVO`) e que tem dono, o dono corre
  // primeiro nos mutantes. Antes disso prova-se que ele fica VERDE a correr primeiro e sozinho,
  // sem mutacao — senao um vermelho do dono podia vir de faltar preparacao e nao da mutacao, e
  // seria cobertura que nao existe.
  //
  // O dono e calculado SEM correr nada: os modulos da pasta da suite, filtrados pelo
  // `entryPoint` lido como TEXTO. Importa-los correria o topo do harness (guards, `process.exit`).
  // Se esta leitura divergir da do registo, a marca nao aparece e o alvo cai em ORDEM DEPENDENTE:
  // a falha e para o lado fechado.
  const modulosDe = new Map();
  const donoDoAlvo = (m) => {
    const suite = basename(m.suite);
    if (!ORDENA_POR_ALVO.includes(suite)) return null;
    if (!modulosDe.has(suite)) {
      const pasta = join(copias[0], dirname(m.suite));
      const declara = (n) => {
        try {
          return readFileSync(join(pasta, n), "utf8").match(/export const entryPoint = ["\x27`]([^"\x27`]+)/)?.[1];
        } catch {
          return undefined; // ilegivel: nao e dono — o lado lento
        }
      };
      // Sem o `fatal` do registo: uma pasta ilegivel aqui so significa "sem dono" — ordem normal,
      // o lado lento e nunca o errado.
      let nomes = [];
      try {
        nomes = readdirSync(pasta, { withFileTypes: true }).filter((e) => e.isFile() && EH_MODULO_DE_TESTE.test(e.name)).map((e) => e.name).sort();
      } catch {
        nomes = [];
      }
      modulosDe.set(suite, nomes.filter((n) => declara(n) === suite));
    }
    // Numa suite MEDIDA (#553), o conjunto gravado, filtrado pelos modulos que existem — ou nada (a ordem normal):
    // a convencao fica desligada la. O registo aplica a MESMA regra (`filtraConjunto`) a lista que recebe.
    if (MEDIDAS.includes(suite)) return filtraConjunto(donos[suite]?.[m.alvo], modulosDe.get(suite))?.join(",") ?? null;
    return donoDe(m.alvo, modulosDe.get(suite));
  };
  /** O que a corrida ordenada leva: o alvo, e numa suite medida o conjunto. */
  const ordemDe = (m) => ({ [ENV_ALVO]: m.alvo, ...(MEDIDAS.includes(basename(m.suite)) ? { [ENV_DONOS]: donoDoAlvo(m) } : {}) });
  // Uma prova por (suite, alvo), nao por entrada de `PARES`: a corrida e a mesma (`ordemDe` so le os dois), e repetida
  // pagava-se 11x no `lib/fronteira.mjs` e 32x no `lib/invocacoes-git.mjs` — +44% e +17% de CPU (P8 do #553, 4 dez).
  const comDono = medidos.filter((m, k) => donoDoAlvo(m) && medidos.findIndex((o) => o.suite === m.suite && o.alvo === m.alvo) === k);
  const ligada = new Set();
  const ordemDependente = [];
  // O CUSTO de cada alvo (#308): a soma das corridas que ele pediu — prova do prefixo, mutantes e
  // confirmacoes. Soma e nao relogio: com varios workers, o relogio de um alvo sobrepoe-se ao dos
  // outros e nao diz o que ele custa. Por ENTRADA e nao pelo nome: o mesmo alvo pode vir duas vezes
  // em `PARES` (o `check-test-surface.mjs`, com sinais diferentes), e pelo nome fundiam-se.
  // E CONTA-as no mesmo passo: um tempo esquecido tira tambem uma corrida, e a contagem testa-se.
  const custo = new Map(medidos.map((m) => [m, { ms: 0, corridas: 0 }]));
  const soma = (m, r) => {
    custo.get(m).ms += r.ms;
    custo.get(m).corridas++;
  };
  const prova = (m, w) => corre(w, join(copias[w], m.suite), { ...FAIL_FAST_ENV, ...ordemDe(m), [ENV_SO_DONO]: "1" }, limiteDe(m));
  const reprovadas = [];
  await emParalelo(comDono, workers, async (m, w) => {
    const r = await prova(m, w);
    soma(m, r);
    if (r.ok && r.out.includes(MARCA_FIM_DO_DONO)) return void ligada.add(m.alvo);
    reprovadas.push(m);
  });
  // Uma reprovada repete-se UMA vez, sozinha (os workers parados): com 6 a correr a suite dos hooks, os prazos de 2-5 s
  // ao `git` disparam sem defeito (#674), e o alvo perdia o ganho em silencio (M2 do leitor 2 do #553). Reprova se repetir:
  // um dono que nao fica verde sozinho e um defeito de isolamento real; o veredicto continua certo (mede-se na ordem
  // normal). As causas dizem-se em separado: "verde mas sem marca" e o motor e o registo a discordarem de quem e o dono.
  for (const m of reprovadas) {
    const r = await prova(m, 0);
    soma(m, r);
    if (r.ok && r.out.includes(MARCA_FIM_DO_DONO)) { ligada.add(m.alvo); continue; }
    const porque = r.timeout ? "nao terminou (timeout)" : r.ok ? "ficou verde mas sem a marca — o registo nao o reconheceu como dono" : "nao fica verde a correr primeiro e sozinho";
    console.log(`  ORDEM DEPENDENTE  ${m.alvo}: o dono (${donoDoAlvo(m)}) ${porque}, tambem repetida sozinha — ${causaDoPrefixo(r, limiteDe(m))}; carga ${loadavg()[0].toFixed(1)} em ${availableParallelism()} nucleos`);
    ordemDependente.push(m.alvo);
  }

  // --- 2. A fila de (alvo, sitio) --------------------------------------------
  // Por ITEM e nao por alvo: por alvo, o maior sozinho (`guards/settings.mjs`, 22 sitios) fixava um
  // tecto de ~11 minutos que nenhum outro worker podia ajudar a baixar.
  const itens = medidos.flatMap((m, t) => m.sitios.map((i) => ({ t, i })));
  const naoCobertos = medidos.map(() => []);
  const confirmacoes = medidos.map(() => 0);
  const divergencias = medidos.map(() => 0);

  /** Mede o sitio `i` do alvo `t` no worker `w` (com a confirmacao na ordem normal, se for preciso) e repoe a copia. */
  const medeItem = async ({ t, i }, w) => {
    const m = medidos[t];
    const alvoCopia = join(copias[w], m.alvo);
    writeFileSync(alvoCopia, mutaLinha(m, i));
    const limite = limiteDe(m);
    const suite = join(copias[w], m.suite);
    let r;
    if (ligada.has(m.alvo)) {
      r = await corre(w, suite, { ...FAIL_FAST_ENV, ...ordemDe(m) }, limite);
      soma(m, r);
      // So conta SEM confirmacao um `FAIL` do DONO: o fail-fast sai no primeiro `FAIL`, antes de a
      // marca ser impressa, logo "FAIL e marca ausente" = apanhado dentro do dono, sobre um
      // prefixo provado verde. QUALQUER outra coisa (FAIL de fora, verde, rebentou, timeout)
      // repete-se na ordem normal, e vale essa: nenhum veredicto da ordem nova fica por medir.
      const doDono = !r.ok && !r.timeout && PROVA_DE_FALHA.test(r.out) && !r.out.includes(MARCA_FIM_DO_DONO);
      if (!doDono) {
        const normal = await corre(w, suite, FAIL_FAST_ENV, limite);
        soma(m, normal);
        confirmacoes[t]++;
        if (veredicto(normal) !== veredicto(r)) {
          console.log(`  ORDEM MUDOU O VEREDICTO  ${m.alvo}:${i + 1} — vale o da ordem normal (${veredicto(normal)}, nao ${veredicto(r)})`);
          divergencias[t]++;
        }
        r = normal;
      }
    } else {
      r = await corre(w, suite, FAIL_FAST_ENV, limite);
      soma(m, r);
    }
    // Repor ANTES do item seguinte (e DEPOIS da confirmacao, que ve a mesma mutacao): uma copia suja envenenava-o.
    writeFileSync(alvoCopia, m.src);
    return r;
  };
  const regista = ({ t, i }, r) => {
    const m = medidos[t];
    const entrada = { ln: i + 1, txt: m.linhas[i].trim().slice(0, 90) };
    if (r.timeout) {
      // Impresso NO MOMENTO e nao so no fim: se o job morrer a seguir no tecto, a linha ja esta no log.
      console.log(`  TIMEOUT  ${m.alvo}:${i + 1} a suite nao terminou em ${Math.round(limiteDe(m) / 1000)}s — nao medido`);
      naoCobertos[t].push({ ...entrada, motivo: "timeout" });
    } else if (r.ok) naoCobertos[t].push(entrada);
    else if (!PROVA_DE_FALHA.test(r.out)) {
      // Vermelha SEM um `FAIL`: nenhum teste apanhou nada. Conta-la como cobertura e o defeito que o `pares.mjs` documenta.
      console.log(`  REBENTOU  ${m.alvo}:${i + 1} saiu != 0 sem nenhum FAIL, tambem repetido sozinho — nao e cobertura (${causaDoRebentamento(r)})`);
      naoCobertos[t].push({ ...entrada, motivo: "rebentou" });
    }
  };
  const aRepetir = [];
  await emParalelo(itens, workers, async (it, w) => {
    const r = await medeItem(it, w);
    if (veredicto(r) !== "rebentou") return regista(it, r);
    console.log(`  A REPETIR  ${medidos[it.t].alvo}:${it.i + 1} rebentou com os workers todos (${causaDoRebentamento(r)}); repete-se sozinho no fim`);
    aRepetir.push(it); // impresso JA (como o TIMEOUT): se o job morrer no tecto antes da repeticao, o sitio esta no log
  });
  // Um REBENTOU repete-se UMA vez, sozinho (os workers parados), e vale a 2.a corrida (#674): com 6 workers, um mutante que
  // deixa um hook lento passa as vezes o prazo do arnes, e sitios diferentes rebentavam em cada varredura (P8 do #553).
  // Numa ordem ligada a repeticao conta outra confirmacao (os contadores contam corridas, como o `soma`).
  for (const it of aRepetir) {
    const r2 = await medeItem(it, 0);
    if (veredicto(r2) !== "rebentou") console.log(`  INSTAVEL  ${medidos[it.t].alvo}:${it.i + 1} repetido sozinho: ${veredicto(r2)}`);
    regista(it, r2);
  }

  // Antes de devolver: as pastas de fixture que nenhuma suite apagou (as mortas pelo timeout).
  limpa();
  return {
    baselinesVermelhas,
    ordemDependente,
    msBaselines: suites.reduce((s, x) => s + baseline.get(x).ms, 0),
    resultados: medidos.map((m, t) => ({
      alvo: m.alvo,
      suite: m.suite,
      total: m.sitios.length,
      ms: custo.get(m).ms,
      corridas: custo.get(m).corridas,
      ordemLigada: ligada.has(m.alvo),
      confirmacoes: confirmacoes[t],
      divergencias: divergencias[t],
      // Ordenado por linha: a ordem de conclusao dos workers nao pode aparecer no relatorio, senao
      // duas corridas da mesma arvore deixam de se poder comparar com um `diff`.
      naoCobertos: naoCobertos[t].sort((a, b) => a.ln - b.ln),
    })),
  };
}
