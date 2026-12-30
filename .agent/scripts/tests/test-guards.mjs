#!/usr/bin/env node
/**
 * Testes dos Doc Guards — {{PROJECT_NAME}}
 *
 * Entry point das suites dos doc guards. O harness (sandbox, sandbox sintetico, `test()`)
 * vive em `test-harness.mjs`; os blocos maiores foram para modulos que espelham a divisao
 * do verificador (`tests-settings.mjs`, `tests-derived-counts.mjs`).
 *
 * Correr APOS qualquer alteracao a `check-doc-versions.mjs` ou a `guards/*.mjs`: um guard
 * que passa quando devia falhar produz confianca infundada. E depois a varredura de
 * mutacao (`mutation-sweep.mjs`), porque esta suite ficar verde nao prova que afirma algo.
 *
 *   node .agent/scripts/tests/test-guards.mjs
 */

import { rmSync, writeFileSync } from "fs";
import { join } from "path";
import { test, syntheticSandbox, runGuard, resumo, registarResultado, contagem } from "./harness/test-harness.mjs";
import { registaDescobertos, resumoDescoberta, ENTRY_POINTS } from "../lib/registo.mjs";
// Esta suite tambem e o entry point de modulos que NAO importa directamente — descobre-os em
// disco. O `tests-agentes.mjs` exercita o `lib/agentes.mjs` (o parser do `tools:`, #238), e o
// `tests-alcance.mjs` e um deles, e e quem exercita o `lib/alcance.mjs`: quem mexer
// nesse modulo corre ESTE comando. O `tests-pares.mjs` exercita o `lib/pares.mjs` e o
// `lib/pares-hooks.mjs` (com o `lib/pares-chavetas.mjs`, #656, o `lib/pares-branches.mjs`, #704, o `lib/pares-copia-raiz.mjs`, #705, o `lib/pares-checkout-raiz.mjs`, #711, e o `lib/pares-invocacoes-git.mjs`, #719), o `lib/pares-publicos.mjs`, o `lib/pares-simuladores.mjs`, o `lib/pares-guards.mjs` e o `lib/pares-harnesses.mjs` (#719) que ele junta (#243, #375, #400, #495). O `tests-nomes-proibidos.mjs`
// exercita o `lib/nomes-proibidos.mjs` (a lista guardada fora do repo, #375). O `tests-settings-sondas.mjs` exercita o `lib/permissoes.mjs`
// (as sondas do Guard 11, #301; o `!` dos exemplos do `.env` no `tests-settings-exemplos.mjs`, #595). O `tests-env-example.mjs` e o
// `tests-mcp.mjs` exercitam o `lib/segredos.mjs` (as formas de um segredo literal, #595). O `tests-varredura-shards.mjs` exercita o `lib/varredura-fatia.mjs` e o
// `lib/varredura-shards.mjs` (os shards da varredura, #308), e o `--diff` do `lib/varredura-diff.mjs` (#317). O `tests-suites-em-paralelo.mjs` exercita o
// `lib/suites-em-paralelo.mjs` (as suites do `Guard Suites` em paralelo, #337). O `tests-medida-upgrade-ci.mjs` exercita o
// `lib/medida-upgrade-ci.mjs` (as notas da 2b sobre a forma do `ci.yml`, #347), e o `tests-plano-ci.mjs` o `lib/plano-ci.mjs` (o
// plano da varredura, lido da base pelo portao, #347). O `tests-eh-main.mjs` exercita o `lib/eh-main.mjs` (a guarda de
// entry point segura com symlinks, #373), e o `tests-regex-runner.mjs` prende as regex do runner e do caminho de uma
// suite de `lib/passo-paralelo.mjs`, `lib/surface-patterns.mjs` e `lib/medida-upgrade.mjs` umas as outras (#374a). O
// `tests-commit-msg-tesoura.mjs` exercita a tesoura do `.githooks/lib/commit-msg.mjs` com commits verdadeiros (#399), e o
// `tests-estrutura-workflow.mjs` os defeitos de estrutura do gate, `lib/estrutura-workflow.mjs` (o dono na varredura, #382), e o
// `tests-saltos-variavel.mjs` os passos que saltam por uma variavel, `lib/saltos-variavel.mjs` (o dono na varredura, #353), e o
// `tests-passos-novos.mjs` os passos novos antes das suites, `lib/passos-novos.mjs` (o dono na varredura, #362). O
// `tests-referencias-workflow.mjs` exercita o `lib/referencias-workflow.mjs` e o `check-referencias-workflow.mjs` (#529). O
// `tests-e2e-config.mjs` exercita o Guard 26 e o `lib/blocos-md.mjs` (o bloco do exemplo do E2E, #675), e a leitura do
// reuse em `lib/e2e-config-ler.mjs` (#745); o `tests-check-e2e-config.mjs` exercita o `check-e2e-config.mjs` e a leitura
// da porta e dos workers da mesma lib (#745); e o `tests-check-e2e-projeto.mjs` o que o 745b lhe juntou — o alvo
// (`lib/e2e-alvo-ler.mjs`), o `check-machine` e os tectos (`lib/e2e-projeto-ler.mjs`), e o texto JS sem comentarios
// (`lib/e2e-js-texto.mjs`). O `tests-trava.mjs`, o `tests-trava-sitios.mjs` e o `tests-trava-ficheiro.mjs` exercitam
// o `lib/trava.mjs` (a trava entre projetos, #648), com o `harness/trava-caixa.mjs` e o `harness/ps-falso.mjs`.
// Fica escrito porque o mapa de suites exige que a suite
// **fale** do modulo que verifica, e a descoberta, sendo automatica, nao o nomeia em lado nenhum.
import { fileURLToPath } from "url";
import { dirname } from "path";

// TP4: modulos DESCOBERTOS em disco. No TOPO (#156): o dono do alvo corre antes da baseline.
const descoberta = await registaDescobertos({
  dir: dirname(fileURLToPath(import.meta.url)),
  entryPoint: "test-guards.mjs",
  contagem,
  // A lista vive em `lib/registo.mjs`: tinha tres copias a concordar a mao (`TP8`).
  conhecidos: ENTRY_POINTS,
  aoFimDoDono: resumo,
});
console.log(resumoDescoberta(descoberta.registados, descoberta.deOutros));

// --- Baseline -----------------------------------------------------------------
// Estes dois nao usam `test()`: correm contra a fixture sintetica, nao contra o repo.
{
  const dir = syntheticSandbox();
  try {
    const { code, out } = runGuard(dir);
    const problems = [];
    if (code !== 0) problems.push(`fixture limpa por construcao devia sair 0, saiu ${code}`);
    if (!out.includes("Todos os guards de documentacao passaram")) {
      problems.push("devia declarar que todos os guards passaram");
    }
    if (out.includes("  WARN  ")) problems.push(`nao devia haver WARN: ${out.split("\n").find((l) => l.includes("  WARN  "))}`);
    const name = "sintetico: repo limpo por construcao sai 0 e declara que passou";
    registarResultado(name, problems, out);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

{
  const dir = syntheticSandbox();
  try {
    // Uma unica quebra na fixture limpa: o exit code TEM de mudar.
    writeFileSync(join(dir, ".nvmrc"), "");
    const { code, out } = runGuard(dir);
    const name = "sintetico: uma quebra na fixture limpa muda o exit code";
    const problems = [];
    if (code === 0) problems.push("devia sair != 0");
    if (!out.includes("  WARN  ")) problems.push("devia imprimir WARN");
    registarResultado(name, problems, out);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("baseline: o guard produz veredicto e nao acrescenta avisos", null, {
  code: 0,
  // Nao afirma "todos passaram": isso seria afirmar o estado do REPO, e num projeto
  // derivado com drift ficaria vermelho por uma causa que nada tem a ver com o guard.
  includes: ["guard(s) executado(s)", "saltado(s)"],
});

// --- Guard 3: versoes --- no `tests-versions.mjs`, o modulo DONO do guard (#156).

// --- Os guards que vivem DENTRO do `check-doc-versions.mjs` (2, 4-10, o cwd, CRLF, ...) estao no
// `tests-check-doc-versions.mjs`, o modulo DONO dele (#171): inline, corriam DEPOIS de todos os
// modulos, e os 17 mutantes do orquestrador pagavam ~270 testes antes de chegar a quem os mata.

resumo();
