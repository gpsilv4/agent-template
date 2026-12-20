/**
 * Testes das FRASES dos workflows essenciais (#529) — {{PROJECT_NAME}}
 *
 * No `/upgrade` real quem repoe um essencial e o AGENTE, a ler o §2 do `upgrade.md`: o motor so corre na copia da 2b.
 * Por isso a frase e parte do comportamento, e prende-se aqui, nos quatro sitios que a dizem — o §2 do `upgrade.md`, o
 * §2 do `upgrade-parcial.md`, a recusa da §2.6 do `BOOTSTRAP.md` e a linha do workflow na `propagation.md`. Num
 * derivado, um ficheiro que o projeto nao tem (o `BOOTSTRAP.md`, apagado no fim do bootstrap) nao conta; no template,
 * um ficheiro ausente e um problema — apaga-lo nao pode tirar o teste em silencio.
 *
 * O controlo e cada frase REMOVIDA, um sitio de cada vez: esse sitio reprova, e so ele.
 *
 * NAO e um entry point: o `test-guards.mjs` descobre-o em disco e chama `registar()`.
 */
import { join } from "path";
import { pathToFileURL } from "url";
import { registarResultado, ROOT } from "./harness/test-harness.mjs";
import { leOuNull } from "../lib/ficheiros.mjs";
import { ehDerivado } from "../lib/derivado.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-docs-essenciais.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-guards.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-guards.mjs";

/** Cada sitio, e a frase que tem de ter. */
const FRASES = [
  {
    rel: ".agent/workflows/upgrade.md",
    tem: "Um workflow apagado nao volta, salvo os de `WORKFLOWS_MINIMO` (`$TPL/.agent/scripts/lib/marca.mjs`): esses voltam sempre, propagados como manda a matriz",
  },
  {
    rel: "src/docs/upgrade-parcial.md",
    tem: "os de `WORKFLOWS_MINIMO` voltam sempre, com os wrappers e as linhas das tabelas",
  },
  {
    rel: ".agent/BOOTSTRAP.md",
    tem: "**Os essenciais nao se podam** (`WORKFLOWS_MINIMO`, em `lib/marca.mjs`): um pedido para apagar um deles recusa-se, com a razao",
  },
  {
    rel: ".agent/rules/propagation.md",
    tem: "um essencial: tambem `WORKFLOWS_MINIMO`; nunca se poda",
  },
];

/** Os problemas de `ler` (o conteudo de cada `rel`, ou `null`). As quebras de linha contam como espacos: a frase do
 *  `upgrade-parcial.md` atravessa uma. `noTemplate`: um ficheiro ausente e um problema. */
export function problemasDasFrases(ler, noTemplate = false) {
  return FRASES.flatMap(({ rel, tem }) => {
    const texto = ler(rel);
    if (texto === null) return noTemplate ? [`${rel} nao existe no template`] : [];
    return texto.replace(/\s*\n\s*/g, " ").includes(tem) ? [] : [`${rel} sem a frase dos essenciais: "${tem}"`];
  });
}

export function registar() {
  const ler = (rel) => leOuNull(join(ROOT, rel));
  const noTemplate = !ehDerivado(ler);
  registarResultado("essenciais: as quatro frases que mandam repor um essencial, e recusar a poda dele (#529)", problemasDasFrases(ler, noTemplate));
  // O controlo, um sitio de cada vez: sem a frase, esse sitio reprova (e so ele).
  registarResultado("essenciais: controlo — sem a frase, cada sitio reprova, e so ele", FRASES.flatMap(({ rel, tem }) => {
    const original = ler(rel);
    if (original === null) return [];
    const plano = original.replace(/\s*\n\s*/g, " ");
    const semFrase = (r) => (r === rel ? plano.replace(tem, "") : ler(r));
    const p = problemasDasFrases(semFrase, noTemplate);
    return p.length === 1 && p[0].startsWith(rel) ? [] : [`${rel}: sem a frase, deu ${JSON.stringify(p)}`];
  }));
}
