# Metodo de Trabalho por Ticket ({{PROJECT_NAME}})

> **Nao carregado automaticamente.** O ponteiro obrigatorio vive em `process-rules.md`
> ("Metodo de Trabalho por Ticket"); este ficheiro e o detalhe, aberto ao iniciar um ticket
> `M` ou `L`. Manter aqui — e nao nas rules carregadas — para o contexto do agente ficar enxuto.
>
> Este ficheiro sao as **instrucoes**: o que fazer, em que ordem, e onde parar. O **porque** de
> cada regra, o que custa, e as medicoes que a sustentam vivem em
> **`src/docs/ticket-method-why.md`** — leitura de humano, uma vez, nao a cada ticket.

## Em uma linha

Seis fases: **explicar antes de fazer** (0) · desenvolver (1) · um loop com criterio de
**maquina** (2) · um loop com criterio de **julgamento** (3) · um **leitor independente** (4)
· relatorio (5). **Nenhuma se salta em silencio** (o que escala esta na tabela de cada fase) — e a 4 e a que mais foge, por ser a mais cara.

O criterio diz o que conta como achado; **nao** diz quando o ciclo acaba. Isso e sempre uma
decisao do utilizador (Fases 2 e 3).

**Cada passagem abre dizendo onde esta** — `Fase 3 · passagem 2 de 4 (M) · angulo: clone
fresco` — e ao mudar de fase diz-se qual fecha e qual abre. Sem isto ninguem distingue "a meio
do orcamento" de "prestes a parar e perguntar". Medido: numa sessao longa o utilizador teve de
perguntar "ainda falta muito?" — o que o metodo devia emitir sozinho.

> Depois do commit ha um quarto instrumento, que **nao e do agente e nao se numera: usar** o
> que mudou — o unico que apanha uma **decisao errada**. Porque as Fases 2-3, a Fase 4 e o
> *usar* nao se substituem: `src/docs/ticket-method-why.md`.

Das seis fases, **tres escalam** com o tamanho do ticket — a **Fase 0** (do chat ao ficheiro com
alternativas), a **Fase 3** (quantas passagens esperar) e a **Fase 4** (se corre). As outras
tres sao **binarias**: um controlo negativo, o `tsc 0` e o relatorio de 5 pontos valem igual
num `S` e num `L`, e nao ha versao reduzida deles.

---

> **Harness e loop nao sao a mesma coisa, e a ordem importa**: sem harness solido (permissoes,
> hooks, subagentes) um loop so amplifica erros mais depressa. Hooks sao **so-Claude Code**,
> por isso aqui cada verificacao vive num script universal de `.agent/scripts/` e o hook e um
> ponteiro fino. O detalhe: `src/docs/ticket-method-why.md`.

## Fase 0 — Explicar, e esperar

**Primeiro perguntar, depois explicar** (`L`, ou `M` ambiguo): correr
`.agent/workflows/grill.md` **antes** de escrever o plano — as "Decisoes fechadas" que saem
dele sao o input desta fase. Num `S` **nao corre**. (Porque: `src/docs/ticket-method-why.md`.)

Depois: o problema, os ficheiros que vao mudar, a abordagem, **as alternativas rejeitadas e
porque**, e o que conta como "pronto" em criterios testaveis. Depois **espera-se pela
aprovacao**.

| Ticket | Forma |
|--------|-------|
| `S` — mudar um numero, um texto | explicacao no chat |
| `M` | ficheiro `.agent/context/implementation_plan.md` |
| `L`, ou toca no nucleo do dominio | ficheiro, com as alternativas rejeitadas escritas |

> **Sem `.agent/.template-version`** (o repo ainda e o template): a forma e **issue**, nunca
> ficheiro — `.agent/context/*` fica por estrear e o Guard 21 reprova. Ver `process-rules.md`.

> **O nucleo do dominio** e o conjunto de sitios onde um erro nao da uma resposta errada —
> destroi dados ou a confianca na correcao. Definir na Fase 2 do bootstrap; tipicamente o
> reducer/store, o seed, a pontuacao, as migracoes, o calculo de precos.

**O plano nao e garantia.** Um plano escrito pode estar errado, e estara. Serve para o erro
ficar visivel cedo, nao para o impedir.

**Auditar o plano antes de o ler** (`L`, ou toca no nucleo do dominio): o `plan-auditor`
(subagente no Claude Code; noutro agente, sessao nova com `.claude/agents/plan-auditor.md` como
prompt) julga a **metade verificavel** — satisfaz os criterios de aceitacao?, mantem-se
no ambito?, as provas propostas provam algo?, replica algum precedente do repo? Sem Write/Edit
de proposito: **um auditor que pode editar o que audita nao e auditor.** Nao substitui a tua
leitura; poupa-te a lê-lo quando esta obviamente incompleto.

## Fase 1 — Desenvolver

Uma regra: **cada teste novo nasce com o seu controlo negativo.** Quebrar de proposito o
codigo que ele cobre e exigir que fique vermelho **na assercao certa**.

Sem isto, um teste pode nao afirmar nada — uma assercao de visibilidade sem limiar passa com um
pixel, uma de texto contra o output **inteiro** e satisfeita por outra verificacao que a mesma
mutacao disparou (`TP1`). Mais padroes reais em `src/docs/ticket-method-why.md`.

Para **verificadores** (guards, linters, scripts de CI), o controlo negativo escala para
**cobertura de mutacao**: desligar cada sitio de erro, um a um, e exigir que a suite fique
vermelha em cada um. Neste repo isso e um script — `.agent/scripts/mutation-sweep.mjs` — para
o numero ser derivado e nao contado a mao.

**O que 100% de cobertura prova, exatamente**: que cada aviso que o verificador **ja tem** e
observado por algum teste. Nada mais. Nao diz nada sobre os avisos que **nunca foram
escritos**, e e ai que vivem os defeitos piores.

> **Cobertura de mutacao e um piso, nao um teto** — o que ela prova, e o caso medido em que
> 12/12 convivia com um aviso que nem existia, estao em `src/docs/ticket-method-why.md`.

## Fase 2 — O loop que a maquina fecha

Criterio objetivo, tecto explicito de **5 tentativas**:

```
tsc 0 · lint 0 · unit + E2E + security verdes
guards de documentacao e de backlog exit 0 · bundles dentro do target
cada teste novo com o seu controlo negativo vermelho
```

**Nunca se filtra o sumario de uma corrida.** Um `tail -1` mostra `125 passed` e engole o
`1 failed`. Um `| grep` mostra a linha que procuravas e esconde o aviso que nao previas. E
cuidado com o exit code do pipe: em `zsh` o `PIPESTATUS` nao existe, logo `cmd | tail` seguido
de `$?` reporta o `tail`, nao o `cmd`.

Um loop cujo objetivo e "ficar verde" tem uma **solucao degenerada: enfraquecer o teste** (ver
`TP4`). Tres invariantes, e nenhuma e opcional:

- O veredicto assenta no **exit code** do runner, nunca numa regex sobre o output.
- A contagem de testes **nao desce** e os *skipped* **nao sobem** face a baseline.
- A superficie de teste (testes **e** configuracao do runner) nao muda durante o loop:
  `node .agent/scripts/check-test-surface.mjs`, a correr como passo — nao ha hook que a
  impeca.

**Corrigido um defeito, varrer pelo PADRAO e nao pelo ficheiro.** Tres rondas de revisao
seguidas encontraram a mesma forma: a licao e aprendida, escrita com clareza, e aplicada **num
sitio** — enquanto o irmao com a mesma forma fica, e volta a custar uma ronda. Um `grep` pelo
padrao acabado de corrigir custa cinco segundos (`-why`).

**Tres correcoes do MESMO defeito sem o fechar: parar antes das 5** e perguntar se e o desenho
(`debug.md` §4, `-why`).

Ao chegar as 5, **parar e apresentar** o que falha e o que ja se tentou — e e o mesmo
ponto de decisao da Fase 3: o agente nao decide sozinho abandonar nem insistir. O
utilizador escolhe entre mais tentativas, mudar de abordagem, ou aceitar o estado atual
com a falha **escrita no relatorio**.

## Fase 3 — O loop que o julgamento fecha

E o `/review` e, se mexeu em UI, o `/design-review`. Nao e automatizavel: _"isto e um defeito
real?"_ nao tem verificacao de maquina.

**Cada passagem declara o angulo antes de correr**, e com ele a posicao no orcamento
(`passagem 2 de 4`). Um angulo ja usado nesta alteracao nao conta como passagem — repetir a
checklist da o mesmo resultado.

Angulos (adaptar ao dominio no bootstrap; os de UI nao servem a uma CLI ou a uma lib):

| Familia | Angulos |
|---------|---------|
| Sempre | dados intercalados · estado ja gasto · olhar para o output real |
| Com UI | modo correcao · leitor de ecra · so teclado · rede lenta · telemovel deitado |
| Sem UI | clone fresco · toolchain diferente · o agente le isto a letra · acoplamento entre ficheiros |

> **O angulo mais barato, e o que mais rendeu:** **correr os comandos que a documentacao manda
> correr.** Nao reler a receita — executa-la. Tres leituras independentes nao viram o que uma
> corrida das receitas do `BOOTSTRAP.md` apanhou em minutos. Um snippet partido nao se ve a
> ler: da zero resultados, que e indistinguivel de "esta tudo bem" (`TP2`).

**Quantas esperar** (para orcamentar, nao para cumprir):

| Ticket | Passagens tipicas | Ponto de decisao |
|--------|-------------------|------------------|
| `S` — mudar um numero, um texto | 1 | 2 |
| `M` | 2-4 | 6 |
| `L`, ou toca no nucleo do dominio | **4-6** | 10 |

**O numero nao e um fim — e um ponto de decisao, e a decisao e do utilizador.** O agente
nunca declara o ciclo encerrado por si. Duas situacoes levam ao mesmo sitio: **parar e
apresentar**.

1. Uma passagem declarou um **angulo novo** e **nao encontrou nada**.
2. Chegou-se ao numero da tabela.

Em ambas, o agente apresenta e **espera**. Ficar muito abaixo do tipico nao e eficiencia: e
sinal de que os angulos declarados eram variacoes do mesmo.

**O que apresentar no ponto de decisao**, para a escolha ser informada: os achados desta ronda
com a medicao de cada um; os angulos ja usados e **sobretudo os que faltam** (e o que diz onde
ainda nao se olhou); o que fica em aberto de proposito, nomeado; e o custo gasto e o de mais
uma ronda.

**A escolha e explicita**, e o agente propoe a que recomenda mas nao a assume:

| Escolha | O que acontece |
|---------|----------------|
| aceitar assim | avanca-se para a Fase 4/5 com o que fica aberto **escrito no relatorio** |
| mais um ciclo | nova passagem, com um **angulo novo declarado** — nunca repetir a checklist |
| corrigir X por inteiro primeiro | volta-se a Fase 2 so em X, e depois reavalia-se |

> **"Nao encontrou nada" nao e "esta limpo"** — as duas faces disto foram medidas; ver
> `src/docs/ticket-method-why.md`.

## Fase 4 — O leitor independente

Um leitor **sem o raciocinio de quem escreveu**: no Claude Code o subagente `code-reviewer`;
noutro agente (Gemini, Cursor, Copilot, Codex), uma sessao nova ou outro modelo, com
`.claude/agents/code-reviewer.md` como prompt. Recebe o diff, os criterios de "pronto" da Fase
0 (que julga primeiro) e o angulo; **nao** a avaliacao do autor ("esta solido", "ja
verifiquei X") — porque: `ticket-method-why.md`.

| Ticket | Corre? |
|--------|--------|
| `S` | nao |
| `M` | se pedires |
| `L`, ou toca no nucleo do dominio | **sim** |
| `L` ou fronteira | **duas**, angulos diferentes; a 2.a sem os achados da 1.a (`-why`) |

**Nao substitui a Fase 3**: le **codigo** (logica, invariantes, ramos mortos); nao corre nem mede.

**Instrui-lo a atacar**, nao a elogiar: "assume que esta errado ate prova em contrario", cada
achado com `ficheiro:linha` e reproducao, e **CONFIRMADO** vs **PLAUSIVEL** explicito.

**Verificar cada achado** contra o ficheiro real antes de agir — leitores alucinam, e um
achado que nao se confirma custa mais do que nao o ter tido.

Se encontrar algo, volta-se a Fase 2. E a etapa mais cara: por isso escala por tamanho.

## Fase 5 — Relatorio, e so depois o commit

O relatorio diz sempre cinco coisas:

1. O que ficou feito, em **comportamento observavel**.
2. **O que divergiu do plano, e porque.**
3. Cada achado com a **medicao** que o suporta — nao "estava pequeno", mas o numero.
4. **O que cada controlo negativo fez** — incluindo os que **nao** ficaram vermelhos, que sao
   uma resposta e nao um detalhe.
5. Tickets novos, com ID.

E o Git pergunta-se **um passo por vez**: commit, depois push, depois PR, depois merge. Um
"avanca" cobre o passo em causa e **nao os seguintes**.

---

## O que o metodo nao faz

- **Nao impede erros de desenho.** Um plano pode estar errado; a implementacao revela-o.
- **Nao substitui uma medicao.** Uma hipotese nao medida e uma hipotese, mesmo quando e minha.
- **Nao sabe o que o produto e.** Isso vem de ti.
