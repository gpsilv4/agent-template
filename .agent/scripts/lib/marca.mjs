/**
 * O FORMATO da marca `.agent/.template-version` de um projeto derivado (#722) — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE: a marca era escrita em dois sitios (o bootstrap e o §4) com ordens diferentes, e um `/upgrade`
 * parcial deixou-lhe historico em comentarios. O formato vive aqui uma vez: as chaves, a ordem, os valores, e o leitor
 * de linhas do Guard 25 e do `grava-marca.mjs` (`TP8`). Os leitores de UM campo (o §1, o `versaoDeOrigem`, o
 * `modoDaMarca`) ficam com o seu: ancorados no nome da chave, leem tambem as marcas de antes do formato.
 *
 *   commit: <40 hex>                  o SHA do template de onde o projeto veio (ou `desconhecido`: so sem `versao:` e o Modo B)
 *   versao: vX.Y.Z[-pre]              a tag desse commit (num clone do template fora de uma tag, a anterior)
 *   template: https://<host>/<dono>/<repo>.git
 *   data: AAAA-MM-DD
 *   processo: minimo|completo|a-medida   o eixo do PROCESSO, calculado dos workflows (`processoDe`), nunca a mao
 *   modo: parcial|completo            o eixo da MAQUINARIA (`lib/modo-upgrade.mjs`)
 *   fronteira: vX.Y.Z                 so com `modo: parcial`; o §4 parcial grava-a ou tira-a (`--fronteira=`, #723)
 *
 * Sem comentarios: o porque de um modo vai para o `decisions.md`. Os dois eixos tem nomes distintos de proposito: um
 * "completo" que queria dizer duas coisas ja fez ler "modo parcial" como "processo minimo" (#530).
 *
 * NAO e um entry point, e nao recusa: le e calcula. Quem decide o nivel de cada desvio e o `guards/marca.mjs`.
 */

/** As chaves, pela ordem em que se escrevem. */
export const CHAVES = ["commit", "versao", "template", "data", "processo", "modo", "fronteira"];

/** Os valores de cada eixo. */
export const PROCESSOS = ["minimo", "completo", "a-medida"];
export const MODOS = ["parcial", "completo"];

// As tags que o `/upgrade` aceita (`vX.Y.Z[-pre]`): uma pre-release conta como a tag (o Guard 25 e o `grava-marca`).
const NUMEROS = /^v(\d+)\.(\d+)\.(\d+)/;

/** `a` < `b`, as duas em `vX.Y.Z[-pre]`: a `fronteira:` tem de ser anterior a tag (o Guard 25 e o §4 parcial, #723). */
export const anterior = (a, b) => {
  const [x, y] = [NUMEROS.exec(a).slice(1, 4).map(Number), NUMEROS.exec(b).slice(1, 4).map(Number)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i];
  return false;
};

/** Os workflows do processo minimo (o `BOOTSTRAP.md` §2.6 poda os outros). Sao ESSENCIAIS: nao se podam, e um
 *  `/upgrade` repoe os que faltarem (`voltaSempre`, #529). */
export const WORKFLOWS_MINIMO = ["debug", "deploy", "plan", "review", "upgrade"];

/** Os essenciais que faltam nos workflows `doProjeto` (#529): o Guard 25 reprova, o §4 do `/upgrade` avisa. */
export const essenciaisEmFalta = (doProjeto) => WORKFLOWS_MINIMO.filter((w) => !doProjeto.includes(w));

/** Os workflows do template NESTA versao: o `processo: completo` e "tem todos estes". Um teste no template compara-a
 *  com `.agent/workflows/` (`tests-marca.mjs`), para nao envelhecer quando entra um workflow novo. */
export const WORKFLOWS_DO_TEMPLATE = [
  "audit", "backlog-review", "debug", "deploy", "design-review", "e2e-tests", "grill",
  "market-scan", "plan", "refactor", "review", "security-tests", "setup", "upgrade",
];

/**
 * As linhas da marca, uma a uma: `{ n, chave, valor }` numa linha `chave: valor`, `{ n, comentario }` numa linha `#`,
 * `{ n, outra }` no resto. As vazias nao contam. A chave e o que vem antes do PRIMEIRO `:` de uma palavra no inicio
 * (`[a-z-]+`): um `template: https://...` nao se parte no segundo `:`.
 * @param {string | null} texto
 */
export function linhasDaMarca(texto) {
  const linhas = [];
  (texto ?? "").split(/\r?\n/).forEach((l, i) => {
    const n = i + 1;
    if (l.trim() === "") return;
    if (/^\s*#/.test(l)) return void linhas.push({ n, comentario: l.trim() });
    const m = /^([a-z][a-z-]*):(.*)$/.exec(l);
    if (m) return void linhas.push({ n, chave: m[1], valor: m[2].trim() });
    linhas.push({ n, outra: l.trim() });
  });
  return linhas;
}

/** O URL sem o `utilizador:token@` de um clone privado: um token nunca vai para a marca, que e versionada. */
export const semCredenciais = (url) => url.replace(/^(https?:\/\/)[^@/]*@/, "$1");

/**
 * O URL do template na forma canonica (`https://<host>/<dono>/<repo>.git`), ou `null` quando nao e um URL de um
 * forge (um caminho local, que o §4 escreve quando o clone nao tem `origin`). `git@<host>:<dono>/<repo>` converte-se.
 * @param {string | null} url
 */
export function urlCanonico(url) {
  const v = semCredenciais(url ?? "").trim();
  const m = /^(?:https:\/\/|git@)([\w.-]+)[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(v);
  return m ? `https://${m[1]}/${m[2]}/${m[3]}.git` : null;
}

/**
 * O eixo do PROCESSO, calculado dos workflows que o projeto tem: `minimo` se, dos do template, tem exatamente os do
 * minimo; `completo` se tem todos os do template; `a-medida` no resto. Os workflows PROPRIOS do projeto (que o
 * template nao tem) nao contam: o eixo e sobre o processo do template.
 * @param {string[]} doProjeto   os nomes em `.agent/workflows/` do projeto, sem `.md`
 * @param {string[]} doTemplate  os do template nessa versao
 */
export function processoDe(doProjeto, doTemplate = WORKFLOWS_DO_TEMPLATE) {
  const tem = new Set(doProjeto);
  const doTpl = doTemplate.filter((w) => tem.has(w));
  if (doTpl.length === doTemplate.length) return "completo";
  const minimo = WORKFLOWS_MINIMO.filter((w) => doTemplate.includes(w));
  if (doTpl.length === minimo.length && minimo.every((w) => tem.has(w))) return "minimo";
  return "a-medida";
}
