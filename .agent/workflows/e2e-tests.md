# /e2e-tests — Correr e manter a suite E2E ({{TEST_FRAMEWORK}})

> **Quando usar:** fluxos de utilizador: correr ou manter a suite E2E · **Quando NAO usar:** logica pura (teste unitario) ou so visual (#246).

Levar a suite E2E a um **veredicto**: verde, ou uma lista de falhas com causa atribuida. E
manter a cobertura dos fluxos criticos honesta — um fluxo sem spec e divida, nao ausencia de
risco.

> **Nota:** os comandos abaixo assumem **Playwright**. Se `{{TEST_FRAMEWORK}}` for outro
> (Cypress, Vitest browser mode, …), adaptar — e adaptar tambem o `e2e.yml`, que corre
> `test:e2e`.

## 0. Entrada e saida

**Corre quando**: acabaste uma feature com UI, mexeste num fluxo critico, ou antes de um
`/deploy`. Nao corre a cada commit — e caro e lento.

**Esta feito quando** as tres coisas forem verdade, e nao antes:

1. `npm run test:e2e` sai **0** — o veredicto e o exit code do runner, nunca a leitura do
   output. Um resumo verde com exit != 0 e um runner a falhar depois dos testes.
2. **Todo o fluxo critico tem spec.** A lista de fluxos criticos vive em
   `.agent/rules/pages-architecture.md`; cada um tem um spec ou um ticket no backlog.
3. **Nenhuma falha ficou sem causa atribuida.** Um teste que passa a segunda vez sem ninguem
   tocar em nada e *flaky* — ver §5 —, e isso e um achado, nao um sucesso.

## 1. Ambiente

`.env.local` com as credenciais de teste:

```env
{{TEST_ENV_VARS}}
```

## 2. Preparar

- `npm install`
- `npx playwright install chromium` (adaptar ao `{{TEST_FRAMEWORK}}`)
- **A maquina esta livre?** Se o projeto tiver o `.agent/scripts/check-machine.mjs` (um parcial pode nao o
  ter), encadea-lo no proprio script do E2E: `"test:e2e": "node .agent/scripts/check-machine.mjs
  [--port ${E2E_PORT:-<n>}] && playwright test"` (`<n>` a porta do config, §6; o `E2E_PORT` da shell ganha-lhe).
  Nao no `pretest`: o `npm run test:e2e` nunca o corre, e o Yarn 2+ e o `ignore-scripts` saltam os `pre*`.
  Sai diferente de 0 com a carga alta e o CPU ocupado, um E2E, build ou suite de outro projeto a correr, ou a porta
  ocupada, e diz qual; a carga so do sistema (o Spotlight) da NOTE (#799). **Nunca no `globalSetup`**: o `webServer` arranca antes dele, e o build ja teria corrido. Ocupada:
  esperar, nao parar o de outro. Com `CI` sai 0; so macOS e Linux (#698).
- **Os tectos do `e2e.yml`** (`timeout-minutes` dos jobs `e2e` e `security`) vem por medir: na 1.a corrida manual,
  um job de cada vez, o tecto passa a ser a medicao mais uma folga declarada, escrita por cima do `timeout-minutes`
  (no bloco de comentarios colado a ele) nesta forma: `# medido <AAAA-MM-DD>: <n> testes, <m> min, folga <f> min`, e
  o tecto pelo menos `m + f`. E a que o `check-e2e-config.mjs` le (#745). Acima de ~30 min: mais workers no CI
  (medidos) ou `--shard`. Nunca um numero sem medicao (#675).

## 3. Correr

- `npm run test:e2e` — headless. Arranca o servidor sozinho **se** o `playwright.config` do
  projeto tiver `webServer` (o do exemplo, §6, traz). **E este o comando cujo exit code decide.**
- **Workers**: `E2E_WORKERS` (1-8) se definido; senao 1 no CI e `max(1, min(4, floor(nucleos/4)))` em local (o
  config do exemplo, §6). Subir so com a medicao escrita ao lado (tempo e falhas por numero de workers), nesta
  forma, na linha do `workers` ou na de cima: `// medido <AAAA-MM-DD>: <n> workers, <m> min, <f> falhas`. E a que
  o `check-e2e-config.mjs` le (#745); um config que herda de outro fica por ler.
- **O alvo**: `PLAYWRIGHT_BASE_URL` e `E2E_PORT` leem-se da shell ANTES de qualquer `.env`, e o config diz no
  arranque contra que alvo corre.
- `npm run test:e2e:ui` — modo interativo, para investigar.
- `npm run test:e2e:headed` — browser visivel.
- Contra uma preview: `PLAYWRIGHT_BASE_URL=<url> npm run test:e2e` — **so** muda o alvo se o
  `playwright.config` ler a variavel em `use.baseURL` (e os timeouts, se os ligar a ela). Sem
  isso corre contra outro alvo e sai verde: confirmar antes de confiar. O config do exemplo ja a
  le, e sem `webServer`.

> **Nunca filtrar o sumario** (`| tail`, `| grep`). A linha que interessa costuma ser a que se
> corta, e um resumo filtrado ja escondeu falhas neste repo (ver `/review` §9).

## 4. Cobertura — o que tem de ter spec

Derivar a lista de `.agent/rules/pages-architecture.md`, nao de memoria. Para cada fluxo
critico, existe spec?

| Fluxo | Spec | Se nao existe |
|-------|------|---------------|
| (derivar de `pages-architecture.md`) | | ticket no backlog, com o risco escrito |

**Um fluxo critico sem spec e um item de backlog, nao uma nota mental.** O que nao esta
rastreado nao volta.

## 5. Testes flaky

Um teste que passa a segunda vez **sem ninguem tocar em nada** nao "passou": e uma falha
intermitente que ainda nao foi diagnosticada. Retry nao e correcao — e o volume de sinal a
baixar.

- Correr o teste suspeito isolado, 5x seguidas. Se falhar uma, e flaky.
- Causas por ordem de frequencia: espera por tempo em vez de por estado; dados partilhados
  entre testes; ordem de execucao assumida; animacao nao terminada.
- **Marcar `skip` e a solucao degenerada** (`TP4`): remove a falha sem remover a causa, e o
  `check-test-surface.mjs` conta-o. Ou se corrige, ou vira ticket com o teste ainda vermelho.

## 6. Regras para specs novos

1. Helpers partilhados para estados de loading (ex: `waitForDataLoad(page)`).
2. `data-testid` e estrutura do DOM, nunca titulos textuais literais.
3. IDs unicos nos dados de teste, para nao colidir com dados reais.
4. Limpeza no fim — a conta de teste fica como estava.

### Hermeticos e gratuitos

- **Nao gastar quota** de APIs pagas nem depender de servicos externos vivos. Arrancar com as
  keys pagas **em branco** e afirmar o **caminho degradado** (ex: 503) em vez da chamada real.
- **Isolar o E2E** do dev do dia-a-dia e dos outros projetos da maquina (#675). O config de referencia e o bloco de
  `src/docs/exemplos/playwright-config.md` (copiar para `playwright.config.ts`; nunca por cima de um que exista):
  - **Porta**: uma so deste projeto, numa constante do config, nunca a 3000 (a do `npm run dev`); `E2E_PORT` na shell
    sobrepoe-se. A mesma no `baseURL`, no `url` do `webServer`, no comando que o arranca e no `--port` do
    `check-machine` (que nao le o `E2E_PORT`: a receita do §2 passa-lho com `${E2E_PORT:-<n>}`). Se a 3000 e uma
    decisao do projeto, fica escrita em cada linha que a usa (ou sozinha na de cima): `// porta 3000 decidida
    <AAAA-MM-DD>: <razao>` — o Guard 26 e o `check-e2e-config.mjs` deixam de a sinalizar nessa linha (#745). Com o
    exemplo, tira-se tambem a recusa da 3000 da funcao `porta()`.
  - **`reuseExistingServer: false`, tambem em local**: um servidor reaproveitado pode ser o de outro projeto, ou o
    teu `npm run dev` com as keys reais. Mudar o config pede o trailer `Test-Surface:`, aprovado pelo utilizador.
    O Guard 26 da WARN com ele ligado; da NOTE com a porta 3000 e com um config que nao sabe ler, e a NOTE diz o
    que escrever.
  - Se o framework permitir, build dir separado (ex: `.next-test`).

  Os workers e o alvo estao no §3.

## 7. Output

- Veredicto: **exit code** do runner, e o numero de testes que correram.
- Falhas, cada uma com causa atribuida (defeito do produto / defeito do teste / flaky).
- Fluxos criticos **sem spec**, propostos como items de backlog.
- O que **nao** foi coberto e porque.

## 8. Sessao (Handoff)

> Perguntar ao utilizador antes de terminar:

> **No template**: o output vai para um **issue**, nunca para `.agent/context/` (o Guard 21 reprova).

- [ ] Atualizar `.agent/context/session.md`?
- [ ] Atualizar `.agent/context/walkthrough.md`?
- [ ] Marcar tarefas concluidas em `.agent/context/task.md`?
- [ ] Specs em falta adicionados ao `backlog.md`?
