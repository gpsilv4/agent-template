# Guia do Agente {{PROJECT_NAME}} (`.agent`)

Este documento explica o proposito e o funcionamento da pasta `.agent` na raiz do projeto. Esta pasta contem as "instrucoes de voo" para o Agente de IA, garantindo que ele segue os padroes tecnicos, de negocio e de workflow estabelecidos.

---

## 1. O que e a pasta `.agent`?

A pasta `.agent` funciona como o "cerebro" da assistencia de IA no projeto. Ela serve para:

- **Preservar o Conhecimento**: Garante que o Agente entende as peculiaridades do dominio.
- **Padronizar o Codigo**: Forca o uso dos padroes e ferramentas definidos.
- **Automatizar Processos**: Define passos exatos para tarefas complexas (deploy, planeamento, testes).

---

## 2. A pasta `.github/` — CI/CD & Governance

A pasta `.github/` complementa o `.agent/` com automacao e governance do repositorio:

- **`workflows/`**: Pipelines automaticos de CI/CD
  - `ci.yml`: Validacoes obrigatorias em cada PR e push (TypeScript, lint, build, tests, audit) + `secret-scan` (gitleaks, corre sempre), salvo num push para o `main` de um repo privado com o committer `web-flow` — o merge feito pelo GitHub, e tambem um commit feito na UI web, que nao teve PR: ai so correm o portao `Guard Tests` e o `Secret Scan` (#347; os limites em `src/docs/scripts-guide-why.md`). O bundle size check e opt-in (descomentar no ficheiro); os doc guards e o backlog correm no job `guard-tests`, com ou sem `package.json`. `permissions: contents: read`; Dependabot no `pull_request` normal.
  - `e2e.yml`: Testes E2E e seguranca (trigger manual; trigger em PRs e opt-in, descomentar no ficheiro)
  - `codeql.yml` (+ `.github/codeql/`): CodeQL da maquinaria do template (pastas ocultas). **So do template**: o bootstrap remove-o; o projeto usa o "Default setup" num repo publico (ver `src/docs/github-security.md`)
  - `release.yml`: cada push de uma tag `vX.Y.Z` cria o GitHub Release (titulo e notas da tag anotada)
  - `dependabot-auto-merge.yml`: auto-merge de PRs patch/minor do Dependabot — **opt-in** (desligado; requer a label `automerge` no `dependabot.yml` + "Allow auto-merge" + branch protection). Majors ficam sempre para review. Ver o cabecalho do ficheiro (inclui aviso para repos privados)
- **`pull_request_template.md`**: Checklist que sincroniza com o workflow `/review`
- **`ISSUE_TEMPLATE/`**: Templates para bugs e features (alinhados com `backlog.md`)
- **`dependabot.yml`**: Updates automaticos de dependencias
- **`CODEOWNERS`**: Reviewers automaticos por ficheiro

Ficheiros de governance e configuracao na raiz:

| Ficheiro | Proposito |
|----------|-----------|
| `.editorconfig` | Formatacao consistente entre IDEs (spaces, charset, line endings) |
| `.nvmrc` | Versao Node pinned (alinhada com CI) — correr `nvm use` |
| `CONTRIBUTING.md` | Workflow de desenvolvimento, Conventional Commits, PR process |
| `SECURITY.md` | Politica de disclosure de vulnerabilidades |
| `CODE_OF_CONDUCT.md` | Codigo de conduta (Contributor Covenant) |
| `LICENSE` | Licenca do projeto (MIT por defeito) |

**Tags & Releases**: Cada versao (vX.Y.Z) tem uma tag anotada no Git. Apos cada sprint/release mergeado para main, criar tag: `git tag -a vX.Y.Z -F <ficheiro-fora-do-repo>` (1.a linha = titulo; nunca `-m "..."`: uma crase la dentro executa, `TP10`) + `git push origin vX.Y.Z`. O `release.yml` cria o GitHub Release da tag (titulo e notas vem dela); visiveis em GitHub > Releases.

**Branch Protection**: Requer GitHub Pro em repos privados. O CI funciona como semaforo informativo (mostra verde/vermelho no PR). Se disponivel, ativar: require status checks + bloquear force push.

> **A diferenca**: `.agent/` e para o Agente IA entender o projeto. `.github/` e para a governance do repositorio (CI/CD automatico). Os ficheiros raiz (CONTRIBUTING, SECURITY, etc.) sao para humanos e para o GitHub os reconhecer automaticamente.

---

## 3. Bootstrap com Fase 0 — Analise e Decisoes

O ficheiro `.agent/BOOTSTRAP.md` contem o processo de configuracao inicial do projeto. Inclui uma **Fase 0 opcional** para utilizadores que nao sabem que stack ou arquitetura usar:

1. **Passo 1** — Compreender o projeto (descricao em 3-5 frases)
2. **Passo 2** — Plataformas (Web, PWA, Mobile — prioridade para MVP)
3. **Passo 3** — Stack tecnica (recomendacao completa com pros/contras)
4. **Passo 4** — Arquitetura (diagrama em texto dos componentes)
5. **Passo 5** — Riscos e incognitas (decisoes dificeis de reverter)

Cada passo para e espera confirmacao. No final, a AI preenche automaticamente os campos da Fase 1 (perguntas) com base no que foi decidido.

> Se o utilizador ja sabe as respostas, a Fase 0 e saltada e vai direto para as perguntas.

**Fase 0-R (projeto existente):** se o repo ja tem o codigo de uma app, a AI pergunta se o pode ler e propoe as respostas da Fase 1 a partir dele — stack, paginas, nomes das env vars, regras de negocio, backlog inicial — cada uma com a origem (o ficheiro, ou o `ficheiro:linha`). O template entra no projeto pelo `adotar-template.mjs` (o procedimento do `README.md`): confirma a tag do clone no `origin` (precisa de rede), copia so o que falta, nunca sobrescreve, e escreve `.agent/adocao.json` com o que copiou e o que colide. A 0-R ignora os copiados e funde as colisoes com o clone do template. O utilizador confirma em vez de escrever; o que o codigo nao diz fica `[a confirmar]`. Extrai o que esta escrito, nao a intencao, e nao grava nada antes da confirmacao.

---

## 4. Regras de Inteligencia (`.agent/rules/`)

As regras sao diretivas que o Agente consulta antes de cada acao.

- **[core-rules.md]**: Stack, padroes de codigo criticos, type safety, DRY/reutilizacao, performance, seguranca, CI/CD pipeline, scripts de automacao (doc guards, bundle sizes, backlog, e a varredura de mutacao que prova que as suites afirmam algo).
- **[process-rules.md]**: Regras de processo: sessao, backlog, arquivamento, sprints, fluxos de trabalho por tipo, testes proativos, Conventional Commits, CI Gate, Git, branches.
- **[anti-patterns.md]** (instrucoes; a **evidencia** — de onde veio cada entrada e o que custou — esta em `src/docs/anti-patterns-why.md`, nao carregado): Registo vivo de anti-padroes derivados de bugs, com `grep` de detecao para o `/review` (sempre carregado; cresce proativamente). As duas metades andam em par: entrada nova na rule, seccao nova no `-why`.
- **[business-logic.md]**: Regras de negocio especificas do dominio.
- **[pages-architecture.md]**: Estrutura visual e arquitetura de paginas.
- **sync-docs.md**: Checklist de sincronizacao de docs (28 pontos) — **nao carregada**, consultada on-demand no `/review` e `/deploy`.
- **scripts-guide.md**: O que cada **verificador universal** faz, a sua suite, e a regra que os liga (`PARES` + testes negativos) — **nao carregada**, aberta ao mexer em `.agent/scripts/`.
- **hooks-guide.md**: O que cada **hook** faz e o que ele NAO apanha (`.claude/hooks/`, so-Claude-Code, e `.githooks/`, universal) — **nao carregada**, aberta ao mexer neles. Par do `scripts-guide.md`: sao catalogos que crescem de forma independente.
- **propagation.md**: A matriz de **o que replicar ao criar um ficheiro novo** (workflow, rule, script, hook, servidor MCP) — **nao carregada**, aberta ao criar. Par do `sync-docs.md`: um consulta-se ao criar, o outro ao fechar.
- **backlog-method.md**: o procedimento passo-a-passo do backlog (concluir, cancelar, abrir e fechar sprint) — **nao carregada**. Saiu do `process-rules.md`, onde eram 44% de um ficheiro pago a cada sessao.
- **mcp-policy.md**: Criterios para aceitar um servidor MCP, a tabela de aprovados que o Guard 16 verifica, e como escrever o servidor MCP do projeto — **nao carregada**, aberta ao avaliar ou escrever um servidor.
- **privacy.md**: Privacidade por desenho — o nivel base para todos, o completo com dados de pessoas (as 4 perguntas, o inventario em `docs/legal/`), e o Guard 24 que lembra um SDK de analytics — **nao carregada**, aberta ao tocar em dados de pessoas (#495).
- **ai-features.md**: IA no produto — quando PARAR (o art. 22, o alto risco e as praticas proibidas do AI Act, os atos regulados), o que vai para o modelo, a saida como dados, os tectos, o fornecedor falso no CI; o porque em `src/docs/ai-features-why.md` — **nao carregada**, aberta ao planear uma funcionalidade que chama um modelo (#494).
- **ticket-method.md** (instrucoes; o **porque** e as medicoes estao em `src/docs/ticket-method-why.md`, leitura de humano uma vez): As 6 fases por ticket, 0 a 5 (explicar e esperar -> desenvolver com controlo negativo -> loop da maquina -> loop do julgamento por angulos -> leitor independente -> relatorio) e a escala `S`/`M`/`L` — **nao carregada**, aberta ao iniciar um ticket `M` ou `L`. O ponteiro obrigatorio esta em `process-rules.md`.

---

## 5. Workflows e Slash Commands (`.agent/workflows/`)

Os workflows sao sequencias de passos que o Agente executa para tarefas especificas:

| Comando               | Nome               | Quando usar?                                            |
| :-------------------- | :----------------- | :------------------------------------------------------ |
| **`/setup`**          | Setup Inicial      | Configurar ambiente de desenvolvimento.                 |
| **`/plan`**           | Planear Feature    | **Sempre** antes de comecar uma nova funcionalidade.    |
| **`/debug`**          | Debug Estruturado  | Quando encontras um erro inesperado.                    |
| **`/refactor`**       | Refactoring Seguro | Para limpar codigo sem mudar o comportamento.           |
| **`/review`**         | Code Review        | Antes de fazer commit final.                            |
| **`/design-review`**  | Review de UI/UX    | Antes de dar uma feature de UI por concluida (qualidade/a11y). |
| **`/e2e-tests`**      | Testes E2E         | Para correr testes funcionais ({{TEST_FRAMEWORK}}).     |
| **`/security-tests`** | Testes Seguranca   | Para correr testes de seguranca.                        |
| **`/deploy`**         | Deploy Producao    | Passos finais para enviar para producao.                |
| **`/audit`**          | Auditoria Completa | Estado holistico do projeto/app (milestone; multi-lente).|
| **`/market-scan`**    | Analise de Mercado | Concorrencia + gaps + ideacao de features (web).        |
| **`/backlog-review`** | Rever o backlog | O backlog que ja existe contra o codigo: feito, obsoleto, duplicado, em falta, ordem. |
| **`/upgrade`**        | Atualizar do template | Trazer melhorias do template de origem sem perder o que e do projeto. |
| **`/grill`**          | Interrogar antes do plano | Extrair as decisoes que ainda nao foram tomadas, uma pergunta de cada vez. Corre antes da Fase 0, so em `L` e `M` ambiguo. |

> **Como sao invocados:** os workflows vivem em `.agent/workflows/` e sao lidos **on-demand** (nao carregam sempre no contexto). No **Claude Code** e no **Gemini CLI** existem tambem como slash commands nativos, em `.claude/commands/` e `.gemini/commands/` (wrappers finos). Com **outro agente** (Cursor, Copilot, Codex), dizes _"corre o /plan"_ ou _"segue `.agent/workflows/plan.md`"_ — le o mesmo ficheiro. O `.claude/` (commands, `agents/` subagentes — os tres sem Write/Edit; dois com o Bash limitado, o `debugger` com Bash livre —, `settings.json` de permissions) e so-Claude; os outros ignoram-no. **O que se perde fora do Claude Code esta listado no `README.md`** (fronteira de permissoes, subagente da Fase 4, slash commands) — a logica nao, essa vive toda em `.agent/`. Entry cross-tool: `AGENTS.md`, com ponteiros finos em `.github/copilot-instructions.md` e `.cursor/rules/*.mdc` porque sao esses os ficheiros que o Copilot e o Cursor carregam.

> **Dois eixos, independentes.** O **processo** (que workflows o projeto tem) e a **maquinaria** (os guards, as suites, a
> varredura e os simuladores) escolhem-se em separado, e qualquer combinacao dos dois e possivel:
>
> | Eixo | Valores | Onde fica | Como mudar depois |
> |---|---|---|---|
> | Processo | `minimo` (so os de `WORKFLOWS_MINIMO`), `completo` (todos), `a-medida` | `processo:` da marca, calculado dos workflows no disco | podar ou acrescentar (`propagation.md`), e `grava-marca.mjs --processo` (num projeto `parcial`, que nao o tem, o §4 do proximo `/upgrade` recalcula-o) |
> | Maquinaria | `completo`, `parcial` (so a fronteira — os hooks e o `.githooks/` — e nada do resto) | `modo:` da marca, quando existe | `src/docs/upgrade-parcial.md` |
>
> Os essenciais (`WORKFLOWS_MINIMO`, em `.agent/scripts/lib/marca.mjs`) nunca se podam: o Guard 25 reprova sem um
> deles (num projeto `parcial`, que nao tem guards, avisa o §4 do `/upgrade`), e o proximo `/upgrade` repoe-no (#529).

### Apagar um workflow, ou trazer um de volta

<!-- receitas-workflows -->
O `$TPL` e um clone local do template, na tag da `versao:` da marca deste projeto (`.agent/.template-version`) — como
no §1 do `/upgrade`: `git -C "$TPL" checkout <versao>`. Nunca o `HEAD`: o que vem de la chegava mais novo do que o
resto do projeto. Num projeto `parcial`, que nao tem os scripts, cada `node .agent/scripts/<x>.mjs` destas receitas
corre-se do `$TPL`, com `--projeto=.` onde o script o aceita.

**Antes de apagar um workflow `<w>`** (#529, #367):

1. Se `<w>` e essencial (`WORKFLOWS_MINIMO`), recusar, com a razao: o Guard 25 reprova sem ele, e o proximo
   `/upgrade` repoe-no.
2. `node .agent/scripts/check-referencias-workflow.mjs <w>` lista quem o cita: `TABELA` (a poda tira), `ISENTA` (ja
   diz "se existir") e `DECIDIR` (prosa que cita o workflow). Num `parcial`:
   `node "$TPL/.agent/scripts/check-referencias-workflow.mjs" --projeto=. <w>`.
3. Mostrar ao utilizador o que muda no fluxo (ex.: "sem o `/grill`, um ticket `L` vai direto a Fase 0").
4. Decidir cada linha `DECIDIR` no mesmo passo: se MANDA o agente para o workflow, acerta-la (um "se existir", ou
   reescrever a frase); se so o descreve (um exemplo, a historia de uma regra), deixar estar — e e uma decisao, nao um
   esquecimento. Ou desistir de apagar.
5. Apagar o workflow, os wrappers (`.claude/commands/<w>.md`, `.gemini/commands/<w>.toml`) e as linhas `TABELA` (no
   `AGENTS.md`, so o token na lista, nunca a linha), e acertar a contagem "N workflows" (Guard 12e), achada com
   `grep -rniE '[0-9]+ (workflows|comandos|commands)' README.md .agent/ src/docs/ *.md`.
6. `node .agent/scripts/grava-marca.mjs --processo` (so num projeto `completo`; num `parcial` recalcula o §4 do
   proximo `/upgrade`).

**Trazer de volta um workflow `<w>`** (os que faltam: `check-referencias-workflow.mjs --em-falta`):

1. A fonte e o `$TPL` (acima), nunca o `HEAD`.
2. Se o `.agent/adocao.json` tem uma colisao com esse nome, parar e perguntar: o nome e do projeto.
3. Copiar `$TPL/.agent/workflows/<w>.md` e os wrappers, so para as pastas que o projeto tem (`.claude/commands/`,
   `.gemini/commands/`).
4. As linhas das tabelas, uma por ponto de entrada que o projeto tem, copiadas da mesma tabela do `$TPL`:
   - `CLAUDE.md`/`GEMINI.md`: `grep -n '^|.*\.agent/workflows/<w>\.md' "$TPL/<f>"`;
   - `src/docs/agent-guide.md`: ``grep -n '^|.*`/<w>`' "$TPL/src/docs/agent-guide.md"``;
   - `AGENTS.md`: o token `` `<w>` `` na lista de workflows.

   Cada linha entra na posicao que tem no template: a seguir a linha da tabela que a precede la (se essa tambem faltar,
   a seguir a ultima anterior que exista; sem nenhuma, logo depois do separador `|---|` da tabela).
5. Os placeholders do template (duas chavetas, um nome em MAIUSCULAS e `_`, duas chavetas — o Guard 13) nos ficheiros
   copiados E nas linhas do passo 4: cada um pelo valor que o projeto ja usa no mesmo sitio de outro ficheiro (ex.: o
   nome do projeto no `CLAUDE.md`); sem um valor unico, perguntar. O `{{args}}` dos wrappers do Gemini fica. No fim,
   `grep -nE '\{\{[A-Z_]+\}\}'` sobre os ficheiros copiados e os pontos de entrada tocados da vazio.
6. As adaptacoes da §2.6 do bootstrap (`$TPL/.agent/BOOTSTRAP.md`: o do projeto foi apagado) para os que as tem
   (`setup`, `e2e-tests`, `security-tests`, `design-review`).
7. A contagem "N workflows" sobe 1 (Guard 12e; o `grep` do passo 5 de cima), e, num projeto `completo`,
   `node .agent/scripts/check-doc-versions.mjs` passa (num `parcial`, sem guards, os `grep` dos passos 4, 5 e 7).
8. `node .agent/scripts/grava-marca.mjs --processo` (so num projeto `completo`).
<!-- /receitas-workflows -->

---

## 6. Backlog (`.agent/context/backlog.md`)

O backlog e o documento central de trabalho pendente, organizado por prioridade:

| Seccao | Prefixo ID | Conteudo |
|--------|-----------|----------|
| 1. Bugs / Violacoes de Regras | `B1`, `B2`... | Problemas que violam as core rules ou causam bugs |
| 2. Melhorias UX | `UX1`, `UX2`... | Melhorias de experiencia do utilizador |
| 3. Divida Tecnica | `T1`, `T2`... | Duplicacao de codigo, refactors, inconsistencias |
| 4. Features Futuras | `F1`, `F2`... | Funcionalidades novas com valor para o utilizador |

**Como funciona:**
- IDs sao unicos e permanentes (nunca reutilizar)
- Items concluidos saem das tabelas ativas e passam para o "Historico" em `backlog-archive.md` (nao carregado no contexto)
- O `/audit` guarda cada baseline datada em `.agent/context/audit-history.md` — acumulado e **nao** carregado no contexto (criado na primeira corrida)
- Sprints organizam a ordem de execucao com dependencias entre items
- O Agente consulta o backlog antes de planear (`/plan`), corrigir (`/debug`) ou refatorar (`/refactor`, se existir)

---

## 7. Ordem dos Workflows por Tipo de Trabalho

### Nova Feature

```
1. /plan      -> definir o que fazer, criar branch, aguardar aprovacao
2. (implementar codigo)
3. /review    -> antes de fazer commit (build, logica, mobile, seguranca)
4. commit + git push -> Preview URL (se o hosting a gerar por branch)
5. /e2e-tests -> (se existir) correr testes E2E contra a Preview URL, ou localmente
6. /security-tests -> (se existir) se o §0 dele se aplica (uma rota, um formulario, um header, uma tabela ou uma dependencia novos)
```

> O ticket **acaba no `/review`**. O `/deploy` e sprint-level — ver abaixo.
> (`process-rules.md`: *"tickets individuais fazem commit no branch mas nao deploy"*.)

### Bug / Hotfix

```
1. /debug     -> isolar e corrigir o bug
2. /review    -> antes de commit
```

### Refactoring

```
1. /refactor  -> (se existir) workflow de refactoring seguro (baseline -> extracao -> verificacao)
2. /review    -> antes de commit
```

### Fechar um sprint (uma release; o unico fluxo com `/deploy`)

```
1. (todos os tickets do sprint feitos, cada um ate ao /review)
2. /audit           -> (se existir) scoped desde a ultima tag do projeto; sem ela, perguntar
3. /security-tests  -> (se existir) se o §0 dele se aplica
4. os Criticos/Altos corrigidos ou com destino escrito (ID novo fora deste sprint, com aprovacao)
5. relatorio de fecho de sprint (6 pontos — ver backlog-method.md, "Ao concluir um sprint")
6. /deploy          -> checklist completo + gate de CI antes de mergear
7. merge para main -> deploy de producao
8. verificacao manual em prod + tag da versao
9. /backlog-review  -> (se existir) o backlog contra o codigo
```

### Onboarding (novo developer)

```
1. /setup     -> (se existir) configurar ambiente local (uma vez so)
```

---

## 8. Como tirar partido disto?

Como programador, podes confiar nestas instrucoes para delegar tarefas ao Agente com seguranca:

1. **Planeamento**: "Seguindo o `/plan`, desenha a nova pagina de X."
2. **Correcao**: "Aplica o `/debug` porque o botao Y nao esta a funcionar."
3. **Consistencia**: O Agente sabe as regras de codigo, linguagem e padroes gracas ao `.agent/rules/`.

> [!TIP]
> Se quiseres mudar um padrao de projeto, atualiza o ficheiro correspondente em `.agent/rules/` para que o Agente aprenda o novo padrao imediatamente.
