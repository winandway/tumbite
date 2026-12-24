import { delVehiculo } from './seguimientoZona';
import { type QuienOpera, nombreCorto } from './gerentesOperaciones';
import { correoNoDePruebaSql } from './correosDePrueba';
import { type PublicoGrupo, leerEnlaceGrupo, sentenciaGrupoPublico } from './grupoZona';
import { puedeKyc } from './palancaKyc';
import { SQL_COMERCIO_POR_APROBAR } from './pendientesUnicos';
import { CONDUCTOR_REAL_EN_ZONA, ZONA_REVISION_TIENDAS } from './panicoZona';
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
 *
 * Segunda parte (12 dic 2026, Gerencia aprueba el inventario: «cada aviso va al gerente de su ciudad»):
 * - Conductores nuevos de la zona con la verificación sin completar (falta su documento o su cara, el
 *   equipo pidió una foto de nuevo, o no tiene vehículo): tarea de los Gerentes de Operaciones con la
 *   palanca «Puede verificar conductores» (`puedeKyc`, C-PALANCA-KYC) encendida; si ninguno la tiene, del
 *   Gerente de Zona si él la tiene. Lo completan en persona con la pantalla de siempre (nunca aprueban:
 *   aprobar sigue siendo del equipo de Divoox). Al centro, a las 48 horas, solo los conductores que
 *   llevan ese tiempo esperando. Cuentan los conductores reales que se registraron en los últimos
 *   `VENTANA_VERIFICACION_DIAS` días.
 * - La zona con conductores y sin el grupo de WhatsApp cargado: tarea del Gerente de Zona, que pega el
 *   enlace ahí mismo. Al centro, a las 72 horas.
 * - Caja, retiros y fondo bajo siguen en el centro (es dinero); zona sin gerente, también.
 *
 * Tercera parte (12 dic 2026, Richard por Gerencia: «cuando haya un comercio allí, a mí me salga que hay
 * uno, que hay dos…»): cada comercio nuevo por aprobar de la zona es tarea del Gerente de Zona, que lo
 * llama y lo ayuda a completar lo que le falta (aprobar sigue siendo del equipo de Divoox). Al centro a
 * las 24 horas, o enseguida si la zona no tiene Gerente. Cuenta con la misma condición que el menú
 * «Comercios» del superadmin (C-PENDIENTE-UNA-FUENTE).
 */

/** El plazo del pánico (el primero que se hizo); cada aviso tiene el suyo en `PLAZO_HORAS`. */
export const PLAZO_LOCAL_HORAS = 24;

// C-SIN-AVISO-PANICO-SIN-RESPONSABLE (15 dic 2026, orden de Richard: «no lo quiere ver más»): ya no
// existe el aviso «zona sin responsable de pánico». Su pánico real va al equipo central (C-PANICO-CENTRAL).
export type TipoAvisoZona =
  | 'panico_copiado'
  | 'zona_sin_gerente'
  | 'verificacion_por_completar'
  | 'comercio_por_aprobar'
  | 'grupo_sin_cargar'
  | 'grupo_clientes_sin_cargar'
  | 'grupo_comercios_sin_cargar';

/** Lo que la zona necesita, en orden: primero lo que deja a alguien sin ayuda. */
export const TIPOS_AVISO_ZONA: readonly TipoAvisoZona[] = [
  'zona_sin_gerente',
  'panico_copiado',
  'verificacion_por_completar',
  'comercio_por_aprobar',
  'grupo_sin_cargar',
  'grupo_clientes_sin_cargar',
  'grupo_comercios_sin_cargar',
];

/** Quién puede resolverlo en la zona (`central` = nadie local: sube directo). */
export const QUIEN_RESUELVE: Record<TipoAvisoZona, 'local' | 'central'> = {
  panico_copiado: 'local',
  verificacion_por_completar: 'local',
  comercio_por_aprobar: 'local',
  grupo_sin_cargar: 'local',
  grupo_clientes_sin_cargar: 'local',
  grupo_comercios_sin_cargar: 'local',
  // Nombrar al Gerente de una zona es del equipo central: nadie de la zona puede hacerlo.
  zona_sin_gerente: 'central',
};

/** Cuántas horas tiene la zona para resolverlo antes de que le llegue al equipo central. */
export const PLAZO_HORAS: Record<TipoAvisoZona, number> = {
  panico_copiado: PLAZO_LOCAL_HORAS,
  verificacion_por_completar: 48,
  comercio_por_aprobar: 24,
  grupo_sin_cargar: 72,
  grupo_clientes_sin_cargar: 72,
  grupo_comercios_sin_cargar: 72,
  zona_sin_gerente: 0,
};

/** Cuántos días atrás se miran los registros de conductores para la tarea de verificación. */
export const VENTANA_VERIFICACION_DIAS = 14;

/** Verificación y comercios salen de los datos de cada uno; los demás avisos los fecha el reloj. */
const FECHADO_POR_RELOJ = (t: TipoAvisoZona) =>
  t !== 'verificacion_por_completar' && t !== 'comercio_por_aprobar';

export type AvisoZona = {
  zonaId: string;
  zonaNombre: string;
  tipo: TipoAvisoZona;
  /** Verificación y comercios: cuántos esperan. */
  cuantos?: number;
};

type FilaZona = {
  id: string;
  nombre: string;
  t: string | null;
  h: string;
  gerentes: number;
  grupo: number;
  grupo_clientes: number;
  grupo_comercios: number;
};

/**
 * ¿La zona tiene su grupo de WhatsApp? Lo mismo que `grupoDeZona`: manda la fila de la zona; sin fila,
 * vale el grupo que su Gerente cargó en «Datos para mi equipo».
 */
const SQL_ZONA_CON_GRUPO = `CASE WHEN EXISTS (SELECT 1 FROM zona_grupo_whatsapp g WHERE g.zona_id = z.id)
   THEN EXISTS (SELECT 1 FROM zona_grupo_whatsapp g
                 WHERE g.zona_id = z.id AND length(COALESCE(g.grupo_url, '')) > 0)
   ELSE EXISTS (SELECT 1 FROM gerentes_zona gz JOIN gerente_contacto gc ON gc.usuario_id = gz.usuario_id
                 WHERE gz.zona_id = z.id AND gz.fin_en IS NULL AND length(COALESCE(gc.grupo_url, '')) > 0)
 END`;

/** C-GRUPOS-POR-PUBLICO: ¿la zona tiene su grupo de clientes / de comercios? */
const SQL_ZONA_CON_GRUPO_DE = (publico: 'clientes' | 'comercios') =>
  `EXISTS (SELECT 1 FROM zona_grupos_publico gp WHERE gp.zona_id = z.id AND gp.publico = '${publico}'
            AND length(COALESCE(gp.grupo_url, '')) > 0)`;

/**
 * Las zonas que cuentan: abiertas, con al menos un conductor real que puede trabajar (C-PANICO-SOLO-REALES)
 * y fuera de la de revisión de las tiendas. `soloZona` limita a una (el panel de un gerente).
 */
async function zonasQueCuentan(db: D1Database, soloZona?: string) {
  const { results } = await db
    .prepare(
      `SELECT z.id, z.nombre, z.responsable_telefono AS t,
              COALESCE(z.responsable_heredado_de, '') AS h,
              (SELECT COUNT(*) FROM agentes a WHERE a.zona_id = z.id AND a.estado = 'activo') AS gerentes,
              ${SQL_ZONA_CON_GRUPO} AS grupo,
              ${SQL_ZONA_CON_GRUPO_DE('clientes')} AS grupo_clientes,
              ${SQL_ZONA_CON_GRUPO_DE('comercios')} AS grupo_comercios
         FROM zonas z
        WHERE z.activa = 1 AND z.id <> ?1 AND (?2 IS NULL OR z.id = ?2)
          -- Primero lo barato: solo las zonas con algo pendiente pagan la búsqueda de conductores.
          AND (COALESCE(z.responsable_heredado_de, '') <> ''
               OR NOT EXISTS (SELECT 1 FROM agentes a WHERE a.zona_id = z.id AND a.estado = 'activo')
               OR NOT (${SQL_ZONA_CON_GRUPO})
               OR NOT ${SQL_ZONA_CON_GRUPO_DE('clientes')}
               OR NOT ${SQL_ZONA_CON_GRUPO_DE('comercios')})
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
  if (telefonoE164(z.t) && z.h) tipos.push('panico_copiado');
  if (!Number(z.grupo)) tipos.push('grupo_sin_cargar');
  if (!Number(z.grupo_clientes)) tipos.push('grupo_clientes_sin_cargar');
  if (!Number(z.grupo_comercios)) tipos.push('grupo_comercios_sin_cargar');
  return tipos.map((tipo) => ({ zonaId: z.id, zonaNombre: z.nombre, tipo }));
};

// ─────────────────────── Verificaciones por completar, por zona ───────────────────────

export type QueFalta = 'identidad' | 'foto_pedida' | 'vehiculo';

export type PorCompletar = {
  telefono: string | null;
  actividad: string | null;
  id: string;
  nombre: string;
  zonaId: string;
  zonaNombre: string;
  que: QueFalta;
  /** Desde cuándo espera algo de la zona (registro, foto pedida o rechazo). */
  desde: string;
};

type FilaPorCompletar = {
  telefono: string | null;
  pais: string;
  actividad: string | null;
  id: string;
  nombre: string;
  zona_id: string;
  zona_nombre: string;
  kyc: string;
  revisado_en: string | null;
  creado_en: string;
  pedido_en: string | null;
  con_vehiculo: number;
};

/**
 * Los conductores reales registrados en la ventana a los que les falta algo que la zona puede completar
 * en persona. Lo que ya espera la decisión del equipo (identidad enviada, vehículo en revisión) no
 * cuenta: eso no lo resuelve la zona. Solo lee, por el índice de rol y fecha de registro.
 */
export async function verificacionesPorCompletar(
  db: D1Database,
  soloZona?: string,
): Promise<PorCompletar[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, z.id AS zona_id, z.nombre AS zona_nombre,
              coalesce(nullif(u.telefono_canonico,''),u.telefono) telefono,z.pais,
              nullif(max(coalesce(r.ubicacion_en,''),coalesce((SELECT MAX(d.visto_en) FROM dispositivos d WHERE d.usuario_id=u.id AND (d.app='repartidor' OR d.app IS NULL)),'')),'') actividad,
              COALESCE(k.estado, 'sin_enviar') AS kyc, k.revisado_en, u.creado_en,
              (SELECT MIN(p.creado_en) FROM pedidos_reemplazo p
                WHERE p.conductor_id = u.id AND p.resuelto_en IS NULL) AS pedido_en,
              EXISTS (SELECT 1 FROM vehiculos v WHERE v.conductor_id = u.id
                        AND v.estado NOT IN ('retirado', 'suspendido', 'rechazado')) AS con_vehiculo
         FROM usuarios u
         JOIN repartidores r ON r.usuario_id = u.id
         JOIN zonas z ON z.id = COALESCE(r.zona_id, u.zona_id)
         LEFT JOIN kyc k ON k.usuario_id = u.id
        WHERE u.rol = 'repartidor' AND (u.creado_en > datetime('now', ?3)
          OR (?2 IS NOT NULL AND u.id IN (SELECT objeto FROM agente_acciones
          WHERE accion='registro:' || ?2 AND creado_en>datetime('now','-14 days'))))
          AND z.activa = 1 AND z.id <> ?1 AND (?2 IS NULL OR z.id = ?2)
          AND u.es_prueba = 0
          AND lower(u.correo) NOT LIKE '%@windoce.com'
          AND ${correoNoDePruebaSql('u.correo')}
          AND lower(u.nombre) NOT LIKE '%soporte%'
        ORDER BY u.creado_en LIMIT 1000`,
    )
    .bind(ZONA_REVISION_TIENDAS, soloZona ?? null, `-${VENTANA_VERIFICACION_DIAS} days`)
    .all<FilaPorCompletar>();
  const lista: PorCompletar[] = [];
  for (const f of results) {
    const que: QueFalta | null = f.pedido_en
      ? 'foto_pedida'
      : f.kyc === 'sin_enviar' || f.kyc === 'rechazado'
        ? 'identidad'
        : !Number(f.con_vehiculo)
          ? 'vehiculo'
          : null;
    if (!que) continue;
    const desde =
      f.pedido_en ?? (f.kyc === 'rechazado' && f.revisado_en ? f.revisado_en : f.creado_en);
    lista.push({
      id: f.id,
      nombre: f.nombre,
      zonaId: f.zona_id,
      zonaNombre: f.zona_nombre,
      que,
      telefono: telefonoE164(f.telefono, f.pais),
      actividad: f.actividad,
      desde,
    });
  }
  // El que más espera, primero (la fecha de la base se ordena como texto).
  return lista.sort((x, y) => x.desde.localeCompare(y.desde));
}

// ───────────────────────────── Comercios por aprobar, por zona ─────────────────────────────

export type ComercioPorAprobar = {
  id: string;
  nombre: string;
  zonaId: string;
  zonaNombre: string;
  /** El teléfono del negocio, para que el Gerente lo llame. */
  telefono: string;
  /** Lo que el revisor automático le pidió (vacío: ya está completo y espera al equipo). */
  faltan: string[];
  /** Desde que se registró. */
  desde: string;
};

/**
 * Los comercios reales por aprobar (la misma condición del menú «Comercios»), el que más espera
 * primero. Solo lee, por el índice de estado (son pocos).
 */
export async function comerciosPorAprobar(
  db: D1Database,
  soloZona?: string,
): Promise<ComercioPorAprobar[]> {
  const { results } = await db
    .prepare(
      `SELECT r.id, r.nombre, r.zona_id, z.nombre AS zona_nombre, COALESCE(r.telefono, '') AS telefono,
              COALESCE(rc.faltan_json, '[]') AS faltan, r.creado_en
         FROM restaurantes r
         JOIN zonas z ON z.id = r.zona_id
         LEFT JOIN revision_comercios rc ON rc.restaurante_id = r.id
        WHERE ${SQL_COMERCIO_POR_APROBAR} AND r.zona_id <> ?1 AND (?2 IS NULL OR r.zona_id = ?2)
        ORDER BY r.creado_en LIMIT 500`,
    )
    .bind(ZONA_REVISION_TIENDAS, soloZona ?? null)
    .all<{
      id: string;
      nombre: string;
      zona_id: string;
      zona_nombre: string;
      telefono: string;
      faltan: string;
      creado_en: string;
    }>();
  return results.map((f) => {
    let faltan: string[] = [];
    try {
      const x: unknown = JSON.parse(f.faltan);
      if (Array.isArray(x)) faltan = x.map(String);
    } catch {
      // Una revisión ilegible se muestra como «sin pedido»: el comercio igual sale en la lista.
      faltan = [];
    }
    return {
      id: f.id,
      nombre: f.nombre,
      zonaId: f.zona_id,
      zonaNombre: f.zona_nombre,
      telefono: f.telefono,
      faltan,
      desde: f.creado_en,
    };
  });
}

/** Por zona: quién de la zona tiene la palanca de verificar (Gerentes de Operaciones y Gerente). */
async function verificadoresPorZona(db: D1Database, zonas: string[]) {
  if (!zonas.length) return new Map<string, { ops: number; gerente: number }>();
  const { results } = await db
    .prepare(
      `SELECT a.zona_id AS zona,
              SUM(CASE WHEN a.puede_kyc = 1 THEN 1 ELSE 0 END) AS gerente,
              SUM((SELECT COUNT(*) FROM gerentes_operaciones o
                    WHERE o.agente_id = a.id AND o.estado = 'activo' AND o.puede_kyc = 1)) AS ops
         FROM agentes a
        WHERE a.estado = 'activo' AND a.zona_id IN (SELECT value FROM json_each(?))
        GROUP BY a.zona_id`,
    )
    .bind(JSON.stringify(zonas))
    .all<{ zona: string; gerente: number; ops: number }>();
  return new Map(
    results.map((r) => [r.zona, { ops: Number(r.ops ?? 0), gerente: Number(r.gerente ?? 0) }]),
  );
}

/** Todos los avisos abiertos AHORA (solo lee). */
export async function avisosAbiertos(db: D1Database, soloZona?: string): Promise<AvisoZona[]> {
  return (await zonasQueCuentan(db, soloZona)).flatMap(avisosDeFila);
}

/**
 * La tarea del reloj: anota cuándo nace cada aviso y borra los resueltos. Escribe solo lo que cambió.
 * Devuelve cuántos nacieron y cuántos se resolvieron.
 */
export async function sincronizarAvisosZona(db: D1Database) {
  const ahora = (await avisosAbiertos(db)).filter((a) => FECHADO_POR_RELOJ(a.tipo));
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
          : horas >= PLAZO_HORAS[a.tipo]
            ? ('sin_atender' as const)
            : null;
    if (motivo) escalados.push({ ...a, desde: d, horas, motivo });
    else enManosLocales += 1;
  }
  // Verificaciones: por conductor. Sube la zona sin nadie con la palanca, o los que pasaron el plazo.
  const pendientes = await verificacionesPorCompletar(db);
  const porZona = new Map<string, PorCompletar[]>();
  for (const p of pendientes) porZona.set(p.zonaId, [...(porZona.get(p.zonaId) ?? []), p]);
  const quien = await verificadoresPorZona(db, [...porZona.keys()]);
  for (const [zonaId, lista] of porZona) {
    const v = quien.get(zonaId);
    const nadie = !v || (v.ops === 0 && v.gerente === 0);
    const vencidos = nadie
      ? lista
      : lista.filter((p) => horasDesde(p.desde, ahora) >= PLAZO_HORAS.verificacion_por_completar);
    const masViejo = lista[0]!;
    if (vencidos.length)
      escalados.push({
        zonaId,
        zonaNombre: masViejo.zonaNombre,
        tipo: 'verificacion_por_completar',
        cuantos: vencidos.length,
        desde: vencidos[0]!.desde,
        horas: Math.max(...vencidos.map((p) => horasDesde(p.desde, ahora))),
        motivo: nadie ? 'sin_gerente_local' : 'sin_atender',
      });
    if (vencidos.length < lista.length) enManosLocales += 1;
  }
  // Comercios por aprobar: del Gerente de Zona. Sube la zona sin Gerente, o los que pasaron 24 h.
  const comercios = await comerciosPorAprobar(db);
  const comPorZona = new Map<string, ComercioPorAprobar[]>();
  for (const x of comercios) comPorZona.set(x.zonaId, [...(comPorZona.get(x.zonaId) ?? []), x]);
  const conGerente = await verificadoresPorZona(db, [...comPorZona.keys()]);
  for (const [zonaId, lista] of comPorZona) {
    const nadie = !conGerente.has(zonaId);
    const vencidos = nadie
      ? lista
      : lista.filter((x) => horasDesde(x.desde, ahora) >= PLAZO_HORAS.comercio_por_aprobar);
    if (vencidos.length)
      escalados.push({
        zonaId,
        zonaNombre: lista[0]!.zonaNombre,
        tipo: 'comercio_por_aprobar',
        cuantos: vencidos.length,
        desde: vencidos[0]!.desde,
        horas: Math.max(...vencidos.map((x) => horasDesde(x.desde, ahora))),
        motivo: nadie ? 'sin_gerente_local' : 'sin_atender',
      });
    if (vencidos.length < lista.length) enManosLocales += 1;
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
  tareas: {
    tipo: TipoAvisoZona;
    desde: string | null;
    horas: number;
    plazoHoras: number;
    /** Verificación: los conductores que esperan, el más antiguo primero (hasta 20). */
    conductores?: {
      id: string;
      nombre: string;
      que: QueFalta;
      horas: number;
      telefono: string | null;
      inactivo: number | null;
    }[];
    /** Comercios por aprobar: los negocios que esperan, el más antiguo primero (hasta 20). */
    comercios?: { id: string; nombre: string; telefono: string; faltan: string[]; horas: number }[];
    cuantos?: number;
  }[];
  /**
   * Solo para el Gerente de Zona: lo que otro de su zona tiene a cargo, y quién. `aCargo` vacío = nadie
   * de la zona puede hacerlo (le llega al equipo central).
   */
  reporte: {
    tipo: TipoAvisoZona;
    horas: number;
    plazoHoras: number;
    aCargo: string[];
    cuantos?: number;
  }[];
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
    reporte: [],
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
  const [{ results: ops }, gerente, pendientes, comercios] = await Promise.all([
    db
      .prepare(
        `SELECT o.nombre, o.puede_kyc FROM gerentes_operaciones o JOIN agentes g ON g.id = o.agente_id
          WHERE g.zona_id = ? AND g.estado = 'activo' AND o.estado = 'activo' LIMIT 20`,
      )
      .bind(zona.id)
      .all<{ nombre: string; puede_kyc: number }>(),
    db
      .prepare(
        "SELECT nombre, puede_kyc FROM agentes WHERE zona_id = ? AND estado = 'activo' ORDER BY creado_en LIMIT 1",
      )
      .bind(zona.id)
      .first<{ nombre: string; puede_kyc: number }>(),
    verificacionesPorCompletar(db, zona.id).then((filas) =>
      delVehiculo(db, a.operador?.vehiculo, filas, (f) => f.id),
    ),
    comerciosPorAprobar(db, zona.id),
  ]);
  const yo = !a.operador;
  const nombreGerente = nombreCorto(gerente?.nombre || a.nombre);
  const opsKyc = ops.filter((o) => Number(o.puede_kyc) === 1);
  // Quién tiene a cargo cada tarea en esta zona (nombres cortos), y si es quien mira.
  const aCargo = (tipo: TipoAvisoZona): { nombres: string[]; mia: boolean } => {
    if (
      tipo === 'grupo_sin_cargar' ||
      tipo === 'grupo_clientes_sin_cargar' ||
      tipo === 'grupo_comercios_sin_cargar' ||
      tipo === 'comercio_por_aprobar'
    )
      return { nombres: [nombreGerente], mia: yo };
    if (tipo === 'verificacion_por_completar') {
      if (opsKyc.length)
        return { nombres: opsKyc.map((o) => nombreCorto(o.nombre)), mia: !yo && puedeKyc(a) };
      const gerenteKyc = Number(gerente?.puede_kyc ?? 0) === 1;
      return { nombres: gerenteKyc ? [nombreGerente] : [], mia: yo && puedeKyc(a) };
    }
    // Pánico: de los Gerentes de Operaciones; si la zona no tiene, del Gerente de Zona.
    return ops.length
      ? { nombres: ops.map((o) => nombreCorto(o.nombre)), mia: !yo }
      : { nombres: [nombreGerente], mia: yo };
  };
  const filas: (TareasDeZona['tareas'][number] & { tipo: TipoAvisoZona })[] = avisos.map((x) => ({
    tipo: x.tipo,
    desde: desde(x),
    horas: horasDesde(desde(x), ahora),
    plazoHoras: PLAZO_HORAS[x.tipo],
  }));
  // El seguimiento solo ordena el inicio. No cambia el registro ni su escalamiento central.
  const porCompletar = pendientes.slice();
  if (pendientes.length && aCargo('verificacion_por_completar').mia) {
    const { results } = await db
      .prepare(
        `SELECT objeto,detalle,creado_en FROM agente_acciones WHERE id IN (
 SELECT MAX(id) FROM agente_acciones WHERE agente_id=? AND accion=? GROUP BY objeto)`,
      )
      .bind(a.id, 'registro:' + zona.id)
      .all<{ objeto: string; detalle: string; creado_en: string }>();
    const recientes = new Map(results.map((r) => [r.objeto, r]));
    for (let i = porCompletar.length - 1; i >= 0; i--) {
      const p = porCompletar.at(i)!;
      const g = recientes.get(p.id);
      if (!g || p.desde > g.creado_en || (p.actividad && p.actividad > g.creado_en)) continue;
      const d = JSON.parse(g.detalle) as { dias: number; que: string };
      if (d.que === p.que && (!d.dias || horasDesde(g.creado_en, ahora) < 24 * d.dias))
        porCompletar.splice(i, 1);
    }
  }
  if (porCompletar.length) {
    const horas = porCompletar.map((p) => horasDesde(p.desde, ahora));
    filas.push({
      tipo: 'verificacion_por_completar',
      desde: porCompletar[0]!.desde,
      horas: Math.max(...horas),
      plazoHoras: PLAZO_HORAS.verificacion_por_completar,
      cuantos: porCompletar.length,
      conductores: porCompletar.slice(0, 20).map((p, i) => ({
        id: p.id,
        nombre: p.nombre,
        que: p.que,
        telefono: p.telefono,
        inactivo: p.actividad ? horasDesde(p.actividad, ahora) : null,
        horas: horas.at(i) ?? 0,
      })),
    });
  }
  if (comercios.length) {
    const horas = comercios.map((x) => horasDesde(x.desde, ahora));
    filas.push({
      tipo: 'comercio_por_aprobar',
      desde: comercios[0]!.desde,
      horas: Math.max(...horas),
      plazoHoras: PLAZO_HORAS.comercio_por_aprobar,
      cuantos: comercios.length,
      comercios: comercios.slice(0, 20).map((x, i) => ({
        id: x.id,
        nombre: x.nombre,
        telefono: x.telefono,
        faltan: x.faltan,
        horas: horas.at(i) ?? 0,
      })),
    });
  }
  filas.sort((x, y) => TIPOS_AVISO_ZONA.indexOf(x.tipo) - TIPOS_AVISO_ZONA.indexOf(y.tipo));
  for (const f of filas) {
    const quien = aCargo(f.tipo);
    if (quien.mia) base.tareas.push(f);
    else if (yo)
      // El reporte del Gerente nunca lleva la lista de conductores: solo cuántos y quién lo tiene.
      base.reporte.push({
        tipo: f.tipo,
        horas: f.horas,
        plazoHoras: f.plazoHoras,
        aCargo: quien.nombres,
        ...(f.cuantos ? { cuantos: f.cuantos } : {}),
      });
  }
  return base;
}

/**
 * El Gerente de Zona pega el enlace del grupo de WhatsApp de SU zona desde la tarea (el mismo guardado
 * que «Datos para mi equipo» y la ficha de la zona: gana el último que guardó).
 */
export async function cargarGrupoDesdeTarea(
  db: D1Database,
  a: QuienOpera,
  texto: string,
  publico: PublicoGrupo = 'conductores',
) {
  if (a.operador || !a.usuario_id)
    throw new ErrorDatos('Solo el Gerente de Zona carga el grupo de su zona.', undefined, 403);
  const url = leerEnlaceGrupo(texto, 'url');
  if (!url) throw new ErrorDatos('Pega el enlace de invitación del grupo.', 'url', 400);
  await sentenciaGrupoPublico(db, a.zona_id, publico, url, 'gerente', a.usuario_id).run();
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
}
