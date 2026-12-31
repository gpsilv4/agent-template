/**
 * Os pares da varredura dos GUARDS do `check-doc-versions` — o ficheiro de entrada e os modulos de `guards/` — {{PROJECT_NAME}}
 *
 * Sairam do `lib/pares.mjs` quando ele chegou as 495 linhas e o #495 precisava de mais um (o Guard 24), como os dos
 * hooks (#243), dos textos publicos (#375) e dos simuladores (#400). Sai SO o bloco contiguo, e o `pares.mjs` junta-o
 * NO MESMO SITIO da tabela: a varredura corre pela ordem dela, e os shards repartem os sitios pelo indice global
 * (`lib/varredura-fatia.mjs`), logo a ordem nao muda.
 *
 * Nao tem sitios de recusa — e uma tabela. O formato de cada entrada esta no `pares.mjs`.
 */
export const PARES_DOS_GUARDS = [
  {
    alvo: ".agent/scripts/check-doc-versions.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  // O `listDir` com a extensao vazia (#749): sem o ramo, `slice(0, -0)` dava nomes vazios e o Guard 13 nao lia os hooks
  // do git. O neutro e o `slice` de antes; o caso do hook com um placeholder no `tests-placeholders` fica vermelho.
  { alvo: ".agent/scripts/check-doc-versions.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<=\.map\(\(f\) => )\(ext \? f\.slice\(0, -ext\.length\) : f\)/, neutro: "f.slice(0, -ext.length)" },
  {
    // Modulo do Guard 11, extraido do check-doc-versions.mjs. Tem de estar aqui: os avisos
    // vivem neste ficheiro, e sem a entrada a varredura cobriria 652 das 911 linhas
    // originais e reportaria 100% a mentir. A suite e a mesma do ficheiro de origem.
    alvo: ".agent/scripts/guards/settings.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    // `flag(` e obrigatorio aqui: este guard emite quase tudo por um wrapper `flag()` que
    // chama `warn` por dentro. Com o padrao so a ver `warn(`, a varredura media 3 sitios de
    // 21 — e o unico que via era o `warn(` DENTRO do `flag`, cuja mutacao desliga os 18 de
    // uma vez. Media "existe pelo menos um teste que usa o flag", nao a cobertura.
    sinal: /(?<![\w.$])(warn|flag)\(/,
    neutro: "(() => {})(",
  },
  {
    alvo: ".agent/scripts/guards/versions.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    alvo: ".agent/scripts/guards/derived-counts.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    alvo: ".agent/scripts/guards/placeholders.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    // O mesmo guard, o site da NOTE do #496 (as seccoes do `SECURITY.md` em falta): nao reprova, logo o sinal
    // `warn(` de cima nao o ve, e sem este par calar a NOTE passava.
    alvo: ".agent/scripts/guards/placeholders.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])note\(/,
    neutro: "(() => {})(",
  },
  {
    // Guard 25 (a marca, #722): `falha(` reprova e `avisa(` e o que o §4 do `/upgrade` corrige (NOTE); o `warn(` e o
    // `note(` diretos sao os de fora dos dois (o derivado sem marca, o `TEMPLATE_VERSION` que ficou, e um workflow essencial
    // em falta, #529).
    alvo: ".agent/scripts/guards/marca.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])(warn|note|falha|avisa)\(/,
    neutro: "(() => {})(",
  },
  {
    // Guard 21 (o `.agent/context/` do template por estrear). E o unico guard cuja falha nao
    // produz nada de errado NESTE repo — produz um projeto derivado que nasce com o trabalho
    // de outra pessoa dentro. Ninguem repara ate criar um projeto, logo a varredura e a unica
    // coisa que pode afirmar que os quatro sitios de recusa ficam mesmo vermelhos.
    alvo: ".agent/scripts/guards/context-virgem.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    // Modulo dos orcamentos de bytes (guards 1/1b/1c/1d), extraido do check-doc-versions.mjs
    // pela mesma razao que o de baixo: o ficheiro de entrada passou o flag das 500 linhas.
    alvo: ".agent/scripts/guards/budgets.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    // Os guards proprios do projeto e o detetor de guards desligados, extraidos do check-doc-versions.mjs (#539)
    // quando ele chegou as 499 linhas: os dois `warn(` que eram dele vivem aqui.
    alvo: ".agent/scripts/guards/ligacao-proprios.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  {
    // Modulo do Guard 15, extraido do check-doc-versions.mjs quando este passou o flag das
    // 500 linhas. A suite e a mesma do ficheiro de origem: o `tests-anti-patterns.mjs` corre
    // por importacao a partir dela, nao por si.
    alvo: ".agent/scripts/guards/anti-patterns.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])warn\(/,
    neutro: "(() => {})(",
  },
  // O Guard 23 varre o que o `settings.json` abre (#630). Cada neutro devolve o comportamento do `main`, onde so os tres
  // nomes fixos se varriam: o `.env.dist` aberto, o `!` opaco e o JSON ilegivel passavam sem nada. ANTES do Guard 24:
  // o bloco deste ficheiro acaba nele (o `tests-pares.mjs` prende o vizinho do bloco seguinte).
  { alvo: ".agent/scripts/guards/env-example.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /new Set\(\[\.\.\.NOMES_DE_EXEMPLO, \.\.\.nomes\]\)/, neutro: "NOMES_DE_EXEMPLO" },
  { alvo: ".agent/scripts/guards/env-example.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<=const problemas = )opacos\.map\(/, neutro: "[].map(" },
  { alvo: ".agent/scripts/guards/env-example.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /JSON\.parse\(texto\)/, neutro: "({})" },
  { alvo: ".agent/scripts/guards/env-example.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<=if \()nomes\.has\(e\.name\)\) exemplos/, neutro: "NOMES_DE_EXEMPLO.has(e.name)) exemplos" },
  { alvo: ".agent/scripts/guards/env-example.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /exemplosEm\(raiz, nomes\)/, neutro: "exemplosEm(raiz)" },
  // `lib/permissoes.mjs`: o que um `!` abre (o nome) e o que nao se sabe (o opaco: glob, pasta, fora do repo).
  { alvo: ".agent/scripts/lib/permissoes.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<=if \()!nome \|\| /, neutro: "" },
  { alvo: ".agent/scripts/lib/permissoes.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /\|\| GLOB\.test\(nome\) /, neutro: "" },
  { alvo: ".agent/scripts/lib/permissoes.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /\|\| FORA_DO_REPO\.test\(caminho\)/, neutro: "" },
  { alvo: ".agent/scripts/lib/permissoes.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<=else )nomes\.push\(nome\)/, neutro: "void 0" },
  { alvo: ".agent/scripts/lib/permissoes.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /\.split\(.{3}\)\.pop\(\)/, neutro: "" },
  // As sondas do #800: sem as grafias do `rm`, ou sem uma das duas linhas do `ask` (os atalhos do npm e o `git clean`; os
  // outros `git`), a nota delas nao sai.
  { alvo: ".agent/scripts/lib/permissoes.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /\.\.\.BASH\(.{6}, \[.{10}, .{10}, .{15}, .{24}\], \{ nota: true \}\),/, neutro: "" },
  { alvo: ".agent/scripts/lib/permissoes.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<=\.\.\.BASH\(.{5}, \[).{7}, .{8}, .{8}, .{9}, .{8}, .{7}, .{8}, .{12}, .{12}, .{11},$/, neutro: "" },
  { alvo: ".agent/scripts/lib/permissoes.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /^\s+.{13}, .{14}, .{16}, .{17}, .{15}, .{20}, .{30}(?=\], \{ nota: true \}\),$)/, neutro: "" },
  // O guard da contradicao `allow`/`ask`: com fronteira de palavra (`npm init` fora de `npm i:*`), e o `*` colado cru.
  { alvo: ".agent/scripts/guards/settings.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /(?<=const dentro = \(pa, po, other\) => )pa === po \|\| .+(?=;)/, neutro: "pa.startsWith(po)" },
  { alvo: ".agent/scripts/guards/settings.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /\/\[\^\\s:\]\\\*\\\)\$\/\.test\(other\) \? po : /, neutro: "" },
  // Os guards 1b e 1e medem como num derivado (#694): cada placeholder conta a 40 bytes. Cada neutro devolve o que o `main` media (o 2.o sem a normalizacao de CRLF, que os testes nao usam),
  // onde se media o que estava escrito — e um workflow a 11990 bytes com um `{{...}}` passava no template e reprovava
  // num derivado. Um sitio por guard: o `medida(c)` da 1b e o da 1e.
  { alvo: ".agent/scripts/guards/budgets.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /bytes: bytes \+ extra/, neutro: "bytes: bytes" },
  { alvo: ".agent/scripts/guards/budgets.mjs", suite: ".agent/scripts/tests/test-guards.mjs", sinal: /medida\(c\)/, neutro: "({ bytes: Buffer.byteLength(c), porque: \"\" })" },
  {
    // Guard 26 (o reuse do servidor e a porta 3000 nos configs do Playwright, #675a-2): `warn(` e o reuse ligado; `note(`
    // e a porta 3000 e tudo o que o guard nao sabe ler. ANTES do Guard 24, que continua o ultimo do bloco (`tests-pares`).
    alvo: ".agent/scripts/guards/e2e-config.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])(warn|note)\(/,
    neutro: "(() => {})(",
  },
  {
    // Guard 24 (um SDK de analytics, #495): so emite NOTE — o sinal e o `note(`, e nao o `warn(` dos outros. Com o
    // `warn(`, a varredura completa nao encontrava nenhum sitio e dava SINAL ERRADO (a 2.a leitura do plan-auditor).
    alvo: ".agent/scripts/guards/sdks-analytics.mjs",
    suite: ".agent/scripts/tests/test-guards.mjs",
    sinal: /(?<![\w.$])note\(/,
    neutro: "(() => {})(",
  },
];
