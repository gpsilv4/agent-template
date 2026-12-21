# Process Rules ({{PROJECT_NAME}})

> Regras de processo para agentes de IA: sessao, backlog, git, branches e fluxos de trabalho.

---

### Regra de Sincronizacao de Sessao (Agente de IA)

- No fim de qualquer tarefa significativa (feature, bug, refactor, deploy), o Agente **deve perguntar**:
  _"Queres que atualize o `session.md`, `task.md`, `walkthrough.md` e/ou `decisions.md`?"_
- Reconhecer linguagem natural como sinal de fim de sessao: **"acabei"**, **"commit"**, **"vamos parar"**, **"fechar"**, **"terminei"**.
- Ficheiros **substituidos** a cada feature (refletem estado atual): `session.md`, `task.md`, `walkthrough.md`, `implementation_plan.md`
- Ficheiro **acumulado**: `decisions.md` — novas entradas no topo. Quando uma decisao se torna padrao recorrente, propor migracao para `.agent/rules/`.
- Ficheiros **permanentes**: `backlog.md` (trabalho ativo, importado no contexto) e `backlog-archive.md` (historico + sprints fechados, **nao** importado) — ver regras detalhadas abaixo.

---

### Regra de Backlog (Agente de IA)

O `backlog.md` e o documento central de trabalho pendente: so trabalho **ativo**, importado nos
tres pontos de entrada. O historico (`backlog-archive.md`) **nao** e importado — um item vive
num so ficheiro, e ao fechar **move-se** de um para o outro.

O que fica carregado e o COMPORTAMENTO:

- **Nunca acrescentar um item sem propor e esperar aprovacao** (ID, descricao, esforco, sprint).
- **IDs nunca se reutilizam** — verificar os DOIS ficheiros antes de escolher.
- **Contadores e barra sao dados DERIVADOS**: validar com `node .agent/scripts/check-backlog.mjs`
  antes de commit, nunca a olho.
- **Atualizar pelo NOME da seccao**, nunca pela posicao.
- Ao iniciar um item, correr a **Fase 0** do metodo por ticket e esperar aprovacao.

> O procedimento passo-a-passo (concluir, cancelar, acrescentar, iniciar; abrir e fechar um
> sprint) vive em **`.agent/rules/backlog-method.md`** — **nao carregado**; abrir ao mexer no
> backlog. Eram 44% deste ficheiro, pagos a cada sessao para um manual que so se consulta ao
> abrir ou fechar um item.
---

### Regra de Arquivamento (Agente de IA)

Ficheiros de contexto sempre-carregados que crescem sem limite incham o contexto do agente. Aplicar o mesmo
principio do backlog (ativo vs arquivo) a todo o historico inerte:

- **`decisions.md`** > ~150 linhas -> propor mover as entradas mais antigas para `decisions-archive.md`.
- **`walkthrough.md`** > ~200 linhas -> propor mover releases antigas para `walkthrough-archive.md`.
- Os ficheiros `*-archive.md` **nao sao importados** em nenhum ponto de entrada (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`) — sao historico inerte, lidos on-demand.
- O agente **propoe** o arquivamento e aguarda aprovacao; nunca apaga historico, so o move.

---

### Checklist de Sync Docs

> Ao **criar um ficheiro novo**, a matriz de **`.agent/rules/propagation.md`** diz onde o registar.
> A checklist completa (28 pontos) vive em **`.agent/rules/sync-docs.md`** — **nao carregada automaticamente**,
> para manter o contexto enxuto. O agente deve **abri-la e corre-la** antes de dizer "Estou pronto para commit"
> (proativamente, sem esperar que o utilizador peca), e sempre nos workflows `/review` e `/deploy`.

---

### Regra de Testes (Agente de IA)

- O agente **cria testes proativamente** — nao espera que o utilizador peca. Ao concluir trabalho, avalia e propoe.
- **Triagem por tipo**: **unit** (funcoes puras, regras de negocio), **E2E** (fluxos de utilizador), **security** (novas rotas, inputs ou headers).
- Alteracoes **so visuais** normalmente nao exigem testes novos; **restruturas de UI** obrigam a corrigir os seletores afetados (`data-testid`) no mesmo PR.

---

### Fluxo de Trabalho por Tipo

O Agente segue automaticamente o fluxo correcto, pedindo aprovacao antes de cada passo.

| Tipo | Fluxo |
|------|-------|
| Ticket bug | `/debug` -> implementar -> `/review` |
| Ticket feature | `/plan` -> implementar -> `/review` |
| Ticket `L`, ou `M` ambiguo | `/grill` (se existir; sem ele, so a Fase 0) -> `/plan` -> implementar -> `/review` |
| Ticket refactor | `/refactor` (se existir; sem ele, `/plan`) -> implementar -> `/review` |
| Ticket com UI | o fluxo do tipo dele, e `/design-review` (se existir) depois do `/review` |
| Fechar um sprint (o milestone: uma release) | implementar todos -> `/review` -> `/audit` scoped -> `/security-tests` (se o §0 dele se aplica) -> os Criticos/Altos corrigidos ou com destino escrito (ID novo fora deste sprint, com aprovacao; um advisory como no `/security-tests` §0) -> relatorio de fecho -> `/deploy` (testes, PR de release, tag) -> `/backlog-review`. O `/audit`, o `/security-tests` e o `/backlog-review` correm **se existirem**. No template: o relatorio e os achados num comentario do issue do plano, e cada Critico/Alto um issue novo, com aprovacao |
| Estrategia de produto | `/market-scan` (se existir) -> propostas de backlog, com aprovacao |
| Abrir um sprint | `/backlog-review`, se existir (serve o do fecho anterior, se nada mudou) -> propostas de backlog, com aprovacao |

- O `/deploy` so corre quando o sprint esta completo — tickets individuais fazem commit no branch mas nao deploy

### Metodo de Trabalho por Ticket (obrigatorio)

Cada ticket passa por 6 fases (0 a 5): **explicar e esperar aprovacao** -> desenvolver (cada
teste novo nasce com o seu **controlo negativo**) -> loop da maquina (criterio objetivo, tecto
de 5, **sumarios nunca filtrados**) -> loop do julgamento (cada passagem **declara o angulo e a posicao**: `passagem 2 de 4`)
-> **leitor independente** (obrigatorio num `L` ou no nucleo do dominio — **dois** num `L` ou na fronteira, o segundo sem ver o primeiro; no Claude Code e o
subagente `code-reviewer`, fora dele e uma sessao nova ou outro modelo a ler o diff — o que
nao se perde e a leitura independente, e o automatismo) -> **relatorio de 5 pontos**, e so depois o commit.

**Nenhum loop se encerra por decisao do agente.** Sem achados numa passagem, ou chegado ao
numero previsto, ele **apresenta e espera**: achados, angulos ja usados **e os que faltam**,
o que fica aberto, e o custo. Quem escolhe entre aceitar assim, mais um ciclo, ou corrigir
algo por inteiro primeiro e o utilizador. Uma passagem sem achados nao significa "esta
limpo". Git tambem um passo por vez: um "avanca" cobre o passo em causa e nao os seguintes.

O detalhe, a escala por tamanho (`S`/`M`/`L`) e a lista de angulos estao em
**`.agent/rules/ticket-method.md`** — **nao carregado**; abrir ao iniciar um ticket `M` ou `L`.

> **Excecao enquanto `.agent/.template-version` NAO existir** — ou seja, neste repo enquanto ele
> for o template por estrear, e nao depois do bootstrap. A Fase 0 de um `M`/`L` **nao** vai para
> o `implementation_plan.md`: vai para um **issue** (ou para o chat), e `.agent/context/*` fica
> intocado. Um template nao tem sitio onde guardar trabalho pendente **por desenho** — tudo o
> que la ficar nasce dentro de cada projeto criado a partir dele. O **Guard 21** reprova.
> Medido: 189 linhas de planeamento escritas no `implementation_plan.md` do template, e nada
> travou — a regra acima estava a apontar para o sitio certo num derivado e errado aqui.

---

### Conventional Commits (Obrigatorio)

Todas as mensagens seguem [Conventional Commits](https://www.conventionalcommits.org/):
`<type>(<scope>): <description>` — ex. `feat(dashboard): add monthly export`. A lista de types
e os exemplos vivem no `CONTRIBUTING.md`: este entra no contexto a cada sessao, aquele nao.

### Regra de Git (Agente de IA)

- **NUNCA** executar `git commit` ou `git push` de forma autonoma.
- Sempre que uma tarefa/workflow terminar e estiver pronta para commit, o Agente **deve obrigatoriamente** informar o utilizador do resumo das alteracoes e perguntar: _"Estou pronto para fazer o commit/push, posso avancar?"_.
- So executar os comandos Git no terminal apos o utilizador analisar o codigo e dar explicitamente "Luz Verde".
- **NUNCA** atribuir o trabalho a uma IA na mensagem de commit (`Co-Authored-By`, "Generated with", emoji de robo); co-autor humano passa. **Verificado** pelo hook `.githooks/commit-msg` — ligar com `git config core.hooksPath .githooks`.
- **NUNCA** por por iniciativa propria um `Test-Surface:` que aceite uma config de runner (`vitest`/`playwright`/`pytest`...; #638): propoe-se, cita-se a linha exata no pedido de commit COM o diff acumulado (`git diff <base> -- <config>`), e so se escreve com a aprovacao desse trailer (o `TP4` congela a config; e a pessoa que confirma que a selecao nao estreitou).
- Apos merge de PRs, **perguntar ao utilizador** se deve eliminar o branch ou mante-lo.
- **Depois do commit e antes do `push`, correr os QUATRO que apanham de facto** (a ordem importa: o
  simulador do upgrade mede o delta entre a ULTIMA TAG e o `HEAD`, logo sem commits nao ha nada a
  medir e ele salta):
  `node .agent/scripts/simulate-upgrade.mjs` (~3 min),
  `node .agent/scripts/simulate-derived.mjs` (~2 min),
  `SIMULATE_PRIVADO=1 node .agent/scripts/simulate-derived.mjs` (~2 min) e
  `node .agent/scripts/check-test-surface.mjs` (~1s; sem argumento e a base do branch, como no CI — com `HEAD` media nada).
  Medem coisas diferentes, e e por isso que sao quatro: um contra a **ultima tag** (onde aparece o
  que so um consumidor ve), dois contra um projeto **bootstrapado de raiz** (com o `ci.yml` do template, e o de um
  derivado PRIVADO, o pacote de um job, como o CI os corre, #487), o quarto compara a
  **superficie contra a base do branch**. Numa sessao com **cinco** reprovacoes de CI, foram estes
  que as apanharam todas — nenhuma foi apanhada pela varredura de mutacao.
  O `simulate-derived` entrou depois de a sua ausencia deixar passar um PR vermelho: a bateria
  local estava verde e o CI reprovou num defeito que so aparece num derivado. Custam ~7 min
  juntos; cada reprovacao de CI custa ~25.
- **CI Gate**: Antes de mergear para main, confirmar que **todos os CI checks passaram** (TypeScript, lint, build, tests, audit). Nunca mergear com checks vermelhos.
- **PRs**: Usar o template de PR (`.github/pull_request_template.md`) que impoe checklist alinhada com o workflow `/review`.
- **Tags**: Apos cada release/sprint (nunca por PR: num privado cada tag e um job cobrado, #347) concluido e mergeado para main, no `main` sincronizado (`git pull --ff-only origin main` — depois de um squash o local esta atras), criar tag anotada: `git tag -a vX.Y.Z -F <ficheiro-fora-do-repo>` (1.a linha = titulo; nunca `-m "..."`, `TP10`) + `git push origin vX.Y.Z`. O GitHub Release cria-se sozinho (`release.yml`).

### Regra de Branch (Agente de IA)

- **Antes de comecar qualquer implementacao** (feature, fix, refactor), perguntar ao utilizador:
  _"Queres que crie um novo branch para isolar esta implementacao?"_
- **Se sim**: criar o branch automaticamente com nomenclatura em ingles, kebab-case:
  - `feature/` — nova funcionalidade
  - `fix/` — correcao de bug
  - `refactor/` — reorganizacao de codigo
  - `chore/` — tarefas de manutencao (docs, configs, migracoes)
  - Exemplo: `git checkout -b feature/add-monthly-export-filter`
- **Se nao**: ignorar e continuar no branch atual.
- O nome do branch deve ser descritivo, curto, sem acentos, sem espacos.
