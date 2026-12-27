import {
  RADIO_LLEGADA_M,
  errorNombre,
  leerTelefono,
  metrosEntre,
  nombreLimpio,
} from '@tumbite/compartido';
import { z } from 'zod';
import { nuevoToken, sha256 } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { enviarSms } from './sms';
import { cortoViajeTercero } from './smsVenezuelaTextos';
import { ErrorDatos } from './validar';

/**
 * C-VIAJE-TERCERO (6 dic 2026, orden de Richard por Gerencia) — todos los países donde Moto o Carro
 * están abiertos. «Viaje para otra persona», como «Pedir para alguien más» de Uber: quien tiene la
 * app pide un viaje para alguien que no la tiene (un abuelo, un niño, una visita), lo paga y lo sigue
 * en vivo. No es un servicio aparte: es una marca dentro de Moto o Carro.
 *
 * - Paga SIEMPRE quien pide: saldo, tarjeta o pago móvil antes de que la persona suba, o efectivo
 *   solo si quien pide está con ella en el punto de recogida (casilla obligatoria y su celular a
 *   menos de RADIO_LLEGADA_M del punto). La persona nunca paga ni ve precios.
 * - Desde el 26 dic 2026 (orden de Richard) nace SIN código, como el viaje propio. Quedan la placa,
 *   la foto del conductor, el enlace en vivo y «Mi pasajero no está en el vehículo». Solo los viajes
 *   que ya estaban en marcha con código lo conservan hasta terminar.
 * - Con pago móvil, el conductor confirma que le llegó ANTES de que la persona suba; sin eso el viaje
 *   no arranca, y si a los cinco minutos sigue sin confirmar, se le avisa a quien pidió.
 * - Con efectivo, el conductor toca «Cobré en efectivo» antes de arrancar.
 * - La persona, si quien pide puso su celular, recibe UN mensaje con la placa y el enlace
 *   para seguir el viaje sin app (el mismo seguimiento público de «Compartir viaje»).
 * - Quien pide recibe cada paso con el nombre de la persona y, al llegar, «Rosa llegó a su destino».
 * - Al borrar la cuenta de quien pidió, el nombre y el celular de la persona se borran.
 */

/** Lo que manda la app al pedir. */
export const esquemaParaOtro = z.object({
  nombre: z.string().max(80),
  telefono: z.string().max(30).optional(),
  /** Para pagar en efectivo: «Voy a estar con Rosa cuando la recojan y le pago al conductor». */
  conQuienPide: z.boolean().optional(),
  /** Dónde está quien pide al pedir (solo cuenta para el efectivo). */
  ubicacion: z
    .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
    .optional(),
});
export type ParaOtro = z.infer<typeof esquemaParaOtro>;

/** El nombre de pila: lo que se dice en la calle y en los avisos. */
export const primerNombre = (n: string | null | undefined) =>
  (n ?? '').trim().split(/\s+/)[0] ?? '';

/** ¿Lo que queda por pagar en mano incluye efectivo? (efectivo, o pago dividido con su resto en efectivo). */
export const llevaEfectivo = (metodo: string, pagoMovilParte: number | null | undefined) =>
  metodo === 'efectivo' || (pagoMovilParte != null && pagoMovilParte > 0);

/**
 * Comprueba los datos de la persona y la forma de pago, y devuelve lo que se guarda (nombre limpio y
 * celular en formato internacional). Lanza el error en palabras si algo no sirve.
 */
export function revisarParaOtro(
  p: ParaOtro,
  ctx: {
    pais: string | null | undefined;
    origen: { lat: number; lng: number };
    metodoPago: string;
    pagoMovilParte: number | null | undefined;
    esEnvio: boolean;
  },
): { nombre: string; telefono: string | null } {
  if (ctx.esEnvio)
    throw new ErrorDatos(
      'Un envío no se pide para otra persona: pon sus datos en quien recibe.',
      'paraOtro',
      422,
    );
  const malNombre = errorNombre(p.nombre, 'es');
  if (malNombre) throw new ErrorDatos(malNombre, 'nombre', 422);
  const nombre = nombreLimpio(p.nombre);
  let telefono: string | null = null;
  if (p.telefono?.trim()) {
    const t = leerTelefono(p.telefono, ctx.pais ?? null, { soloCelular: true });
    if (!t.ok)
      throw new ErrorDatos(
        'El celular de la persona que viaja no parece válido. Revísalo o déjalo en blanco.',
        'telefono',
        422,
      );
    telefono = t.telefono.e164;
  }
  // El efectivo lo paga quien pide, en el punto de recogida: tiene que estar ahí.
  if (llevaEfectivo(ctx.metodoPago, ctx.pagoMovilParte)) {
    const pila = primerNombre(nombre);
    if (!p.conQuienPide)
      throw new ErrorDatos(
        `Para pagar en efectivo tienes que estar con ${pila} cuando la recojan. Si no, elige saldo o pago móvil.`,
        'metodoPago',
        422,
      );
    if (!p.ubicacion || metrosEntre(p.ubicacion, ctx.origen) > RADIO_LLEGADA_M)
      throw new ErrorDatos(
        'Para pagar en efectivo tienes que estar en el punto de recogida. Si no estás ahí, elige saldo o pago móvil.',
        'metodoPago',
        422,
      );
  }
  return { nombre, telefono };
}

/** Lo que ve el conductor en la oferta y en el viaje: para quién es y si ya está pagado. */
export function terceroParaConductor(f: {
  pasajero_nombre: string | null;
  metodo_pago: string;
  pago_movil_parte?: number | null;
}) {
  if (!f.pasajero_nombre) return null;
  const efectivo = llevaEfectivo(f.metodo_pago, f.pago_movil_parte);
  return {
    nombre: primerNombre(f.pasajero_nombre),
    pagado: !efectivo,
    cobrarEfectivo: efectivo,
  };
}

/**
 * C-REFERENCIA-PRIVADA: antes de aceptar no sale el nombre de quien viaja. Va este texto y no un vacío,
 * porque las Driver ya instaladas esconden el aviso del menor si el nombre no llega.
 */
export const nombreAlAceptar = (idioma: string) =>
  idioma === 'en' ? 'name after you accept' : 'nombre al aceptar';

/** La oferta avisa que es para otra persona y si se cobra en efectivo, sin decir ningún nombre. */
export function terceroOferta(t: ReturnType<typeof terceroParaConductor>, idioma: string) {
  return t && { ...t, nombre: nombreAlAceptar(idioma) };
}

/** El mensaje completo a la persona (Twilio y WhatsApp). Sin montos. */
export function textoSmsTercero(
  idioma: 'es' | 'en',
  d: {
    persona: string;
    quienPide: string;
    conductor: string;
    vehiculo: string;
    placa: string;
    /** Solo en un viaje que nació con código (antes del 26 dic 2026). */
    pin: string | null;
    pagado: boolean;
    enlace: string;
  },
): string {
  const carro = [
    d.vehiculo,
    d.placa ? (idioma === 'en' ? `plate ${d.placa}` : `placa ${d.placa}`) : '',
  ]
    .filter(Boolean)
    .join(', ');
  if (idioma === 'en')
    return [
      `Hi ${d.persona}. ${d.quienPide} requested a ride for you with Divoox.`,
      `${d.conductor || 'Your driver'} is picking you up${carro ? ` in a ${carro}` : ''}.`,
      ...(d.pin ? [`Your code to get in: ${d.pin}.`] : []),
      d.pagado ? 'It’s already paid.' : `${d.quienPide} pays the driver at pickup.`,
      `Follow it live: ${d.enlace}`,
    ].join(' ');
  return [
    `Hola ${d.persona}. ${d.quienPide} te pidió un viaje con Divoox.`,
    `Te recoge ${d.conductor || 'tu conductor'}${carro ? ` en un ${carro}` : ''}.`,
    ...(d.pin ? [`Tu código para subir: ${d.pin}.`] : []),
    d.pagado ? 'Ya está pagado.' : `${d.quienPide} le paga al conductor al recogerte.`,
    `Síguelo en vivo: ${d.enlace}`,
  ].join(' ');
}

type FilaTercero = {
  cliente_id: string;
  quien_pide: string | null;
  idioma: string | null;
  pais: string | null;
  pasajero_nombre: string | null;
  pasajero_telefono: string | null;
  pin_recogida: string;
  pin_requerido: number;
  metodo_pago: string;
  pago_movil_parte: number | null;
  conductor: string | null;
  marca: string | null;
  modelo: string | null;
  color: string | null;
  placa: string | null;
  ya_avisado: number;
};

/**
 * Al aceptar un conductor: UN mensaje a la persona con la placa y el seguimiento en vivo
 * (una sola vez por viaje; si el conductor cambia, el enlace sigue sirviendo y muestra al nuevo).
 * Nunca frena el viaje: si falla, queda en el registro de errores.
 */
export async function avisarPasajeroTercero(
  env: Env | undefined,
  db: D1Database,
  sitio: string,
  operacionId: string,
): Promise<void> {
  if (!env) return;
  try {
    const f = await db
      .prepare(
        `SELECT o.cliente_id, c.nombre AS quien_pide, c.idioma, z.pais, v.pasajero_nombre,
                v.pasajero_telefono, v.pin_recogida, v.pin_requerido, v.metodo_pago, v.pago_movil_parte,
                u.nombre AS conductor, h.marca, h.modelo, h.color, h.placa,
                EXISTS (SELECT 1 FROM viajes_compartidos x WHERE x.operacion_id = o.id
                          AND x.creado_por = o.cliente_id AND x.motivo = 'tercero') AS ya_avisado
           FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
           JOIN usuarios c ON c.id = o.cliente_id
           LEFT JOIN zonas z ON z.id = o.zona_id
           LEFT JOIN usuarios u ON u.id = o.conductor_id
           LEFT JOIN vehiculos h ON h.id = o.vehiculo_id
          WHERE o.id = ?`,
      )
      .bind(operacionId)
      .first<FilaTercero>();
    if (!f?.pasajero_nombre || !f.pasajero_telefono || f.ya_avisado) return;
    const codigo = nuevoToken();
    // El enlace nace primero: si dos aceptaciones llegaran a la vez, solo una lo inserta y avisa.
    const r = await db
      .prepare(
        `INSERT INTO viajes_compartidos (huella, operacion_id, creado_por, motivo)
         SELECT ?1, ?2, ?3, 'tercero'
          WHERE NOT EXISTS (SELECT 1 FROM viajes_compartidos WHERE operacion_id = ?2
                              AND creado_por = ?3 AND motivo = 'tercero')`,
      )
      .bind(await sha256(codigo), operacionId, f.cliente_id)
      .run();
    if (!r.meta.changes) return;
    const idioma = f.pais && f.pais !== 'US' ? 'es' : f.idioma === 'en' ? 'en' : 'es';
    const enlace = `${sitio}${idioma === 'es' ? '/es' : ''}/ride/${codigo}`;
    const datos = {
      persona: primerNombre(f.pasajero_nombre),
      quienPide: primerNombre(f.quien_pide) || (idioma === 'en' ? 'Someone' : 'Alguien'),
      conductor: primerNombre(f.conductor),
      vehiculo: [f.marca, f.modelo, f.color].filter(Boolean).join(' '),
      placa: f.placa ?? '',
      pin: Number(f.pin_requerido) === 1 ? f.pin_recogida : null,
      pagado: !llevaEfectivo(f.metodo_pago, f.pago_movil_parte),
      enlace,
    };
    await enviarSms(env, db, {
      usuarioId: f.cliente_id,
      pedidoId: null,
      tipo: 'viaje_tercero',
      telefono: f.pasajero_telefono,
      texto: textoSmsTercero(idioma, datos),
      textoCorto: cortoViajeTercero(idioma, datos.quienPide, datos.placa, datos.pin, enlace),
    });
  } catch (e) {
    console.error('viajes: aviso a la persona del viaje para otra persona', operacionId, e);
  }
}

/** A los cinco minutos de asignado, el pago móvil de un viaje para otra persona sin confirmar avisa. */
export const MINUTOS_AVISO_PAGO_MOVIL = 5;

/**
 * Lo pasa el reloj: a quien pidió un viaje para otra persona con pago móvil, si a los cinco minutos
 * de tener conductor el pago sigue sin confirmar, se le avisa UNA vez (el viaje no arranca sin pago).
 */
export async function avisarPagoMovilSinConfirmar(env: Env, db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT o.id, o.cliente_id, v.pasajero_nombre FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE v.pasajero_nombre IS NOT NULL AND v.metodo_pago IN ('pago_movil', 'yape', 'plin')
          AND v.estado IN ('asignado', 'conductor_llego') AND v.pago_movil_avisado_en IS NULL
          AND v.asignado_en <= datetime('now', ?)
          AND NOT EXISTS (SELECT 1 FROM viajes_pago_movil pm WHERE pm.operacion_id = o.id
                            AND pm.estado = 'recibido')
        LIMIT 50`,
    )
    .bind(`-${MINUTOS_AVISO_PAGO_MOVIL} minutes`)
    .all<{ id: string; cliente_id: string; pasajero_nombre: string }>();
  let n = 0;
  for (const f of results) {
    const marca = await db
      .prepare(
        "UPDATE viajes SET pago_movil_avisado_en = datetime('now') WHERE operacion_id = ? AND pago_movil_avisado_en IS NULL",
      )
      .bind(f.id)
      .run();
    if (!marca.meta.changes) continue;
    const pila = primerNombre(f.pasajero_nombre);
    await notificar(env, db, { id: f.cliente_id, app: 'cliente' }, (i) => ({
      ...textoPagoMovilSinConfirmar(i, pila),
      datos: { tipo: 'viaje', viajeId: f.id, paso: 'pago_movil_pendiente' },
    })).catch((e: unknown) => console.error('viajes: aviso de pago móvil sin confirmar', f.id, e));
    n++;
  }
  return n;
}

export function textoPagoMovilSinConfirmar(i: 'es' | 'en', pila: string) {
  return i === 'en'
    ? {
        titulo: `Your driver hasn’t confirmed your payment for ${pila}`,
        cuerpo: `Check that your Pago Móvil went through. The ride starts once your driver confirms it.`,
      }
    : {
        titulo: `Tu conductor todavía no confirma el pago del viaje de ${pila}`,
        cuerpo:
          'Revisa que tu pago móvil haya salido. El viaje arranca cuando tu conductor lo confirme.',
      };
}

/** Cuando el conductor dice que el pago móvil no le llegó (antes de recoger), quien pidió lo sabe. */
export function textoPagoMovilNoLlego(i: 'es' | 'en', pila: string) {
  return i === 'en'
    ? {
        titulo: 'Your driver says the payment didn’t arrive',
        cuerpo: `Check your Pago Móvil for ${pila}’s ride and send it again. The ride starts once your driver confirms it.`,
      }
    : {
        titulo: 'Tu conductor dice que no le llegó el pago',
        cuerpo: `Revisa el pago móvil del viaje de ${pila} y vuelve a mandarlo. El viaje arranca cuando tu conductor lo confirme.`,
      };
}
