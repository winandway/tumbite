import { zonaRealSql } from '../cuentaPais';
import { Hono } from 'hono';
import type { Env } from '../env';
import { ErrorDatos } from '../validar';
import { type Variables, base, exigir } from '../sesion';
import { accesoDe, alcanceObjetoSql } from '../accesoInterno';

/**
 * C-CAMPANA-PANEL (1 dic 2026, Richard por Gerencia: «lo que no esté listo del panel… para la captación
 * de clientes y usuarios, hay que terminarlo») — todos los países. Cómo va la campaña en una sola
 * lectura: cuentas nuevas por día y por ciudad, con su ORIGEN (Meta, código de un Gerente de Zona o
 * directo), cuántos conductores ya están aprobados, cuántos hicieron su primer viaje, los regalos de
 * bienvenida entregados y los conductores de cada ciudad que todavía no están en el equipo de un Gerente.
 *
 * Solo cuentas reales (`es_prueba = 0`). Las fechas son las del servidor (UTC). Mirar no escribe.
 * Con una zona de trabajo (C-PERMISOS-FINOS) cada número es solo de las personas de su zona.
 */
export const campanaRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

export type OrigenCampana = 'meta' | 'codigo' | 'directo';

/**
 * El origen de una cuenta, en SQL sobre `u` (una sola pieza: la consulta y la prueba). Meta gana si la
 * persona llegó por un anuncio (el `fbclid` que pone Meta o una marca utm de Meta), aunque el enlace
 * trajera también el código de un Gerente: ese registro lo pagó el anuncio. Si no, el código del
 * Gerente que escribió al registrarse o traía su enlace (`team_code`). Estar en un equipo NO es origen:
 * a quien elige la ciudad de un Gerente lo suma el servidor solo (C-EQUIPO-UNICO-GERENTE). Lo demás es
 * directo. C-META-ORIGEN-PLAY (1 dic 2026): la instalación desde un anuncio de Meta llega de Google Play
 * con `utm_source=apps.facebook.com` (o apps.instagram.com): también es Meta.
 */
export const ORIGEN_SQL = `CASE
  WHEN u.fbclid IS NOT NULL
    OR lower(COALESCE(u.utm_source, '')) IN ('meta', 'facebook', 'fb', 'instagram', 'ig', 'an', 'messenger', 'whatsapp')
    OR lower(COALESCE(u.utm_source, '')) LIKE '%facebook%'
    OR lower(COALESCE(u.utm_source, '')) LIKE '%instagram%'
    THEN 'meta'
  WHEN u.team_code IS NOT NULL THEN 'codigo'
  ELSE 'directo' END`;

/**
 * ¿Ya hizo su primer viaje o pedido? (1 o 0), sobre `u`. EMERGENCIA del 1 dic 2026: sin estadísticas,
 * la base elegía el índice por ESTADO de los pedidos (todos los entregados) en vez del índice por
 * cliente, y la consulta de la campaña tardaba 16 s en el sitio de pruebas y dejaba la base ocupada
 * para todos. El «+» delante del estado le impide usar ese índice: cada búsqueda va por la persona
 * (`pedidos_cliente`, `operaciones_cliente`, `operaciones_conductor`); el del repartidor ya va por `pedidos_repartidor_estado` (persona y estado).
 */
export const PRIMER_VIAJE_SQL = `CASE WHEN EXISTS (SELECT 1 FROM operaciones op WHERE op.conductor_id = u.id AND +op.estado_general = 'terminada')
    OR EXISTS (SELECT 1 FROM operaciones op WHERE op.cliente_id = u.id AND +op.estado_general = 'terminada')
    OR EXISTS (SELECT 1 FROM pedidos p WHERE p.repartidor_id = u.id AND p.estado = 'entregado')
    OR EXISTS (SELECT 1 FROM pedidos p WHERE p.cliente_id = u.id AND +p.estado = 'entregado')
  THEN 1 ELSE 0 END`;

const ZONA_SQL = `CASE WHEN u.rol = 'repartidor'
  THEN COALESCE((SELECT ${zonaRealSql('r', 'u')} FROM repartidores r WHERE r.usuario_id = u.id), u.zona_id)
  ELSE u.zona_id END`;

type Cuenta = { registros: number; meta: number; codigo: number; directo: number };
type Conductores = Cuenta & { aprobados: number; primerViaje: number };
type Clientes = Cuenta & { primerViaje: number };
export type Campana = {
  desde: string;
  hasta: string;
  conductores: Conductores;
  clientes: Clientes;
  porDia: {
    dia: string;
    conductores: number;
    clientes: number;
    meta: number;
    codigo: number;
    directo: number;
  }[];
  porCiudad: {
    zonaId: string | null;
    ciudad: string | null;
    pais: string | null;
    conductores: number;
    aprobados: number;
    primerViaje: number;
    clientes: number;
    clientesPrimerViaje: number;
    meta: number;
    codigo: number;
    directo: number;
    sinGerente: number;
  }[];
  bienvenida: {
    clientes: { personas: number; monto: number };
    conductores: { personas: number; monto: number };
  };
  sinGerente: number;
};

const vacio = (): Cuenta => ({ registros: 0, meta: 0, codigo: 0, directo: 0 });

export async function leerCampana(
  db: D1Database,
  o: {
    desde: string;
    hasta: string;
    zona: string | null;
    alcance: { sql: string; valores: unknown[] };
  },
): Promise<Campana> {
  const al = o.alcance;
  const n = (x: unknown) => Number(x ?? 0);
  // Las dos primeras posiciones son el período; la zona elegida (si hay) va tercera; el alcance después.
  const filtroZona = o.zona ? ' AND c.zona = ?3' : '';
  const base3 = o.zona ? [o.desde, o.hasta, o.zona] : [o.desde, o.hasta];
  // El alcance usa «?» sin número: se numeran a continuación de los del período.
  let k = base3.length;
  const alSql = al.sql.replace(/\?/g, () => `?${++k}`);
  const [grupos, sinG, bienC, bienR] = await db.batch([
    db
      .prepare(
        `WITH c AS (
           SELECT substr(u.creado_en, 1, 10) AS dia, u.rol, ${ZONA_SQL} AS zona, ${ORIGEN_SQL} AS origen,
                  CASE WHEN u.rol = 'repartidor' AND EXISTS (SELECT 1 FROM kyc k WHERE k.usuario_id = u.id AND k.estado = 'aprobado') THEN 1 ELSE 0 END AS aprobado,
                  ${PRIMER_VIAJE_SQL} AS primer
             FROM usuarios u
            WHERE u.rol IN ('repartidor', 'cliente') AND u.es_prueba = 0
              AND u.creado_en >= ?1 AND u.creado_en < date(?2, '+1 day')${alSql})
         SELECT c.dia, c.rol, c.zona, z.nombre AS ciudad, z.pais, c.origen,
                COUNT(*) AS personas, SUM(c.aprobado) AS aprobados, SUM(c.primer) AS primer
           FROM c LEFT JOIN zonas z ON z.id = c.zona
          WHERE 1 = 1${filtroZona}
          GROUP BY c.dia, c.rol, c.zona, c.origen`,
      )
      .bind(...base3, ...al.valores),
    // Conductores de cada ciudad que hoy no están en el equipo de ningún Gerente (de cualquier fecha).
    db
      .prepare(
        `SELECT zona, COUNT(*) AS n FROM (
           SELECT ${ZONA_SQL} AS zona FROM usuarios u
            WHERE u.rol = 'repartidor' AND u.es_prueba = 0 AND COALESCE(u.activo, 1) = 1
              AND NOT EXISTS (SELECT 1 FROM miembros_equipo m WHERE m.usuario_id = u.id)
              AND NOT EXISTS (SELECT 1 FROM equipos e WHERE e.lider_id = u.id AND e.activo = 1)${al.sql})
          WHERE zona IS NOT NULL${o.zona ? ' AND zona = ?' : ''}
          GROUP BY zona`,
      )
      .bind(...al.valores, ...(o.zona ? [o.zona] : [])),
    // Regalo de bienvenida de los clientes (los 5 $ del Saldo Divoox) entregado en el período.
    db
      .prepare(
        `SELECT COUNT(DISTINCT l.cliente_id) AS personas, COALESCE(SUM(l.monto_inicial), 0) AS monto
           FROM saldo_cliente_lotes l JOIN usuarios u ON u.id = l.cliente_id
          WHERE l.origen = 'bienvenida' AND u.es_prueba = 0
            AND l.creado_en >= ?1 AND l.creado_en < date(?2, '+1 day')${o.zona ? ' AND l.zona_id = ?3' : ''}${alSql}`,
      )
      .bind(...base3, ...al.valores),
    // Regalo de arranque de los conductores nuevos.
    db
      .prepare(
        `SELECT COUNT(DISTINCT g.conductor_id) AS personas, COALESCE(SUM(g.monto), 0) AS monto
           FROM cargas_saldo_conductor g JOIN usuarios u ON u.id = g.conductor_id
          WHERE g.tipo = 'regalo_nuevo' AND u.es_prueba = 0
            AND g.creado_en >= ?1 AND g.creado_en < date(?2, '+1 day')${o.zona ? ' AND g.zona_id = ?3' : ''}${alSql}`,
      )
      .bind(...base3, ...al.valores),
  ]);

  const conductores: Conductores = { ...vacio(), aprobados: 0, primerViaje: 0 };
  const clientes: Clientes = { ...vacio(), primerViaje: 0 };
  const dias = new Map<string, Campana['porDia'][number]>();
  const ciudades = new Map<string, Campana['porCiudad'][number]>();
  const filas = (grupos?.results ?? []) as {
    dia: string;
    rol: string;
    zona: string | null;
    ciudad: string | null;
    pais: string | null;
    origen: OrigenCampana;
    personas: number;
    aprobados: number;
    primer: number;
  }[];
  for (const f of filas) {
    const p = n(f.personas);
    const esC = f.rol === 'repartidor';
    const t = esC ? conductores : clientes;
    t.registros += p;
    t[f.origen] += p;
    t.primerViaje += n(f.primer);
    if (esC) conductores.aprobados += n(f.aprobados);
    const d = dias.get(f.dia) ?? {
      dia: f.dia,
      conductores: 0,
      clientes: 0,
      meta: 0,
      codigo: 0,
      directo: 0,
    };
    if (esC) d.conductores += p;
    else d.clientes += p;
    d[f.origen] += p;
    dias.set(f.dia, d);
    const clave = f.zona ?? '';
    const c = ciudades.get(clave) ?? {
      zonaId: f.zona,
      ciudad: f.ciudad,
      pais: f.pais,
      conductores: 0,
      aprobados: 0,
      primerViaje: 0,
      clientes: 0,
      clientesPrimerViaje: 0,
      meta: 0,
      codigo: 0,
      directo: 0,
      sinGerente: 0,
    };
    if (esC) {
      c.conductores += p;
      c.aprobados += n(f.aprobados);
      c.primerViaje += n(f.primer);
    } else {
      c.clientes += p;
      c.clientesPrimerViaje += n(f.primer);
    }
    c[f.origen] += p;
    ciudades.set(clave, c);
  }
  let sinGerente = 0;
  const nombres = new Map<string, { ciudad: string | null; pais: string | null }>();
  for (const c of ciudades.values()) if (c.zonaId) nombres.set(c.zonaId, c);
  for (const f of (sinG?.results ?? []) as { zona: string; n: number }[]) {
    sinGerente += n(f.n);
    const c = ciudades.get(f.zona);
    if (c) c.sinGerente = n(f.n);
    else
      ciudades.set(f.zona, {
        zonaId: f.zona,
        ciudad: null,
        pais: null,
        conductores: 0,
        aprobados: 0,
        primerViaje: 0,
        clientes: 0,
        clientesPrimerViaje: 0,
        meta: 0,
        codigo: 0,
        directo: 0,
        sinGerente: n(f.n),
      });
  }
  // Las ciudades que solo aparecen por sus conductores sin Gerente necesitan su nombre.
  const faltan = [...ciudades.values()].filter((c) => c.zonaId && !c.ciudad).map((c) => c.zonaId!);
  if (faltan.length) {
    const { results } = await db
      .prepare(
        `SELECT id, nombre, pais FROM zonas WHERE id IN (${faltan.map(() => '?').join(',')})`,
      )
      .bind(...faltan)
      .all<{ id: string; nombre: string; pais: string }>();
    for (const z of results) {
      const c = ciudades.get(z.id);
      if (c) Object.assign(c, { ciudad: z.nombre, pais: z.pais });
    }
  }
  const b = (r: D1Result | undefined) => {
    const f = (r?.results?.[0] ?? {}) as { personas?: number; monto?: number };
    return { personas: n(f.personas), monto: n(f.monto) };
  };
  return {
    desde: o.desde,
    hasta: o.hasta,
    conductores,
    clientes,
    porDia: [...dias.values()].sort((a, z) => z.dia.localeCompare(a.dia)),
    porCiudad: [...ciudades.values()].sort(
      (a, z) =>
        z.conductores + z.clientes - (a.conductores + a.clientes) || z.sinGerente - a.sinGerente,
    ),
    bienvenida: { clientes: b(bienC), conductores: b(bienR) },
    sinGerente,
  };
}

const DIA = /^\d{4}-\d{2}-\d{2}$/;
campanaRutas.get('/admin/campana', async (c) => {
  exigir(c, 'admin');
  const hoy = new Date().toISOString().slice(0, 10);
  const hace14 = new Date(Date.now() - 13 * 86_400_000).toISOString().slice(0, 10);
  const desde = DIA.test(c.req.query('desde') ?? '') ? c.req.query('desde')! : hace14;
  const hasta = DIA.test(c.req.query('hasta') ?? '') ? c.req.query('hasta')! : hoy;
  if (desde > hasta)
    throw new ErrorDatos('La fecha inicial va antes que la final.', undefined, 400);
  if (Date.parse(hasta) - Date.parse(desde) > 92 * 86_400_000)
    throw new ErrorDatos('Elige un período de tres meses o menos.', undefined, 400);
  const zona = c.req.query('zona')?.slice(0, 40) || null;
  return c.json(
    await leerCampana(base(c), {
      desde,
      hasta,
      zona,
      // Conductores y clientes: la condición de persona cubre los dos papeles.
      alcance: alcanceObjetoSql(accesoDe(c), 'persona', 'u.id'),
    }),
  );
});
