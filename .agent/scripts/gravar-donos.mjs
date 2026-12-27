#!/usr/bin/env node
/**
 * Gravar os DONOS MEDIDOS da varredura de mutacao (#553) — {{PROJECT_NAME}}
 *
 * O que faz: para cada alvo das suites em `MEDIDAS` (`lib/ordem-por-alvo.mjs`), corre todos os sitios na ORDEM
 * NORMAL (sem `SWEEP_ALVO`), com as marcas por modulo, e regista o modulo que deu o 1.o `FAIL` de cada um. O
 * conjunto de um alvo sao esses modulos, pela ordem normal. Depois PROVA-O antes de o gravar:
 *   - a prova do prefixo de cada conjunto (o conjunto sozinho, sem mutacao, fica verde e imprime a marca);
 *   - o P9: os mesmos sitios na ordem NOVA, sitio a sitio, com o mesmo veredicto da normal.
 * So com zero diferencas escreve o `DONOS_JSON`. Os alvos nao pedidos (`--only`) ficam como estavam.
 *
 * PORQUE EXISTE: o dono pela convencao (`tests-<alvo>.mjs`, #156) quase nao existe no `test-hooks`, cujos modulos
 * tem nomes por TEMA. Medido (sonda do #553, 3 dez): a convencao poupava 14%; o conjunto medido, 78% nos mutantes,
 * com o mesmo veredicto. Um mapa escrito a mao envelhecia em silencio (#102); este e gerado e provado.
 *
 * Um JSON desatualizado custa tempo (o motor confirma na ordem normal tudo o que nao venha do conjunto, e um conjunto
 * sem membros vivos e a ordem normal), e num caso pode esconder um REBENTOU da ordem normal: um modulo novo que rebenta
 * antes do conjunto (#676). **Regenerar** no fecho de cada tag, e antes se a linha
 * `[dono primeiro: N confirmacao(oes)]` de um alvo medido passar de 25% dos sitios dele (a D4 do #553).
 *
 *   node .agent/scripts/gravar-donos.mjs                 # todos os alvos das suites medidas
 *   node .agent/scripts/gravar-donos.mjs --only=chavetas # so os alvos cujo caminho contem isto
 *   node .agent/scripts/gravar-donos.mjs --workers=4
 *
 * CUSTO: uma varredura dos alvos pedidos na ordem normal (no `test-hooks` inteiro, ~25 600 s de CPU, ~1 h a 7
 * workers) e a mesma na ordem nova (~1/4 disso). Sem dependencias, como os outros scripts de `.agent/scripts/`.
 */
import { readFileSync, writeFileSync, rmSync } from "fs";
import { execFileSync } from "child_process";
import { availableParallelism, loadavg } from "os";
import { fileURLToPath } from "url";
import { dirname, resolve, join, basename } from "path";
import { PARES } from "./lib/pares.mjs";
import { MEDIDAS, DONOS_JSON, ENV_ALVO, ENV_DONOS, ENV_MARCAS, ENV_SO_DONO, MARCA_MODULO } from "./lib/ordem-por-alvo.mjs";
import { leDonos, atribui, conjuntos, compara, causaDoPrefixo, conselhoDoPrefixo } from "./lib/donos-medidos.mjs";
import { sitiosDe } from "./lib/sitios.mjs";
import { corredorPorWorker, mutaLinha, veredicto, emParalelo, quantosWorkers, copiaDoRepo, FAIL_FAST_ENV, FATOR_TIMEOUT, PISO_TIMEOUT_MS } from "./lib/varredura-paralela.mjs";
import { nucleosLivres } from "./lib/suites-em-paralelo.mjs";
import { limpaTmpsAntigos } from "./lib/tmp-limpo.mjs";
import { esperaVez } from "./lib/trava.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
/** Uma linha de progresso a cada 1/PASSOS dos sitios de uma fase (10 = a cada 10%). */
const PASSOS_PROGRESSO = 10;

/** O que apagar ao sair: as copias do repo e os TMPDIR dos workers, a partir do momento em que existem. */
let aLimpar = () => {};

/** Recusa com a razao. Nada se grava depois de uma recusa: um JSON a meio nao existe. Limpa ANTES do `exit`: dentro
 *  do `try` o `process.exit` salta o `finally`, e as copias do repo (uma por worker) ficavam no tmpdir (leitores 1 e 2
 *  do #553). */
function fatal(msg) {
  console.error(`\n  FALHA  gravar-donos: ${msg}\n`);
  aLimpar();
  process.exit(1);
}

const args = process.argv.slice(2);
for (const proibida of ["--shard", "--skips", "--diff"]) {
  // Uma fatia gravava conjuntos medidos sobre PARTE dos sitios de um alvo, e o resto do alvo ficava sem dono.
  if (args.some((a) => a.startsWith(proibida))) fatal(`${proibida} nao se aplica: a gravacao mede TODOS os sitios dos alvos pedidos, na ordem normal`);
}
const only = args.find((a) => a.startsWith("--only="))?.slice("--only=".length) ?? null;
const pedidoWorkers = args.find((a) => a.startsWith("--workers="))?.slice("--workers=".length);

// --- Os alvos e os sitios (os MESMOS que a varredura mede: `lib/sitios.mjs`) ------------------------------
const pares = PARES.filter((p) => p.suite && MEDIDAS.includes(basename(p.suite)) && (!only || p.alvo.includes(only)));
if (pares.length === 0) fatal(`nenhum alvo das suites medidas (${MEDIDAS.join(", ")})${only ? ` casa --only=${only}` : ""}`);
// A vez na maquina (#648): antes de ler os alvos, o JSON anterior, os nucleos livres e as copias.
await esperaVez("gravar-donos", { nucleosLivres });
const medir = [];
for (const p of pares) {
  let src;
  try {
    src = readFileSync(join(ROOT, p.alvo), "utf8");
  } catch {
    if (p.opcional) continue;
    fatal(`${p.alvo} nao existe — renomeado ou removido sem atualizar PARES?`);
  }
  const s = sitiosDe(src, p.sinal);
  if (s.ambiguas.length) fatal(`${p.alvo}:${s.ambiguas[0].i + 1} tem ${s.ambiguas[0].n} avisos na mesma linha — corrigir antes (a varredura diz LINHA AMBIGUA)`);
  if (s.sitios.length === 0) fatal(`${p.alvo}: o sinal ${p.sinal} nao casa nada — atualizar PARES antes de gravar`);
  medir.push({ ...p, src, ...s });
}

/** O JSON que ja existe: os alvos nao pedidos ficam como estavam. Ilegivel recusa — gravar por cima apagava-os. */
function anterior() {
  let texto;
  try {
    texto = readFileSync(join(ROOT, DONOS_JSON), "utf8");
  } catch {
    return {};
  }
  const r = leDonos(texto);
  if (!r.ok) fatal(`${DONOS_JSON} ilegivel (${r.erro}) — apaga-o e grava tudo de novo, sem --only`);
  return r.donos;
}
const donosAntes = anterior();

// As copias que uma corrida morta (`SIGKILL`) deixou, como no arranque do `mutation-sweep.mjs`: so as sem dono vivo.
limpaTmpsAntigos("mutation-sweep-");
const workers = quantosWorkers(pedidoWorkers, { livres: () => nucleosLivres() });
const copias = Array.from({ length: workers }, () => copiaDoRepo(ROOT));
const { corre, limpa } = corredorPorWorker(copias);
aLimpar = () => {
  limpa();
  for (const c of copias) rmSync(c, { recursive: true, force: true });
};
const t0 = Date.now();
try {
  // --- 1. A baseline de cada suite, com as marcas: verde, e os modulos pela ordem normal ------------------
  // Corre em TODOS os workers ao mesmo tempo, e o limite sai da mais lenta: os sitios correm com os workers todos em
  // paralelo, e um tempo medido sozinho dava um limite curto para eles (no motor, as baselines das varias suites ja
  // correm em paralelo; aqui ha uma suite so). Um timeout conta como NAO MEDIDO (o `veredicto`), por isso um limite
  // curto nao muda um veredicto: so faz recusar o P9 por INSTAVEL.
  const suites = [...new Set(medir.map((m) => m.suite))];
  const modulosDe = new Map(), limiteDe = new Map();
  for (const suite of suites) {
    const rs = await Promise.all(copias.map((c, w) => corre(w, join(c, suite), { [ENV_MARCAS]: "1" })));
    const r = rs.find((x) => !x.ok) ?? rs[0];
    if (!r.ok) fatal(`a baseline de ${suite} nao fica verde — a medir sobre uma suite vermelha, todo o dono seria falso`);
    const modulos = r.out.split("\n").filter((l) => l.startsWith(MARCA_MODULO)).map((l) => l.slice(MARCA_MODULO.length).replace(/ --$/, ""));
    if (modulos.length === 0) fatal(`${suite} nao imprimiu as marcas dos modulos (${ENV_MARCAS}=1) — o registo dela nao e o lib/registo.mjs?`);
    modulosDe.set(suite, modulos);
    limiteDe.set(suite, Math.max(PISO_TIMEOUT_MS, FATOR_TIMEOUT * Math.max(...rs.map((x) => x.ms))));
  }

  const itens = medir.flatMap((m, t) => m.sitios.map((i) => ({ t, i })));
  // A chave e a ENTRADA de PARES e a linha, e nao so o alvo: duas entradas do mesmo alvo casam a mesma linha (no
  // `pares-hooks.mjs`, sinais diferentes), e sao mutantes diferentes — com `alvo:linha` escreviam no mesmo slot, e o P9
  // comparava o que acabasse por ultimo (leitor 1 do #553).
  const chave = (t, i) => `${medir[t].alvo}:${i + 1}#${t}`;
  /** Uma linha a cada 10% dos sitios de uma fase: sem ela, uma corrida de ~2 h nao dizia quanto faltava (3 dez). */
  const progresso = (fase) => {
    let feitos = 0;
    const passo = Math.max(1, Math.ceil(itens.length / PASSOS_PROGRESSO));
    return () => {
      feitos++;
      if (feitos % passo === 0 || feitos === itens.length) console.log(`    ${fase}: ${feitos}/${itens.length} sitios, ${Math.round((Date.now() - t0) / 60000)} min`);
    };
  };
  /** Corre o sitio `i` do alvo `m`, mutado, no worker `w`, e repoe o ficheiro antes de devolver. */
  const mutado = async (m, i, w, env) => {
    const ficheiro = join(copias[w], m.alvo);
    writeFileSync(ficheiro, mutaLinha(m, i));
    try {
      return await corre(w, join(copias[w], m.suite), { ...FAIL_FAST_ENV, ...env }, limiteDe.get(m.suite));
    } finally {
      writeFileSync(ficheiro, m.src);
    }
  };

  // --- 2. A ordem NORMAL, com as marcas: o veredicto e o modulo do 1.o FAIL de cada sitio ------------------
  console.log(`\n  gravar-donos: ${itens.length} sitios de ${medir.length} alvo(s), ${workers} worker(s) — a ordem normal`);
  const normal = new Map(), atribuicoes = [];
  const feitoNormal = progresso("ordem normal");
  await emParalelo(itens, workers, async ({ t, i }, w) => {
    const m = medir[t];
    const r = await mutado(m, i, w, { [ENV_MARCAS]: "1" });
    normal.set(chave(t, i), veredicto(r));
    atribuicoes.push({ suite: m.suite, alvo: m.alvo, modulo: r.ok || r.timeout ? null : atribui(r.out) });
    feitoNormal();
  });
  const novos = Object.fromEntries(suites.map((s) => [basename(s), conjuntos(atribuicoes.filter((a) => a.suite === s), modulosDe.get(s))]));
  const conjuntoDe = (m) => novos[basename(m.suite)][m.alvo] ?? null;

  // --- 3. A prova do prefixo de cada conjunto: sozinho, sem mutacao, verde e com a marca --------------------
  const comConjunto = medir.filter(conjuntoDe);
  // Uma prova por (suite, alvo): a corrida so depende dos dois, e as entradas de PARES do mesmo alvo repetiam-na (P8 do #553).
  const aProvar = comConjunto.filter((m, k) => comConjunto.findIndex((o) => o.suite === m.suite && o.alvo === m.alvo) === k);
  const prova = (m, w) => corre(w, join(copias[w], m.suite), { ...FAIL_FAST_ENV, [ENV_ALVO]: m.alvo, [ENV_DONOS]: conjuntoDe(m).join(","), [ENV_SO_DONO]: "1" }, limiteDe.get(m.suite));
  const aRepetir = [];
  await emParalelo(aProvar, workers, async (m, w) => {
    if (causaDoPrefixo(await prova(m, w), limiteDe.get(m.suite))) aRepetir.push(m);
  });
  // Uma reprovada repete-se UMA vez, sozinha (os workers parados), como no motor: a carga de 7 workers faz disparar os
  // prazos de 2-5 s dos hooks sem defeito (#674), e recusar aqui deitava fora ~1 h de ordem normal (leitor 3 do #553).
  const reprovados = [];
  for (const m of aRepetir) {
    const causa = causaDoPrefixo(await prova(m, 0), limiteDe.get(m.suite));
    if (causa) reprovados.push(`${m.alvo} (${conjuntoDe(m).join(", ")}): ${causa} (tambem repetida sozinha)\n      -> ${conselhoDoPrefixo(causa)}`);
    else console.log(`  PROVA DO PREFIXO  ${m.alvo}: reprovou com os workers todos, passou repetida sozinha`);
  }
  // A causa e o conselho de cada um, e a carga de agora: um FAIL so com a maquina livre e ORDEM DEPENDENTE (#553, 3 dez).
  if (reprovados.length) fatal(`PROVA DO PREFIXO reprovada — o conjunto, a correr primeiro e sozinho, nao ficou verde:\n    ${reprovados.join("\n    ")}\n  Carga de 1 min agora: ${loadavg()[0].toFixed(1)} em ${availableParallelism()} nucleos.`);

  // --- 4. O P9: a ordem NOVA, sitio a sitio, com o mesmo veredicto ------------------------------------------
  console.log(`  gravar-donos: ${aProvar.length} conjunto(s) provados — a ordem nova (o P9)`);
  const ordenada = new Map();
  const ordenado = (m, i, w) => mutado(m, i, w, { [ENV_ALVO]: m.alvo, [ENV_DONOS]: conjuntoDe(m).join(",") });
  const feitoP9 = progresso("ordem nova");
  await emParalelo(itens, workers, async ({ t, i }, w) => {
    const m = medir[t];
    if (!conjuntoDe(m)) ordenada.set(chave(t, i), normal.get(chave(t, i)));
    else ordenada.set(chave(t, i), veredicto(await ordenado(m, i, w)));
    feitoP9();
  });
  let { diferentes, instaveis } = compara(normal, ordenada);
  // Um INSTAVEL (timeout ou rebentamento numa das ordens) e "nao medido", nao "diferente" — e com 7 workers a correr a
  // suite dos hooks, aparece sem defeito nenhum (#674): a 3 dez, 1 sitio em 710 corridas deitou fora 2h30 de medicao.
  // Mede-se OUTRA VEZ, um de cada vez e com os outros workers parados, nas duas ordens. So entra se as duas derem o MESMO
  // veredicto medido; o que voltar a ser instavel ou diferente recusa como antes. O conjunto nao muda com isto: um FAIL
  // novo na ordem normal so diria que o conjunto podia ter mais um modulo (mais rapido), nao outro veredicto.
  // Um DIFERENTE recusa ja: medir os instaveis outra vez (minutos, um de cada vez) nao o desfazia (leitor 1 do #553).
  for (const d of diferentes) console.log(`  DIFERENTE  ${d.sitio}: normal ${d.normal}, ordem nova ${d.ordenada}`);
  if (diferentes.length) fatal(`${diferentes.length} sitio(s) com veredicto diferente na ordem nova — nada gravado`);
  const remedidos = instaveis.length;
  if (remedidos) {
    for (const d of instaveis) console.log(`  INSTAVEL   ${d.sitio}: normal ${d.normal}, ordem nova ${d.ordenada} — a medir outra vez, sozinho`);
    const deChave = new Map(itens.map(({ t, i }) => [chave(t, i), { t, i }]));
    for (const d of instaveis) {
      const { t, i } = deChave.get(d.sitio);
      const m = medir[t];
      normal.set(d.sitio, veredicto(await mutado(m, i, 0, { [ENV_MARCAS]: "1" })));
      ordenada.set(d.sitio, conjuntoDe(m) ? veredicto(await ordenado(m, i, 0)) : normal.get(d.sitio));
    }
    ({ diferentes, instaveis } = compara(normal, ordenada));
  }
  for (const d of [...diferentes, ...instaveis]) console.log(`  ${diferentes.includes(d) ? "DIFERENTE" : "INSTAVEL "}  ${d.sitio}: normal ${d.normal}, ordem nova ${d.ordenada}`);
  if (diferentes.length) fatal(`${diferentes.length} sitio(s) com veredicto diferente na ordem nova — nada gravado`);
  if (instaveis.length) fatal(`${instaveis.length} sitio(s) com timeout ou rebentamento numa das ordens, tambem medidos outra vez sozinhos — nada gravado; correr de novo com a maquina livre. Se o mesmo sitio repetir, rebenta ou pendura SEMPRE: a varredura desse alvo nao esta completa, corrigir isso antes de gravar`);

  // --- 5. Gravar: os alvos medidos substituidos (sem conjunto: sem entrada), os outros como estavam ---------
  const donos = { ...donosAntes };
  for (const s of suites.map((x) => basename(x))) {
    const ficam = Object.fromEntries(Object.entries(donos[s] ?? {}).filter(([alvo]) => !medir.some((m) => m.alvo === alvo)));
    donos[s] = Object.fromEntries(Object.entries({ ...ficam, ...novos[s] }).sort(([a], [b]) => (a < b ? -1 : 1)));
  }
  let commit = "desconhecido";
  try {
    commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
    // Medido sobre uma arvore com alteracoes (o proprio JSON nao conta): o commit sozinho mentia sobre o que se mediu (L5 do #553).
    const sujo = execFileSync("git", ["status", "--porcelain", "--", ".", `:(exclude)${DONOS_JSON}`], { cwd: ROOT, encoding: "utf8" });
    if (sujo.trim()) commit += "-dirty";
  } catch {
    // fora de um repo git: o JSON diz que nao sabe
  }
  const gerado = { gerado: "node .agent/scripts/gravar-donos.mjs — nunca escrito a mao (#553)", commit, data: new Date().toISOString().slice(0, 10), donos };
  writeFileSync(join(ROOT, DONOS_JSON), JSON.stringify(gerado, null, 2) + "\n");
  const n = Object.values(novos).reduce((a, x) => a + Object.keys(x).length, 0);
  console.log(`  gravar-donos: ${n} conjunto(s) gravados em ${DONOS_JSON}; P9 ${normal.size} sitios, 0 diferencas${remedidos ? `, ${remedidos} instavel(eis) medido(s) outra vez` : ""} (${Math.round((Date.now() - t0) / 60000)} min)\n`);
} finally {
  aLimpar();
}
