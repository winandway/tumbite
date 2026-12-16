// C-MODULOS-CONGELADOS (15 dic 2026, Richard por Gerencia): «ver qué funciona hoy a la perfección…
// meterle candado, no tocar más. Y para tocarlo se tiene que decir que va a tener consecuencias».
// Versión 1.1 (15 dic, contrapropuesta externa aceptada por Gerencia): modo auditoría, dependencias,
// niveles de riesgo, nada autocertificado y emergencias que nunca frenan una restauración.
//
// docs/MODULOS-CONGELADOS.json lista cada módulo en VERDE: sus rutas, lo de riesgo bajo, sus
// dependencias (librerías, tablas, configuración y permisos), su dueño y suplente (puestos) y su riesgo.
// Un cambio a un módulo (o a una dependencia) pide, según el nivel:
//   bajo  (textos marcados)  → nada.
//   medio (lógica)           → papel docs/autorizaciones/AAAA-MM-DD-<modulo>[-<apellido>].md y un commit
//                              APARTE con «Revisado-por: <dueño|suplente|Gerencia|Richard>» y
//                              «Cambio: <sha>», de alguien que no sea el Autor del papel.
//   alto  (dinero, migraciones de sus tablas, el propio candado, descongelar) → papel y un commit aparte
//                              con «Aprobado-por: Gerencia|Richard» y «Cambio: <sha>».
// La firma cubre el commit que nombra y los anteriores del rango; un cambio posterior la deja vencida.
// Emergencia: «[emergencia: motivo]» en el commit pasa SIEMPRE. Si a las 24 horas no hay papel
// «Tipo: emergencia» con «Commit: <sha>», solo los cambios ordinarios de ESE módulo se frenan.
// Un módulo cuenta desde el cambio siguiente a congelarlo (se lee la lista del punto de partida).
// Modo «auditoria»: avisa y no frena. «bloqueo»: frena. Pasar de bloqueo a auditoría es aflojar.
// C-DUENOS-DE-MODULO (16 dic): desde los papeles del 18 dic, el dueño (o su suplente) contesta en
// «## Respuesta del dueño» qué se gana, qué puede romperse y si puede esperar a la 1.0. Si puede
// esperar, el cambio va a docs/DESPUES-DE-LA-1.0.md, salvo que Richard escriba en la cita
// «autorizo romper el congelamiento de <módulo>». La deuda de emergencias de un módulo se avisa
// siempre, pero solo frena los cambios ordinarios de ESE módulo.
//
// Uso en la nube: node scripts/verify/modulosCongelados.mjs <desde> <hasta>
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-non-literal-regexp, security/detect-object-injection -- rutas y patrones fijos del repositorio (la lista de módulos y la carpeta de autorizaciones), nunca de un usuario */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

export const LISTA = 'docs/MODULOS-CONGELADOS.json';
export const CARPETA_AUTORIZACIONES = 'docs/autorizaciones/';
export const PLAZO_EMERGENCIA_MS = 24 * 3600_000;
/** Archivos donde vive el esquema de la base: un cambio ahí que nombra una tabla del módulo es una migración. */
export const ARCHIVOS_ESQUEMA = [
  'schema.sql',
  'apps/servidor/src/esquema*.ts',
  'apps/servidor/src/migraciones/**',
];
const EMERGENCIA = /\[emergencia:\s*([^\]]{8,})\]/i;
const NOMBRE = /^docs\/autorizaciones\/(\d{4}-\d{2}-\d{2})-([a-z0-9-]+)\.md$/;
const AUTORIDAD = /^(Richard|Gerencia)\b/;
export const SECCIONES = [
  'Qué se cambia',
  'Por qué',
  'Riesgo y consecuencias',
  'Cómo se vuelve atrás',
];
const MINIMO_SECCION = 20;
/** Los papeles fechados desde este día llevan la respuesta del dueño (los anteriores no la pedían). */
export const RESPUESTA_DESDE = '2026-12-18';
export const SECCION_DUENO = 'Respuesta del dueño';
const ORDEN = { bajo: 0, medio: 1, alto: 2 };
const mayor = (a, b) => (a && ORDEN[a] >= ORDEN[b] ? a : b);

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

const algun = (globs, ruta) => (globs ?? []).some((g) => coincide(g, ruta));
const esDelModulo = (m, ruta) => algun(m.rutas, ruta) && !algun(m.excluir, ruta);

/** Los módulos congelados a los que pertenece una ruta (sin contar dependencias). */
export function modulosDeRuta(lista, ruta) {
  return (lista?.modulos ?? []).filter((m) => esDelModulo(m, ruta)).map((m) => m.id);
}

/** ¿Alguna línea agregada o quitada del parche nombra una de las tablas? «saldo_*» vale por prefijo. */
export function tocaTablas(parche, tablas) {
  if (!parche?.length || !tablas?.length) return false;
  const res = tablas.map((t) =>
    t.endsWith('*')
      ? new RegExp(`\\b${t.slice(0, -1).replace(/[^a-z0-9_]/g, '')}[a-z0-9_]*\\b`, 'i')
      : new RegExp(`\\b${t.replace(/[^a-z0-9_]/g, '')}\\b`, 'i'),
  );
  return parche.some((l) => /^[+-]/.test(l) && res.some((r) => r.test(l)));
}

/**
 * Qué módulos toca un commit y con qué nivel de riesgo: { id: 'bajo' | 'medio' | 'alto' }.
 * `commit.parche`: las líneas +/- de los archivos de esquema (las arma la línea de comandos).
 */
export function nivelesDelCommit(lista, commit) {
  const niveles = {};
  for (const m of lista?.modulos ?? []) {
    let nivel = null;
    for (const a of commit.archivos) {
      const propio = esDelModulo(m, a);
      const dependencia = !propio && algun(m.dependencias?.rutas, a);
      if (!propio && !dependencia) continue;
      nivel = mayor(nivel, algun(m.bajo, a) ? 'bajo' : m.riesgo === 'alto' ? 'alto' : 'medio');
    }
    if (
      commit.archivos.some((a) => algun(ARCHIVOS_ESQUEMA, a)) &&
      tocaTablas(commit.parche, m.dependencias?.tablas)
    )
      nivel = 'alto';
    if (nivel) niveles[m.id] = nivel;
  }
  return niveles;
}

function campo(texto, nombre) {
  const m = new RegExp(`^[ \\t]*${nombre}:[ \\t]*(.*)$`, 'mi').exec(texto);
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

/**
 * La respuesta del dueño en un papel normal desde RESPUESTA_DESDE. Devuelve lo que está mal, o null.
 * `def`: el módulo de la lista (dueño y suplente).
 */
export function revisarRespuestaDueno(papel, def, cambiadoMs = 0) {
  if (papel.tipo !== 'normal') return null;
  // Fechar el papel hacia atrás no lo libra: también cuenta el día del cambio (hora de Michigan).
  const cambioNuevo = cambiadoMs >= Date.parse(`${RESPUESTA_DESDE}T00:00:00-05:00`);
  if (papel.fecha < RESPUESTA_DESDE && !cambioNuevo) return null;
  const respuesta = seccion(papel.texto, SECCION_DUENO);
  const gana = campo(respuesta, 'Qué gana');
  const rompe = campo(respuesta, 'Qué puede romper');
  const espera = campo(respuesta, '¿Puede esperar a la 1\\.0\\?').toLowerCase();
  const puede = /^(sí|si|no)(?![a-záéíóúñ])/.exec(espera)?.[1];
  if (gana.length < 10 || rompe.length < 10 || !puede)
    return (
      `${papel.archivo}: falta «## ${SECCION_DUENO}» con «Qué gana:», «Qué puede romper:» y ` +
      '«¿Puede esperar a la 1.0?:» (sí o no), contestadas por el dueño.'
    );
  const contesta = campo(respuesta, 'Contesta');
  if (
    ![def.dueño, def.suplente].filter(Boolean).includes(contesta) ||
    contesta.toLowerCase() === papel.autor.toLowerCase()
  )
    return `${papel.archivo}: «Contesta:» tiene que ser ${def.dueño} o ${def.suplente}, y nunca el autor.`;
  if (puede === 'no') return null;
  const frase = `autorizo romper el congelamiento de ${papel.modulo}`;
  const cita = campo(papel.texto, 'Cita').toLowerCase();
  const dicha = new RegExp(`${frase}(?![a-z0-9-])`).test(cita);
  if (/^Richard\b/.test(campo(papel.texto, 'Ordenó')) && dicha) return null;
  return (
    `${papel.archivo}: el dueño dice que puede esperar: va a docs/DESPUES-DE-LA-1.0.md. ` +
    `Solo pasa si Richard escribe «${frase}».`
  );
}

/** Revisa que un papel diga todo lo que Richard pidió y quién es su autor. */
export function validarAutorizacion(texto) {
  const faltan = [];
  const modulo = campo(texto, 'Módulo');
  const tipo = campo(texto, 'Tipo').toLowerCase();
  const autor = campo(texto, 'Autor');
  // «Ordenó» (desde la 1.1); «Aprobó» se acepta en los papeles anteriores.
  const ordeno = campo(texto, 'Ordenó') || campo(texto, 'Aprobó');
  const cita = /«([^»]*)»/.exec(campo(texto, 'Cita'))?.[1]?.trim() ?? '';
  const commit = campo(texto, 'Commit');
  if (!/^[a-z0-9-]+$/.test(modulo)) faltan.push('Módulo');
  if (!['normal', 'emergencia'].includes(tipo)) faltan.push('Tipo (normal o emergencia)');
  if (autor.length < 3) faltan.push('Autor (la sesión o el puesto que hizo el cambio)');
  if (!AUTORIDAD.test(ordeno)) faltan.push('Ordenó (Richard o Gerencia)');
  if (cita.length < 4 || /^[.…_\s-]+$/.test(cita)) faltan.push('Cita «…» con sus palabras');
  for (const s of SECCIONES) if (seccion(texto, s).length < MINIMO_SECCION) faltan.push(`## ${s}`);
  if (tipo === 'emergencia' && !/^[0-9a-f]{7,40}$/i.test(commit))
    faltan.push('Commit: <sha> de la emergencia');
  return { ok: faltan.length === 0, faltan, modulo, tipo, autor, commit: commit.toLowerCase() };
}

/**
 * Módulos que el cambio afloja: los que desaparecen de la lista o pierden rutas, dependencias o
 * tablas, ganan exclusiones o rutas de riesgo bajo, o bajan de riesgo. Pasar de bloqueo a auditoría
 * afloja el módulo «candado».
 */
export function modulosAflojados(antes, despues) {
  const nuevo = new Map((despues?.modulos ?? []).map((m) => [m.id, m]));
  const pierde = (a = [], d = []) => a.some((x) => !d.includes(x));
  const ids = (antes?.modulos ?? [])
    .filter((m) => {
      const d = nuevo.get(m.id);
      if (!d) return true;
      return (
        pierde(m.rutas, d.rutas) ||
        pierde(d.excluir, m.excluir) ||
        pierde(d.bajo, m.bajo) ||
        pierde(m.dependencias?.rutas, d.dependencias?.rutas) ||
        pierde(m.dependencias?.tablas, d.dependencias?.tablas) ||
        ORDEN[d.riesgo ?? 'medio'] < ORDEN[m.riesgo ?? 'medio']
      );
    })
    .map((m) => m.id);
  if (antes?.modo === 'bloqueo' && despues?.modo !== 'bloqueo' && !ids.includes('candado'))
    ids.push('candado');
  return ids;
}

function autorizacionesValidas(autorizaciones) {
  const validas = [];
  const errores = [];
  for (const a of autorizaciones) {
    const nombre = NOMBRE.exec(a.archivo);
    const v = validarAutorizacion(a.texto);
    if (!nombre) {
      errores.push(
        `${a.archivo}: el nombre tiene que ser docs/autorizaciones/AAAA-MM-DD-<modulo>[-<apellido>].md.`,
      );
      continue;
    }
    if (!v.ok) {
      errores.push(`${a.archivo}: papel incompleto, le falta: ${v.faltan.join(', ')}.`);
      continue;
    }
    if (nombre[2] !== v.modulo && !nombre[2].startsWith(`${v.modulo}-`)) {
      errores.push(
        `${a.archivo}: el nombre dice «${nombre[2]}» y adentro dice «Módulo: ${v.modulo}».`,
      );
      continue;
    }
    validas.push({ ...v, archivo: a.archivo, fecha: nombre[1], texto: a.texto });
  }
  return { validas, errores };
}

/** Las firmas de un commit: [{ tipo: 'Revisado-por' | 'Aprobado-por', quien, cambios: [sha] }]. */
function firmasDe(c) {
  const quien = (n) => campo(c.mensaje ?? '', n);
  const cambios = [...(c.mensaje ?? '').matchAll(/^\s*Cambio:\s*([0-9a-f]{7,40})\s*$/gim)].map(
    (x) => x[1].toLowerCase(),
  );
  return ['Aprobado-por', 'Revisado-por']
    .filter((t) => quien(t))
    .map((tipo) => ({ tipo, quien: quien(tipo), cambios, sha: c.sha }));
}

const mismoSha = (a, b) => a.startsWith(b) || b.startsWith(a);

/**
 * Revisa un rango de commits (del más nuevo al más viejo, como los da git). `commits`:
 * [{ sha, mensaje, archivos, parche? }]. `autorizaciones`: los papeles agregados o cambiados en el
 * rango. `deuda`: [{ modulo, sha }] de emergencias sin papel. `esAncestro(viejo, nuevo)`: por defecto,
 * el orden de la lista. Devuelve los problemas (vacío = en regla).
 */
export function revisar({
  modulos,
  modulosAntes,
  commits,
  autorizaciones,
  deuda = [],
  esAncestro,
}) {
  const { validas, errores } = autorizacionesValidas(autorizaciones);
  const vigentes = modulosAntes ?? modulos;
  const pos = new Map(commits.map((c, i) => [c.sha, i]));
  const ancestro =
    esAncestro ??
    ((viejo, nuevo) => {
      const iv = pos.get(viejo);
      const ini = [...pos.keys()].find((s) => mismoSha(s, nuevo));
      return iv !== undefined && ini !== undefined && iv >= pos.get(ini);
    });

  // Por módulo: el nivel más alto y los commits ordinarios que lo tocan.
  const tocados = new Map();
  const anotar = (id, nivel, sha) => {
    const t = tocados.get(id) ?? { nivel: null, shas: [] };
    t.nivel = mayor(t.nivel, nivel);
    if (sha) t.shas.push(sha);
    tocados.set(id, t);
  };
  for (const c of commits) {
    if (EMERGENCIA.test(c.mensaje ?? '')) continue;
    for (const [id, nivel] of Object.entries(nivelesDelCommit(vigentes, c)))
      anotar(id, nivel, c.sha);
  }
  if (commits.some((c) => !EMERGENCIA.test(c.mensaje ?? '') && c.archivos.includes(LISTA))) {
    const tocaLista = commits.find((c) => c.archivos.includes(LISTA));
    for (const id of modulosAflojados(modulosAntes, modulos)) anotar(id, 'alto', tocaLista.sha);
  }

  const definicion = new Map(
    [...(modulos?.modulos ?? []), ...(vigentes?.modulos ?? [])].map((m) => [m.id, m]),
  );
  const firmas = commits.flatMap(firmasDe);

  for (const [id, { nivel, shas }] of tocados) {
    const def = definicion.get(id) ?? { id };
    const enDeuda = deuda.filter((d) => d.modulo === id);
    if (enDeuda.length) {
      errores.push(
        `El módulo «${id}» tiene emergencias sin su papel (${enDeuda.map((d) => d.sha.slice(0, 10)).join(', ')}): ` +
          'sus cambios ordinarios esperan a que llegue. Las emergencias siguen pasando.',
      );
      continue;
    }
    if (nivel === 'bajo') continue;
    const papeles = validas.filter((v) => v.modulo === id);
    if (!papeles.length) {
      errores.push(
        `El módulo congelado «${id}» (riesgo ${nivel}) se toca sin papel escrito. Copia ` +
          `docs/autorizaciones/PLANTILLA.md a docs/autorizaciones/AAAA-MM-DD-${id}.md y llénalo.`,
      );
      continue;
    }
    const cambiadoMs = Math.max(
      0,
      ...commits.filter((c) => shas.includes(c.sha)).map((c) => c.fechaMs ?? 0),
    );
    const sinRespuesta = papeles
      .map((p) => revisarRespuestaDueno(p, def, cambiadoMs))
      .filter(Boolean);
    if (sinRespuesta.length) {
      errores.push(...sinRespuesta);
      continue;
    }
    const autores = new Set(papeles.map((p) => p.autor.toLowerCase()));
    const permitidos =
      nivel === 'alto'
        ? (f) => f.tipo === 'Aprobado-por' && AUTORIDAD.test(f.quien)
        : (f) =>
            AUTORIDAD.test(f.quien) || [def.dueño, def.suplente].filter(Boolean).includes(f.quien);
    const tocan = new Set(shas);
    const validasFirma = firmas.filter((f) => !tocan.has(f.sha) && permitidos(f));
    const autocertificadas = validasFirma.filter((f) => autores.has(f.quien.toLowerCase()));
    const buenas = validasFirma.filter((f) => !autores.has(f.quien.toLowerCase()));
    const requisito =
      nivel === 'alto'
        ? '«Aprobado-por: Gerencia» (o Richard)'
        : `«Revisado-por: ${def.dueño ?? 'su dueño'}» (o su suplente, Gerencia o Richard)`;
    if (!buenas.length) {
      errores.push(
        autocertificadas.length
          ? `El módulo «${id}»: quien firma (${autocertificadas[0].quien}) es el autor del papel; nadie se aprueba a sí mismo.`
          : `El módulo «${id}» (riesgo ${nivel}) tiene papel pero le falta, en un commit aparte, ${requisito} con «Cambio: <sha>».`,
      );
      continue;
    }
    const sinCubrir = shas.filter(
      (s) => !buenas.some((f) => f.cambios.some((cambio) => ancestro(s, cambio))),
    );
    if (sinCubrir.length)
      errores.push(
        `El módulo «${id}»: la firma no cubre ${sinCubrir.map((s) => s.slice(0, 10)).join(', ')} ` +
          '(nombra otro commit o el cambio llegó después de firmar). Hace falta una firma nueva que lo nombre.',
      );
  }
  return errores;
}

/**
 * Emergencias sobre módulos congelados de hace más de 24 horas sin su papel de tipo emergencia que
 * cite el commit. `autorizaciones`: TODAS las del repositorio. Devuelve [{ modulo, sha, texto }].
 */
export function deudaEmergencias({ modulos, commits, autorizaciones, ahoraMs }) {
  const { validas } = autorizacionesValidas(autorizaciones);
  const citados = validas.filter((v) => v.tipo === 'emergencia').map((v) => v.commit);
  const deuda = [];
  for (const c of commits) {
    if (!EMERGENCIA.test(c.mensaje ?? '')) continue;
    if (ahoraMs - c.fechaMs <= PLAZO_EMERGENCIA_MS) continue;
    if (citados.some((s) => s.length >= 7 && c.sha.toLowerCase().startsWith(s))) continue;
    for (const modulo of Object.keys(nivelesDelCommit(modulos, c)))
      deuda.push({
        modulo,
        sha: c.sha,
        texto:
          `La emergencia ${c.sha.slice(0, 10)} tocó «${modulo}» hace más de 24 horas sin su papel ` +
          `(Tipo: emergencia, Commit: ${c.sha.slice(0, 10)}): los cambios ordinarios de ese módulo esperan.`,
      });
  }
  return deuda;
}

/**
 * Cómo termina la corrida: en auditoría avisa y sale bien; en bloqueo, frena. `avisos` se muestran y
 * nunca frenan (la deuda de emergencias: a quien la toca ya lo frena `revisar`).
 */
export function salida(problemas, modo, avisos = []) {
  const auditoria = modo !== 'bloqueo';
  return {
    codigo: auditoria || !problemas.length ? 0 : 1,
    lineas: [
      ...avisos.map((a) => `::warning::C-MODULOS-CONGELADOS (deuda, no frena a los demás): ${a}`),
      ...problemas.map((p) =>
        auditoria
          ? `::warning::C-MODULOS-CONGELADOS (modo auditoría, no frena): ${p}`
          : `::error::C-MODULOS-CONGELADOS: ${p}`,
      ),
    ],
  };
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
  return shas.map((sha) => {
    const archivos = git('show', '--name-only', '--format=', sha).split('\n').filter(Boolean);
    const esquema = archivos.filter((a) => algun(ARCHIVOS_ESQUEMA, a));
    return {
      sha,
      mensaje: git('log', '-1', '--format=%B', sha),
      archivos,
      parche: esquema.length
        ? git('show', '--format=', '--unified=0', sha, '--', ...esquema)
            .split('\n')
            .filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l))
        : [],
      fechaMs: Number(git('log', '-1', '--format=%ct', sha)) * 1000,
    };
  });
}

function jsonEn(ref) {
  try {
    return JSON.parse(git('show', `${ref}:${LISTA}`));
  } catch {
    return { modo: 'auditoria', modulos: [] };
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

const esAncestroGit = (viejo, nuevo) => {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', viejo, nuevo], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const [desde, hasta = 'HEAD'] = process.argv.slice(2);
  const modulos = JSON.parse(readFileSync(LISTA, 'utf8'));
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
  const deuda = deudaEmergencias({
    modulos,
    commits: recientes.length ? leerCommits(['--no-walk', ...recientes]) : [],
    autorizaciones: autorizacionesDelDisco(),
    ahoraMs: Date.now(),
  });
  const problemas = [];
  if (desde && !/^0+$/.test(desde)) {
    const commits = leerCommits([`${desde}..${hasta}`]);
    const cambiadas = new Set(commits.flatMap((c) => c.archivos).filter((a) => NOMBRE.test(a)));
    const autorizaciones = autorizacionesDelDisco().filter((a) => cambiadas.has(a.archivo));
    problemas.push(
      ...revisar({
        modulos,
        modulosAntes: jsonEn(desde),
        commits,
        autorizaciones,
        deuda,
        esAncestro: esAncestroGit,
      }),
    );
  } else {
    console.log('modulos-congelados: sin rango (primera corrida), solo se revisa la deuda.');
  }
  // El modo que manda es el del punto de partida: un cambio no se pone a sí mismo en auditoría.
  const modo = desde && !/^0+$/.test(desde) ? (jsonEn(desde).modo ?? modulos.modo) : modulos.modo;
  const { codigo, lineas } = salida(
    [...new Set(problemas)],
    modo,
    deuda.map((d) => d.texto),
  );
  for (const l of lineas) console.error(l);
  if (!lineas.length)
    console.log(
      `modulos-congelados: ${modulos.modulos.length} módulos congelados (modo ${modulos.modo}), todo en regla.`,
    );
  process.exit(codigo);
}
