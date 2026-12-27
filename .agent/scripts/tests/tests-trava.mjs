/**
 * A trava entre projetos (#648): `lib/trava.mjs` — P1-P9, P12 e P13 da Fase 0 v4. Os 5 sitios reais (P10) estao no
 * `tests-trava-sitios.mjs`; o `check-machine` (P11) no `test-check-machine.mjs`.
 *
 * NAO e um entry point: o `test-guards.mjs` descobre este modulo e chama `registar()`.
 *
 * O `registar()` e sincrono, e o `esperaVez` nao: cada prova corre num processo filho que importa a lib (a verdadeira,
 * ou uma copia com UM sitio mutado — o controlo, que tem de reprovar na assercao dele). O `ps` e injetado em todas as
 * que chegam ao (b), por argumento ou por um `ps` falso no `PATH`: nunca o `playwright` real da maquina de quem testa.
 */
import { execFileSync, spawnSync } from "child_process";
import { existsSync, mkdirSync, writeFileSync } from "fs";
import { join } from "path";
import { pathToFileURL } from "url";
import { registarResultado } from "./harness/test-harness.mjs";
import { psFalso } from "./harness/ps-falso.mjs";
import { EU, LIB_TRAVA as LIB, comControlos, comDono, envDe, escreveDono, espera, filho, numaCaixa, pidMorto, vez } from "./harness/trava-caixa.mjs";
import { ENV_DIR, ENV_MARCA, ENV_MAX, SAIDA_TRAVA, TRAVA, pastaDaTrava } from "../lib/trava.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-trava.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

const SEGREDO = "--token-falso-648";
const PW = `node /x/.bin/playwright test ${SEGREDO}`;
const OUTRO = 4194303; // um PID que nao existe: so o `ps` falso o lista

const CONTRATO = { pasta: "~/.cache/agent-template/trava", ficheiro: "pesada", quebra: "pesada.quebra", campos: ["pid", "arranque"], v: 1 };
const contrato = (t) => espera(JSON.stringify(t) === JSON.stringify(CONTRATO), `o contrato mudou: ${JSON.stringify(t)}`);

export function registar() {
  // P1 — o contrato entre versoes: dois derivados em versoes diferentes partilham este caminho e estes campos.
  registarResultado("trava: o contrato (caminho, campos que decidem, versao, variaveis e codigos) e o escrito", [
    ...contrato(TRAVA),
    ...espera(`${ENV_DIR} ${ENV_MARCA} ${ENV_MAX}` === "AGENT_TEMPLATE_TRAVA_DIR AGENT_TEMPLATE_TRAVA AGENT_TEMPLATE_TRAVA_MAX_MIN", "as variaveis mudaram"),
    ...espera(SAIDA_TRAVA.semEsperar === 4 && SAIDA_TRAVA.limite === 6, `os codigos: ${JSON.stringify(SAIDA_TRAVA)}`),
    ...espera(/\/\.cache\/agent-template\/trava$/.test(pastaDaTrava({}).dir ?? ""), `a pasta sem a variavel: ${JSON.stringify(pastaDaTrava({}))}`),
  ]);
  registarResultado("trava: controlo — o contrato com outro nome de ficheiro reprova", espera(contrato({ ...TRAVA, ficheiro: "pesada2" }).length > 0, "passou"));

  // P2 — tomar e libertar: so um toma; liberta-se so a minha; os temporarios de quem morreu saem, os de um vivo nao.
  const P2 = `writeFileSync(join(D, "pesada.${pidMorto()}.tmp"), "x"); writeFileSync(join(D, "pesada.1.tmp"), "x");
const eu = { v: 1, pid: process.pid, arranque: "A" };
const a = L.toma(D, eu), b = L.toma(D, { ...eu, arranque: "B" });
L.libertaSeMinha(D, { ...eu, arranque: "B" }); const alheiaFicou = existsSync(join(D, "pesada"));
L.libertaSeMinha(D, eu); R({ a, b, alheiaFicou, minhaSaiu: !existsSync(join(D, "pesada")), tmps: readdirSync(D).sort() });`;
  comControlos("so um toma; liberta-se so a minha; os temporarios de um PID morto saem, os de um vivo ficam", (cx, lib) => {
    const { r, out } = filho(lib, P2, envDe(cx));
    return [
      ...espera(r?.a?.tomada === true && r?.b?.ocupada === true, `toma: ${JSON.stringify(r)} ${out}`),
      ...espera(r?.alheiaFicou === true && r?.minhaSaiu === true, `liberta-alheia: ${JSON.stringify(r)}`),
      ...espera(JSON.stringify(r?.tmps) === '["pesada.1.tmp"]', `tmps: ${JSON.stringify(r?.tmps)}`),
    ];
  }, [
    ["sem a verificacao de dono, liberta-se a de outro", "t.pid === eu.pid && t.arranque === eu.arranque", "true", /^liberta-alheia/],
    ["sem a limpeza, o temporario de um morto fica", "limpaTmpsMortos(dir);", "", /^tmps/],
  ]);
  const SAI = (troco) => `await L.esperaVez("t", { argv: [], ps: () => [], diz: () => {} });\n${troco ? `writeFileSync(join(D, "pesada"), JSON.stringify({ v: 1, pid: 1, arranque: "outro" }));\n` : ""}R({ ok: 1 });`;
  comControlos("ao sair, o `exit` liberta a minha, e nao a que outro tomou depois", (cx, lib) => {
    const minha = filho(lib, SAI(false), envDe(cx));
    const semMinha = !existsSync(join(cx.trava, TRAVA.ficheiro));
    const outra = filho(lib, SAI(true), envDe(cx));
    return [...espera(minha.r?.ok === 1 && semMinha, `a minha ficou: ${minha.out}`), ...espera(outra.r?.ok === 1 && existsSync(join(cx.trava, TRAVA.ficheiro)), `exit-alheia: a de outro saiu ${outra.out}`)];
  }, [["sem a verificacao de dono, o `exit` apaga a de outro", "t.pid === eu.pid && t.arranque === eu.arranque", "true", /^exit-alheia/]]);

  // P3 — o dono morto: so `ESRCH` ou uma hora LIDA e diferente; o `ps` a falhar ou a hora "?" dao vivo.
  comControlos("dono morto so por ESRCH ou hora lida diferente; `ps` sem resposta e hora `?` dao vivo", (cx, lib) =>
    comDono((d) => {
      const corpo = `const v = { pid: ${d.pid}, arranque: ${JSON.stringify(d.arranque)} }, h = { ...v, arranque: "Mon Jan  1 00:00:00 2001" };
const mais = (s) => new Date(Date.parse(v.arranque + " GMT") + s * 1000).toUTCString().replace(/^(\\w+), (\\d+) (\\w+) (\\d+) ([\\d:]+) GMT$/, "$1 $3 $2 $5 $4");
R({ morto: L.donoVivo({ pid: ${pidMorto()}, arranque: "x" }), certo: L.donoVivo(v), reutilizado: L.donoVivo(h), semPs: L.donoVivo(h, () => null), desconhecido: L.donoVivo({ ...v, arranque: "?" }, () => "outra"),
  tresSeg: L.donoVivo(v, () => mais(3)), umMin: L.donoVivo(v, () => mais(60)) });`;
      const { r, out } = filho(lib, corpo, envDe(cx));
      return [
        ...espera(r?.morto === false, `esrch: o morto deu vivo ${out}`),
        ...espera(r?.certo === true && r?.reutilizado === false, `hora: ${JSON.stringify(r)}`),
        ...espera(r?.semPs === true, `sem-ps: o ps sem resposta deu morto ${JSON.stringify(r)}`),
        ...espera(r?.desconhecido === true, `desconhecida: a hora ? deu morto ${JSON.stringify(r)}`),
        // O `lstart` do Linux mexe um segundo com o NTP (o `btime`): 3 s e o mesmo processo, 60 s e outro.
        ...espera(r?.tresSeg === true && r?.umMin === false, `tolerancia: ${JSON.stringify(r)}`),
      ];
    }), [
    ["sem o ESRCH, um PID morto (o `ps` nao diz nada) da vivo", "if (!processoVivo(dono.pid)) return false;", "", /^esrch/],
    ["com o `ps` sem resposta = morto, quebrava-se a trava de um vivo", "return agora === null || mesmaHora(agora, dono.arranque);", "return mesmaHora(agora, dono.arranque);", /^sem-ps/],
    ["sem a hora `?`, um dono gravado sem hora da morto", "if (dono.arranque === DESCONHECIDO) return true;", "", /^desconhecida/],
    ["sem a tolerancia, um segundo de NTP quebrava a trava de um vivo", "Math.abs(ta - tb) <= TOLERANCIA_ARRANQUE_MS", "false", /^tolerancia/],
  ]);
  registarResultado("trava: o `ps` que falha, ou que nao diz nada, da hora `null` (nunca um texto)", numaCaixa((cx) =>
    [1, 0].flatMap((saida) => {
      const bin = join(cx.raiz, `bin${saida}`);
      mkdirSync(bin);
      writeFileSync(join(bin, "ps"), `#!/bin/sh\nexit ${saida}\n`, { mode: 0o755 });
      const { r, out } = filho(LIB, `R({ h: L.arranqueDe(process.pid) });`, envDe(cx, { PATH: `${bin}:${process.env.PATH}` }));
      return espera(r !== null && r.h === null, `ps a sair ${saida}: ${JSON.stringify(r)} ${out}`);
    })));

  // P4 — a quebra com corrida: a trava mudou entre a leitura e a quebra -> a nova fica. E a `.quebra` abandonada.
  const P4 = `const a = { v: 1, pid: ${pidMorto()}, arranque: "a" }, b = { v: 1, pid: ${pidMorto()}, arranque: "b" };
writeFileSync(join(D, "pesada"), JSON.stringify(b)); const morto = () => false;
const corrida = L.quebraSeMorto(D, a, morto), novaFicou = existsSync(join(D, "pesada"));
writeFileSync(join(D, "pesada.quebra"), ""); const ocupada = L.quebraSeMorto(D, b, morto);
const velho = (Date.now() - 120000) / 1000; utimesSync(join(D, "pesada.quebra"), velho, velho);
const abandonada = L.quebraSeMorto(D, b, morto), resto = readdirSync(D);
writeFileSync(join(D, "pesada"), JSON.stringify(b));
// Outro troca a \`.quebra\` enquanto eu estou dentro (o \`vivo\` corre la dentro): a dele fica.
// Por \`rename\` de um ficheiro novo: apagar e recriar pode dar o MESMO inode (o ext4 reutiliza-os), e a prova mentia.
const troca = () => { writeFileSync(join(D, "q.novo"), "outro"); renameSync(join(D, "q.novo"), join(D, "pesada.quebra")); return true; };
L.quebraSeMorto(D, b, troca);
R({ corrida, novaFicou, ocupada, abandonada, resto, alheiaFicou: existsSync(join(D, "pesada.quebra")) });`;
  comControlos("a quebra rele: a trava nova fica; uma `.quebra` recente espera, uma abandonada (> 60 s) sai", (cx, lib) => {
    const { r, out } = filho(lib, P4, envDe(cx));
    return [
      ...espera(r?.corrida === false && r?.novaFicou === true, `releitura: apagou a trava nova ${JSON.stringify(r)} ${out}`),
      ...espera(r?.ocupada === false, `.quebra recente: quebrou na mesma ${JSON.stringify(r)}`),
      ...espera(r?.abandonada === true && r?.resto?.length === 0, `abandonada: ${JSON.stringify(r)}`),
      ...espera(r?.alheiaFicou === true, `inode: a .quebra de outro foi apagada ${JSON.stringify(r)}`),
    ];
  }, [
    ["sem o inode, a `.quebra` de outro e apagada no fim", "    apagaSeFor(q, ino);\n", "    unlinkSync(q);\n", /^inode/],
    ["sem a releitura, a quebra apaga a trava nova", "if (!mesmoDono(lido, deNovo)) return false;", "", /^releitura/],
    ["sem a idade da `.quebra`, uma abandonada prende para sempre", "if (Date.now() - st.mtimeMs > QUEBRA_ABANDONADA_MS) apagaSeFor(q, st.ino);", "", /^abandonada/],
  ]);

  // P5 — ilegivel: lixo recente e ocupado; o mesmo lixo com mais de 10 min quebra-se.
  const P5 = `writeFileSync(join(D, "pesada"), "lixo"); const l1 = L.leTrava(D); const recente = L.quebraSeMorto(D, l1);
const velho = (Date.now() - 11 * 60000) / 1000; utimesSync(join(D, "pesada"), velho, velho);
R({ ilegivel: l1.ilegivel === true, recente, antigo: L.quebraSeMorto(D, L.leTrava(D)) });`;
  comControlos("uma trava ilegivel e ocupada; com mais de 10 min quebra-se", (cx, lib) => {
    const { r, out } = filho(lib, P5, envDe(cx));
    return [...espera(r?.ilegivel === true && r?.recente === false, `recente: ${JSON.stringify(r)} ${out}`), ...espera(r?.antigo === true, `idade: o lixo antigo ficou ${JSON.stringify(r)}`)];
  }, [["sem o ramo da idade, o lixo antigo fica ocupado", "deNovo.ilegivel ? deNovo.idadeMs <= ILEGIVEL_MS : vivo(deNovo)", "deNovo.ilegivel ? true : vivo(deNovo)", /^idade/]]);

  // P6 — a hora de arranque e a mesma em qualquer fuso e lingua (o `lstart` muda com os dois: medido a 27 dez).
  comControlos("a hora de arranque e igual com TZ=UTC0 e TZ=Asia/Tokyo (+ outra lingua)", (cx, lib) =>
    comDono((d) => {
      const h = (env) => filho(lib, `R({ h: L.arranqueDe(${d.pid}) });`, envDe(cx, env)).r?.h ?? null;
      const [utc, tokyo] = [h({ TZ: "UTC0", LC_ALL: "C" }), h({ TZ: "Asia/Tokyo", LC_ALL: "pt_PT.UTF-8" })];
      const cru = (tz) => execFileSync("ps", ["-o", "lstart=", "-p", String(d.pid)], { encoding: "utf8", env: { ...process.env, TZ: tz } }).trim();
      return [
        ...espera(utc !== null && utc === tokyo, `fuso: ${utc} vs ${tokyo}`),
        // A prova so prova se o `ps` cru MUDA com o fuso; senao a igualdade de cima era vacua.
        ...espera(cru("UTC0") !== cru("Asia/Tokyo"), "o ps cru nao muda com o fuso: a prova e vacua nesta maquina"),
      ];
    }), [["sem o `env` fixo, a hora muda com o fuso", 'env: { ...process.env, LC_ALL: "C", TZ: "UTC0" }', "env: process.env", /^fuso/]]);
  // A metade da LINGUA so prova onde o locale existe (um runner sem `pt_PT` cai em `C`): ai, SKIP visivel, e nao um verde.
  const lingua = comDono((d) => ["C", "pt_PT.UTF-8"].map((l) => execFileSync("ps", ["-o", "lstart=", "-p", String(d.pid)], { encoding: "utf8", env: { ...process.env, TZ: "UTC0", LC_ALL: l } }).trim()));
  if (lingua[0] === lingua[1]) {
    registarResultado("trava: a hora de arranque com outra lingua — SKIP: o locale pt_PT nao existe nesta maquina (o `ps` sai igual)", []);
  } else {
    comControlos("a hora de arranque e igual com LC_ALL=C e LC_ALL=pt_PT.UTF-8", (cx, lib) =>
      comDono((d) => {
        const h = (l) => filho(lib, `R({ h: L.arranqueDe(${d.pid}) });`, envDe(cx, { TZ: "UTC0", LC_ALL: l })).r?.h ?? null;
        const [c, pt] = [h("C"), h("pt_PT.UTF-8")];
        return espera(c !== null && c === pt, `lingua: ${c} vs ${pt}`);
      }), [["sem o `LC_ALL` fixo, a hora muda com a lingua", 'LC_ALL: "C", TZ: "UTC0" }', 'TZ: "UTC0" }', /^lingua/]]);
  }

  // P7 — a ordem de decisao, um ramo de cada vez.
  comControlos("1. no CI (sem a pasta das provas): calado, e nada escrito no `$HOME`; com a pasta, toma", (cx, lib) => {
    const ci = vez(cx, lib, { env: { CI: "1", [ENV_DIR]: undefined } });
    const comPasta = vez(cx, lib, { env: { CI: "1" } });
    return [...espera(ci.modo === "ci" && !existsSync(join(cx.home, ".cache")), `ci: ${ci.modo} ${ci.out}`), ...espera(comPasta.modo === "tomada", `ci+pasta: ${comPasta.modo}`)];
  }, [["sem o ramo do CI, o job toma a trava", 'if (emCI(env) && env[ENV_DIR] === undefined) return "ci";', "", /^ci:/]]);
  comControlos("2. reentrante pelo marcador de um dono vivo; o marcador de um morto nao (quebra e toma)", (cx, lib) =>
    comDono((d) => {
      escreveDono(cx.trava, d);
      const viva = vez(cx, lib, { env: { [ENV_MARCA]: `${d.pid}:${d.arranque}` } });
      const m = pidMorto();
      escreveDono(cx.trava, { pid: m, arranque: "x" });
      const morta = vez(cx, lib, { env: { [ENV_MARCA]: `${m}:x` } });
      return [...espera(viva.modo === "reentrante", `marca-viva: ${viva.code} ${viva.out}`), ...espera(morta.modo === "tomada", `marca-morta: ${morta.modo} ${morta.out}`)];
    }), [
    ["sem o marcador, o filho de quem tem a vez espera por ele", "m !== null && Number(m[1]) === dono.pid", "false && Number(m[1]) === dono.pid", /^marca-viva/],
    ["sem o `vivo`, o marcador de um morto prende a vez", "m[2] === dono.arranque && vivo(dono)", "m[2] === dono.arranque", /^marca-morta/],
  ]);
  comControlos("2. reentrante quando o dono e meu ancestral, sem marcador", (cx, lib) =>
    comDono((d) => {
      escreveDono(cx.trava, d);
      const r = vez(cx, lib, { procs: [EU("node x.mjs", d.pid), { pid: d.pid, ppid: 1, args: "sleep 120" }] });
      return espera(r.modo === "reentrante", `ancestral: ${r.code} ${r.out}`);
    }), [["sem o ramo do ancestral, o filho espera pelo pai", "if (meus.has(dono.pid) && dono.arranque !== DESCONHECIDO && vivo(dono)) return true;", "", /^ancestral/]]);
  comControlos("2. NAO e reentrante: o PID de uma trava orfa reutilizado por um ancestral (outra hora) — quebra e toma", (cx, lib) =>
    comDono((d) => {
      escreveDono(cx.trava, { pid: d.pid, arranque: "Mon Jan  1 00:00:00 2001" });
      const r = vez(cx, lib, { procs: [EU("node x.mjs", d.pid), { pid: d.pid, ppid: 1, args: "/bin/zsh" }] });
      return espera(r.modo === "tomada", `pid-reutilizado: ${r.modo} ${r.out}`);
    }), [["sem o `vivo` no ramo do ancestral, uma shell com o PID da orfa passa ao lado da trava", "dono.arranque !== DESCONHECIDO && vivo(dono)) return true;", "dono.arranque !== DESCONHECIDO) return true;", /^pid-reutilizado/]]);
  comControlos("3. sem `ps`: diz-se e segue, sem trava", (cx, lib) => {
    const r = vez(cx, lib, { semPs: true });
    return espera(r.modo === "sem-trava" && /WARN {2}sem trava \(sem ps\)/.test(r.out) && !r.ficou, `sem-ps: ${r.modo} ${r.out}`);
  }, [["sem o ramo do `ps`, rebenta ou espera", "if (procs === null) {", "if (false) {", /^sem-ps/]]);
  const SUITE_X = "node /r/.agent/scripts/tests/test-x.mjs";
  const fixture = (cx, lib, ancestral, env = { [ENV_DIR]: undefined }) => vez(cx, lib, { procs: [EU("node x.mjs", 77), { pid: 77, ppid: 1, args: ancestral }], env });
  comControlos("4. fixture: um ancestral `node` a correr uma suite; e nada escrito no `$HOME`", (cx, lib) => {
    const r = fixture(cx, lib, SUITE_X);
    return espera(r.modo === "fixture" && !existsSync(join(cx.home, ".cache")), `fixture: ${r.modo} ${r.out}`);
  }, [["sem o ramo da fixture, a suite toma a trava", 'if (env[ENV_DIR] === undefined && fixturePor(procs, process.pid)) return "fixture";', "", /^fixture/]]);
  comControlos("4. nao e fixture: uma shell que menciona a suite, a bateria, o proprio processo, ou com a pasta das provas", (cx, lib) => {
    const shell = fixture(cx, lib, `/bin/zsh -c ${SUITE_X}`);
    const bateria = fixture(cx, lib, "node /r/.agent/scripts/lib/suites-em-paralelo.mjs -- node .agent/scripts/tests/test-x.mjs");
    const proprio = vez(cx, lib, { procs: [EU(SUITE_X)], env: { [ENV_DIR]: undefined } });
    const pasta = fixture(cx, lib, SUITE_X, {});
    return [
      ...espera(shell.modo === "tomada", `shell: ${shell.modo}`),
      ...espera(bateria.modo === "tomada", `bateria: ${bateria.modo}`),
      ...espera(proprio.modo === "tomada", `proprio: ${proprio.modo}`),
      ...espera(pasta.modo === "tomada", `pasta: ${pasta.modo}`),
    ];
  }, [
    ["sem o `scriptDoNode`, a shell e a bateria passam a fixture", 'SUITE.test(scriptDoNode(p.args) ?? "")', "SUITE.test(p.args)", /^shell/],
    ["sem o `nunca o proprio`, uma suite toma-se a si como fixture", "p.pid !== meuPid && meus.has(p.pid)", "meus.has(p.pid)", /^proprio/],
    ["sem a pasta das provas a desligar o ramo, a prova da fixture salta a trava", "if (env[ENV_DIR] === undefined && fixturePor(", "if (fixturePor(", /^pasta/],
  ]);

  // P8 — o (b): so os externos fora de vigia fazem esperar; o vigia e a carga AVISAM depois de tomar.
  comControlos("(b) um `playwright test` externo faz esperar: sai 4, a trava sai, e o comando nunca se imprime", (cx, lib) => {
    const r = vez(cx, lib, { procs: [EU(), { pid: OUTRO, ppid: 1, args: PW }] });
    return espera(r.code === SAIDA_TRAVA.semEsperar && new RegExp(`OCUPADA {2}t: playwright test — PID ${OUTRO}, pasta`).test(r.out) && !r.out.includes(SEGREDO) && !r.ficou, `externo: ${r.code} ficou=${r.ficou} ${r.out}`);
  });
  comControlos("(b) nao fazem esperar: o `--ui`, um `vitest` em vigia, um `mutation-sweep` em espera, uma suite; o vigia AVISA", (cx, lib) => {
    const so = (args) => vez(cx, lib, { procs: [EU(), { pid: OUTRO, ppid: 1, args }] });
    const [ui, vitest, varredura, suite] = [so("node /x/.bin/playwright test --ui"), so("node /x/vitest/vitest.mjs"), so("node .agent/scripts/mutation-sweep.mjs"), so("node .agent/scripts/tests/test-y.mjs")];
    return [
      ...espera(ui.modo === "tomada" && /AVISO t: tenho a vez/.test(ui.out) && /playwright test em modo vigia .*PID 4194303/.test(ui.out), `ui: ${ui.modo} ${ui.out}`),
      ...espera(vitest.modo === "tomada" && /vitest em modo vigia/.test(vitest.out), `vitest: ${vitest.modo} ${vitest.out}`),
      // Nao espera por eles, mas diz-os: esperam pela vez, ou sao de uma versao sem a trava a correr ao lado.
      ...espera(varredura.modo === "tomada" && /AVISO t: tenho a vez; estes do template esperam por ela, ou sao de uma versao sem a trava/.test(varredura.out) && /mutation-sweep — PID 4194303/.test(varredura.out), `varredura: ${varredura.modo} ${varredura.out}`),
      ...espera(suite.modo === "tomada", `suite: ${suite.modo} ${suite.out}`),
    ];
  }, [
    ["sem o filtro `externo`, uma varredura em espera prende quem tem a vez", ".filter((a) => a.externo && !a.vigia)", ".filter((a) => !a.vigia)", /^varredura/],
    ["sem o aviso, uma varredura de uma versao sem a trava corre ao lado calada", "if (semVez.length > 0) {", "if (false) {", /^varredura/],
  ]);
  comControlos("a linha diz a hora LOCAL do `desde` (o JSON guarda-a em UTC)", (cx, lib) =>
    comDono((d) => {
      mkdirSync(cx.trava, { recursive: true });
      writeFileSync(join(cx.trava, TRAVA.ficheiro), JSON.stringify({ v: 1, pid: d.pid, arranque: d.arranque, tipo: "x", pasta: "/p", desde: "2026-01-01T00:05:00.000Z" }));
      const r = vez(cx, lib, { env: { TZ: "Asia/Tokyo" } });
      return espera(r.code === 4 && /desde 09:05/.test(r.out), `local: ${r.code} ${r.out}`);
    }), [["com a hora UTC, Toquio le 00:05", "String(d.getHours())", "String(d.getUTCHours())", /^local/]]);
  registarResultado("trava: depois de tomar, a carga com o CPU ocupado AVISA (sem esperar); so a do sistema, calado", numaCaixa((cx) => {
    const cheia = vez(cx, LIB, { env: { MACHINE_MAX_LOAD: "0", MACHINE_MIN_FREE_CORES: "1000" } });
    const sistema = vez(cx, LIB, { env: { MACHINE_MAX_LOAD: "0", MACHINE_MIN_FREE_CORES: "0" } });
    return [
      ...espera(cheia.modo === "tomada" && /AVISO t: tenho a vez/.test(cheia.out) && /carga de 1 min .*e so 0 de \d+ nucleos livres/.test(cheia.out), `cheia: ${cheia.out}`),
      ...espera(sistema.modo === "tomada" && !/AVISO/.test(sistema.out), `sistema: ${sistema.out}`),
    ];
  }));

  esperaPelaBateria();
}

const BATERIA = (lib) => join(lib, "suites-em-paralelo.mjs");
/** Um projeto com uma suite falsa que deixa `correu` ao correr, e o `ps` falso (com `linhas`) a frente no `PATH`. */
function projeto(cx, linhas) {
  const proj = join(cx.raiz, "proj");
  mkdirSync(join(proj, ".agent/scripts/tests"), { recursive: true });
  writeFileSync(join(proj, ".agent/scripts/tests/test-a.mjs"), 'import { writeFileSync } from "fs";\nwriteFileSync("correu", "x");\n');
  return { proj, PATH: `${psFalso(cx.raiz, linhas)}:${process.env.PATH}`, correu: () => existsSync(join(proj, "correu")) };
}
const SUITE_A = ["--", "node", ".agent/scripts/tests/test-a.mjs"];
function bateria(cx, lib, args, env, p) {
  const r = spawnSync(process.execPath, [BATERIA(lib), ...args], { cwd: p.proj, encoding: "utf8", env: envDe(cx, { PATH: p.PATH, GITHUB_ACTIONS: "", ...env }), timeout: 20000 });
  return { code: r.status, out: `${r.stdout}${r.stderr}`, ficou: existsSync(join(cx.trava, TRAVA.ficheiro)) };
}

/** O SIGINT a meio da espera: devolve o codigo, se a trava existia DURANTE e se ficou, e se saiu no prazo. */
function interrompe(cx, lib, p) {
  const prog = `import { spawn } from "child_process"; import { existsSync } from "fs";
const T = ${JSON.stringify(join(cx.trava, TRAVA.ficheiro))};
const c = spawn(process.execPath, ${JSON.stringify([BATERIA(lib), ...SUITE_A])}, { cwd: ${JSON.stringify(p.proj)}, env: ${JSON.stringify(envDe(cx, { PATH: p.PATH, GITHUB_ACTIONS: "" }))} });
let out = "", durante = null, matou = false;
const seguro = setTimeout(() => c.kill("SIGKILL"), 15000);
c.stdout.on("data", (d) => { out += d; if (durante === null && out.includes("ESPERA")) { durante = existsSync(T); c.kill("SIGINT"); setTimeout(() => { matou = true; c.kill("SIGKILL"); }, 5000); } });
const code = await new Promise((r) => c.on("close", (k) => r(k)));
clearTimeout(seguro);
console.log(JSON.stringify({ code, durante, matou, ficou: existsSync(T), out }));
process.exit(0);`;
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", prog], { encoding: "utf8", timeout: 30000 }));
}

// P9 e P12 — pela bateria (um script real), com o `ps` falso a listar um `playwright` externo (P9) ou nada (P12).
function esperaPelaBateria() {
  comControlos("bateria: `--sem-esperar` sai 4 com a linha (sem o comando); o limite sai 6; a trava sai; a suite nao corre", (cx, lib) => {
    const p = projeto(cx, [`${OUTRO} 1 ${PW}`]);
    const ja = bateria(cx, lib, ["--sem-esperar", ...SUITE_A], {}, p);
    const limite = bateria(cx, lib, SUITE_A, { [ENV_MAX]: "0.01" }, p);
    return [
      ...espera(ja.code === 4 && /OCUPADA {2}suites-em-paralelo: playwright test — PID 4194303/.test(ja.out) && !ja.out.includes(SEGREDO) && !ja.ficou, `ja: ${ja.code} ${ja.out}`),
      ...espera(limite.code === 6 && /ESPERA {2}suites-em-paralelo: .*Ctrl-C para desistir[\s\S]*LIMITE/.test(limite.out) && !limite.ficou, `limite: ${limite.code} ${limite.out}`),
      ...espera(!p.correu(), "a suite correu"),
    ];
  });
  comControlos("bateria: o Ctrl-C a meio da espera sai 130 e liberta a trava que segurava", (cx, lib) => {
    const r = interrompe(cx, lib, projeto(cx, [`${OUTRO} 1 ${PW}`]));
    // O sinal e a libertacao so se afirmam com o SIGINT dado a meio da espera: sem ele, nenhum controlo reprova "por acaso".
    if (r.durante !== true) return [`durante: a trava nao estava tomada durante a espera (ou a ESPERA nunca veio): ${r.out}`];
    return [...espera(r.code === 130 && !r.matou, `sinal: ${r.code} matou=${r.matou} ${r.out}`), ...espera(!r.ficou, "liberta: a trava ficou")];
  }, [
    ["com a espera sincrona, o Ctrl-C nao termina no prazo", "await dorme(Math.min(SONDA_MS, resta));", "Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.min(SONDA_MS, resta));", /^sinal/],
    ["sem os handlers da espera, o Ctrl-C deixa a trava", "process.on(s, h);", "void h;", /^liberta/],
  ]);
  comControlos("bateria: reentrante pelo marcador herdado de um dono vivo (nao ancestral) — corre a suite", (cx, lib) =>
    comDono((d) => {
      escreveDono(cx.trava, d);
      const p = projeto(cx, []);
      const r = bateria(cx, lib, ["--sem-esperar", ...SUITE_A], { [ENV_MARCA]: `${d.pid}:${d.arranque}` }, p);
      const semMarca = bateria(cx, lib, ["--sem-esperar", ...SUITE_A], {}, p);
      return [...espera(r.code === 0 && p.correu(), `reentrante: ${r.code} ${r.out}`), ...espera(semMarca.code === 4, `sem marcador: ${semMarca.code} ${semMarca.out}`)];
    }), [["sem o marcador, o filho de quem tem a vez fica de fora", "m !== null && Number(m[1]) === dono.pid", "false && Number(m[1]) === dono.pid", /^reentrante/]]);
}
