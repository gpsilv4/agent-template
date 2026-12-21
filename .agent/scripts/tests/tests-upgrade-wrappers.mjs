/**
 * Testes dos wrappers do Gemini no `/upgrade` — {{PROJECT_NAME}}
 *
 * A linha "workflows + os dois wrappers" do `upgrade.md` diz que se copiam os dois. O motor so
 * trazia o `.claude/commands/`: o `.gemini/commands/*.toml` nunca chegava, e o primeiro workflow
 * novo reprovou a FASE 2 do simulador so por isso (#365).
 *
 * Os casos 1 e 2 medem a correcao (revertida, ficam vermelhos). Os 3, 4 e 5 medem uma correcao
 * LARGA DE MAIS — passam com ela revertida, e e de proposito: o que custa dados aqui e o motor
 * escrever por cima do que o projeto decidiu (um wrapper customizado, um apagado, a pasta que
 * ele nao quis).
 *
 * NAO e um entry point. O `test-simulate-upgrade.mjs` importa-o e chama `registar()`.
 */
import { pathToFileURL } from "url";
import { cenario, limpa, test } from "./harness/test-upgrade-harness.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-upgrade-wrappers.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .agent/scripts/tests/test-simulate-upgrade.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-simulate-upgrade.mjs";

const X = ".gemini/commands/x.toml";
const OUTRO = ".gemini/commands/outro.toml";
// `{{args}}` e o placeholder do Gemini, nao do bootstrap: tem de sobreviver a passagem final.
// Guardam-no dois cadeados do `lib/intacto.mjs`, a classe `[A-Z_]+` e o `(?!args\})`: so sem
// os dois os casos 1 a 3 ficam vermelhos (medido; um so, alargado ou tirado, nao chega).
const toml = (v) => `description = "${v}"\nprompt = "Le .agent/workflows/x.md. Contexto: {{args}}"\n`;

/** Corre um cenario e devolve os problemas de `verifica(c)`, limpando sempre. */
function mede(opts, verifica) {
  let c;
  try {
    c = cenario(opts);
    return verifica(c);
  } finally {
    limpa(c);
  }
}

export function registar() {
  test("um wrapper do Gemini NOVO desde a tag chega ao consumidor (#365)", () =>
    mede({ ontem: { [OUTRO]: toml("outro") }, hoje: { [OUTRO]: toml("outro"), [X]: toml("novo") } }, (c) => {
      const v = c.ler(X);
      return v === toml("novo") ? [] : [`ficou ${JSON.stringify(v)}, esperado o wrapper novo com o {{args}}`];
    }));

  test("um wrapper do Gemini INTACTO fica com a versao nova, e o {{args}} sobrevive (#365)", () =>
    mede({ ontem: { [X]: toml("velho") }, hoje: { [X]: toml("novo") } }, (c) => {
      const v = c.ler(X);
      return v === toml("novo") ? [] : [`ficou ${JSON.stringify(v)}, esperado o wrapper novo com o {{args}}`];
    }));

  test("um wrapper do Gemini CUSTOMIZADO fica com a versao do projeto (#365)", () =>
    mede({ ontem: { [X]: toml("velho") }, hoje: { [X]: toml("novo") }, consumidor: { [X]: toml("meu") } }, (c) => {
      const v = c.ler(X);
      return v === toml("meu") ? [] : [`ficou ${JSON.stringify(v)}, devia manter o do projeto`];
    }));

  // O wrapper MUDOU desde a tag: igual, um motor que tratasse o ausente como intacto saia na
  // mesma por "nada mudou", e o teste nao distinguia "apagado" de "intacto".
  test("um wrapper do Gemini que o projeto APAGOU nao volta (#365)", () =>
    mede({ ontem: { [OUTRO]: toml("outro"), [X]: toml("velho") }, hoje: { [OUTRO]: toml("outro"), [X]: toml("novo") }, consumidor: { [OUTRO]: toml("outro") } }, (c) => {
      const v = c.ler(X);
      return v === null ? [] : [`voltou ${JSON.stringify(v)}: o projeto tinha-o apagado`];
    }));

  test("um projeto SEM .gemini/commands nao a recebe por um wrapper novo (#365)", () =>
    mede({ ontem: {}, hoje: { [X]: toml("novo") } }, (c) => {
      const v = c.ler(X);
      return v === null ? [] : ["a pasta do Gemini apareceu num projeto que nao a tinha (o Guard 6 le a falta como opt-out)"];
    }));

  // A mesma regra para o Claude (#529, `semPastaDeWrapper`): o `.claude/` entrava inteiro. O controlo e o mesmo cenario
  // num projeto que tem a pasta.
  test("o wrapper do Claude de um workflow NOVO so chega a um projeto com .claude/commands (#529)", () => [
    ...mede({ ontem: {}, hoje: { [CX]: cmd("x") } }, (c) => (c.ler(CX) === null ? [] : ["a pasta do Claude apareceu num projeto que nao a tinha"])),
    ...mede({ ontem: { [CO]: cmd("outro") }, hoje: { [CO]: cmd("outro"), [CX]: cmd("x") } }, (c) => (c.ler(CX) === cmd("x") ? [] : [`controlo: com a pasta, ficou ${JSON.stringify(c.ler(CX))}`])),
  ]);

  // #367: um workflow que SAIU do template sai com os wrappers, nunca como MIGRACAO — nem com um `x.md` na maquinaria
  // copiada, que e o que a regra do nome leria como "mudou de pasta". O controlo: o que fica, nao sai.
  test("um workflow que SAIU do template entra nos removidos com os dois wrappers, e o que fica nao (#367)", () => {
    const ontem = { [WX]: "# x\n", [CX]: cmd("x"), [X]: toml("x"), [WO]: "# outro\n", [CO]: cmd("outro"), [OUTRO]: toml("outro"), ".agent/scripts/notas/x.md": "# notas\n" };
    const hoje = { ...ontem, [WX]: null, [CX]: null, [X]: null };
    return mede({ ontem, hoje }, (c) => {
      const r = c.medido.removidos.map(({ caminho, migrado }) => `${caminho}${migrado ? " MIGRADO" : ""}`).sort();
      return r.join() === [CX, X, WX].sort().join() ? [] : [`os removidos: ${JSON.stringify(c.medido.removidos)}`];
    });
  });

  // O leitor do 529b-1: num ADOTADO, o workflow pode ser do projeto (uma colisao) e o wrapper do template (a adocao
  // copia o ausente). O template retira-o: o wrapper fica, senao a proposta punha o Guard 6 a reprovar. O controlo e o
  // mesmo cenario sem a colisao.
  test("o wrapper de um workflow que e do projeto ADOTADO nao sai com o do template (#367)", () => {
    const ontem = { [WX]: "# x\n", [CX]: cmd("x") };
    const hoje = { [WX]: null, [CX]: null };
    const manifesto = JSON.stringify({ estado: "commitado", colisoes: [WX] });
    const sai = (consumidor) => mede({ ontem, hoje, consumidor }, (c) => c.medido.removidos.map((r) => r.caminho).sort().join());
    const adotado = sai({ [WX]: "# o x do projeto\n", [CX]: cmd("x"), ".agent/adocao.json": manifesto });
    const controlo = sai({ [WX]: "# x\n", [CX]: cmd("x") });
    return [
      ...(adotado === "" ? [] : [`adotado: sairam ${adotado}`]),
      ...(controlo === [CX, WX].sort().join() ? [] : [`controlo: sem a colisao sairam ${controlo}`]),
    ];
  });

  // So as LINHAS DE TABELA saem: a prosa que cita o workflow (o guia cita o `/plan` num paragrafo) nao e uma linha a
  // tirar. O controlo e a linha da tabela no mesmo ficheiro.
  test("as linhas a TIRAR de um workflow que saiu sao so as das tabelas, nunca a prosa (#367)", () => {
    const guia = "# Guia\n\n| Comando | Uso |\n|---|---|\n| `/x` | x |\n\nO `/x` e o que se corre antes do `/outro`.\n";
    const ontem = { [WX]: "# x\n", "src/docs/agent-guide.md": guia };
    return mede({ ontem, hoje: { [WX]: null } }, (c) => {
      const l = c.medido.removidos.find((r) => r.caminho === WX)?.linhas?.map((x) => x.linha).join(" / ");
      return l === "| `/x` | x |" ? [] : [`as linhas a TIRAR: ${l}`];
    });
  });
}

const WX = ".agent/workflows/x.md";
const WO = ".agent/workflows/outro.md";
const CX = ".claude/commands/x.md";
const CO = ".claude/commands/outro.md";
const cmd = (w) => `Le e segue \`.agent/workflows/${w}.md\`.\n`;
