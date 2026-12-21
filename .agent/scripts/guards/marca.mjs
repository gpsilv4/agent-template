/**
 * Guard 25: a marca `.agent/.template-version` no formato de `lib/marca.mjs` (#722) — {{PROJECT_NAME}}
 *
 * DOIS NIVEIS, e a fronteira entre eles e o §4 do `/upgrade`. Os guards correm no §3, ANTES de o §4 reescrever a marca:
 * um `warn()` para o que o §4 corrige punha vermelho o upgrade de todos os derivados com a marca antiga (o `plan-auditor`
 * do #722, B1). Por isso:
 *   - `warn()` (sai 1): o que o §4 NAO corrige, e para nele — um comentario, uma chave que ninguem le, uma linha
 *     solta, e um `modo:`/`fronteira:` invalidos (o §4 mantem-nos, nao os inventa). Diz-se no §2b, antes de aplicar.
 *   - `note()` (sai 0): o que o §4 reescreve — `commit`, `versao`, `template`, `data` e `processo` (em falta ou mal
 *     formados, como a `versao: desconhecida` do bootstrap antigo), a ordem, e o `.agent/TEMPLATE_VERSION` que ficou.
 * O guard NAO sabe se o `commit:` e um SHA do template (nao tem o clone): numa marca de "Use this template" de antes
 * do #722 e o do projeto, e o §1 resolve-o pelo `versao:`. Quem faz cumprir o formato num projeto PARCIAL, onde este
 * guard nao corre, e o proprio §4 (B2).
 *
 * E um aviso FORA da marca (#529): um workflow ESSENCIAL (`WORKFLOWS_MINIMO`) em falta e `warn()`. Nao e um defeito da
 * marca, logo corre em TODO o derivado — tambem no sem marca, e no que ainda tem o `BOOTSTRAP.md` (o C) — e tem
 * prefixo proprio; o proximo `/upgrade` repoe-no (`voltaSempre`). Sem a pasta dos workflows, faltam todos.
 *
 * Os avisos vivem aqui, logo este ficheiro esta em `PARES` (`lib/pares-guards.mjs`).
 */
import { CHAVES, PROCESSOS, MODOS, essenciaisEmFalta, linhasDaMarca, urlCanonico, processoDe } from "../lib/marca.mjs";
import { TAG_DE_RELEASE as SEMVER } from "../lib/origem-upgrade.mjs";

const MARCA = ".agent/.template-version";
// As tags que o `/upgrade` aceita (`vX.Y.Z[-pre]`): um `versao:` que o §4 grava de uma pre-release nao pode reprovar.
const NUMEROS = /^v(\d+)\.(\d+)\.(\d+)/;
const PLACEHOLDER = /\{\{[A-Z_]+\}\}/;

/** `a` < `b`, as duas em `vX.Y.Z`. */
const anterior = (a, b) => {
  const [x, y] = [NUMEROS.exec(a).slice(1, 4).map(Number), NUMEROS.exec(b).slice(1, 4).map(Number)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i];
  return false;
};

/** @returns {number} guards executados */
export function guardMarca({ read, warn, note, ok, skip, ehDerivado, listDir }) {
  /** O aviso dos essenciais, e os workflows que leu (`null` sem a pasta). */
  const essenciais = () => {
    const workflows = listDir(".agent/workflows", ".md");
    const emFalta = essenciaisEmFalta(workflows ?? []);
    if (emFalta.length) {
      warn(`Guard 25: workflow essencial em falta — ${emFalta.map((w) => `\`${w}\``).join(", ")}: os de \`WORKFLOWS_MINIMO\` (\`lib/marca.mjs\`) nao se podam, e o proximo \`/upgrade\` repoe-nos`);
    }
    return workflows;
  };
  if (!ehDerivado()) {
    const claude = read("CLAUDE.md");
    // Um derivado que nunca escreveu a marca e nunca apagou o bootstrap parece o template: o `CLAUDE.md` sem
    // placeholders denuncia-o (o derivado C, medido a 17 dez).
    if (claude !== null && !PLACEHOLDER.test(claude)) {
      essenciais();
      note(`Guard 25: o \`BOOTSTRAP.md\` existe e nao ha \`${MARCA}\`, mas o \`CLAUDE.md\` ja nao tem placeholders — parece um derivado sem marca: o proximo \`/upgrade\` e o Modo B, e o §4 escreve-a`);
      return 1;
    }
    skip(`Guard 25 (a marca) — template por estrear (sem \`${MARCA}\`, e com o \`BOOTSTRAP.md\`)`);
    return 0;
  }
  const workflows = essenciais();
  if (read(".agent/TEMPLATE_VERSION") !== null) {
    note("Guard 25: `.agent/TEMPLATE_VERSION` num derivado — e so do template; a versao de origem vive no `versao:` da marca, e o §4 do `/upgrade` apaga-o");
  }
  const texto = read(MARCA);
  if (texto === null) {
    note(`Guard 25: derivado sem \`${MARCA}\` — o proximo \`/upgrade\` e o Modo B, e o §4 escreve-a`);
    return 1;
  }

  let reprova = 0;
  const falha = (msg) => {
    warn(`Guard 25: ${MARCA} — ${msg}`);
    reprova++;
  };
  const avisa = (msg) => note(`Guard 25: ${MARCA} — ${msg} (o §4 do \`/upgrade\` corrige-o)`);

  const linhas = linhasDaMarca(texto);
  const v = {};
  for (const l of linhas) {
    if (l.comentario !== undefined) falha(`linha ${l.n} e um comentario (\`${l.comentario}\`) — o porque vai para o \`decisions.md\`; a marca nao tem comentarios`);
    else if (l.outra !== undefined) falha(`linha ${l.n} nao e \`chave: valor\` (\`${l.outra}\`)`);
    else if (!CHAVES.includes(l.chave)) falha(`linha ${l.n}: chave desconhecida \`${l.chave}:\` — as chaves sao ${CHAVES.map((c) => `\`${c}\``).join(", ")}`);
    else if (l.chave in v) falha(`linha ${l.n}: \`${l.chave}:\` repetida`);
    else v[l.chave] = l.valor;
  }

  if (v.commit === undefined) avisa("sem `commit:` — e a base do proximo `/upgrade`");
  // Com uma `versao:` legivel o commit resolve-se pela tag; so sem ela e o Modo B (#529).
  else if (v.commit === "desconhecido") {
    avisa(`\`commit: desconhecido\` — o proximo \`/upgrade\` ${SEMVER.test(v.versao ?? "") ? "resolve-o pela `versao:` no clone do template" : "e o Modo B"}`);
  }
  else if (!/^[0-9a-f]{40}$/.test(v.commit)) avisa(`\`commit: ${v.commit}\` nao e um SHA de 40 hex`);

  if (v.versao === undefined) avisa("sem `versao:`");
  else if (!SEMVER.test(v.versao)) avisa(`\`versao: ${v.versao}\` nao e \`vX.Y.Z[-pre]\``);

  if (v.template === undefined) avisa("sem `template:`");
  else if (urlCanonico(v.template) !== v.template) {
    avisa(`\`template: ${v.template}\` nao esta na forma \`https://<host>/<dono>/<repo>.git\``);
  }

  if (v.data === undefined) avisa("sem `data:`");
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(v.data)) avisa(`\`data: ${v.data}\` nao e \`AAAA-MM-DD\``);

  if (v.processo === undefined) avisa("sem `processo:`");
  else if (!PROCESSOS.includes(v.processo)) avisa(`\`processo: ${v.processo}\` nao e ${PROCESSOS.map((p) => `\`${p}\``).join(", ")}`);
  else if (workflows !== null && processoDe(workflows) !== v.processo) {
    avisa(`\`processo: ${v.processo}\`, mas os workflows em \`.agent/workflows/\` dao \`${processoDe(workflows)}\``);
  }

  if (v.modo !== undefined && !MODOS.includes(v.modo)) falha(`\`modo: ${v.modo}\` nao e ${MODOS.map((m) => `\`${m}\``).join(" nem ")}`);

  if (v.fronteira !== undefined) {
    if (v.modo !== "parcial") falha("`fronteira:` sem `modo: parcial` — so um projeto parcial tem fronteira");
    else if (!SEMVER.test(v.fronteira)) falha(`\`fronteira: ${v.fronteira}\` nao e \`vX.Y.Z[-pre]\``);
    else if (v.versao !== undefined && SEMVER.test(v.versao) && !anterior(v.fronteira, v.versao)) {
      falha(`\`fronteira: ${v.fronteira}\` nao e anterior a \`versao: ${v.versao}\` — uma fronteira aplicada sai da marca`);
    }
  }

  const ordem = linhas.filter((l) => CHAVES.includes(l.chave)).map((l) => l.chave);
  const canonica = CHAVES.filter((c) => ordem.includes(c));
  if (ordem.join() !== canonica.join()) avisa(`as chaves estao por \`${ordem.join(", ")}\`, e a ordem e \`${canonica.join(", ")}\``);

  if (reprova === 0) ok(`Guard 25: a marca no formato (${Object.keys(v).length} chaves)`);
  return 1;
}
