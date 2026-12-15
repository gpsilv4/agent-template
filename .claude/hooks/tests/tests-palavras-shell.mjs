/**
 * A PALAVRA da shell no guard dos branches: aspas, barras, valores colados e o que fica na linha do `<<` (#704) — {{PROJECT_NAME}}
 *
 * NAO e um entry point: o `test-hooks.mjs` descobre este modulo e chama `registar()`.
 *
 * PORQUE EXISTE: o #704 passou a consumir o valor de uma atribuicao pela palavra da shell (com as aspas), e os dois leitores
 * independentes acharam, sem se verem, que uma aspa ESCAPADA (`NAME=O\'Brien git commit -m "it's done"`) fazia a palavra
 * engolir o `git` — no `main` negava, com o diff deixava. E acharam, a volta, onze formas vizinhas que ja passavam antes:
 * medidas com o hook real a 14 dez, contra o `HEAD` e contra o diff. Ficam aqui, com os controlos que provam que a palavra
 * acaba onde deve (uma que consumisse a mais negaria o `echo` legitimo, sem mais ninguem dar por isso).
 *
 * FICA ABERTO, e e dito (outra familia, para um issue proprio): as abreviaturas e o `--force-create` no `branch`/`switch`/
 * `tag`/`symbolic-ref` (`git switch --force-create main origin/x`), e o valor colado a uma flag CURTA atras de um `su` ou de
 * um wrapper opaco (ai e codigo, e o `SU_C_COLADO` parte-o).
 *
 * NEGA A MAIS, dito (ja no `HEAD`): depois de uma ATRIBUICAO o ciclo consome mais um token como valor, logo
 * `X="a b c" echo git commit` (como `X=1 echo git commit`) le o `git` e nega num protegido. Por isso o controlo da palavra
 * que acaba onde deve e o valor de uma FLAG (`sudo -p "a b c" echo git commit`), onde esse token a mais nao existe.
 */
import { rmSync } from "fs";
import { pathToFileURL } from "url";
import { PROTEGIDOS_LISTA } from "../lib/protegidos.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.error("tests-palavras-shell.mjs nao e um entry point: nao corre testes por si.\nCorrer `node .claude/hooks/tests/test-hooks.mjs`.");
  process.exit(1);
}

/** Entry point a que este modulo pertence. */
export const entryPoint = "test-hooks.mjs";

const FORCE = "git push --force origin <P>";

/** Num branch PROTEGIDO, NEGAM. As duas primeiras eram a REGRESSAO do diff (negavam no `HEAD`); as outras ja passavam. */
const NEGA_PROTEGIDO = [
  `NAME=O\\'Brien git commit -m "it's done"`, `X="a \\" b c" git commit -m x`,
  // O valor colado a uma flag (longa e curta), com espacos.
  `sudo --prompt="a b c" git commit -am x`, `sudo -p"a b c" git commit -am x`,
  // Os espacos escapados: o cru que acaba numa barra continua a palavra.
  "GIT_COMMITTER_NAME=Joao\\ da\\ Silva git commit -m x",
];

/** Em qualquer branch (numa feature), NEGAM. Passavam no `HEAD`, salvo a 1.a (a outra metade da regressao) e a ultima. */
const FORCES = [
  `X=a\\"b ${FORCE} -o "a b"`,
  // O valor de uma flag global do `git` pela palavra: `Silva` era o verbo, e o `eForce` so ve `push`.
  // O valor colado a uma flag antes de um `bash -c` (no `comandoOpaco`: sem a palavra, o `c"` era a cabeca e o `;` nao partia).
  `sudo --prompt="a b c" bash -c 'git status; ${FORCE}'`,
  // ... e a atribuicao e o valor SEPARADO de uma flag, no mesmo `comandoOpaco`. Num protegido nao separavam (o `status;`
  // desconhecido negava pelos dois lados): os dois pares sobreviveram a varredura, e e numa feature que se ve.
  `X="a b c" bash -c 'git status; ${FORCE}'`, `sudo -p "a b c" bash -c 'git status; ${FORCE}'`,
  `git -c "user.name=Ana Silva" push --force origin <P>`, `git -c 'core.sshCommand=ssh -i k' push --force origin <P>`,
  // O resto da linha do `<<` e comando, e nao corpo: o `texto` ficava `cat`.
  `cat <<'EOF' | ${FORCE}\nx\nEOF`, `cat > /tmp/m <<'EOF' && ${FORCE}\nx\nEOF`,
  // A cabeca entre crases, e a cabeca opaca que nao e o ULTIMO comando do preambulo.
  `\`command -v bash\` <<'EOF'\n${FORCE}\nEOF`, `cat <<EOF | \`which bash\`\n${FORCE}\nEOF`,
  `while read l; do $SHELL; done <<EOF\nx\n${FORCE}\nEOF`,
  // Um nome opaco na posicao de VALOR, seguido de uma cabeca que nao se le (o `soCabeca` le-o como valor). Ja negava no
  // `HEAD` por outro caminho (o `sg` na lista de quem le o stdin): prende-se.
  `sudo -u sg $SHELL <<EOF\n${FORCE}\nEOF`,
];

/** CONTROLOS num branch protegido: DEIXAM. A palavra acaba onde deve, e um verbo seguro continua seguro. */
const DEIXA_PROTEGIDO = [
  `sudo -p "a b c" echo git commit -m x`, `NAME=O\\'Brien git status`, `git -c "user.name=Ana Silva" log -1`,
  "GIT_COMMITTER_NAME=Joao\\ da\\ Silva git log -1", `sudo --prompt="a b c" git status`,
];

/** CONTROLOS numa feature, com o force-push a vista mas como TEXTO: DEIXAM. */
const DEIXA_FEATURE = [
  `sudo -p 'a b c' echo ${FORCE}`, "git push --dele origin fix/x",
  // O resto da linha do `<<` que nao e git perigoso, e o comando DEPOIS de um `;` a jusante (nao recebe o corpo).
  `cat <<'EOF' | git stripspace\n${FORCE}\nEOF`, `cat <<EOF | tee log; \${EDITOR} x\n${FORCE}\nEOF`,
  // A crase como ARGUMENTO, e nao a cabeca.
  `echo \`date\` <<EOF\n${FORCE}\nEOF`,
];

export function registar({ test, corre, repo, eq, SALTA }) {
  const p = PROTEGIDOS_LISTA[0];
  const decide = (comando, esperado, branch) => {
    if (branch === undefined && p === undefined) throw SALTA;
    const d = repo(branch);
    try {
      eq(corre({ tool_input: { command: comando.replaceAll("<P>", p ?? "main") }, cwd: d }).decisao, esperado, `"${comando}"`);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  };
  const curto = (c) => c.replace(/\n/g, "⏎").slice(0, 70);

  for (const c of NEGA_PROTEGIDO) test(`palavras: \`${curto(c)}\` num branch protegido NEGA (#704)`, () => decide(c, "deny"));
  for (const c of FORCES) test(`palavras: \`${curto(c)}\` num branch de feature NEGA (#704)`, () => decide(c, "deny", "feature/x"));
  for (const c of DEIXA_PROTEGIDO) test(`palavras: CONTROLO — \`${curto(c)}\` num branch protegido DEIXA (#704)`, () => decide(c, "allow"));
  for (const c of DEIXA_FEATURE) test(`palavras: CONTROLO — \`${curto(c)}\` num branch de feature DEIXA (#704)`, () => decide(c, "allow", "feature/x"));
}
