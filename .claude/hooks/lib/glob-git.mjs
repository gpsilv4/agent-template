/**
 * O glob de um pathspec do git, casado sem `RegExp` — {{PROJECT_NAME}}
 *
 * PORQUE EXISTE (#711): o `checkout-raiz.mjs` traduzia o glob para uma `RegExp`, e o `.*` repetido recua em combinacoes:
 * `'*?*?*?*?*?*?Z'` levava 3,5 s contra os ficheiros da fronteira, e `'[[:[[:...'` mais de 4 min (medidos a 29 dez). Um hook
 * que passa do prazo PERMITE. Aqui o padrao le-se em fichas e casa-se por um automato (NFA): o custo e o comprimento do
 * caminho vezes o do padrao, qualquer que seja o padrao.
 *
 * TRES RESPOSTAS, e porque (o 1.o leitor do rascunho, 30 dez): `true`, `false`, ou `null` = nao se sabe. Um pathspec POSITIVO
 * conta o `null` como casado (nega a mais); uma EXCLUSAO so tira com `true`. A versao de antes casava "a mais" nos dois, e
 * numa exclusao isso tira a fronteira que o git reescreve: `. ':![[:alpha:]]*'` passava. Por isso a semantica e a do git, e
 * nao uma aproximacao: so fica `null` o que nao se le aqui com exatidao.
 *
 * A SEMANTICA e a do `wildmatch.c` do git (medida no git 2.54, no `tests-checkout-raiz.mjs`): o padrao casa o caminho
 * INTEIRO. Sem a magia `glob`, o `*` e o `?` atravessam `/`; com ela (`pathname`), nao, e uma classe tambem nao casa `/`. Uma
 * sequencia de `*` le-se de uma vez: so atravessa pastas com a magia, junto a `/` dos dois lados (ou no inicio/fim); `**\/`
 * casa zero ou mais pastas. A barra cita o caracter seguinte, tambem dentro de uma classe. Uma classe `[...]` (negada com `!`
 * ou `^`) tem membros, gamas e classes POSIX (`[:alpha:]`); um `[:` so abre uma se o 1.o `]` a seguir vier depois de `:`.
 * Uma classe sem fecho, ou um nome POSIX desconhecido, faz o padrao inteiro nao casar nada. Com o `icase`, o caminho baixa;
 * os literais do padrao tambem, mas nao os citados nem os membros das classes, e uma gama tenta a maiuscula — como no git.
 *
 * `null`: um padrao acima de `MAX_GLOB`, e um padrao ou caminho fora do ASCII (o git casa bytes, e aqui le-se caracteres).
 */

/** O maior padrao que se le: acima dele, `null` (a leitura dos `[:` e quadratica no comprimento). */
const MAX_GLOB = 1024;
/** O padrao que nunca casa (uma classe sem fecho, um nome POSIX desconhecido): o `WM_ABORT_ALL` do git. */
const NUNCA = Symbol("nunca");
/** As fichas ja lidas, por padrao. */
const LIDOS = new Map();
/** As classes POSIX que o git conhece, em ASCII. */
const POSIX = {
  alnum: /[A-Za-z0-9]/, alpha: /[A-Za-z]/, blank: /[ \t]/, cntrl: /[\x00-\x1f\x7f]/, digit: /[0-9]/, graph: /[!-~]/,
  lower: /[a-z]/, print: /[ -~]/, punct: /[!-/:-@[-`{-~]/, space: /[ \t\n\v\f\r]/, upper: /[A-Z]/, xdigit: /[0-9A-Fa-f]/,
};

/** A classe que abre em `p[i] === "["`: `{ fim, teste(c, icase) }`, ou `null` sem fecho (o padrao nunca casa). O laco e o
 *  do `wildmatch.c`: o 1.o caracter e sempre membro (um `]` logo no inicio e literal), e o membro anterior abre uma gama. */
function leClasse(p, i) {
  let j = i + 1;
  let c = p[j];
  const neg = c === "!" || c === "^";
  if (neg) c = p[++j];
  const membros = [];
  let prev = null;
  do {
    if (c === undefined) return null;
    if (c === "\\") {
      c = p[++j];
      if (c === undefined) return null;
      const x = c;
      membros.push((t) => t === x);
    } else if (c === "-" && prev !== null && p[j + 1] !== undefined && p[j + 1] !== "]") {
      c = p[++j];
      if (c === "\\") c = p[++j];
      if (c === undefined) return null;
      const [de, ate] = [prev, c];
      membros.push((t, ic) => (t >= de && t <= ate) || (ic && /[a-z]/.test(t) && t.toUpperCase() >= de && t.toUpperCase() <= ate));
      c = null;
    } else if (c === "[" && p[j + 1] === ":") {
      const k = p.indexOf("]", j + 2);
      if (k < 0) return null;
      if (k < j + 3 || p[k - 1] !== ":") membros.push((t) => t === "[");
      else {
        const nome = p.slice(j + 2, k - 1);
        const re = POSIX[nome];
        if (!re) return null;
        membros.push(nome === "upper" ? (t, ic) => re.test(t) || (ic && /[a-z]/.test(t)) : (t) => re.test(t));
        [j, c] = [k, null];
      }
    } else {
      const x = c;
      membros.push((t) => t === x);
    }
    prev = c;
    c = p[++j];
  } while (c !== "]");
  return { fim: j, teste: (t, ic) => membros.some((m) => m(t, ic)) !== neg };
}

/** As fichas de um padrao: `{ k: "estrela" | "tudo" | "pastas" | "um" }`, `{ lit, cru }` (um caracter; `cru` = citado) ou
 *  `{ classe }`; `NUNCA` se o padrao nao casa nada. O `tudo` e as `pastas` so valem com a magia `glob` (o `pathname`). */
export function fichas(p) {
  if (LIDOS.has(p)) return LIDOS.get(p);
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === "\\") {
      // Uma barra no fim nao cita nada: o git nao casa o padrao.
      if (i + 1 === p.length) return LIDOS.set(p, NUNCA).get(p);
      out.push({ lit: p[++i], cru: true });
    } else if (c === "*") {
      const ini = i;
      while (p[i + 1] === "*") i++;
      // Dois ou mais, com `/` (ou o inicio) antes e `/` (tambem citada) ou o fim depois.
      const junto = i > ini && (ini === 0 || p[ini - 1] === "/");
      const barra = p[i + 1] === "/" ? 1 : p[i + 1] === "\\" && p[i + 2] === "/" ? 2 : 0;
      if (junto && barra) {
        out.push({ k: "pastas" });
        i += barra;
      } else out.push({ k: junto && i + 1 === p.length ? "tudo" : "estrela" });
    } else if (c === "?") out.push({ k: "um" });
    else if (c === "[") {
      const cl = leClasse(p, i);
      if (cl === null) return LIDOS.set(p, NUNCA).get(p);
      out.push({ classe: cl.teste });
      i = cl.fim;
    } else out.push({ lit: c });
  }
  LIDOS.set(p, out);
  return out;
}

/**
 * O padrao `p` casa o caminho `f` inteiro? `null` quando nao se sabe (ver o cabecalho).
 * @param {string} p o glob (sem as magias)
 * @param {string} f o caminho, relativo a raiz
 * @param {boolean} pathname a magia `glob`
 * @param {boolean} icase a magia `icase` (ou o `--icase-pathspecs`)
 * @returns {boolean | null}
 */
export function casaGlob(p, f, pathname, icase = false) {
  if (p.length > MAX_GLOB || /[^\x00-\x7f]/.test(p + f)) return null;
  const fs = fichas(p);
  if (fs === NUNCA) return false;
  const texto = icase ? f.toLowerCase() : f;
  // Sem a magia, o `*` atravessa `/`: o `tudo` e uma estrela, e as `pastas` sao uma estrela e uma `/`.
  const t = pathname ? fs : fs.flatMap((x) => (x.k === "tudo" ? [{ k: "estrela" }] : x.k === "pastas" ? [{ k: "estrela" }, { lit: "/" }] : [x]));
  const casaUm = (x, ch) =>
    x.classe ? !(pathname && ch === "/") && x.classe(ch, icase) : ch === (icase && !x.cru ? x.lit.toLowerCase() : x.lit);
  // Os estados: `2*i` (na ficha `i`) e `2*i + 1` (dentro das `pastas` da ficha `i`, a espera da `/`).
  const fecho = (s) => {
    for (const e of s) if (!(e & 1) && ["estrela", "tudo", "pastas"].includes(t[e >> 1]?.k)) s.add(e + 2);
    return s;
  };
  let atual = fecho(new Set([0]));
  for (const ch of texto) {
    const prox = new Set();
    const barra = ch === "/";
    for (const e of atual) {
      const i = e >> 1;
      const x = t[i];
      if (!x) continue;
      if (e & 1) { prox.add(e); if (barra) prox.add(2 * i + 2); continue; }
      if (x.k === "estrela") { if (!(pathname && barra)) prox.add(e); }
      else if (x.k === "tudo") prox.add(e);
      else if (x.k === "pastas") { prox.add(e + 1); if (barra) prox.add(2 * i + 2); }
      else if (x.k === "um") { if (!(pathname && barra)) prox.add(2 * i + 2); }
      else if (casaUm(x, ch)) prox.add(2 * i + 2);
    }
    if (!prox.size) return false;
    atual = fecho(prox);
  }
  return atual.has(2 * t.length);
}
