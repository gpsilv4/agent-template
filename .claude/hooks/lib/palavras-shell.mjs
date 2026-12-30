/**
 * As palavras de um comando lidas como a shell as le, para o `checkout-raiz.mjs` — {{PROJECT_NAME}}
 *
 * NAO e um entry point: e uma lib do `checkout-raiz.mjs`, que reexporta o `palavras` e o `DESCONHECIDA`.
 *
 * PORQUE EXISTE: partido do `checkout-raiz.mjs` no #711, quando as correcoes do 2.o leitor o levaram as 500 linhas. Movido
 * byte a byte, com as tres constantes de que so ele precisa.
 */
import { fimSubst } from "./caminhos.mjs";
import { ansiC } from "./fronteira-dados.mjs";

/** O prefixo de uma palavra que a shell expande e o hook nao sabe ler (`$X`, `$(...)`, `{a,b}`, uma crase). */
export const DESCONHECIDA = "\u0002";
/** As expansoes que se reduzem (no inicio da palavra): o directorio, a home, e a raiz escrita por um comando (#669). */
const REDUZ = new Set(["PWD", "HOME", "__RAIZ__"]);
/** O que a barra escapa entre aspas duplas (fora delas escapa tudo). Num `Set`, e nao num regex: a varredura le as aspas de
 *  um regex literal como o inicio de uma string. */
const ESCAPA_NAS_DUPLAS = new Set(["$", "\x60", "\x22", "\\", "\n"]);

/**
 * As palavras de um texto, lidas como a shell as le: `{ t, ini, fim }` (o `t` sem aspas, com o prefixo `DESCONHECIDA` se
 * tiver uma expansao que nao se reduz), e um separador fora de aspas (`;`, `&`, `|`, `(`, `)`, a mudanca de linha) e `{ sep }`.
 * Um comentario salta-se. Uma aspa que nao fecha leva o resto do texto.
 * Um leitor proprio, e nao o `palavras` do `ambito-agente` nem o `palavrasPorSegmento` do `verbos-git`: esses dao o texto
 * da palavra, e esta pergunta precisa de saber se ela tem uma expansao que nao se le (a `DESCONHECIDA`), e onde comeca.
 */
export function palavras(s) {
  const out = [];
  let w = null;
  const fecha = (i) => {
    if (w) out.push({ t: (w.desc ? DESCONHECIDA : "") + w.t, ini: w.ini, fim: i });
    w = null;
  };
  /** Ate ao fecho que casa (`${...}`, a crase): o indice dele. */
  const ate = (i, abre, fim) => {
    let n = 0;
    for (let j = i; j < s.length; j++) if (s[j] === abre && abre !== fim) n++; else if (s[j] === fim && --n <= 0) return j;
    return s.length;
  };
  /** Um `$` no indice `i`: devolve o indice do ultimo caracter lido. `dentro`: entre aspas duplas. */
  const expansao = (i, dentro) => {
    const r = s.slice(i + 1);
    const m = /^(?:\{(\w+)\}|([A-Za-z_]\w*))/.exec(r);
    if (m && w.t === "" && REDUZ.has(m[1] ?? m[2])) w.t += `$${m[1] ?? m[2]}`;
    else if (m) w.desc = true;
    if (m) return i + m[0].length;
    // O `$(...)` fecha como a shell o fecha, com as aspas de dentro (`fimSubst`: o `)` citado nao fecha, 4.a leitura do #253).
    if (r[0] === "(") return [(w.desc = true), fimSubst(s, i)][1];
    if (r[0] === "{") return [(w.desc = true), ate(i + 1, "{", "}")][1];
    if (/^[\d@*#?$!-]/.test(r)) return [(w.desc = true), i + 1][1];
    // `$"..."` (fora de aspas) e a string traduzida: so as aspas contam. Senao, um `$` sozinho e literal.
    if (!(r[0] === '"' && !dentro)) w.t += "$";
    return i;
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === " " || c === "\t") { fecha(i); continue; }
    if (/[;&|()\n]/.test(c)) { fecha(i); out.push({ sep: c }); continue; }
    if (c === "#" && !w) { const f = s.indexOf("\n", i); i = (f < 0 ? s.length : f) - 1; continue; }
    w ??= { t: "", ini: i, desc: false };
    if (c === "\\") { if (s[i + 1] !== "\n") w.t += s[i + 1] ?? ""; i++; }
    else if (c === "'") { const f = s.indexOf("'", i + 1); w.t += s.slice(i + 1, f < 0 ? s.length : f); i = f < 0 ? s.length : f; }
    else if (c === "$" && s[i + 1] === "'") {
      let j = i + 2;
      while (j < s.length && s[j] !== "'") j += s[j] === "\\" ? 2 : 1;
      w.t += ansiC(s.slice(i + 2, j));
      i = j;
    } else if (c === '"') {
      let j = i + 1;
      for (; j < s.length && s[j] !== '"'; j++) {
        if (s[j] === "\\" && ESCAPA_NAS_DUPLAS.has(s[j + 1])) { if (s[j + 1] !== "\n") w.t += s[j + 1]; j++; }
        else if (s[j] === "$") j = expansao(j, true);
        else if (s[j] === "`") [w.desc, j] = [true, ate(j + 1, "`", "`")];
        else if (s[j] === "\u0000") w.desc = true;
        else w.t += s[j];
      }
      i = j;
    } else if (c === "$") i = expansao(i, false);
    else if (c === "`") [w.desc, i] = [true, ate(i + 1, "`", "`")];
    else if (c === "\u0000") w.desc = true; // o `$(...)` que o `invocacoes` trocou por um token opaco
    else if (c === "~" && i === w.ini) {
      // `~` e `~/` sao a home; `~+` e o `$PWD`; `~-` e `~utilizador` nao se sabem.
      const m = /^~([^/\s;&|()<>"'`$]*)/.exec(s.slice(i));
      if (m[1] === "") w.t += "~";
      else if (m[1] === "+") w.t += "$PWD";
      else w.desc = true;
      i += m[0].length - 1;
    } else {
      // Uma expansao de chavetas (`{.,src}`, `{a..b}`) gera palavras que nao se veem.
      if (c === "{" && /^\{[^}\s]*(?:,|\.\.)[^}\s]*\}/.test(s.slice(i))) w.desc = true;
      w.t += c;
    }
  }
  fecha(s.length);
  return out;
}
