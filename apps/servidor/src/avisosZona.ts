import { type QuienOpera, nombreCorto } from './gerentesOperaciones';
import { CONDUCTOR_REAL_EN_ZONA, ZONA_REVISION_TIENDAS, olvidarSaludPanico } from './panicoZona';
import { telefonoE164 } from './sms';
import { ErrorDatos } from './validar';

/**
 * C-AVISOS-ZONA-LOCALES (12 dic 2026, Richard por Gerencia) — todos los países.
 *
 * Sus palabras: «es un mensaje que le tiene que salir es a los gerentes de operaciones de Valencia y como
 * un reporte al gerente de zona de Valencia… Yo no manejo eso porque yo no estoy allá… deberían ya
 * descentralizarse en cada punto. No centralizarlo conmigo, sino con el estado o la ciudad donde va a
 * funcionar».
 *
 * Regla: el aviso operativo de una zona le sale a quien puede resolverlo AHÍ.
 * - A los Gerentes de Operaciones de la zona, como tarea con su botón en su propio panel. Si la zona no
 *   tiene Gerentes de Operaciones, la tarea es del Gerente de Zona.
 * - Al Gerente de Zona, como reporte: qué falta y quién lo tiene.
 * - Al superadmin SOLO le sube, resumido en una sola tarjeta, si la zona no tiene ningún gerente local o
 *   si nadie lo resolvió en `PLAZO_LOCAL_HORAS`.
 * - Cada gerente ve y toca solo su zona (la de su sesión): nunca otra.
 * - El contacto de pánico se pone con el número PROPIO de quien lo acepta, con su casilla de
 *   consentimiento: nadie pone el número de otro (C-PANICO-SIN-COPIA).
 *
 * Desde cuándo está abierto cada aviso lo anota el reloj en `avisos_zona` (solo escribe cuando nace o se
 * resuelve uno). Mirar los paneles nunca escribe.
 */

export const PLAZO_LOCAL_HORAS = 24;

export type TipoAvisoZona = 'panico_sin_responsable' | 'panico_copiado' | 'zona_sin_gerente';

/** Lo que la zona necesita, en orden: primero lo que deja a alguien sin ayuda. */
export const TIPOS_AVISO_ZONA: readonly TipoAvisoZona[] = [
  'zona_sin_gerente',
  'panico_sin_responsable',
  'panico_copiado',
];

/** Quién puede resolverlo en la zona (`null` = nadie local: sube directo). */
export const QUIEN_RESUELVE: Record<TipoAvisoZona, 'local' | 'central'> = {
  panico_sin_responsable: 'local',
  panico_copiado: 'local',
  // Nombrar al Gerente de una zona es del equipo central: nadie de la zona puede hacerlo.
  zona_sin_gerente: 'central',
};

export type AvisoZona = { zonaId: string; zonaNombre: string; tipo: TipoAvisoZona };

type FilaZona = {
  id: string;
  nombre: string;
  t: string | null;
  h: string;
  gerentes: number;
};

/**
 * Las zonas que cuentan: abiertas, con al menos un conductor real que puede trabajar (C-PANICO-SOLO-REALES)
 * y fuera de la de revisión de las tiendas. `soloZona` limita a una (el panel de un gerente).
 */
async function zonasQueCuentan(db: D1Database, soloZona?: string) {
  const { results } = await db
    .prepare(
      `SELECT z.id, z.nombre, z.responsable_telefono AS t,
              COALESCE(z.responsable_heredado_de, '') AS h,
              (SELECT COUNT(*) FROM agentes a WHERE a.zona_id = z.id AND a.estado = 'activo') AS gerentes
         FROM zonas z
        WHERE z.activa = 1 AND z.id <> ?1 AND (?2 IS NULL OR z.id = ?2)
          -- Primero lo barato: solo las zonas con algo pendiente pagan la búsqueda de conductores.
          AND (length(COALESCE(z.responsable_telefono, '')) < 8
               OR COALESCE(z.responsable_heredado_de, '') <> ''
               OR NOT EXISTS (SELECT 1 FROM agentes a WHERE a.zona_id = z.id AND a.estado = 'activo'))
          AND ${CONDUCTOR_REAL_EN_ZONA}
        LIMIT 500`,
    )
    .bind(ZONA_REVISION_TIENDAS, soloZona ?? null)
    .all<FilaZona>();
  return results;
}

const avisosDeFila = (z: FilaZona): AvisoZona[] => {
  const tipos: TipoAvisoZona[] = [];
  if (Number(z.gerentes) === 0) tipos.push('zona_sin_gerente');
  if (!telefonoE164(z.t)) tipos.push('panico_sin_responsable');
  else if (z.h) tipos.push('panico_copiado');
  return tipos.map((tipo) => ({ zonaId: z.id, zonaNombre: z.nombre, tipo }));
};

/** Todos los avisos abiertos AHORA (solo lee). */
export async function avisosAbiertos(db: D1Database, soloZona?: string): Promise<AvisoZona[]> {
  return (await zonasQueCuentan(db, soloZona)).flatMap(avisosDeFila);
}

/**
 * La tarea del reloj: anota cuándo nace cada aviso y borra los resueltos. Escribe solo lo que cambió.
 * Devuelve cuántos nacieron y cuántos se resolvieron.
 */
export async function sincronizarAvisosZona(db: D1Database) {
  const ahora = await avisosAbiertos(db);
  const { results: guardados } = await db
    .prepare('SELECT zona_id, tipo FROM avisos_zona LIMIT 2000')
    .all<{ zona_id: string; tipo: string }>();
  const clave = (z: string, t: string) => `${z}\u0000${t}`;
  const abiertos = new Set(ahora.map((a) => clave(a.zonaId, a.tipo)));
  const yaEstan = new Set(guardados.map((g) => clave(g.zona_id, g.tipo)));
  const nuevos = ahora.filter((a) => !yaEstan.has(clave(a.zonaId, a.tipo)));
  const resueltos = guardados.filter((g) => !abiertos.has(clave(g.zona_id, g.tipo)));
  const sentencias = [
    ...nuevos.map((a) =>
      db
        .prepare('INSERT OR IGNORE INTO avisos_zona (zona_id, tipo) VALUES (?, ?)')
        .bind(a.zonaId, a.tipo),
    ),
    ...resueltos.map((g) =>
      db.prepare('DELETE FROM avisos_zona WHERE zona_id = ? AND tipo = ?').bind(g.zona_id, g.tipo),
    ),
  ];
  if (sentencias.length) await db.batch(sentencias);
  return { nuevos: nuevos.length, resueltos: resueltos.length };
}

/** Desde cuándo está abierto cada aviso (si el reloj todavía no lo anotó, desde ahora). */
async function desdeDe(db: D1Database, avisos: AvisoZona[]) {
  const { results } = await db
    .prepare(
      `SELECT zona_id, tipo, desde FROM avisos_zona
        WHERE zona_id IN (SELECT value FROM json_each(?)) LIMIT 2000`,
    )
    .bind(JSON.stringify([...new Set(avisos.map((a) => a.zonaId))]))
    .all<{ zona_id: string; tipo: string; desde: string }>();
  const m = new Map(results.map((r) => [`${r.zona_id}\u0000${r.tipo}`, r.desde]));
  return (a: AvisoZona) => m.get(`${a.zonaId}\u0000${a.tipo}`) ?? null;
}

/** Horas enteras desde una fecha de la base (UTC, «YYYY-MM-DD HH:MM:SS»). */
export const horasDesde = (desde: string | null, ahora = Date.now()) =>
  desde
    ? Math.max(0, Math.floor((ahora - Date.parse(`${desde.replace(' ', 'T')}Z`)) / 3_600_000))
    : 0;

export type AvisoEscalado = AvisoZona & {
  desde: string | null;
  horas: number;
  /** Por qué le llega al superadmin. */
  motivo: 'sin_gerente_local' | 'sin_atender' | 'solo_central';
};

/**
 * Lo que SÍ le sube al superadmin: resumido (una lista corta, una tarjeta). Lo demás lo resuelve la zona.
 */
export async function avisosParaCentral(
  db: D1Database,
  ahora = Date.now(),
): Promise<{ escalados: AvisoEscalado[]; enManosLocales: number }> {
  const filas = await zonasQueCuentan(db);
  const avisos = filas.flatMap(avisosDeFila);
  const desde = await desdeDe(db, avisos);
  const sinGerente = new Set(filas.filter((f) => Number(f.gerentes) === 0).map((f) => f.id));
  const escalados: AvisoEscalado[] = [];
  let enManosLocales = 0;
  for (const a of avisos) {
    const d = desde(a);
    const horas = horasDesde(d, ahora);
    const motivo =
      QUIEN_RESUELVE[a.tipo] === 'central'
        ? ('solo_central' as const)
        : sinGerente.has(a.zonaId)
          ? ('sin_gerente_local' as const)
          : horas >= PLAZO_LOCAL_HORAS
            ? ('sin_atender' as const)
            : null;
    if (motivo) escalados.push({ ...a, desde: d, horas, motivo });
    else enManosLocales += 1;
  }
  return { escalados, enManosLocales };
}

/** ¿Este aviso de esta zona ya le toca al superadmin? (la ficha del conductor lo usa) */
export async function escaladoEnZona(db: D1Database, zonaId: string, tipo: TipoAvisoZona) {
  const { escalados } = await avisosParaCentral(db);
  return escalados.some((e) => e.zonaId === zonaId && e.tipo === tipo);
}

// ───────────────────────────── El panel del gerente local ─────────────────────────────

export type TareasDeZona = {
  zona: { id: string; nombre: string } | null;
  plazoHoras: number;
  /** Lo que le toca hacer a quien está en el panel (con su botón). */
  tareas: { tipo: TipoAvisoZona; desde: string | null; horas: number }[];
  /** Solo para el Gerente de Zona: qué falta y quién lo tiene. */
  reporte: { tipo: TipoAvisoZona; horas: number; aCargo: string[] }[] | null;
  /** El contacto de pánico de la zona hoy (solo el nombre corto; nunca el número de otro). */
  contactoPanico: { nombre: string; esMio: boolean } | null;
  /** El número propio con el que se pondría (los últimos cuatro), para que sepa cuál acepta. */
  miNumeroFinal: string;
};

const marcaDe = (a: QuienOpera) => (a.operador ? `op:${a.operador.id}` : `ag:${a.id}`);
const telefonoDe = (a: QuienOpera) => (a.operador ? a.operador.telefono : a.telefono) ?? '';
const nombreDe = (a: QuienOpera) => (a.operador ? a.operador.nombre : a.nombre);

/** Lo que ve en su panel quien opera la zona (Gerente de Zona o Gerente de Operaciones). Solo lee. */
export async function tareasDeZona(db: D1Database, a: QuienOpera, ahora = Date.now()) {
  const zona = await db
    .prepare(
      `SELECT id, nombre, responsable_nombre AS rn, responsable_telefono AS t, responsable_por AS por
         FROM zonas WHERE id = ?`,
    )
    .bind(a.zona_id)
    .first<{ id: string; nombre: string; rn: string | null; t: string | null; por: string }>();
  const propio = telefonoE164(telefonoDe(a));
  const base: TareasDeZona = {
    zona: zona ? { id: zona.id, nombre: zona.nombre } : null,
    plazoHoras: PLAZO_LOCAL_HORAS,
    tareas: [],
    reporte: null,
    contactoPanico:
      zona && telefonoE164(zona.t)
        ? { nombre: nombreCorto(zona.rn || ''), esMio: zona.por === marcaDe(a) }
        : null,
    miNumeroFinal: propio ? propio.slice(-4) : '',
  };
  if (!zona) return base;
  const avisos = (await avisosAbiertos(db, zona.id)).filter(
    (x) => QUIEN_RESUELVE[x.tipo] === 'local',
  );
  const desde = await desdeDe(db, avisos);
  const { results: ops } = await db
    .prepare(
      `SELECT o.nombre FROM gerentes_operaciones o JOIN agentes g ON g.id = o.agente_id
        WHERE g.zona_id = ? AND g.estado = 'activo' AND o.estado = 'activo' LIMIT 20`,
    )
    .bind(zona.id)
    .all<{ nombre: string }>();
  const conOperaciones = ops.length > 0;
  const filas = avisos.map((x) => ({
    tipo: x.tipo,
    desde: desde(x),
    horas: horasDesde(desde(x), ahora),
  }));
  // La tarea es de los Gerentes de Operaciones; si la zona no tiene, del Gerente de Zona.
  if (a.operador || !conOperaciones) base.tareas = filas;
  if (!a.operador)
    base.reporte = filas.map((f) => ({
      tipo: f.tipo,
      horas: f.horas,
      aCargo: conOperaciones ? ops.map((o) => nombreCorto(o.nombre)) : [nombreCorto(a.nombre)],
    }));
  return base;
}

/**
 * «Ser yo el contacto de pánico de mi zona»: con su consentimiento explícito y SU número. Solo su zona.
 */
export async function ponermeComoContacto(db: D1Database, a: QuienOpera, acepto: boolean) {
  if (acepto !== true)
    throw new ErrorDatos(
      'Marca la casilla: aceptas recibir las emergencias de tu zona en tu celular.',
      'acepto',
      400,
    );
  const numero = telefonoE164(telefonoDe(a));
  if (!numero)
    throw new ErrorDatos(
      'Tu perfil no tiene un celular válido. Ponlo en tu perfil y vuelve a intentarlo.',
      'telefono',
      409,
    );
  await db
    .prepare(
      `UPDATE zonas SET responsable_nombre = ?, responsable_telefono = ?, responsable_heredado_de = '',
              responsable_por = ?, responsable_aceptado_en = datetime('now')
        WHERE id = ?`,
    )
    .bind(nombreDe(a).slice(0, 80), numero, marcaDe(a), a.zona_id)
    .run();
  olvidarSaludPanico();
}

/** Dejar de ser el contacto: solo quien se puso a sí mismo puede quitarse. */
export async function dejarDeSerContacto(db: D1Database, a: QuienOpera) {
  const r = await db
    .prepare(
      `UPDATE zonas SET responsable_nombre = '', responsable_telefono = '', responsable_por = '',
              responsable_aceptado_en = NULL
        WHERE id = ? AND responsable_por = ?`,
    )
    .bind(a.zona_id, marcaDe(a))
    .run();
  if (!r.meta?.changes)
    throw new ErrorDatos('Solo puedes quitar tu propio número de contacto.', 'contacto', 403);
  olvidarSaludPanico();
}
