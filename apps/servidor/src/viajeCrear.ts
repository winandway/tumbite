import {
  type PaqueteEnvio,
  VIAJE_PROGRAMADO,
  telefonoCanonico,
  validarHoraViajeProgramado,
} from '@tumbite/compartido';
import type { Env } from './env';
import { crearStripe } from './stripe';
import { ErrorDatos } from './validar';

/**
 * Nacimiento de un viaje (o envío) desde su cotización: la operación, el viaje y, en Envíos, el
 * paquete, en un solo lote. Lo usan «pedir ya» (rutas/viajesPasajero.ts) y el reloj cuando llega la
 * hora de un viaje programado (C-VIAJE-PROGRAMADO). La cotización ya apunta a la operación: el
 * precio es el de la cotización, siempre.
 */
export const ESTADOS_ACTIVOS = "('pago_pendiente', 'buscando', 'asignada', 'en_curso')";

/** El código de 4 dígitos que el pasajero le dice al conductor para empezar. */
export function pinNuevo(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
  return String(n % 10_000).padStart(4, '0');
}

const ESTADO_GENERAL = new Map([
  ['buscando', 'buscando'],
  ['pago_pendiente', 'pago_pendiente'],
  ['cancelado', 'cancelada'],
]);

/** «2026-11-14T15:30:00.000Z» → «2026-11-14 15:30:00» (el formato de datetime() de SQLite). */
export const fechaSql = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');

export type FilaEncargoNueva = {
  comercio: string;
  queRetirar: string;
  aNombreDe: string;
  numeroPedido: string | null;
  valorDeclarado: number | null;
  codigoRetiro: string;
  fotoEnPuerta: boolean;
};

export type NuevoViaje = {
  op: string;
  cotizacionId: string;
  clienteId: string;
  tipo: 'viaje_pasajero' | 'envio_paquete';
  estado: 'buscando' | 'pago_pendiente' | 'cancelado';
  metodoPago: string;
  paquete: PaqueteEnvio | null;
  pinEntrega: string;
  /** C-ENCARGOS: la compra ya pagada que se retira; nace en el mismo lote que el viaje. */
  encargo?: FilaEncargoNueva | null;
  /**
   * «Pedir ya»: marca la cotización usada y exige que no haya otro viaje activo del mismo tipo.
   * Programado: la cotización ya quedó apartada al reservar (no se vuelve a marcar).
   */
  exigirSinActivo: boolean;
  programadoPara?: string | null;
  /** C-CONDUCTOR-CONFIANZA: a quién se le ofrece primero (uno de los de confianza del cliente). */
  conductorPreferidoId?: string | null;
  /** C-VIAJES-FIJOS: el viaje fijo de donde nace y, si lleva a un menor, su nombre y su PIN fijo. */
  rutinaId?: string | null;
  menor?: { nombre: string; pin: string } | null;
  /** C-SALDO-CLIENTE: lo que cubre el Saldo Divoox ya apartado; nace con el viaje, en el mismo lote. */
  saldoDivoox?: number;
  /** C-PAGO-DIVIDIDO: con Pago Móvil, la parte que va por Pago Móvil (el resto en efectivo). */
  pagoMovilParte?: number | null;
  /**
   * C-VIAJE-PROGRAMADO: el viaje nace en el MISMO lote que cambia la reserva (tomarla o cancelarla
   * tarde), y solo si la reserva quedó en ese estado. Así un corte a la mitad nunca deja una reserva
   * «activada» sin viaje ni un viaje de una reserva que ya no corresponde.
   */
  reserva?: {
    estado: 'activado' | 'cancelado';
    cambio: D1PreparedStatement;
    despues?: D1PreparedStatement[];
  };
};

/** Devuelve true si el viaje nació en este lote (false: la cotización ya no servía). */
export async function crearViajeDeCotizacion(db: D1Database, v: NuevoViaje): Promise<boolean> {
  const general = ESTADO_GENERAL.get(v.estado) ?? v.estado;
  const conReserva = v.reserva
    ? ` AND EXISTS (SELECT 1 FROM viajes_programados WHERE id = ?1 AND estado = '${v.reserva.estado}')`
    : '';
  const r = await db.batch([
    ...(v.reserva ? [v.reserva.cambio] : []),
    ...(v.exigirSinActivo
      ? [
          db
            .prepare(
              `UPDATE cotizaciones_viaje SET usada_en = datetime('now'), operacion_id = ?1
                WHERE id = ?2 AND cliente_id = ?3 AND usada_en IS NULL AND vence_en > datetime('now')
                  AND NOT EXISTS (SELECT 1 FROM operaciones o WHERE o.cliente_id = ?3
                                   AND o.tipo_operacion = ?4 AND o.estado_general IN ${ESTADOS_ACTIVOS}
                                   -- C-ENCARGOS: un envío y un encargo pueden ir a la vez (uno de cada uno).
                                   AND (?4 != 'envio_paquete' OR o.servicio_id = cotizaciones_viaje.servicio_id))`,
            )
            .bind(v.op, v.cotizacionId, v.clienteId, v.tipo),
        ]
      : []),
    db
      .prepare(
        `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general, ultima_clave)
         SELECT ?1, servicio_id, ?5, cliente_id, zona_id, ?4, ?3
           FROM cotizaciones_viaje WHERE id = ?2 AND operacion_id = ?1
            AND NOT EXISTS (SELECT 1 FROM operaciones WHERE id = ?1)${conReserva}`,
      )
      .bind(v.op, v.cotizacionId, `pedir:${v.cotizacionId}`, general, v.tipo),
    db
      .prepare(
        `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultimo_actor_id, ultima_clave,
           origen_lat, origen_lng, origen_direccion, destino_lat, destino_lng, destino_direccion,
           pasajeros, pin_recogida, metodo_pago, cotizacion_id, categoria, programado_para,
           conductor_preferido_id, rutina_id, menor_nombre, ref_tasa, ref_fecha,
           origen_direccion_id, saldo_divoox, pago_movil_parte)
         SELECT ?1, ?6, 'cliente', cliente_id, ?3, origen_lat, origen_lng, origen_direccion,
                destino_lat, destino_lng, destino_direccion, 1, ?4, ?5, id, categoria, ?7, ?8, ?9, ?10,
                -- C-BS-EN-MANO: la tasa fijada al cotizar viaja con el viaje.
                ref_tasa, ref_fecha,
                -- C-FOTO-RECOGIDA: la dirección guardada de donde sale (o nada: punto suelto).
                origen_direccion_id, ?11, ?12
           FROM cotizaciones_viaje WHERE id = ?2 AND operacion_id = ?1
            AND NOT EXISTS (SELECT 1 FROM viajes WHERE operacion_id = ?1)
            AND EXISTS (SELECT 1 FROM operaciones WHERE id = ?1)${conReserva}`,
      )
      .bind(
        v.op,
        v.cotizacionId,
        `pedir:${v.cotizacionId}`,
        // C-VIAJES-FIJOS: el menor usa el PIN fijo que le enseñó su responsable.
        v.menor?.pin ?? pinNuevo(),
        v.metodoPago,
        v.estado,
        v.programadoPara ?? null,
        v.conductorPreferidoId ?? null,
        v.rutinaId ?? null,
        v.menor?.nombre ?? null,
        v.saldoDivoox ?? 0,
        v.pagoMovilParte ?? null,
      ),
    // C-VIAJE-PARADAS: las paradas de la cotización nacen con el viaje, en su orden.
    db
      .prepare(
        `INSERT OR IGNORE INTO paradas_viaje (operacion_id, orden, lat, lng, direccion)
         SELECT ?1, j.key + 1, json_extract(j.value, '$.lat'), json_extract(j.value, '$.lng'),
                COALESCE(json_extract(j.value, '$.direccion'), '')
           FROM cotizaciones_viaje q, json_each(q.paradas_json) j
          WHERE q.id = ?2 AND q.operacion_id = ?1 AND q.paradas_json != '[]'
            AND EXISTS (SELECT 1 FROM viajes WHERE operacion_id = ?1)`,
      )
      .bind(v.op, v.cotizacionId),
    ...(v.tipo === 'envio_paquete' && v.paquete
      ? [
          db
            .prepare(
              `INSERT OR IGNORE INTO envios_persona (operacion_id, descripcion, valor_declarado, destinatario_nombre, destinatario_telefono, pin_entrega, tamano)
               SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM operaciones WHERE id = ?)`,
            )
            .bind(
              v.op,
              v.paquete.descripcion,
              v.paquete.valorDeclarado,
              v.paquete.destinatario.nombre,
              // C-ENCARGOS: quien recibe es el mismo cliente (su celular, si lo tiene).
              telefonoCanonico(v.paquete.destinatario.telefono) ?? v.paquete.destinatario.telefono,
              v.pinEntrega,
              v.paquete.tamano ?? 'pequeno',
              v.op,
            ),
        ]
      : []),
    ...(v.encargo
      ? [
          db
            .prepare(
              `INSERT OR IGNORE INTO encargos (operacion_id, comercio_nombre, que_retirar, a_nombre_de, numero_pedido, ya_pagado, valor_declarado, codigo_retiro, foto_en_puerta)
               SELECT ?, ?, ?, ?, ?, 1, ?, ?, ? WHERE EXISTS (SELECT 1 FROM operaciones WHERE id = ?)`,
            )
            .bind(
              v.op,
              v.encargo.comercio,
              v.encargo.queRetirar,
              v.encargo.aNombreDe,
              v.encargo.numeroPedido,
              v.encargo.valorDeclarado,
              v.encargo.codigoRetiro,
              v.encargo.fotoEnPuerta ? 1 : 0,
              v.op,
            ),
        ]
      : []),
    ...(v.reserva?.despues ?? []),
  ]);
  // Con reserva, r[0] es su cambio: true si esta llamada la tomó (o la canceló).
  return Boolean(r[0]?.meta.changes);
}

/** La tarjeta guardada de la persona (la de su último pago con tarjeta), o null. */
export async function tarjetaGuardada(env: Env, db: D1Database, clienteId: string) {
  const stripe = crearStripe(env.STRIPE_SECRET_KEY);
  if (!stripe) return null;
  const u = await db
    .prepare('SELECT stripe_cliente FROM usuarios WHERE id = ?')
    .bind(clienteId)
    .first<{ stripe_cliente: string | null }>();
  if (!u?.stripe_cliente) return null;
  const lista = await stripe.get<{ data?: { id: string }[] }>(
    `/customers/${u.stripe_cliente}/payment_methods`,
    { type: 'card', limit: 1 },
  );
  const pm = lista.data?.[0]?.id;
  return pm ? { cliente: u.stripe_cliente, pm } : null;
}

export type Programar = {
  op: string;
  cotizacionId: string;
  servicioId: string;
  zonaId: string;
  metodoPago: string;
  paquete: PaqueteEnvio | null;
  programadoPara: Date;
  /** C-VIAJES-FIJOS: la salida de un viaje fijo (no cuenta para el tope de 5 reservas a mano). */
  rutinaId?: string | null;
  /** C-CONDUCTOR-CONFIANZA: a quién se le ofrece primero cuando llegue la hora. */
  conductorPreferidoId?: string | null;
  /** C-PAGO-DIVIDIDO: la parte por Pago Móvil, guardada con la reserva hasta que nace el viaje. */
  pagoMovilParte?: number | null;
};

/**
 * C-VIAJE-PROGRAMADO: reservar. La cotización queda apartada para la operación que nacerá (precio
 * fijo) y la reserva espera en viajes_programados. Repetir la misma reserva devuelve la misma.
 */
export async function programarViaje(env: Env, db: D1Database, u: { id: string }, p: Programar) {
  const v = validarHoraViajeProgramado(p.programadoPara);
  if (v !== 'ok')
    throw new ErrorDatos(
      v === 'pronto'
        ? 'Elige una hora de al menos 30 minutos desde ahora.'
        : 'Se puede reservar hasta 7 días adelante.',
      'programadoPara',
      422,
    );
  const pendientes = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM viajes_programados WHERE cliente_id = ? AND estado = 'programado' AND rutina_id IS NULL",
    )
    .bind(u.id)
    .first<{ n: number }>();
  if (!p.rutinaId && Number(pendientes?.n ?? 0) >= VIAJE_PROGRAMADO.maxPendientes)
    throw new ErrorDatos(
      'Puedes tener hasta 5 viajes programados a la vez.',
      'programadoPara',
      409,
    );
  // Con tarjeta se cobra a la hora con la tarjeta guardada (como Uber): sin una, no se reserva.
  let ref: string | null = null;
  if (p.metodoPago === 'tarjeta') {
    const t = await tarjetaGuardada(env, db, u.id);
    if (!t)
      throw new ErrorDatos(
        'Para reservar con tarjeta, primero paga un viaje con tarjeta en la app (queda guardada).',
        'metodoPago',
        409,
      );
    ref = t.pm;
  }
  const hora = fechaSql(p.programadoPara);
  const r = await db.batch([
    db
      .prepare(
        `UPDATE cotizaciones_viaje SET usada_en = datetime('now'), operacion_id = ?1
          WHERE id = ?2 AND cliente_id = ?3 AND usada_en IS NULL AND vence_en > datetime('now')`,
      )
      .bind(p.op, p.cotizacionId, u.id),
    db
      .prepare(
        `INSERT INTO viajes_programados (id, cliente_id, cotizacion_id, servicio_id, zona_id, programado_para,
           metodo_pago, metodo_pago_ref, paquete_json, rutina_id, conductor_preferido_id, pago_movil_parte)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12
          WHERE EXISTS (SELECT 1 FROM cotizaciones_viaje WHERE id = ?3 AND operacion_id = ?1)`,
      )
      .bind(
        p.op,
        u.id,
        p.cotizacionId,
        p.servicioId,
        p.zonaId,
        hora,
        p.metodoPago,
        ref,
        p.paquete ? JSON.stringify(p.paquete) : null,
        p.rutinaId ?? null,
        p.conductorPreferidoId ?? null,
        p.pagoMovilParte ?? null,
      ),
  ]);
  if (!r[0]?.meta.changes) {
    const otra = await db
      .prepare('SELECT operacion_id FROM cotizaciones_viaje WHERE id = ? AND usada_en IS NOT NULL')
      .bind(p.cotizacionId)
      .first<{ operacion_id: string }>();
    if (otra) return { viaje: { id: otra.operacion_id }, programado: true };
    throw new ErrorDatos('El precio venció. Vuelve a cotizar el viaje.', 'cotizacionId', 409);
  }
  return {
    viaje: { id: p.op, programadoPara: p.programadoPara.toISOString() },
    programado: true,
  };
}
