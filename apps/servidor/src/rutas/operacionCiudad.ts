import { tipoDe } from '../tipoOperador';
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
  carroceria: string | null;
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
        `WITH g AS (
           SELECT u.id, u.nombre, u.telefono FROM usuarios u
             LEFT JOIN repartidores r ON r.usuario_id = u.id
            WHERE u.rol = 'repartidor' AND u.activo = 1
              AND (r.zona_id = ?1 OR r.zona_base_id = ?1 OR u.zona_id = ?1)
         )
         SELECT g.id, g.nombre, g.telefono, r.conectado, r.pausado, r.lat, r.lng, r.ubicacion_en,
           (SELECT MAX(d.visto_en) FROM dispositivos d WHERE d.usuario_id = g.id
               AND (d.app IS NULL OR d.app = 'repartidor')) AS visto_en,
           v.tipo,v.carroceria, v.marca, v.modelo, v.color, v.placa,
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
           SELECT v2.id FROM vehiculos v2 WHERE v2.conductor_id = g.id AND v2.estado NOT IN ('rechazado','retirado')
            ORDER BY (v2.estado = 'aprobado') DESC, v2.creado_en DESC,v2.id LIMIT 1)`,
      )
      .bind(zona.id, ultima?.id ?? '')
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
  const conUbicacion = tienePermiso(c, 'viajes.ubicacion_en_vivo');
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
      telefono: f.telefono ?? '',
      vehiculo: f.tipo
        ? {
            tipo:
              f.tipo === 'carro' && tipoDe({ tipo: f.tipo, carroceria: f.carroceria }) === 'camion'
                ? 'camion'
                : f.tipo,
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
        conUbicacion && estado !== 'desconectado' && f.lat != null && f.lng != null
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
  c.header('Cache-Control', 'private, no-store');
  return c.json({
    zona: { id: zona.id, nombre: zona.nombre, pais: zona.pais },
    generadoEn: new Date(ahora).toISOString(),
    desde,
    conUbicacion,
    resumen: {
      conectados: ahoraConectados.length,
      carros: cuenta('carro'),
      motos: cuenta('moto'),
      camiones: cuenta('camion'),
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
  });
});
