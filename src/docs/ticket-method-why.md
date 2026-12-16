# Porque o metodo por ticket e assim ({{PROJECT_NAME}})

> **Leitura de humano, uma vez.** As **instrucoes** — o que fazer, em que ordem, onde parar —
> estao em `.agent/rules/ticket-method.md`, que o agente reabre a cada ticket `M`/`L`. Este
> ficheiro e a **evidencia**: de onde veio cada regra, o que foi medido, e o que custa.
>
> Estao separados porque servem leitores diferentes. Um agente a comecar um ticket precisa das
> instrucoes; misturar a evidencia com elas levou o ficheiro de instrucoes aos 16 KB, relidos
> por inteiro a cada ticket. As secoes abaixo seguem a ordem das fases, para se poder ir
> direto ao _porque_ de uma regra concreta.

## De onde vem cada regra

Nenhuma foi inventada em abstracto. Cada uma veio de um erro **que aconteceu** — metade neste
repo (marcadas `T`, de template) e metade num projeto construido a partir dele (`P`), que e a
razao de estarem aqui: sao as que qualquer projeto repete.

| Erro real | Regra que ficou | |
|-----------|-----------------|-|
| Um `tail -1` mostrou `125 passed` e engoliu o `1 failed` | **Nunca filtrar** o sumario de uma corrida (Fase 2) | `P` |
| Uma assercao passava com o defeito no ecra — um `toHaveCount(0)` cumpre-se no primeiro instante em que a contagem e zero | Cada teste novo nasce com o seu **controlo negativo** (Fase 1) | `P` |
| Duas passagens de `/review` seguidas nao encontraram nada, por serem a mesma checklist | Cada passagem **declara o angulo** antes de correr (Fase 3) | `P` |
| Uma varredura reportou `39/39` medindo **3 sitios de 21**: o padrao so via `warn(`, e o verificador emitia por um wrapper `flag()` | Cobertura de mutacao **derivada por script**, nunca contada a mao (Fase 1) | `T` |
| Um check de seguranca — o que obriga a pedir autorizacao antes de `git commit`/`push` — podia ser desligado com a suite **toda verde** | O **leitor independente** da Fase 4 e obrigatorio num `L` ou no nucleo do dominio | `T` |
| Faltava um verificador **inteiro**: um placeholder esquecido no bootstrap nao avisava ninguem | **Usar** o que se construiu — nenhuma revisao encontra codigo que nao existe | `T` |
| Seis passagens minhas declararam o trabalho limpo; uma leitura independente achou tres defeitos ALTO em 16 minutos | "Validei e esta limpo" **nao e informacao** quando o validador e o autor | `T` |
| Um `npx prettier` num projeto sem prettier inflou um diff para `+225/-99` | **Nao reformatar o que o ticket nao toca** (Fase 1) | `P` |

> Num projeto derivado, **substitui estas linhas pelas tuas**. A tabela vale pelos erros que
> *tu* cometeste: sao esses que a tua equipa reconhece e por isso respeita.

---

## Fase 1 — porque a cobertura de mutacao e um piso e nao um teto

> Mediu-se as duas coisas na mesma sessao. O `check-backlog.mjs` tinha **12/12** sitios
> cobertos **e**, ao mesmo tempo, respondia `Backlog vazio — nada a validar` com exit `0` a um
> backlog com tres items cujas seccoes tinham sido renomeadas. A cobertura estava perfeita; o
> aviso que faltava nem existia para ser coberto. Foi um **angulo** da Fase 3 (acoplamento)
> que o apanhou, nao a varredura. Cobertura de mutacao e um piso, nao um teto.

### Padroes reais de assercao que nao afirma nada

As tres formas que se mediram, e que a Fase 1 existe para apanhar antes de chegarem ao repo:

| Forma | Porque passa sem afirmar |
|---|---|
| Assercao de **visibilidade sem limiar** | cumpre-se com **um pixel** visivel; o elemento pode estar praticamente fora do ecra |
| Assercao de **contagem zero** | cumpre-se no **primeiro instante** em que a contagem e zero — antes de a UI re-renderizar, nao depois |
| Assercao de **texto contra o output inteiro** | e satisfeita por **outra** verificacao que a mesma mutacao tambem disparou (ver `TP1`) |

A terceira e a que mais reincide em repos de verificadores: numa sessao apanharam-se **tres**
testes assim, todos escritos na mesma sessao em que o `TP1` estava a ser documentado. Nenhum
foi encontrado a ler — os tres sairam do **controlo negativo**, que e precisamente a regra que
a Fase 1 impoe.

## Fase 2 — porque se varre pelo padrao, e se para a terceira correcao

- **Varrer pelo padrao.** Medido: a correccao de `out === src` num ficheiro deixou a mesma linha
  noutro, **no mesmo commit**. E tres rondas de revisao seguidas encontraram a mesma forma: a
  licao aprendida, escrita com clareza, e aplicada num sitio so.
- **Tres correcoes do mesmo defeito sem o fechar: parar** (`debug.md` §4). Medido no #680:
  quatro leitores acharam regressoes em versoes sucessivas, e foram precisos tres redesenhos
  ate ao modelo que fechou. Cada correcao so mudava o sitio onde o defeito aparecia; a pergunta
  "e o desenho que esta errado?" veio tarde. O tecto de 5 tentativas mede o loop ate ficar
  verde; este mede outra coisa — o mesmo defeito a mudar de sitio.

---

## Fase 3 — porque a paragem e um ponto de decisao e nao um numero

> **Porque cada passagem diz onde esta** (`Fase 3 · passagem 2 de 4`). Medido: numa sessao longa
> o utilizador teve de perguntar "ainda falta muito?" — o que o metodo devia emitir sozinho.

> **"A ultima passagem nao encontrou nada" nao e "esta limpo".** Nesta sessao mediu-se as
> duas faces. Cinco de seis passagens renderam num ticket `L`, e declarar "rendimento
> decrescente" a quarta estava errado — a quinta encontrou tanto como a segunda, porque mudou
> de **angulo**. Mas tambem: a ronda que nao encontrou nada **nao** foi o fim — a passagem
> seguinte, de **uso** (secao anterior), achou um defeito de desenho que nenhuma das cinco
> revisoes viu. Por isso a ausencia de achados encerra a *passagem*, nunca o *ciclo*: quem
> encerra o ciclo e o utilizador, informado do que ainda nao foi olhado.

### O que apresentar no ponto de decisao, e porque cada item la esta

| Item | Porque, sem ele, a escolha nao e informada |
|---|---|
| Achados desta ronda, **com a medicao** | "estava pequeno" nao e um facto; o numero e |
| Angulos ja usados **e os que faltam** | e o unico item que diz **onde ainda nao se olhou** — sem ele, "mais uma ronda" e uma aposta |
| O que fica em aberto **de proposito** | um limite nomeado e uma decisao; omitido, e uma surpresa |
| Custo gasto e custo de mais uma ronda | e o que torna "chega" defensavel em vez de arbitrario |

O agente **propoe** a opcao que recomenda, e nao a assume. As tres escolhas — aceitar assim,
mais um ciclo com angulo novo declarado, ou corrigir X por inteiro primeiro — estao na tabela
do `ticket-method.md`.

---

## A fase que nao e do agente: usar

Depois de cada ticket, **uma passagem a usar o que mudou**. Num produto com UI, e abrir o
ecra; numa lib, e consumi-la de fora; num template, e criar um projeto a partir dele.

Isto nao e opcional nem cosmetico, e a medicao e especifica. Numa sessao real:

- **A revisao** (Fases 2-3, seis passagens) encontrou 22 defeitos — todos em codigo escrito
  minutos antes.
- **O leitor independente** (Fase 4) encontrou, em dezasseis minutos, tres defeitos ALTO que
  as seis passagens nao viram — incluindo um check de seguranca que podia ser desligado com a
  suite toda verde. A revisao falhou ai porque quem escreveu o teste **sabe o que ele queria
  dizer**.
- **Usar** encontrou o que nao existia: simular o bootstrap revelou que faltava um verificador
  inteiro (nenhuma revisao podia encontrar codigo ausente); converter o repo para CRLF revelou
  dois testes que nao afirmavam nada; e correr um gate de CI a serio revelou que ele passava
  com zero verificacoes.

Nenhum destes tres substitui os outros. O erro nao e escolher mal — e escolher so um.

---

## O que custa

Aplicado por inteiro a tudo, multiplica o tempo por ticket por **2 a 3**. E por isso que tres
fases escalam por tamanho: sem escala, o metodo e abandonado a segunda semana.

A **Fase 4** e a unica com um custo grande e mensuravel. Medido neste repo: uma passagem sobre
dois commits (33 ficheiros) consumiu **~168k tokens** e 16 minutos, e devolveu tres defeitos
ALTO que seis passagens minhas nao viram — um deles a fronteira de seguranca. E cara e vale a
pena onde a tabela da Fase 4 diz que corre; nao vale num `S`.

O resto e quase gratis em tempo de maquina: os controlos negativos correm com a suite, e a
varredura de mutacao custa minutos **uma vez** por alteracao a um verificador, nao por commit.


## Porque a Fase 0 comeca por PERGUNTAR (`/grill`)

Todo o resto do metodo tem o agente a **falar**: a Fase 0 explica e espera aprovacao, o
`plan-auditor` julga um plano ja escrito, o `/plan` estrutura o que o agente ja decidiu. Em
nenhum dos 13 pontos de aprovacao de um ticket alguem **pergunta** ao utilizador o que ele nao
disse.

Um "sim" a um plano nao significa acordo — significa que a explicacao era plausivel. A
ambiguidade de requisitos ficava por extrair ate aparecer no code review, ou depois do deploy.

Num `S` nao corre, e a razao e a mesma da escala do `/review` e do `sync-docs`: mudar um numero
nao tem ramos de decisao, e perguntar na mesma ensina a saltar o processo. Um processo mais
caro que o trabalho e abandonado ao terceiro ticket.

## Porque as Fases 2-3, a Fase 4 e o *usar* nao se substituem

Depois do commit ha algo que **nao e do agente e nao se numera: usar** o que mudou. Sao tres
instrumentos que apanham classes diferentes, e so o terceiro apanha uma **decisao errada**:

| Instrumento | Apanha |
|-------------|--------|
| As Fases 2-3 (o teu julgamento) | o que **acabaste de escrever** |
| A Fase 4 (leitor independente) | o que **nao consegues ver por teres escrito** |
| **Usar** (nao e do agente) | o que **decidiste mal** — inclui o que nunca chegou a existir |

Saltar as tres e trocar tres tipos de deteccao por um.

## Porque o prompt do leitor independente nao leva a avaliacao do autor

A Fase 4 dizia "sem o raciocinio de quem escreveu" e nao dizia **o que entra no prompt** — e por
isso foi violada sem nada o assinalar. Medido a 2026-10-07: os prompts aos `code-reviewer` de um
ticket de fronteira (S-01 do #195) e das cinco lentes de um `/audit` levavam frases do autor como
"o nucleo esta solido" e "contexto medido: ...". Um leitor que recebe a conclusao antes do diff
procura confirma-la; o valor da Fase 4 e ver o que o autor nao consegue ver **por ter escrito**,
e esse valor desaparece quando o autor lhe diz o que pensar.

A forma vem do `doubt-driven-development` do
[addyosmani/agent-skills](https://github.com/addyosmani/agent-skills): EXTRACT antes de DOUBT —
ao revisor passa so o artefacto e o contrato, nunca o CLAIM (#248). Aqui o contrato sao os
criterios de "pronto" da Fase 0, e o angulo diz-lhe por onde atacar. Vale para qualquer agente: no Claude Code e o prompt do subagente; no
Gemini, no Cursor, no Copilot ou no Codex e o que se cola na sessao nova (ou no outro modelo) que
faz de leitor. O que o autor ja verificou
nao entra: se estiver certo, o leitor chega la sozinho; se estiver errado, era isso que se queria
apanhar.

## Porque um `L` ou a fronteira levam duas leituras independentes

Medido nos quatro tickets de fronteira de 2026-10-07/08: a **segunda** leitura encontrou sempre o
que a primeira nao viu.

| Ticket | O que so a 2.a leitura apanhou |
|---|---|
| #237 (PR #252) | escrever na fronteira por `-C <dir>` e `cd`, `-vo` agrupado, e uma regressao do autor |
| #238 (PR #254) | **Critico**: `"${(e):-\$(cmd)}"` corria um comando; `\`+newline — ambos regressoes do autor |
| #240 (PR #256) | o erro de premissa "o motor nao toca nos agentes" (toca nos intactos) |
| #257 (PR #258) | a 1.a apanhou um Alto (a lista fora da fronteira); a 2.a, a extracao da migracao que perdia um branch |

Duas regras fazem a segunda valer alguma coisa. **Angulo diferente**, declarado: a mesma pergunta
feita duas vezes da a mesma resposta. **Sem os achados da primeira**: e a revisao cega do
[karpathy/llm-council](https://github.com/karpathy/llm-council), onde cada modelo avalia as
respostas dos outros sem saber de quem sao. O contrato acima tira ao leitor as conclusoes do
AUTOR; isto tira-lhe as do outro LEITOR — um leitor que sabe o que ja foi encontrado procura a
volta disso (#259).

Uma delas pode correr **noutro modelo**, se o agente o permitir (o `model:` de um subagente no
Claude Code; outra CLI noutro agente). E opcional e nao medido: aqui, o que mudou o resultado foi
o angulo, com o mesmo modelo. Num `S` ou `M`, uma leitura chega — o custo de duas passa o que elas
apanham num diff pequeno.

## Porque o metodo escala com o tamanho do ticket

A escala nao e um detalhe — e o que torna o metodo viavel. Aplicado por inteiro a tudo,
multiplica o tempo por ticket por 2 a 3. Vale onde um erro custa **confianca na correcao**;
nao vale numa mudanca de texto.

## Harness e loop: duas coisas diferentes, e a ordem importa

- **Harness** — o que o *runtime* faz por nos, deterministicamente: permissoes, hooks,
  subagentes, comandos. **O agente pode esquecer uma regra do `CLAUDE.md`; um hook nao
  esquece.** Neste template: `.claude/settings.json` (fronteira de permissoes),
  `.claude/hooks/` (nega antes de acontecer), `.claude/agents/` (leitores independentes).
- **Loop** — fechar o ciclo para o trabalho continuar: as Fases 2 e 3, e um `/loop` se a
  ferramenta o tiver.

**A ordem importa: sem harness solido, um loop so amplifica erros.** Um ciclo automatico sobre
uma regra que vive em prosa repete o esquecimento mais depressa.

> **Nota de portabilidade**: hooks sao **so-Claude Code**. Por isso, neste template, cada
> verificacao vive num script em `.agent/scripts/` — universal, corre em qualquer agente e no
> CI — e o hook e um **ponteiro fino** que a chama automaticamente. A verificacao e para todos;
> o automatismo e so-Claude. Nas outras ferramentas corre-se o script, e o CI e a rede final.

## Porque a checklist do `/review` escala por tamanho

O resto do `ticket-method` escala por `S`/`M`/`L` e a checklist do `/review` nao escalava: um
ticket `S` — definido no backlog como **< 30 min** — pagava as mesmas ~56 caixas que um `L`.

A aritmetica e o problema. A 10s por caixa sao ~10 min de checklist, mais os 28 pontos do
`sync-docs`, para 30 min de trabalho. Um processo que custa tanto como o trabalho e abandonado
ao terceiro ticket, e a partir dai **nao ha processo nenhum** — que e pior do que uma
checklist curta.

Por isso o `S` paga so as seccoes que nenhum tamanho dispensa (1, 2, 8, 9, 10, 12, 13, ~26
caixas), e as saltadas **dizem-se em voz alta** no relatorio: uma seccao saltada em silencio e
indistinguivel de uma esquecida.
