/**
 * A trava entre projetos (#648): so UMA verificacao pesada de cada vez na maquina — {{PROJECT_NAME}}
 *
 * Quem a toma: o `mutation-sweep`, o `gravar-donos`, os dois `simulate-*` e a bateria (`suites-em-paralelo`). Cada um
 * chama `await esperaVez(quem, { nucleosLivres })` depois das recusas por argumento e ANTES de limpar, copiar, medir os
 * nucleos ou ler o codigo. Espera ate (a) a trava estar livre e (b) nenhum pesado EXTERNO correr — os que nunca a
 * tomam: `playwright test`, `next build`, `vitest run` (`PESADOS` com `externo` em `lib/maquina.mjs`). So o (b) via
 * `ps` dava espera eterna entre quem espera (um processo em espera continua a chamar-se `mutation-sweep`); so a
 * trava nao via o E2E dos derivados. Segura (a) enquanto espera por (b).
 *
 * A ordem de decisao, uma so: (1) no CI, calado; (2) reentrante — o marcador `AGENT_TEMPLATE_TRAVA=<pid>:<arranque>`
 * de um dono VIVO, ou o dono e meu ancestral: um filho de quem ja tem a vez nao espera; (3) sem `ps`, sem trava; (4)
 * uma fixture — um ancestral corre uma suite do template: nao e trabalho pesado; (5) o ciclo. O `AGENT_TEMPLATE_TRAVA_DIR`
 * (as provas) desliga o (1) e o (4). Nunca mata ninguem; uma trava que nao se pode usar (sem `ps`, sem `~/.cache`
 * gravavel) diz-se e segue: um mecanismo avariado nunca bloqueia trabalho legitimo.
 *
 * O CONTRATO ENTRE VERSOES (`TRAVA`): o caminho e os dois campos que decidem (`pid`, `arranque`) so mudam com uma
 * migracao escrita — dois derivados em versoes diferentes partilham a mesma trava. O resto do JSON e informativo.
 * A hora de arranque le-se do `ps` com `LC_ALL=C TZ=UTC0` (o `lstart` muda com o fuso e a lingua, medido a 27 dez) e
 * compara-se com uma tolerancia (no Linux o `lstart` e calculado do `btime`, que o NTP ou uma suspensao mexem um
 * segundo); na duvida, o dono esta VIVO. O porque de cada decisao: `src/docs/scripts-guide-why.md` (#648).
 */
import { execFileSync } from "child_process";
import { closeSync, fstatSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "fs";
import { availableParallelism, homedir, loadavg } from "os";
import { join } from "path";
import { AMOSTRA_MS, CARGA_MAX_DEFEITO, ancestrais, cargaMax, emCI, minLivres, pastaDe, pesados, processosDaMaquina, veredicto } from "./maquina.mjs";
import { processoVivo } from "./tmp-limpo.mjs";

/** O contrato (decisao 9 do #648): uma prova fixa estes valores. `campos` sao os que decidem. */
export const TRAVA = { pasta: "~/.cache/agent-template/trava", ficheiro: "pesada", quebra: "pesada.quebra", campos: ["pid", "arranque"], v: 1 };
export const ENV_DIR = "AGENT_TEMPLATE_TRAVA_DIR";
export const ENV_MARCA = "AGENT_TEMPLATE_TRAVA";
export const ENV_MAX = "AGENT_TEMPLATE_TRAVA_MAX_MIN";
/** `--sem-esperar` sai como o `check-machine` com um processo pesado; o limite tem o seu. */
export const SAIDA_TRAVA = { semEsperar: 4, limite: 6 };
/** A hora de arranque que nao se leu: nunca da "morto" pela comparacao. */
export const DESCONHECIDO = "?";
/** Uma `.quebra` vive milissegundos; com mais de um minuto, quem a criou morreu a meio. */
const QUEBRA_ABANDONADA_MS = 60 * 1000;
/** Duas leituras da hora de arranque do MESMO processo podem diferir disto (o `btime` do Linux); mais e outro processo. */
export const TOLERANCIA_ARRANQUE_MS = 5000;
/** Um ficheiro da trava ilegivel (outra versao, lixo) quebra-se ao fim disto (provisorio). */
export const ILEGIVEL_MS = 10 * 60 * 1000;
/** A linha de espera, e de quanto em quanto se volta a ver. */
const LINHA_MS = 30 * 1000;
const SONDA_MS = 2000;
/** Uma suite do template, pelo script que um `node` corre (o 1.o `.mjs`), em qualquer copia do repo. */
const SUITE = /(?:^|\/)\.agent\/scripts\/tests\/test-[^/\s]*\.mjs$/;

/** A pasta da trava: a das provas, ou a do `$HOME`. Uma `AGENT_TEMPLATE_TRAVA_DIR` vazia e um erro de uso. */
export function pastaDaTrava(env = process.env) {
  if (env[ENV_DIR] === undefined) return { dir: join(homedir(), TRAVA.pasta.slice(2)) };
  return env[ENV_DIR] === "" ? { erro: `${ENV_DIR} vazio` } : { dir: env[ENV_DIR] };
}

/** A hora de arranque de `pid`, igual em qualquer fuso e lingua; `null` se o `ps` falhou ou nao disse nada. */
export function arranqueDe(pid) {
  try {
    const t = execFileSync("ps", ["-o", "lstart=", "-p", String(pid)], { encoding: "utf8", env: { ...process.env, LC_ALL: "C", TZ: "UTC0" }, stdio: ["ignore", "pipe", "ignore"] }).trim();
    return t === "" ? null : t;
  } catch {
    return null;
  }
}

/**
 * O conteudo da trava: `null` se nao existe; `{ilegivel, idadeMs, texto}` se nao tem os campos que decidem; `{erro}` se
 * nao se le (uma pasta no lugar, sem permissao) ou nao e um ficheiro (um symlink, mesmo pendente: o `link` da `EEXIST`
 * e a leitura `ENOENT`, e o ciclo voltava a tentar para sempre) — nunca se quebraria, e esperar era esperar para sempre.
 */
export function leTrava(dir) {
  const f = join(dir, TRAVA.ficheiro);
  let texto;
  let st;
  try {
    st = lstatSync(f);
    if (!st.isFile()) return { erro: "nao e um ficheiro" };
    texto = readFileSync(f, "utf8");
  } catch (err) {
    return err.code === "ENOENT" ? null : { erro: err.code ?? String(err) };
  }
  const mtime = st.mtimeMs;
  try {
    const j = JSON.parse(texto);
    if (Number.isInteger(j.pid) && j.pid > 0 && typeof j.arranque === "string") return { ...j, ino: st.ino };
  } catch {
    /* ilegivel, abaixo */
  }
  return { ilegivel: true, idadeMs: Date.now() - mtime, texto, ino: st.ino };
}

/** A mesma hora de arranque: o mesmo texto, ou duas horas lidas a menos de `TOLERANCIA_ARRANQUE_MS`. */
function mesmaHora(a, b) {
  if (a === b) return true;
  const [ta, tb] = [Date.parse(`${a} GMT`), Date.parse(`${b} GMT`)];
  return Number.isFinite(ta) && Number.isFinite(tb) && Math.abs(ta - tb) <= TOLERANCIA_ARRANQUE_MS;
}

/** O dono ainda e o mesmo processo? So `ESRCH`, ou uma hora LIDA e diferente (o pid reutilizado), dao morto. */
export function donoVivo(dono, lerArranque = arranqueDe) {
  if (!processoVivo(dono.pid)) return false;
  if (dono.arranque === DESCONHECIDO) return true;
  const agora = lerArranque(dono.pid);
  return agora === null || mesmaHora(agora, dono.arranque);
}

const mesmoDono = (a, b) => a !== null && b !== null && !a.erro && !b.erro && (a.ilegivel ? b.ilegivel === true && a.texto === b.texto : a.pid === b.pid && a.arranque === b.arranque);

/** Os `pesada.<pid>.tmp` de quem morreu entre a escrita e o `link`: ninguem mais os apagaria. */
function limpaTmpsMortos(dir) {
  for (const f of readdirSync(dir)) {
    const m = /^pesada\.(\d+)\.tmp$/.exec(f);
    if (m && !processoVivo(Number(m[1]))) {
      try {
        unlinkSync(join(dir, f));
      } catch {
        /* outro ja o apagou */
      }
    }
  }
}

function rmTmp(tmp) {
  try {
    unlinkSync(tmp);
  } catch {
    /* nao havia */
  }
}

/** Tenta tomar: o JSON inteiro num temporario NA MESMA PASTA e um `link` (atomico; aparece completo ou nao aparece). */
export function toma(dir, eu) {
  try {
    mkdirSync(dir, { recursive: true });
    limpaTmpsMortos(dir);
  } catch (err) {
    return { semTrava: err.code ?? String(err) };
  }
  const tmp = join(dir, `${TRAVA.ficheiro}.${process.pid}.tmp`);
  try {
    // Um `pesada.<o meu pid>.tmp` que ja la estava (um symlink, num `AGENT_TEMPLATE_TRAVA_DIR` partilhado) sai primeiro, e
    // o `wx` nunca segue um: escrever por cima seguia-o e reescrevia o ficheiro para onde aponta.
    rmTmp(tmp);
    try {
      writeFileSync(tmp, JSON.stringify(eu), { flag: "wx" });
    } catch (err) {
      // Um temporario que nao sai (uma pasta com o meu nome) nao e "ocupada": esperava-se para sempre por ninguem.
      return { semTrava: `${err.code ?? String(err)} no temporario` };
    }
    linkSync(tmp, join(dir, TRAVA.ficheiro));
    return { tomada: true };
  } catch (err) {
    return err.code === "EEXIST" ? { ocupada: true } : { semTrava: err.code ?? String(err) };
  } finally {
    rmTmp(tmp);
  }
}

/** Apaga `f` so se ainda for o ficheiro `ino`: outro pode te-lo trocado por um seu entretanto. */
function apagaSeFor(f, ino) {
  try {
    if (lstatSync(f).ino === ino) unlinkSync(f);
  } catch {
    /* ja saiu */
  }
}

/**
 * Apaga a trava de um dono MORTO (ou ilegivel ha mais de `ILEGIVEL_MS`), so se ainda for a que se leu: dois a ver o
 * mesmo morto, o 2.o nao apaga a trava nova do 1.o. A `.quebra` (`wx`) e a vez de quebrar; apaga-se pelo inode, para
 * nunca tirar a `.quebra` de outro (dois dentro da vez apagavam cada um a trava nova do outro). Devolve `true` se
 * quebrou, `false` se nao, e `{erro}` se a `.quebra` nao e um ficheiro (nunca sairia).
 */
export function quebraSeMorto(dir, lido, vivo = donoVivo) {
  const q = join(dir, TRAVA.quebra);
  try {
    const st = lstatSync(q); // `lstat`: uma `.quebra` que e um symlink pendente tambem envelhece (o `stat` dava ENOENT)
    // Uma pasta no lugar nunca sairia, e o dono morto ficava para sempre: diz-se, como a trava que nao e um ficheiro.
    if (!st.isFile() && !st.isSymbolicLink()) return { erro: `${TRAVA.quebra} nao e um ficheiro` };
    if (Date.now() - st.mtimeMs > QUEBRA_ABANDONADA_MS) apagaSeFor(q, st.ino);
  } catch {
    /* nao havia */
  }
  let fd;
  let ino;
  try {
    fd = openSync(q, "wx");
    ino = fstatSync(fd).ino;
  } catch {
    return false;
  }
  try {
    const deNovo = leTrava(dir);
    if (!mesmoDono(lido, deNovo)) return false;
    if (deNovo.ilegivel ? deNovo.idadeMs <= ILEGIVEL_MS : vivo(deNovo)) return false;
    // Suspenso aqui mais de 60 s, outro deu a minha `.quebra` por abandonada e tomou a vez: a `.quebra` ja nao e minha,
    // e a trava apaga-se pelo inode lido (nunca a nova de outro). Fica a janela entre o `lstat` e o `unlink`.
    if (lstatSync(q).ino !== ino) return false;
    apagaSeFor(join(dir, TRAVA.ficheiro), deNovo.ino);
    return true;
  } catch {
    return false;
  } finally {
    closeSync(fd);
    apagaSeFor(q, ino);
  }
}

/** Apaga a trava so se ainda for minha: nunca a de quem a tomou depois de uma quebra. */
export function libertaSeMinha(dir, eu) {
  const t = leTrava(dir);
  if (t !== null && !t.ilegivel && !t.erro && t.pid === eu.pid && t.arranque === eu.arranque) {
    try {
      unlinkSync(join(dir, TRAVA.ficheiro));
    } catch {
      /* ja saiu */
    }
  }
}

/** Reentrante: o dono VIVO e meu ancestral (um PID reutilizado nao conta), ou o marcador herdado aponta para ele. */
export function ehReentrante(env, dono, meus, vivo) {
  if (dono === null || dono.ilegivel || dono.erro) return false;
  // Com a hora `?` o dono conta sempre vivo: um PID reutilizado por uma shell ancestral passava por reentrante.
  if (meus.has(dono.pid) && dono.arranque !== DESCONHECIDO && vivo(dono)) return true;
  const m = /^(\d+):(.+)$/.exec(env[ENV_MARCA] ?? "");
  return m !== null && Number(m[1]) === dono.pid && m[2] === dono.arranque && vivo(dono);
}

/** O 1.o `.mjs` que um `node` corre; `null` para tudo o resto (uma shell que so o menciona nao conta). */
function scriptDoNode(args) {
  const partes = args.split(/\s+/);
  if (!/(?:^|\/)node(?:\.exe)?$/.test(partes[0])) return null;
  return partes.slice(1).find((p) => p.endsWith(".mjs")) ?? null;
}

/** Uma fixture: um ANCESTRAL (nunca o proprio) e um `node` a correr uma suite do template. */
export function fixturePor(procs, meuPid) {
  const meus = ancestrais(procs, meuPid);
  return procs.some((p) => p.pid !== meuPid && meus.has(p.pid) && SUITE.test(scriptDoNode(p.args) ?? ""));
}

/** Os pesados que fazem esperar: so os EXTERNOS e fora de vigia, menos os meus ancestrais. */
export function externos(procs, meuPid) {
  return pesados(procs, ancestrais(procs, meuPid)).filter((a) => a.externo && !a.vigia);
}

/** `--sem-esperar`: recusa em vez de esperar. */
export const semEsperar = (argv) => argv.includes("--sem-esperar");

/** O limite em minutos (aceita fracoes); `null` sem limite ou com um valor que nao e numero > 0. */
function limiteMin(valor) {
  const n = Number(valor);
  return valor !== undefined && valor !== "" && Number.isFinite(n) && n > 0 ? n : null;
}

/** A hora local (o JSON guarda-a em UTC). */
function hhmm(iso) {
  const d = new Date(typeof iso === "string" ? iso : NaN);
  return Number.isNaN(d.getTime()) ? "?" : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
/** Um campo do JSON partilhado, para o ecra: sem caracteres de controlo (um escape de terminal, uma quebra de linha). */
export const limpo = (x) => String(x).replace(/[\x00-\x1f\x7f]/g, "?").slice(0, 200);

/** Quem bloqueia, sem o comando (o de um processo alheio pode levar um token). */
function quemBloqueia(dir, dono, ext) {
  if (dono !== null && dono.ilegivel) {
    const quebra = new Date(Date.now() - dono.idadeMs + ILEGIVEL_MS).toISOString();
    return `uma trava ilegivel em ${join(dir, TRAVA.ficheiro)} (ha ${Math.round(dono.idadeMs / 60000)} min; quebra-se sozinha as ${hhmm(quebra)})`;
  }
  if (dono !== null) return `trava de ${limpo(dono.tipo ?? "?")} — PID ${dono.pid}, pasta ${limpo(dono.pasta ?? "desconhecida")}, desde ${hhmm(dono.desde)}`;
  if (ext.length === 0) return "a trava aparece e desaparece (outros a toma-la e a larga-la)";
  return ext.map((a) => `${a.tipo} — PID ${a.pid}, pasta ${pastaDe(a.pid) ?? "desconhecida"}`).join("; ");
}

/**
 * Depois de tomar: a carga com o CPU ocupado, ou um vigia aberto, AVISAM (nunca fazem esperar: o Spotlight do #799). E
 * um pesado do TEMPLATE que nao e meu ancestral tambem se diz: ou espera pela vez, ou e de uma versao anterior a trava
 * (um derivado por atualizar) e corre ao lado sem a tomar — distingui-los pedia um ficheiro por processo em espera.
 */
function avisaDepois(quem, procs, nucleosLivres, env, diz) {
  const outros = pesados(procs, ancestrais(procs, process.pid));
  const vigias = outros.filter((a) => a.externo && a.vigia).map((a) => ({ ...a, pasta: pastaDe(a.pid) }));
  // Uma suite (ou o que ela lanca, uma fixture) nao espera nem e de outra versao: fica fora.
  const semVez = outros.filter((a) => !a.externo && !SUITE.test(scriptDoNode(a.args) ?? "") && !fixturePor(procs, a.pid));
  if (semVez.length > 0) {
    diz(`  AVISO ${quem}: tenho a vez; estes do template esperam por ela, ou sao de uma versao sem a trava (anterior ao #648) e correm ao lado:`);
    for (const a of semVez) diz(`          ${a.tipo} — PID ${a.pid}`);
  }
  const nucleos = availableParallelism();
  const max = cargaMax(env.MACHINE_MAX_LOAD) ?? CARGA_MAX_DEFEITO;
  const min = minLivres(env.MACHINE_MIN_FREE_CORES, nucleos) ?? nucleos / 2;
  const carga = loadavg()[0];
  const livres = carga >= max && nucleosLivres ? nucleosLivres({ amostraMs: AMOSTRA_MS, nucleos }) : nucleos;
  const { razoes } = veredicto({ carga, max, livres, min, nucleos, achados: vigias, ocupadas: [] });
  if (razoes.length === 0) return;
  diz(`  AVISO ${quem}: tenho a vez, mas a maquina nao esta livre (segue na mesma):`);
  for (const r of razoes) diz(`          ${r.texto}`);
}

const dorme = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Espera pela vez. Volta quando pode correr (com a trava, ou sem ela por uma das razoes ditas); `--sem-esperar` sai 4
 * e o limite (`AGENT_TEMPLATE_TRAVA_MAX_MIN`) sai 6, ambos a libertar a trava. Devolve o modo, para as provas.
 */
export async function esperaVez(quem, { nucleosLivres, argv = process.argv, env = process.env, diz = console.log, ps = processosDaMaquina, lerArranque = arranqueDe } = {}) {
  if (emCI(env) && env[ENV_DIR] === undefined) return "ci";
  const pasta = pastaDaTrava(env);
  if (pasta.erro) {
    diz(`  WARN  sem trava (${pasta.erro}): ${quem} corre sem esperar pela vez`);
    return "sem-trava";
  }
  const { dir } = pasta;
  const vivo = (d) => donoVivo(d, lerArranque);
  const procs = ps();
  if (ehReentrante(env, leTrava(dir), ancestrais(procs ?? [], process.pid), vivo)) return "reentrante";
  if (procs === null) {
    diz(`  WARN  sem trava (sem ps): ${quem} corre sem esperar pela vez`);
    return "sem-trava";
  }
  if (env[ENV_DIR] === undefined && fixturePor(procs, process.pid)) return "fixture";

  const eu = { v: TRAVA.v, pid: process.pid, arranque: lerArranque(process.pid) ?? DESCONHECIDO, tipo: quem, pasta: process.cwd(), desde: new Date().toISOString() };
  const maxMin = limiteMin(env[ENV_MAX]);
  const t0 = Date.now();
  let tenho = false;
  let seguidas = 0;
  let ultimaLinha = -Infinity;
  const sinais = [];
  const tiraSinais = () => sinais.splice(0).forEach(([s, h]) => process.removeListener(s, h));
  try {
    for (;;) {
      let lido = null;
      if (!tenho) {
        const r = toma(dir, eu);
        if (r.semTrava) {
          diz(`  WARN  sem trava (${r.semTrava} em ${dir}): ${quem} corre sem esperar pela vez`);
          return "sem-trava";
        }
        if (r.tomada) {
          tenho = true;
          process.on("exit", () => libertaSeMinha(dir, eu));
        } else {
          lido = leTrava(dir);
          // Saiu entre o `toma` e a leitura: tenta-se ja — mas nunca mais de 3 seguidas sem dormir.
          if (lido === null && ++seguidas < 3) continue;
          if (lido?.erro) {
            diz(`  WARN  sem trava (${lido.erro} ao ler ${join(dir, TRAVA.ficheiro)}): ${quem} corre sem esperar pela vez`);
            return "sem-trava";
          }
          const quebra = lido === null ? false : quebraSeMorto(dir, lido, vivo);
          if (quebra?.erro) {
            diz(`  WARN  sem trava (${quebra.erro} em ${dir}): ${quem} corre sem esperar pela vez`);
            return "sem-trava";
          }
          if (quebra === true) continue;
        }
      }
      seguidas = 0;
      const agora = tenho ? (ps() ?? []) : [];
      const ext = tenho ? externos(agora, process.pid) : [];
      if (tenho && ext.length === 0) {
        env[ENV_MARCA] = `${eu.pid}:${eu.arranque}`;
        avisaDepois(quem, agora, nucleosLivres, env, diz);
        return "tomada";
      }
      // So quando se imprime: a pasta de cada externo e um `lsof` (ate 5 s), e a volta e de 2 s. As saidas abaixo sao todas
      // por `process.exit`, e o `exit` registado ao tomar e quem liberta (um sitio so).
      const linha = () => `${quem}: ${quemBloqueia(dir, lido, ext)}`;
      if (semEsperar(argv)) {
        diz(`  OCUPADA  ${linha()} (--sem-esperar)`);
        process.exit(SAIDA_TRAVA.semEsperar);
      }
      if (sinais.length === 0) {
        for (const [s, codigo] of [["SIGINT", 130], ["SIGTERM", 143]]) {
          const h = () => process.exit(codigo);
          process.on(s, h);
          sinais.push([s, h]);
        }
      }
      if (Date.now() - ultimaLinha >= LINHA_MS) {
        const ha = Math.floor((Date.now() - t0) / 60000);
        diz(`  ESPERA  ${linha()}${ha > 0 ? ` — a espera ha ${ha} min` : ""} — Ctrl-C para desistir`);
        ultimaLinha = Date.now();
      }
      const resta = maxMin === null ? Infinity : maxMin * 60000 - (Date.now() - t0);
      if (resta <= 0) {
        diz(`  LIMITE  ${quem}: ${maxMin} min a espera (${ENV_MAX}) — desisto`);
        process.exit(SAIDA_TRAVA.limite);
      }
      await dorme(Math.min(SONDA_MS, resta));
    }
  } finally {
    tiraSinais();
  }
}

/** Para o `check-machine`: o dono VIVO da trava que nao e meu ancestral, ou `null`. */
export function donoAtivo(procs, meuPid, env = process.env) {
  const pasta = pastaDaTrava(env);
  if (pasta.erro) return null;
  const dono = leTrava(pasta.dir);
  if (dono === null || dono.ilegivel || dono.erro || !donoVivo(dono)) return null;
  if (ancestrais(procs, meuPid).has(dono.pid)) return null;
  return { ...dono, tipo: limpo(dono.tipo ?? "?"), pasta: dono.pasta == null ? null : limpo(dono.pasta) };
}
