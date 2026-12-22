/**
 * O lembrete da Fase 0 num projeto SEM o `/grill` (#529) — {{PROJECT_NAME}}
 *
 * Um derivado `minimo` podou o `grill`. O lembrete mandava-o correr `.agent/workflows/grill.md`, um ficheiro que nao
 * existe: o agente procurava-o, ou pior, seguia a ordem de memoria. Sem o ficheiro na raiz do projeto, o lembrete fala
 * so da Fase 0 e do `plan-auditor`.
 *
 * Cada caso "sem `grill`" afirma PRIMEIRO que o lembrete existe: o hook engole qualquer erro (falha aberta), e um ramo
 * novo que rebentasse dava saida vazia, que "nao cita o grill" deixava passar (`TP1`).
 *
 * A raiz e `CLAUDE_PROJECT_DIR || payload.cwd`, a ordem de `guard-subagent-bash.mjs`: os casos apagam a variavel do
 * env, ou poem-na a apontar para outra raiz, para medir a precedencia.
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre-o e chama `registar()`.
 */
import { execFileSync } from "child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join, dirname, resolve } from "path";
import { fileURLToPath, pathToFileURL } from "url";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-prompt-fase0.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const HOOK = resolve(dirname(fileURLToPath(import.meta.url)), "..", "prompt-fase0.mjs");
const ORDEM = "implementa o export mensal";

/** Uma raiz em `tmpdir`, com ou sem o `grill.md`. */
function raiz(comGrill) {
  const r = mkdtempSync(join(tmpdir(), "hook-fase0-"));
  mkdirSync(join(r, ".agent/workflows"), { recursive: true });
  if (comGrill) writeFileSync(join(r, ".agent/workflows/grill.md"), "# grill\n");
  return r;
}

/** O lembrete, com a raiz no env (`env`) e/ou no payload (`cwd`); `""` se o hook se calou. */
function lembrete({ env, cwd }) {
  const e = { ...process.env };
  delete e.CLAUDE_PROJECT_DIR;
  if (env !== undefined) e.CLAUDE_PROJECT_DIR = env;
  const out = execFileSync("node", [HOOK], { input: JSON.stringify({ prompt: ORDEM, ...(cwd === undefined ? {} : { cwd }) }), encoding: "utf8", env: e });
  return out.trim() ? JSON.parse(out).hookSpecificOutput?.additionalContext ?? "" : "";
}

/** O lembrete existe (a ancora), e cita ou nao o `grill`. */
function verifica(ctx, citaGrill) {
  if (!ctx) throw new Error("o hook calou-se — sem lembrete nenhum, 'nao cita o grill' nao mede nada");
  if (!ctx.includes("Fase 0") || !ctx.includes("plan-auditor")) throw new Error(`o lembrete perdeu a Fase 0 ou o plan-auditor: ${ctx}`);
  if (ctx.includes("grill") !== citaGrill) throw new Error(citaGrill ? `devia mandar para o /grill: ${ctx}` : `manda para um /grill que o projeto nao tem: ${ctx}`);
}

/** Corre `fn` com as raizes criadas, e apaga-as sempre. */
function com(raizes, fn) {
  try {
    fn(...raizes);
  } finally {
    for (const r of raizes) rmSync(r, { recursive: true, force: true });
  }
}

export function registar({ test }) {
  test("fase0: sem o grill.md no projeto (payload.cwd), o lembrete nao manda para o /grill (#529)", () =>
    com([raiz(false)], (r) => verifica(lembrete({ cwd: r }), false)));
  test("fase0: controlo — com o grill.md, o lembrete manda para o /grill", () =>
    com([raiz(true)], (r) => verifica(lembrete({ cwd: r }), true)));
  test("fase0: o CLAUDE_PROJECT_DIR ganha ao payload.cwd (sem grill no env, com grill no cwd)", () =>
    com([raiz(false), raiz(true)], (sem, comG) => verifica(lembrete({ env: sem, cwd: comG }), false)));
  test("fase0: controlo da precedencia — com grill no env e sem ele no cwd, cita", () =>
    com([raiz(true), raiz(false)], (comG, sem) => verifica(lembrete({ env: comG, cwd: sem }), true)));
  test("fase0: sem raiz nenhuma (nem env nem cwd), o lembrete completo", () => verifica(lembrete({}), true));
  // So se encurta com prova de que e um projeto: uma subpasta (sem `.agent/workflows/`) ou um `cwd` que nao e string
  // dao o lembrete completo — e nunca o silencio (o `join` de um numero lancava, e o hook calava-se).
  test("fase0: uma raiz sem `.agent/workflows/` (uma subpasta) da o lembrete completo", () =>
    com([mkdtempSync(join(tmpdir(), "hook-fase0-"))], (r) => verifica(lembrete({ cwd: r }), true)));
  test("fase0: um `cwd` que nao e string da o lembrete completo, nao o silencio", () => verifica(lembrete({ cwd: 42 }), true));
}
