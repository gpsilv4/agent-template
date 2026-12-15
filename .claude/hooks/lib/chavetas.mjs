/**
 * As chavetas de um comando expandidas como a shell as expande — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE (#656): a shell expande `{a,b}` ANTES de tudo o resto, e o hook nunca o fazia. `{rm,-rf,<fronteira>}`,
 * `rm -rf .cl{aude,x}/hooks/x.mjs`, `> .claude/settings{.json,}` e `bash -c 'rm -rf .cl{aude,x}/…'` escreviam na fronteira
 * e passavam (medido no `main` em `a6b5803`: 55 formas, com o efeito real em bash e zsh). Alargar o separador da
 * `FRONTEIRA` deixava 14 abertas — um nome PARTIDO (`.cl{aude,x}`) nao contem `.claude` em lado nenhum.
 *
 * AS PALAVRAS LEEM-SE COMO A SHELL AS LE: aspas simples e duplas, `$'...'`, `\`, `$(...)`, `${...}` e crases sao parte da
 * palavra, e as chavetas la dentro nao contam (`'{a,b}'`, `\{a,b\}` e `${X:-a,b}` ficam). So o espaco e `;|&<>()` FORA
 * delas partem palavras. Uma versao que expandia o texto ja sem aspas partia `{"x",<f>}` no espaco que o `desaspa` poe
 * no lugar de uma string, e a forma passava (a auditoria da Fase 0). O interior de cada `$(...)` e crase (tambem dentro de
 * aspas duplas) e um comando seu, e expande-se. Os corpos de heredoc sao TEXTO e ficam (salvo com `corpos`), menos o que
 * um corpo SEM aspas executa. Um `#` a cabeca de uma palavra e um comentario ate ao fim da linha.
 *
 * OS TECTOS: 256 palavras FINAIS por palavra, 64 KB EXPANDIDOS no comando todo (so as palavras que mudaram), 32 niveis
 * de chavetas ou de `$(...)`, 8 grupos de virgulas lado a lado. Sem o global, 1000 palavras de 256 davam 2,3 MB e 12,7 s
 * a jusante (e um hook que passa o prazo DEIXA). Acima do tecto de uma palavra, repete-se com as sequencias NUMERICAS
 * reduzidas ao 1.o valor: os digitos nao compoem o nome de nenhuma pasta da fronteira, e `for i in {1..100000}` nao e
 * `demais` (as de LETRAS compoem: `.cl{a..a}ude`, e ficam). Uma aspa sem fecho tambem e `demais`. Quem chama nega um
 * `demais` SEMPRE: com o nome partido (`.cl{aude,}{,{1..300}}`), "so se o comando nomeia a fronteira" nao via nada.
 *
 * O CUSTO: os pares de chavetas por pilha numa passagem, e o fecho de um `$(`/`${` sem recursao propria (10 000 `${`
 * rebentavam a pilha do prototipo). A expansao rele a palavra a cada nivel (G x L), e e por isso que os 9 grupos de
 * virgulas cortam antes de descer. O `posicao.mjs` tem a sua leitura simples (`semChavetas`), para a leitura crua do
 * `inlineDe`; esta e a da shell, para a leitura expandida do `julga`.
 */
import { HEREDOC } from "./caminhos.mjs";

const MAX_PALAVRAS = 256;
const MAX_BYTES = 64 * 1024;
const MAX_FUNDO = 32;
const DEMAIS = Symbol("demais");
const SEPARA = new Set([" ", "\t", "\n", ";", "|", "&", "<", ">", "(", ")"]);

/** O fim (exclusivo) da construcao que abre em `i` — uma aspa, um escape, um `$(`/`${` — ou `i + 1` se nao abre nenhuma. */
function salta(s, i) {
  const c = s[i];
  const aberta = s.length + 1; // sem fecho: quem chama ve `> s.length`, e falha fechado
  if (c === "\\") return Math.min(i + 2, s.length);
  if (c === "'") {
    const j = s.indexOf("'", i + 1);
    return j < 0 ? aberta : j + 1;
  }
  if (c === "$" && s[i + 1] === "'") {
    for (let j = i + 2; j < s.length; j++) {
      if (s[j] === "\\") j++;
      else if (s[j] === "'") return j + 1;
    }
    return aberta;
  }
  if (c === '"' || c === "`") {
    for (let j = i + 1; j < s.length; j++) {
      const d = s[j];
      if (d === "\\") j++;
      else if (d === c) return j + 1;
      // Dentro de aspas duplas, um `$(...)`, `${...}` ou crase abre um contexto NOVO, com as aspas dele: fechar no 1.o `"`
      // partia `"$(echo "a b"; rm ...)"` no espaco, e o resto ficava "citado" (o 1.o leitor do #656).
      else if (c === '"' && (d === "`" || (d === "$" && (s[j + 1] === "(" || s[j + 1] === "{")))) {
        j = salta(s, j) - 1;
        if (j >= s.length) return aberta;
      }
    }
    return aberta;
  }
  if (c === "$" && (s[i + 1] === "(" || s[i + 1] === "{")) {
    const [abre, fecha] = s[i + 1] === "(" ? ["(", ")"] : ["{", "}"];
    let nivel = 0;
    // Um `$(`/`${` la dentro conta pelo seu parentese ou chaveta. As aspas e os escapes saltam (e as aspas, os seus).
    for (let j = i + 1; j < s.length; j++) {
      const d = s[j];
      if (d === "\\" || d === "'" || d === '"' || d === "`") {
        j = salta(s, j) - 1;
        if (j >= s.length) return aberta;
        continue;
      }
      if (d === abre) nivel++;
      else if (d === fecha && --nivel === 0) return j + 1;
    }
    return aberta;
  }
  return i + 1;
}

/** Que caracteres de uma palavra sao ATIVOS: fora de aspas, de escapes e de substituicoes. */
function ativos(w) {
  const a = new Uint8Array(w.length);
  for (let i = 0; i < w.length; ) {
    const j = salta(w, i);
    if (j === i + 1 && !"\\'\"`".includes(w[i])) a[i] = 1;
    i = j;
  }
  return a;
}

const SEQ_NUM = /^([+-]?\d+)\.\.([+-]?\d+)(?:\.\.([+-]?\d+))?$/;
const SEQ_LETRA = /^([A-Za-z])\.\.([A-Za-z])(?:\.\.([+-]?\d+))?$/;

/** As palavras de uma sequencia (`1..10`, `01..10`, `a..z`, `1..10..2`), ou `null` se nao e uma. */
function sequencia(d, colapsa) {
  let m = SEQ_NUM.exec(d);
  if (m) {
    const [a, b] = [+m[1], +m[2]];
    const passo = Math.abs(+(m[3] ?? 1)) || 1;
    // Acima de 2^53 o `x + passo === x` e o `for` nao acaba (o hook esgotava a memoria e abortava com 134, que DEIXA: #704).
    // ANTES do `colapsa`: a 2.a tentativa do `expandeTrecho` colapsa, e o `demais` perdia-se (o `plan-auditor`).
    if (![a, b, passo].every(Number.isSafeInteger)) throw DEMAIS;
    const larg = [m[1], m[2]].some((x) => /^[+-]?0\d/.test(x)) ? Math.max(m[1].length, m[2].length) : 0;
    const fmt = (x) => (larg ? String(x).padStart(larg, "0") : String(x));
    if (colapsa) return [fmt(a)];
    if (Math.abs(b - a) / passo + 1 > MAX_PALAVRAS) throw DEMAIS;
    const out = [];
    for (let x = a; a <= b ? x <= b : x >= b; x += a <= b ? passo : -passo) out.push(fmt(x));
    return out;
  }
  m = SEQ_LETRA.exec(d);
  if (!m) return null;
  const [a, b] = [m[1].charCodeAt(0), m[2].charCodeAt(0)];
  const passo = Math.abs(+(m[3] ?? 1)) || 1;
  const out = [];
  for (let x = a; a <= b ? x <= b : x >= b; x += a <= b ? passo : -passo) out.push(String.fromCharCode(x));
  return out;
}

/** O primeiro grupo de chavetas VALIDO de uma palavra (com virgula ao seu nivel, ou uma sequencia), e as alternativas. */
function primeiroGrupo(w, colapsa) {
  const a = ativos(w);
  const pilha = [];
  const grupos = [];
  let disjuntos = 0;
  for (let i = 0; i < w.length; i++) {
    if (!a[i]) continue;
    if (w[i] === "{" && w[i - 1] !== "$") {
      // Mais fundo do que isto nao e trabalho de ninguem: 5 000 niveis levavam 2,2 s no prototipo.
      if (pilha.length >= MAX_FUNDO) throw DEMAIS;
      pilha.push({ ini: i, virgulas: [] });
    } else if (w[i] === "," && pilha.length) pilha[pilha.length - 1].virgulas.push(i);
    else if (w[i] === "}" && pilha.length) {
      const g = { ...pilha.pop(), fim: i };
      grupos.push(g);
      // Nove grupos de virgulas lado a lado sao ja 512 palavras: `demais` LOGO, sem descer — cada nivel da recursao
      // relia a palavra inteira (o custo G x L do 2.o leitor: JSON minificado num corpo, sem as aspas, no portao).
      if (!pilha.length && g.virgulas.length && ++disjuntos > 8) throw DEMAIS;
    }
  }
  grupos.sort((x, y) => x.ini - y.ini);
  for (const g of grupos) {
    if (g.virgulas.length) {
      const alts = [];
      let de = g.ini + 1;
      for (const v of g.virgulas) {
        alts.push(w.slice(de, v));
        de = v + 1;
      }
      alts.push(w.slice(de, g.fim));
      return { ...g, alts };
    }
    const dentro = w.slice(g.ini + 1, g.fim);
    const seq = /^[\w+-]+\.\.[\w+-]+(?:\.\.[+-]?\d+)?$/.test(dentro) ? sequencia(dentro, colapsa) : null;
    if (seq) return { ...g, alts: seq };
  }
  return null;
}

/** As palavras de uma palavra: o grupo mais a esquerda primeiro, e cada resultado de novo (como o bash). */
function expandePalavra(w, conta, colapsa, topo = true) {
  const g = primeiroGrupo(w, colapsa);
  if (!g) return [w];
  const [pre, pos] = [w.slice(0, g.ini), w.slice(g.fim + 1)];
  const out = [];
  for (const alt of g.alts) {
    for (const x of expandePalavra(pre + alt + pos, conta, colapsa, false)) {
      out.push(x);
      // Os bytes contam-se uma vez, no topo: contados em cada nivel, o tecto real era 64 KB a dividir pela profundidade.
      if (topo && (conta.bytes += x.length + 1) > MAX_BYTES) throw DEMAIS;
      if (out.length > MAX_PALAVRAS) throw DEMAIS;
    }
  }
  return out;
}

/** A palavra com o interior de cada `$(...)` e crase expandido (tambem dentro de aspas duplas): e um comando seu. */
function interiores(w, conta, st) {
  if (!w.includes("$(") && !w.includes("`")) return w;
  let out = "";
  let dq = false;
  for (let i = 0; i < w.length; ) {
    const c = w[i];
    if (c === "\\") {
      out += w.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (!dq && (c === "'" || (c === "$" && w[i + 1] === "'"))) {
      const j = salta(w, i);
      out += w.slice(i, j);
      i = j;
      continue;
    }
    if (c === '"') dq = !dq;
    // `$((` e aritmetica, e nao um comando.
    const sub = c === "$" && w[i + 1] === "(" && w[i + 2] !== "(" ? 2 : c === "`" ? 1 : 0;
    if (!sub) {
      out += c;
      i++;
      continue;
    }
    const j = salta(w, i);
    const fim = w[j - 1] === (sub === 2 ? ")" : "`") && j - 1 >= i + sub ? j - 1 : j;
    if (conta.fundo >= MAX_FUNDO) {
      st.demais = true;
      return w;
    }
    conta.fundo++;
    const r = expandeTrecho(w.slice(i + sub, fim), conta);
    conta.fundo--;
    st.demais ||= r.demais;
    out += w.slice(i, i + sub) + r.out + w.slice(fim, j);
    i = j;
  }
  return out;
}

/** Um trecho de comando (sem corpos de heredoc) com as chavetas de cada palavra expandidas. */
function expandeTrecho(s, conta) {
  let out = "";
  let demais = false;
  for (let i = 0; i < s.length; ) {
    if (SEPARA.has(s[i])) {
      out += s[i++];
      continue;
    }
    // Um `#` a cabeca de uma palavra abre um comentario ate ao fim da linha: lido como palavra, o `'` de `# it's` abria
    // aspas que engoliam a linha seguinte, e as chavetas dela nao expandiam (o 1.o leitor do #656).
    if (s[i] === "#") {
      const fim = s.indexOf("\n", i);
      out += s.slice(i, fim < 0 ? s.length : fim);
      i = fim < 0 ? s.length : fim;
      continue;
    }
    let j = i;
    while (j < s.length && !SEPARA.has(s[j])) j = salta(s, j);
    // Uma aspa (ou um `$(`) sem fecho: a shell da erro de sintaxe, e um comentario ou um heredoc que nao se reconheceu
    // engoliam o resto do texto como "citado". Falha fechado.
    if (j > s.length) demais = true;
    const st = { demais: false };
    const w = interiores(s.slice(i, j), conta, st);
    demais ||= st.demais;
    i = j;
    if (!w.includes("{")) {
      out += w;
      continue;
    }
    let ws;
    try {
      ws = expandePalavra(w, { bytes: 0 }, false);
    } catch (e) {
      if (e !== DEMAIS) throw e;
      try {
        ws = expandePalavra(w, { bytes: 0 }, true);
      } catch (e2) {
        if (e2 !== DEMAIS) throw e2;
        demais = true;
        ws = [w];
      }
    }
    // A palavra que expande toda para vazio desaparece (`{,}`), e as vazias no meio tambem — como na shell.
    const junta = ws.filter((x) => x !== "").join(" ");
    // O tecto do comando so conta o que EXPANDIU: uma palavra com um `{` citado volta igual, e um `--body` de 66 KB com
    // um `{` negava sem fronteira nenhuma (o 2.o leitor).
    if (ws.length > 1 || ws[0] !== w) conta.total += junta.length;
    if (conta.total > MAX_BYTES) return { out: out + junta + s.slice(i), demais: true };
    out += junta;
  }
  return { out, demais };
}

/** O corpo de um heredoc sem aspas: as aspas sao texto, e so o interior de cada `$(...)` e crase corre (e expande). */
function executadosDoCorpo(corpo, conta) {
  let out = "";
  let demais = false;
  for (let i = 0; i < corpo.length; ) {
    const c = corpo[i];
    if (c === "\\") {
      out += corpo.slice(i, i + 2);
      i += 2;
      continue;
    }
    const sub = c === "$" && corpo[i + 1] === "(" && corpo[i + 2] !== "(" ? 2 : c === "`" ? 1 : 0;
    if (!sub) {
      out += c;
      i++;
      continue;
    }
    const j = salta(corpo, i);
    const fim = Math.min(j, corpo.length) - (corpo[Math.min(j, corpo.length) - 1] === (sub === 2 ? ")" : "`") ? 1 : 0);
    const r = expandeTrecho(corpo.slice(i + sub, Math.max(fim, i + sub)), conta);
    demais ||= r.demais || j > corpo.length;
    out += corpo.slice(i, i + sub) + r.out + corpo.slice(Math.max(fim, i + sub), Math.min(j, corpo.length));
    i = Math.min(j, corpo.length);
  }
  return { out, demais };
}

/**
 * O texto com as chavetas de cada palavra expandidas, como o bash.
 *
 * @param {string} texto o comando cru
 * @param {{corpos?: boolean}} [opcoes] `corpos`: expande tambem os corpos de heredoc (o portao do ramo citado da
 *   fronteira: o corpo dado a uma shell expande la dentro)
 * @returns {{texto: string, demais: boolean}} `demais` quando uma palavra passa o tecto mesmo com as sequencias
 *   numericas reduzidas, ou o comando expandido passa os 64 KB, ou o fundo passa os 32 — quem chama nega
 */
export function expandeChavetas(texto, { corpos = false } = {}) {
  if (!texto.includes("{")) return { texto, demais: false };
  const conta = { total: 0, fundo: 0 };
  if (corpos) {
    const r = expandeTrecho(texto, conta);
    return { texto: r.out, demais: r.demais };
  }
  // Os corpos saem para um MARCADOR e o comando le-se inteiro de uma vez: cortado nas fronteiras dos heredocs, o `$(` de
  // `git commit -m "$(cat <<'EOF' ... EOF\n)"` ficava sem fecho no pedaco, e um commit com uma `{` dava `demais` (o P3).
  // O corpo e texto, salvo o que ele EXECUTA com a etiqueta sem aspas: `cat <<EOF` com `$(rm -rf .cl{aude,x}/...)` no corpo
  // corre o `rm` (o 1.o leitor).
  const guardados = [];
  let demais = false;
  const masc = texto.replace(HEREDOC, (m, esc, aspa) => {
    const nl = m.indexOf("\n") + 1;
    const corpo = m.slice(nl);
    const c = esc || aspa ? { out: corpo, demais: false } : executadosDoCorpo(corpo, conta);
    demais ||= c.demais;
    return `${m.slice(0, nl)}\u0002${guardados.push(c.out) - 1}\u0002`;
  });
  const r = expandeTrecho(masc, conta);
  return { texto: r.out.replace(/\u0002(\d+)\u0002/g, (_, i) => guardados[+i]), demais: demais || r.demais };
}

/**
 * As expansoes que a shell faz antes de correr um comando (#664): as chavetas, os PARAMETROS e as chavetas outra vez (o zsh
 * expande as que a palavra de um parametro traz: `${X:-.cl{a,x}ude/...}`). Os parametros dao DUAS leituras, e quem chama
 * julga cada uma (nega se qualquer negar):
 *  - a da PALAVRA: `${N:-W}`, `${N-W}`, `${N:=W}`, `${N=W}`, `${N:+W}`, `${N+W}`, `${N/p/W}` e `${N//p/W}` dao `W`
 *    (recursivo); `${N:?W}`, `${N:o}` e `${N:o:l}` dao vazio;
 *  - a do VALOR: o `PWD` e o `HOME` dao o texto `$PWD`/`$HOME` em qualquer operador, salvo o `:+`/`+` (`W`) — e o que
 *    fecha `"${PWD:?}/<f>"` (a forma que o ShellCheck recomenda) e `${PWD:-x}/<f>`. O TEXTO, e nao o valor (o 2.o leitor
 *    do PR): o `normalizaCaminhos` resolve-o contra o directorio que segue o `cd` (`cd /tmp/x && … "${PWD}/<f>"` e fora),
 *    e um valor com `'` ou milhares de `${PWD}` nao entram no texto.
 * Os outros (`${N}`, `${N#p}`, `${N%p}`, `${#N}`, as flags e o aninhamento do zsh, a palavra vazia escolhida a mao) ficam
 * como estao: sao CONTORNOS, registados no inventario, e o #668 decide uma politica para a classe. Uma leitura so da
 * palavra deixava o `PWD`/`HOME`; e o texto tem de se ler como a shell — as plicas, as aspas duplas e o `$(...)` por
 * descida (o `salta`), os comentarios, e os corpos de heredoc (os de etiqueta citada sao texto; nos sem aspas o `${...}`
 * expande, as plicas sao texto, e o `\$` chega como `$`): a auditoria da Fase 0 mediu sete formas que o 1.o prototipo lia mal.
 *
 * @param {string} texto o comando cru
 * @returns {{leituras: string[], demais: boolean}} as leituras distintas; `demais` com um tecto das chavetas, mais de
 *   `MAX_FUNDO` parametros aninhados (5 000 `${X:-` a volta do caminho escondiam-no), ou um marcador ja no texto — quem
 *   chama nega
 */
export function expandeShell(texto) {
  const ch = expandeChavetas(texto);
  if (ch.demais || !ch.texto.includes("${")) return { leituras: [ch.texto], demais: ch.demais };
  // O marcador dos corpos ja no texto (um `\u0003<n>\u0003` escrito): o lugar dele nao existe, e no guard a excepcao
  // caia no `catch`, que DEIXA (o 2.o leitor do PR). Falha fechado.
  if (ch.texto.includes("\u0003")) return { leituras: [ch.texto], demais: true };
  const st = { demais: false };
  const guardados = [];
  const masc = ch.texto.replace(HEREDOC, (m, esc, aspa) => {
    const nl = m.indexOf("\n") + 1;
    guardados.push({ corpo: m.slice(nl), citado: Boolean(esc || aspa) });
    return `${m.slice(0, nl)}\u0003${guardados.length - 1}\u0003`;
  });
  const le = (modo) =>
    trecho(masc, 0, st, modo, false).replace(/\u0003(\d+)\u0003/g, (_, i) =>
      guardados[+i].citado ? guardados[+i].corpo : trecho(guardados[+i].corpo, 0, st, modo, true));
  const leituras = [...new Set(["palavra", "valor"].map(le))].map((t) => {
    const de = expandeChavetas(t);
    st.demais ||= de.demais;
    return de.texto;
  });
  return { leituras, demais: st.demais };
}

/** Os parametros que a leitura do valor da como `$NOME` (o `normalizaCaminhos` sabe resolve-los). */
const CONHECIDOS = new Set(["PWD", "HOME"]);

/** Um trecho de comando com os `${...}` trocados. `literal`: dentro de aspas duplas ou de um corpo sem aspas (as plicas
 *  sao texto). Desce pelas aspas duplas e pelo `$(...)` com o `salta` (o compasso das aspas nunca se perde). */
function trecho(s, fundo, st, modo, literal) {
  if (!s.includes("${")) return s;
  if (fundo > MAX_FUNDO) {
    st.demais = true;
    return s;
  }
  let out = "";
  for (let i = 0; i < s.length; ) {
    const c = s[i];
    const inicio = i === 0 || /[\s;|&(]/.test(s[i - 1]);
    // Num texto literal (um corpo sem aspas, aspas duplas), `\${` chega como `${` a quem o corre: `bash <<EOF` com
    // `\${G:-git} commit` no corpo expande la dentro (sobre-aproximacao nas aspas duplas). So antes de `{`: antes de qualquer
    // `$`, um `\$(...)` de uma mensagem passava a ser uma substituicao que a shell nao corre (o 2.o leitor do PR).
    if (literal && c === "\\" && s[i + 1] === "$" && s[i + 2] === "{") {
      i++;
      continue;
    }
    if (c === "\\") {
      out += s.slice(i, i + 2);
      i += 2;
    } else if (!literal && c === "#" && inicio) {
      const fim = s.indexOf("\n", i);
      out += s.slice(i, fim < 0 ? s.length : fim);
      i = fim < 0 ? s.length : fim;
    } else if (!literal && (c === "'" || (c === "$" && s[i + 1] === "'"))) {
      const j = Math.min(salta(s, i), s.length);
      out += s.slice(i, j);
      i = j;
    } else if (!literal && c === '"') {
      const j = Math.min(salta(s, i), s.length);
      const fecha = s[j - 1] === '"' && j - 1 > i;
      out += `"${trecho(s.slice(i + 1, fecha ? j - 1 : j), fundo + 1, st, modo, true)}${fecha ? '"' : ""}`;
      i = j;
    } else if ((c === "$" && s[i + 1] === "(" && s[i + 2] !== "(") || c === "`") {
      const j = Math.min(salta(s, i), s.length);
      const sub = c === "`" ? 1 : 2;
      const fecha = s[j - 1] === (sub === 2 ? ")" : "`") && j - 1 >= i + sub;
      // Dentro de crases, o `\$` chega como `$` a shell (o 1.o leitor do PR): `` `rm -rf \${X:-<f>}` `` expande la dentro.
      const dentro = s.slice(i + sub, fecha ? j - 1 : j);
      const corpo = sub === 1 ? dentro.replace(/\\\$\{/g, "${") : dentro;
      out += s.slice(i, i + sub) + trecho(corpo, fundo + 1, st, modo, false) + (fecha ? s[j - 1] : "");
      i = j;
    } else if (c === "$" && s[i + 1] === "{") {
      const j = salta(s, i);
      if (j > s.length || s[j - 1] !== "}") {
        out += s.slice(i, Math.min(j, s.length));
        i = Math.min(j, s.length);
      } else {
        out += palavraDe(s.slice(i + 2, j - 1), s.slice(i, j), fundo, st, modo);
        i = j;
      }
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** O que um `${...}` da numa leitura. O nome aceita o `!` (indireccao), um indice (`[0]`, `[@]`), os prefixos `=`/`^`/`~` e
 *  o nome vazio (o `${:-W}` do zsh). As flags do zsh (`${(L)X...}`) e o aninhamento (`${${...}}`) ficam: contornos (#668). */
function palavraDe(dentro, original, fundo, st, modo) {
  const m = /^([=^~]*)(!?)([A-Za-z_]\w*|\d+|[@*?$!-])?(\[[^\]]*\])?([\s\S]*)$/.exec(dentro);
  if (!m) return original;
  const [, , ind, nome = "", indice, resto] = m;
  const w = (x) => trecho(x, fundo + 1, st, modo, false);
  const mais = /^:?\+([\s\S]*)$/.exec(resto);
  if (modo === "valor" && !ind && !indice && CONHECIDOS.has(nome)) return mais ? w(mais[1]) : `$${nome}`;
  const op = /^:?[-=+]([\s\S]*)$/.exec(resto);
  if (op) return w(op[1]);
  if (/^:?\?/.test(resto)) return "";
  const sub = /^\/\/?((?:\\.|[^/\\])*)\/([\s\S]*)$/.exec(resto);
  if (sub) return w(sub[2]);
  if (/^:\s*-?\d/.test(resto)) return "";
  return original;
}
