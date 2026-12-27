import { Hono } from 'hono';
import {
  CONFIANZA,
  VIAJE_DIRECTO,
  codigoCortoConductor,
  distanciaKm,
  enlaceViajeDirecto,
  normalizarCodigoConductor,
} from '@tumbite/compartido';
import { sqlElegiblesDelReparto } from '../ciudadesVecinas';
import type { Env } from '../env';
import { notificar } from '../notificaciones';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos } from '../validar';
import { asegurarCodigoRepartidor } from '../cuentaPais';
import { TEXTO_DIRECTO } from '../viajeDirectoTextos';
import { sqlPruebaSinRealesDeCliente } from '../pruebaSinReales';

export { TEXTO_DIRECTO };

/**
 * C-VIAJE-DIRECTO (17 dic 2026, orden de Richard por Gerencia) — todos los países, nace en la fila de
 * taxis de noche de El Vigía. El pasajero que ya está con su conductor le pide el viaje DIRECTO con
 * su código («0428»), sin haber viajado antes con él. Copiado del PIN de las filas de aeropuerto de
 * Uber y del QR del taxi parado en la calle (FreeNow, Careem): el pasajero y el conductor están
 * juntos, el viaje es para el que lo tiene. Ficha: docs/investigaciones-rea/2026-12-17-viaje-directo-por-codigo.md.
 *
 * Se apoya en el conductor de confianza (C-CONDUCTOR-CONFIANZA): el viaje nace con
 * `conductor_preferido_id` = ese conductor y `turnoDeConfianza` se lo ofrece solo a él por un minuto;
 * si no lo toma, pasa al despacho normal y al pasajero se le avisa (una vez). Precio, comisión y bono:
 * los de siempre (nada aquí los toca).
 *
 * Candados contra el abuso (para no saltarse la fila de otros ni inventar viajes):
 * - solo un conductor CONECTADO, de la ciudad y el servicio del viaje, con ubicación reciente, libre
 *   y a 200 m o menos de la recogida (está con el pasajero);
 * - seis pedidos directos por pasajero al día y cuatro por conductor a la hora;
 * - la búsqueda no dice quién es el conductor si no está cerca, y frena a quien prueba números.
 */
export const viajeDirecto = new Hono<{ Bindings: Env; Variables: Variables }>();

type Cotizacion = {
  servicio_id: string;
  zona_id: string;
  origen_lat: number;
  origen_lng: number;
};

export type ConductorDirecto = {
  conductorId: string;
  codigo: string;
  nombre: string;
  foto: boolean;
  vehiculo: {
    tipo: string;
    marca: string | null;
    modelo: string | null;
    color: string | null;
    placa: string | null;
  } | null;
};

const nombrePila = (n: string | null | undefined) =>
  String(n ?? '')
    .trim()
    .split(/\s+/)[0] ?? '';

/**
 * Frena a quien prueba números al azar (búsquedas por pasajero y hora). En memoria de cada servidor:
 * mirar no escribe en la base. El candado de verdad es la distancia: solo sale quien está al lado.
 */
const busquedas = new Map<string, number[]>();
export function contarBusqueda(clienteId: string, ahora = Date.now()): boolean {
  const hora = ahora - 3_600_000;
  const lista = (busquedas.get(clienteId) ?? []).filter((t) => t > hora);
  if (lista.length >= VIAJE_DIRECTO.busquedasPorHora) {
    busquedas.set(clienteId, lista);
    return false;
  }
  lista.push(ahora);
  busquedas.set(clienteId, lista);
  if (busquedas.size > 5_000) busquedas.clear();
  return true;
}

/** La cotización del pasajero (de ella salen la ciudad, el servicio y la recogida). */
async function cotizacionDe(db: D1Database, clienteId: string, cotizacionId: string) {
  const cot = await db
    .prepare(
      'SELECT servicio_id, zona_id, origen_lat, origen_lng FROM cotizaciones_viaje WHERE id = ? AND cliente_id = ?',
    )
    .bind(cotizacionId, clienteId)
    .first<Cotizacion>();
  if (!cot) throw new ErrorDatos('Vuelve a calcular el precio del viaje.', 'cotizacionId', 404);
  return cot;
}

/**
 * Busca al conductor por su código entre los CONECTADOS de la ciudad y el servicio del viaje, y
 * comprueba los candados. Solo lee. `paraPedir` suma los topes de pedidos directos.
 */
export async function buscarConductorDirecto(
  db: D1Database,
  clienteId: string,
  cot: Cotizacion,
  texto: string,
  paraPedir = false,
): Promise<ConductorDirecto> {
  const cod = normalizarCodigoConductor(texto);
  if (!cod) throw new ErrorDatos(TEXTO_DIRECTO.codigo, 'directo', 422, 'directo_codigo');
  const mostrado = cod.tipo === 'numero' ? codigoCortoConductor(cod.numero) : cod.codigo;
  const { results } = await db
    .prepare(
      `SELECT e.conductor_id, e.lat, e.lng, r.codigo, us.nombre, h.tipo, h.marca, h.modelo, h.color, h.placa,
              EXISTS (SELECT 1 FROM kyc ky WHERE ky.usuario_id = e.conductor_id AND ky.estado = 'aprobado'
                        AND ky.selfie_miniatura IS NOT NULL) AS foto,
              (EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = e.conductor_id)
                OR EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = e.conductor_id AND o.estado = 'ofrecida')
                OR EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = e.conductor_id AND f.estado = 'ofrecida')) AS ocupado,
              EXISTS (SELECT 1 FROM bloqueos_usuario b WHERE (b.usuario_id = ?6 AND b.bloqueado_id = e.conductor_id)
                        OR (b.usuario_id = e.conductor_id AND b.bloqueado_id = ?6)) AS bloqueado
         FROM ${sqlElegiblesDelReparto('?2', '?1')}
         -- C-CIUDADES-VECINAS: CROSS JOIN fija el orden (primero la ciudad); con JOIN recorre a todos.
         CROSS JOIN repartidores r ON r.usuario_id = e.conductor_id
         CROSS JOIN usuarios us ON us.id = e.conductor_id
         LEFT JOIN vehiculos h ON h.id = e.vehiculo_id
        WHERE e.servicio_id = ?1 AND e.lat IS NOT NULL
          AND e.ubicacion_en > datetime('now', ?3)
          AND (r.codigo = ?4 OR (?5 <> '' AND substr(r.codigo, -6) = ?5))
          AND e.conductor_id <> ?6
          AND ${sqlPruebaSinRealesDeCliente('?6')}`,
    )
    .bind(
      cot.servicio_id,
      cot.zona_id,
      `-${VIAJE_DIRECTO.segundosUbicacion} seconds`,
      cod.tipo === 'completo' ? cod.codigo : '',
      cod.tipo === 'numero' ? cod.numero : '',
      clienteId,
    )
    .all<{
      conductor_id: string;
      lat: number;
      lng: number;
      codigo: string;
      nombre: string | null;
      tipo: string | null;
      marca: string | null;
      modelo: string | null;
      color: string | null;
      placa: string | null;
      foto: number;
      ocupado: number;
      bloqueado: number;
    }>();
  // Un bloqueo se trata como «no está»: nunca se dice que existe.
  const vistos = results
    .filter((r) => r.bloqueado !== 1)
    .map((r) => ({
      ...r,
      metros:
        distanciaKm({ lat: r.lat, lng: r.lng }, { lat: cot.origen_lat, lng: cot.origen_lng }) *
        1000,
    }))
    .sort((a, b) => a.metros - b.metros);
  if (!vistos.length)
    throw new ErrorDatos(
      TEXTO_DIRECTO.noEncontrado(mostrado),
      'directo',
      404,
      'directo_no_encontrado',
    );
  const cerca = vistos.find((r) => r.metros <= VIAJE_DIRECTO.metrosMaximo);
  if (!cerca) throw new ErrorDatos(TEXTO_DIRECTO.lejos, 'directo', 409, 'directo_lejos');
  if (cerca.ocupado === 1)
    throw new ErrorDatos(TEXTO_DIRECTO.ocupado, 'directo', 409, 'directo_ocupado');
  if (paraPedir) {
    const topes = await db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM viajes_directos WHERE cliente_id = ?1 AND creado_en > datetime('now', '-1 day')) AS cliente,
                (SELECT COUNT(*) FROM viajes_directos WHERE conductor_id = ?2 AND creado_en > datetime('now', '-1 hour')) AS conductor`,
      )
      .bind(clienteId, cerca.conductor_id)
      .first<{ cliente: number; conductor: number }>();
    if (Number(topes?.cliente ?? 0) >= VIAJE_DIRECTO.porClienteDia)
      throw new ErrorDatos(TEXTO_DIRECTO.topeCliente, 'directo', 429, 'directo_tope_cliente');
    if (Number(topes?.conductor ?? 0) >= VIAJE_DIRECTO.porConductorHora)
      throw new ErrorDatos(TEXTO_DIRECTO.topeConductor, 'directo', 429, 'directo_tope_conductor');
  }
  return {
    conductorId: cerca.conductor_id,
    codigo: codigoCortoConductor(cerca.codigo),
    nombre: nombrePila(cerca.nombre),
    foto: cerca.foto === 1,
    vehiculo: cerca.tipo
      ? {
          tipo: cerca.tipo,
          marca: cerca.marca,
          modelo: cerca.modelo,
          color: cerca.color,
          placa: cerca.placa,
        }
      : null,
  };
}

/** Al pedir: el conductor del viaje directo (con todos los candados y los topes). */
export async function conductorDirectoParaPedir(
  db: D1Database,
  clienteId: string,
  cot: Cotizacion,
  texto: string,
): Promise<string> {
  return (await buscarConductorDirecto(db, clienteId, cot, texto, true)).conductorId;
}

/** El viaje nació directo: queda anotado (los topes cuentan desde aquí). */
export async function anotarViajeDirecto(
  db: D1Database,
  a: { operacionId: string; clienteId: string; conductorId: string },
) {
  await db
    .prepare(
      'INSERT OR IGNORE INTO viajes_directos (operacion_id, cliente_id, conductor_id) VALUES (?, ?, ?)',
    )
    .bind(a.operacionId, a.clienteId, a.conductorId)
    .run();
}

/**
 * El conductor elegido aceptó: queda como conductor de confianza del pasajero para los viajes
 * siguientes (si todavía cabe en sus tres). Nunca frena la aceptación.
 */
export async function directoAceptado(db: D1Database, operacionId: string, conductorId: string) {
  await db
    .prepare(
      `INSERT OR IGNORE INTO conductores_confianza (cliente_id, conductor_id)
       SELECT d.cliente_id, d.conductor_id FROM viajes_directos d
        WHERE d.operacion_id = ?1 AND d.conductor_id = ?2
          AND (SELECT COUNT(*) FROM conductores_confianza k WHERE k.cliente_id = d.cliente_id) < ?3`,
    )
    .bind(operacionId, conductorId, CONFIANZA.maxConductores)
    .run();
}

/**
 * El conductor elegido no tomó el viaje (no aceptó a tiempo, lo rechazó o ya no estaba libre): pasa
 * a los demás y el pasajero lo sabe, UNA vez (la marca va en la misma sentencia que decide avisar).
 */
export async function avisarDirectoNoTomado(
  env: Env | undefined,
  db: D1Database,
  operacionId: string,
  clienteId: string,
) {
  const r = await db
    .prepare(
      `UPDATE viajes_directos SET avisado_en = datetime('now')
        WHERE operacion_id = ? AND avisado_en IS NULL
        RETURNING conductor_id`,
    )
    .bind(operacionId)
    .first<{ conductor_id: string }>();
  if (!r || !env) return;
  const conductor = await db
    .prepare('SELECT nombre FROM usuarios WHERE id = ?')
    .bind(r.conductor_id)
    .first<{ nombre: string | null }>()
    .catch(() => null);
  const quien = nombrePila(conductor?.nombre);
  await notificar(env, db, { id: clienteId, app: 'cliente' }, (i) => ({
    ...(i === 'en'
      ? {
          titulo: quien ? `${quien} didn’t take your ride` : 'Your driver didn’t take your ride',
          cuerpo: 'We’re finding you the nearest driver. Your price stays the same.',
        }
      : {
          titulo: quien ? `${quien} no tomó tu viaje` : 'Tu conductor no tomó el viaje',
          cuerpo: 'Te estamos buscando el conductor más cercano. Tu precio sigue igual.',
        }),
    datos: { tipo: 'viaje', operacionId },
  })).catch((e: unknown) => console.error('viaje directo: aviso al pasajero', e));
}

/** Buscar al conductor por su código para confirmar que es él (foto, primer nombre, vehículo, placa). */
viajeDirecto.get('/viajes/conductor-directo', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const codigo = String(c.req.query('codigo') ?? '');
  const cot = await cotizacionDe(db, u.id, String(c.req.query('cotizacionId') ?? ''));
  if (!contarBusqueda(u.id))
    throw new ErrorDatos(TEXTO_DIRECTO.muchasBusquedas, 'directo', 429, 'directo_busquedas');
  const d = await buscarConductorDirecto(db, u.id, cot, codigo);
  return c.json({
    conductor: {
      codigo: d.codigo,
      nombre: d.nombre,
      foto: d.foto,
      vehiculo: d.vehiculo,
    },
    segundos: CONFIANZA.segundosOfertaExclusiva,
  });
});

/** La foto del conductor buscado: solo la miniatura aprobada, y solo si está al lado del pasajero. */
viajeDirecto.get('/viajes/conductor-directo/foto', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const cot = await cotizacionDe(db, u.id, String(c.req.query('cotizacionId') ?? ''));
  const d = await buscarConductorDirecto(db, u.id, cot, String(c.req.query('codigo') ?? ''));
  const f = d.foto
    ? await db
        .prepare(
          "SELECT selfie_miniatura FROM kyc WHERE usuario_id = ? AND estado = 'aprobado' AND selfie_miniatura IS NOT NULL",
        )
        .bind(d.conductorId)
        .first<{ selfie_miniatura: string }>()
    : null;
  const obj = f && c.env.BUCKET ? await c.env.BUCKET.get(f.selfie_miniatura) : null;
  if (!obj) throw new ErrorDatos('No hay foto para mostrar.', undefined, 404);
  return new Response(obj.body, {
    headers: {
      'content-type': 'image/webp',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
});

/** Driver: su código para pasajeros (el corto que dicta), el ID entero y el enlace de su QR. */
viajeDirecto.get('/repartidor/codigo-pasajeros', async (c) => {
  const u = exigir(c, 'repartidor');
  const codigo = await asegurarCodigoRepartidor(base(c), u.id);
  // El QR abre «Pedir viaje» en el servicio de su vehículo activo (Carro o Moto).
  const vehiculo = await base(c)
    .prepare(
      'SELECT h.tipo FROM repartidores d JOIN vehiculos h ON h.id = d.vehiculo_activo_id WHERE d.usuario_id = ?',
    )
    .bind(u.id)
    .first<{ tipo: string }>();
  const sitio = (c.env.SITIO_URL ?? new URL(c.req.url).origin).replace(/\/$/, '');
  return c.json({
    codigo,
    corto: codigo ? codigoCortoConductor(codigo) : null,
    enlace: codigo
      ? enlaceViajeDirecto(sitio, codigo, vehiculo?.tipo === 'carro' ? 'carro' : 'moto')
      : null,
    segundos: CONFIANZA.segundosOfertaExclusiva,
    metros: VIAJE_DIRECTO.metrosMaximo,
  });
});
