/**
 * Harness do simulador de `/upgrade` — {{PROJECT_NAME}}
 *
 * Os construtores de fixture do `test-simulate-upgrade.mjs`. **NAO e um entry point**: nao corre
 * testes, so os monta.
 *
 * PORQUE VIVE A PARTE: a suite passou as 500 linhas e foi congelada em `TETOS` — e a catraca
 * exigiu a divisao a proxima vez que ela cresceu ("Dividir antes de acrescentar"). Levantar o
 * teto para acomodar crescimento proprio esvazia a catraca; extrair e o que o `core-rules.md`
 * manda. E o mesmo padrao do `test-surface-harness.mjs`: um harness **importa-se**, nao precisa
 * de descoberta.
 *
 * E rende mais do que linhas: tres defeitos da ronda 4 viveram em construtores de fixture (que
 * nao mutavam nada, ou que liam o repo em vez de montarem o que queriam medir). Aqui podem ser
 * exercitados sem montar a simulacao inteira.
 */
import { execFileSync } from "child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from "fs";
import { tmpdir } from "os";
import { fileURLToPath } from "url";
import { dirname, resolve, join } from "path";
import { aplicaUpgradeMecanico } from "../../lib/upgrade-mecanico.mjs";
// O modo fail-fast lido do MESMO sitio que o motor escreve (#157, `TP8`).
import { FAIL_FAST } from "./relatorio.mjs";
import { gitIsolado } from "./git-isolado.mjs";

// `AQUI` e agora `tests/harness/`; os ficheiros que este harness copia vivem na raiz de
// `.agent/scripts/`. Resolver a partir da RAIZ e nao da pasta do ficheiro evita que a proxima
// mudanca de sitio parta isto outra vez em silencio.
const AQUI = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SIMULADOR = resolve(AQUI, "simulate-upgrade.mjs");

/** O `git` das fixtures, sem os `GIT_*` nem a config global de quem corre (#715). A `base` e o ambiente de onde se parte
 *  (o caso do isco passa-lhe um `GIT_DIR`). */
export const git = (dir, args, base = process.env) =>
  execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: gitIsolado(base) });

/** As fixtures que esta suite cria, para o `resumo()` as limpar.
 *
 *  PORQUE REGISTO E NAO `finally` EM CADA TESTE: o `limpa(c)` explicito existe e funciona, mas
 *  depende de quem escreve o teste se lembrar — e nao se lembrou. Onze testes novos deixaram
 *  **1508 pastas** em `tmpdir` num unico dia, porque a varredura de mutacao corre a suite uma vez
 *  por sitio desligado e multiplica cada fuga por dezenas. Quem cria o recurso e que o tem de
 *  saber limpar; um teste nao deve ter de se lembrar. */
const tmpsDaSuite = [];

/** Limpa e esvazia o registo. Exportada para o teste da fuga a poder CHAMAR: uma limpeza que
 *  so acontecesse no fim da suite nao era observavel de dentro dela, e uma correccao que nao
 *  se consegue afirmar nao e uma correccao. */
export function limpaTmpsDaSuite() {
  for (const d of tmpsDaSuite.splice(0)) {
    try {
      rmSync(d, { recursive: true, force: true });
    } catch {
      /* melhor esforco: nunca mascarar o veredicto da suite */
    }
  }
}
const registaTmp = (d) => {
  tmpsDaSuite.push(d);
  return d;
};

/** Um repo git minimo que passa o guarda "sou o template?": tem `BOOTSTRAP.md` e nao tem
 *  marca. O conteudo e o minimo para o simulador chegar ao passo que se quer medir. */
export function repo({ comTag = null, comMarca = false, semBootstrap = false, gitBase = process.env } = {}) {
  const dir = registaTmp(mkdtempSync(join(tmpdir(), "sim-up-")));
  mkdirSync(join(dir, ".agent", "scripts"), { recursive: true });
  if (!semBootstrap) writeFileSync(join(dir, ".agent/BOOTSTRAP.md"), "# Bootstrap\n");
  if (comMarca) writeFileSync(join(dir, ".agent/.template-version"), "commit: abc1234abc1234abc1234abc1234abc1234abcde\n");
  writeFileSync(join(dir, "README.md"), "# repo\n");
  git(dir, ["init", "-q", "-b", "main"], gitBase);
  git(dir, ["config", "user.email", "t@t"], gitBase);
  git(dir, ["config", "user.name", "t"], gitBase);
  git(dir, ["add", "-A"], gitBase);
  git(dir, ["commit", "-qm", "inicial"], gitBase);
  if (comTag) {
    git(dir, ["tag", comTag], gitBase);
    // Sem um commit A SEGUIR a tag, a tag E o HEAD — que e o caso do "delta vazio".
  }
  return dir;
}

/** Corre o simulador DENTRO de `dir`. O simulador resolve a raiz a partir do seu proprio
 *  caminho, logo tem de ser copiado para la — correr o daqui mediria ESTE repo.
 *  `sobrepoe` troca modulos de `lib/` DEPOIS da copia (`{ "upgrade-mecanico.mjs": src }`): e
 *  como se injecta um motor avariado, para medir o que o simulador apanha quando o motor erra. */
export function corre(dir, args = [], sobrepoe = {}, env = undefined) {
  copiaSimulador(dir, sobrepoe);
  try {
    const opts = { cwd: dir, encoding: "utf8", ...(env ? { env: { ...process.env, ...env } } : {}) };
    return { code: 0, out: execFileSync(process.execPath, [join(dir, ".agent/scripts/simulate-upgrade.mjs"), ...args], opts) };
  } catch (err) {
    return { code: err.status ?? -1, out: (err.stdout ?? "") + (err.stderr ?? "") };
  }
}

/** A copia do simulador e da `lib/` real para `dir`, a parte do `corre` (#490): o `contraProjeto`
 *  commita-a ANTES da tag, para o template ficar limpo numa tag como a 2b exige — e a varredura
 *  continua a medir a `lib/`, porque o mutante e copiado e commitado antes de correr. */
export function copiaSimulador(dir, sobrepoe = {}) {
  mkdirSync(join(dir, ".agent", "scripts", "lib"), { recursive: true });
  mkdirSync(join(dir, ".agent", "scripts", "guards"), { recursive: true });
  // A `lib/` INTEIRA, e nao os modulos nomeados um a um. A lista a mao era uma segunda copia
  // das dependencias do simulador, a ter de concordar com os `import` dele sem nada a
  // verifica-lo (`TP8`): bastou extrair um modulo para as 14 suites sinteticas rebentarem com
  // `ERR_MODULE_NOT_FOUND`, que nao diz "falta uma linha no harness". Copiar de mais e barato;
  // um modulo que ninguem importa nao chega a ser lido.
  for (const [de, para] of [
    [SIMULADOR, ".agent/scripts/simulate-upgrade.mjs"],
    ...readdirSync(resolve(AQUI, "lib"))
      .filter((f) => f.endsWith(".mjs"))
      .map((f) => [resolve(AQUI, "lib", f), `.agent/scripts/lib/${f}`]),
  ]) {
    writeFileSync(join(dir, para), readFileSync(de, "utf8"));
  }
  for (const [f, src] of Object.entries(sobrepoe)) writeFileSync(join(dir, ".agent/scripts/lib", f), src);
}

/**
 * Monta um TEMPLATE sintetico (tag `v1.0.0`, e o "hoje" num commit a seguir com a tag `v2.0.0`, #490) e, a partir da tag, um PROJETO
 * derivado com marca — e corre o modo `--projeto` do simulador, que mede a seccao 2b.
 *
 * O simulador corre do lado do TEMPLATE, apontado ao projeto: a copia que um derivado tem e
 * sempre a antiga, e um flag do lado dele so serviria a partir do upgrade seguinte.
 *
 * @param {object} o
 * @param {object} o.hoje    ficheiros do template DEPOIS da tag (o upgrade a medir)
 * @param {object} o.projeto ficheiros a sobrepor no projeto (o estado proprio dele)
 * @param {string|null} o.marca conteudo do `.agent/.template-version`; `null` nao o escreve
 * @param {string} o.naMarca  linhas a acrescentar a marca por omissao (ex.: `modo: parcial\n`, #429)
 * @param {object} o.ontem   ficheiros do template JA na tag (o projeto herda-os intactos)
 */
// `marca` pode ser uma FUNCAO `({ tpl, sha })` (#490): monta no template o que a marca cita (um commit
// fora das tags). `tagHoje: null` deixa o "hoje" sem tag; `extra` sao argumentos a mais (o `--keep`).
export function contraProjeto({ ontem = {}, hoje = {}, projeto = {}, marca = undefined, naMarca = "", base = tmpdir(), fronteiraEm, sujoNoTemplate = {}, sujoNoProjeto = {}, tmp, tagHoje = "v2.0.0", extra = [] } = {}) {
  const tpl = registaTmp(mkdtempSync(join(base, "sim-up-tpl-")));
  const proj = registaTmp(mkdtempSync(join(base, "sim-up-proj-")));
  const escreve = (base, ficheiros) => {
    for (const [rel, c] of Object.entries(ficheiros)) {
      if (c === null) {
        rmSync(join(base, rel), { force: true });
        continue;
      }
      mkdirSync(dirname(join(base, rel)), { recursive: true });
      writeFileSync(join(base, rel), c);
    }
  };

  escreve(tpl, { ...templateSintetico(), ...ontem });
  git(tpl, ["init", "-q", "-b", "main"]);
  git(tpl, ["config", "user.email", "t@t"]);
  git(tpl, ["config", "user.name", "t"]);
  // O `.gitignore` GLOBAL de quem corre nao entra (`TP3`): os casos de recusa contam ficheiros nao
  // seguidos, que um `.gitignore` global (ex.: com a pasta do agente) escondia nessa maquina e so nela.
  git(tpl, ["config", "core.excludesFile", "/dev/null"]);
  git(tpl, ["add", "-A"]);
  git(tpl, ["commit", "-qm", "ontem"]);
  git(tpl, ["tag", "v1.0.0"]);
  const sha = git(tpl, ["rev-parse", "v1.0.0^{commit}"]).trim();

  // O projeto sai da TAG — e nao do template de hoje. Um projeto montado do HEAD ja teria tudo,
  // e a medicao do que o upgrade acrescenta daria sempre vazio: verde por construcao.
  escreve(proj, { ...templateSintetico(), ...ontem });
  escreve(proj, projeto);
  rmSync(join(proj, ".agent/BOOTSTRAP.md"), { force: true });
  if (marca !== null) {
    const m = typeof marca === "function" ? marca({ tpl, sha }) : marca;
    writeFileSync(join(proj, ".agent/.template-version"), m ?? `template: ${tpl}\ncommit: ${sha}\ndata: 2026-01-01\n${naMarca}`);
  }
  git(proj, ["init", "-q", "-b", "main"]);
  git(proj, ["config", "user.email", "t@t"]);
  git(proj, ["config", "user.name", "t"]);
  git(proj, ["add", "-A"]);
  git(proj, ["commit", "-qm", "projeto"]);

  // Só AGORA o template avanca para "hoje": e este delta que o modo tem de medir.
  //
  // `--allow-empty` porque os testes de RECUSA nao precisam de delta nenhum — recusam antes de
  // chegar a medir. Sem ele o `git` abortava o commit vazio, o harness rebentava com "Command
  // failed" e quatro controlos negativos ficavam vermelhos por uma razao que nada tem a ver com
  // o que afirmam. Um erro de fixture lido como um defeito e pior do que nenhum teste.
  //
  // O "hoje" fica LIMPO NUMA TAG (#490): e o que a 2b exige do template. A copia do simulador entra
  // antes do commit (a real esmaga a `lib/` falsa do `templateSintetico`, como sempre).
  escreve(tpl, hoje);
  copiaSimulador(tpl);
  git(tpl, ["add", "-A"]);
  git(tpl, ["commit", "-q", "--allow-empty", "-m", "hoje"]);
  if (tagHoje !== null) git(tpl, ["tag", tagHoje]);

  // Alteracoes POR COMMITAR: no template, a 2b recusa-as (#490); no projeto, a fronteira di-lo (#304).
  escreve(tpl, sujoNoTemplate);
  escreve(proj, sujoNoProjeto);

  // O staging da fronteira (#304) numa pasta da SUITE: o do simulador persiste de proposito, e a
  // varredura corre esta suite dezenas de vezes. `fronteiraEm: null` corre SEM a opcao (o staging por
  // omissao, que o teste apaga); uma string e passada tal e qual, e uma FUNCAO recebe `{ proj, tpl }` —
  // os casos de recusa que apontam para dentro do projeto que so aqui existe (#317).
  const fronteira =
    fronteiraEm === undefined ? registaTmp(mkdtempSync(join(base, "sim-up-fronteira-"))) : typeof fronteiraEm === "function" ? fronteiraEm({ proj, tpl }) : fronteiraEm;
  const args = [`--projeto=${proj}`, ...(fronteira === null ? [] : [`--fronteira-em=${fronteira}`]), ...extra];
  // `tmp`: o TMPDIR do simulador, para um teste do staging por omissao o apagar sem tocar no de mais ninguem.
  // Uma FUNCAO recebe `{ proj }`: o TMPDIR dentro do projeto, que so existe a esta altura (#317).
  const t = typeof tmp === "function" ? tmp({ proj }) : tmp;
  return { tpl, proj, fronteira, ...corre(tpl, args, {}, t ? { TMPDIR: t } : undefined) };
}

export const exige = ({ code, out }, { codigo, inclui = [], exclui = [] }) => {
  const p = [];
  if (code !== codigo) p.push(`exit ${code}, esperado ${codigo}`);
  for (const t of inclui) if (!out.includes(t)) p.push(`output devia conter ${JSON.stringify(t)}`);
  for (const t of exclui) if (out.includes(t)) p.push(`output NAO devia conter ${JSON.stringify(t)}`);
  if (p.length) p.push(`--- output ---\n${out.slice(0, 700)}`);
  return p;
};

console.log("\n=== Testes do simulador de /upgrade ===\n");
/** O `ci.yml` de um projeto PARCIAL de verdade: sem o job `guard-tests` (#429). Uma so definicao, para os casos do modo
 *  (`tests-medida-2b-modo.mjs`) e os da origem (`tests-upgrade-origem.mjs`, #509). */
export const SEM_JOB = { ".github/workflows/ci.yml": "jobs:\n  outro:\n    steps: []\n" };

export const BASE = {
  ".agent/scripts/x.mjs": "// script\n",
  ".claude/hooks/h.mjs": "// hook\n",
  ".agent/rules/anti-patterns-template.md": "# Template\n\n## TP1 — um\n",
  // O ID e MONTADO: escrito por extenso, este ficheiro passava a CITAR um anti-padrao que o
  // template nu nao define, e o Guard 15 reprovava o repo. E a convencao do
  // `tests-anti-patterns.mjs`, e foi o guard que a exigiu aqui tambem.
  ".agent/rules/anti-patterns.md": `# Projeto\n\n> cabecalho\n\n---\n\n## ${"AP" + "1"} — meu\n`,
};

/** `base` e a pasta onde os dois tmpdirs nascem. Existe **so** para o teste da fuga poder medir
 *  "nao ficou nada para tras" numa pasta que e SO dele: contar `sim-up-*` no `tmpdir()` do
 *  sistema seria um teste a depender do estado da maquina (`TP3`) — qualquer outra corrida a
 *  acontecer ao mesmo tempo pintava-o de vermelho sem haver defeito nenhum. */
/** `tag` e a versao de onde o consumidor saiu. Parametrizavel porque ha um caminho de recusa que
 *  so se alcanca com uma tag que o `git` nao resolve — e sem ele a lista do que saiu do template
 *  sairia VAZIA, que se le como "nada saiu" (`TP2`). */
/** `prepara(dir)`: mexe na copia do consumidor depois de escrita e antes do motor — o que um mapa
 *  `{caminho: conteudo}` nao exprime (um symlink, #290). */
/** `origem` (#490): por omissao o "hoje" e commitado e tagueado `v2.0.0`, e o motor confirma que o
 *  `root` esta limpo numa tag. `"disco"` deixa-o por commitar e pede ao motor que leia o disco — so
 *  para os casos que medem o disco ou uma falha do git dentro do motor. `motor` separa as duas metades
 *  (o "hoje" por commitar, e o motor com `"ref"`): e o controlo de que o `"disco"` e o que deixa medir. */
export function cenario({ ontem, hoje, consumidor = null, constantes = [], base = tmpdir(), tag = "v1.0.0", prepara = null, origem, motor = origem }) {
  ontem = { ...BASE, ...ontem };
  hoje = { ...BASE, ...hoje };
  if (consumidor) consumidor = { ...BASE, ...consumidor };
  const root = mkdtempSync(join(base, "sim-up-root-"));
  const dir = mkdtempSync(join(base, "sim-up-cons-"));
  try {
    for (const [rel, c] of Object.entries(ontem)) {
      if (c === null) continue; // `null` = este ficheiro NAO existe, e e isso que se mede
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      writeFileSync(join(root, rel), c);
    }
    git(root, ["init", "-q", "-b", "main"]);
    git(root, ["config", "user.email", "t@t"]);
    git(root, ["config", "user.name", "t"]);
    // O `.gitignore` GLOBAL de quem corre nao entra: com `*.pem` la, o teste da segunda camada
    // via o ficheiro como "ignorado" e reprovava nessa maquina e so nela (`TP3`). Em producao o
    // motor respeita-o, e deve — e so a fixture que tem de ser igual em todo o lado.
    git(root, ["config", "core.excludesFile", "/dev/null"]);
    git(root, ["add", "-A"]);
    git(root, ["commit", "-qm", "ontem"]);
    git(root, ["tag", "v1.0.0"]);
    for (const [rel, c] of Object.entries(hoje)) {
      if (c === null) {
        // `null` em `hoje` = o template JA NAO TEM este ficheiro. Tem de o APAGAR, nao so saltar a
        // escrita: o passo do `ontem` ja o pos no disco, e saltar deixava-o la. O comentario dizia
        // "nao existe" e o codigo fazia "nao sobrescreve" — duas coisas diferentes, e a diferenca
        // so aparece quando alguem tenta medir uma REMOCAO. Foi o que aconteceu.
        rmSync(join(root, rel), { force: true });
        continue;
      }
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      writeFileSync(join(root, rel), c);
    }
    if (origem !== "disco") {
      git(root, ["add", "-A"]);
      git(root, ["commit", "-q", "--allow-empty", "-m", "hoje"]);
      git(root, ["tag", "v2.0.0"]);
    }

    for (const [rel, c] of Object.entries(consumidor ?? ontem)) {
      if (c === null) continue;
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), c);
    }
    mkdirSync(join(dir, ".agent", "context"), { recursive: true });
    writeFileSync(join(dir, ".agent/context/session.md"), "# estado do projeto\n");
    if (prepara) prepara(dir);

    const razoes = [];
    const medido = aplicaUpgradeMecanico({
      dir,
      root,
      tag,
      fatal: (m) => {
        // A razao VAI na excepcao. Sem isto, um caso que rebentasse dizia so "__fatal__" e
        // obrigava a instrumentar o motor para se perceber porque — foi o que aconteceu.
        razoes.push(m);
        throw new Error(`__fatal__: ${m}`);
      },
      substituto: "Consumidor",
      constantes,
      ...(motor === undefined ? {} : { origem: motor }),
    });
    return { dir, root, medido, razoes, ler: (rel) => (existsSync(join(dir, rel)) ? readFileSync(join(dir, rel), "utf8") : null) };
  } catch (err) {
    // Os casos que medem uma RECUSA fazem o `fatal` lancar daqui de dentro. O chamador escreve
    // `let c; try { c = cenario(...) } finally { limpa(c) }` — e no throw o `c` ainda e
    // `undefined`, logo o `limpa` nao limpava nada. Quem criou os dois tmpdirs foi esta funcao,
    // logo e ela que os desfaz quando nao chega a entrega-los.
    //
    // Medido: 8 diretorios por corrida, 1621 acumulados (4,1 GB), cada um com um repo `git init`
    // dentro. Nao era so disco: o indexador do macOS percorria-os e as medicoes de tempo desta
    // propria suite sairam 3x inflacionadas — uma fuga de recursos que falsifica benchmarks e
    // que nenhuma leitura do teste denunciava, porque o teste PASSA.
    limpa({ dir, root });
    throw err;
  }
}

export const limpa = (c) => {
  for (const d of [c?.dir, c?.root]) if (d) rmSync(d, { recursive: true, force: true });
};


/** Um template minimo mas COMPLETO: tem tudo o que o simulador toca. As constantes adaptaveis
 *  estao ca todas porque o motor as procura pelo nome e para se faltar uma — de proposito. */
export function templateSintetico(extra = {}) {
  const constantes = {
    // `ALVOS_REPROVAM` entra aqui porque entrou na lista das constantes preservadas: o motor
    // procura-a pelo nome e REPROVA se nao a encontrar — e reprova bem, porque a tabela do
    // `/upgrade` estaria a mandar preservar algo que nao existe. Quem fica incompleta e a
    // fixture, nao o motor.
    ".agent/scripts/check-bundle-sizes.mjs": 'const TARGETS = {\n  "/": { name: "Home", target: 160, alarm: 180 },\n};\n',
    // A DECISAO vive a parte, e e ela que o simulador suspende. Estava dentro do ficheiro da
    // logica e o upgrade atropelava-a — foi essa a mudanca que a separacao veio fechar.
    ".agent/scripts/config/bundles.mjs": "export const ALVOS_REPROVAM = true;\n",
    ".agent/scripts/check-doc-versions.mjs": "const BANNED = [\n];\n",
    ".agent/scripts/guards/versions.mjs": "const CHECKS = [\n];\n",
    ".agent/scripts/check-test-surface.mjs": "const TEST_GLOBS = [\n];\nconst CONFIG_GLOBS = [\n];\n",
    ".agent/scripts/lib/surface-patterns.mjs": "const CONTAGENS = [\n];\n",
    // A lista de nomes de IA do `commit-msg` (#278), tambem preservada pelo nome.
    ".githooks/lib/commit-msg.mjs": "const IA = /claude/i;\n",
    // O guard dos tamanhos exporta TRES coisas que a adaptacao 2b usa: a tabela que reescreve, e
    // a contagem/limite que importa dele para nao existir uma segunda copia da mesma regra. Uma
    // fixture so com a tabela fazia o import trazer `undefined` e a simulacao rebentava — a
    // recusa estava certa, a fixture e que estava incompleta.
    ".agent/scripts/guards/sizes.mjs":
      "export const LIMITE = 500;\n" +
      "export const contaLinhas = (src) => src.replace(/\\n$/, \"\").split(\"\\n\").length;\n" +
      "export const TETOS = {\n};\n",
  };
  return {
    ".agent/BOOTSTRAP.md": "# Bootstrap\n\n### 2.2 Ficheiros a GERAR\n\n| `.agent/rules/business-logic.md` |\n\n### 2.3 Outra\n",
    ".github/workflows/ci.yml": "jobs:\n  guard-tests:\n    steps:\n      - run: node .agent/scripts/stub.mjs\n",
    ".agent/scripts/stub.mjs": 'console.log("  1 passaram, 0 falharam.");\n',
    ".claude/hooks/h.mjs": "// hook\n",
    ".agent/context/session.md": "# estado\n",
    ".agent/rules/anti-patterns-template.md": "# Template\n\n## TP1 — um\n",
    ".agent/rules/anti-patterns.md": `# Projeto\n\n> cabecalho\n\n---\n\n## ${"AP" + "1"} — meu\n`,
    ...constantes,
    ...extra,
  };
}

/** Monta um repo com esse template, tagado, e corre o SIMULADOR la dentro. `hoje` muda o
 *  template DEPOIS da tag (`null` apaga): e o que o upgrade traz. */
export function pontaAPonta(extra = {}, hoje = {}, sobrepoe = {}) {
  const dir = registaTmp(mkdtempSync(join(tmpdir(), "sim-up-e2e-")));
  for (const [rel, c] of Object.entries(templateSintetico(extra))) {
    if (c === null) continue;
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), c);
  }
  git(dir, ["init", "-q", "-b", "main"]);
  git(dir, ["config", "user.email", "t@t"]);
  git(dir, ["config", "user.name", "t"]);
  git(dir, ["add", "-A"]);
  git(dir, ["commit", "-qm", "ontem"]);
  git(dir, ["tag", "v1.0.0"]);
  writeFileSync(join(dir, "NOVO.md"), "# ha delta\n");
  for (const [rel, c] of Object.entries(hoje)) {
    if (c === null) rmSync(join(dir, rel), { force: true });
    else writeFileSync(join(dir, rel), c);
  }
  git(dir, ["add", "-A"]);
  git(dir, ["commit", "-qm", "hoje"]);
  return { dir, ...corre(dir, [], sobrepoe) };
}

/** O runner desta suite e os seus contadores.
 *
 *  Vivem aqui pela mesma razao que o `sandbox()`: a suite passou as 500 linhas e a catraca do
 *  Guard 17 manda dividir antes de acrescentar. E o mesmo desenho do `test-sweep-harness.mjs` —
 *  quem monta fixtures conta tambem o veredicto, e a suite fica so com as ASSERCOES, que e o que
 *  se le quando se quer saber o que esta garantido. */
let passed = 0;
const falhas = [];

export function test(nome, fn) {
  try {
    const problemas = fn() ?? [];
    if (problemas.length === 0) {
      passed++;
      console.log(`  PASS  ${nome}`);
    } else {
      falhas.push({ nome, problemas });
      console.log(`  FAIL  ${nome}`);
      for (const p of problemas) console.log(`          ${p}`);
    }
  } catch (err) {
    falhas.push({ nome, problemas: [`rebentou: ${err.message}`] });
    console.log(`  FAIL  ${nome}\n          rebentou: ${err.message}`);
  }
  // FAIL-FAST (#157): DEPOIS de a linha `FAIL` sair e de o `fn` ter limpo o que montou. O
  // `resumo()` apaga as fixtures da suite antes de sair.
  if (FAIL_FAST && falhas.length) resumo();
}

/** O veredicto da suite. SAI daqui, como o `resumo()` do `test-harness.mjs`: devolver um codigo
 *  tirava o `process.exit(1)` de dentro do runner, que e a marca por onde o `check-test-surface`
 *  reconhece que uma suite ainda tem veredicto. Ja foi apanhado uma vez. */
export function resumo() {
  // As fixtures saem SEMPRE, passe ou falhe a suite. Antes deste bloco ficavam todas, e o
  // custo nao e o disco: uma medicao de tempo feita com milhares de pastas orfas ao lado mede
  // outra coisa (ja inflou uma em 3x).
  limpaTmpsDaSuite();
  console.log("");
  console.log(`  ${passed} passaram, ${falhas.length} falharam.`);
  if (falhas.length) {
    console.log("\n  Um simulador que falhe ABERTO da por verificada a metade do produto que ninguem mede.\n");
    process.exit(1);
  }
  console.log("\n  Todos os testes do simulador de /upgrade passaram.\n");
  process.exit(0);
}
