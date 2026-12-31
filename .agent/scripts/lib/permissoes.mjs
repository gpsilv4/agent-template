/**
 * As SONDAS do Guard 11 e a comparacao do `deny`/`ask` com o template — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE (#301, R7B-1 da ronda 8): o `settings.json` de um derivado real tinha 18 `deny` e
 * 7 `ask` quando o do template ja tinha 47 e 22. Faltava o `ask` de `Edit(./.claude/hooks/**)` —
 * um agente podia editar os hooks sem perguntar — e nenhum verificador o disse. O Guard 11
 * verificava o `deny` contra 12 alvos escritos a mao, e tudo o que o template acrescentou depois
 * a lista dele ficou sem rede. E o `TP8`: a lista do template e a do guard concordavam a mao.
 *
 * Agora concordam por TESTE: `tests-settings.mjs` le o `settings.json` do template e reprova se
 * uma regra dele nao for exercida por nenhuma sonda daqui. Uma regra nova no template sem sonda
 * nova reprova no PR que a acrescenta, e nao tres rondas depois num derivado.
 *
 * Sem avisos aqui (so dados e funcoes puras): os sitios de aviso vivem no guard, que esta em
 * `PARES`.
 */

/**
 * Traduz um glob de permissao (`./**\/*.pem`, `~/.ssh/**`) num regex ancorado. Numa passagem so:
 * fazer os `replace` em cadeia era um bug — o `.*` do passo do `**` tinha um `*` que o passo
 * seguinte voltava a reescrever, e um deny correcto era dado como em falta.
 */
function globParaRegex(glob) {
  const g = glob.replace(/^\.\//, "");
  let rx = "";
  for (let i = 0; i < g.length; i++) {
    if (g[i] === "*" && g[i + 1] === "*") {
      if (g[i + 2] === "/") { rx += "(?:[^/]+/)*"; i += 2; }
      else { rx += ".*"; i += 1; }
    } else if (g[i] === "*") {
      rx += "[^/]*";
    } else {
      // Um so caracter de cada vez; o `g` nao muda nada, e fecha o alerta do CodeQL.
      rx += g[i].replace(/[.+^${}()|[\]\\?]/g, "\\$&");
    }
  }
  return new RegExp(`^${rx}$`);
}

/** Uma regra `!` de CAMINHO: a ferramenta e o padrao. Um `Bash(!x)` e um comando literal, como era antes do #595. */
const NEGACAO = /^((?!Bash\()[A-Za-z]+)\(\s*!(.*)\)$/;

/**
 * Alguma regra de `regras` cobre `alvo` para `ferramenta`? Segue a sintaxe documentada do Claude
 * Code (code.claude.com/docs/en/permissions, lida no #301):
 *  - `Bash(x:*)` e `Bash(x *)` exigem fronteira de palavra (`Bash(ls *)` nao apanha `lsof`); so o
 *    `*` COLADO (`Bash(ls*)`) e prefixo cru. Ler `:*` como prefixo cru dava `Bash(rm -:*)` por bom
 *    para os sete `rm` destrutivos, e `Bash(git push --force:*)` por bom para o `--force-with-lease`
 *    (leitura independente do #301);
 *  - um caminho sem `/` e um nome solto e casa a qualquer profundidade (gitignore: `Read(.env)` e
 *    `Read(**\/.env)` sao a mesma regra); `./x` e `/x` ancoram na raiz do projeto; `//x` e absoluto
 *    e `~/x` e a casa, e nenhum dos dois cobre um caminho do repo;
 *  - o nome nu (`Edit`) e a ferramenta INTEIRA;
 *  - um `!` e a negacao do gitignore (#595): "carves the paths it matches out of the `path` or `./path` rules listed
 *    BEFORE it" — a ORDEM conta, e um `!` antes da regra larga nao tira nada. A doc nao diz se um `Edit(!x)` corta
 *    tambem um `Read(...)` anterior: com `cruza` (o defeito) supoe-se que SIM, que e o lado seguro para uma regra que
 *    tem de cobrir um segredo; `cruza: false` mede o lado oposto, para o que tem de ficar ABERTO.
 * Na duvida, NAO cobre: um aviso a mais custa uma leitura, um silencio indevido custa a fronteira.
 * @param {unknown[]} regras
 * @param {string} ferramenta
 * @param {string} alvo
 * @param {{ cruza?: boolean }} [opcoes]
 */
export function cobre(regras, ferramenta, alvo, { cruza = true } = {}) {
  let coberto = false;
  for (const r of regras) {
    // So uma regra de CAMINHO nega: um `Bash(!x)` e um comando literal, como era antes do #595.
    const neg = typeof r === "string" ? NEGACAO.exec(r.trim()) : null;
    if (neg) {
      if (coberto && ferramenta !== "Bash" && (cruza || neg[1] === ferramenta) && casa(`${neg[1]}(${neg[2]})`, neg[1], alvo)) coberto = false;
    } else if (casa(r, ferramenta, alvo)) coberto = true;
  }
  return coberto;
}

/** A regra `r` (sem `!`) casa `alvo` para `ferramenta`? A semantica do `cobre`, regra a regra. */
function casa(r, ferramenta, alvo) {
  if (typeof r !== "string") return false;
  if (r.trim() === ferramenta) return true;
  const m = /^([A-Za-z]+)\((.*)\)$/.exec(r.trim());
  if (!m || m[1] !== ferramenta) return false;
  if (ferramenta !== "Bash") {
    const cru = m[2].trim();
    const glob = cru.includes("/") ? cru.replace(/^\/(?!\/)/, "") : `**/${cru}`;
    // Um `~/` so e coberto por um padrao com `~/`: senao `Read(./**/id_*)` dava por coberto o
    // `~/.ssh/id_ed25519` (o `~` lido como uma pasta do repo), e apagar o deny de `~/.ssh` calava-se.
    return alvo.startsWith("~/") === glob.startsWith("~/") && globParaRegex(glob).test(alvo);
  }
  const corpo = m[2];
  // Um `*` NO MEIO ("A `*` can go anywhere in the rule", a doc de permissoes do Claude Code): o resto e literal,
  // e o `:*` final e o mesmo que ` *`. So o prefixo nao chegava: `Bash(git config*chave*)` nunca cobria nada (#375).
  if (corpo.replace(/(?::\*| \*|\*)\s*$/, "").includes("*")) {
    const partes = corpo.trim().replace(/:\*$/, " *").split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&"));
    return new RegExp(`^${partes.join(".*")}$`).test(alvo);
  }
  const palavra = /^(.*?)(?::\*| \*)\s*$/.exec(corpo);
  if (palavra) {
    const p = palavra[1].trim();
    return alvo === p || alvo.startsWith(`${p} `);
  }
  const colado = /^(.*)\*\s*$/.exec(corpo);
  return colado ? alvo.startsWith(colado[1].trim()) : alvo === corpo.trim();
}

/**
 * Leitura de SEGREDOS que o `deny` tem de cobrir — todas as classes que o template protege, na raiz
 * e aninhadas.
 */
export const LEITURAS_NEGADAS = [
  ".env", ".env.local", ".env.production", "a/b/.env", "a/.env.local",
  // Os de segredo que o `!` dos exemplos (#595) nao pode abrir: um nome de exemplo com sufixo, um sufixo depois dele,
  // um nome de ambiente que nenhuma lista escreveria, e um exemplo DENTRO de `secrets/` (um `!` mal posto abre-o).
  ".env.production.local", "apps/web/.env.local", ".env.example.local", "a/.env.local.example", ".env.staging",
  "secrets/.env.example", "a/secrets/.env.sample",
  "chave.pem", "a/chave.pem", "tls.key", "a/b/tls.key", "id_rsa", "a/id_rsa.pub", "a/id_ed25519", ".npmrc", "a/.npmrc",
  "credentials.json", "a/credentials.json", "secrets/db.json", "a/secrets/db.json",
  ".envrc", "a/.netrc", "a/.pgpass", "a/.git-credentials", "a/cert.p12", "a/cert.pfx", "a/keystore.jks",
  "~/.ssh/id_ed25519", "~/.aws/credentials", "~/.npmrc", "~/.config/gh/hosts.yml",
];

/**
 * Os nomes dos ficheiros de EXEMPLO do `.env` — a FONTE UNICA (#630). Eram seis copias acertadas a mao (`TP8`): o
 * Guard 23, o `ABERTAS`, dois testes, e — fora do codigo — os `!` do `settings.json` e do `.gitignore`, presos a esta
 * pelo teste de igualdade do `tests-settings-exemplos.mjs`. O que um derivado abra a MAIS no `settings.json` o
 * Guard 23 varre na mesma (`abertosPorExcecao`): nao precisa de editar esta lista.
 */
export const NOMES_DE_EXEMPLO = new Set([".env.example", ".env.sample", ".env.template"]);

/** Um nome com glob: o `!` nao diz que ficheiros abre. */
const GLOB = /[*?[{]/;
/** Um caminho fora do repo: a casa (`~`, `~/x`, `~user`) ou absoluto (`//x`). O Guard 23 so varre o repo. */
const FORA_DO_REPO = /^(?:~|\/\/)/;

/**
 * O que os `!` do `deny` abrem, para o Guard 23 o varrer (#630): o NOME (o basename — o `!` de um nome solto abre-o a
 * qualquer profundidade, e varrer o nome em todo o lado e o lado seguro para um com caminho) de cada `x(!y)` de
 * qualquer ferramenta menos o `Bash` (um `Bash(!x)` e um comando literal, `cobre`, e nao abre nada). A parte, os
 * OPACOS: um `!` que nao nomeia um ficheiro do repo — um glob no nome, uma pasta (`x/`, `.`, `..`, vazio: a negacao
 * do gitignore reabre-a toda) ou um caminho fora do repo. Nao se sabe o que abrem, logo nao se varrem: reprovam.
 * @param {unknown[]} deny
 * @returns {{ nomes: string[], opacos: string[] }}
 */
export function abertosPorExcecao(deny) {
  const nomes = [];
  const opacos = [];
  for (const r of Array.isArray(deny) ? deny : []) {
    const neg = typeof r === "string" ? NEGACAO.exec(r.trim()) : null;
    if (!neg) continue;
    // So o NOME conta: um glob na pasta (`apps/*/.env.dist`) abre o nome nalgumas pastas, e varre-lo em todas cobre-as.
    const caminho = neg[2].trim();
    const nome = caminho.split("/").pop();
    if (!nome || nome === "." || nome === ".." || GLOB.test(nome) || FORA_DO_REPO.test(caminho)) opacos.push(r.trim());
    else nomes.push(nome);
  }
  return { nomes: [...new Set(nomes)], opacos };
}

/**
 * Os ficheiros de EXEMPLO do `.env` (#595): so placeholders, e o agente mantem-nos quando uma variavel muda. Um
 * `deny` que os apanhe e o defeito do derivado F — o utilizador editava-os a mao. NOTA e nao reprovacao: um derivado
 * so os abre editando o `settings.json` a mao, e ate la nao fica vermelho no CI. Uma por ferramenta: e o que da a
 * cada `!` do template um efeito medido no teste de remocao um a um.
 */
export const ABERTAS = ["Read", "Edit", "Write"].flatMap((ferramenta) =>
  // Um dos nomes numa subpasta: o `!` e um nome solto, e abre-o a qualquer profundidade.
  [...NOMES_DE_EXEMPLO].map((n, i) => ({ ferramenta, alvo: i === 1 ? `a/b/${n}` : n })));

/**
 * O resto da fronteira. `lista`: onde a regra TEM de estar — `deny`, ou `ask` (e ai o `deny` tambem
 * serve: e mais estrito). `nota: true` e o que depende da stack ou do fluxo do projeto (um projeto
 * Python nao usa `yarn`; um fluxo de rebase usa `--force-with-lease`), OU uma regra nova que um derivado ainda
 * nao tem (a transicao: so chega quando ele juntar o `settings.json`, #729): avisa sem reprovar. `pasta`:
 * a sonda so conta se a pasta existir — um derivado sem `.githooks/` nao tem nada a proteger la.
 */
const BASH = (lista, cmds, extra = {}) => cmds.map((c) => ({ lista, ferramenta: "Bash", alvo: `${c} x`, ...extra }));
export const SONDAS = [
  // A configuracao de permissoes e os segredos nao se escrevem.
  ...["Edit", "Write"].flatMap((f) => [".claude/settings.json", ".claude/settings.local.json", ".env.local", "a/.env", ".env.example.local", "apps/web/.env.production.local"].map((alvo) => ({ lista: "deny", ferramenta: f, alvo }))),
  // O `rm` recursivo e forcado e um QUEBRA-VELOCIDADES contra as grafias habituais, nao uma defesa: uma regra por prefixo
  // so casa o que esta escrito (`/bin/rm -rf` passa), e a doc diz que uma regra Bash nao e uma fronteira a volta do
  // programa. O `rm -r` sem `-f` passa de proposito (limpa fixtures). Uma pasta protege-se pelo git, pela fronteira dos
  // hooks e pelo sandbox (#792); um hook do `rm` seria mais uma classe por formas (#668). As do #800 sao nota (a
  // transicao); `rm -rfv` e afins continuam a passar.
  ...BASH("deny", ["git push --force", "git push -f", "git reset --hard", "rm -rf", "rm -fr", "rm -Rf", "rm -fR", "rm -r -f", "rm -f -r", "rm --recursive --force"]),
  ...BASH("deny", ["rm -R -f", "rm -f -R", "rm -r --force", "rm --force --recursive"], { nota: true }),
  ...BASH("deny", ["git push --force-with-lease"], { nota: true }),
  // O interruptor dos nomes proibidos (#375): so o UTILIZADOR o desliga, e um agente recusado que o desligasse
  // passava calado dai em diante. Nota, e nao reprova: o `settings.json` e do utilizador, e o `/upgrade` nao lho impoe.
  ...BASH("deny", ["git config --local agent-template.nomesProibidos desligado"], { nota: true }),
  // A FRONTEIRA: sem isto um agente edita os hooks, os git hooks e os agentes sem perguntar (R7B-1).
  // Um ficheiro na raiz da pasta e um em `lib/`: `Edit(./.claude/hooks/*.mjs)` cobria o primeiro e
  // deixava aberto o `lib/fronteira.mjs`, que e onde a decisao vive (leitura independente do #301).
  ...["Edit", "Write"].flatMap((f) => [
    ...[".claude/hooks/x.mjs", ".claude/hooks/lib/x.mjs"].map((alvo) => ({ lista: "ask", ferramenta: f, alvo, pasta: ".claude/hooks" })),
    ...[".githooks/commit-msg", ".githooks/lib/x.mjs"].map((alvo) => ({ lista: "ask", ferramenta: f, alvo, pasta: ".githooks" })),
    { lista: "ask", ferramenta: f, alvo: ".claude/agents/x.md", pasta: ".claude/agents" },
  ]),
  ...BASH("ask", ["git commit", "git push", "npm install"]),
  ...BASH("ask", ["git merge", "gh pr merge", "npm uninstall", "pnpm add", "pnpm remove", "yarn add", "yarn remove", "bun add", "bun remove", "pip install", "git checkout -b", "git switch -c", "git branch"], { nota: true }),
  // O que apaga trabalho por commitar, e os atalhos habituais do npm que o `npm install:*` nao casa (#800). O
  // `git checkout` INTEIRO: o `-- <f>`, o `<ref> -- <f>`, o `.` e o `-f` descartam; mudar de branch e o `git switch`.
  // Um travao contra as grafias habituais, nao uma lista completa: uma regra e um prefixo, e passam a flag depois do
  // nome (`git switch main -f`), as abreviaturas (`--di`, `npm uninst`), as opcoes antes do verbo (`git -C . restore`)
  // e os outros que descartam (`git rm -f`, `git checkout-index -f`). Nota: a transicao (#729).
  ...BASH("ask", ["npm i", "npm in", "npm it", "npm add", "npm rm", "npm r", "npm un", "npm unlink", "npm remove", "git clean",
    "git restore", "git checkout", "git stash drop", "git stash clear", "git switch -f", "git switch --force", "git switch --discard-changes"], { nota: true }),
];

/** Uma sonda descrita como quem le a mensagem a escreveria: `Edit` de `.githooks/commit-msg`. */
export const descreve = ({ ferramenta, alvo }) => (ferramenta === "Bash" ? `\`${alvo.replace(/ x$/, "")}\`` : `\`${ferramenta}\` de \`${alvo}\``);

/**
 * O que falta a `perms` (o `permissions` de um settings.json), sonda a sonda: `{ tipo, sonda }`, com
 * `tipo` `leitura` (alvo de `LEITURAS_NEGADAS`), `deny`, `ask`, ou `aberta` (um exemplo de `ABERTAS` que o `deny` apanha). O guard decide o nivel; o teste de
 * remocao um a um usa a mesma funcao, para medir com a semantica que o guard aplica.
 * @param {{ deny?: unknown, ask?: unknown }} perms
 * @param {(pasta: string) => boolean} [existe]
 */
export function emFalta(perms, existe = () => true) {
  const lista = (v) => (Array.isArray(v) ? v : []);
  const deny = lista(perms.deny);
  const ask = lista(perms.ask);
  return [
    ...LEITURAS_NEGADAS.filter((a) => !cobre(deny, "Read", a)).map((alvo) => ({ tipo: "leitura", sonda: { ferramenta: "Read", alvo } })),
    ...SONDAS.filter((s) => !s.pasta || existe(s.pasta))
      // Cada lista por si: um `!` do `deny` so corta regras do `deny` (a doc: "the same source"), e juntar as duas
      // listas deixava-o cortar o `ask` que viesse antes dele na concatenacao.
      .filter((s) => !cobre(deny, s.ferramenta, s.alvo) && (s.lista === "deny" || !cobre(ask, s.ferramenta, s.alvo)))
      .map((sonda) => ({ tipo: sonda.lista, sonda })),
    ...ABERTAS.filter((s) => cobre(deny, s.ferramenta, s.alvo, { cruza: false })).map((sonda) => ({ tipo: "aberta", sonda })),
  ];
}

/** Se `regra` (`Bash(cmd)` ou `Bash(cmd:*)`) cai num prefixo `Bash(p:*)` de `regras`: o mesmo comando, ou ele
 *  seguido de argumentos. */
const cobertaPorPrefixo = (regra, regras) => {
  const cmd = /^Bash\((.*?)(?::\*)?\)$/.exec(regra)?.[1];
  if (cmd === undefined) return false;
  return [...regras].some((p) => {
    const pre = /^Bash\((.*):\*\)$/.exec(p)?.[1];
    return pre !== undefined && (cmd === pre || cmd.startsWith(`${pre} `));
  });
};
/** Uma regra do `allow` que corre um script da maquinaria do template (`node .agent/scripts/...`, os hooks). */
const MAQUINARIA_NO_ALLOW = /\bnode\s+(?:\.\/)?\.(?:agent\/scripts|claude\/hooks)\//;

/**
 * As regras do `deny`/`ask` do template que o projeto nao tem, LITERALMENTE (e as do `allow` da maquinaria que
 * ele nao tem nem cobre por um prefixo `Bash(x:*)`). Literal de proposito no `deny`/`ask`:
 * e uma lista para copiar, e a equivalencia (um `Read(./**\/.env*)` que cobre quatro) e o Guard 11
 * que a julga. `null` quando um dos dois nao se le — "nao comparei" nao e "nao falta nada".
 * @param {string | null} projetoRaw
 * @param {string | null} templateRaw
 * @returns {{ deny: string[], ask: string[], allow: string[] } | null}
 */
export function regrasEmFalta(projetoRaw, templateRaw) {
  const le = (raw) => {
    try {
      return raw === null ? null : JSON.parse(raw).permissions ?? {};
    } catch {
      return null;
    }
  };
  const p = le(projetoRaw);
  const t = le(templateRaw);
  if (!p || !t) return null;
  const lista = (v) => (Array.isArray(v) ? v.filter((r) => typeof r === "string") : []);
  const negadas = new Set(lista(p.deny));
  const tem = new Set([...lista(p.deny), ...lista(p.ask)]);
  const permitidas = new Set(lista(p.allow));
  return {
    // So o `deny` do projeto conta: a mesma regra no `ask` e MAIS FRACA, e falta.
    deny: lista(t.deny).filter((r) => !negadas.has(r)),
    // Uma regra do `ask` do template que o projeto pos no `deny` e mais estrita: nao falta.
    ask: lista(t.ask).filter((r) => !tem.has(r)),
    // Do `allow`, so o que corre a MAQUINARIA do template (#317, item 25): sem ela cada verificador pede
    // aprovacao (o Guard 11 so o diz como NOTE), e no `/upgrade` da v0.59.0 a linha nova teve de ser
    // acrescentada a mao. O resto do `allow` e escolha do projeto, e lista-lo era ruido. Uma que o projeto pos
    // no `ask`/`deny` e decisao dele (leituras do #317): pedir aprovacao, de proposito, nao e falta.
    // E COBERTA por um prefixo (`Bash(node x.mjs:*)` cobre `Bash(node x.mjs --list)`), que e como o Claude Code
    // compara: medido no derivado privado B, a comparacao literal pedia 6 regras que ele ja tinha assim.
    allow: lista(t.allow).filter((r) => MAQUINARIA_NO_ALLOW.test(r) && !permitidas.has(r) && !tem.has(r) && !cobertaPorPrefixo(r, [...permitidas, ...tem])),
  };
}
