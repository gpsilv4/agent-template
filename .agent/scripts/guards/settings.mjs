/**
 * Guard 11: sanidade do .claude/settings.json — {{PROJECT_NAME}}
 *
 * Extraido do `check-doc-versions.mjs`, onde eram 266 das suas 911 linhas — 29% de um
 * ficheiro que violava a regra dos 500 que ele proprio impoe.
 *
 * O CORPO ESTA VERBATIM. A indentacao nao foi reajustada de proposito: o ficheiro mistura
 * backticks de template literals com backticks dentro de classes de regex (`/[;|&`\n]/`),
 * o que torna qualquer re-indentacao automatica insegura. Mantendo o corpo intacto, este
 * refactor e auditavel como um MOVIMENTO — o output tem de ficar byte-a-byte igual — e nao
 * como uma reescrita onde um erro se pode esconder.
 *
 * Os avisos vivem aqui, logo este ficheiro tem de estar em `PARES` (`lib/pares.mjs`):
 * sem isso a varredura passaria a cobrir 645 linhas em vez de 911 e reportaria 100% a mentir.
 */
import { ferramentasDe } from "../lib/agentes.mjs";
import { descreve, emFalta } from "../lib/permissoes.mjs";

/** @returns {number} guards executados (0 se o ficheiro nao existe) */
export function guardSettings({ read, warn, ok, note, skip, listDir, ehDerivado = () => false }) {
  let guardsRun = 0;

// --- Guard 11: sanidade do .claude/settings.json ---
// E a fronteira de seguranca do projeto e nao tinha rede nenhuma: um `allow` demasiado
// largo passava CI sem sinal. Nao substitui revisao humana — apanha as regressoes obvias.
const SETTINGS_PATH = ".claude/settings.json";
/** Onde vivem os hooks. So a RAIZ e hook: `lib/` e o que eles usam, `tests/` e o que os testa. */
const HOOKS_DIR = ".claude/hooks";
const settingsRaw = read(SETTINGS_PATH);
if (settingsRaw === null) {
  skip(`Guard 11 (${SETTINGS_PATH}) — ficheiro ausente (projeto pode nao usar Claude Code)`);
} else {
  let settings = null;
  try {
    settings = JSON.parse(settingsRaw);
  } catch (err) {
    warn(`${SETTINGS_PATH} nao e JSON valido (${err instanceof Error ? err.message : String(err)})`);
  }
  if (settings) {
    const perms = settings.permissions ?? {};
    // `flag` PRIMEIRO, e o `asList` a usa-lo. Uma versao anterior tinha o `asList` a chamar
    // `warn` direto: `issues` ficava 0 e o guard imprimia o WARN E o `ok()` final — que diz
    // "allow sem concessoes largas" — quando o `asList` devolveu `[]` e o loop de analise do
    // allow nunca correu. Era a unica frase que nao podia ser dita. O comentario abaixo ja
    // descrevia este bug para o filtro do `deny`; o `asList` e que tinha ficado atras.
    let issues = 0;
    const flag = (msg) => {
      warn(`${SETTINGS_PATH}: ${msg}`);
      issues++;
    };
    const asList = (v, name) => {
      if (v === undefined) return [];
      if (Array.isArray(v)) return v;
      flag(`\`permissions.${name}\` devia ser um array`);
      return [];
    };
    const denyRaw = asList(perms.deny, "deny");
    const allow = asList(perms.allow, "allow");
    // Filtrar DEPOIS de `flag` existir: uma versao anterior usava `warn` aqui, logo
    // `issues` ficava 0 e o guard imprimia o WARN e o OK ao mesmo tempo.
    const deny = denyRaw.filter((r) => {
      if (typeof r === "string") return true;
      flag(`entrada do \`deny\` que nao e string (${JSON.stringify(r)})`);
      return false;
    });

    // Um `allow` demasiado largo anula o deny ao lado. Casos que ja foram reais aqui:
    // `Bash(npm run lint*)` cobria `npm run lint-and-deploy`; `Bash(node .agent/scripts/*)`
    // cobria qualquer ficheiro nesse caminho; `Bash(*)` e `Bash(rm -rf *)` abriam tudo; e
    // `Bash` sem parenteses e a concessao maxima possivel.
    // A propriedade que interessa nao e a FORMA da regra — e se o argumento fica
    // constrangido. Uma versao anterior testava a forma e por isso aprovava
    // `Bash(/bin/sh:*)` (prefixo derrota o `^`), `Bash(npm:*)` (npm exec e arbitrario),
    // `Bash ` (sem trim), `Grep`/`NotebookEdit`/`mcp__*` (fora da lista hardcoded), e
    // ao mesmo tempo marcava como perigosa a concessao estreita e legitima
    // `Bash(node .agent/scripts/x.mjs:*)`.
    // O que interessa e se o argumento fica constrangido. Formas que versoes anteriores
    // aprovaram, cada uma por uma razao diferente:
    //   `Bash(sh:*)`            -> apanhado
    //   `Bash(/bin/sh:*)`       -> prefixo derrotava um `^` ancorado
    //   `Bash(env -i sh:*)`     -> remover o wrapper deixava a FLAG como head
    //   `Bash(BASH -c:*)`       -> comparacao case-sensitive
    //   `Bash(git log; sh:*)`   -> metacaracteres de shell nunca eram olhados
    //   `Read(~/**)`            -> so padroes feitos de `*` e `/` eram vistos
    //   `WebFetch(*)`           -> so os nomes NUS eram cobertos
    const WRAPPERS = new Set(["env", "command", "nohup", "nice", "time", "sudo", "doas", "xargs", "exec", "setsid", "stdbuf"]);
    // Familia de interpretadores por PADRAO, nao por nome exacto: uma lista fechada
    // deixava passar `pwsh`, `python3.12`, `ruby2.7`, `tclsh`, `bash5`.
    const INTERP = /^(sh|bash|zsh|fish|dash|csh|ksh|tcsh|pwsh|powershell|node|deno|bun|python|ruby|perl|php|lua|tclsh|osascript|expect|rscript|gcc|clang)[\d.]*$/i;
    // Subcomandos que reabrem execucao arbitraria apesar de o 2o token ser "fixo".
    const REABRE = new Set([
      "npm exec", "npm x", "npx", "pnpm exec", "pnpm dlx", "yarn dlx", "bun x", "bunx",
      "deno run", "deno eval", "pip install", "uv run", "uvx", "git commit", "git -c",
      "gh api", "make -f", "docker run", "kubectl exec",
    ]);
    const RISKY = new Set([
      "sh", "bash", "zsh", "fish", "dash", "csh", "ksh", "tcsh",
      "node", "deno", "bun", "python", "python3", "ruby", "perl", "php", "osascript", "lua",
      "eval", "npm", "npx", "pnpm", "yarn", "make", "git", "find", "awk", "sed", "xargs",
      "rm", "mv", "dd", "chmod", "chown", "curl", "wget", "nc", "ncat", "ssh", "scp",
      "docker", "kubectl", "security", "defaults", "launchctl", "systemctl", "sudo", "doas",
    ]);
    // `;` `&&` `||` `|` backtick `$(` `>` `<` `\n` — encadeiam um segundo comando.
    const SHELL_META = /[;|&`\n]|\$\(|>|</;
    // Comandos que, mesmo com argumentos fixos, nao devem ser pre-aprovados.
    const DESTRUCTIVE = new Set(["rm", "dd", "mv", "chmod", "chown", "mkfs", "shutdown", "reboot", "killall"]);
    const baseName = (tok) => tok.split("/").pop().toLowerCase();

    for (const raw of allow) {
      if (typeof raw !== "string") {
        flag(`entrada do \`allow\` que nao e string (${JSON.stringify(raw)}) — ignorada em silencio pelo motor`);
        continue;
      }
      const rule = raw.trim();

      // Nome de ferramenta sem `(...)`: concede a ferramenta INTEIRA.
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(rule)) {
        flag(`\`${rule}\` sem \`(...)\` concede a ferramenta INTEIRA — enumerar os comandos/caminhos exatos`);
        continue;
      }

      const parsed = /^([A-Za-z_][A-Za-z0-9_]*)\((.*)\)$/.exec(rule);
      if (!parsed) {
        flag(`\`${rule}\` nao tem a forma \`Ferramenta(padrao)\` — o motor pode ignora-la`);
        continue;
      }
      const [, tool, bodyRaw] = parsed;
      const body = bodyRaw.trim();

      if (tool === "Bash") {
        if (SHELL_META.test(body)) {
          flag(`\`${rule}\` contem metacaracteres de shell — encadeia um segundo comando`);
          continue;
        }
        const suffix = /^(.*[^*]):\*$/.exec(body);
        if (body.includes("*") && !suffix) {
          flag(`\`${rule}\` tem wildcard sem delimitador — enumerar os comandos exatos`);
          continue;
        }
        // Procurar um comando perigoso em QUALQUER posicao do prefixo fixo, nao so na
        // primeira. Descartar apenas o head nao bastava: em `sudo -u root sh:*` o loop
        // consumia `sudo` e `-u`, e o head passava a ser `root` — o argumento do wrapper.
        const fixed = suffix ? suffix[1] : body;
        const tokens = fixed.split(/\s+/).filter(Boolean);
        // Caminho fora do projeto em QUALQUER token, seja o comando fixo ou com `:*`.
        // Allowlist INVERTIDA em vez de lista de prefixos suspeitos: a versao anterior
        // enumerava `/etc`, `/Users`, `/home`, `/root`, `/var`, `/private` e deixava passar
        // `/opt`, `/tmp`, `/usr`, `/Volumes`, `/Library`. Agora qualquer caminho absoluto e
        // "fora do projeto" — nenhum caminho absoluto tem razao de estar num `allow`.
        const foraDoProjeto = tokens.find(
          (t) => t.startsWith("~") || /^\//.test(t) || /(^|\/)\.\.(\/|$)/.test(t)
        );
        if (foraDoProjeto) {
          // Um comando destrutivo merece a mensagem destrutiva, nao a generica: ao passar
          // `foraDoProjeto` a apanhar QUALQUER caminho absoluto, `rm -rf /tmp/x` deixou de
          // chegar ao check especifico e a mensagem util ficou mascarada pela vaga.
          if (DESTRUCTIVE.has(baseName(tokens[0] ?? ""))) {
            flag(`\`${rule}\` pre-aprova \`${baseName(tokens[0])}\` — shell interactiva ou comando destrutivo (e \`${foraDoProjeto}\` esta fora do projeto)`);
          } else {
            flag(`\`${rule}\` referencia \`${foraDoProjeto}\`, fora do projeto`);
          }
          continue;
        }
        // Subcomando que reabre execucao: `npm:*` era marcado porque "npm exec e
        // arbitrario", mas `npm exec:*` — que concede exactamente isso — passava.
        const doisPrimeiros = tokens.slice(0, 2).map(baseName).join(" ");
        if (suffix && (REABRE.has(doisPrimeiros) || REABRE.has(baseName(tokens[0] ?? "")))) {
          flag(`\`${rule}\` pre-aprova \`${doisPrimeiros}\`, que reabre execucao arbitraria`);
          continue;
        }
        // Um INTERPRETADOR em qualquer posicao e o caso mais grave: so e aceitavel com um
        // alvo fixo que nao seja ele proprio um interpretador. Tratar wrappers como
        // "comando perigoso com alvo fixo" era um buraco: em `env sh:*` o `env` ficava
        // como head e o `sh` passava por alvo — concedendo shell arbitraria.
        const interpAt = tokens.findIndex((t) => INTERP.test(baseName(t)));
        if (interpAt !== -1) {
          const alvo = tokens[interpAt + 1];
          const alvoOk = alvo && !alvo.startsWith("-") && !alvo.includes("*") && !INTERP.test(baseName(alvo));
          if (!alvoOk) {
            flag(`\`${rule}\` deixa \`${baseName(tokens[interpAt])}\` receber argumentos livres — equivale a execucao arbitraria`);
            continue;
          }
        }
        const isRisky = (t) => RISKY.has(baseName(t)) || WRAPPERS.has(baseName(t));
        const riskyAt = tokens.findIndex(isRisky);
        const head = riskyAt === -1 ? "" : baseName(tokens[riskyAt]);
        const next = riskyAt === -1 ? undefined : tokens[riskyAt + 1];
        if (!suffix) {
          // Comando FIXO: nao ha argumentos livres, logo `npx tsc --noEmit` e seguro.
          // So interessam dois casos: um interpretador sozinho (shell interactiva) ou
          // um comando destrutivo pre-aprovado.
          if (riskyAt !== -1 && (next === undefined || DESTRUCTIVE.has(head))) {
            flag(`\`${rule}\` pre-aprova \`${head}\` — shell interactiva ou comando destrutivo`);
          }
          continue;
        }
        if (riskyAt !== -1) {
          // Com `:*` ha argumentos livres: so aceitavel se o comando perigoso vier
          // seguido de um alvo FIXO (`node caminho/script.mjs:*`, `npm run lint:*`).
          const alvoFixo = next && !next.startsWith("-") && !next.includes("*");
          if (!alvoFixo) {
            flag(`\`${rule}\` deixa \`${head}\` receber argumentos livres — equivale a execucao arbitraria`);
            continue;
          }
        }
        if (tokens.length === 1) {
          // Um so token e desconhecido: largo mas nao necessariamente perigoso
          // (`ls:*`, `cat:*`). NOTE, nao WARN — nao trava o gate. Interpretadores e
          // wrappers ja foram marcados acima; despromove-los a NOTE foi uma regressao.
          note(`${SETTINGS_PATH}: \`${rule}\` pre-aprova quaisquer argumentos de \`${baseName(tokens[0])}\` — considerar fixar mais`);
        }
        continue;
      }

      if (["Read", "Edit", "Write", "Glob", "Grep", "NotebookEdit", "MultiEdit", "NotebookRead"].includes(tool)) {
        const pat = body.replace(/^\.\//, "");
        if (pat.startsWith("~") || pat.startsWith("/") || pat.split("/").includes("..")) {
          flag(`\`${rule}\` sai do projeto (\`~\`, caminho absoluto ou \`..\`) — restringir ao repo`);
        } else if (/^[*/]+$/.test(pat)) {
          flag(`\`${rule}\` abrange o repo inteiro — restringir a um subcaminho`);
        }
        continue;
      }

      // Qualquer outra ferramenta (WebFetch, Task, mcp__*): um padrao de puro wildcard
      // e concessao total.
      if (/^[*/]*\*[*/]*$/.test(body)) {
        flag(`\`${rule}\` concede \`${tool}\` sem restricao — enumerar os alvos permitidos`);
      }
    }

    // A cobertura do `deny` e do `ask`, sonda a sonda (`lib/permissoes.mjs`, #301). Era so o `.env*`
    // e afins no `deny`, e commit/push/npm install no `ask`: um derivado ficou sem o `ask` dos hooks —
    // um agente podia edita-los sem perguntar — e sem metade do `deny`, e nada o disse. Um superset
    // estrito (`Read(./**/.env*)`) cobre; uma sonda de `ask` aceita o `deny` (e mais estrito), uma de
    // `deny` nao aceita o `ask`. As da fronteira so contam com a pasta no disco.
    const ask = asList(perms.ask, "ask");
    const fechadas = [];
    for (const { tipo, sonda } of emFalta({ deny, ask }, (pasta) => listDir(pasta, "") !== null)) {
      if (tipo === "aberta") fechadas.push(descreve(sonda));
      else if (tipo === "leitura") flag(`nenhuma regra \`deny\` cobre a leitura de \`${sonda.alvo}\` (nota: o tradutor de glob nao expande braces \`{a,b}\`)`);
      else if (tipo === "deny" && sonda.nota) note(`${SETTINGS_PATH}: ${descreve(sonda)} nao esta em \`deny\` — o template nega-o; se o fluxo do projeto o usa, fica a decisao escrita`);
      else if (tipo === "deny") flag(`${descreve(sonda)} nao esta em \`deny\` — o template nega-o, e nada neste settings.json o trava`);
      else if (sonda.nota) note(`${SETTINGS_PATH}: ${descreve(sonda)} nao esta em \`ask\` nem em \`deny\` — o template pergunta antes; se a stack o usa, acrescentar`);
      else flag(`${descreve(sonda)} nao esta em \`ask\` nem em \`deny\` — o template pergunta antes`);
    }
    // Os exemplos do `.env` que o `deny` ainda apanha (#595): NOTA, uma so — um derivado abre-os editando o
    // `settings.json` a mao, e ate la nao fica vermelho. Onde inserir cada `!` esta no BOOTSTRAP §2.9.
    if (fechadas.length) {
      note(`${SETTINGS_PATH}: o \`deny\` apanha os ficheiros de EXEMPLO do \`.env\` (${fechadas.join(", ")}) — o agente nao os mantem; ` +
        "o template abre-os com um `!` logo a seguir as regras do `.env` (BOOTSTRAP §2.9), depois de o Guard 23 os dar limpos");
    }

    // Um `allow` que caia dentro de um prefixo negado ou perguntado e contradicao
    // silenciosa: o repo tem `git commit` em `ask`, e `Bash(git commit -m:*)` no allow
    // passava sem sinal.
    const prefixOf = (r) => /^Bash\((.*?):?\*?\)$/.exec(r)?.[1]?.trim() ?? null;
    // Com fronteira de palavra, como o `cobre` (#800): `Bash(npm i:*)` no ask nao contem `npm init` no allow. So o
    // `*` COLADO (`Bash(ls*)`) e prefixo cru.
    const dentro = (pa, po, other) => pa === po || pa.startsWith(/[^\s:]\*\)$/.test(other) ? po : `${po} `);
    for (const a of allow) {
      if (typeof a !== "string") continue;
      const pa = prefixOf(a);
      if (!pa) continue;
      for (const [lista, nome] of [[deny, "deny"], [ask, "ask"]]) {
        for (const other of lista) {
          if (typeof other !== "string") continue;
          const po = prefixOf(other);
          if (po && dentro(pa, po, other)) {
            flag(`\`${a}\` no allow cai dentro de \`${other}\` no ${nome} — contradicao`);
          }
        }
      }
    }

    // `bypassPermissions` anula tudo o que esta acima.
    const mode = perms.defaultMode;
    if (mode && !["default", "acceptEdits", "plan"].includes(mode)) {
      flag(`\`defaultMode: "${mode}"\` desliga a fronteira de permissoes deste ficheiro`);
    }

    // --- Todo o hook em disco esta REGISTADO, e todo o registo aponta para algo que existe ---
    //
    // PORQUE EXISTE: um hook que ninguem liga e indistinguivel, para toda a maquinaria, de um
    // hook a funcionar. A varredura de mutacao chega a certifica-lo — `1/1 sitios, cada aviso
    // fica vermelho` — sobre um ficheiro que nenhuma sessao executa. E o `TP2` um nivel acima:
    // nao "zero resultados lido como zero problemas", mas **cobertura medida lida como
    // proteccao existente**. Medido num consumidor real: o `prompt-fase0.mjs` esteve TRES
    // rondas por ligar, e nada no ecra o denunciou.
    //
    // AQUI e nao num guard proprio: este guard e a "sanidade do settings.json", e "todo o hook
    // esta registado" e precisamente isso. Um ficheiro novo exigia entrada em `PARES`, suite
    // propria e uma linha no `scripts-guide.md` — que esta a 51 bytes do tecto.
    //
    // ANTES do `ok()` final, e nao depois. A primeira versao vinha a seguir, e o `issues++` do
    // `flag` chegava tarde: saia um `OK  settings.json (...)` seguido de um `WARN settings.json`
    // — uma linha verde e uma vermelha sobre o mesmo ficheiro. Este ficheiro ja tem essa licao
    // escrita mais acima ("o guard imprimia o WARN E o `ok()` final ... a unica frase que nao
    // podia ser dita"), e eu reintroduzi-a por ordem de instrucoes. Apanhado na passagem de
    // julgamento, antes do commit.
    /** Quantos hooks foram VERIFICADOS. `null` = a camada nao existe, e entao o `ok()` final
     *  nao pode prometer nada sobre eles. */
    let hooksVistos = null;
    const hooksNoDisco = listDir(HOOKS_DIR, ".mjs");
    if (hooksNoDisco === null) {
      // Um derivado pode ter removido a camada so-Claude. "Nao encontrei" tem de o DIZER.
      skip(`Guard 11b (hooks registados) — ${HOOKS_DIR} nao existe`);
    } else {
      // `listDir` nao desce a `lib/` nem a `tests/`, que nao sao hooks — sao o que eles usam e
      // o que os testa.
      const registado = JSON.stringify(settings.hooks ?? {});
      for (const nome of hooksNoDisco) {
        const ficheiro = `${nome}.mjs`;
        // `hooks/<nome>` e nao o nome nu: uma mencao numa string qualquer, ou um
        // `.claude/hooks/antigos/<nome>.mjs`, nao sao registo. E nao o comando exacto: ele traz
        // `$CLAUDE_PROJECT_DIR` e aspas, e exigir a forma acusava quem invoca de outra maneira.
        if (registado.includes(`hooks/${ficheiro}`)) continue;
        // A VALVULA, com a razao por escrito — o mesmo desenho do `TETOS` do Guard 17, que nao
        // aceita uma isencao mas sim uma isencao justificada. Uma valvula sem custo vira o
        // caminho facil: escreve-se a marca e o guard cala-se.
        const razao = /@opt-in:[ \t]*(\S.*)$/m.exec(read(`${HOOKS_DIR}/${ficheiro}`) ?? "")?.[1]?.trim();
        if (razao) {
          note(`${ficheiro} nao esta registado, e declara-se opt-in: ${razao}`);
          continue;
        }
        flag(
          `${HOOKS_DIR}/${ficheiro} existe mas NAO esta na chave \`hooks\` do ${SETTINGS_PATH} — ` +
            `nunca dispara, e e indistinguivel de um hook a funcionar. Registar, apagar, ou ` +
            `declarar \`@opt-in: <razao>\` no cabecalho`
        );
      }
      // A DIRECCAO INVERSA, que e a mesma subtraccao ao contrario: um comando a apontar para um
      // ficheiro que ja nao existe falha em silencio a cada evento.
      for (const m of registado.matchAll(/hooks\/([\w-]+\.mjs)/g)) {
        if (!hooksNoDisco.includes(m[1].replace(/\.mjs$/, ""))) {
          flag(`a chave \`hooks\` do ${SETTINGS_PATH} invoca \`${m[1]}\`, que nao existe em ${HOOKS_DIR} — hook morto`);
        } else if (!(read(`${HOOKS_DIR}/${m[1]}`) ?? "x").trim()) {
          // #589: ligado e VAZIO (uma copia por redireccionamento do `$TPL` com o clone apagado deixou seis). Um hook
          // vazio sai `0`, e no Claude Code so o `2` bloqueia: a fronteira dele esta desligada, e nada o diz.
          flag(`a chave \`hooks\` do ${SETTINGS_PATH} invoca \`${m[1]}\`, que esta VAZIO em ${HOOKS_DIR} — sai 0 e nao bloqueia nada (#589)`);
        }
      }
      hooksVistos = hooksNoDisco.length;
    }

    // O que FALTA no `allow` (#193). O guard so via o que estava a MAIS: sete scripts que o CI corre,
    // e que as regras mandam correr, pediam aprovacao a cada uso — o `simulate-upgrade` entre eles,
    // passo obrigatorio antes de cada push. Um script novo no `ci.yml` sem entrada no `allow` avisa.
    // Casa a entrada exacta, ou um prefixo `Bash(<comando>:*)`; as linhas comentadas nao correm.
    // Reprova no TEMPLATE, onde o `ci.yml` e o `allow` sao do mesmo dono. Num DERIVADO e nota: o
    // `ci.yml` dele e outro, e um script pode estar fora do `allow` de proposito (no `ask`) — um
    // vermelho que so se resolve editando o `settings.json` a mao ensina a ignorar o guard.
    const ci = read(".github/workflows/ci.yml");
    if (ci !== null) {
      const exactos = new Set(allow.filter((a) => typeof a === "string"));
      const prefixos = [...exactos].map((a) => /^Bash\((.*):\*\)$/.exec(a)?.[1]).filter(Boolean);
      const executavel = ci.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
      const corridos = new Set([...executavel.matchAll(/node \.agent\/scripts\/[^\s"'`;&|]+(?: --?[a-z][\w=-]*)*/g)].map((m) => m[0]));
      for (const c of corridos) {
        if (!exactos.has(`Bash(${c})`) && !prefixos.some((p) => c.startsWith(p))) {
          const msg = `o \`ci.yml\` corre \`${c}\`, que nao esta no \`allow\` — pede aprovacao a cada uso (#193)`;
          if (ehDerivado()) note(`${SETTINGS_PATH}: ${msg}`);
          else flag(msg);
        }
      }
    }

    // E o `tools:` dos agentes (S-05 do #195) — como NOTA, nunca vermelho: omiti-lo e legitimo (o
    // agente herda todas as ferramentas), e uma lista fixa de nomes de um produto externo envelhece. O
    // Claude Code so o respeita em parte; o Bash declarado e imposto pelo hook `guard-subagent-bash`.
    // A leitura e a MESMA que a desse hook (`lib/agentes.mjs`, #238): eram dois parsers a divergir.
    const AGENTS_DIR = ".claude/agents";
    const FERRAMENTAS = new Set([
      "Read", "Grep", "Glob", "LS", "Bash", "BashOutput", "KillShell", "Edit", "MultiEdit", "Write",
      "NotebookRead", "NotebookEdit", "WebFetch", "WebSearch", "Agent", "Task", "TodoWrite", "TodoRead",
      "Skill", "SlashCommand", "ExitPlanMode",
    ]);
    for (const nome of listDir(AGENTS_DIR, ".md") ?? []) {
      const itens = ferramentasDe(read(`${AGENTS_DIR}/${nome}.md`));
      if (itens === null) {
        note(`${AGENTS_DIR}/${nome}.md nao declara \`tools:\` no cabecalho — herda todas as ferramentas (#195)`);
        continue;
      }
      if (itens.length === 0) {
        note(`${AGENTS_DIR}/${nome}.md tem \`tools:\` vazio — e o mesmo que nao o ter: herda todas as ferramentas (#238)`);
        continue;
      }
      for (const t of itens) {
        const ferramenta = t.trim().replace(/\(.*\)$/, "");
        if (ferramenta && !FERRAMENTAS.has(ferramenta) && !ferramenta.startsWith("mcp__")) {
          note(`${AGENTS_DIR}/${nome}.md declara \`${t.trim()}\` em \`tools:\`, que nao e uma ferramenta que este guard conheca (#195)`);
        }
      }
    }

    // O VEREDICTO do guard, depois de TUDO o que ele mede. A frase nomeia as duas coisas
    // verificadas; quando a camada so-Claude nao existe, nao promete nada sobre hooks.
    if (issues === 0) {
      ok(
        `${SETTINGS_PATH} (deny de secrets cobre os .env de segredo, allow sem concessoes largas` +
          `${hooksVistos === null ? "" : `, ${hooksVistos} hook(s) em disco e todos ligados`})`
      );
    }
  }
  guardsRun++;
}

  return guardsRun;
}
