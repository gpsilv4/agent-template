/**
 * A trava entre projetos (#648): o FICHEIRO da trava, quando nao e o que se espera — P13 da Fase 0 v4 e os achados do
 * 3.o leitor. Uma pasta que nao se pode usar, um symlink no lugar da trava, da `.quebra` ou do temporario, um JSON
 * partilhado com escapes de terminal: cada um diz-se e segue, ou quebra-se, e nunca pendura nem escreve fora da pasta.
 *
 * NAO e um entry point: o `test-guards.mjs` descobre este modulo e chama `registar()`. Cada prova corre num filho (ver
 * `harness/trava-caixa.mjs`); cada controlo e uma copia da lib com UM sitio mutado, que tem de reprovar na sua assercao.
 */
import { lutimesSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "fs";
import { join } from "path";
import { pathToFileURL } from "url";
import { EU, comControlos, comDono, escreveDono, espera, filho, envDe, pidMorto, troca, vez } from "./harness/trava-caixa.mjs";
import { registarResultado } from "./harness/test-harness.mjs";
import { literalEmRegex } from "../lib/regex-literal.mjs";
import { ENV_DIR, TRAVA } from "../lib/trava.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-trava-ficheiro.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

const SEM_ISFILE = ['    if (!st.isFile()) return { erro: "nao e um ficheiro" };\n', ""];

export function registar() {
  // O `troca` dos controlos recusa um sitio ausente ou repetido: sem isso, um mutante cuja string envelheceu nao muda
  // nada, e o "controlo" ficava vermelho por outra razao ou verde por nenhuma (o par no `pares-harnesses.mjs`).
  const recusa = (de) => {
    try {
      troca("a b a", de, "z");
      return false;
    } catch {
      return true;
    }
  };
  registarResultado("trava: o `troca` dos controlos recusa um sitio ausente ou repetido", [
    ...espera(recusa("x"), "ausente: trocou um sitio que nao existe"),
    ...espera(recusa("a"), "repetido: trocou um sitio que aparece duas vezes"),
    ...espera(!recusa("b"), "unico: recusou um sitio unico"),
  ]);

  // P13 — sem trava: uma pasta que nao se pode usar diz-se e segue, nunca bloqueia.
  comControlos("sem trava: um ficheiro no lugar da pasta (EEXIST) diz-se e segue", (cx, lib) => {
    rmSync(cx.trava, { recursive: true });
    writeFileSync(cx.trava, "um ficheiro");
    const r = vez(cx, lib);
    return espera(r.code === 0 && r.modo === "sem-trava" && /WARN {2}sem trava \(EEXIST em /.test(r.out), `eexist: ${r.code} ${r.modo} ${r.out}`);
  }, [["o EEXIST do mkdir como `ocupada`, espera por um ficheiro", "    return { semTrava: err.code ?? String(err) };\n  }\n  const tmp", '    return err.code === "EEXIST" ? { ocupada: true } : { semTrava: err.code ?? String(err) };\n  }\n  const tmp', /^eexist/]]);

  comControlos("sem trava: `AGENT_TEMPLATE_TRAVA_DIR` vazio diz-se e segue", (cx, lib) => {
    const r = vez(cx, lib, { env: { [ENV_DIR]: "" } });
    return espera(r.code === 0 && r.modo === "sem-trava" && /WARN {2}sem trava \(AGENT_TEMPLATE_TRAVA_DIR vazio\)/.test(r.out), `vazio: ${r.code} ${r.out}`);
  }, [["a pasta vazia como uma pasta", 'return env[ENV_DIR] === "" ? { erro: `${ENV_DIR} vazio` } : { dir: env[ENV_DIR] };', "return { dir: env[ENV_DIR] };", /^vazio/]]);

  // Uma pasta no lugar da trava nunca se quebraria: diz-se pelo que e, e segue.
  comControlos("sem trava: uma pasta no lugar da trava diz `nao e um ficheiro` e segue", (cx, lib) => {
    mkdirSync(join(cx.trava, TRAVA.ficheiro));
    const r = vez(cx, lib, { procs: [EU()] });
    return espera(r.code === 0 && r.modo === "sem-trava" && /WARN {2}sem trava \(nao e um ficheiro ao ler .*pesada\)/.test(r.out), `pasta: ${r.code} ${r.modo} ${r.out}`);
  }, [["sem o `isFile`, a pasta diz-se por um codigo (EISDIR)", ...SEM_ISFILE, /^pasta/]]);

  // O achado medio do 3.o leitor: um symlink pendente da `EEXIST` ao `link` e `ENOENT` a leitura — o ciclo voltava a
  // tentar para sempre, a 100% de CPU e calado. Agora e `{erro}`, como uma pasta.
  comControlos("sem trava: um symlink pendente no lugar da trava diz-se e segue (nunca roda calado)", (cx, lib) => {
    symlinkSync(join(cx.raiz, "nada"), join(cx.trava, TRAVA.ficheiro));
    const r = vez(cx, lib, { procs: [EU()] });
    return espera(r.code === 0 && r.modo === "sem-trava" && /nao e um ficheiro ao ler/.test(r.out), `symlink: ${r.code} ${r.modo} ${r.out}`);
  }, [["sem o `isFile`, o symlink pendente le-se como `null` e espera por ninguem", ...SEM_ISFILE, /^symlink/]]);

  // Uma `.quebra` que e um symlink pendente: com `stat` nunca envelhecia (ENOENT), e a trava de um morto ficava para sempre.
  comControlos("uma `.quebra` abandonada que e um symlink pendente envelhece, e a trava do morto quebra-se", (cx, lib) => {
    escreveDono(cx.trava, { pid: pidMorto(), arranque: "x" });
    const q = join(cx.trava, TRAVA.quebra);
    symlinkSync(join(cx.raiz, "nada"), q);
    const velho = Date.now() / 1000 - 120;
    lutimesSync(q, velho, velho);
    const r = vez(cx, lib, { procs: [EU()] });
    return espera(r.code === 0 && r.modo === "tomada", `quebra: ${r.code} ${r.modo} ${r.out}`);
  }, [["a idade da `.quebra` lida atraves do symlink (como o `stat`)", "const st = lstatSync(q);", "readFileSync(q); const st = lstatSync(q);", /^quebra/]]);

  // Um `pesada.<o meu pid>.tmp` que ja la esta como symlink (numa pasta partilhada): escrever por cima reescrevia o alvo.
  comControlos("um temporario que ja e um symlink sai primeiro: o alvo fica intacto", (cx, lib) => {
    const corpo =
      `const v = join(D, "..", "vitima"); writeFileSync(v, "intacto");\n` +
      `symlinkSync(v, join(D, L.TRAVA.ficheiro + "." + process.pid + ".tmp"));\n` +
      `const modo = await L.esperaVez("t", { argv: ["--sem-esperar"], ps: () => [], nucleosLivres: () => 0 });\n` +
      `R({ modo, v: readFileSync(v, "utf8") });`;
    const { code, out, r } = filho(lib, corpo, envDe(cx));
    return espera(code === 0 && r?.modo === "tomada" && r?.v === "intacto", `vitima: ${code} ${JSON.stringify(r)} ${out}`);
  }, [["escrever o temporario por cima, a seguir o symlink", '    rmTmp(tmp);\n    try {\n      writeFileSync(tmp, JSON.stringify(eu), { flag: "wx" });', "    try {\n      writeFileSync(tmp, JSON.stringify(eu));", /^vitima/]]);

  // O JSON e partilhado por todos os projetos da maquina: um `tipo` ou uma `pasta` com escapes nunca chegam crus ao ecra.
  comControlos("o `tipo` e a `pasta` de outro saem sem caracteres de controlo", (cx, lib) =>
    comDono((d) => {
      const json = { v: TRAVA.v, pid: d.pid, arranque: d.arranque, tipo: "x\x1b[31mvermelho\nfalso", pasta: "\x1b]0;titulo\x07", desde: new Date().toISOString() };
      writeFileSync(join(cx.trava, TRAVA.ficheiro), JSON.stringify(json));
      const r = vez(cx, lib, { procs: [EU()] });
      const linha = r.out.split("\n").find((l) => l.includes("OCUPADA")) ?? "";
      const ok = r.code === 4 && linha.includes("x?[31mvermelho?falso") && linha.includes("pasta ?]0;titulo?") && !/[\x00-\x09\x0b-\x1f\x7f]/.test(r.out);
      return espera(ok, `escape: ${r.code} ${JSON.stringify(r.out)}`);
    }), [["o campo sem limpar", '.replace(/[\\x00-\\x1f\\x7f]/g, "?")', "", /^escape/]]);

  // O aviso depois de tomar e para quem corre AO LADO: nao uma suite, nem o que ela lanca (uma fixture).
  comControlos("o AVISO de pesados do template deixa de fora uma suite e as fixtures dela", (cx, lib) => {
    const procs = [
      EU(),
      { pid: 4194301, ppid: 1, args: "node /r/.agent/scripts/tests/test-guards.mjs" },
      { pid: 4194302, ppid: 4194301, args: "node /f/.agent/scripts/mutation-sweep.mjs" },
      { pid: 4194303, ppid: 1, args: "node /r/.agent/scripts/simulate-derived.mjs" },
    ];
    const r = vez(cx, lib, { procs });
    const ok = r.modo === "tomada" && /simulate- — PID 4194303/.test(r.out) && !/PID 419430[12]/.test(r.out);
    return espera(ok, `semvez: ${r.modo} ${r.out}`);
  }, [["sem o filtro, a suite e a fixture dela aparecem como se corressem ao lado", '!a.externo && !SUITE.test(scriptDoNode(a.args) ?? "") && !fixturePor(procs, a.pid)', "!a.externo", /^semvez/]]);

  // O `lstart` do macOS e do Linux poe dois espacos antes de um dia com um digito: a hora tem de se ler na mesma.
  comControlos("a hora de arranque com dois espacos (`Dec  1`) le-se: 3 s e o mesmo, 60 s e outro", (cx, lib) => {
    const corpo =
      `const dono = { pid: process.pid, arranque: "Mon Dec  1 10:00:00 2025" };\n` +
      `R({ perto: L.donoVivo(dono, () => "Mon Dec  1 10:00:03 2025"), longe: L.donoVivo(dono, () => "Mon Dec  1 10:01:00 2025") });`;
    const { r, out } = filho(lib, corpo, envDe(cx));
    return espera(r?.perto === true && r?.longe === false, `dois-espacos: ${JSON.stringify(r)} ${out}`);
  }, [["sem a tolerancia, os dois espacos so passavam com o texto igual", "Math.abs(ta - tb) <= TOLERANCIA_ARRANQUE_MS", "false", /^dois-espacos/]]);

  // A linha de uma trava ilegivel diz ONDE esta (para a apagar a mao) e quando se quebra sozinha.
  comControlos("a trava ilegivel diz o caminho e a hora a que se quebra", (cx, lib) => {
    writeFileSync(join(cx.trava, TRAVA.ficheiro), "lixo");
    const r = vez(cx, lib, { procs: [EU()] });
    const re = new RegExp(`OCUPADA {2}t: uma trava ilegivel em ${literalEmRegex(join(cx.trava, TRAVA.ficheiro))} \\(ha 0 min; quebra-se sozinha as \\d\\d:\\d\\d\\)`);
    return espera(r.code === 4 && re.test(r.out), `ilegivel: ${r.code} ${r.out}`);
  }, [["a linha sem o caminho", "uma trava ilegivel em ${join(dir, TRAVA.ficheiro)} (ha", "uma trava ilegivel (ha", /^ilegivel/]]);

  // 4.o leitor — uma pasta no lugar da `.quebra` nunca sairia, e o dono morto ficava para sempre: diz-se e segue.
  comControlos("sem trava: uma pasta no lugar da `.quebra` diz-se e segue", (cx, lib) => {
    escreveDono(cx.trava, { pid: pidMorto(), arranque: "x" });
    mkdirSync(join(cx.trava, TRAVA.quebra));
    const r = vez(cx, lib, { procs: [EU()] });
    return espera(r.code === 0 && r.modo === "sem-trava" && /WARN {2}sem trava \(pesada\.quebra nao e um ficheiro em /.test(r.out), `quebra-pasta: ${r.code} ${r.modo} ${r.out}`);
  }, [["sem o tipo da `.quebra`, a pasta e uma vez ocupada para sempre", "    if (!st.isFile() && !st.isSymbolicLink()) return { erro: `${TRAVA.quebra} nao e um ficheiro` };\n", "", /^quebra-pasta/]]);

  // ... e uma pasta com o nome do MEU temporario: o `wx` da EEXIST, que nao e "ocupada" (esperava-se por ninguem).
  comControlos("sem trava: uma pasta com o nome do temporario diz-se e segue", (cx, lib) => {
    const corpo =
      `mkdirSync(join(D, L.TRAVA.ficheiro + "." + process.pid + ".tmp"));\n` +
      `const modo = await L.esperaVez("t", { argv: ["--sem-esperar"], ps: () => [], nucleosLivres: () => 0 });\nR({ modo });`;
    const { code, out, r } = filho(lib, corpo, envDe(cx));
    return espera(code === 0 && r?.modo === "sem-trava" && /WARN {2}sem trava \(EEXIST no temporario em /.test(out), `tmp-pasta: ${code} ${JSON.stringify(r)} ${out}`);
  }, [["o EEXIST do temporario como `ocupada`", "      return { semTrava: `${err.code ?? String(err)} no temporario` };", "      throw err;", /^tmp-pasta/]]);

  // 4.o leitor — suspenso dentro da `.quebra` mais de 60 s: outro deu-a por abandonada e tomou a vez. Ao voltar, a
  // trava nova dele fica (apaga-se pelo inode lido), e com a `.quebra` ja nao minha recua-se.
  const SUSPENSO = `const d = JSON.stringify({ v: 1, pid: ${pidMorto()}, arranque: "d" }), B = JSON.stringify({ v: 1, pid: process.pid, arranque: "b" });
const novo = (f, s) => { writeFileSync(join(D, "x.novo"), s); renameSync(join(D, "x.novo"), join(D, f)); };
writeFileSync(join(D, "pesada"), d);
L.quebraSeMorto(D, L.leTrava(D), () => { novo("pesada", B); return false; });
const ficouB = readFileSync(join(D, "pesada"), "utf8") === B;
novo("pesada", d);
const soQuebra = L.quebraSeMorto(D, L.leTrava(D), () => { novo("pesada.quebra", "B"); return false; });
R({ ficouB, soQuebra, ficouD: existsSync(join(D, "pesada")) });`;
  comControlos("suspenso dentro da `.quebra`: a trava nova de outro fica, e a `.quebra` alheia faz recuar", (cx, lib) => {
    const { r, out } = filho(lib, SUSPENSO, envDe(cx));
    return [
      ...espera(r?.ficouB === true, `trava-nova: a de outro foi apagada pelo nome ${JSON.stringify(r)} ${out}`),
      ...espera(r?.soQuebra === false && r?.ficouD === true, `quebra-alheia: quebrou com a .quebra de outro ${JSON.stringify(r)}`),
    ];
  }, [
    ["a trava apagada pelo nome", "    apagaSeFor(join(dir, TRAVA.ficheiro), deNovo.ino);", "    unlinkSync(join(dir, TRAVA.ficheiro));", /^trava-nova/],
    ["sem confirmar que a `.quebra` ainda e minha", "    if (lstatSync(q).ino !== ino) return false;\n", "", /^quebra-alheia/],
  ]);

  // 4.o leitor — com a hora `?` o dono conta sempre vivo: um PID reutilizado por uma shell ancestral nao e reentrancia.
  // O marcador herdado (pid e hora, como foram gravados) continua a valer.
  comControlos("a reentrancia por ancestral exige a hora lida; o marcador vale com `?`", (cx, lib) => {
    const corpo = `const s = new Set([77]), v = () => true;
R({ interrogacao: L.ehReentrante({}, { pid: 77, arranque: "?" }, s, v), lida: L.ehReentrante({}, { pid: 77, arranque: "x" }, s, v),
  marca: L.ehReentrante({ [L.ENV_MARCA]: "77:?" }, { pid: 77, arranque: "?" }, new Set(), v) });`;
    const { r, out } = filho(lib, corpo, envDe(cx));
    return espera(r?.interrogacao === false && r?.lida === true && r?.marca === true, `reentrante: ${JSON.stringify(r)} ${out}`);
  }, [["um ancestral com a hora `?` passa por reentrante", "meus.has(dono.pid) && dono.arranque !== DESCONHECIDO && vivo(dono)", "meus.has(dono.pid) && vivo(dono)", /^reentrante/]]);
}
