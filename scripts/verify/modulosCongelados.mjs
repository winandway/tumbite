// C-MODULOS-CONGELADOS (15 dic 2026, Richard por Gerencia): «ver qué funciona hoy a la perfección…
// meterle candado, no tocar más. Y para tocarlo se tiene que decir que va a tener consecuencias».
//
// docs/MODULOS-CONGELADOS.json lista las rutas de cada módulo en VERDE. Un cambio que toca una de esas
// rutas necesita, en el mismo cambio, una autorización escrita docs/autorizaciones/AAAA-MM-DD-<modulo>.md
// (qué se cambia, por qué, riesgo y consecuencias, cómo se vuelve atrás, quién aprobó y su cita).
// Emergencia: «[emergencia: motivo]» en el mensaje del commit deja pasar, pero su autorización de tipo
// emergencia (con «Commit: <sha>») tiene que llegar en 24 horas; si no, toda verificación falla.
// Quitar un módulo o una ruta de la lista (descongelar) también pide autorización de ese módulo.
//
// Uso en la nube: node scripts/verify/modulosCongelados.mjs <desde> <hasta>
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-non-literal-regexp, security/detect-object-injection -- rutas y patrones fijos del repositorio (la lista de módulos y la carpeta de autorizaciones), nunca de un usuario */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

export const LISTA = 'docs/MODULOS-CONGELADOS.json';
export const CARPETA_AUTORIZACIONES = 'docs/autorizaciones/';
export const PLAZO_EMERGENCIA_MS = 24 * 3600_000;
const EMERGENCIA = /\[emergencia:\s*([^\]]{8,})\]/i;
const NOMBRE = /^docs\/autorizaciones\/(\d{4}-\d{2}-\d{2})-([a-z0-9-]+)\.md$/;
export const SECCIONES = [
  'Qué se cambia',
  'Por qué',
  'Riesgo y consecuencias',
  'Cómo se vuelve atrás',
];
const MINIMO_SECCION = 20;

const cacheRegex = new Map();
/** Glob sencillo: «**» cualquier cosa (con barras), «*» dentro de una carpeta, «{a,b}» alternativas. */
export function coincide(glob, ruta) {
  let re = cacheRegex.get(glob);
  if (!re) {
    let s = '';
    for (let i = 0; i < glob.length; i++) {
      const c = glob[i];
      if (c === '*' && glob[i + 1] === '*') {
        s += '.*';
        i++;
        if (glob[i + 1] === '/') i++;
      } else if (c === '*') s += '[^/]*';
      else if (c === '{') s += '(?:';
      else if (c === '}') s += ')';
      else if (c === ',') s += '|';
      else s += c.replace(/[.+?^$()|[\]\\]/g, '\\$&');
    }
    re = new RegExp(`^${s}$`);
    cacheRegex.set(glob, re);
  }
  return re.test(ruta);
}

/** Los módulos congelados a los que pertenece una ruta. */
export function modulosDeRuta(lista, ruta) {
  return (lista?.modulos ?? [])
    .filter(
      (m) =>
        m.rutas.some((g) => coincide(g, ruta)) && !(m.excluir ?? []).some((g) => coincide(g, ruta)),
    )
    .map((m) => m.id);
}

function campo(texto, nombre) {
  const m = new RegExp(`^\\s*${nombre}:\\s*(.*)$`, 'mi').exec(texto);
  return m ? m[1].trim() : '';
}

function seccion(texto, titulo) {
  const partes = texto.split(/^##\s+/m);
  const p = partes.find((x) => x.split('\n')[0].trim().toLowerCase() === titulo.toLowerCase());
  if (!p) return '';
  return p
    .split('\n')
    .slice(1)
    .join('\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();
}

/** Revisa que una autorización escrita diga todo lo que Richard pidió. */
export function validarAutorizacion(texto) {
  const faltan = [];
  const modulo = campo(texto, 'Módulo');
  const tipo = campo(texto, 'Tipo').toLowerCase();
  const aprobo = campo(texto, 'Aprobó');
  const cita = /«([^»]*)»/.exec(campo(texto, 'Cita'))?.[1]?.trim() ?? '';
  const commit = campo(texto, 'Commit');
  if (!/^[a-z0-9-]+$/.test(modulo)) faltan.push('Módulo');
  if (!['normal', 'emergencia'].includes(tipo)) faltan.push('Tipo (normal o emergencia)');
  if (!/^(Richard|Gerencia)\b/.test(aprobo)) faltan.push('Aprobó (Richard o Gerencia)');
  if (cita.length < 4 || /^[.…_\s-]+$/.test(cita)) faltan.push('Cita «…» con sus palabras');
  for (const s of SECCIONES) if (seccion(texto, s).length < MINIMO_SECCION) faltan.push(`## ${s}`);
  if (tipo === 'emergencia' && !/^[0-9a-f]{7,40}$/i.test(commit))
    faltan.push('Commit: <sha> de la emergencia');
  return { ok: faltan.length === 0, faltan, modulo, tipo, commit: commit.toLowerCase() };
}

/** Módulos que el cambio afloja: los que desaparecen de la lista o pierden rutas, o ganan exclusiones. */
export function modulosAflojados(antes, despues) {
  const nuevo = new Map((despues?.modulos ?? []).map((m) => [m.id, m]));
  return (antes?.modulos ?? [])
    .filter((m) => {
      const d = nuevo.get(m.id);
      if (!d) return true;
      if (m.rutas.some((r) => !d.rutas.includes(r))) return true;
      return (d.excluir ?? []).some((e) => !(m.excluir ?? []).includes(e));
    })
    .map((m) => m.id);
}

function autorizacionesValidas(autorizaciones) {
  const validas = [];
  const errores = [];
  for (const a of autorizaciones) {
    const nombre = NOMBRE.exec(a.archivo);
    const v = validarAutorizacion(a.texto);
    if (!nombre) {
      errores.push(
        `${a.archivo}: el nombre tiene que ser docs/autorizaciones/AAAA-MM-DD-<modulo>.md.`,
      );
      continue;
    }
    if (!v.ok) {
      errores.push(`${a.archivo}: autorización incompleta, le falta: ${v.faltan.join(', ')}.`);
      continue;
    }
    // AAAA-MM-DD-<modulo>.md o AAAA-MM-DD-<modulo>-<apellido>.md (dos papeles del mismo módulo el mismo día).
    if (nombre[2] !== v.modulo && !nombre[2].startsWith(`${v.modulo}-`)) {
      errores.push(
        `${a.archivo}: el nombre dice «${nombre[2]}» y adentro dice «Módulo: ${v.modulo}».`,
      );
      continue;
    }
    validas.push({ ...v, archivo: a.archivo });
  }
  return { validas, errores };
}

/**
 * Revisa un rango de commits. `commits`: [{ sha, mensaje, archivos }]. `autorizaciones`: las
 * autorizaciones agregadas o cambiadas en el mismo rango, [{ archivo, texto }]. Devuelve los errores.
 */
export function revisar({ modulos, modulosAntes, commits, autorizaciones }) {
  const { validas, errores } = autorizacionesValidas(autorizaciones);
  const autorizados = new Set(validas.map((v) => v.modulo));
  // Los módulos tocados por commits que NO son emergencias.
  const tocados = new Map();
  const union = { modulos: [...(modulosAntes?.modulos ?? []), ...(modulos?.modulos ?? [])] };
  for (const c of commits) {
    if (EMERGENCIA.test(c.mensaje ?? '')) continue;
    for (const a of c.archivos) {
      for (const id of modulosDeRuta(union, a)) {
        if (!tocados.has(id)) tocados.set(id, new Set());
        tocados.get(id).add(a);
      }
    }
  }
  const tocaLista = commits.some(
    (c) => !EMERGENCIA.test(c.mensaje ?? '') && c.archivos.includes(LISTA),
  );
  if (tocaLista) {
    for (const id of modulosAflojados(modulosAntes, modulos)) {
      if (!tocados.has(id)) tocados.set(id, new Set());
      tocados.get(id).add(`${LISTA} (se descongela)`);
    }
  }
  for (const [id, archivos] of tocados) {
    if (autorizados.has(id)) continue;
    const lista = [...archivos].slice(0, 5).join(', ');
    errores.push(
      `El módulo congelado «${id}» se toca sin autorización escrita (${lista}). ` +
        `Copia docs/autorizaciones/PLANTILLA.md a docs/autorizaciones/AAAA-MM-DD-${id}.md y llénala ` +
        'con qué se cambia, por qué, el riesgo, cómo se vuelve atrás y la cita de Richard o Gerencia.',
    );
  }
  return errores;
}

/**
 * Emergencias sobre módulos congelados que pasaron hace más de 24 horas sin su autorización de tipo
 * emergencia que cite el commit. `autorizaciones`: TODAS las del repositorio.
 */
export function deudaEmergencias({ modulos, commits, autorizaciones, ahoraMs }) {
  const { validas } = autorizacionesValidas(autorizaciones);
  const citados = validas.filter((v) => v.tipo === 'emergencia').map((v) => v.commit);
  const deuda = [];
  for (const c of commits) {
    if (!EMERGENCIA.test(c.mensaje ?? '')) continue;
    const ids = [...new Set(c.archivos.flatMap((a) => modulosDeRuta(modulos, a)))];
    if (!ids.length) continue;
    if (ahoraMs - c.fechaMs <= PLAZO_EMERGENCIA_MS) continue;
    if (citados.some((s) => s.length >= 7 && c.sha.toLowerCase().startsWith(s))) continue;
    deuda.push(
      `La emergencia ${c.sha.slice(0, 10)} tocó el módulo congelado «${ids.join(', ')}» hace más de 24 horas ` +
        `y todavía no tiene su autorización escrita (Tipo: emergencia, Commit: ${c.sha.slice(0, 10)}).`,
    );
  }
  return deuda;
}

// ——— Lectura del repositorio (solo en la línea de comandos) ———

const git = (...a) =>
  execFileSync('git', a, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

function leerCommits(rango) {
  const shas = git('rev-list', '--no-merges', ...rango)
    .split('\n')
    .filter(Boolean);
  return shas.map((sha) => ({
    sha,
    mensaje: git('log', '-1', '--format=%B', sha),
    archivos: git('show', '--name-only', '--format=', sha).split('\n').filter(Boolean),
    fechaMs: Number(git('log', '-1', '--format=%ct', sha)) * 1000,
  }));
}

function jsonEn(ref) {
  try {
    return JSON.parse(git('show', `${ref}:${LISTA}`));
  } catch {
    return { modulos: [] };
  }
}

function autorizacionesDelDisco() {
  if (!existsSync(CARPETA_AUTORIZACIONES)) return [];
  return readdirSync(CARPETA_AUTORIZACIONES)
    .filter((f) => /^\d{4}-\d{2}-\d{2}-.+\.md$/.test(f))
    .map((f) => ({
      archivo: CARPETA_AUTORIZACIONES + f,
      texto: readFileSync(CARPETA_AUTORIZACIONES + f, 'utf8'),
    }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [desde, hasta = 'HEAD'] = process.argv.slice(2);
  const modulos = JSON.parse(readFileSync(LISTA, 'utf8'));
  const errores = [];
  if (desde && !/^0+$/.test(desde)) {
    const commits = leerCommits([`${desde}..${hasta}`]);
    const cambiadas = new Set(commits.flatMap((c) => c.archivos).filter((a) => NOMBRE.test(a)));
    const autorizaciones = autorizacionesDelDisco().filter((a) => cambiadas.has(a.archivo));
    errores.push(...revisar({ modulos, modulosAntes: jsonEn(desde), commits, autorizaciones }));
  } else {
    console.log(
      'modulos-congelados: sin rango (primera corrida), solo se revisa la deuda de emergencias.',
    );
  }
  // La deuda de emergencias mira los últimos 30 días de la historia, venga de donde venga el cambio.
  const recientes = git(
    'log',
    '--no-merges',
    '--since=30.days',
    '-i',
    '--grep=\\[emergencia:',
    '--format=%H',
    hasta,
  )
    .split('\n')
    .filter(Boolean);
  const conEmergencia = recientes.length ? leerCommits(['--no-walk', ...recientes]) : [];
  errores.push(
    ...deudaEmergencias({
      modulos,
      commits: conEmergencia,
      autorizaciones: autorizacionesDelDisco(),
      ahoraMs: Date.now(),
    }),
  );
  if (errores.length) {
    for (const e of errores) console.error(`C-MODULOS-CONGELADOS: ${e}`);
    process.exit(1);
  }
  console.log(
    `modulos-congelados: ${modulos.modulos.length} módulos congelados, ningún cambio sin su autorización.`,
  );
}
