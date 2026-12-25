# Bootstrap — Configuracao Inicial do Projeto

> **Este ficheiro e usado UMA VEZ pela AI para customizar o template ao novo projeto.**
> Apos customizacao, pode ser apagado ou mantido como referencia historica.
>
> Funciona com qualquer agente AI: Claude Code, Gemini, Cursor, Copilot, etc.

---

## Instrucoes para a AI

Le este ficheiro completo. **Primeiro, verifica se o repo ja tem o codigo de uma app** — um
manifesto (`package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, `composer.json`, ...), um
lockfile, ou pastas de codigo (`src/`, `app/`, `lib/`) que nao sejam do template. Se tiver, pergunta:

> _"Encontrei codigo existente. Queres que o leia e te proponha as respostas a partir dele (Fase 0-R)?"_

- **Se sim**: comecar pela **Fase 0-R** (Projeto existente).
- **Se nao, ou se nao ha codigo**, pergunta ao utilizador:

> _"Ja sabes que stack, backend e arquitetura queres usar, ou preferes que te ajude a decidir?"_

- **Se ja sabe**: saltar para a Fase 1 (Perguntas ao Utilizador).
- **Se nao sabe ou tem duvidas**: comecar pela Fase 0 (Analise e Decisoes). No final da Fase 0, as respostas da Fase 1 sao preenchidas automaticamente com base no que foi decidido — o utilizador so confirma.

---

## Fase 0-R — Projeto existente (engenharia reversa)

> **Quando usar:** o repo ja tem o codigo de uma app e o utilizador aceitou que o leias. Num projeto
> existente, as respostas da Fase 1 **ja estao no codigo** — responde-las de memoria e fazer nascer
> as rules geradas (`business-logic.md`, `pages-architecture.md`) do que alguem se lembra, e nao do
> que o codigo faz.
>
> **Regras criticas:**
> - **Ler e PROPOR, nunca gravar.** Nada da Fase 2 corre antes de o utilizador confirmar as respostas.
> - **Cada resposta leva a ORIGEM** — o ficheiro, ou o `ficheiro:linha`. Uma resposta sem origem e
>   uma suposicao, e marca-se `[a confirmar]`.
> - **Extrair o que esta ESCRITO, nao a intencao.** Uma validacao, uma constante, um limite, uma
>   formula le-se no codigo; o *porque* de uma regra, nao — pergunta-se. Nao inferir regras a partir
>   de nomes de funcoes.
> - **So leitura.** Nesta fase nao se instala, nao se corre build nem testes, e nao se muda codigo.

### Passo 1 — Inventario

**O que veio do template nao e codigo da app.** O template entrou pelo `adotar-template.mjs` (o
procedimento do `README.md`, "Already have a project?"), que escreveu `.agent/adocao.json`: os
ficheiros em `copiados` e em `iguais` (ja la estavam, identicos aos do template) sao do TEMPLATE — o `CLAUDE.md`, o `ci.yml`, o `.editorconfig` que la
estiverem so por isso nao dizem nada sobre o projeto, e nao se leem como tal. Sem o manifesto, o
template nao entrou pelo procedimento: parar e pedir ao utilizador que o corra. Com `estado: "a copiar"`,
a copia foi interrompida e as listas sao as PLANEADAS: parar e pedir que o volte a correr (retoma).

Ler, sem correr nada: os manifestos e o lockfile (dependencias, `scripts`, `engines`), a config de
TypeScript e do runner de testes, o CI que ja exista (`.github/workflows/`, outro), o router (`app/`,
`pages/`, ficheiro de rotas), os ficheiros de deploy (`vercel.json`, `netlify.toml`, `Dockerfile`,
`fly.toml`), o `LICENSE`, e a arvore de pastas ate dois niveis. **Os `.env*` nao se leem**, salvo
os de exemplo (`.env.example`/`.sample`/`.template`): num projeto que ja existia podiam ter valores
reais, e o `adotar-template.mjs` ja recusou um com a forma de um segredo (o Guard 23, que nunca mostra
o valor — ver o §2.9). "Sem forma conhecida" nao e "sem segredo": a duvida, perguntar antes de ler.

### Passo 2 — As respostas propostas

Apresentar uma tabela **Resposta | Valor proposto | Origem**, para as perguntas da Fase 1 que o
codigo responde:

| Pergunta da Fase 1 | Onde se le |
|---|---|
| 1-2. Nome e slug | o `name` do manifesto |
| 5. Stack (framework, backend, styling, state, libs, runner de testes) | dependencias do manifesto e a config do runner |
| 7. Hosting/Deploy | `vercel.json`, `netlify.toml`, `Dockerfile`, `fly.toml` |
| 8. Ficheiro de tipos principal | o ficheiro de tipos partilhados mais importado |
| 9. Paginas principais | o router: cada rota com o ficheiro que a define |
| 10. Paywall/roles | o middleware de autenticacao, os enums/constantes de roles (`ficheiro:linha`) |
| 11. Variaveis de ambiente | so os NOMES, dos usos de `process.env`/`import.meta.env` (`ficheiro:linha`) |
| 12. Estrutura de diretorios | a arvore |
| 13. Regras de negocio | ver o Passo 3 |
| 14. Items iniciais de backlog | `TODO`/`FIXME` (`ficheiro:linha`), ficheiros > 500 linhas, areas sem testes |
| 15. CI/CD | o CI que ja existe |
| 18. Copyright holder | o `LICENSE` |
| Privacidade (as 4 perguntas, #495) | o que o codigo GUARDA (o esquema da BD, os modelos), o que ENVIA e a quem (os SDKs do manifesto — incluindo os de IA, #494 —, os `fetch` para fora, os embeds) — propostas, nunca decididas |
| Versao do Node (§2.7) | `.nvmrc` ou `engines` |

As restantes (descricao, dominio, lingua da UI, email de seguranca, tier de qualidade, ...) nao
estao no codigo de forma fiavel: ficam `[a confirmar]` e perguntam-se na Fase 1.

### Passo 3 — Regras de negocio (a base do `business-logic.md`)

So as que estao **escritas** no codigo: validacoes (limites, formatos), constantes de dominio,
formulas e calculos, estados e transicoes. **Cada uma com o `ficheiro:linha`.** Para cada uma,
perguntar ao utilizador se e intencional — um limite pode ser um bug que o codigo ja tem, e a rule
gerada nao o deve consagrar. Agrupar por conceito de dominio, como no formato do §2.2, e com o
filtro de la (o que pode mudar sem mudar o comportamento visivel — um TTL de cache, um tamanho de
pagina — fica de fora). Um exemplo QUANDO/ENTAO (#391) pode vir de um teste que ja existe, citado
como `ficheiro:linha`: e o que ja esta verificado, e passa pela mesma pergunta — um teste tambem
pode verificar um bug.

### Passo 4 — Conflitos com o template

O que o projeto ja tinha esta em `colisoes` no `.agent/adocao.json` — decidido ANTES da copia, logo
e so isso: o script nao tocou em nenhum. A versao do template de cada um esta no clone, em
`template.caminho` (`<template.caminho>/<ficheiro>`). Para cada colisao, **propor** a fusao, sem a
fazer sozinho:
- **`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`** (e `.cursor/rules/project.mdc`, `.github/copilot-instructions.md`):
  o do projeto fica, e acrescenta-se o do template — as Fronteiras, os `@imports` das rules e do
  contexto, a tabela de workflows. Sem isto o agente nunca carrega as regras.
- **`.claude/settings.json`**: fundir o `deny`, o `ask`, o `allow` e a chave `hooks` do template com
  os do projeto. Sem os hooks e o `deny`, a fronteira nao existe.
- **`.gitignore`**: acrescentar as entradas do template (entre elas o `settings.local.json`).
- **O CI** (`.github/workflows/ci.yml`, ou o do projeto com outro nome): ver o §2.7.
- **Scripts com outros nomes** dos que o template espera (`test:unit`, `test:e2e`, `test:security`,
  `test:audit`, `test:all`, `lint`, `build`): propor o mapeamento, e renomear so com aprovacao.
- **Hooks de git que o projeto ja usa** (`.husky/`, `lefthook.yml`, ou um `git config core.hooksPath`
  que ja aponta para outro sitio): **nao** trocar o `core.hooksPath` para `.githooks` — desligava os
  do projeto. Propor chamar o do template a partir do `commit-msg` existente
  (`node .githooks/commit-msg "$1"`).
- **O resto** (`README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `.editorconfig`, `.nvmrc`,
  `CODEOWNERS`, `dependabot.yml`, `pull_request_template.md`, ...): diff e decidir, nunca overwrite.
- **Guards que leem ficheiros do projeto**: o 13 (placeholders `{{MAIUSCULAS}}`) e o 15 (IDs
  `TPn`/`APn`) varrem tambem `CONTRIBUTING.md`, o PR template, `.github/workflows/` e `src/docs/`.
  Fundidas as colisoes, correr `node .agent/scripts/check-doc-versions.mjs`: um `{{TICKET_ID}}` ou
  um `TP1` (plano de testes) que ja eram do projeto resolvem-se com o utilizador, nunca apagando-os.
- **`perguntar`** (o `LICENSE`, quando o projeto nao tinha): o script nao o copiou. Perguntar se o
  projeto quer a licenca do template (pergunta 18) — uma licenca nao se herda por omissao.

### Transicao para a Fase 1

Apresentar a tabela do Passo 2 e a lista do Passo 4. O que o utilizador confirmar fica preenchido; o
que corrigir, corrige-se; o resto pergunta-se na Fase 1 (`[a confirmar]`). A **decisao de arranque**
(processo minimo ou completo) pergunta-se na mesma, ANTES de validar a tabela. **PARA AQUI** ate a
confirmacao.

---

## Fase 0 — Analise e Decisoes (opcional)

> **Quando usar:** O utilizador descreve o projeto mas nao sabe que tecnologias, arquitetura ou plataformas escolher. A AI analisa e propoe — o utilizador valida.
>
> **Regra critica:** Para no fim de **cada passo** e espera confirmacao do utilizador antes de avancar para o proximo. Nunca saltar passos.

### Passo 1 — Compreender o Projeto

Pedir ao utilizador que descreva o projeto em 3-5 frases:
- O que faz?
- Para quem e?
- Que problema resolve?

Se a descricao for vaga, fazer perguntas de clarificacao antes de avancar.

→ **PARA AQUI.** Confirma que compreendeste o projeto antes de avancar.

---

### Passo 2 — Plataformas

Com base na descricao do projeto, analisar e recomendar:

- Que plataformas fazem sentido? (Web SPA, SSR/SSG, PWA, Mobile nativo, Desktop)
- Qual e a prioridade para o MVP e porque?
- O que fica de fora do MVP e porque?

Apresentar uma recomendacao clara com justificacao.

→ **PARA AQUI.** Espera que o utilizador confirme antes de avancar.

---

### Passo 3 — Stack Tecnica

Com base no projeto e nas plataformas confirmadas, recomendar a stack completa.
Para **cada peca**, responder: o que e, porque foi escolhida, pros, contras e alternativa valida.

Cobrir obrigatoriamente:
- Linguagem principal
- Framework frontend
- Backend / BaaS
- Base de dados
- Autenticacao
- Hosting / Deploy
- Framework de styling
- Gestao de estado / data fetching
- Bibliotecas principais (incluindo integracoes externas)
- Framework de testes

No fim, apresentar a stack numa linha resumida:
> ex: Next.js 16 + Supabase + Tailwind + SWR + Playwright → Vercel

→ **PARA AQUI.** Espera que o utilizador confirme antes de avancar.

---

### Passo 4 — Arquitetura

Com base na stack confirmada, desenhar a arquitetura em texto:

- Listar os componentes principais do sistema
- Mostrar como comunicam entre si (setas simples: `→`)
- Explicar cada ligacao em 1 frase
- Identificar integracoes externas necessarias
- Distinguir o que e critico vs opcional no MVP

Formato esperado:
```
[Browser] → [Frontend Next.js] → [API Routes] → [Supabase DB]
                                → [Servico Externo X]
[Admin]  → [Dashboard]        → [Relatorios PDF]
```

→ **PARA AQUI.** Espera que o utilizador confirme antes de avancar.

---

### Passo 5 — Riscos e Incognitas

Antes de avancar para a configuracao, analisar:

- O que pode correr mal neste projeto? (riscos tecnicos, dependencias externas, complexidade)
- Que decisoes tecnicas sao dificeis de reverter depois?
- Ha algo no projeto que nao esta claro e deve ser clarificado agora?
- Alguma pergunta aberta que condicione as escolhas feitas?

→ **PARA AQUI.** Espera que o utilizador confirme antes de avancar.

---

### Transicao para Fase 1

Quando todos os passos estiverem confirmados, apresentar um resumo:

```
RESUMO DA FASE 0
=================
Projeto:       [nome e descricao]
Plataforma:    [plataforma escolhida]
Stack:         [stack numa linha]
Arquitetura:   [diagrama simplificado]
Riscos:        [riscos principais]
```

Depois, preencher automaticamente as respostas da Fase 1 com base no que foi decidido. Apresentar os campos preenchidos ao utilizador para validacao antes de executar a Fase 2.

Se algum campo nao foi discutido na Fase 0, assinalar com `[a confirmar]` e perguntar ao utilizador.

---

## Fase 1 — Perguntas ao Utilizador

> **Se veio da Fase 0 ou da Fase 0-R:** Os campos abaixo ja foram preenchidos automaticamente (na 0-R, cada um com a origem). Apresentar ao utilizador para validacao — so pedir input nos campos marcados `[a confirmar]`.
>
> **Se saltou a Fase 0:** Fazer estas perguntas **uma a uma** ou em bloco (conforme preferencia do utilizador).

Guarda as respostas — vais precisar delas para preencher todos os placeholders.

### Decisao de arranque — dimensao do processo (perguntar PRIMEIRO)

Antes das perguntas de stack, decidir com o utilizador a **dimensao do processo**:

- **Projeto pequeno / prototipo / fim-de-semana** → **Processo minimo**: manter so os workflows essenciais (`plan`, `review`, `debug`, `deploy`, `upgrade` — este e o que traz melhorias do template, e um projeto pequeno precisa dele tanto como um grande) e **remover os restantes** (`refactor`, `e2e-tests`, `security-tests`, `design-review`, `audit`, `market-scan`, `backlog-review`, `setup`, `grill` — o `/backlog-review` e do ritual de backlog do processo completo; o `/grill` acompanha o `/plan`, e num projeto sem tickets `L` nao tem trabalho) na Fase 2 — ver §2.6. Menos cerimonia, menos ficheiros a manter.
- **Projeto sustentado / produto / equipa** → **Processo completo** (default do template): manter os 14 workflows + ritual de backlog/sprint. A maquinaria (guards, suites, simuladores) e outro eixo, independente deste: e o que o `modo:` da marca regista, quando existe (`src/docs/upgrade-parcial.md`).

> Registar a escolha; ela determina a poda de workflows na Fase 2 (§2.6), e fica no `processo:` da marca (calculado no fim da §2.6). Adicionar workflows mais tarde e trivial (Matriz de Propagacao em `propagation.md`). Na duvida, comecar no processo minimo — expandir e barato, podar depois e chato.

### Obrigatorias

1. **Nome do projeto** (ex: "MyShop", "HealthTracker", "TaskFlow")
   → Substitui `{{PROJECT_NAME}}` em todos os ficheiros

2. **Slug do projeto** (kebab-case, ex: "my-shop", "health-tracker")
   → Substitui `{{PROJECT_SLUG}}`

3. **Descricao curta** (1-2 frases sobre o que o projeto faz)
   → Substitui `{{PROJECT_DESCRIPTION}}`

4. **Descricao do dominio** (paragrafo detalhado sobre o dominio de negocio, utilizadores-alvo, e contexto)
   → Substitui `{{DOMAIN_DESCRIPTION}}`, base para gerar `business-logic.md`

5. **Stack tecnica**:
   - Framework frontend (ex: "Next.js 16 App Router", "Vite + React", "Nuxt 3")
   - Backend/BaaS (ex: "Supabase", "Firebase", "Express + PostgreSQL")
   - Styling (ex: "Tailwind CSS + Shadcn UI", "Chakra UI", "Styled Components")
   - State management (ex: "SWR", "React Query", "Zustand", "Pinia")
   - Bibliotecas chave (ex: "date-fns, jsPDF, recharts, sonner")
   - Framework de testes (ex: "Playwright", "Cypress", "Vitest")
   → Substitui `{{FRAMEWORK}}`, `{{BACKEND}}`, `{{STYLING}}`, `{{STATE_MANAGEMENT}}`, `{{KEY_LIBRARIES}}`, `{{TEST_FRAMEWORK}}`, `{{STACK}}`

6. **Linguagem da UI** (ex: "Portugues de Portugal (PT-PT)", "English (EN)", "Espanol (ES)")
   → Substitui `{{UI_LANGUAGE}}`

7. **Hosting/Deploy** (ex: "Vercel", "Netlify", "AWS Amplify", "Docker + VPS")
   → Substitui `{{HOSTING}}`

### Privacidade (obrigatoria — #495)

As **4 perguntas** da `.agent/rules/privacy.md` (secao "As 4 perguntas": dados de pessoas, utilizadores ou nao;
categorias especiais, condenacoes ou menores; destinos e paises; quem decide as finalidades — o projeto ou o cliente).
Vivem la, e nao aqui, para o `/upgrade` (a partir do #624) e o gatilho do `/review` usarem a mesma fonte. Com "sim" a 1.a, o nivel
COMPLETO: o `docs/legal/` da §2.8. Com "nao", so o nivel base. Em TODOS os casos que a regra marca **PARAR** (entre eles as
condenacoes, o projeto como subcontratante do cliente, as decisoes automatizadas, as categorias especiais de quem nao
usa a app, e a DPIA ou o DPO), o agente nao decide: escreve a pergunta para o responsavel e para um jurista.
   → Substitui `{{DATA_BREACH_SCOPE}}`, e alimenta o rascunho do modelo de seguranca (`SECURITY.md`, §2.7)

**IA no produto (#494).** A pergunta dos **ativos que nunca entram num modelo** vale para TODOS os projetos (o agente
de codigo tambem e um modelo) e vive na `.agent/rules/ai-features.md` §13: dados de clientes sob contrato, codigo ou
conteudo com uma licenca que o proibe — por CATEGORIA ou caminho, nunca pelo nome do cliente (um nome que nao pode ser
publico vai para a lista de nomes proibidos). A resposta escreve-se na §2.8. Se a 3.a pergunta da Privacidade tiver um
fornecedor de IA, a funcionalidade segue a `ai-features.md`; os prompts ficam no codigo ao lado da funcionalidade, e as
avaliacoes com o modelo real junto dos testes mas fora do include do runner dos PRs — sugerir o caminho da stack (ex.:
`src/<funcionalidade>/prompts/` e `tests/evals/` com um script `test:evals`).

### Opcionais (perguntar se relevante)

8. **Ficheiro de tipos principal** (ex: `src/lib/types.ts`, `src/types/index.ts`)
   → Substitui `{{TYPES_FILE}}`

9. **Paginas principais** (lista das rotas/paginas da app, ex: "Dashboard (/), Products (/products), Settings (/settings)")
   → Base para gerar `pages-architecture.md` e `TARGETS` em `.agent/scripts/config/bundles.mjs`

10. **Sistema de subscricao/paywall?** (Free vs PRO, roles, permissoes)
    → Se sim: adaptar review.md, plan.md e pages-architecture.md com seccoes de gating

11. **Variaveis de ambiente** (lista das env vars necessarias para dev)
    → Substitui `{{ENV_VARS_TEMPLATE}}` e `{{TEST_ENV_VARS}}`

12. **Estrutura de diretorios** (se ja existir codigo, le-se na Fase 0-R)
    → Substitui `{{PROJECT_STRUCTURE}}`

13. **Regras de negocio conhecidas** (formulas, limites, calculos, workflows do dominio; num projeto existente, as escritas no codigo vem da Fase 0-R com o `ficheiro:linha`)
    → Base para gerar `business-logic.md`

14. **Items iniciais de backlog** (bugs conhecidos, melhorias planeadas, features futuras)
    → Popular o `backlog.md`

15. **CI/CD** (ex: "GitHub Actions com Vercel", "GitLab CI", "GitHub Actions only")
    → Adaptar `.github/workflows/` com triggers e targets do projeto

16. **Repo publico ou privado (conta pessoal ou organizacao)? Branch protection?** (require status checks, require reviews, etc.)
    → Configurar no GitHub Settings > Branches > Branch protection rules. Num privado de conta pessoal gratuita grava-se mas **nao e imposta** (ver `src/docs/github-security.md`); a visibilidade decide tambem o que o §2.7 manda fazer ao `SECURITY.md` e ao `dependabot.yml`. Num **privado**, cada minuto de CI conta para a quota da CONTA (2000 min/mes no Free, somada por todos os privados): ler o `src/docs/upgrade-derivados-privados.md` §6 (#441)

17. **Email de seguranca** (para disclosure de vulnerabilidades)
    → Substitui `{{SECURITY_EMAIL}}` em `SECURITY.md`

18. **Copyright holder** (nome ou organizacao para a licenca)
    → Substitui `{{COPYRIGHT_HOLDER}}` e `{{YEAR}}` em `LICENSE`

19. **Tier de qualidade da UI** — *so perguntar se o projeto tem UI* (saltar para APIs/CLI/libs):
    - `MVP` — funcional; estados basicos; sem polish obrigatorio
    - `Polido` — estados completos, a11y AA basico, responsivo, microcopy cuidado
    - `Elite` — tudo no maximo: a11y AA completo, motion com proposito, perf budget (Core Web Vitals), atencao ao detalhe
    → Substitui `{{QUALITY_TIER}}` em `core-rules.md` e `design-review.md`. Se nao houver UI, usar `N/A` e o `/design-review` fica inativo.

---

## Fase 2 — Ficheiros a Gerar/Customizar

Apos obter as respostas, a AI deve processar TODOS os ficheiros abaixo:

### 2.0 Gravar o marcador de origem (PRIMEIRO passo, antes de tudo o resto)

> **Correr isto antes de mexer em qualquer ficheiro.** O `.agent/.template-version` nao e so
> para o `/upgrade`: e o **discriminador** que diz aos guards que este repo ja nao e o
> template. Enquanto nao existir, o Guard 13 (placeholders) salta — e um bootstrap feito a
> meio (placeholders substituidos, rules nao geradas) ficava com a sua unica rede desligada
> **para sempre**, em silencio. Medido.

```bash
# Num CLONE do template (tem tags v*): o HEAD e o origin sao do template. Com "Use this template"
# (sem historia nem tags): o template vem do `template_repository` do GitHub (`gh`) e o SHA do
# `git ls-remote` da tag do `.agent/TEMPLATE_VERSION`. Sem `gh` ou sem rede, `commit: desconhecido`
# e a versao (o §1 do /upgrade resolve-a no clone) — NUNCA o HEAD nem o origin do PROJETO, que era
# o defeito do #722. Apaga o TEMPLATE_VERSION.
node .agent/scripts/grava-marca.mjs --bootstrap
```

A marca sai no formato de `.agent/scripts/lib/marca.mjs` (`commit`, `versao`, `template`, `data`,
`processo`), sem comentarios — o porque de uma escolha vai para o `decisions.md`. O `processo:`
recalcula-se no fim do §2.6, depois da poda.

**Projeto existente (o template entrou pelo `adotar-template.mjs` — Fase 0-R):** aqui o `HEAD` e as
tags sao do PROJETO. Gravar a partir do manifesto, que o script escreveu com os dados do CLONE, e
**nunca** com `git describe` no projeto — uma tag `v0.12.0` do projeto passava a ser a baseline do
`/upgrade`, em silencio:

```bash
node -e 'const fs = require("fs"); const t = JSON.parse(fs.readFileSync(".agent/adocao.json", "utf8")).template;
fs.writeFileSync(".agent/.template-version", `commit: ${t.commit}\n` + (t.versao ? `versao: ${t.versao}\n` : "") +
  (t.origem ? `template: ${t.origem}\n` : "") + `data: ${new Date().toISOString().slice(0, 10)}\n`)'
```

O que o manifesto nao sabe fica de fora (o Guard 25 so da NOTE, e o `/upgrade` escreve-o no §4).

- [ ] `.agent/.template-version` criado e **commitado** (nao esta no `.gitignore` de propósito)

### 2.1 Substituicao de Placeholders (em TODOS os ficheiros do template)

Percorrer todos os `.md`, `.mdc` (regras do Cursor), **`.toml` (`.gemini/commands/`)**, `.mjs`, `LICENSE`, `.github/CODEOWNERS` e **os ficheiros de `.githooks/`** (nao tem extensao — o git exige o nome exacto do evento) e substituir:

| Placeholder | Fonte |
|-------------|-------|
| `{{PROJECT_NAME}}` | Pergunta 1 |
| `{{PROJECT_SLUG}}` | Pergunta 2 |
| `{{PROJECT_DESCRIPTION}}` | Pergunta 3 |
| `{{DOMAIN_DESCRIPTION}}` | Pergunta 4 |
| `{{FRAMEWORK}}` | Pergunta 5 |
| `{{BACKEND}}` | Pergunta 5 |
| `{{STYLING}}` | Pergunta 5 |
| `{{STATE_MANAGEMENT}}` | Pergunta 5 |
| `{{KEY_LIBRARIES}}` | Pergunta 5 |
| `{{TEST_FRAMEWORK}}` | Pergunta 5 |
| `{{STACK}}` | Combinacao da pergunta 5 (ex: "Next.js 16, Supabase, Tailwind CSS, Shadcn UI, TypeScript, Playwright") |
| `{{UI_LANGUAGE}}` | Pergunta 6 |
| `{{HOSTING}}` | Pergunta 7 |
| `{{TYPES_FILE}}` | Pergunta 8 (default: `src/lib/types.ts`) |
| `{{ENV_VARS_TEMPLATE}}` | Pergunta 11 |
| `{{TEST_ENV_VARS}}` | Pergunta 11 |
| `{{PROJECT_STRUCTURE}}` | Pergunta 12 (ou gerar automaticamente) |
| `{{DATE}}` | Data atual (YYYY-MM-DD) |
| `{{AGENT_NAME}}` | Nome do agente AI a usar |
| `{{SECURITY_EMAIL}}` | Pergunta 17 (email para disclosure de vulnerabilidades) |
| `{{SECURITY_PROTECTS}}`, `{{SECURITY_NOT_PROTECTED}}`, `{{SECURITY_OUT_OF_SCOPE}}` | Rascunho do agente a partir da stack e das respostas de privacidade, aprovado pelo utilizador (ver `SECURITY.md` no §2.7) |
| `{{DATA_BREACH_SCOPE}}` | As respostas de privacidade: trata dados pessoais ou nao (ver `SECURITY.md` no §2.7) |
| `{{COPYRIGHT_HOLDER}}` | Pergunta 18 (nome ou organizacao para LICENSE) |
| `{{YEAR}}` | Ano atual (ex: 2026) |
| `{{SPRINT_DESCRIPTION}}` | "A definir" (placeholder inicial) |
| `{{QUALITY_TIER}}` | Pergunta 19 (MVP/Polido/Elite; `N/A` se sem UI) |
| `{{GITHUB_OWNER}}` | Username/team GitHub do projeto (para `.github/CODEOWNERS`) |

### 2.2 Ficheiros a GERAR do zero

Estes ficheiros nao existem no template — devem ser criados pela AI com base nas respostas. **Vindo da Fase 0-R**, cada regra e cada pagina cita a origem no codigo (`ficheiro:linha`), para quem le a rule a poder verificar:

| Ficheiro | Base | Conteudo |
|----------|------|----------|
| `.agent/rules/business-logic.md` | Perguntas 4, 13 | Regras de negocio do dominio: formulas, limites, calculos, workflows. Estruturar em seccoes numeradas. Exemplos como `QUANDO ... ENTAO ...` (o formato abaixo), e nao como codigo. Com o nivel completo de privacidade, UMA linha-ponteiro: `Privacidade: docs/legal/privacy-inventory.md` (o inventario NAO vai aqui: este ficheiro e carregado, #495). |
| `.agent/rules/pages-architecture.md` | Perguntas 9, 10, 19 | Arquitetura de paginas: o que cada pagina faz, que dados mostra, interacoes do utilizador. Se houver paywall/roles, documentar o gating por pagina. **Incluir uma seccao "Design System / Barra de Qualidade"** com os tokens/escala concretos da UI lib escolhida (cores, espacamento, tipografia, radius/sombras) e os criterios do tier `{{QUALITY_TIER}}` (estados obrigatorios, a11y, motion, SEO se web publico). Se o projeto usa error tracking/observabilidade (ex: Sentry), notar aqui como capturar erros de UI — senao, omitir (nao assumir vendor). |

**Formato sugerido para `business-logic.md`:**

```markdown
# Business Logic ({{PROJECT_NAME}})

## 1. [Conceito de Dominio A]
- Regra X: ...
  - Exemplo: QUANDO um movimento e uma transferencia entre contas proprias ENTAO nao conta como despesa do mes
- Regra Y: ...
  - Exemplo: QUANDO um treino tem duracao 0 ENTAO nao entra na media semanal

## 2. [Conceito de Dominio B]
- Formula: `resultado = valor_a * taxa + valor_b`
  - Exemplo: QUANDO valor_a = 100, taxa = 0.1 e valor_b = 5 ENTAO resultado = 15
- Limites: min X, max Y

## 3. [Validacoes]
- Campo Z: 0-100, step 0.01; um valor fora do intervalo e corrigido para o limite mais proximo, e nao recusado
  - Exemplo: QUANDO o valor e 100.5 ENTAO fica 100

## 4. [Conceito de Dominio C]
- Regra: uma pergunta respondida certa 3 vezes seguidas sai da revisao diaria
  - Exemplo: QUANDO uma pergunta tem 3 respostas certas seguidas ENTAO sai da revisao diaria
```

**Os exemplos QUANDO/ENTAO (#391)** — uma sugestao, e nao uma obrigacao: cada regra PODE levar um ou mais, e uma
regra obvia dispensa-os. Servem para a regra se poder verificar:
- **O filtro:** se a implementacao pode mudar sem mudar o comportamento VISIVEL, nao e uma regra de negocio — e um
  detalhe de implementacao, e fica fora deste ficheiro.
- **A ponte para os testes:** cada exemplo e o primeiro candidato a um teste unitario DA REGRA (a Regra de Testes
  do `process-rules.md`): a situacao e o arranjo, o resultado e a assercao. Por isso escreve-se ao nivel da regra, e
  nao do ecra; o mesmo comportamento percorrido na UI e um teste E2E.
- **A lingua:** as palavras-chave seguem a lingua em que o projeto escreve as rules (`QUANDO`/`ENTAO`,
  `WHEN`/`THEN`).

**Formato sugerido para `pages-architecture.md`:**

```markdown
# Pages Architecture & UI UX ({{PROJECT_NAME}})

## 1. Home / Dashboard (`/`)
- Dados exibidos: ...
- Interacoes: ...
- Free vs PRO: (se aplicavel)

## 2. [Pagina B] (`/path`)
- Dados exibidos: ...
- Interacoes: ...
```

### 2.3 Adaptar o Bundle Checker

No ficheiro **`.agent/scripts/config/bundles.mjs`** — nao no verificador — descomentar e adaptar
o objeto `TARGETS` com as paginas reais do projeto (pergunta 9):

```javascript
export const TARGETS = {
  "/":          { name: "Home",       target: 160, alarm: 180 },
  "/products":  { name: "Products",   target: 160, alarm: 180 },
  "/settings":  { name: "Settings",   target: 155, alarm: 175 },
};
```

**Porque e noutro ficheiro:** `config/` e do projeto e o `/upgrade` **nunca a substitui** (so a cria se faltar); o
`check-bundle-sizes.mjs` e logica e o upgrade substitui-o. Enquanto a configuracao viveu dentro
da logica, a unica proteccao era uma lista de nomes a preservar, mantida a mao — e foi assim que
o interruptor `ALVOS_REPROVAM` (que esta no mesmo ficheiro) ficou de fora dela e a decisao de um
projeto se perdeu em silencio, com o verificador a correr e a medir bem.

**Nota:** Este script so funciona com Next.js App Router. Para outros frameworks, indicar ao utilizador que deve ser adaptado ou removido.

**`.agent/scripts/config/guards-do-projeto.mjs`** — a outra config do projeto, e pela mesma razao
(o `/upgrade` nunca a substitui). Adaptar **`PASTAS_DE_SCRIPTS`**: onde vivem os scripts DESTE
projeto, alem de `.agent/scripts` e `.claude/hooks` — o Guard 20 procura la os `.mjs` que as
instrucoes citam, e uma pasta que nao exista e ignorada. `GUARDS`, `PARES_DO_PROJETO` e
`SKIPS_DO_PROJETO` ficam vazios ate o projeto ter guards proprios; o cabecalho do ficheiro diz o
formato de cada um (#176).

**`.agent/scripts/config/sdks-de-analytics.mjs`** — a lista dos SDKs de analytics e telemetria que o
Guard 24 procura no `package.json` (#495). Acrescentar os que o projeto usa e nao estejam la (o
cabecalho diz o formato: `produto`, `pacotes`, `nomes`); tirar um que nao se aplique.

### 2.4 Configurar os Doc Guards

O `.agent/scripts/check-doc-versions.mjs` corre **sem configuracao** 34 guards numerados. O total que ele reporta como "executados" **nao e um numero fixo** e nao vale a pena decora-lo: o Guard 1 conta uma vez por rule obrigatoria, os Guards 3 e 4 saltam sem `package.json`/`BANNED`, e cada `CHECK` configurado soma um. Correr e ler o que ele diz; o que importa e o exit code e a ausencia de `WARN`. Os guards sao: orcamento de bytes das rules (por ficheiro **e** do total carregado a cada sessao), as Fronteiras copiadas nos ponteiros do Cursor/Copilot, as referencias a anti-padroes que resolvem, paridade `CLAUDE.md`≡`GEMINI.md`, versao `package.json`≡`CHANGELOG`, termos obsoletos, `.nvmrc`, paridade workflows↔wrappers (existencia **e** conteudo do ponteiro), workflows listados em `CLAUDE`/`GEMINI`/`AGENTS`/`agent-guide`, `@imports` que resolvem, sanidade do `.claude/settings.json`, a politica de servidores MCP, os ficheiros de exemplo do `.env` sem segredo real, os SDKs de analytics do `package.json` que faltam no inventario de privacidade (Guard 24), uma nota quando ao `SECURITY.md` falta uma das suas seccoes (no Guard 13; apaga-lo e decisao do projeto), o flag das 500 linhas nos ficheiros da maquinaria, o isolamento das suites (o que torna a varredura paralela segura), as citacoes de ficheiro nas instrucoes, o `.agent/context/` por estrear **enquanto este repo for o template** (num projeto derivado esses ficheiros sao o estado dele, e o guard salta com `SKIP`), o orcamento de bytes dos **workflows** e dos catalogos de definicoes (tecto unico de 12 000 para tudo o que se le), o rotulo fixo dos runners do CI do template (`ubuntu-24.04`; salta num derivado), e a marca `.agent/.template-version` no formato de `lib/marca.mjs` (Guard 25; o que o §4 do `/upgrade` corrige e so NOTE; e um workflow essencial em falta reprova), e o `reuseExistingServer` ligado em local num `playwright*.config.*` da raiz (Guard 26; a porta 3000 e o que ele nao sabe ler sao NOTE).

> **Os guards tem os seus proprios testes.** `node .agent/scripts/tests/test-guards.mjs`,
> `test-bundle-sizes.mjs` e `test-backlog.mjs` quebram cada guard de proposito e exigem que
> avise e saia `!= 0`. Correr **sempre que mexeres nos scripts** — um guard que passa quando
> devia falhar produz confianca infundada, e foi assim que dois deles ficaram sem apanhar
> nada. Correm no CI no job `guard-tests`, que nao depende de `package.json`.

Se renomeares ou acrescentares rules, adaptar tambem os arrays `REQUIRED_RULES`,
`BOOTSTRAP_RULES` e `BOOTSTRAP_GENERATED` no topo do script. **Opcionalmente**, adaptar dois arrays:

- `CHECKS` — dependencias com versoes referenciadas na documentacao:

```javascript
const CHECKS = [
  { name: "Next.js", pkg: "next", pattern: /Next\.js\s+(\d+(?:\.\d+(?:\.\d+)?)?)/g, files: [".agent/rules/core-rules.md"] },
];
```

- `BANNED` — termos/ficheiros renomeados que nao devem reaparecer nos docs vivos:

```javascript
const BANNED = [
  // { re: /nome-antigo/g, msg: "renomeado para nome-novo" },
];
```

Correr antes de commit e apos merge de PRs do Dependabot. **Corre no CI** no job `guard-tests` (que nao depende de `package.json`).

> O `.agent/scripts/check-codigo-morto.mjs` (imports que ninguem usa) tambem **nao precisa de configuracao**: le os `import` de cada `.mjs` da maquinaria e conta os usos sobre codigo, ignorando comentarios e strings. Correr antes de commit; **corre no CI** no job `guard-tests`.
>
> O `.agent/scripts/check-backlog.mjs` (valida contadores/barra de progresso e deteta IDs duplicados; `--corrigir` reescreve os contadores, #431) **nao precisa de configuracao** — funciona a partir da estrutura do `backlog.md`/`backlog-archive.md`. Correr antes de commit; **corre no CI** no job `guard-tests`.

#### Adaptar o `check-test-surface.mjs` a stack

Este verificador responde a "a superficie de teste foi enfraquecida desde a baseline?" (ver
`TP4`). Tres listas tem de reconhecer o **vocabulario do teu projeto**, senao ele mede zero e
passa — e **nenhuma vive no `check-test-surface.mjs`**, que e logica e o `/upgrade` substitui:

- as duas primeiras em **`.agent/scripts/config/superficie-de-teste.mjs`** (`TEST_GLOBS_DO_PROJETO`
  e `CONFIG_GLOBS_DO_PROJETO`) — a config do projeto, que o `/upgrade` nunca substitui;
- a terceira em **`.agent/scripts/lib/surface-patterns.mjs`** (`CONTAGENS`) — o `/upgrade`
  substitui o ficheiro mas **preserva esta lista pelo nome** (`MIGRACOES`, `upgrade-why.md`).

- **`TEST_GLOBS`** — onde vivem os testes. Cobre `tests/`, `*.test.ts`, `test_*.py` e
  `test-*.mjs`/`tests-*.mjs`. Se a tua stack nomeia de outra forma, acrescenta.
- **`CONFIG_GLOBS`** — a configuracao que **seleciona** os testes (`vitest.config.ts`,
  `pytest.ini`, ...). Congelar so os testes nao basta: estreitar o `include` do runner remove
  falhas sem tocar num teste. Os globs do template ja tem teste, e saltam (`SKIP`) se os mudares.
  Um glob teu leva o seu num `tests-surface-*.mjs`: nada o verifica, o `SKIP` e o unico aviso.
- **`CONTAGENS`** — os nomes com que o projeto declara um teste e uma assercao. Se usas um
  harness proprio (`check(`, `assertThat(`), acrescenta-o: e o que impede esvaziar uma suite
  sem deixar nenhuma marca de `skip` para tras. **Cada entrada acrescentada leva um teste** num
  `tests-surface-*.mjs` teu: a varredura de mutacao desliga-a e reprova se nada o notar.

> **Como confirmar que nao mede zero**: apaga uma suite (sem commitar) e corre
> `node .agent/scripts/check-test-surface.mjs`. Tem de dizer **`APAGADO`** e sair `!= 0`.
>
> Confirma a **mensagem**, nao so o exit code: num repo com um unico commit a baseline
> automatica (`main^`) nao existe e o verificador sai `1` a dizer `baseline ... nao resolve`,
> que e outra coisa. Nesse caso passa a baseline a mao:
> `node .agent/scripts/check-test-surface.mjs "$(git rev-list --max-parents=0 HEAD)"`.
>
> Se disser `superficie de teste intacta`, os `TEST_GLOBS` nao veem os teus testes — foi
> exatamente o que aconteceu neste template, onde os globs por omissao nao viam a forma como
> quase todas as suites daqui se chamam. E se disser
> `intacta` depois de esvaziares as **assercoes** (em vez de apagar o ficheiro), o problema
> esta nas `CONTAGENS`: mediam `expect(`/`assert(` num repo cujo vocabulario era
> `includes:`/`eq(`, logo contavam zero — e zero nao desce.

### 2.5 Adaptar core-rules.md a stack

Dependendo da stack (pergunta 5), ajustar seccoes especificas:

- **Se NAO e Next.js**: remover referencias a `next/dynamic`, `next/image`, `NEXT_PUBLIC_*`
- **Se NAO e React**: adaptar padroes de componentes e hooks
- **Se NAO usa SWR**: adaptar seccao "Data Fetching" ao state management escolhido
- **Se NAO usa Tailwind**: remover padroes mobile especificos de Tailwind

### 2.6 Adaptar workflows a stack

- **setup.md**: Adaptar env vars, scripts de build, estrutura de diretorios
- **deploy.md**: Adaptar ao hosting (Vercel vs Netlify vs Docker, etc.) e backend (migracoes)
- **review.md**: Adaptar secao de logica de negocio (placeholder -> regras reais)
- **design-review.md**: Substituir `{{QUALITY_TIER}}`; ajustar criterios a UI lib e ao tier escolhido. Se o projeto nao tem UI, o workflow fica inativo (documentar).
- **debug.md**: Adaptar secao de pitfalls comuns (placeholder -> pitfalls reais)
- **e2e-tests.md / security-tests.md**: substituir `{{TEST_FRAMEWORK}}` e adaptar os comandos concretos (instalacao de browser/runner, `test:e2e:ui`/`test:e2e:headed`, `PLAYWRIGHT_BASE_URL`, ZAP) se o framework nao for Playwright. E o `playwright.config` a partir de `src/docs/exemplos/playwright-config.md`, so num projeto com `@playwright/test` e nunca por cima de um que exista; a porta escolhe-se com o utilizador e escreve-se na constante — sem ela o config rebenta, de proposito (#675).

> **Idiomas de toolchain nao sao placeholders.** Os workflows assumem `npm`/`npx tsc`/`npm run lint|build` e Playwright como default. O sweep de placeholders da Fase 3 **nao** apanha estes — se o projeto usa pnpm/yarn/bun, nao e TypeScript, ou usa outro runner de testes, **adaptar manualmente** os comandos em todos os workflows (e no `ci.yml`). O `ci.yml` ja e resiliente (salta typecheck/lint/build/test se o tsconfig/script nao existir), mas a prosa dos workflows precisa de revisao humana.

> **Processo minimo (ver decisao de arranque na Fase 1).** Se escolheste o processo minimo, **remover agora** os workflows nao-essenciais: para cada um, apagar o ficheiro `.agent/workflows/<x>.md` + os dois wrappers `.claude/commands/<x>.md` e `.gemini/commands/<x>.toml` + a linha na tabela de `CLAUDE.md`/`GEMINI.md`/`AGENTS.md`. **Os essenciais nao se podam** (`WORKFLOWS_MINIMO`, em `lib/marca.mjs`): um pedido para apagar um deles recusa-se, com a razao — o Guard 25 reprova sem ele, e o proximo `/upgrade` repo-lo. O Guard 6/7 (`check-doc-versions.mjs`) continua a validar a paridade e as tabelas dos que ficarem. Adicionar mais tarde e trivial (ver Matriz de Propagacao em `propagation.md`).
>
> **Antes de apagar cada um**, `node .agent/scripts/check-referencias-workflow.mjs <x>` lista quem o cita: as linhas `DECIDIR` decidem-se no mesmo passo (a receita, em `src/docs/agent-guide.md` §5). **Depois de podar**, `check-referencias-workflow.mjs --em-falta` lista os que faltam; trazer um de volta tem receita em `src/docs/agent-guide.md` §5.
>
> **E actualizar as citacoes do NUMERO de workflows.** O Guard 12e compara qualquer `"N
> workflows"`/`"N comandos"` escrito em prosa com os que existem em disco. Podar parte dos workflows
> sem mexer na prosa deixa o `README.md` a citar um total que ja nao existe — e o CI
> reprova. Achar as citacoes com:
> `grep -rniE '[0-9]+ (workflows|comandos|commands)' README.md .agent/ src/docs/ *.md`

**No fim, podado ou nao:** `node .agent/scripts/grava-marca.mjs --processo` — reescreve o `processo:` da marca
(`minimo` com os 5, `completo` com todos, `a-medida` com outro conjunto). Calculado, nunca escrito a mao.

### 2.7 Customizar GitHub CI/CD e Governance

- **`.github/workflows/ci.yml`**: ajustar os comandos ao gestor de pacotes/toolchain do projeto (o template assume `npm`/`npx tsc`), descomentar o bundle size check se aplicavel (os guards `check-doc-versions` e `check-backlog` ja correm no job `guard-tests`, com ou sem `package.json`, em cada PR e push — o unico push sem eles e o do #347). Tres decisoes a tomar **com o utilizador**, e uma remocao sem perguntar:
  - **Guards por step** (`if [ -f tsconfig.json ]`, `scripts?.lint`, …): existem para o template puro nao ficar vermelho. Assim que a stack estiver fixa, **remover o guard** dos steps que o projeto usa de facto — senao um script apagado por acidente passa a "skip" silencioso em vez de falhar.
  - **`npm audit`**: vem `continue-on-error: true` (informativo). Perguntar se o projeto quer **gate duro** (remover a linha), manter informativo, ou o **meio-termo**: falhar so nas dependencias de PRODUCAO (`npm audit --omit=dev --audit-level=high`, como o step "Audit (producao)" de `src/docs/exemplos/ci-sem-maquinaria.yml`; as de dev chegam pelo Dependabot) (#501) — e refletir a escolha em `SECURITY.md` e `README.md`. A escolha nao e definitiva: voltar a informativo num passo que so audita nao reprova o `check-test-surface` (#303).
  - **Projeto com CI proprio** (Fase 0-R): nao ficam dois CIs a fazer o mesmo. O CI do projeto
    continua a correr typecheck/lint/build/test; do `ci.yml` do template ficam **so** os jobs que ele
    nao tem — `guard-tests` (os guards e os testes deles, que nao dependem do `package.json`),
    `sweep` (a varredura de mutacao, em paralelo, #308), `guard-gate` (o check `Guard Tests` que uma
    protecao exige: so verde com os dois anteriores) e `secret-scan` —, e saem os outros. Se o
    `ci.yml` colidiu (o CI do projeto ja se chama assim), esses quatro jobs entram nele. **Os nomes
    `ci.yml`, `guard-tests` e `sweep` mantem-se**: a medicao do `/upgrade` (2b) le esses dois jobs
    pelo id, o `needs:` do `guard-gate` aponta para eles, o `if:` do `sweep` le o plano do `guard-tests`
    (`needs.guard-tests.outputs.aplica`, #347), e o `/upgrade` acrescenta la os passos novos.
    O nome de check `Guard Tests` e so do `guard-gate` (o `guard-tests` chama-se `Guard Suites`). O
    `npm audit` decide-se como no bullet acima. Se o projeto nao tinha CI, o `ci.yml` do template e o CI.
  - **O trailer `Test-Surface:`** (`CONTRIBUTING.md`): mudar o `on:` do `ci.yml`, ou um passo que cite
    `.agent/scripts/`, faz o `check-test-surface` do PR do bootstrap avisar — muda o gate sem tocar
    num teste (#285). O ultimo commit que mexe no ficheiro leva `Test-Surface: <ficheiro> — <porque>`.
  - **Jobs `simulate-private`, `simulate-derived` e `simulate-upgrade`** (os simuladores, um por job desde o #460): **remover os tres**, sem perguntar. Sao so do template — os simuladores dao `SKIP` num derivado —, e deixa-los era tres jobs verdes em cada PR que nao medem nada (num repo privado, +1 min faturado por job e por PR: cada job arredonda ao minuto). O `guard-gate` nao os espera, logo nenhum `needs:` fica partido. A mesma regra que o `/upgrade` aplica (`src/docs/upgrade-why.md`).
- **`.github/workflows/codeql.yml` e `.github/codeql/`**: **remover os dois**, sem perguntar — num projeto existente, **so** o que estiver em `copiados` ou `iguais` no `.agent/adocao.json` (um `codeql.yml` que colidiu e do projeto, e fica). Sao so do template: analisam a maquinaria dele (`.agent/`, `.claude/`), nao o codigo do projeto. O CodeQL do projeto e o "Default setup" do GitHub num repo publico (ou num privado com licenca Code Security), ligado quando houver codigo da aplicacao; num privado sem licenca, nenhum — ver o `SECURITY.md` abaixo. E apagar o que os cita: no `src/docs/github-security.md`, o bullet "This template's own repository" (saiu do `SECURITY.md` no #311); no `src/docs/agent-guide.md`, a linha do `codeql.yml`; o ponto 19 do `.agent/rules/sync-docs.md` passa a acabar em "`release.yml` (Release por tag) coerente com o `/deploy` e o `src/docs/github-security.md`".
- **`.github/workflows/release.yml`** + **`.github/scripts/release-da-tag.sh`**: manter os dois (andam juntos); nada a configurar. Cada tag `vX.Y.Z` cria o seu GitHub Release. O Release e criado pelo `GITHUB_TOKEN`, logo nao dispara workflows `on: release`. Se o projeto nasceu de um `git clone` do template (e nao de "Use this template"), o utilizador apaga as tags herdadas (`git tag -l 'v*' | xargs git tag -d` — o hook nega `tag -d` ao agente; e, se ja foram publicadas, tambem no remoto: `git push origin --delete <tags>`): senao a primeira release conta as notas desde uma versao do template, e as do projeto abaixo dela nunca sao a Latest.
- **`.github/workflows/e2e.yml`**: Descomentar PR trigger se E2E deve rodar automaticamente em PRs; adicionar env vars de teste como GitHub Secrets
- **`.github/pull_request_template.md`**: Verificar que checklist reflete o processo do projeto (alinhar com `/review`)
- **`.github/ISSUE_TEMPLATE/`**: Adaptar templates se backlog tem estrutura ou campos diferentes
- **`.github/dependabot.yml`**: Ajustar schedule e labels se necessario. Num repo **privado**, substitui-lo pelo `src/docs/exemplos/dependabot-privado.yml` (mensal, `rebase-strategy: disabled`; o porque esta no cabecalho dele, #440). **Criar as labels no repo** — o Dependabot aplica labels existentes, **nao as cria**, e abre PRs sem label nenhuma se faltarem (falha silenciosa): `gh label create dependencies -c 0366d6`, `gh label create ci -c 1d76db`, `gh label create automerge -c fbca04`
- **`.github/workflows/dependabot-auto-merge.yml`**: opt-in (desligado). Liga-se descomentando a label `automerge` no ecosystem escolhido em `.github/dependabot.yml` — so o fazer se o projeto tiver branch protection em `main` com required status checks (ver cabecalho — atencao a repos privados no plano free); senao, deixar como esta ou remover
- **`.github/CODEOWNERS`**: Substituir `{{GITHUB_OWNER}}` pelo username/team real (senao o autor do template fica code-owner do projeto)
- **`README.md`**: **Substituir por completo** pelo README do projeto (nome, descricao, stack, setup, scripts). NAO deixar a capa do template ("# Agent Template") nem o badge de CI a apontar para o repo do template
- **`.editorconfig`**: Verificar que reflete coding standards do projeto (tabs vs spaces, indent size)
- **`LICENSE`**: Substituir `{{COPYRIGHT_HOLDER}}` e `{{YEAR}}`; verificar tipo de licenca (MIT por defeito)
- **`SECURITY.md`**: Substituir `{{SECURITY_EMAIL}}`; adaptar politica de disclosure se necessario (os dois prazos da divulgacao coordenada). **O modelo de seguranca (#496):** o agente escreve um rascunho das tres listas — o que protege, o que NAO protege (com franqueza: e a parte mais util), o que fica fora de ambito — a partir da stack e das respostas de privacidade, com os exemplos do comentario como ponto de partida, e o utilizador aprova-o antes de substituir os tres placeholders. **A fuga de dados pessoais:** com dados pessoais, `{{DATA_BREACH_SCOPE}}` passa a "This project processes personal data: the procedure below applies." e o procedimento fica; so como subcontratante do cliente (a 4.a pergunta da privacidade), a frase do comentario para esse caso; sem dados pessoais, "Not applicable: this project processes no personal data." e sai TUDO o que esta abaixo dela na seccao. Fora de Portugal ou do RGPD, ajustar a autoridade do passo 4. Num repo privado, com o bullet "Preferred" apagado, a frase da divulgacao coordenada ja diz "if there is one". Os titulos ficam em ingles: o Guard 13 procura-os, e da uma NOTE num derivado a que faltem. E **ligar no GitHub** as definicoes de `src/docs/github-security.md` (a tabela e os comandos `gh api`) — sao definicoes do repo, nao ficheiros, e um projeto novo **nao as herda**. Perguntar ao utilizador se o repo e **publico ou privado** (a tabela diz o que existe em cada caso). Ligam-se pela UI (`Settings > Advanced Security`), ou pelo agente com `gh api` **com aprovacao**. Num publico, o CodeQL e o **"Default setup"** (analisa o codigo do projeto) — ligar **quando houver codigo da aplicacao**: sem ele, a analise de JavaScript falha (so ha YAML fora das pastas ocultas, medido no template). Num **privado de conta pessoal, o CodeQL nao se liga**: a licenca Code Security so existe para organizacoes, e os termos proibem-no em codigo nao open source. Num privado, o reporte de vulnerabilidades e so por email (o privado nao tem o "Report a vulnerability"): apagar o bullet "Preferred" do `SECURITY.md` e reescrever o do email como "**Email** <email> — the only channel"
- **`CONTRIBUTING.md`**: Adaptar workflow, commit format e scripts de teste ao projeto. A tabela `### Types` (cabecalho `| Type |`, uma linha `` | `type` | `` por type) e lida pelo `commit-msg` e pelo CI: manter a forma, e acrescentar la um type novo (#394)
- **`CODE_OF_CONDUCT.md`**: Manter Contributor Covenant ou adaptar
- **`.nvmrc`**: definir a versao Node do projeto — e a **fonte unica** (o `ci.yml`/`e2e.yml` leem-na via `node-version-file` e o `setup.md` remete para ela, por isso nao ha versao a duplicar)

### 2.8 Ficheiros de regras/contexto adicionais e lingua

- **`.agent/rules/anti-patterns.md`**: e TEU, e chega so com o cabecalho e um exemplo comentado — apagar o exemplo, e acrescentar os teus a comecar no primeiro numero (o prefixo `AP` e teu e nao colide com os `TPn` do template). As licoes do template vivem no `anti-patterns-template.md` (abaixo), e e a esse que os ficheiros herdados citam.
- **`.agent/rules/ticket-method.md`**: adaptar duas coisas ao projeto — o **nucleo do dominio** (os sitios onde um erro destroi dados ou a confianca, nao apenas da uma resposta errada: reducer, seed, pontuacao, migracoes, precos) e a **lista de angulos** da Fase 3 (os de UI nao servem a uma CLI ou lib). Nao importar — o ponteiro obrigatorio vive em `process-rules.md`.
- **`.agent/rules/anti-patterns-template.md`**: **manter**. Sao as licoes do template, citadas por dezenas de ficheiros que vais herdar; o Guard 15 reprova se as apagares e diz quais citacoes ficaram penduradas. Os teus anti-padroes vao para `anti-patterns.md`.
- **`.agent/rules/sync-docs.md`**, **`.agent/context/backlog-archive.md`**, **`decisions-archive.md`**, **`walkthrough-archive.md`**: sem conteudo a gerar — o sweep de placeholders (2.1) trata dos titulos. Nao importar `sync-docs.md` nem os `*-archive.md` em **nenhum** dos tres pontos de entrada (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`).
- **`docs/README.md`**: criar a partir de `src/docs/exemplos/docs-README.md` — o indice da pasta dos docs do PRODUTO, com as 8 pastas (`product/`, `architecture/`, `development/`, `operations/`, `audits/`, `strategy/`, `legal/`, `reference/`) e o que vai em cada uma (#585). Os nomes das pastas ficam em ingles; as descricoes na lingua do projeto. So o indice: as pastas nascem com o primeiro doc de cada tipo. O `README.md` da raiz e outro ficheiro, e nao se toca aqui. **Se o `docs/` ja existir** (um projeto existente, Fase 0-R): nunca sobrescrever — com um `docs/README.md`, propor a fusao com o indice; se o `docs/` for a origem de um site (Docusaurus, MkDocs, GitHub Pages), perguntar antes de lhe acrescentar o indice.
- **`docs/legal/`** (so com "sim" a 1.a pergunta da Privacidade, #495): criar `docs/legal/privacy-inventory.md` a partir de `src/docs/exemplos/privacy-inventory.md` e criar `docs/legal/privacy-policy.md` a partir de `src/docs/exemplos/privacy-policy.md`, e o agente PROPOE o inventario a partir das respostas (o responsavel decide). A politica nasce como RASCUNHO, na lingua principal da UI, e uma `privacy-policy.<lingua>.md` por cada lingua a mais; nao se publica sem revisao humana, e nos casos que a regra marca, sem revisao juridica. Os campos `[...]` preenchem-se (nenhum guard os ve). Um que ja exista nunca se sobrescreve. Com "nao", nada aqui: so o nivel base.
- **`.agent/context/decisions.md`** (#494; num projeto ja derivado — depois do §2.0 —, nunca no template): duas
  entradas no topo, nesta forma fixa e procuravel (nenhum passo as le ainda: quem as vai ler e o `/upgrade`, no #624): `## <data> — Privacidade, 1.a pergunta: <sim/nao>`
  e `## <data> — Ativos que nunca entram num modelo: <lista, ou "nenhum">`. Com ativos, o mesmo passo estende o bullet
  `**Nunca**:` das Fronteiras em todas as copias (ver a §2.9: o Guard 1d e o Guard 2 comparam-nas); com "nenhum", as
  Fronteiras ficam como estao.
- **Lingua dos docs**: os docs de `.agent/` e `src/docs/` estao em PT-PT. Se a lingua da equipa/UI (pergunta 6) **nao** for PT-PT, **traduzir** rules, workflows e ficheiros de contexto para essa lingua (o codigo, variaveis e nomes de ficheiros permanecem em ingles).

### 2.9 Camada multi-agente (`.claude/` + `.gemini/` + `AGENTS.md`)

- **`AGENTS.md`**: entry point cross-tool (Cursor, Windsurf, Copilot, ChatGPT/Codex). O sweep de placeholders (2.1) preenche-o; verificar que reflete a stack e a descricao.
- **`.github/copilot-instructions.md`** e **`.cursor/rules/project.mdc`**: os ficheiros que o
  Copilot e o Cursor carregam **automaticamente** — cada tool le so o seu. Sao ponteiros para o
  `AGENTS.md` **mais uma copia inline do bloco "Fronteiras"**, porque nao esta verificado que
  esses tools sigam uma referencia em markdown; sem a copia, um deles que nao a siga ficava com
  um mapa de pastas e **zero regras**.
  > **Se adaptares as Fronteiras no `CLAUDE.md`** — e um projeto que nao seja TypeScript **tem**
  > de o fazer (`any` proibido, ~400 linhas) — **adapta as copias no mesmo passo**: o
  > `AGENTS.md`, o `.cursor/rules/project.mdc` e o `.github/copilot-instructions.md` (o **Guard
  > 1d** compara cada um com o `CLAUDE.md` e reprova se divergirem), e o `GEMINI.md` (o Guard 2
  > compara-o inteiro). E uma duplicacao **forcada** (cada tool le so o seu ficheiro), logo e
  > verificada em vez de proibida. O sweep de placeholders da 2.1 ja cobre o `{{UI_LANGUAGE}}`
  > em todas as copias; o que ele nao apanha e uma **edicao** de conteudo.
- **`.claude/commands/*.md`**: slash commands nativos do Claude Code — wrappers finos que apontam para `.agent/workflows/`. Outros agentes ignoram esta pasta.
- **`.gemini/commands/*.toml`**: os mesmos comandos para o Gemini CLI (wrappers finos com `{{args}}`). Ja incluidos no template.
- **Traducao**: se a lingua nao for PT-PT, traduzir a `description`/`prompt` dos wrappers em `.claude/commands/` **e** `.gemini/commands/` (a logica esta nos workflows — nao duplicar).
- **`.claude/agents/*.md`** (`code-reviewer`, `debugger`, `plan-auditor`): os tres sem Write/Edit; o `code-reviewer` e o `plan-auditor` com o Bash limitado aos prefixos do `tools:` (imposto por um hook), o `debugger` com Bash livre. Ajustar se o processo mudar.
- **`.claude/hooks/*.mjs`** (**so-Claude Code**): a camada que corre **antes** da ferramenta, e
  a unica que nao depende de o agente se lembrar. Os hooks: nega `commit`/`push` em branch
  protegido, afirma o estado real no arranque, diz que suite ficou em divida ao parar, lembra a
  Fase 0 quando o prompt parece uma ordem de implementacao, restringe o Bash dos subagentes ao que
  o `tools:` declara, nega um `gh`/`git` que publique um nome proibido, e reinjecta as Fronteiras
  quando a janela compacta. **So uma coisa a customizar**: os branches protegidos, em
  **`.claude/hooks/protegidos.json`** (por omissao `["main", "master", "develop"]`; uma lista
  vazia respeita-se). O `/upgrade` nao o substitui (#257). Detalhe em
  **`.agent/rules/hooks-guide.md`**; a suite negativa e `node .claude/hooks/tests/test-hooks.mjs`.
  > Fora do Claude Code (Gemini, Cursor, Copilot, Codex) **perde-se o automatismo, nao a
  > verificacao**: os mesmos criterios estao nos guards de `.agent/scripts/`, que so precisam de
  > `node`, e o CI corre-os para todos.
- **`.githooks/commit-msg`** (independente da tool): recusa atribuicao a IA, um nome da lista de
  nomes proibidos (#375) e um assunto sem o prefixo Conventional Commits da tabela `### Types` do
  `CONTRIBUTING.md` (#394). E versionado mas **nao esta ativo num clone novo** — cada programador
  liga-o uma vez com `git config core.hooksPath .githooks`. Por esta linha no `/setup` (ja la esta)
  e no README do projeto; o CI corre o mesmo hook em cada commit do PR e no titulo dele (sem a lista,
  que so existe localmente), logo vale de qualquer forma.
- **Servidores MCP**: o template **nao traz nenhum**, e isso e deliberado — um `.mcp.json`
  versionado e um convite a guardar tokens no repo. Antes de adicionar um, ler
  **`.agent/rules/mcp-policy.md`** (quando compensa, e o que nunca pode la estar); os **Guard 16** verificam-no. Adicionar um servidor MCP e "perguntar primeiro", como uma dependencia.
- **`.claude/settings.json`**: **a fronteira de seguranca real** do projeto — e o unico ficheiro
  machine-enforceable, e JSON nao aceita comentarios, por isso o racional vive aqui:
  - `deny` e avaliado **antes** de `ask` e `allow` (primeira match ganha). Cobre leitura de secrets
    (`.env*`, `*.pem`, `*.key`, `id_rsa*`, `.npmrc`, `credentials*`, `secrets/**`), escrita sobre
    `.env*` (salvo os de exemplo, abaixo), e **edicao do proprio `settings.json`** — sem esta ultima, o agente alarga as proprias
    permissoes. Mais os destrutivos irrecuperaveis (`git push --force`, `git reset --hard`, `rm -rf`).
  - `ask` cobre o que o `CLAUDE.md` declara como "Perguntar primeiro": `git commit`/`push`/`merge`,
    `gh pr merge`, `npm install`/`uninstall`. Sem isto, essas fronteiras existem so em prosa.
  - `allow` **enumera comandos exatos, nunca prefixos abertos**. Um `Bash(node .agent/scripts/*)`
    pre-aprova qualquer ficheiro nesse caminho (incluindo um que o agente acabe de escrever) e um
    `Bash(npm run lint*)` pre-aprova `npm run lint-and-deploy`. Ao adicionar um script, acrescentar
    a linha exata — nao alargar o padrao.
  - **Os ficheiros de EXEMPLO do `.env` leem-se e escrevem-se (#595)**: `.env.example`, `.env.sample`
    e `.env.template`, em qualquer pasta, sao so placeholders, e o agente mantem-nos quando uma
    variavel muda (antes, o `deny` negava-os e o utilizador editava-os a mao). **Segredo e o resto**:
    `.env`, `.env.local`, `.env.*.local`, `.env.<ambiente>`, `.envrc` — e um nome que ninguem previu.
    - **Como**: o `deny` largo (`Read(./**/.env.*)`, `Edit(./**/.env*)`, ...) fica, e LOGO A SEGUIR
      vem um `!` por nome e ferramenta (`Read(!.env.example)`, `Edit(!.env.example)`,
      `Write(!.env.example)`, e o mesmo para os outros dois). E a negacao do gitignore, documentada
      nas permissoes do Claude Code: tira o caminho as regras de caminho ANTERIORES. Falha fechada:
      um `.env.staging` ou um `.env.example.local` continuam negados. Uma lista explicita dos de
      segredo falhava aberta, e um `allow` nunca abre um `deny`.
    - **A posicao conta**: os `!` vem antes de qualquer outra regra de caminho, e nenhuma regra de
      caminho nova entra acima deles. Um `!` no fim do `deny` cortava tambem o `secrets/**`, e abria
      o `secrets/.env.example`. O Guard 11 reprova um `!` que abra um segredo, e da NOTA se os
      exemplos estiverem fechados.
    - **O Guard 23** (no `check-doc-versions.mjs`) reprova um exemplo com cara de segredo real, sem
      mostrar o valor; o que reprova e os placeholders que deixa passar estao no cabecalho de
      `.agent/scripts/guards/env-example.mjs`. A ADOCAO de um projeto que ja existia corre-o antes
      de copiar e recusa; num derivado, corre-lo antes de aplicar os `!`. "Limpo" e "sem forma
      conhecida", nao "sem segredo": o `gitleaks` do CI e a rede larga.
    - **Um nome de exemplo a mais** (`.env.dist`): o `!` no `settings.json`, pelo nome, E o
      `!.env.dist` no `.gitignore` (pelo mesmo motivo do ponto abaixo: so o versionado chega ao
      Guard 23 do CI e ao `gitleaks`). O Guard 23 varre cada nome que um `!` do `deny` abre (#630);
      um `!` que nao nomeia um ficheiro do repo — um glob (`Read(!*.example)`), uma pasta
      (`Read(!secrets/)`) ou fora do repo (`~/`, `//`) — reprova: nao se sabe o que abre.
    - **Os tres nomes versionam-se** (`.gitignore`: `!.env.example`, `!.env.sample`,
      `!.env.template`): um exemplo ignorado podia guardar valores reais e o agente lia-o; e o
      Guard 23 e o `gitleaks` do CI so verificam o que entra no repo.
  - **Limite conhecido**: as regras `Read(...)` nao alcancam ficheiros abertos por um subprocesso
    (`node`, `python`). Para bloqueio a nivel de OS, usar sandbox ou um hook `PreToolUse`.
  - Ajustar `allow` a stack do projeto. `settings.local.json` e pessoal (gitignored) — nao versionar.

---

## Fase 3 — Verificacao Final

Apos completar todas as substituicoes e geracoes, apresentar ao utilizador:

### Checklist

- [ ] Todos os `{{PLACEHOLDER}}` foram substituidos? O **Guard 13** verifica-o automaticamente
  (`node .agent/scripts/check-doc-versions.mjs`) a partir do momento em que o marcador
  `.agent/.template-version` existe (§2.0) — antes disso salta, porque no template os
  placeholders sao esperados. O sweep manual
  abaixo continua util para ver as linhas exatas, e deve devolver **zero**:

  ```bash
  git grep -nE --untracked '\{\{[A-Z_]+\}\}' -- ':!.agent/BOOTSTRAP.md' ':!README.md'
  ```

  Cobre o repo inteiro (incl. `.github/CODEOWNERS`, `.agent/scripts/`, `.claude/`, `.gemini/`). Notas:
  - `git grep --untracked` inclui os ficheiros **gerados** nesta fase (ainda sem `git add`) e exclui automaticamente o que esta em `.gitignore` — sem `node_modules/`, `dist/`, `.next/` a poluir. **Nao** trocar por `grep -r`, que os apanharia todos.
  - So casa os placeholders deste template (`{{MAIUSCULAS}}`), logo os usos legitimos de `{{ }}` ficam de fora sem filtro: as expressoes `${{ ... }}` do GitHub Actions, o `{{args}}` dos wrappers do Gemini e, num projeto existente, o `{{ user.name }}` de Vue, Jinja ou Handlebars.
  - `BOOTSTRAP.md`/`README.md` sao os catalogos de placeholders — remover a exclusao do `README.md` depois de o substituir pelo do projeto.
  - Limpo = **sem output**; o `git grep` sai com codigo `1` (nao encontrou nada). Inverter se algum dia for usado como gate de CI.
- [ ] `business-logic.md` gerado com regras do dominio?
- [ ] `pages-architecture.md` gerado com paginas e interacoes?
- [ ] `docs/README.md` criado a partir de `src/docs/exemplos/docs-README.md` (ou, com um `docs/` que ja existia, a fusao proposta)?
- [ ] As 4 perguntas da Privacidade respondidas; com "sim" a 1.a, o `docs/legal/privacy-inventory.md` e o rascunho da `docs/legal/privacy-policy.md` criados?
- [ ] As duas entradas no `.agent/context/decisions.md` (a 1.a pergunta da Privacidade e os ativos que nunca entram num modelo)?
- [ ] O modelo de seguranca do `SECURITY.md` aprovado pelo utilizador?
- [ ] `anti-patterns.md`: exemplo comentado removido, `anti-patterns-template.md` **mantido** (apagar um `TPn` exige apagar as citacoes dele — ver 2.8), e `node .agent/scripts/check-doc-versions.mjs` a sair 0?
- [ ] Docs de `.agent/` e `src/docs/` traduzidos, se a lingua nao for PT-PT?
- [ ] `TARGETS` em `.agent/scripts/config/bundles.mjs` atualizados (nao no verificador)?
- [ ] `PASTAS_DE_SCRIPTS` em `.agent/scripts/config/guards-do-projeto.mjs` com as pastas de scripts do projeto?
- [ ] `core-rules.md` adaptado a stack?
- [ ] Workflows adaptados a stack e hosting?
- [ ] `CLAUDE.md` e `GEMINI.md` com descricao do projeto?
- [ ] **As Fronteiras iguais em todas as copias** (`CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`, `.cursor/rules/project.mdc`, e o `GEMINI.md`)? O **Guard 1d** verifica as quatro primeiras e o Guard 2 o `GEMINI.md` — se adaptaste o bloco num, adapta nos outros
- [ ] **`README.md` substituido** pelo README do projeto (nao a capa do template nem o badge do repo do template)?
- [ ] **`.github/CODEOWNERS`** sem `{{GITHUB_OWNER}}` (`grep "{{" .github/CODEOWNERS` -> zero linhas)?
- [ ] `.github/workflows/ci.yml` configurado com triggers e scripts corretos?
- [ ] `.github/workflows/e2e.yml` triggers e env vars configurados?
- [ ] `.github/pull_request_template.md` reflete checklist do projeto?
- [ ] `.editorconfig` reflete coding standards?
- [ ] `LICENSE` tem copyright holder correto?
- [ ] Definicoes de seguranca do GitHub ligadas conforme o `src/docs/github-security.md` (publico vs privado)? O `codeql.yml` e a `.github/codeql/` removidos (num projeto existente, so os do template — §2.7), e o CodeQL "Default setup" ligado **so** num publico (ou num privado com licenca Code Security), e so com codigo da aplicacao?
- [ ] **Guards passam**: `check-doc-versions.mjs`, `check-backlog.mjs`, `test-guards.mjs`, `test-bundle-sizes.mjs`, `test-backlog.mjs`, `test-mutation-sweep.mjs`, `test-test-surface.mjs` e `.claude/hooks/tests/test-hooks.mjs` (todos exit 0 — apanham drift CLAUDE/GEMINI e workflows introduzido pela customizacao/traducao)
- [ ] **O `check-test-surface.mjs` ve os teus testes**: apagar uma suite (sem commitar) da `APAGADO` e exit `!= 0`? Se der `superficie intacta`, os `TEST_GLOBS_DO_PROJETO` (`config/superficie-de-teste.mjs`) nao casam com a tua stack e o gate esta a medir zero
- [ ] **`.agent/BOOTSTRAP.md` apagado** no passo do primeiro commit (abaixo) — e o ultimo passo deste guiao (#305).
- [ ] **`.agent/.template-version` gravado** com o commit do template de origem? Sem ele o
  `/upgrade` deste projeto cai no modo por deteccao, que propoe mais e acerta menos
- [ ] **Varredura de mutacao**: `node .agent/scripts/mutation-sweep.mjs` exit 0. Se adaptaste ou substituiste um `check-*.mjs`, ela diz se a suite correspondente ainda afirma algo — e reprova se o verificador novo vier sem suite nenhuma

> **Nota (app):** este template e a camada de **agente + governance** — nao traz `package.json` nem codigo. Num projeto novo, fazer o scaffold da app depois do bootstrap (num existente, o template entra antes — Fase 0-R), garantindo que o `package.json` expoe os scripts referenciados (`dev`, `build`, `lint`, `test:unit`, **`test:e2e`**, `test:security`, `test:audit`, `test:all`, `test:e2e:ui`, `test:e2e:headed`) — **os nomes sao estes**: o `e2e.yml` procura `test:e2e` e **salta em silencio** se nao o encontrar, logo um `test` simples da um job verde que nunca correu nada. **`test:all` = unit + E2E + security + audit** — fixar esta definicao, que os workflows citam. E o `check-test-surface` vigia ESTES nomes (#296): renomear um, ou trocar o runner dele, avisa — um script de teste com outro nome nao e vigiado. Ate la, o CI salta os passos da app (o passo `Projeto` do `Code Quality`) e os workflows apontam para scripts que ainda nao existem.

### Resumo de ficheiros

```
Ficheiros com placeholders substituidos:  ~30
Ficheiros gerados do zero:               3 (business-logic.md, pages-architecture.md, docs/README.md) + os 2 do docs/legal/ com "sim" a Privacidade
Ficheiros adaptados a stack:             ~10 (core-rules, setup, deploy, review, design-review, debug, ci.yml, e2e.yml, editorconfig, anti-patterns)
Ficheiros de governance customizados:    ~4 (CODEOWNERS, PR template, issue templates, dependabot)
```

### Proximo passo

Sugerir ao utilizador:

**Confirmar o marcador de origem** — criado no passo **2.0**, nao aqui. Se por alguma razao
nao existir, voltar ao 2.0 e cria-lo agora:

- [ ] `.agent/.template-version` existe, tem um `commit:` que **nao** e um commit deste
      projeto, e esta commitado

> O `/upgrade` le-o para saber o que mudou desde entao (Modo A). Sem ele cai no Modo B, que
> funciona mas propoe mais e com menos precisao. Um `commit:` apontando para o proprio
> projeto e **pior que nenhum**: o Modo A escolhe-se por o ficheiro existir, e depois o
> `git log <sha>..<branch>` no template falha com `unknown revision`.

```bash
# Verificar que nao ficou nenhum placeholder (mesmo sweep da Fase 3 — zero linhas). So os
# placeholders DESTE template (`{{MAIUSCULAS}}`): num projeto existente, `{{ user.name }}` de Vue,
# Jinja ou Handlebars e codigo da app, nao um placeholder por substituir.
git grep -nE --untracked '\{\{[A-Z_]+\}\}' -- ':!.agent/BOOTSTRAP.md' ':!README.md'

# Primeiro commit — NUM BRANCH, e nao em `main`
#
# O hook `guard-protected-branch.mjs` NEGA `git commit` em `main` (e a "Regra de Branch" do
# `process-rules.md` diz o mesmo a todos os agentes). Um bootstrap que acabasse com um
# commit em `main` era o primeiro passo do projeto a ser bloqueado pela sua propria rede —
# e, pior, o primeiro convite a desliga-la. O bootstrap e uma alteracao como as outras:
# branch, PR, CI verde, merge. E assim o dia 1 ja demonstra o fluxo que o projeto vai usar.
git switch -c chore/bootstrap
# Este guiao SAI, e e o ultimo passo dele (#305): e de uma vez, num derivado so desatualiza, o
# `ehDerivado()` usa a ausencia dele como sinal, e o `/upgrade` nunca o traz.
rm -f .agent/BOOTSTRAP.md
git add .
git commit -m "chore: bootstrap agent config for {{PROJECT_NAME}}"
```

**Projeto existente:** **nao** `git add .` — apanhava o que o projeto tem por commitar e nao e deste
trabalho. Em duas partes:
- **O que veio do template** — `copiados` e `iguais` do manifesto (os que ainda existem: o §2.7
  apaga alguns), a marca e as rules geradas: pela lista. Um aviso de caminhos **ignorados** (o
  `.gitignore` do projeto apanha, por exemplo, `.claude/`) diz-se ao utilizador: sem o
  `settings.json` e os hooks commitados, a fronteira nao viaja com o repo.
- **Ficheiros do PROJETO que o bootstrap mudou** — as `colisoes` fundidas, o CI do projeto (§2.7),
  o `package.json` (scripts renomeados), os hooks de git (Passo 4), o `LICENSE` se o utilizador
  aceitou o do template: um a um, com `git add -p` e com o utilizador. Podem ter alteracoes dele por
  commitar, e essas nao sao deste commit.

```bash
git switch -c chore/bootstrap
rm -f .agent/BOOTSTRAP.md   # este guiao sai, como no projeto novo (#305); o `existsSync` abaixo ja o salta
node -e 'const fs = require("fs"); const m = JSON.parse(fs.readFileSync(".agent/adocao.json", "utf8"));
for (const f of [...m.copiados, ...m.iguais]) if (fs.existsSync(f)) console.log(f)' | git add --pathspec-from-file=-
git add .agent/.template-version .agent/rules/business-logic.md .agent/rules/pages-architecture.md
git add -p <ficheiro>   # cada ficheiro do projeto que o bootstrap mudou
# O manifesto fica, SEM o caminho local do clone: o /upgrade le as `colisoes` dele.
node -e 'const fs = require("fs"); const f = ".agent/adocao.json"; const m = JSON.parse(fs.readFileSync(f, "utf8"));
delete m.template.caminho; m.estado = "commitado"; fs.writeFileSync(f, JSON.stringify(m, null, 2) + "\n")'
git add .agent/adocao.json
git status --short      # o que sobrar: perguntar ao utilizador, nunca assumir
git commit -m "chore: bootstrap agent config for {{PROJECT_NAME}}"
```

> O manifesto **commita-se**: o `/upgrade` precisa de saber que um `CONTRIBUTING.md` ou um `ci.yml`
> que tambem existem no template sao do PROJETO (as `colisoes`). O clone do template apaga-o o
> utilizador — o agente nao corre `rm -rf`.

> Depois: abrir o PR (`gh pr create --fill`), esperar o CI, e so entao mergear. Se este
> projeto nao vai usar PRs, dizer ao utilizador **antes** de mergear a mao — a alternativa
> nao e commitar em `main` por baixo do hook, e decidir por escrito que este repo nao tem
> branch protegido e tirar `main` de `.claude/hooks/protegidos.json` (#257).

> **No template por estrear, o Gemini imprime dois `[ERROR]` ao arrancar — e esperado.**
> O `GEMINI.md` importa `business-logic.md` e `pages-architecture.md`, que so nascem neste
> bootstrap (§2.2). Ate la, o `ImportProcessor` do Gemini CLI diz `ENOENT` nesses dois e
> carrega os restantes. **Desaparecem assim que o bootstrap correr.** Verificado com o
> `@google/gemini-cli` 0.59.0 — e sao essas mesmas linhas que provam que a sintaxe `@./`
> **e** honrada, que era uma duvida em aberto.

> **O primeiro PR demora, e e normal.** O CI corre a varredura de mutacao quando o diff toca
> `.agent/scripts/` — e o bootstrap toca, ao substituir os placeholders la dentro. Ela desliga
> **cada sitio de recusa, um a um**, e exige que a suite fique vermelha em cada um: sao
> **dezenas de minutos**. Nao esta pendurado. E a unica corrida que prova que os verificadores
> continuam a reprovar o que devem **neste** repo, e nao apenas no template. Os PRs seguintes,
> que mexem no teu codigo, nao pagam isto — a condicao so dispara para
> `.agent/scripts/`, `.claude/hooks/` e `.githooks/`.
>
> (Sem numero de minutos de proposito: ele muda a cada verificador ou teste que se acrescente,
> e um numero escrito a mao que ninguem recalcula envelhece sozinho — `TP1`.)

---

## Notas para a AI

- **Nao inventar regras de negocio** que o utilizador nao mencionou (vindo da Fase 0-R, as escritas no codigo e confirmadas por ele nao sao inventadas). Se nao ha informacao suficiente, criar seccoes com placeholders e comentarios `<!-- A preencher -->`.
- **Nao remover seccoes** dos workflows — apenas adaptar ou marcar como N/A.
- **Manter o formato** das tabelas markdown exatamente como esta no template.
- **Perguntar ao utilizador** se tem duvidas em vez de assumir.
- Este bootstrap e pensado para ser executado **uma unica vez** no inicio do projeto.
