#!/usr/bin/env node
/**
 * Testes do mapa "caminho tocado -> o que o verifica" (`lib/mapa-suites.mjs`).
 *
 * O que se afirma: o mapa **responde**, e quando nao responde **diz**. Um mapa de cobertura
 * com buracos calados e pior do que nao ter mapa nenhum — tem o aspecto de cobertura.
 *
 * Dois consumidores dependem dele: o `stop-verify.mjs` (que diz a quem trabalha o que ficou
 * em divida) e o `mutation-sweep.mjs --diff` (que decide o que varrer). Se este mapa mentir,
 * os dois mentem juntos, e no mesmo sentido — o de medir menos do que dizem.
 *
 *   node .agent/scripts/tests/test-mapa-suites.mjs
 */
import { SUITES, regraDe, comandoDe, verificadoresDe } from "../lib/mapa-suites.mjs";
import { PARES } from "../lib/pares.mjs";
import { readFileSync, readdirSync, existsSync } from "fs";
import { posix } from "path";

let passed = 0;
const falhas = [];
const test = (nome, fn) => {
  let problemas;
  try {
    problemas = fn() ?? [];
  } catch (err) {
    problemas = [`rebentou: ${err.message}`];
  }
  if (problemas.length === 0) {
    passed++;
    console.log(`  PASS  ${nome}`);
  } else {
    falhas.push(nome);
    console.log(`  FAIL  ${nome}`);
    for (const p of problemas) console.log(`          ${p}`);
  }
};

console.log("\n=== Testes do mapa de suites ===\n");

// A ORDEM da tabela e a semantica: `guards/` tem de casar antes de qualquer regra mais larga
// sobre `.agent/scripts/`. Se alguem reordenar, um ficheiro passa a ser verificado pela suite
// errada — e nada no ecra o diria.
test("a primeira regra que casa e a que vale (a ordem e semantica)", () => {
  const r = regraDe(".agent/scripts/guards/sizes.mjs");
  return r?.verifica.includes(".agent/scripts/tests/test-guards.mjs") ? [] : [`casou ${JSON.stringify(r?.verifica)}`];
});

// O comando e DERIVADO. Escrito a mao ao lado do que verifica, eram dois campos a ter de
// concordar sem nada a verifica-los — o `TP1` que motivou esta extraccao.
test("o comando e derivado do que a regra declara", () => {
  const r = { verifica: [".agent/scripts/test-x.mjs"], only: "x" };
  const esperado = "node .agent/scripts/test-x.mjs && node .agent/scripts/mutation-sweep.mjs --only=x";
  return comandoDe(r) === esperado ? [] : [`saiu ${JSON.stringify(comandoDe(r))}`];
});

test("sem `only`, o comando nao inventa uma varredura", () => {
  const c = comandoDe({ verifica: [".agent/scripts/test-x.mjs"] });
  return c.includes("mutation-sweep") ? [`nao devia chamar a varredura: ${c}`] : [];
});

// Uma regra `suiteDeSi` chamada SEM o caminho tocado nao tem comando a montar — o que ela manda
// correr e o proprio ficheiro. Um consumidor com a chamada antiga produzia `node undefined`:
// uma ordem inutil com ar de ordem, e sem erro nenhum no ecra. Medido num derivado real.
test("`suiteDeSi` sem o ficheiro diz que falta, em vez de `node undefined`", () => {
  const c = comandoDe({ verifica: [], suiteDeSi: true });
  if (c.includes("undefined")) return [`interpolou undefined: ${c}`];
  return c.startsWith("# ERRO") ? [] : [`devia dizer que falta o caminho; saiu ${JSON.stringify(c)}`];
});

// O CONTRA-CASO: com o caminho, a MESMA regra monta o comando de sempre. Sem ele, o de cima era
// satisfeito por um `comandoDe` que recusasse tudo — e ai o hook deixava de dizer o que quer que
// fosse, que e pior do que dizer uma coisa errada.
test("`suiteDeSi` COM o ficheiro continua a montar o comando", () => {
  const alvo = ".agent/scripts/tests/test-guards.mjs";
  const c = comandoDe({ verifica: [], suiteDeSi: true }, alvo);
  return c === `node ${alvo}` ? [] : [`saiu ${JSON.stringify(c)}`];
});

// O que NAO casa tem de vir a superficie. Engolir e transformar uma lacuna do mapa em
// silencio, e e essa a unica forma de ela ser corrigida algum dia.
test("ficheiro sem regra sai em `semRegra`, nao desaparece", () => {
  const { porVerificador, semRegra } = verificadoresDe(["nao/mapeado/de/todo.txt"]);
  const p = [];
  if (porVerificador.size !== 0) p.push("nao devia ter verificador nenhum");
  if (!semRegra.includes("nao/mapeado/de/todo.txt")) p.push("o ficheiro sem regra desapareceu");
  return p;
});

test("cada verificador traz os ficheiros que o motivam", () => {
  const { porVerificador } = verificadoresDe([".agent/scripts/guards/a.mjs", ".agent/scripts/guards/b.mjs"]);
  const fs = porVerificador.get(".agent/scripts/tests/test-guards.mjs") ?? [];
  return fs.length === 2 ? [] : [`motivos: ${JSON.stringify(fs)}`];
});

// O CONTRA-CASO do anterior: sem ele, um mapa que devolvesse SEMPRE todos os verificadores
// passava os dois testes de cima.
test("um ficheiro so leva ao SEU verificador, nao a todos", () => {
  // Exatamente as DUAS suites dele, escritas aqui por extenso (#545): o `test-commit-msg` e o `test-hooks`, que assenta
  // em o `commit-msg` so LER (#536). Comparar com a propria regra nao prendia nada: tirar uma das duas do mapa ficava
  // verde. E nao todas as do mapa.
  const { porVerificador } = verificadoresDe([".githooks/commit-msg"]);
  // Os caminhos completos, e nao so os nomes: um `test-hooks.mjs` na pasta errada nao corria nada.
  const nomes = [...porVerificador.keys()].sort();
  const esperado = [".agent/scripts/tests/test-commit-msg.mjs", ".claude/hooks/tests/test-hooks.mjs"];
  return JSON.stringify(nomes) === JSON.stringify(esperado) ? [] : [`levou a ${JSON.stringify(nomes)}; esperado ${JSON.stringify(esperado)}`];
});

// O Guard 22 le o exemplo REAL (#545): o `test-import` de baixo so ve `import`, nao uma leitura de ficheiro.
test("o `ci-sem-maquinaria.yml` leva ao `test-guards` (#545)", () => {
  const verifica = regraDe("src/docs/exemplos/ci-sem-maquinaria.yml")?.verifica ?? [];
  return ["test-ci-exemplo.mjs", "test-simulate-upgrade.mjs", "test-guards.mjs"].filter((s) => !verifica.some((v) => v.endsWith(s))).map((s) => `falta ${s}`);
});

// O `test-exemplo-playwright` LE o exemplo e o ponteiro do `e2e-tests.md` (#675): o `test-import` nao o ve. Controlo: sem as
// duas regras deles, caem nas genericas (so `check-doc-versions`) e a suite deixa de ser obrigatoria.
const LIDOS_675 = [".agent/workflows/e2e-tests.md", "src/docs/exemplos/playwright-config.md"];
const semExemplo675 = (regra) => LIDOS_675.filter((f) => !(regra(f)?.verifica ?? []).some((v) => v.endsWith("test-exemplo-playwright.mjs")));
test("o exemplo do `playwright.config` e o `e2e-tests.md` levam a suite que os executa (#675)", () =>
  semExemplo675(regraDe).map((f) => `${f} nao leva ao test-exemplo-playwright`));
test("controlo: sem as regras do #675, os dois deixam de levar a suite", () => {
  const sem = SUITES.filter((r) => !/e2e-tests|playwright-config/.test(r.re.source));
  const falta = semExemplo675((f) => sem.find((r) => r.re.test(f)) ?? null);
  return falta.length === LIDOS_675.length ? [] : [`sem as regras, so ${falta.length} de ${LIDOS_675.length} cairam: ${JSON.stringify(falta)}`];
});

// O `exemplo-ci` serve o exemplo, a 2b (#477), o derivado privado (#487) e o Guard 22 (#534): mexer-lhe corre os quatro (#545).
test("o `lib/exemplo-ci.mjs` leva as quatro suites que o leem (#534, #545)", () => {
  const verifica = regraDe(".agent/scripts/lib/exemplo-ci.mjs")?.verifica ?? [];
  return ["test-ci-exemplo.mjs", "test-simulate-upgrade.mjs", "test-simulate-derived.mjs", "test-guards.mjs"].filter((s) => !verifica.some((v) => v.endsWith(s))).map((s) => `falta ${s}`);
});

// Os textos presos pelo `tests-docs-essenciais` e o que o `tests-trazer-de-volta` le (#529, 529b-2): mexer-lhes corre o
// `test-guards`. Controlo: sem as regras do #529, caem nas genericas (so `check-doc-versions`) ou em nenhuma, e reprova.
const LIDOS_529 = [".agent/scripts/lib/referencias-workflow.mjs", ".agent/scripts/check-referencias-workflow.mjs",
  ".agent/rules/process-rules.md", ".agent/rules/ticket-method.md", ".agent/workflows/setup.md", "src/docs/agent-guide.md",
  "CONTRIBUTING.md", "CLAUDE.md", "GEMINI.md", "AGENTS.md", ".agent/workflows/grill.md", ".agent/workflows/audit.md",
  ".agent/workflows/e2e-tests.md", ".claude/commands/grill.md", ".gemini/commands/e2e-tests.toml"];
const semGuards529 = (regra) => LIDOS_529.filter((f) => !(regra(f)?.verifica ?? []).some((v) => v.endsWith("test-guards.mjs")));
test("os textos presos e os lidos pela prova do \"trazer de volta\" levam ao `test-guards` (#529)", () =>
  semGuards529(regraDe).map((f) => `${f} nao leva ao test-guards`));
test("controlo: sem as regras do #529, os textos deixam de levar ao `test-guards`", () => {
  // `e2e-tests`: a regra propria dele (#675) tambem e do #529 — sem ela, cai na generica de workflows.
  const sem = SUITES.filter((r) => !/referencias-workflow|agent-guide|commands|e2e-tests/.test(r.re.source));
  const falta = semGuards529((f) => sem.find((r) => r.re.test(f)) ?? null);
  return falta.length === LIDOS_529.length - 1 ? [] : [`sem as regras, so ${falta.length} de ${LIDOS_529.length - 1} cairam: ${JSON.stringify(falta)}`];
});

// O `regex-literal` e importado pelo `limites-ci` (#542) e esta no fecho do modo parcial: mexer-lhe corre as suites do
// `minutos-ci` e do modo parcial (M2 do `/audit` da v0.63.6).
test("o `lib/regex-literal.mjs` leva o `test-minutos-ci` e o `test-modo-upgrade` (M2 do /audit da v0.63.6)", () => {
  const verifica = regraDe(".agent/scripts/lib/regex-literal.mjs")?.verifica ?? [];
  return ["test-minutos-ci.mjs", "test-modo-upgrade.mjs"].filter((s) => !verifica.some((v) => v.endsWith(s))).map((s) => `falta ${s}`);
});

// O `ci.yml` do template e lido pelo Guard 17 e pelas listas das suites (`test-guards`), e pela 2b de ponta a ponta
// com o pacote de um job (`test-simulate-upgrade`, #477): mexer-lhe obriga a correr os dois (achado do `/audit`).
test("o `ci.yml` do template leva ao `test-guards` e ao `test-simulate-upgrade` (#477)", () => {
  const verifica = regraDe(".github/workflows/ci.yml")?.verifica ?? [];
  return ["test-guards.mjs", "test-simulate-upgrade.mjs", "test-ci-exemplo.mjs"].filter((s) => !verifica.some((v) => v.endsWith(s))).map((s) => `falta ${s}`);
});

// A LIGACAO ao `PARES`, que e o que o `--diff` usa: toda a suite nomeada por uma regra tem de
// ser uma suite que existe do outro lado, ou um alvo indirecto nunca e seleccionado. Derivado
// dos dois lados e nao escrito a mao — uma lista aqui envelhecia a primeira suite nova.
test("as suites do mapa que o PARES conhece resolvem para alvos reais", () => {
  const doPares = new Set(PARES.map((p) => p.suite).filter(Boolean));
  const doMapa = new Set(SUITES.flatMap((s) => s.verifica).filter((v) => /\/tests?[-\w]*\.mjs$/.test(v)));
  // Nem toda a regra aponta para uma suite do `PARES` (algumas apontam para `check-*.mjs`), e
  // isso e legitimo. O que NAO pode acontecer e o `PARES` ter uma suite que o mapa ignora: ai
  // mexer no ficheiro que ela verifica nunca seleccionaria o alvo.
  const orfas = [...doPares].filter((s) => !doMapa.has(s));
  return orfas.length === 0 ? [] : [`suites do PARES sem regra no mapa: ${orfas.join(", ")}`];
});

// O `pares.mjs` decide o que a varredura mede de todo: uma entrada perdida ali nao da vermelho
// nenhum — a varredura mede menos e reporta 100% sobre isso. Ele caia na regra generica de
// `lib/` e ia para a suite do registo, que nao lhe toca. A licao estava escrita tres linhas
// acima, aplicada a UM ficheiro.
//
// Derivado e nao escrito a mao: a suite certa e a que MENCIONA o ficheiro. Uma suite que nao
// fala do que verifica nao o verifica.
test("cada modulo de `lib/` vai para uma suite que fala dele", () => {
  const problemas = [];
  // DERIVADO do disco, nao escrito a mao: a lista fixa envelhecia no primeiro modulo novo, e
  // envelheceu — o `lib/varredura-paralela.mjs` entrou e ficou a cair na regra generica, que o
  // mandava para a suite do registo. E a mesma classe que este ficheiro existe para apanhar.
  for (const rel of readdirSync(".agent/scripts/lib").filter((n) => n.endsWith(".mjs")).map((n) => `lib/${n}`)) {
    const r = regraDe(`.agent/scripts/${rel}`);
    if (r === null) {
      problemas.push(`${rel}: nenhuma regra`);
      continue;
    }
    const nome = rel.split("/").pop().replace(".mjs", "");
    const fala = r.verifica.some((v) => {
      try {
        return readFileSync(v, "utf8").toLowerCase().includes(nome.toLowerCase());
      } catch {
        return false;
      }
    });
    if (!fala) problemas.push(`${rel} -> ${r.verifica.join(", ")}, que nao o menciona`);
  }
  return problemas;
});

// Editar um modulo `tests-*.mjs` nao gerava obrigacao de verificacao nenhuma — nenhum casava
// regra. Baixa gravidade (o CI descobre-os), mas o aviso local existia para todos menos para
// eles. E a regra tem de mandar ao entry point que o PROPRIO modulo declara, nao a um qualquer.
// LISTA o disco e pergunta ao mapa PELO CAMINHO QUE LISTOU. Nunca por um reconstruido.
//
// A versao anterior varria `.agent/scripts/` a procura de `tests-*.mjs` — e a migracao para
// `tests/` levou-os todos, logo o ciclo corria sobre lista VAZIA e o teste passava. O `TP2` do
// proprio template, dentro do teste que devia apanhar isto. E tinha um segundo erro na mesma
// funcao: montava um caminho de `harness/` para um modulo `tests-`, ou seja perguntaria pelo
// sitio errado mesmo que tivesse items.
//
// A guarda contra o vazio nao e zelo: e o que distingue "todos passam" de "nao olhei para
// nenhum", e sem ela este teste ficou verde durante cinco releases com o mapa partido.
test("cada modulo `tests-*.mjs` vai para o entry point que declara", () => {
  const dir = ".agent/scripts/tests";
  const modulos = readdirSync(dir).filter((n) => /^tests-[\w-]+\.mjs$/.test(n));
  if (modulos.length === 0) return [`nenhum modulo tests-*.mjs em ${dir} — o teste mediria o vazio`];
  const problemas = [];
  for (const f of modulos) {
    const caminho = `${dir}/${f}`;
    const declarado = readFileSync(caminho, "utf8").match(/entryPoint = "([^"]+)"/)?.[1];
    if (!declarado) {
      problemas.push(`${f}: nao declara entryPoint`);
      continue;
    }
    const r = regraDe(caminho);
    if (r === null) problemas.push(`${caminho}: nenhuma regra no mapa`);
    else if (!r.verifica.some((v) => v.endsWith(declarado))) {
      problemas.push(`${f} declara ${declarado} mas o mapa manda ${r.verifica.join(", ")}`);
    }
  }
  return problemas;
});

// Um HARNESS decide o veredicto de toda a suite que o usa — e por isso um sem regra e o mesmo
// buraco que o `pares.mjs` tinha: mexer nele nao gera obrigacao de verificacao nenhuma. Ja
// aconteceu duas vezes (o `pares.mjs`, e o harness do simulador de `/upgrade` no dia em que
// nasceu). Esta e a terceira vez que a mesma classe aparece, logo passa a ter teste.
// Este listava BEM e perguntava MAL: `regraDe(".agent/scripts/${f}")`, o caminho anterior a
// migracao. E o mapa tinha as regras com esse mesmo caminho antigo — **os dois errados da mesma
// maneira, logo concordavam**, e o ficheiro real ficava descoberto.
//
// E o `TP8` na forma mais cara: nao e uma copia que envelheceu, sao duas leituras do mesmo facto
// a validarem-se uma a outra. Por isso a pergunta passa a usar o caminho LISTADO.
// Quem IMPORTA um modulo de `lib/` ou de `tests/harness/` tem de ser obrigado a correr quando ele
// muda (#241, #271). Eram dois pares escritos a mao; derivado dos imports, apanhou mais quatro
// (`registo`, `pares`, `patch`, `varredura-paralela`). So o import DIRECTO de uma suite ou de um
// modulo `tests-*` (pelo `entryPoint` que declara): a indireccao por um harness ja tem a regra dele.
// So os imports que existem no disco — um `import` dentro de uma string de fixture nao e um.
const importadores = () =>
  [".agent/scripts/tests", ".claude/hooks/tests"].flatMap((d) =>
    readdirSync(d).flatMap((f) => {
      if (/^test-[\w-]+\.mjs$/.test(f)) return [[`${d}/${f}`, `${d}/${f}`]];
      const ep = /^tests-[\w-]+\.mjs$/.test(f) && /export const entryPoint = "([^"]+)"/.exec(readFileSync(`${d}/${f}`, "utf8"));
      return ep ? [[`${d}/${f}`, `${d}/${ep[1]}`]] : [];
    })
  );
const importsDe = (f) =>
  [...readFileSync(f, "utf8").matchAll(/^\s*(?:import|export)\b[^;'"]*?from\s*["'](\.{1,2}\/[^"']+)["']/gm)]
    .map((m) => posix.normalize(posix.join(posix.dirname(f), m[1])))
    .filter((m) => existsSync(m));
test("quem importa um modulo de lib/ ou tests/harness/ e obrigado a correr quando ele muda", () => {
  const pares = importadores();
  if (pares.length < 10) return [`so ${pares.length} suites e modulos encontrados — o teste mediria quase o vazio`];
  const p = new Set();
  for (const [f, suite] of pares) {
    for (const m of importsDe(f).filter((m) => /^\.agent\/scripts\/(?:lib|tests\/harness)\//.test(m))) {
      if (!(regraDe(m)?.verifica ?? []).includes(suite)) p.add(`mexer em ${m} nao obriga a correr ${suite} (importado por ${f})`);
    }
  }
  return [...p];
});

// O contrato do fail-fast ("sai sem deixar a sandbox") cita os harnesses numa STRING (`H("x.mjs")`), que o
// teste de cima nao ve como import: mexer num deles tem de obrigar a correr a suite desse contrato (#317 —
// o do `/upgrade` ficou de fora, e so uma leitura o apanhou).
test("os harnesses do contrato de fail-fast obrigam a correr a suite dele", () => {
  const f = ".agent/scripts/tests/tests-fail-fast.mjs";
  const texto = readFileSync(f, "utf8");
  const suite = `.agent/scripts/tests/${/export const entryPoint = "([^"]+)"/.exec(texto)?.[1]}`;
  const citados = [...texto.matchAll(/\bH\("([\w-]+\.mjs)"\)/g)].map((m) => `.agent/scripts/tests/harness/${m[1]}`);
  if (citados.length < 2) return [`so ${citados.length} harness(es) citados em ${f} — o teste mediria quase o vazio`];
  return citados.filter((h) => !(regraDe(h)?.verifica ?? []).includes(suite)).map((h) => `mexer em ${h} nao obriga a correr ${suite}`);
});

test("todo o harness casa uma regra no mapa", () => {
  const dir = ".agent/scripts/tests/harness";
  const harnesses = readdirSync(dir).filter((n) => n.endsWith(".mjs"));
  if (harnesses.length === 0) return [`nenhum harness em ${dir} — o teste mediria o vazio`];
  return harnesses.flatMap((f) => (regraDe(`${dir}/${f}`) === null ? [`${dir}/${f}: nenhuma regra no mapa`] : []));
});

// A rede que apanha a proxima migracao: TODO o ficheiro de `tests/` casa regra. Os dois testes
// acima olham para familias (`tests-*`, harnesses); este nao deixa nada de fora, e teria
// apanhado o buraco de 28 em 32 no dia em que ele nasceu.
test("todo o ficheiro de tests/ e config/ casa uma regra no mapa", () => {
  const problemas = [];
  let total = 0;
  // E a `config/`: uma config sem regra muda o que um verificador mede sem obrigar a correr a
  // suite dele — foi o caso da `superficie-de-teste.mjs` (#188).
  for (const dir of [".agent/scripts/tests", ".agent/scripts/tests/harness", ".agent/scripts/config"]) {
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".mjs"))) {
      total++;
      if (regraDe(`${dir}/${f}`) === null) problemas.push(`${dir}/${f}`);
    }
  }
  if (total === 0) return ["nao listei ficheiro nenhum — o teste mediria o vazio"];
  return problemas.length ? [`${problemas.length} de ${total} sem regra: ${problemas.slice(0, 5).join(", ")}`] : [];
});

// Os guards de documentacao varrem pastas INTEIRAS (`listDir("src/docs", ".md")`), nao uma lista
// de nomes. Um `.md` novo nessas pastas entra no alcance deles no momento em que existe — mas nao
// gerava obrigacao nenhuma de os correr. Estavam de fora o `src/docs/` completo e o
// `.agent/BOOTSTRAP.md`, que TRES guards leem (12, 13 e 15).
//
// Apanhado pelo `--diff`, que disse `sem regra no mapa` ao ver o `upgrade-why.md` tocado. Escrito
// aqui por descoberta em disco e nao por lista, para que o proximo ficheiro seja apanhado sozinho.
test("todo o .md que os guards varrem casa uma regra no mapa", () => {
  const alvos = [
    ...(existsSync("src/docs") ? readdirSync("src/docs").filter((n) => n.endsWith(".md")).map((n) => `src/docs/${n}`) : []),
    ...readdirSync(".agent").filter((n) => n.endsWith(".md")).map((n) => `.agent/${n}`),
  ];
  if (alvos.length === 0) return ["nenhum .md encontrado — o teste mediria o vazio"];
  return alvos.flatMap((f) => (regraDe(f) === null ? [`${f}: nenhuma regra no mapa`] : []));
});

console.log("");
console.log(`  ${passed} passaram, ${falhas.length} falharam.`);
if (falhas.length) {
  console.log("\n  Um mapa que mente faz os DOIS consumidores medirem menos do que dizem.\n");
  process.exit(1);
}
console.log("\n  Todos os testes do mapa de suites passaram.\n");
process.exit(0);
