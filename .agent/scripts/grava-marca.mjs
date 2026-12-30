#!/usr/bin/env node
/**
 * Grava a marca `.agent/.template-version` no formato de `lib/marca.mjs` (#722) — {{PROJECT_NAME}}
 *
 * O ESCRITOR FAZ CUMPRIR O FORMATO. O Guard 25 so corre onde ha a maquinaria (num projeto `modo: parcial` os `guards/`
 * nao vem), e corre no §3 do `/upgrade`, antes de a marca ser reescrita. Quem escreve a marca e que garante que ela sai
 * certa em todos os modos: as sete chaves pela ordem, o URL canonico, o `processo:` calculado, e nenhum comentario.
 *
 * TRES USOS (a raiz e sempre a do script, e nao a pasta de onde se corre):
 *
 *   node "$TPL/.agent/scripts/grava-marca.mjs" --projeto=<raiz>     o §4 do `/upgrade`, corrido DO CLONE do template
 *        (como a 2b): o `$TPL` limpo e numa tag (a guarda do motor, `lib/origem-upgrade.mjs`) da o `commit:`, o
 *        `versao:` e o `template:`; o `processo:` compara os workflows do projeto com os do `$TPL`; o `modo:` fica o do
 *        projeto. Apaga o `.agent/TEMPLATE_VERSION` do projeto, que e so do template. Num projeto `modo: parcial`,
 *        `--fronteira=por-aplicar|aplicada` e OBRIGATORIA (#723: o `fronteira:` diz de onde o §1 parcial lista a
 *        fronteira); fora dele, recusa-se. Nao e o `--fronteira-em` da 2b (o simulador), que mede, e nao grava.
 *
 *   node .agent/scripts/grava-marca.mjs --bootstrap                  o §2.0 do `BOOTSTRAP.md`, no projeto. Distingue
 *        os dois casos pelas TAGS, sem rede: um clone do template tem tags `v*` (o `HEAD` e o `origin` sao do
 *        template); um "Use this template" nao tem nenhuma, e entao o template vem do `template_repository` do GitHub
 *        (`gh`) e o SHA do `git ls-remote` da tag do `.agent/TEMPLATE_VERSION`. Sem `gh` ou sem rede grava
 *        `commit: desconhecido` e a `versao:` (o §1 do `/upgrade` resolve-a no clone): NUNCA o `HEAD` nem o `origin` do
 *        projeto, que era o defeito que isto corrige (o `plan-auditor` do #722, B3). Um projeto ADOTADO
 *        (`.agent/adocao.json`) grava-a pela receita do manifesto, e e recusado aqui.
 *
 *   node .agent/scripts/grava-marca.mjs --processo                   o fim do §2.6 (a poda): recalcula o `processo:`.
 *
 * RECUSA, sem escrever nada, uma marca com um comentario, uma chave desconhecida ou repetida, uma linha que nao e
 * `chave: valor`, ou um `modo:`/`fronteira:` invalidos: o historico vai para o `decisions.md` (o que cresceu em
 * comentarios, #722). `--data=AAAA-MM-DD` fixa a data (os testes); por omissao, a data LOCAL (o `date +%F` de antes).
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, rmSync, realpathSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CHAVES, MODOS, anterior, linhasDaMarca, urlCanonico, semCredenciais, processoDe, essenciaisEmFalta, WORKFLOWS_DO_TEMPLATE } from "./lib/marca.mjs";
import { TAG_DE_RELEASE, confirmaTemplateLimpoNumaTag } from "./lib/origem-upgrade.mjs";
import { temOTemplate, paraAAdocao } from "./lib/derivado.mjs";

const MARCA = ".agent/.template-version";
const VERSAO_DO_TEMPLATE = ".agent/TEMPLATE_VERSION";
const FRONTEIRAS = ["por-aplicar", "aplicada"];
// A raiz e a do script (como nos outros entry points): `fileURLToPath`, e nao o `.pathname` (um espaco ficava `%20`).
const RAIZ = resolve(fileURLToPath(new URL("../..", import.meta.url)));

function fatal(msg) {
  console.error(`\n  FALHA  grava-marca: ${msg}\n`);
  process.exit(1);
}

/** Corre `cmd`, e devolve o stdout aparado, ou `null` se falhar. */
const corre = (cmd, args, cwd) => {
  try {
    return execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
};
const git = (cwd, ...args) => corre("git", args, cwd);
const workflowsDe = (raiz) => {
  try {
    return readdirSync(join(raiz, ".agent/workflows")).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));
  } catch {
    return [];
  }
};
// Um URL que nao e de um forge (um caminho local) fica como esta — mas nunca com o `utilizador:token@` de um clone.
const urlDe = (url) => urlCanonico(url) ?? semCredenciais(url);

/** Os campos da marca que existe, ou `{}` sem ela. Recusa o que o formato nao tem: o escritor nao o pode inventar. */
function camposAntigos(raiz) {
  const p = join(raiz, MARCA);
  if (!existsSync(p)) return {};
  const v = {};
  const recusas = [];
  for (const l of linhasDaMarca(readFileSync(p, "utf8"))) {
    if (l.comentario !== undefined) recusas.push(`linha ${l.n} e um comentario (\`${l.comentario}\`)`);
    else if (l.outra !== undefined) recusas.push(`linha ${l.n} nao e \`chave: valor\` (\`${l.outra}\`)`);
    else if (!CHAVES.includes(l.chave)) recusas.push(`linha ${l.n}: chave desconhecida \`${l.chave}:\``);
    else if (l.chave in v) recusas.push(`linha ${l.n}: \`${l.chave}:\` repetida`);
    else v[l.chave] = l.valor;
  }
  // O `modo:` mantem-se, e a `fronteira:` e de onde a flag parte (#723): o escritor nao os inventa, logo nao os deixa
  // passar mal formados (num projeto parcial o Guard 25 nao corre, e um `modo:` ilegivel e uma contradicao, #508).
  if (v.modo !== undefined && !MODOS.includes(v.modo)) recusas.push(`\`modo: ${v.modo}\` nao e ${MODOS.join(" nem ")}`);
  if (v.fronteira !== undefined && (v.modo !== "parcial" || !TAG_DE_RELEASE.test(v.fronteira))) {
    recusas.push(`\`fronteira: ${v.fronteira}\` so com \`modo: parcial\`, e em \`vX.Y.Z\``);
  }
  if (recusas.length) {
    fatal(`a marca tem o que o formato nao tem — o historico vai para o \`.agent/context/decisions.md\`, uma chave antiga (\`sha:\`) apaga-se, e um \`modo:\`/\`fronteira:\` corrige-se, antes de a regravar:\n         ${recusas.join("\n         ")}`);
  }
  return v;
}

/**
 * A `fronteira:` que o §4 grava (#723). Num projeto PARCIAL a fronteira copia-se a mao, e o §1 parcial le-a como o
 * ponto de onde o diff dela parte: so quem copiou sabe se a aplicou, logo a flag e obrigatoria. `por-aplicar` grava a
 * `fronteira:` de antes, ou, sem ela, a `versao:` de antes (onde a fronteira ficou); `aplicada` tira a linha. Fora de
 * um parcial, a flag recusa-se. Recusa com a marca intacta: nada se escreveu ainda.
 */
function fronteiraNova(v, tag) {
  const flags = args.filter((a) => a === "--fronteira" || a.startsWith("--fronteira="));
  if (flags.includes("--fronteira")) fatal("`--fronteira` sem valor — `--fronteira=por-aplicar` ou `--fronteira=aplicada`");
  if (flags.length > 1) fatal(`\`--fronteira=\` repetida (${flags.join(" ")}) — uma so, \`por-aplicar\` ou \`aplicada\``);
  const flag = flags[0]?.slice("--fronteira=".length);
  if (flag !== undefined && !FRONTEIRAS.includes(flag)) fatal(`\`--fronteira=${flag}\` nao e ${FRONTEIRAS.map((f) => `\`${f}\``).join(" nem ")}`);
  if (v.modo !== "parcial") {
    if (flag === undefined) return v.fronteira;
    if (v.modo === undefined) fatal("`--fronteira=` sem `modo:` na marca — so um projeto parcial tem fronteira: escrever primeiro `modo: parcial` (`src/docs/upgrade-parcial.md` §1)");
    if (v.modo === "completo") fatal("`--fronteira=` num projeto `modo: completo` — so um projeto parcial tem fronteira; o §4 dele e o do `upgrade.md`, sem a flag");
  }
  if (flag === undefined) fatal("um projeto `modo: parcial` diz onde a fronteira ficou: `--fronteira=por-aplicar` (por copiar: fica onde estava) ou `--fronteira=aplicada` (copiada: sai da marca) — `src/docs/upgrade-parcial.md` §6");
  if (flag === "aplicada") return undefined;
  const [valor, de] = v.fronteira !== undefined ? [v.fronteira, "fronteira"] : [v.versao, "versao"];
  if (valor === undefined) fatal("`--fronteira=por-aplicar` sem `fronteira:` nem `versao:` na marca — nao sei onde a fronteira ficou: escreve-la a mao (`fronteira: vX.Y.Z`)");
  if (!TAG_DE_RELEASE.test(valor)) fatal(`\`--fronteira=por-aplicar\` com \`versao: ${valor}\`, que nao e \`vX.Y.Z\` — escrever a \`fronteira:\` a mao`);
  // Uma pre-release conta como a tag (`anterior`): de uma `-rc` para a final, o `por-aplicar` sem `fronteira:` recusa-se.
  if (!anterior(valor, tag)) fatal(`\`${de}: ${valor}\` nao e anterior a tag nova \`${tag}\` — se a fronteira ja esta em \`${tag}\`: \`--fronteira=aplicada\`; senao, escrever a \`fronteira:\` a mao, com a versao (anterior) onde ficou`);
  console.log(`  OK    fronteira: ${valor} (da \`${de}:\` de antes) — o proximo §1 parcial lista a fronteira desde ai`);
  return valor;
}

/** O aviso de um workflow ESSENCIAL em falta (#529), em cada gravacao: o §4, o bootstrap e o `--processo` depois de
 *  uma poda. So avisa — o §4 nao bloqueia o fim do upgrade, e a marca grava-se na mesma; num projeto parcial (sem o
 *  Guard 25) e o unico sitio onde a falta se ve. */
function avisaEssenciais(raiz) {
  const emFalta = essenciaisEmFalta(workflowsDe(raiz));
  if (emFalta.length === 0) return;
  console.log(`  AVISO grava-marca: faltam essenciais: ${emFalta.map((w) => `\`${w}\``).join(", ")} — os de \`WORKFLOWS_MINIMO\` nao se podam: trazer do template, como manda a matriz (\`propagation.md\`): o workflow, os wrappers e as linhas das tabelas`);
}

/** Escreve as chaves que tem valor, pela ordem de `CHAVES`. */
function grava(raiz, v) {
  const texto = CHAVES.filter((c) => v[c]).map((c) => `${c}: ${v[c]}`).join("\n") + "\n";
  writeFileSync(join(raiz, MARCA), texto);
  console.log(`  OK    ${MARCA} gravada:\n${texto.replace(/^/gm, "          ").trimEnd()}`);
  if (existsSync(join(raiz, VERSAO_DO_TEMPLATE))) {
    rmSync(join(raiz, VERSAO_DO_TEMPLATE));
    console.log(`  OK    ${VERSAO_DO_TEMPLATE} apagado: e so do template, e a versao de origem vive no \`versao:\` da marca`);
  }
  avisaEssenciais(raiz);
}

const args = process.argv.slice(2);
const arg = (nome) => args.find((a) => a.startsWith(`--${nome}=`))?.slice(nome.length + 3);
const hoje = new Date();
const dois = (n) => String(n).padStart(2, "0");
const data = arg("data") ?? `${hoje.getFullYear()}-${dois(hoje.getMonth() + 1)}-${dois(hoje.getDate())}`;
if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) fatal(`--data=${data} nao e AAAA-MM-DD`);

if (arg("projeto") !== undefined) {
  // O §4 do `/upgrade`: corre do clone do template, apontado ao projeto.
  const tpl = RAIZ;
  const raiz = resolve(arg("projeto"));
  // O proprio clone primeiro: e um erro de onde se corre, e nao um projeto sem o template (o `existsSync`: o `realpath` de
  // um caminho que nao existe lanca).
  if (existsSync(raiz) && realpathSync(raiz) === realpathSync(tpl)) fatal("--projeto= aponta para o proprio clone do template — correr da raiz do PROJETO, com `--projeto=.`");
  // Pelos sinais do template, e nao pela pasta: com uma `.agent/` de outra ferramenta, gravava a marca (#820).
  if (!temOTemplate((f) => existsSync(join(raiz, f))))
    fatal(`${raiz} nao tem o template (sem \`.agent/\`, ou uma de outra ferramenta) — nao e um projeto feito com o template\n  ${paraAAdocao(tpl)}`);
  // A mesma guarda do motor e da 2b (#490, #538): a raiz, limpo (tambem o que o `status` nao ve), numa tag de release.
  const { tag } = confirmaTemplateLimpoNumaTag(tpl, fatal, { quem: "o §4 do `/upgrade` (o `grava-marca`)" });
  // `^{commit}`: numa tag anotada, o SHA da tag e o do objeto tag, e nao o do commit que o §1 compara. A tag existe
  // (a guarda acabou de a ler), logo este `rev-parse` nao falha.
  const sha = git(tpl, "rev-parse", "--verify", `${tag}^{commit}`);
  const v = camposAntigos(raiz);
  grava(raiz, {
    ...v,
    fronteira: fronteiraNova(v, tag),
    commit: sha,
    versao: tag,
    template: urlDe(git(tpl, "remote", "get-url", "origin") ?? tpl),
    data,
    processo: processoDe(workflowsDe(raiz), workflowsDe(tpl)),
  });
} else if (args.includes("--bootstrap")) {
  const raiz = RAIZ;
  if (existsSync(join(raiz, MARCA))) fatal(`${MARCA} ja existe — o bootstrap ja a gravou; para a regravar e o \`/upgrade\``);
  if (existsSync(join(raiz, ".agent/adocao.json"))) fatal("um projeto ADOTADO (`.agent/adocao.json`) grava a marca pela receita do manifesto, no §2.0 do `BOOTSTRAP.md`");
  const tag = git(raiz, "describe", "--tags", "--abbrev=0", "--match", "v[0-9]*");
  let v;
  if (tag) {
    // Um clone do template: o HEAD e o origin sao dele. Fora de uma tag, a `versao:` e a anterior ao HEAD.
    const sha = git(raiz, "rev-parse", "--verify", "HEAD^{commit}");
    const origem = git(raiz, "remote", "get-url", "origin");
    if (!sha || !origem) fatal("um clone do template sem `HEAD` ou sem `origin` — dizer de onde veio, e gravar a mao");
    v = { commit: sha, versao: tag, template: urlDe(origem) };
  } else {
    // "Use this template": sem historia nem tags. O template e a tag vem de fora.
    const versao = existsSync(join(raiz, VERSAO_DO_TEMPLATE)) ? readFileSync(join(raiz, VERSAO_DO_TEMPLATE), "utf8").trim() : "";
    if (!TAG_DE_RELEASE.test(versao)) fatal(`sem tags e sem um \`${VERSAO_DO_TEMPLATE}\` em vX.Y.Z — nao sei de que versao o projeto saiu`);
    const origem = urlCanonico(git(raiz, "remote", "get-url", "origin"));
    const repo = origem && /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\.git$/.exec(origem)?.[1];
    const template = urlCanonico(repo && corre("gh", ["api", `repos/${repo}`, "-q", ".template_repository.clone_url"], raiz));
    const linha = template && corre("git", ["ls-remote", template, `refs/tags/${versao}^{}`, `refs/tags/${versao}`], raiz);
    const sha = linha?.split("\n").map((l) => l.split(/\s+/)).sort((a, b) => b[1].length - a[1].length)[0]?.[0];
    if (sha && /^[0-9a-f]{40}$/.test(sha)) v = { commit: sha, versao, template };
    else {
      // Sem `gh`, sem rede, ou a tag nao esta la: a versao sabe-se, o commit nao. O §1 resolve a `versao:` no clone.
      const porque = template ? `o \`git ls-remote ${template}\` nao resolveu a tag ${versao}` : "nao consegui saber de que template este projeto veio (o `gh` nao deu o `template_repository`)";
      console.log(`  AVISO grava-marca: ${porque} — grava \`commit: desconhecido\` e a \`versao: ${versao}\`; o proximo \`/upgrade\` resolve-a no clone do template`);
      v = { commit: "desconhecido", versao, ...(template ? { template } : {}) };
    }
  }
  grava(raiz, { ...v, data, processo: processoDe(workflowsDe(raiz), WORKFLOWS_DO_TEMPLATE) });
} else if (args.includes("--processo")) {
  const raiz = RAIZ;
  if (!existsSync(join(raiz, MARCA))) fatal(`sem ${MARCA} — correr primeiro com --bootstrap`);
  const v = camposAntigos(raiz);
  grava(raiz, { ...v, processo: processoDe(workflowsDe(raiz), WORKFLOWS_DO_TEMPLATE) });
} else {
  fatal("uso: --projeto=<raiz> (o §4 do /upgrade, do clone do template) | --bootstrap | --processo (o BOOTSTRAP.md)");
}
