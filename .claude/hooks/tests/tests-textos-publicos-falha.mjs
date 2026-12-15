/**
 * Testes do hook `guard-textos-publicos`: uma EXCECAO a analisar um comando que publica nega (#705) — {{PROJECT_NAME}}
 *
 * O que se afirma: o `catch` de fora saia `0`, e um `gh pr create` cuja analise lancasse publicava sem ser verificado
 * (o Baixo do M2 do `/audit` da `v0.64.1`). Nenhum input real que lance foi achado (3000 e 8000 `$(` aninhados, crases,
 * chavetas e heredocs negam ou deixam pelo caminho proprio), logo a excecao injecta-se: uma copia do hook com uma lib que
 * lanca. Duas pecas, dois sitios: a analise (`lib/textos-publicos.mjs`) e a lista (`carregaLista`); e os dois caminhos,
 * o curto e o do worker (acima do `SEM_PRAZO_ATE`). Os controlos: com a analise avariada, um `git status` CHEGA ao
 * `catch` e sai `0` (o `catch` so nega o que pode publicar: um `gh`, um `git commit|tag|notes|config|push`), e um comando
 * sem `gh`/`git` sai antes; com a lista avariada, um `git` que nao publica nem chega a ela.
 *
 * NAO e um entry point. O `test-hooks.mjs` descobre-o e chama `registar()`.
 */
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { dirname, join, resolve } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { SEM_PRAZO_ATE } from "../lib/resposta.mjs";
import { afirma, corre, DEIXA } from "./tests-textos-publicos.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-textos-publicos-falha.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const FALHOU = { decisao: "deny", inclui: ["falhou a analisar este comando", "injectado"] };

/** Uma copia do hook, com `avaria` (caminho relativo a copia -> conteudo) por cima. Corre `fn(hook)` e apaga a copia. */
function comCopia(avaria, fn) {
  // O prefixo da familia (`textos-hook-test-`): o `test-tmp-limpo` exige que cada prefixo esteja na lista do `tmp-limpo`.
  const dir = mkdtempSync(join(tmpdir(), "textos-hook-test-"));
  try {
    cpSync(join(ROOT, ".claude/hooks"), join(dir, ".claude/hooks"), { recursive: true });
    for (const [rel, conteudo] of Object.entries(avaria)) {
      mkdirSync(join(dir, rel, ".."), { recursive: true });
      writeFileSync(join(dir, rel), conteudo);
    }
    return fn(join(dir, ".claude/hooks/guard-textos-publicos.mjs"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const ANALISE_LANCA = { ".claude/hooks/lib/textos-publicos.mjs": `export function textosDoComando() { throw new Error("injectado"); }\n` };
const LISTA_LANCA = {
  ".agent/scripts/lib/nomes-proibidos.mjs":
    `export const RAZOES = {};\nexport function carregaLista() { throw new Error("injectado"); }\nexport const padroes = () => /$^/;\nexport const encontra = () => [];\n`,
};

export function registar({ test }) {
  test("textos-publicos: uma excecao na ANALISE de um comando que publica nega, e um comando sem gh/git sai 0 (#705)", () =>
    comCopia(ANALISE_LANCA, (hook) => {
      afirma(corre(`gh pr create --title x --body y`, { hook }), FALHOU);
      afirma(corre(`git tag -a v1 -m x`, { hook }), FALHOU);
      // Os controlos com a mesma analise avariada: um `git` que nao publica CHEGA ao `catch` e sai 0 (os leitores do PR:
      // o `ls` nem la chegava), e um comando sem `gh`/`git` sai antes.
      afirma(corre(`git status`, { hook }), DEIXA);
      afirma(corre(`git log --oneline -3`, { hook }), DEIXA);
      afirma(corre(`ls -la`, { hook }), DEIXA);
    }));
  // Acima do `SEM_PRAZO_ATE` a analise corre num worker, e o `negar` do `catch` vai por `postMessage` (o 2.o leitor do PR).
  test("textos-publicos: a excecao num comando LONGO (o worker) tambem nega (#705)", () =>
    comCopia(ANALISE_LANCA, (hook) => {
      afirma(corre(`gh pr create --title x --body ${"y".repeat(SEM_PRAZO_ATE + 1)}`, { hook }), FALHOU);
      afirma(corre(`git status ${"y".repeat(SEM_PRAZO_ATE + 1)}`, { hook }), DEIXA);
    }));
  test("textos-publicos: uma excecao na LISTA, num comando que publica, nega; um git que nao publica nem la chega (#705)", () =>
    comCopia(LISTA_LANCA, (hook) => {
      afirma(corre(`gh issue comment 1 --body ok`, { hook }), FALHOU);
      afirma(corre(`git status`, { hook }), DEIXA);
    }));
}
