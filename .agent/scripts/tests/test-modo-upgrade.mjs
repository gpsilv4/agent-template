#!/usr/bin/env node
/**
 * Testes do MODO PARCIAL do `/upgrade` (#429) — {{PROJECT_NAME}}
 *
 * Prova quatro coisas, cada uma com o seu controlo (o mesmo texto mutado de UMA forma tem de dar vermelho):
 *   1. a regra do modo (`lib/modo-upgrade.mjs`): as seis linhas da tabela, e um `modo:` que nao e nenhum dos dois;
 *   2. o §4 CORRIDO (o bloco `bash` tirado do ficheiro como texto: o do `upgrade.md`, ou, numa marca parcial, o do
 *      `upgrade-parcial.md` §6, #723), que chama o `grava-marca.mjs` (#722): a marca sai pela ordem canonica, com o
 *      `modo:` mantido e a `fronteira:` decidida pela flag, e a extracao do §1 (tambem tirada do ficheiro) le o SHA NOVO; recusa uma marca com o que o formato nao tem; o `--bootstrap` e o `--processo`, com um
 *      `gh` falso e o template local por `insteadOf` (sem rede). Os controlos mutam o escritor, um sitio de cada vez;
 *   3. a ORDEM do `src/docs/upgrade-parcial.md`: a pergunta, o que vem, a fronteira, o CI, medir, as notas;
 *   4. o FECHO: a lista "o que vem" cobre tudo o que os hooks, o `commit-msg`, o `check-backlog` e o `minutos-ci`
 *      leem (`harness/fecho-parcial.mjs`), e o tokenizer nao toma um comentario ou uma regex por um caminho.
 * Os casos do simulador (o que o `simulate-upgrade --projeto` diz em cada modo) estao no `tests-medida-2b-modo.mjs`.
 *
 * Num derivado, as partes 3 e 4 SKIP (com ou sem o doc); no template sao exigidas (`TP15`). Num derivado sem o §6 do
 * `upgrade-parcial.md`, o §4 parcial da parte 2 e o do `upgrade.md` com a flag, e uma NOTE di-lo (o harness).
 *
 *   node .agent/scripts/tests/test-modo-upgrade.mjs
 */
import { spawnSync } from "child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { modoDaMarca, modoDoProjeto, mensagemDoModo } from "../lib/modo-upgrade.mjs";
import { WORKFLOWS_DO_TEMPLATE, WORKFLOWS_MINIMO } from "../lib/marca.mjs";
import { ehDerivado } from "../lib/derivado.mjs";
import { leOuNull } from "../lib/ficheiros.mjs";
import { ISENCOES, listaDoDoc, literaisDe, problemasDoFecho } from "./harness/fecho-parcial.mjs";
import { gitIsolado } from "./harness/git-isolado.mjs";
import { UPGRADE, PARCIAL, GRAVA, blocoDo4, blocoParcial, extracaoDo1, le1, git, escreve, comEscritor, MARCA_ANTIGA, montaTpl, corre4, hoje } from "./harness/modo-upgrade-fixtura.mjs";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const ler = (p) => leOuNull(join(ROOT, p));
const DOC = "src/docs/upgrade-parcial.md";

let passed = 0;
const falhas = [];
function caso(nome, fn) {
  let p;
  try {
    p = fn() ?? [];
  } catch (err) {
    p = [`rebentou: ${err instanceof Error ? err.message : String(err)}`];
  }
  if (p.length === 0) {
    passed++;
    console.log(`  PASS  ${nome}`);
  } else {
    falhas.push(nome);
    console.log(`  FAIL  ${nome}`);
    for (const m of p) console.log(`          ${m}`);
  }
}
const espera = (cond, msg) => (cond ? [] : [msg]);

// --- 1. A regra ---

const LINHAS = [
  ["modo: parcial\n", false, "parcial"],
  ["modo: parcial\n", true, "contradicao"],
  ["modo: completo\n", true, "completo"],
  ["modo: completo\n", false, "contradicao"],
  ["", true, "completo"],
  ["", false, "parcial"],
  ["modo: outro\n", true, "contradicao"],
  // #508: uma linha `modo:` que existe e nao se le e uma contradicao, e nao "sem `modo:`" (`TP2`). Os controlos sao as
  // linhas `modo: parcial` acima, e o `modo: parcial  ` com espacos no fim do caso a seguir.
  ["modo: parcial (sem a maquinaria — decisao de out)\n", false, "contradicao"],
  ["modo: parcial (sem a maquinaria — decisao de out)\n", true, "contradicao"],
  ["modo:\n", false, "contradicao"],
];
for (const [extra, temGuardTests, quer] of LINHAS) {
  caso(`regra: ${extra.trim() || "sem modo:"} + ${temGuardTests ? "com" : "sem"} o job -> ${quer}`, () => {
    const r = modoDoProjeto({ marca: `commit: abc1234\n${extra}`, temGuardTests });
    return [...espera(r.modo === quer, `deu ${r.modo}`), ...espera(r.porque.length > 0, "sem porque")];
  });
}
caso("regra: o `modo:` le-se da sua linha (espacos no fim; nao de outra linha que o mencione)", () => [
  ...espera(modoDaMarca("commit: x\nmodo: parcial  \n") === "parcial", "com espacos no fim"),
  ...espera(modoDaMarca("nota: o modo: parcial e daqui a um mes\n") === null, "leu o modo do meio de outra linha"),
  ...espera(modoDaMarca(null) === null, "sem marca"),
  ...espera(modoDaMarca("modo: parcial (porque)\n") === "parcial (porque)", "a linha com texto a seguir devia ler-se inteira (#508)"),
]);
caso("regra: uma linha `modo:` que nao se le diz a linha, e manda corrigir SO a marca, nunca o ci.yml (#508)", () => {
  const r = modoDoProjeto({ marca: "commit: abc1234\nmodo: parcial (porque)\n", temGuardTests: false });
  const msg = mensagemDoModo(r);
  return [
    ...espera(r.porque.includes("`modo: parcial (porque)`") && r.porque.includes("o porque vai para o `decisions.md`"), `porque: ${r.porque}`),
    ...espera(msg.includes("Corrigir SO a marca") && !msg.includes("ou o ci.yml"), `mensagem: ${msg}`),
  ];
});
caso("controlo: uma contradicao verdadeira (marca contra disco) continua a nomear o ci.yml (#508)", () => {
  const msg = mensagemDoModo(modoDoProjeto({ marca: "commit: abc1234\nmodo: parcial\n", temGuardTests: true }));
  return espera(msg.includes("contradizem-se") && msg.includes("ou o ci.yml"), `mensagem: ${msg}`);
});
caso("regra: um espaco nao separavel colado depois do valor nao vira contradicao (#508)", () =>
  espera(modoDaMarca("modo: parcial\u00a0\n") === "parcial", `leu ${JSON.stringify(modoDaMarca("modo: parcial\u00a0\n"))}`));
caso("regra: a mensagem do parcial nomeia o doc e as duas verificacoes a mao; a da contradicao diz-se", () => {
  const p = mensagemDoModo({ modo: "parcial", porque: "x" });
  const c = mensagemDoModo({ modo: "contradicao", porque: "y" });
  return [
    ...espera(/nada medido/.test(p) && p.includes("src/docs/upgrade-parcial.md") && p.includes("test-hooks.mjs") && p.includes(".githooks/commit-msg") && p.includes("check-backlog"), `parcial: ${p}`),
    ...espera(/contradizem-se: y/.test(c), `contradicao: ${c}`),
  ];
});

// --- 2. O §4 corrido: o `grava-marca.mjs` (#722) ---

/** Os problemas da marca escrita pelo §4 a partir da `MARCA_ANTIGA`. */
function problemasDo4(opts = {}) {
  const x = corre4(opts);
  if (x.erro) return [x.erro];
  if (x.r.status !== 0) return [`o §4 saiu ${x.r.status}: ${x.r.stderr}`];
  const quer = [`commit: ${x.sha}`, "versao: v9.9.9", `template: ${opts.origin ? "https://github.com/dono/tpl.git" : x.tpl}`, `data: ${hoje()}`, "processo: minimo", "modo: parcial", "fronteira: v0.61.0"];
  return [
    ...espera(x.marca === quer.join("\n") + "\n", `a marca escrita nao e a esperada:\n${x.marca}\n  esperava:\n${quer.join("\n")}`),
    ...espera(x.lido === x.sha, `o §1 leu \`${x.lido}\` da marca escrita, e nao o SHA novo \`${x.sha}\``),
    ...espera(x.versao === "v9.9.9", `o §1 leu a versao \`${x.versao}\``),
    ...espera(x.tv === null, "o `.agent/TEMPLATE_VERSION` ficou no projeto"),
  ];
}
caso("§4: o `grava-marca` reescreve a marca antiga pela ordem canonica, mantem o `modo:` e (por aplicar) a `fronteira:`, e o §1 le o SHA novo", () => problemasDo4());
caso("§4: corrido duas vezes da o mesmo (le a marca que escreveu)", () => problemasDo4({ vezes: 2 }));
// Um `GIT_DIR` herdado (de um hook, de um simulador) apontava o `git` das fixtures e o do §4 para outro repo (#611, #723).
// O `GIT_DIR` vai so no ambiente de um processo filho, que corre o §4 pelo harness: esta suite nao lhe toca.
caso("§4: um `GIT_DIR` herdado nao chega as fixtures nem ao §4 corrido", () => {
  const fora = mkdtempSync(join(tmpdir(), "modo-upgrade-test-"));
  try {
    const harness = join(import.meta.dirname, "harness/modo-upgrade-fixtura.mjs");
    const filho = `import { corre4 } from ${JSON.stringify(harness)}; const x = corre4(); process.stdout.write(x.r?.status === 0 ? x.marca : String(x.erro ?? x.r?.stderr));`;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", filho], { encoding: "utf8", env: { ...process.env, GIT_DIR: join(fora, "nao-e-este-repo") } });
    return espera(r.status === 0 && /^commit: [0-9a-f]{40}$/m.test(r.stdout), `saiu ${r.status}: ${r.stdout || r.stderr}`);
  } finally {
    rmSync(fora, { recursive: true, force: true });
  }
});
caso("§4: sem o essencial `upgrade` avisa e grava na mesma (#529; controlo: com os cinco, calado)", () => [corre4({ ws: WORKFLOWS_MINIMO.slice(0, -1) }), corre4()].flatMap((x, i) => espera(x.r?.status === 0 && /AVISO grava-marca: faltam essenciais: `upgrade` —/.test(x.r.stdout) === (i === 0) && /^processo: /m.test(x.marca), `${i ? "controlo, com os cinco" : "sem o upgrade"}: ${x.erro ?? x.r.stdout}`)));
caso("§4: um `origin` em ssh grava-se `https://…/<repo>.git`", () => problemasDo4({ origin: "git@github.com:dono/tpl" }));
caso("§4: o token de um clone privado (`https://x:token@…`) nao vai para a marca", () => problemasDo4({ origin: "https://x-access-token:segredo@github.com/dono/tpl.git" }));
/** `fn` numa pasta temporaria, apagada no fim. */
const numaPasta = (fn) => {
  const raiz = mkdtempSync(join(tmpdir(), "modo-upgrade-test-"));
  try {
    return fn(raiz);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
};
/** O que o §1 le de uma marca escrita a mao. */
const le1Marca = (texto, linha = extracaoDo1(UPGRADE) ?? "") => numaPasta((raiz) => (escreve(raiz, { ".agent/.template-version": texto }), le1(linha, "SHA", raiz)));
// O `throw` do `git()` das fixtures: sem ele, um `rev-parse` falhado dava um SHA vazio, e o caso seguia sobre nada.
caso("fixtura: um `git` que falha lanca o erro, e nao devolve vazio", () => numaPasta((raiz) => {
  try {
    return [`devolveu ${JSON.stringify(git(raiz, "rev-parse", "--verify", "nao-existe-esta-ref"))}`];
  } catch (e) {
    return /^git rev-parse --verify nao-existe-esta-ref: /.test(e instanceof Error ? e.message : "") ? [] : [`outro erro: ${e}`];
  }
}));
const UNS = "1".repeat(40);
caso("§1: numa marca de antes do #722, le o `commit:` e nao a palavra hex do caminho", () => {
  const antigo = le1Marca(MARCA_ANTIGA, "SHA=$(grep -oE '\\b[0-9a-f]{7,40}\\b' .agent/.template-version | head -1)");
  return [...espera(le1Marca(MARCA_ANTIGA) === UNS, `o §1 leu \`${le1Marca(MARCA_ANTIGA)}\``), ...espera(antigo === "abc1234def", `controlo: o \`grep\` de antes do #722 devia ler o caminho, leu \`${antigo}\``)];
});
caso("§1: uma marca com CRLF (um checkout em Windows) le o SHA sem o `\\r`, e um `desconhecido` nao e um SHA", () => {
  const crlf = le1Marca(MARCA_ANTIGA.replace(/\n/g, "\r\n"));
  const solto = le1Marca(MARCA_ANTIGA.replace(/\n/g, "\r\n"), "SHA=$(sed -n 's/^commit: *//p' .agent/.template-version | head -1)");
  return [
    ...espera(crlf === UNS, `leu ${JSON.stringify(crlf)}`),
    ...espera(solto === `${UNS}\r`, `controlo: o \`sed\` sem o formato devia ficar com o \\r, deu ${JSON.stringify(solto)}`),
    ...espera(le1Marca("commit: desconhecido\nversao: v9.9.9\n") === "", "`desconhecido` devia dar vazio (o §1 vai ao `versao:`)"),
  ];
});
caso("§4: o `processo:` sai dos workflows do projeto (os do proprio projeto nao contam)", () =>
  [
    [WORKFLOWS_DO_TEMPLATE, "completo"],
    [[...WORKFLOWS_MINIMO, "grill"], "a-medida"],
    [[...WORKFLOWS_MINIMO, "meu-proprio"], "minimo"],
  ].flatMap(([ws, quer]) => {
    const x = corre4({ ws });
    return espera(x.r?.status === 0 && x.marca.includes(`\nprocesso: ${quer}\n`), `${ws.length} workflows: ${x.erro ?? x.r.stderr}${x.marca}`);
  }));

/** O §4 tem de sair 1 SEM tocar na marca. */
const recusa = (opts, padrao) => {
  const x = corre4(opts);
  if (x.erro) return [x.erro];
  return [...espera(x.r.status === 1 && padrao.test(x.r.stderr), `saiu ${x.r.status}: ${x.r.stderr || x.r.stdout}`), ...espera(x.marca === (opts.marca ?? MARCA_ANTIGA), `mexeu na marca:\n${x.marca}`)];
};
for (const [nome, linha] of [
  ["um comentario", "# subimos do v0.61 a mao"],
  ["uma chave desconhecida", "nota: abc1234"],
  ["a chave de antes (`sha:`)", "sha: 1111111"],
  ["uma chave repetida", "modo: parcial"],
  ["uma linha que nao e `chave: valor`", "parcial desde o v0.60"],
]) {
  caso(`§4: recusa uma marca com ${nome}, e nao a toca`, () => recusa({ marca: MARCA_ANTIGA + linha + "\n" }, /decisions\.md/));
}
for (const [nome, marca] of [
  ["um `modo:` com o porque na linha (#508)", MARCA_ANTIGA.replace("modo: parcial", "modo: parcial (desde v0.60)")],
  ["um `modo:` com o nome do outro eixo", MARCA_ANTIGA.replace("modo: parcial", "modo: minimo")],
  ["uma `fronteira:` sem `modo: parcial`", MARCA_ANTIGA.replace("modo: parcial", "modo: completo")],
  ["uma `fronteira:` que nao e uma tag", MARCA_ANTIGA.replace("fronteira: v0.61.0", "fronteira: 0.61")],
]) {
  caso(`§4: recusa uma marca com ${nome}, e nao a toca`, () => recusa({ marca }, /corrige-se/));
}
caso("§4: com o HEAD depois da tag, sai sem gravar a marca (#490)", () => recusa({ estado: "depois" }, /nao esta numa tag de release/));
caso("§4: com o template sujo, sai sem gravar a marca (#490)", () => recusa({ estado: "sujo" }, /alteracao\(oes\) por commitar/));
caso("§4: recusa um `--projeto=` que e o proprio clone do template, sem escrever", () => numaPasta((raiz) => {
  const tpl = montaTpl(raiz);
  const r = spawnSync(process.execPath, [join(tpl, ".agent/scripts/grava-marca.mjs"), "--projeto=."], { cwd: tpl, encoding: "utf8" });
  return espera(r.status === 1 && /aponta para o proprio clone/.test(r.stderr) && leOuNull(join(tpl, ".agent/.template-version")) === null, `saiu ${r.status}: ${r.stderr}`);
}));

// --- 2a. A `fronteira:` de um projeto parcial (#723): a flag obrigatoria do §4 parcial ---

const SEM_FRONTEIRA = MARCA_ANTIGA.replace("fronteira: v0.61.0\n", "");
const COMPLETA = SEM_FRONTEIRA.replace("modo: parcial", "modo: completo");
/** O §4 parcial (o do `upgrade-parcial.md` §6) com a flag trocada por `flag`. */
const comFlag = (flag) => blocoParcial(PARCIAL)?.replace("--fronteira=por-aplicar", flag) ?? null;
/** A marca escrita pelo §4 parcial, sem as linhas que nao mudam (o `commit:`, o `template:`, a `data:`). */
const fronteiraDe = (x) => (x.erro ? x.erro : x.r.status !== 0 ? `saiu ${x.r.status}: ${x.r.stderr}` : x.marca.split("\n").filter((l) => /^(versao|modo|fronteira):/.test(l)).join(" | "));
for (const [nome, opts, quer] of [
  ["`por-aplicar` com `fronteira:` mantem-na", {}, "versao: v9.9.9 | modo: parcial | fronteira: v0.61.0"],
  ["`por-aplicar` sem `fronteira:` grava a `versao:` de antes", { marca: SEM_FRONTEIRA }, "versao: v9.9.9 | modo: parcial | fronteira: v0.62.0"],
  ["`aplicada` tira a linha", { fronteira: "aplicada" }, "versao: v9.9.9 | modo: parcial"],
  ["`aplicada` sem `fronteira:` fica sem ela", { marca: SEM_FRONTEIRA, fronteira: "aplicada" }, "versao: v9.9.9 | modo: parcial"],
]) {
  caso(`§4 parcial: ${nome}`, () => {
    const deu = fronteiraDe(corre4(opts));
    return espera(deu === quer, `deu \`${deu}\`, e nao \`${quer}\``);
  });
}
// Uma por condicao, com a condicao (o controlo tira-a). A marca fica intacta: o `grava-marca` decide antes de escrever.
const RECUSAS_FRONTEIRA = [
  ["parcial sem a flag (o §4 do `upgrade.md`)", { bloco: blocoDo4(UPGRADE) }, /onde a fronteira ficou: `--fronteira=por-aplicar`/, "if (flag === undefined) fatal("],
  ["a flag num projeto completo", { marca: COMPLETA, bloco: comFlag("--fronteira=por-aplicar") }, /num projeto `modo: completo`/, 'if (v.modo === "completo") fatal('],
  ["a flag sem `modo:` (pede-o primeiro)", { marca: SEM_FRONTEIRA.replace("modo: parcial\n", ""), bloco: comFlag("--fronteira=aplicada") }, /escrever primeiro `modo: parcial`/, "if (v.modo === undefined) fatal("],
  ["um valor desconhecido", { fronteira: "talvez" }, /`--fronteira=talvez` nao e `por-aplicar` nem `aplicada`/, "if (flag !== undefined && !FRONTEIRAS.includes(flag)) fatal("],
  ["a flag repetida", { bloco: comFlag("--fronteira=por-aplicar --fronteira=aplicada") }, /`--fronteira=` repetida/, "if (flags.length > 1) fatal("],
  ["`--fronteira` sem `=`", { bloco: comFlag("--fronteira") }, /`--fronteira` sem valor/, 'if (flags.includes("--fronteira")) fatal('],
  ["`por-aplicar` sem `fronteira:` nem `versao:`", { marca: SEM_FRONTEIRA.replace("versao: v0.62.0\n", "") }, /sem `fronteira:` nem `versao:`/, "if (valor === undefined) fatal("],
  ["`por-aplicar` com uma `versao:` que nao e uma tag", { marca: SEM_FRONTEIRA.replace("versao: v0.62.0", "versao: desconhecida") }, /`versao: desconhecida`, que nao e `vX\.Y\.Z`/, "if (!TAG_DE_RELEASE.test(valor)) fatal("],
  ["uma `fronteira:` que nao e anterior a tag nova", { marca: MARCA_ANTIGA.replace("fronteira: v0.61.0", "fronteira: v9.9.9") }, /`fronteira: v9\.9\.9` nao e anterior a tag nova `v9\.9\.9`/, "if (!anterior(valor, tag)) fatal("],
];
for (const [nome, opts, padrao] of RECUSAS_FRONTEIRA) caso(`§4 parcial: recusa ${nome}, e nao toca na marca`, () => recusa(opts, padrao));
caso("§4: uma marca completa vai pelo §4 do `upgrade.md`, sem a flag, e grava como antes (sem `fronteira:`)", () => {
  const x = corre4({ marca: COMPLETA });
  const quer = [`commit: ${x.sha}`, "versao: v9.9.9", `template: ${x.tpl}`, `data: ${hoje()}`, "processo: minimo", "modo: completo"].join("\n") + "\n";
  return espera(!x.erro && x.r.status === 0 && x.bloco === blocoDo4(UPGRADE) && x.marca === quer, `${x.erro ?? x.r.stderr}${x.marca}`);
});
/** A escolha do comando: a marca parcial corre o do doc (com a flag), a completa o do `upgrade.md` (sem ela). */
const problemasDaEscolha = (parcial, completa) => [
  ...espera(/ --fronteira=por-aplicar$/m.test(parcial.bloco ?? ""), `a marca parcial correu \`${parcial.bloco}\``),
  ...espera(!/--fronteira/.test((completa.bloco ?? "").replace(/^#.*$/gm, "")), `a marca completa correu \`${completa.bloco}\``),
];
caso("§4: a marca escolhe o comando (parcial: o do `upgrade-parcial.md`, com a flag; completa: o do `upgrade.md`)", () => problemasDaEscolha(corre4(), corre4({ marca: COMPLETA })));
caso("controlo escolha: o §4 do `upgrade.md` numa marca parcial reprova", () => (problemasDaEscolha(corre4({ bloco: blocoDo4(UPGRADE) }), corre4({ marca: COMPLETA })).length ? [] : ["a escolha errada passou"]));
caso("controlo do comando do doc: uma gralha na flag (`por_aplicar`) reprova", () => {
  const x = corre4({ bloco: blocoParcial((PARCIAL ?? "").replace("--fronteira=por-aplicar", "--fronteira=por_aplicar")) });
  return x.r?.status === 1 && /`--fronteira=por_aplicar` nao e/.test(x.r.stderr) ? [] : [`devia recusar: ${x.erro ?? `${x.r.status} ${x.r.stderr}`}`];
});

// Cada controlo muda UMA coisa no escritor, e o caso que o prende tem de ficar vermelho.
const MUTACOES_4 = [
  { nome: "as chaves pela ordem em que chegam", de: "CHAVES.filter((c) => v[c])", para: "Object.keys(v).filter((c) => v[c])", corre: {}, espera: "a marca escrita nao e a esperada" },
  { nome: "sem manter os campos antigos", de: "grava(raiz, {\n    ...v,\n    fronteira", para: "grava(raiz, {\n    fronteira", corre: {}, espera: "a marca escrita nao e a esperada" },
  { nome: "o SHA da tag anotada, e nao o do commit", de: "`${tag}^{commit}`", para: "tag", corre: {}, espera: "a marca escrita nao e a esperada" },
  { nome: "sem apagar o `TEMPLATE_VERSION`", de: "rmSync(join(raiz, VERSAO_DO_TEMPLATE));", para: "", corre: {}, espera: "TEMPLATE_VERSION` ficou" },
  { nome: "o `origin` tal como esta", de: "template: urlDe(", para: "template: (", corre: { origin: "git@github.com:dono/tpl" }, espera: "a marca escrita nao e a esperada" },
  { nome: "sem as recusas", de: "if (recusas.length) {", para: "if (false) {", corre: { marca: MARCA_ANTIGA + "nota: x\n" }, espera: "saiu 0" },
  { nome: "sem validar o `modo:`", de: "if (v.modo !== undefined && !MODOS.includes(v.modo))", para: "if (false)", corre: { marca: MARCA_ANTIGA.replace("modo: parcial", "modo: parcial (x)").replace("fronteira: v0.61.0\n", "") }, espera: "saiu 0" },
  { nome: "sem a guarda do clone, com o HEAD depois da tag", de: "confirmaTemplateLimpoNumaTag(tpl, fatal, ", para: '((...x) => ({ tag: "v9.9.9" }))(tpl, fatal, ', corre: { estado: "depois" }, espera: "saiu 0" },
  { nome: "sem a guarda do clone, sujo", de: "confirmaTemplateLimpoNumaTag(tpl, fatal, ", para: '((...x) => ({ tag: "v9.9.9" }))(tpl, fatal, ', corre: { estado: "sujo" }, espera: "saiu 0" },
];
for (const m of MUTACOES_4) {
  caso(`controlo §4: ${m.nome}`, () => {
    if (!GRAVA.includes(m.de)) return ["a mutacao nao se aplicou (o `grava-marca.mjs` mudou?)"];
    const grava = GRAVA.replace(m.de, m.para);
    const ps = m.espera === "saiu 0" ? recusa({ ...m.corre, grava }, /./) : problemasDo4({ ...m.corre, grava });
    return ps.some((p) => p.includes(m.espera)) ? [] : [`esperava "${m.espera}"; deu: ${ps.join(" | ") || "nenhum"}`];
  });
}
// Cada condicao tirada, uma a uma: prova a recusa PROPRIA (tres, sem ela, saem 1 por outra: a do valor, a do `vX.Y.Z`, um crash).
for (const [nome, opts, padrao, de] of RECUSAS_FRONTEIRA) {
  caso(`controlo §4 parcial: sem a condicao de ${nome}, a recusa propria desaparece`, () => {
    if (!GRAVA.includes(de)) return ["a mutacao nao se aplicou (o `grava-marca.mjs` mudou?)"];
    return recusa({ ...opts, grava: GRAVA.replace(de, "if (false) fatal(") }, padrao).length ? [] : ["a recusa propria continuou com a mutacao"];
  });
}
caso("controlo §4 parcial: sem a escrita da fronteira, o `aplicada` deixa-a como estava (o defeito de antes do #723)", () => {
  const de = "    fronteira: fronteiraNova(v, tag),\n";
  if (!GRAVA.includes(de)) return ["a mutacao nao se aplicou"];
  const deu = fronteiraDe(corre4({ fronteira: "aplicada", grava: GRAVA.replace(de, "") }));
  return deu.includes("fronteira: v0.61.0") ? [] : [`devia ficar a \`fronteira: v0.61.0\`, deu \`${deu}\``];
});

// --- 2b. O `--bootstrap` e o `--processo` (o BOOTSTRAP.md), no projeto ---

const NODE_DIR = join(process.execPath, "..");
/** Um projeto com o escritor: `tags` (um clone do template) ou nao ("Use this template"); um `gh` falso que devolve o
 *  `ghDiz` (ou falha); e o `insteadOf` que faz o URL do GitHub resolver no template local, sem rede. */
function correBoot({ tags = false, origin = "https://github.com/eu/proj.git", tv = "v9.9.9\n", ghDiz = "https://github.com/dono/tpl.git", marca = null, ws = WORKFLOWS_DO_TEMPLATE, args = ["--bootstrap"], grava = GRAVA, extra = {}, sub = "" } = {}) {
  const raiz = mkdtempSync(join(tmpdir(), "modo-upgrade-test-"));
  try {
    const tpl = montaTpl(raiz);
    const proj = join(raiz, "proj");
    escreve(proj, { ...extra, "src/.gitkeep": "", ...comEscritor(grava, ws), ...(tv ? { ".agent/TEMPLATE_VERSION": tv } : {}), ...(marca ? { ".agent/.template-version": marca } : {}) });
    escreve(raiz, { "bin/gh": ghDiz ? `#!/bin/sh\necho ${ghDiz}\n` : "#!/bin/sh\nexit 1\n" });
    spawnSync("chmod", ["+x", join(raiz, "bin/gh")]);
    git(proj, "init", "-q", "-b", "main");
    if (origin) git(proj, "remote", "add", "origin", origin);
    git(proj, "add", "-A");
    git(proj, "commit", "-q", "-m", "p");
    if (tags) git(proj, "tag", "-a", "v9.9.9", "-m", "v9.9.9");
    const env = { HOME: raiz, PATH: `${join(raiz, "bin")}:${NODE_DIR}:/usr/bin:/bin`, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: `url.${tpl}.insteadOf`, GIT_CONFIG_VALUE_0: "https://github.com/dono/tpl.git" };
    const r = spawnSync(process.execPath, [join(proj, ".agent/scripts/grava-marca.mjs"), ...args, "--data=2026-12-17"], { cwd: join(proj, sub), encoding: "utf8", env });
    return { r, marca: leOuNull(join(proj, ".agent/.template-version")), tv: leOuNull(join(proj, ".agent/TEMPLATE_VERSION")), doTpl: git(tpl, "rev-parse", "v9.9.9^{commit}"), head: git(proj, "rev-parse", "HEAD") };
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}
const marcaBoot = (commit, template) => `commit: ${commit}\nversao: v9.9.9\ntemplate: ${template}\ndata: 2026-12-17\nprocesso: completo\n`;
caso("bootstrap \"Use this template\": o template do `gh`, o SHA do commit da tag no template, e apaga o `TEMPLATE_VERSION`", () => {
  const x = correBoot();
  return [...espera(x.r.status === 0 && x.marca === marcaBoot(x.doTpl, "https://github.com/dono/tpl.git"), `saiu ${x.r.status} ${x.r.stderr}\n${x.marca}`), ...espera(x.tv === null, "o `TEMPLATE_VERSION` ficou")];
});
caso("bootstrap de um clone do template (com tags): o `HEAD` e o `origin` dele", () => {
  const x = correBoot({ tags: true, origin: "git@github.com:dono/tpl.git", ghDiz: null });
  return espera(x.r.status === 0 && x.marca === marcaBoot(x.head, "https://github.com/dono/tpl.git"), `saiu ${x.r.status} ${x.r.stderr}\n${x.marca}`);
});
// Sem `gh` ou sem a tag no template (sem rede): a versao sabe-se, o commit nao — `commit: desconhecido`, NUNCA o HEAD
// nem o `origin` do projeto (B3). Cada um com o AVISO que diz porque.
for (const [nome, opts, marcaQuer, padrao] of [
  ["sem o `gh`", { ghDiz: null }, "commit: desconhecido\nversao: v9.9.9\ndata: 2026-12-17\nprocesso: completo\n", /nao consegui saber de que template/],
  ["com uma tag que o template nao tem (ou sem rede)", { tv: "v9.9.8\n" }, "commit: desconhecido\nversao: v9.9.8\ntemplate: https://github.com/dono/tpl.git\ndata: 2026-12-17\nprocesso: completo\n", /nao resolveu a tag v9\.9\.8/],
]) {
  caso(`bootstrap ${nome}: grava \`commit: desconhecido\` e a versao`, () => {
    const x = correBoot(opts);
    return espera(x.r.status === 0 && x.marca === marcaQuer && padrao.test(x.r.stdout), `saiu ${x.r.status}: ${x.r.stdout}${x.r.stderr}\n${x.marca}`);
  });
}
caso("bootstrap e `--processo` corridos de uma subpasta: a raiz e a do script", () => {
  const x = correBoot({ sub: "src" });
  return espera(x.r.status === 0 && x.marca === marcaBoot(x.doTpl, "https://github.com/dono/tpl.git"), `saiu ${x.r.status} ${x.r.stderr}\n${x.marca}`);
});
for (const [nome, opts, padrao] of [
  ["sem `TEMPLATE_VERSION`", { tv: null }, /nao sei de que versao/],
  ["num projeto adotado (`.agent/adocao.json`)", { extra: { ".agent/adocao.json": "{}\n" } }, /ADOTADO/],
  ["num clone com tags e sem `origin`", { tags: true, origin: null }, /sem `HEAD` ou sem `origin`/],
  ["com a marca ja gravada", { marca: "commit: x\n" }, /ja existe/],
  ["`--processo` sem marca", { args: ["--processo"] }, /correr primeiro com --bootstrap/],
  ["sem modo", { args: [] }, /uso:/],
]) {
  caso(`bootstrap: recusa ${nome}, sem escrever`, () => {
    const x = correBoot(opts);
    return espera(x.r.status === 1 && padrao.test(x.r.stderr) && x.marca === (opts.marca ?? null), `saiu ${x.r.status}: ${x.r.stderr}\n${x.marca}`);
  });
}
caso("§4: recusa um `--projeto=` sem o template (sem `.agent/`, ou uma de outra ferramenta), aponta a adocao e nao escreve (#820)", () => numaPasta((raiz) => [{}, { ".agent/rules/estilo.md": "x\n", ".agent/workflows/deploy.md": "x\n" }].flatMap((alheia, i) => {
  const r = (escreve(raiz, alheia), spawnSync(process.execPath, [join(ROOT, ".agent/scripts/grava-marca.mjs"), `--projeto=${raiz}`], { encoding: "utf8" }));
  return espera(r.status === 1 && /nao e um projeto feito com o template/.test(r.stderr) && /adotar-template\.mjs" --simular/.test(r.stderr) && leOuNull(join(raiz, ".agent/.template-version")) === null, `${i ? ".agent/ alheia" : "sem .agent/"}: saiu ${r.status}: ${r.stderr}`);
})));
caso("bootstrap: recusa uma `--data` que nao e AAAA-MM-DD", () => {
  const x = correBoot({ args: ["--bootstrap", "--data=17-12-2026"] });
  return espera(x.r.status === 1 && x.r.stderr.includes("--data=17-12-2026") && x.marca === null, `saiu ${x.r.status}: ${x.r.stderr}`);
});
caso("controlo bootstrap: a 1.a linha do `ls-remote` (o objeto tag, e nao o commit)", () => {
  const de = ".sort((a, b) => b[1].length - a[1].length)";
  if (!GRAVA.includes(de)) return ["a mutacao nao se aplicou"];
  const x = correBoot({ grava: GRAVA.replace(de, "") });
  return espera(x.r.status === 0 && x.marca !== marcaBoot(x.doTpl, "https://github.com/dono/tpl.git"), `devia gravar o SHA errado: ${x.r.status}\n${x.marca}`);
});
caso("`--processo`: recalcula da poda, e mantem o resto", () => {
  const ws = WORKFLOWS_DO_TEMPLATE.filter((w) => w !== "audit");
  const x = correBoot({ args: ["--processo"], ws, marca: "commit: x\nprocesso: completo\nmodo: parcial\n" });
  return espera(x.r.status === 0 && x.marca === "commit: x\nprocesso: a-medida\nmodo: parcial\n", `saiu ${x.r.status} ${x.r.stderr}\n${x.marca}`);
});

// O `T=` do §1 tambem para sem tag: vazio, o `"$SHA".."$T"` era `"$SHA"..HEAD` — o diff do branch de trabalho. A guarda
// vive DENTRO do argumento (`"${T:?...}"`): numa shell interativa, um `: "${T:?}"` sozinho so abortava a sua linha.
const [tDo1, logDo1] = [(l) => /^T=\$\(git -C "\$TPL" describe /.test(l) && !l.includes("||"), (l) => /^git -C "\$TPL" log --oneline "\$SHA"\.\./.test(l)].map((f) => UPGRADE.split("\n").find(f) ?? null);
const correT1 = (log, estado, env = gitIsolado()) => {
  const raiz = mkdtempSync(join(tmpdir(), "modo-upgrade-test-"));
  try {
    const tpl = montaTpl(raiz, estado);
    const SHA = git(tpl, "rev-parse", "v9.9.9");
    return spawnSync("bash", ["-c", `TPL=${JSON.stringify(tpl)}\nSHA=${SHA}\n${tDo1}\n${log}\nprintf 'T=%s' "$T"`], { encoding: "utf8", env });
  } finally { rmSync(raiz, { recursive: true, force: true }); }
};
caso("§1: o `T=` le a tag, e sem tag o `log` para (#490); um `GIT_DIR` herdado nao chega ao `T=` (controlo: sem isolar, chega)", () => {
  if (tDo1 === null || logDo1 === null) return ["nao encontrei o `T=` e o `git log` do §1"];
  if (!logDo1.includes('"${T:?')) return [`o \`log\` do §1 nao tem a guarda dentro do argumento: ${logDo1}`];
  const fora = { ...process.env, GIT_DIR: join(ROOT, "nao-e-este-repo") };
  const [naTag, depois, isolado, solto] = [correT1(logDo1, "tag"), correT1(logDo1, "depois"), correT1(logDo1, "tag", gitIsolado(fora)), correT1(logDo1, "tag", fora)];
  return [
    ...espera(naTag.status === 0 && naTag.stdout.endsWith("T=v9.9.9"), `numa tag devia dar v9.9.9: ${naTag.status} ${naTag.stdout}${naTag.stderr}`),
    ...espera(depois.status !== 0, `sem tag devia parar, deu ${depois.status} "${depois.stdout}"`),
    ...espera(isolado.stdout.endsWith("T=v9.9.9") && !solto.stdout.endsWith("T=v9.9.9"), `um GIT_DIR herdado: isolado deu "${isolado.stdout}", sem isolar "${solto.stdout}" (devia falhar)`),
  ];
});
caso("controlo §1: o `log` sem a guarda segue com o T vazio (#490)", () => {
  if (logDo1 === null) return ["sem o `git log` do §1"];
  const r = correT1(logDo1.replace(/\$\{T:\?[^}]*\}/, "$T"), "depois");
  return r.status === 0 && r.stdout.endsWith("T=") ? [] : [`devia seguir com T vazio: ${r.status} "${r.stdout}"`];
});

// --- 3 e 4. O doc ---

const doc = ler(DOC);
// Num derivado, SEMPRE SKIP (com ou sem o doc): o fecho e as isencoes sao do codigo do TEMPLATE, e um hook proprio do
// projeto pintava de vermelho uma lista que nao e dele.
if (ehDerivado((p) => ler(p))) {
  console.log(`  SKIP  a ordem e o fecho do ${DOC} sao do template (isto e um derivado).`);
} else {
  const ORDEM = ["## 1. A pergunta", "## 2. O que vem", "## 3. A ordem da fronteira", "## 4. O CI", "## 5. Medir", "## 6. As notas"];
  const ordemDe = (t) => (t ?? "").split("\n").filter((l) => /^## /.test(l));
  const problemasDaOrdem = (t) => (JSON.stringify(ordemDe(t)) === JSON.stringify(ORDEM) ? [] : [`as seccoes sao ${JSON.stringify(ordemDe(t))}, e nao ${JSON.stringify(ORDEM)}`]);
  caso(`${DOC}: as seis seccoes, por ordem`, () => (doc === null ? [`${DOC} nao existe — no template e exigido (\`TP15\`)`] : problemasDaOrdem(doc)));
  caso("controlo ordem: duas seccoes trocadas", () => {
    const t = (doc ?? "").replace("## 4. O CI", "## @@").replace("## 5. Medir", "## 4. O CI").replace("## @@", "## 5. Medir");
    return problemasDaOrdem(t).length ? [] : ["a ordem trocada passou"];
  });

  const lista = listaDoDoc(doc);
  caso("fecho: a lista \"o que vem\" cobre tudo o que a fronteira le, e cada isencao ainda apanha algo", () => (lista === null ? ["sem os marcadores `<!-- fecho:inicio -->`/`<!-- fecho:fim -->`"] : problemasDoFecho(ROOT, lista, ISENCOES)));
  // Cada controlo tira UMA entrada da lista: o import estatico, o `import()` por texto, a pasta lida, o ficheiro lido.
  for (const [tira, espera] of [
    [".agent/scripts/lib/agentes.mjs", "`.agent/scripts/lib/agentes.mjs`"],
    [".agent/scripts/lib/nomes-proibidos.mjs", "`.agent/scripts/lib/nomes-proibidos.mjs`"],
    [".claude/agents/", "`.claude/agents`"],
    ["CONTRIBUTING.md", "`CONTRIBUTING.md`"],
    [".agent/scripts/tests/harness/relatorio.mjs", "`.agent/scripts/tests/harness/relatorio.mjs`"],
  ]) {
    caso(`controlo fecho: sem \`${tira}\` na lista`, () => {
      const ps = problemasDoFecho(ROOT, (lista ?? []).filter((e) => e !== tira), ISENCOES);
      return ps.some((p) => p.startsWith(espera)) ? [] : [`esperava ${espera}; deu: ${ps.join(" | ") || "nenhum"}`];
    });
  }
  // Numa FIXTURE: um hook novo do `.githooks/` (nao so o `commit-msg`) que le uma lib, e um nome que o modulo nao exporta.
  const H = ".claude/hooks";
  const comFixture = (fn) => {
    const r = mkdtempSync(join(tmpdir(), "modo-upgrade-test-"));
    try {
      const ficheiros = {
        ".githooks/pre-push": 'import(".agent/scripts/lib/x.mjs");\n',
        ".agent/scripts/lib/x.mjs": "export const y = 1;\n",
        [`${H}/a.mjs`]: 'import { z } from "../../.agent/scripts/lib/x.mjs";\n',
      };
      for (const [f, c] of Object.entries(ficheiros)) {
        mkdirSync(join(r, f, ".."), { recursive: true });
        writeFileSync(join(r, f), c);
      }
      return fn(r);
    } finally {
      rmSync(r, { recursive: true, force: true });
    }
  };
  caso("controlo fecho (fixture): um hook do `.githooks/` alem do `commit-msg` entra no fecho", () =>
    comFixture((r) => {
      const ps = problemasDoFecho(r, [`${H}/`, ".githooks/"], []);
      // So aparece entre quem o le se o `pre-push` foi lido: e isso que prova que ele e raiz.
      return ps.some((p) => p.startsWith("`.agent/scripts/lib/x.mjs` (lido por") && /lido por [^)]*\.githooks\/pre-push/.test(p)) ? [] : [`deu: ${ps.join(" | ") || "nenhum"}`];
    }));
  caso("controlo fecho (fixture): um nome importado que o modulo da lista nao exporta reprova", () =>
    comFixture((r) => {
      const ps = problemasDoFecho(r, [`${H}/`, ".githooks/", ".agent/scripts/lib/x.mjs"], []);
      return ps.some((p) => p.includes("importa `z` de .agent/scripts/lib/x.mjs, que nao o exporta")) ? [] : [`deu: ${ps.join(" | ") || "nenhum"}`];
    }));
  caso("controlo fecho: uma isencao que ja nao apanha nada reprova", () => {
    const ps = problemasDoFecho(ROOT, lista ?? [], [...ISENCOES, { ficheiro: ".claude/hooks/stop-verify.mjs", literal: ".claude/nada.json", porque: "x" }]);
    return ps.some((p) => p.includes("`.claude/nada.json`") && p.includes("ja nao apanha nada")) ? [] : [`deu: ${ps.join(" | ") || "nenhum"}`];
  });
  caso("controlo fecho: sem uma isencao, o caminho dela aparece", () => {
    const ps = problemasDoFecho(ROOT, lista ?? [], ISENCOES.filter((x) => x.literal !== ".claude/state/stop-verify.last"));
    return ps.some((p) => p.startsWith("`.claude/state/stop-verify.last`")) ? [] : [`deu: ${ps.join(" | ") || "nenhum"}`];
  });
}

caso("tokenizer: um caminho num comentario ou numa regex NAO conta; num texto e no prefixo de um template conta", () => {
  const src = [
    "/** le `.agent/scripts/lib/doc.mjs` */",
    "// ver \".agent/scripts/lib/linha.mjs\"",
    'const r = /".agent\\/scripts\\/lib\\/regex.mjs"/;',
    "const x = a / 2 / 3;",
    'import { y } from "./texto.mjs";',
    "const t = `.agent/scripts/lib/${nome}.mjs`;",
    "const s = '.claude/agents';",
    "const u = `${raiz}/.agent/scripts/lib/depois.mjs`;",
  ].join("\n");
  const l = literaisDe(src);
  return [
    ...espera(!l.some((x) => /doc\.mjs|linha\.mjs|regex\.mjs/.test(x)), `apanhou um comentario ou uma regex: ${JSON.stringify(l)}`),
    ...espera(l.includes("./texto.mjs") && l.includes(".agent/scripts/lib/") && l.includes(".claude/agents"), `faltou um literal: ${JSON.stringify(l)}`),
    ...espera(l.includes(".agent/scripts/lib/depois.mjs"), `o pedaco depois de um \`\${…}\` nao entrou: ${JSON.stringify(l)}`),
  ];
});

console.log(`\n  ${passed} passaram, ${falhas.length} falharam.`);
process.exit(falhas.length ? 1 : 0);
