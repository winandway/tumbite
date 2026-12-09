import { Hono } from 'hono';
import { accesoDe, filtroAlcance, tienePermiso } from '../accesoInterno';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { zonaVisible } from './enVivo';
import { MINUTOS_CONECTADO_SIN_UBICACION } from '../conectadosReales';

/**
 * C-OPERACION-CIUDAD (6 dic 2026, Richard vía Gerencia, apertura de Guayana) — todos los países.
 * SOLO LECTURA: mirar esta pantalla no escribe nada en la base.
 *
 * `GET /admin/operacion-ciudad?zona=…`: una ciudad, como el tablero de flota de los grandes.
 * Arriba, los conductores conectados ahora (carros y motos aparte), libres, en viaje, sin señal y
 * desconectados, y los pedidos de hoy (desde la medianoche de la ciudad). Debajo, cada conductor:
 * vehículo, estado y hace cuánto, si puede trabajar, si tiene avisos activos, si recibió la última
 * campaña (por el recibo de Expo, C-RECIBOS-AVISOS) y su teléfono (enmascarado; Llamar y WhatsApp
 * lo piden por la ruta de datos personales, que deja su registro). La ubicación de cada conductor
 * solo va a quien tiene `viajes.ubicacion_en_vivo`.
 *
 * «Conectado ahora» = la app dice conectado Y mandó su ubicación en los últimos 5 minutos (la misma
 * regla del despacho y del reloj, C-CONECTADO-REAL). Con la marca pero sin señal, es alguien que
 * cerró la app sin desconectarse: no recibe viajes, y el reloj lo desconecta al minuto siguiente.
 */
export const operacionCiudad = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Minutos sin ubicación a partir de los cuales un «conectado» se cuenta como sin señal. */
export const MINUTOS_SENAL = MINUTOS_CONECTADO_SIN_UBICACION;

/** La medianoche de hoy en la hora de la ciudad, como fecha de SQLite en UTC. */
export function inicioDelDia(zonaHoraria: string, ahora = new Date()): string {
  let zona = zonaHoraria;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zona });
  } catch {
    zona = 'UTC';
  }
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: zona,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(ahora)
      .map((p) => [p.type, p.value]),
  );
  // Cuánto va del día en la ciudad, restado a la hora UTC de ahora.
  const transcurrido =
    (Number(partes.hour) * 3600 + Number(partes.minute) * 60 + Number(partes.second)) * 1000 +
    ahora.getUTCMilliseconds();
  return new Date(ahora.getTime() - transcurrido).toISOString().slice(0, 19).replace('T', ' ');
}

export type EstadoConductor = 'en_viaje' | 'libre' | 'pausa' | 'sin_senal' | 'desconectado';

type FilaPedido = { estado: string; aceptado: number; lat: number | null; lng: number | null };

/** Cómo se pinta un pedido en el mapa: atendido, buscando, sin conductor o cancelado. */
export type TipoPedidoMapa = 'atendido' | 'buscando' | 'sin_conductor' | 'cancelado';

/** Como mucho tantas marcas de pedidos en el mapa (las más recientes). */
export const MAX_PEDIDOS_MAPA = 300;

/**
 * C-OPERACION-MAPA-PEDIDOS (6 dic 2026, Richard: «ver dónde están pidiendo carreras») — todos los
 * países. Cada pedido de hoy con su punto de recogida. El punto va redondeado a tres decimales
 * (unos cien metros): se ve la parte de la ciudad, no la puerta del cliente. Los pedidos del mismo
 * sitio y del mismo tipo se juntan en una marca con su número.
 */
export function puntosDePedidos(
  filas: FilaPedido[],
): { lat: number; lng: number; tipo: TipoPedidoMapa; cantidad: number }[] {
  const tipoDe = (f: FilaPedido): TipoPedidoMapa =>
    f.estado === 'sin_conductor'
      ? 'sin_conductor'
      : f.estado === 'cancelada'
        ? 'cancelado'
        : f.estado === 'buscando'
          ? 'buscando'
          : 'atendido';
  const juntos = new Map<
    string,
    { lat: number; lng: number; tipo: TipoPedidoMapa; cantidad: number }
  >();
  for (const f of filas.slice(0, MAX_PEDIDOS_MAPA)) {
    if (f.lat == null || f.lng == null) continue;
    const lat = Math.round(f.lat * 1000) / 1000;
    const lng = Math.round(f.lng * 1000) / 1000;
    const tipo = tipoDe(f);
    const llave = `${lat},${lng},${tipo}`;
    const hay = juntos.get(llave);
    if (hay) hay.cantidad += 1;
    else juntos.set(llave, { lat, lng, tipo, cantidad: 1 });
  }
  return [...juntos.values()];
}

/** El equipo interno: todos los conductores activos de la ciudad (?1 = la ciudad). */
const DE_LA_CIUDAD = `SELECT u.id, u.nombre, u.telefono FROM usuarios u
     LEFT JOIN repartidores r ON r.usuario_id = u.id
    WHERE u.rol = 'repartidor' AND u.activo = 1
      AND (r.zona_id = ?1 OR r.zona_base_id = ?1 OR u.zona_id = ?1)
    LIMIT 1000`;

/**
 * C-MAPA-VIVO-GERENTE: el Gerente, SOLO su equipo (?3 = su equipo, ?4 = él mismo), con la misma gente que
 * «Mi equipo» (`equipoDelLider`): los miembros y quien entró con su código. Su celular es el canónico.
 */
const DE_SU_EQUIPO = `SELECT u.id, u.nombre, u.telefono_canonico AS telefono FROM usuarios u
    WHERE u.id IN (
      SELECT m.usuario_id FROM miembros_equipo m WHERE m.equipo_id = ?3
      UNION
      SELECT p.usuario_id FROM pedidos_linea p WHERE p.equipo_id = ?3 AND p.estado = 'pendiente')
      AND u.id <> ?4 AND u.activo = 1
    LIMIT 1000`;

/** El celular con «+» para Llamar y WhatsApp (como «Mi equipo»); corto o vacío, nada. */
function celularCompleto(tel: string | null): string {
  const d = String(tel ?? '').replace(/\D/g, '');
  return d.length >= 8 ? `+${d}` : '';
}

type Fila = {
  id: string;
  nombre: string;
  telefono: string | null;
  conectado: number | null;
  pausado: number | null;
  lat: number | null;
  lng: number | null;
  ubicacion_en: string | null;
  visto_en: string | null;
  tipo: string | null;
  marca: string | null;
  modelo: string | null;
  color: string | null;
  placa: string | null;
  vehiculo_ok: number;
  habilitado: number;
  avisos: number;
  en_viaje: number;
  campana: string | null;
  campana_error: string | null;
  zona_actual: string | null;
  permite: number;
};

operacionCiudad.get('/admin/operacion-ciudad', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  // Sin ciudad: la lista para el selector (las de su zona de trabajo), primero las que tienen más
  // conductores.
  if (!c.req.query('zona')) {
    const al = filtroAlcance(accesoDe(c), { zona: 'z.id' });
    const { results } = await db
      .prepare(
        `SELECT z.id, z.nombre, z.pais,
           (SELECT COUNT(*) FROM repartidores r WHERE r.zona_id = z.id OR r.zona_base_id = z.id) AS conductores
           FROM zonas z WHERE z.activa = 1${al.sql}
          ORDER BY conductores DESC, z.nombre LIMIT 500`,
      )
      .bind(...al.valores)
      .all<{ id: string; nombre: string; pais: string; conductores: number }>();
    c.header('Cache-Control', 'private, no-store');
    return c.json({ zonas: results });
  }
  const zona = await zonaVisible(c, c.req.query('zona'));
  const datos = await leerOperacion(db, zona, {
    conUbicacion: tienePermiso(c, 'viajes.ubicacion_en_vivo'),
  });
  c.header('Cache-Control', 'private, no-store');
  return c.json(datos);
});

/**
 * Quién mira la operación. El equipo interno (sin `equipo`) ve a todos los conductores de la ciudad.
 * C-MAPA-VIVO-GERENTE (8 dic 2026): el Gerente de Zona pasa su `equipo` y su `lider`: solo salen los
 * de SU equipo, su celular completo (es su gente: el mismo que ve en «Mi equipo») y su ubicación solo
 * si están libres, en la ciudad y aceptaron en Driver que su Gerente los vea (C-GERENTE-VE-CON-PERMISO,
 * C-EQUIPO-CONTACTAR). Los pedidos van solo como puntos redondeados, sin ningún dato del cliente.
 */
export type QuienMira = {
  conUbicacion: boolean;
  gerente?: { equipo: string | null; lider: string };
};

/** C-EQUIPO-SIN-N-MAS-1: cuánto se guarda la vista del mapa en vivo de un Gerente. */
export const MS_MAPA_VIVO_GUARDADO = 60_000;
type Guardado = { hasta: number; datos: Awaited<ReturnType<typeof leerOperacion>> };
let mapasGuardados = new WeakMap<D1Database, Map<string, Guardado>>();

/**
 * C-EQUIPO-SIN-N-MAS-1 (9 dic 2026): el mapa en vivo del Gerente se guarda un minuto (en la memoria
 * del servidor, por base y por equipo; mirar no escribe en la base). Dentro del minuto no se vuelve a leer.
 */
export async function mapaVivoGuardado(
  db: D1Database,
  clave: string,
  armar: () => ReturnType<typeof leerOperacion>,
) {
  let m = mapasGuardados.get(db);
  if (!m) mapasGuardados.set(db, (m = new Map()));
  const g = m.get(clave);
  if (g && g.hasta > Date.now()) return g.datos;
  const datos = await armar();
  // Tope de memoria: con muchos Gerentes, se empieza de nuevo (cada uno vuelve a leer una vez).
  if (m.size > 500) m.clear();
  m.set(clave, { hasta: Date.now() + MS_MAPA_VIVO_GUARDADO, datos });
  return datos;
}

/** Olvida todos los mapas guardados (lo usan las pruebas). */
export function olvidarMapasVivos() {
  mapasGuardados = new WeakMap();
}

export async function leerOperacion(
  db: D1Database,
  zona: { id: string; nombre: string; pais: string },
  quien: QuienMira,
) {
  const g = quien.gerente;
  const fila = await db
    .prepare('SELECT zona_horaria FROM zonas WHERE id = ?')
    .bind(zona.id)
    .first<{ zona_horaria: string | null }>();
  const desde = inicioDelDia(fila?.zona_horaria ?? 'UTC');
  const ultima = await db
    .prepare(
      `SELECT id, plantilla_nombre AS nombre, publico, creado_en AS en FROM avisos_masivos
        WHERE zona_id = ? AND publico IN ('repartidores', 'moto', 'carro')
        ORDER BY creado_en DESC LIMIT 1`,
    )
    .bind(zona.id)
    .first<{ id: string; nombre: string; publico: string; en: string }>();
  const [gente, hoy] = await Promise.all([
    db
      .prepare(
        `WITH g AS (${g ? DE_SU_EQUIPO : DE_LA_CIUDAD})
         SELECT g.id, g.nombre, g.telefono, r.conectado, r.pausado, r.lat, r.lng, r.ubicacion_en,
           r.zona_id AS zona_actual,
           -- C-GERENTE-VE-CON-PERMISO: solo cuenta el permiso dado a ESTE equipo (el equipo interno no lo usa).
           EXISTS (SELECT 1 FROM permisos_ubicacion_equipo p WHERE p.conductor_id = g.id
              AND p.equipo_id = ?3 AND p.permitido = 1) AS permite,
           (SELECT MAX(d.visto_en) FROM dispositivos d WHERE d.usuario_id = g.id
               AND (d.app IS NULL OR d.app = 'repartidor')) AS visto_en,
           v.tipo, v.marca, v.modelo, v.color, v.placa,
           COALESCE(v.estado = 'aprobado', 0) AS vehiculo_ok,
           EXISTS (SELECT 1 FROM habilitaciones h WHERE h.conductor_id = g.id
               AND h.estado = 'aprobada' AND h.servicio_id = v.tipo) AS habilitado,
           (SELECT COUNT(*) FROM dispositivos d WHERE d.usuario_id = g.id AND d.activo = 1
               AND (d.app IS NULL OR d.app = 'repartidor')) AS avisos,
           EXISTS (SELECT 1 FROM operaciones o WHERE o.conductor_id = g.id
               AND o.estado_general IN ('asignada', 'en_curso')) AS en_viaje,
           (SELECT ar.estado FROM avisos_recibos ar WHERE ar.usuario_id = g.id AND ar.aviso_id = ?2
             ORDER BY CASE ar.estado WHEN 'entregado' THEN 0 WHEN 'enviado' THEN 1 ELSE 2 END LIMIT 1) AS campana,
           (SELECT ar.error FROM avisos_recibos ar WHERE ar.usuario_id = g.id AND ar.aviso_id = ?2
               AND ar.estado = 'fallo' LIMIT 1) AS campana_error
         FROM g
         LEFT JOIN repartidores r ON r.usuario_id = g.id
         LEFT JOIN vehiculos v ON v.id = (
           SELECT v2.id FROM vehiculos v2 WHERE v2.conductor_id = g.id
            ORDER BY (v2.estado = 'aprobado') DESC, v2.creado_en DESC LIMIT 1)`,
      )
      // ?4 (el Gerente mismo) solo existe en la consulta del Gerente.
      .bind(zona.id, ultima?.id ?? '', g?.equipo ?? '', ...(g ? [g.lider] : []))
      .all<Fila>(),
    db
      .prepare(
        // C-OPERACION-MAPA-PEDIDOS: una sola lectura de los pedidos de hoy da los números y dónde
        // se pidió cada uno (la recogida del viaje, por su llave primaria).
        `SELECT o.estado_general AS estado, o.conductor_id IS NOT NULL AS aceptado,
                v.origen_lat AS lat, v.origen_lng AS lng
           FROM operaciones o LEFT JOIN viajes v ON v.operacion_id = o.id
          WHERE o.zona_id = ? AND o.creado_en >= ? AND o.estado_general <> 'pago_pendiente'
          ORDER BY o.creado_en DESC`,
      )
      .bind(zona.id, desde)
      .all<FilaPedido>(),
  ]);
  const pedidosHoy = hoy.results ?? [];
  const conUbicacion = quien.conUbicacion;
  const ahora = Date.now();
  const haceMin = (f: string | null) =>
    f ? Math.max(0, Math.round((ahora - Date.parse(`${f.replace(' ', 'T')}Z`)) / 60_000)) : null;
  const conductores = (gente.results ?? []).map((f) => {
    const senal = haceMin(f.ubicacion_en);
    const conSenal = senal !== null && senal <= MINUTOS_SENAL;
    const estado: EstadoConductor = !f.conectado
      ? 'desconectado'
      : !conSenal
        ? 'sin_senal'
        : f.en_viaje
          ? 'en_viaje'
          : f.pausado
            ? 'pausa'
            : 'libre';
    const vistos = [f.ubicacion_en, f.visto_en].filter((x): x is string => !!x).sort();
    return {
      id: f.id,
      nombre: f.nombre,
      telefono: g ? celularCompleto(f.telefono) : (f.telefono ?? ''),
      vehiculo: f.tipo
        ? {
            tipo: f.tipo,
            detalle: [f.marca, f.modelo, f.color].filter(Boolean).join(' '),
            placa: f.placa ?? '',
          }
        : null,
      puedeTrabajar: Boolean(f.vehiculo_ok && f.habilitado),
      estado,
      /** Minutos desde su última señal (conectado) o desde la última vez que se le vio. */
      haceMin: haceMin(vistos.at(-1) ?? null),
      avisos: Number(f.avisos) > 0,
      campana: ultima ? (f.campana ?? 'no_enviado') : null,
      campanaError: f.campana_error ?? '',
      ubicacion:
        conUbicacion &&
        estado !== 'desconectado' &&
        f.lat != null &&
        f.lng != null &&
        // C-MAPA-VIVO-GERENTE: al Gerente, solo libres (o en pausa), en su ciudad y con su permiso.
        (!g ||
          (Boolean(f.permite) &&
            (estado === 'libre' || estado === 'pausa') &&
            f.zona_actual === zona.id))
          ? { lat: f.lat, lng: f.lng }
          : null,
    };
  });
  const ORDEN: Record<EstadoConductor, number> = {
    en_viaje: 0,
    libre: 1,
    pausa: 2,
    sin_senal: 3,
    desconectado: 4,
  };
  conductores.sort(
    (a, b) =>
      ORDEN[a.estado] - ORDEN[b.estado] ||
      Number(b.puedeTrabajar) - Number(a.puedeTrabajar) ||
      a.nombre.localeCompare(b.nombre),
  );
  const ahoraConectados = conductores.filter((x) =>
    ['en_viaje', 'libre', 'pausa'].includes(x.estado),
  );
  const cuenta = (tipo: string) => ahoraConectados.filter((x) => x.vehiculo?.tipo === tipo).length;
  return {
    zona: { id: zona.id, nombre: zona.nombre, pais: zona.pais },
    generadoEn: new Date(ahora).toISOString(),
    desde,
    conUbicacion,
    resumen: {
      conectados: ahoraConectados.length,
      carros: cuenta('carro'),
      motos: cuenta('moto'),
      libres: conductores.filter((x) => x.estado === 'libre').length,
      enViaje: conductores.filter((x) => x.estado === 'en_viaje').length,
      enPausa: conductores.filter((x) => x.estado === 'pausa').length,
      sinSenal: conductores.filter((x) => x.estado === 'sin_senal').length,
      desconectados: conductores.filter((x) => x.estado === 'desconectado').length,
      registrados: conductores.length,
      puedenTrabajar: conductores.filter((x) => x.puedeTrabajar).length,
      conAvisos: conductores.filter((x) => x.avisos).length,
      sinAvisos: conductores.filter((x) => !x.avisos).length,
    },
    hoy: {
      pedidos: pedidosHoy.length,
      aceptados: pedidosHoy.filter((p) => p.aceptado).length,
      completados: pedidosHoy.filter((p) => p.estado === 'terminada').length,
      sinConductor: pedidosHoy.filter((p) => p.estado === 'sin_conductor').length,
      cancelados: pedidosHoy.filter((p) => p.estado === 'cancelada').length,
      buscando: pedidosHoy.filter((p) => p.estado === 'buscando').length,
    },
    pedidosMapa: conUbicacion ? puntosDePedidos(pedidosHoy) : [],
    ultimaCampana: ultima
      ? {
          nombre: ultima.nombre,
          publico: ultima.publico,
          en: ultima.en,
          entregados: conductores.filter((x) => x.campana === 'entregado').length,
          fallidos: conductores.filter((x) => x.campana === 'fallo').length,
          pendientes: conductores.filter((x) => x.campana === 'enviado').length,
        }
      : null,
    conductores,
  };
}
