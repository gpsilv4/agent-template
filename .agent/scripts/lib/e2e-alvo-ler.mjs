/**
 * O alvo do E2E lido DEPOIS de um `.env`, no config do Playwright (#745, parte 745b) — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE: o `/e2e-tests` §3 manda ler o `PLAYWRIGHT_BASE_URL` e o `E2E_PORT` da shell ANTES de qualquer `.env`.
 * Um `.env` carregado antes preenche-os quando a shell nao os definiu, e o E2E muda de alvo (ou de porta) em silencio —
 * um `.env` de desenvolvimento a apontar para uma base partilhada chega. Isto diz, linha a linha, onde o config le o
 * alvo depois de um carregador. So o script do `/upgrade` (`check-e2e-config.mjs`) o usa; o Guard 26 nao.
 *
 * O ALVO: o `PLAYWRIGHT_BASE_URL`, o `E2E_PORT`, e cada variavel de que o `baseURL:` dependa. Lidos por
 * `process.env.X`, `process.env["X"]`, `process.env?.X` e `const { X } = process.env`. Conta QUALQUER leitura depois de
 * um carregador, e nao so a primeira: a que alimenta o `baseURL` pode ser a segunda.
 *
 * OS CARREGADORES (lista fechada; o resto e `nao-li`). Escritos por palavras, e nao com a sintaxe: a prova de que o
 * script nunca escreve (`tests-check-e2e-config.mjs`) le os imports no texto, tambem nos comentarios, e de proposito.
 * - o import de efeito de `dotenv/config` — sempre: um import e icado e corre antes de qualquer linha do config;
 * - o `.config(...)` do modulo `dotenv` importado por nome (por omissao, `* as`, `= require`) ou guardado numa
 *   constante a partir do require, e o `config(...)` importado pelo nome (ou o seu alias) — so ANTES de uma leitura;
 * - o require de `dotenv` com `.config(...)` encadeado, o require de `dotenv/config` e o `process.loadEnvFile(...)` —
 *   so antes: correm em ordem.
 * Ficam `nao-li`: qualquer outro `import`/`require` cujo especificador contenha `env` (`@next/env` e o `loadEnvConfig`,
 * `@dotenvx/dotenvx`, `dotenv-expand`...), o proprio `dotenv` numa forma fora desta lista (o por omissao e um nome
 * juntos, um import em varias linhas, o import dinamico, outro nome que nao o `config`), e qualquer `import` relativo
 * (`./x`): sao icados e podem carregar um `.env`, e nao se segue o ficheiro; e outro metodo do modulo (`dotenv.populate`).
 * Com um carregador presente, um `baseURL: BASE` segue-se pelas declaracoes (`origem`): as variaveis de que depende sao
 * alvo, e o que nao se segue e `nao-li`. Tambem `nao-li`: uma desestruturacao do ambiente em varias linhas depois de um
 * carregador, e um `/*` ou uma crase que a leitura nao sabe fechar (`semComentarios`).
 *
 * NAO LE O `.env` (D12): tem segredos. O custo e uma sugestao num `.env` que nao define o alvo, e o texto di-lo.
 * Os comentarios (`//` e `/* ... *\/`) contam como vazios: o exemplo do template cita o `dotenv` num comentario.
 *
 * Os eventos nascem aqui, logo este ficheiro esta em `PARES` (`lib/pares.mjs`), com o sinal `evento(`.
 */
import { brutas, semComentarios } from "./e2e-js-texto.mjs";
import { literalEmRegex } from "./regex-literal.mjs";

const ALVOS = ["PLAYWRIGHT_BASE_URL", "E2E_PORT"];
const LEITURA = /\bprocess\.env(?:\??\.([A-Za-z_]\w*)|(?:\?\.)?\[[ \t]*["']([A-Za-z_]\w*)["'][ \t]*\])/g;
// Com ou sem tipo: `const { X }: Record<string, string | undefined> = process.env`.
const DESESTRUTURA = /\{([^}]*)\}(?:[ \t]*:[^=]+)?[ \t]*=[ \t]*process\.env\b/;
const BASEURL = /(?<![\w$.])["']?baseURL["']?[ \t]*:[ \t]*([^,}]+?)[ \t]*(?=,|\}|$)/;
const LITERAL = /^"[^"]*"$|^'[^']*'$|^`[^`$]*`$/;
const ESPECIFICADOR = /(?:\bfrom[ \t]*|\bimport[ \t]*(?:\(?[ \t]*)|\brequire\([ \t]*)(["'])([^"']+)\1/g;
const IMPORT_CONFIG = /^[ \t]*import[ \t]+(["'])dotenv\/config\1/;
const NOME_DO_MODULO = [
  /^[ \t]*import[ \t]+(?:\*[ \t]+as[ \t]+)?([A-Za-z_$][\w$]*)[ \t]+from[ \t]*(["'])dotenv\2/,
  /^[ \t]*import[ \t]+([A-Za-z_$][\w$]*)[ \t]*=[ \t]*require\([ \t]*(["'])dotenv\2[ \t]*\)/,
  /^[ \t]*(?:const|let|var)[ \t]+([A-Za-z_$][\w$]*)[ \t]*=[ \t]*require\([ \t]*(["'])dotenv\2[ \t]*\)/,
];
const NOMEADOS = /^[ \t]*(?:import[ \t]*\{([^}]*)\}[ \t]*from|(?:const|let|var)[ \t]*\{([^}]*)\}[ \t]*=[ \t]*require\()[ \t]*\(?[ \t]*(["'])dotenv\3/;
const EM_ORDEM = /\brequire\([ \t]*(["'])dotenv\1[ \t]*\)[ \t]*\.config\(|\brequire\([ \t]*(["'])dotenv\/config\2[ \t]*\)|\bprocess\.loadEnvFile(?:\?\.)?\(/;
/** O fim de uma desestruturacao em varias linhas: o `}` sem o `{` na mesma linha. */
const FIM_DESESTRUTURA = /^[^{]*\}(?:[ \t]*:[^=]+)?[ \t]*=[ \t]*process\.env\b/;
const IDENTIFICADOR = /^[A-Za-z_$][\w$]*$/;
/** Os nomes do `dotenv` que nao carregam nada (o `parse` le uma string). */
const INOFENSIVOS = new Set(["parse"]);
const chamada = (nome) => new RegExp(String.raw`(?<![\w$.])${literalEmRegex(nome)}\(`);

// --- A origem do `baseURL` -----------------------------------------------------------------------------------------
// `baseURL: BASE` segue-se pelas declaracoes de uma linha (`const BASE = ...`), ate ao ambiente: cada variavel lida no
// caminho e alvo, e a leitura dela depois do `.env` e sugestao (como uma leitura direta). O que nao se segue e duvida
// (`nao-li`): um nome sem declaracao que se leia, uma declaracao em varias linhas, o `process.env` inteiro ou com uma
// chave calculada, uma funcao do ficheiro que le o ambiente (le-o quando e chamada, e nao se sabe quando).
const PALAVRAS = new Set(["true", "false", "null", "undefined", "typeof", "new", "void", "in", "of", "as", "instanceof", "await",
  "process", "String", "Number", "Boolean", "Math", "JSON", "URL", "Date", "Object", "Array", "parseInt", "parseFloat",
  "encodeURIComponent", "globalThis"]);
/** O texto sem o conteudo das strings: de um template ficam so os `${...}`. */
const semStrings = (t) => t.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""')
  .replace(/`(?:[^`\\]|\\.)*`/g, (m) => [...m.matchAll(/\$\{([^}]*)\}/g)].map((x) => ` ${x[1]} `).join(""));
const nomesEm = (t) => [...semStrings(t).matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*/g)].map((m) => m[0]).filter((n) => !PALAVRAS.has(n));

/** As variaveis do ambiente de que o `baseURL` depende, e se algo no caminho nao se seguiu. */
function origem(linhas, valor) {
  const envs = new Set();
  let duvida = false;
  const ler = (t) => {
    const lidas = [...t.matchAll(LEITURA)].map((m) => m[1] ?? m[2]);
    lidas.forEach((v) => envs.add(v));
    if ((t.match(/\bprocess\.env\b/g) ?? []).length > lidas.length) duvida = true;
  };
  ler(valor);
  const fila = nomesEm(valor);
  const vistos = new Set();
  while (fila.length) {
    const n = fila.shift();
    if (vistos.has(n)) continue;
    vistos.add(n);
    const declara = new RegExp(String.raw`^[ \t]*(?:export[ \t]+)?(?:const|let|var)[ \t]+${literalEmRegex(n)}(?![\w$])[^=]*=(?!=)(.*)$`);
    const d = linhas.map((l) => declara.exec(l)?.[1]).find((x) => x !== undefined);
    if (d !== undefined) {
      // Em varias linhas (vazia, ou a acabar num `(`, `{`, `[`, operador ou virgula): o resto nao se segue.
      if (/(?:^|[({[,?:+|&=])[ \t]*;?[ \t]*$/.test(d)) duvida = true;
      ler(d);
      fila.push(...nomesEm(d));
      continue;
    }
    const f = linhas.findIndex((l) => new RegExp(String.raw`^[ \t]*(?:export[ \t]+)?(?:async[ \t]+)?function[ \t]+${literalEmRegex(n)}(?![\w$])`).test(l));
    if (f !== -1) {
      const fim = linhas.findIndex((l, i) => i > f && /^\}/.test(l));
      if (linhas.slice(f, fim === -1 ? linhas.length : fim + 1).some((l) => /\bprocess\.env\b/.test(l))) duvida = true;
      continue;
    }
    // Um nome de uma desestruturacao do ambiente (`{ BASE_URL: base }`): a variavel e a da chave.
    const parte = linhas.flatMap((l) => DESESTRUTURA.exec(l)?.[1].split(",") ?? [])
      .map((x) => x.split("=")[0].split(":").map((y) => y.trim()))
      .find(([nome, local]) => (local || nome) === n);
    if (parte) envs.add(parte[0]);
    else duvida = true;
  }
  return { envs, duvida };
}

/** O `.env` lido antes do alvo. Eventos `{ tipo, l }`: `sugestao` (regra `alvo-depois-do-env`, com `carregador`: a linha
 *  do carregador, -1 para o `import` icado) e `nao-li` (razao `carregador`, `alvo`, `desestrutura` ou `comentario`). */
export function lerAlvo(bruto) {
  const { linhas, aberto } = semComentarios(brutas(bruto));
  const eventos = [];
  const evento = (tipo, l, extra = {}) => eventos.push({ tipo, l, ...extra });
  if (aberto !== -1) evento("nao-li", aberto, { razao: "comentario" });

  // Os carregadores: a linha de cada um (o icado vale -1), e os nomes que chamam o `config` do `dotenv`.
  const carregadores = [];
  const chamadas = [];
  const modulos = [];
  const carregador = (i, l) => evento("nao-li", i, { razao: "carregador", linha: l.trim() });
  linhas.forEach((l, i) => {
    if (IMPORT_CONFIG.test(l)) return void carregadores.push(-1);
    if (EM_ORDEM.test(l)) return void carregadores.push(i);
    for (const re of NOME_DO_MODULO) {
      const m = re.exec(l);
      if (m) {
        chamadas.push(new RegExp(String.raw`(?<![\w$.])${literalEmRegex(m[1])}\.config\(`));
        return void modulos.push(new RegExp(String.raw`(?<![\w$.])${literalEmRegex(m[1])}\.([A-Za-z_$][\w$]*)[ \t]*\(`, "g"));
      }
    }
    const n = NOMEADOS.exec(l);
    if (n) {
      // So o `config` (e o seu alias) se segue; outro nome que carregue (`configDotenv`...) e `nao-li`, e um nome que
      // nao e um identificador (um config partido) tambem: nunca entra num `RegExp`.
      let fora = false;
      for (const parte of (n[1] ?? n[2]).split(",").map((x) => x.trim())) {
        if (parte === "" || /^type[ \t]/.test(parte)) continue;
        const [nome, local] = parte.split(/[ \t]+as[ \t]+|[ \t]*:[ \t]*/).map((x) => x.trim());
        if (nome === "config" && IDENTIFICADOR.test(local || nome)) chamadas.push(chamada(local || nome));
        else if (!INOFENSIVOS.has(nome)) fora = true;
      }
      if (fora) carregador(i, l);
      return;
    }
    // Um `import type` apaga-se na compilacao: nao corre nada.
    if (/^[ \t]*import[ \t]+type\b/.test(l)) return;
    // Um `dotenv` que chega aqui nao se reconheceu acima: tambem `nao-li`, e nunca um OK calado.
    if ([...l.matchAll(ESPECIFICADOR)].some(([, , esp]) => esp.startsWith(".") || /env/i.test(esp))) carregador(i, l);
  });
  linhas.forEach((l, i) => {
    if (chamadas.some((re) => re.test(l))) carregadores.push(i);
    // Outro metodo do modulo `dotenv` (`dotenv.configDotenv()`, `dotenv.populate(...)`): como o nome importado.
    const outro = modulos.some((re) => [...l.matchAll(re)].some(([, m]) => m !== "config" && !INOFENSIVOS.has(m)));
    if (outro) carregador(i, l);
  });
  const primeiro = carregadores.length ? Math.min(...carregadores) : null;
  if (primeiro === null) return { eventos: eventos.sort((a, b) => a.l - b.l) };

  // O alvo: as duas variaveis, e as de que o `baseURL` depende (seguidas pelas declaracoes); o que nao se segue, nao li.
  const alvos = new Set(ALVOS);
  linhas.forEach((l, i) => {
    const v = BASEURL.exec(l)?.[1];
    if (v === undefined || LITERAL.test(v)) return;
    const o = origem(linhas, v);
    o.envs.forEach((x) => alvos.add(x));
    if (o.duvida) evento("nao-li", i, { razao: "alvo", linha: l.trim() });
  });

  // As leituras do alvo: cada linha que le uma das variaveis depois do primeiro carregador e uma sugestao.
  linhas.forEach((l, i) => {
    const lidas = [...l.matchAll(LEITURA)].map((m) => m[1] ?? m[2]);
    const d = DESESTRUTURA.exec(l);
    // `{ E2E_PORT = "4100" }` e `{ PLAYWRIGHT_BASE_URL: alvo }`: o nome e o que vem antes do `=` ou do `:`.
    if (d) lidas.push(...d[1].split(",").map((x) => x.split(/[:=]/)[0].trim()));
    else if (i > primeiro && FIM_DESESTRUTURA.test(l)) evento("nao-li", i, { razao: "desestrutura" });
    if (i > primeiro && lidas.some((v) => alvos.has(v))) evento("sugestao", i, { regra: "alvo-depois-do-env", carregador: primeiro });
  });
  return { eventos: eventos.sort((a, b) => a.l - b.l) };
}
