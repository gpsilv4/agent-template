/**
 * As CATEGORIAS do `/upgrade`: o que se copia, o que e do projeto e o que mudou de casa — {{PROJECT_NAME}}
 *
 * Saiu do `lib/upgrade-mecanico.mjs` quando ele chegou as 500 linhas (#243). A fronteira e a do
 * proprio motor: aqui os DADOS (as listas e o que conta como substituivel), la a logica que os
 * aplica e que escreve por cima dos ficheiros de um consumidor. O motor reexporta tudo, logo
 * quem ja os importava de la nao muda.
 *
 * Um so sitio de recusa, o `colisoesDoProjeto` (o manifesto de um ADOTADO ilegivel, #290), movido do motor para lhe
 * dar folga (#529); o resto sao listas, e um percurso de arvore.
 */
import { readdirSync, existsSync, readFileSync } from "fs";
import { join } from "path";
import { WORKFLOWS_MINIMO } from "./marca.mjs";
import { leOuNull } from "./ficheiros.mjs";

/** Tipos que a Fase 2.1 do BOOTSTRAP manda varrer. Curta de mais, sobram placeholders — e o
 *  Guard 13 denuncia-o no fim, por desenho. */
const SUBSTITUIVEIS = /\.(md|mdc|mjs|json|yml|yaml|toml)$/;
const SUBSTITUIVEIS_SEM_EXT = new Set(["LICENSE", "CODEOWNERS"]);
export const substituivel = (rel, nome) =>
  rel.startsWith(".githooks/") || SUBSTITUIVEIS.test(nome) || SUBSTITUIVEIS_SEM_EXT.has(nome);

/** `{{args}}` e um placeholder dos command templates do Gemini, nao do bootstrap. */
export const PLACEHOLDER = /\{\{(?!args\})[A-Z_]+\}\}/g;

/** Percorre uma arvore em profundidade. `.git` fora — nao e conteudo do projeto. */
export function andaFicheiros(base, fn, rel = "") {
  for (const e of readdirSync(join(base, rel), { withFileTypes: true })) {
    const sub = rel ? `${rel}/${e.name}` : e.name;
    if (e.name === ".git") continue;
    if (e.isDirectory()) andaFicheiros(base, fn, sub);
    else fn(sub, e.name);
  }
}

/** Os prefixos que o upgrade COPIA, e portanto os unicos sobre os quais pode dizer que algo
 *  "saiu do template". Fora deles vive o projeto, e o que la desaparece nao e da nossa conta.
 *
 *  `.agent/rules/` fica de FORA de proposito: o upgrade so traz de la o catalogo de
 *  anti-padroes do template, e as restantes rules sao diff-e-decidir. Propor apagar uma rule
 *  que o projeto customizou seria propor apagar trabalho.
 *
 *  `.github/scripts/` entrou com o `release-da-tag.sh` (#277): e maquinaria do template como as
 *  outras duas, e a suite dele vive em `.agent/scripts/tests/` — copiada sem ele, reprovava em
 *  todo o projeto atualizado (medido pelo `simulate-upgrade`). */
/*  `.githooks/` entrou com o #278: o `commit-msg` passou a ponteiro para `lib/commit-msg.mjs`, e um
 *  projeto que trouxesse o ponteiro sem o modulo ficava com um hook que rebenta no `import`. */
export const PREFIXOS_COPIADOS = [".agent/scripts/", ".claude/hooks/", ".github/scripts/", ".githooks/"];

/** Constantes que MUDARAM DE CASA entre versoes, e para onde foram.
 *
 *  PORQUE EXISTE: quando uma constante sai da logica para `config/`, um consumidor que a tenha
 *  customizado **perde a customizacao em silencio** — o ficheiro da logica e substituido, a
 *  entrada sai de `CONSTANTES_DO_PROJETO`, e o `config/` novo chega com os defaults ("copiar se
 *  AUSENTE"). O `upgrade-why.md` ja o diz melhor: *"diferenca de output apanha o que some, nao
 *  apanha um default que regressa"*.
 *
 *  NAO MIGRA AUTOMATICAMENTE, e e deliberado: o formato pode ter mudado com a mudanca de casa
 *  (aqui mudou — `TEST_GLOBS` passou a ser a concatenacao da config com um glob do template), e
 *  um motor que adivinhasse o merge entregava uma configuracao que ninguem escreveu. Avisa, e
 *  quem decide e o consumidor.
 *
 *  ENCOLHE COM O TEMPO: uma entrada so serve enquanto houver consumidores a saltar por cima da
 *  versao em que a mudanca aconteceu. Ao remover uma, remover tambem o seu caso de teste. */
export const MIGRACOES = [
  { rel: ".agent/scripts/check-test-surface.mjs", nome: "TEST_GLOBS", para: ".agent/scripts/config/superficie-de-teste.mjs" },
  { rel: ".agent/scripts/check-test-surface.mjs", nome: "CONFIG_GLOBS", para: ".agent/scripts/config/superficie-de-teste.mjs" },
  // As pastas de scripts do projeto que o Guard 20 procura (#176).
  { rel: ".agent/scripts/guards/citacoes.mjs", nome: "MAQUINARIA", para: ".agent/scripts/config/guards-do-projeto.mjs" },
];

// So as categorias que a tabela do `/upgrade` marca como mecanicas. As de julgamento ("diff e
// decidir caso a caso") ficam com a versao ANTIGA — ver "o que este modulo nao faz" no cabecalho
// do `upgrade-mecanico.mjs`.

/** As constantes que sao do PROJETO e sobrevivem a copia. Fonte: a tabela de categorias do
 *  `.agent/workflows/upgrade.md`.
 *
 *  Escrita aqui e nao lida de la porque parsear a tabela amarra isto a formatacao de um
 *  markdown. O preco e poder envelhecer por OMISSAO (uma constante nova que ninguem
 *  acrescente); nao envelhece por APODRECIMENTO, porque uma que desapareca do ficheiro novo
 *  reprova em voz alta no motor (`aplicaUpgradeMecanico`, em `upgrade-mecanico.mjs`).
 *
 *  Escrever esta lista ja rendeu: a tabela do workflow dizia `CONTAGENS` em
 *  `check-test-surface.mjs`, e ela vive em `surface-patterns.mjs`. Um consumidor a seguir a
 *  instrucao copiava o ficheiro por inteiro e perdia as suas contagens em silencio. */
// As duas dos BUNDLES sairam desta lista: `TARGETS` e `ALVOS_REPROVAM` mudaram-se para
// `.agent/scripts/config/bundles.mjs`, que o `/upgrade` nunca SUBSTITUI (mas copia se o
// consumidor ainda nao a tiver — ver o filtro em `trazerDoHead`, no `upgrade-mecanico.mjs`). Preservar por nome era a
// mitigacao; separar a configuracao da logica **fecha a classe** — a lista deixa de ter de
// crescer a cada decisao nova, e era por ela envelhecer que a suspensao do gate se perdeu numa
// ronda real, em silencio.
//
// As que ficam sao as que ainda vivem dentro de ficheiros de logica. A lista encolhe a cada
// uma que se mude, e o objectivo e **desaparecer**.
/** As `colisoes` de um projeto ADOTADO (#288): ficheiros DELE com o caminho de um do template.
 *  Nao se copiam, nao sao "alterados" nem "removidos" — sao do projeto (#290). Um manifesto que
 *  nao se le e PARAR, e nao "nao ha colisoes": seria medir por cima do que e dele sem o saber.
 *  Saiu do `upgrade-mecanico.mjs` tal e qual (#529, folga): `fatal` e o do motor, e nao retorna. */
export function colisoesDoProjeto(dir, fatal) {
  const c = leOuNull(join(dir, ".agent/adocao.json"));
  if (c === null) return new Set();
  let m = null;
  try {
    m = JSON.parse(c);
  } catch {
    // cai no fatal abaixo, com a razao
  }
  if (!Array.isArray(m?.colisoes) || !m.colisoes.every((x) => typeof x === "string")) {
    fatal(".agent/adocao.json ilegivel — sem ele nao sei que ficheiros sao do projeto adotado (#290)");
  }
  // `a copiar` e uma adocao interrompida: as colisoes que apareceram durante a copia so entram
  // no manifesto final, logo esta lista pode estar incompleta.
  if (m.estado !== "completo" && m.estado !== "commitado") {
    fatal(`.agent/adocao.json com estado "${m.estado}" — a adocao nao acabou, e as colisoes podem estar incompletas (#290)`);
  }
  return new Set(m.colisoes);
}

export const CONSTANTES_DO_PROJETO = [
  [".agent/scripts/check-doc-versions.mjs", "BANNED"],
  [".agent/scripts/guards/versions.mjs", "CHECKS"],
  [".agent/scripts/lib/surface-patterns.mjs", "CONTAGENS"],
  // A lista de nomes de IA do `commit-msg` (#278): a recusa manda o projeto ajusta-la ali, e o
  // `/upgrade` passou a copiar o `.githooks/`. Na casa antiga (`.githooks/commit-msg`, ate a v0.54.0)
  // estava em varias linhas e o motor nao a le: essa unica mudanca de casa aparece em `substituidos`.
  [".githooks/lib/commit-msg.mjs", "IA"],
];

/** Um workflow ESSENCIAL (`WORKFLOWS_MINIMO`) que o projeto apagou VOLTA SEMPRE, com os wrappers (#529): o resto do que
 *  o projeto apagou fica apagado. Um wrapper so volta para uma pasta que o projeto tem — sem ela e um opt-out, e o
 *  Guard 6 le-o assim (`semPastaDeWrapper`, a mesma regra da copia). */
export function voltaSempre(rel, dir) {
  const m = /^(\.agent\/workflows|\.claude\/commands|\.gemini\/commands)\/([\w-]+)\.(md|toml)$/.exec(rel);
  if (!m || !WORKFLOWS_MINIMO.includes(m[2]) || (m[3] === "toml") !== (m[1] === ".gemini/commands")) return false;
  return !semPastaDeWrapper(rel, dir);
}

/** Um wrapper (`.claude/commands/`, `.gemini/commands/`) num projeto que NAO tem a pasta dele: nao se escreve (#365,
 *  #529). Sem a pasta e um opt-out, e o Guard 6 le-o assim; cria-la por um wrapper novo punha-o a reprovar em todos os
 *  outros workflows. A mesma regra para os dois agentes: o `.claude/` entrava inteiro, e um derivado sem os comandos
 *  do Claude recebia `.claude/commands/<novo>.md` sozinho. */
export function semPastaDeWrapper(rel, dir) {
  const m = /^(\.claude\/commands|\.gemini\/commands)\//.exec(rel);
  return m !== null && !existsSync(join(dir, m[1]));
}

/** Os prefixos que o upgrade NAO copia as cegas mas cujo conteudo pode SAIR do template (#367, #529): um workflow e os
 *  seus dois wrappers. Entram so na lista do que saiu (`removidos`); o que se copia continua a ser `PREFIXOS_COPIADOS`. */
export const PREFIXOS_QUE_SAEM = [".agent/workflows/", ".claude/commands/", ".gemini/commands/"];

/** Como se escreve um essencial reposto: um placeholder recebe o valor do projeto so se ele tiver UM (`unico`). Sem
 *  nenhum, ou com dois (um conflito), fica (`{{ X }}`, sem os espacos) e a 2b lista-o para o agente: um nome de fachada
 *  dava uma 2b verde e um upgrade real vermelho no Guard 13, e um conflito abortava a medicao inteira por um ficheiro
 *  que o projeto nem tinha (o `fatal` dos conflitos, #529). */
export const repoeEssencial = ({ substitui, unico }) => (t) =>
  t.replace(PLACEHOLDER, (p) => (unico(p.slice(2, -2)) ? substitui(p) : p));

/** Onde um workflow tem de estar listado (Guards 2, 7, 9a e 9b), e o que la se procura. */
const ENTRADAS = [
  ["CLAUDE.md", (w) => `.agent/workflows/${w}.md`],
  ["GEMINI.md", (w) => `.agent/workflows/${w}.md`],
  ["AGENTS.md", (w) => `\`${w}\``, "na lista de workflows, so o token"],
  ["src/docs/agent-guide.md", (w) => `\`/${w}\``],
];

/**
 * Um essencial reposto (`voltaSempre`), como a 2b o lista: o que ficou por preencher e as linhas que o §2 tem de
 * escrever, lido do ficheiro ja escrito. Nas tabelas o motor nao escreve — os pontos de entrada sao do projeto —, e sem elas os Guards 7/9a/9b
 * reprovam: "nunca trazer e deixar vermelho". A linha e a do TEMPLATE (a primeira linha de tabela com o token); no
 * `AGENTS.md`, uma lista numa so linha, so o token. So nos ficheiros que o projeto tem e onde ele falta.
 * @returns {{caminho: string, pendentes: string[], linhas: {ficheiro: string, linha: string, onde?: string}[]}}
 */
export function essencialReposto(root, dir, caminho) {
  const pendentes = [...new Set(readFileSync(join(dir, caminho), "utf8").match(PLACEHOLDER) ?? [])];
  const w = /^\.agent\/workflows\/([\w-]+)\.md$/.exec(caminho)?.[1];
  const linhas = [];
  for (const [ficheiro, token, onde] of w ? ENTRADAS : []) {
    const doProjeto = existsSync(join(dir, ficheiro)) ? readFileSync(join(dir, ficheiro), "utf8") : null;
    if (doProjeto === null || doProjeto.includes(token(w))) continue;
    const doTemplate = existsSync(join(root, ficheiro)) ? readFileSync(join(root, ficheiro), "utf8") : "";
    const daTabela = doTemplate.split("\n").find((l) => l.startsWith("|") && l.includes(token(w)));
    linhas.push({ ficheiro, linha: onde || !daTabela ? token(w) : daTabela, ...(onde ? { onde } : {}) });
  }
  return { caminho, pendentes, linhas };
}
