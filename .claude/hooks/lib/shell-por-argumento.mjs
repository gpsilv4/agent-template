/**
 * O que o `sg`, o `flock`, o `script` e o `watch` correm numa SHELL (#607, PR 1b) — {{PROJECT_NAME}}
 *
 * Os quatro da lista `SHELL_POR_ARGUMENTO` (`fronteira-dados.mjs`) correm parte dos argumentos em `sh -c`, cada um pela
 * sua regra. Uma so leitura dessas regras, para a fronteira (`posicao.mjs`, o `inlineDe`; `recebe.mjs`, o stdin) e para o
 * heredoc do guard do branch:
 *  - `sg [-] [grupo [-c] comando]`: o comando, com ou sem `-c`. So com o grupo, abre uma shell que le o stdin.
 *  - `flock [opcoes] ficheiro -c comando`: so o argumento IMEDIATAMENTE a seguir ao ficheiro conta como `-c`/`--command`
 *    (`flock /tmp/l grep -c x f` corre o `grep`, e as posicoes ja o leem).
 *  - `script [opcoes] [ficheiro [comando ...]]`: o `-c`/`--command` (ou um grupo com `c`, `-qc`). Sem `-c` e sem comando
 *    depois do ficheiro, abre uma shell que le o stdin (MEDIDO no macOS, 29 nov: o input dado devagar corre). Com `-p` (o
 *    playback do macOS) nao abre.
 *  - `watch [opcoes] comando ...`: sem `-x`/`--exec`, TODOS os argumentos desde o 1.o posicional, juntos, em `sh -c`.
 *
 * As tabelas sao as das FONTES (lidas a 30 nov, os leitores do PR): o `flock` (util-linux, `"+:sexnoFuw:E:hV?"`) e o `watch`
 * (procps-ng, `"+bCcefd::ghq:n:prs:twvx"`) param no 1.o posicional; o `script` do util-linux (`"aB:c:eE:fI:O:o:qm:T:t::Vh"`,
 * SEM `+`) le as opcoes em QUALQUER posicao — `script /dev/null -c '...'` corre o `-c` —, e o do macOS para no ficheiro.
 * Le-se o `script` pela uniao das duas: um `-c` depois de um posicional conta (nega a mais, dito: a forma do macOS
 * `script -q /tmp/log wc -c f` ve o `-c` do `wc`). Como o `getopt`:
 *  - uma letra com valor OBRIGATORIO leva o resto do grupo (`-w5`) ou, se for a ultima, a palavra seguinte — SEMPRE, mesmo
 *    que comece por `-` (`watch -s -x ...`: o `-x` e o valor do `-s`);
 *  - uma letra com valor OPCIONAL (o `-d` do `watch`) leva o resto do grupo (`-dx`: o `x` e o valor), e nunca a palavra
 *    seguinte. O `-t` do `script` e opcional no util-linux e obrigatorio no macOS: le-se das DUAS maneiras, e juntam-se
 *    (`script -t -c '...'` no Linux; `script -t -p` no macOS, onde o `-p` e o valor e nao o playback);
 *  - uma longa le-se por PREFIXO (`--w 5`, `--c`, o `getopt_long`). Um prefixo ambiguo (que o `getopt` recusa) le-se pelo
 *    lado que da MAIS shell: o `--command` conta se for um dos candidatos; o `--exec` e o `-p` (que tiram a shell) so contam
 *    sem ambiguidade.
 * LIMITE, dito: uma opcao que nao esta nas tabelas e leva valor faz do valor um posicional. No `sg`/`watch`/`flock` isso so
 * pode dar mais shell; no `script` pode fazer do ficheiro o "comando", e o stdin deixa de contar (falha aberto). O `flock`
 * nao tem `-c` antes do ficheiro (`flock -c '...' /tmp/l` recusa a opcao e nao corre nada).
 */

/** As opcoes de cada um: as letras com valor obrigatorio (`req`) e opcional colado (`opt`), e as longas com o `has_arg`
 *  (`r` obrigatorio, `o` opcional, `n` sem) — e a letra a que correspondem, quando importa (`c` comando, `x` exec, `p`). */
const REGRAS = {
  flock: { req: "wE", opt: "", longas: { timeout: "r", wait: "r", "conflict-exit-code": "r", start: "r", length: "r", fd: "r" }, permuta: false },
  script: {
    req: "BcEIOomTF", opt: "t", permuta: true,
    longas: { command: "rc", echo: "r", "log-in": "r", "log-out": "r", "log-io": "r", "log-timing": "r", "logging-format": "r", "output-limit": "r", timing: "o" },
  },
  watch: { req: "nqs", opt: "d", longas: { interval: "r", equexit: "r", shotsdir: "r", differences: "o", exec: "nx" }, permuta: false },
};

/**
 * Le as opcoes de `args` como o `getopt` do `nome`.
 * @param {{texto: string}[]} args
 * @param {"flock"|"script"|"watch"} nome
 * @param {string} [mais] letras com valor obrigatorio nesta leitura (o `t` do `script` do macOS)
 * @returns {{posicionais: number[], comandos: string[], letras: string}} os indices dos posicionais (so o 1.o, se o comando
 *   para nele), os valores do `-c`/`--command`, e as letras vistas (`x` do `watch`, `p` do `script`)
 */
function opcoes(args, nome, mais = "") {
  const { longas, permuta } = REGRAS[nome];
  const req = REGRAS[nome].req + mais;
  const opt = [...REGRAS[nome].opt].filter((l) => !mais.includes(l)).join("");
  const comandos = [];
  const posicionais = [];
  let vistas = "";
  for (let k = 0; k < args.length; k++) {
    const t = args[k].texto;
    if (t === "--") {
      for (let j = k + 1; j < args.length && (permuta || posicionais.length === 0); j++) posicionais.push(j);
      break;
    }
    if (!t.startsWith("-") || t === "-") {
      posicionais.push(k);
      if (!permuta) break;
      continue;
    }
    if (t.startsWith("--")) {
      const igual = t.indexOf("=");
      const prefixo = (igual >= 0 ? t.slice(2, igual) : t.slice(2));
      const cands = Object.entries(longas).filter(([n]) => n.startsWith(prefixo)).map(([, a]) => a);
      const valor = igual >= 0 ? t.slice(igual + 1) : cands.some((a) => a[0] === "r") ? args[++k]?.texto : undefined;
      if (cands.some((a) => a.includes("c")) && valor !== undefined) comandos.push(valor);
      if (cands.length === 1 && cands[0].includes("x")) vistas += "x";
      continue;
    }
    const grupo = t.slice(1);
    for (let i = 0; i < grupo.length; i++) {
      const l = grupo[i];
      vistas += l;
      if (opt.includes(l)) break;
      if (!req.includes(l)) continue;
      const valor = grupo.slice(i + 1) || args[++k]?.texto;
      if (l === "c" && valor !== undefined) comandos.push(valor);
      break;
    }
  }
  return { posicionais, comandos, letras: vistas };
}

/**
 * O que um destes comandos corre numa shell.
 * @param {string} nome o nome base (`sg`, `flock`, `script`, `watch`)
 * @param {{texto: string}[]} args as palavras DEPOIS do nome
 * @returns {{comandos: string[], semComando: boolean}} o codigo de shell que corre (vazio se nenhum), e se abre uma shell
 *   que le o STDIN (o `sg <grupo>` e o `script [ficheiro]`, sem comando)
 */
export function corpoDe(nome, args) {
  if (nome === "sg") {
    let k = args[0]?.texto === "-" ? 1 : 0;
    if (args[k]?.texto === "--") k++;
    if (k >= args.length) return { comandos: [], semComando: false };
    k++;
    if (args[k]?.texto === "-c") k++;
    return k < args.length ? { comandos: [args[k].texto], semComando: false } : { comandos: [], semComando: true };
  }
  if (nome === "flock") {
    const o = opcoes(args, "flock");
    const lock = o.posicionais[0] ?? args.length;
    const depois = args[lock + 1]?.texto ?? "";
    const m = /^(?:-c|--command)(?:=(.*))?$/.exec(depois);
    if (m) o.comandos.push(m[1] ?? args[lock + 2]?.texto ?? "");
    return { comandos: o.comandos, semComando: false };
  }
  if (nome === "script") {
    // As duas leituras do `-t` (util-linux sem valor separado, macOS com ele), juntas: so podem dar mais shell.
    const ls = [opcoes(args, "script"), opcoes(args, "script", "t")];
    const comandos = [...new Set(ls.flatMap((o) => o.comandos))];
    const semComando = comandos.length === 0 && ls.some((o) => !o.letras.includes("p") && o.posicionais.length <= 1);
    return { comandos, semComando };
  }
  if (nome === "watch") {
    const o = opcoes(args, "watch");
    const de = o.posicionais[0];
    if (o.letras.includes("x") || de === undefined) return { comandos: [], semComando: false };
    return { comandos: [args.slice(de).map((w) => w.texto).join(" ")], semComando: false };
  }
  return { comandos: [], semComando: false };
}
