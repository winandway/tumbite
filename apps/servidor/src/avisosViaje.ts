import {
  esServicioDeEnvio,
  formatearMonto,
  paisDelCodigoZona,
  textoDistanciaLlegada,
} from '@tumbite/compartido';
import type { Env } from './env';
import { type Idioma, notificar } from './notificaciones';
import { smsDeRespaldoViaje } from './smsRespaldoViaje';
import { tieneAvisosDriver, whatsappAlConductor } from './unViajeUnConductor';
import { AVISO } from './whatsappPlantillasAvisos';

/**
 * C-AVISOS-VIAJE (24 nov 2026) — todos los países. Antes, el pasajero de Moto, Carro y Envíos no
 * recibía NINGÚN aviso de su viaje con la app cerrada, y su campana quedaba vacía después del viaje.
 * Como los grandes (Uber, DiDi, inDrive): un aviso en cada paso que le importa.
 *
 * - Sale por la pieza `notificar` (celular + navegador, español e inglés, y queda en la campana).
 * - UNA vez por viaje y por paso: se llama SOLO cuando la transición de verdad cambió el viaje
 *   (la sentencia `UPDATE … WHERE estado = desde` de `operaciones.ts`, con su clave de idempotencia y
 *   su fila en `eventos_operacion`). Un reintento no cambia nada y no avisa. No hay tabla nueva ni
 *   escritura de más: lo único que escribe es la fila de la campana que `notificar` ya guarda.
 * - Sin ciudades, sin direcciones, sin montos. Dice «conductor».
 * - Nunca frena el viaje: si falla, queda en el registro de errores y el paso sigue.
 * - Candado en `avisosViaje.test.ts`: cada transición de viaje del servidor avisa o dice por qué no.
 */

/** El nombre de pila (sin apellidos: es lo que dicen los grandes). */
const primerNombre = (n: string | null) => (n ?? '').trim().split(/\s+/)[0] ?? '';

/** Pasos que avisan al PASAJERO (quien pidió el viaje o el envío). */
export const PASOS_PASAJERO = [
  'aceptado',
  'llego',
  'en_curso',
  'terminado',
  'liberado',
  'no_show',
  'sin_conductor',
] as const;
/** Pasos que avisan al CONDUCTOR. */
/**
 * C-UN-VIAJE-UN-CONDUCTOR: los dos casos en que un viaje aceptado deja de ser suyo sin que él lo
 * suelte. Los dos ponen la pantalla roja en Driver («Esta carrera ya no es tuya, no vayas»).
 */
export const PASOS_CONDUCTOR = ['cancelado_pasajero', 'otro_conductor_pedido'] as const;

export type PasoPasajero = (typeof PASOS_PASAJERO)[number];
export type PasoConductor = (typeof PASOS_CONDUCTOR)[number];
export type PasoViaje = PasoPasajero | PasoConductor;

/**
 * Los pasos que en un viaje de un MENOR ya le llegan a su responsable (que es quien lo pidió) por
 * `avisarResponsableMenor`, con el nombre del menor: aquí no se repiten.
 */
const CUBIERTOS_POR_MENOR = new Set<PasoViaje>([
  'aceptado',
  'llego',
  'en_curso',
  'terminado',
  'no_show',
]);

export type DatosAvisoViaje = {
  envio: boolean;
  conductor: string;
  vehiculo: string;
  placa: string;
  /** C-VIAJE-TERCERO: el nombre de pila de la persona, si el viaje es para otra persona. */
  tercero?: string;
  /** C-CANCELACION-TIEMPO-Y-DISTANCIA: lo que se le acreditó al conductor por la cancelación. */
  pago?: { monto: number; moneda: string } | null;
  /**
   * C-LLEGUE-LEJOS-HONESTO: el conductor tocó «Llegué» pero el mapa lo pone lejos del punto. El aviso
   * NO dice que llegó ni que corre la espera: dice a cuántos metros está (null = sin ubicación).
   */
  lejos?: { metros: number | null } | null;
  /** C-DISTANCIA-POR-PAIS: el país del viaje, que decide metros o millas. */
  pais?: string | null;
};

/** C-LLEGUE-LEJOS-HONESTO: el aviso de «Llegué» cuando el conductor está lejos del punto. */
function textoLlegueLejos(d: DatosAvisoViaje, i: Idioma): { titulo: string; cuerpo: string } {
  const en = i === 'en';
  const m = d.lejos?.metros ?? null;
  const rosa = d.tercero ?? '';
  const quien = d.conductor || (en ? 'Your driver' : 'Tu conductor');
  const cuanto = m == null ? '' : textoDistanciaLlegada(m, i, d.pais);
  const donde =
    m == null
      ? en
        ? 'He may still be far from your pickup point.'
        : 'Puede que todavía esté lejos de tu punto.'
      : en
        ? `He is ${cuanto} from your pickup point.`
        : `Está a ${cuanto} de tu punto.`;
  const titulo = rosa
    ? en
      ? `${quien} says they arrived for ${rosa}`
      : `${quien} dice que llegó por ${rosa}`
    : en
      ? 'Your driver says they arrived'
      : 'Tu conductor dice que llegó';
  return {
    titulo,
    cuerpo: en
      ? `${donde} If you can see them, confirm it in the app. The wait time has not started.`
      : `${donde} Si ya lo ves, confírmalo en la app. Todavía no corre la espera.`,
  };
}

/**
 * C-VIAJE-TERCERO: los pasos de un viaje para otra persona, con su nombre («José va por Rosa»). Al
 * llegar, el aviso que aprobó Richard: «Rosa llegó a su destino. ¡Viaje exitoso! Califica a tu
 * conductor.». Los demás pasos (cancelaciones, sin conductor) son los de siempre.
 */
function textoTercero(
  paso: PasoViaje,
  d: DatosAvisoViaje,
  i: Idioma,
): { titulo: string; cuerpo: string } | null {
  const rosa = d.tercero ?? '';
  const carro = vehiculoYPlaca(d, i);
  const en = i === 'en';
  const quien = d.conductor || (en ? 'Your driver' : 'Tu conductor');
  switch (paso) {
    case 'aceptado':
      return en
        ? {
            titulo: `${quien} is on the way for ${rosa}`,
            cuerpo: `${carro ? `${carro}. ` : ''}Follow the ride live in the app.`,
          }
        : {
            titulo: `${quien} va por ${rosa}`,
            cuerpo: `${carro ? `${carro}. ` : ''}Sigue el viaje en vivo en la app.`,
          };
    case 'llego':
      return en
        ? {
            titulo: `${quien} arrived for ${rosa}`,
            cuerpo: carro
              ? `${carro}. Ask ${rosa} to check the plate before getting in.`
              : `Let ${rosa} know the driver is outside.`,
          }
        : {
            titulo: `${quien} llegó por ${rosa}`,
            cuerpo: carro
              ? `${carro}. Dile a ${rosa} que mire la placa antes de subir.`
              : `Dile a ${rosa} que el conductor está afuera.`,
          };
    case 'en_curso':
      return en
        ? { titulo: `${rosa} is on the way`, cuerpo: 'Follow the ride live in the app.' }
        : { titulo: `${rosa} va en camino`, cuerpo: 'Sigue el viaje en vivo en la app.' };
    case 'terminado':
      return en
        ? {
            titulo: `${rosa} arrived at the destination.`,
            cuerpo: 'Successful ride! Rate your driver.',
          }
        : {
            titulo: `${rosa} llegó a su destino.`,
            cuerpo: '¡Viaje exitoso! Califica a tu conductor.',
          };
    case 'no_show':
      return en
        ? {
            titulo: `Your driver couldn’t find ${rosa}`,
            cuerpo: 'They waited at the pickup spot and closed the trip. Open the app for details.',
          }
        : {
            titulo: `Tu conductor no encontró a ${rosa}`,
            cuerpo:
              'Esperó en el punto de recogida y cerró el viaje. Abre la app para ver el detalle.',
          };
    default:
      return null;
  }
}

/** Lo que el pasajero reconoce en la calle: «Toyota Corolla · placa ABC123». */
function vehiculoYPlaca(d: DatosAvisoViaje, i: Idioma) {
  const partes = [d.vehiculo, d.placa ? `${i === 'en' ? 'Plate' : 'placa'} ${d.placa}` : ''].filter(
    Boolean,
  );
  return partes.join(' · ');
}

/** C-UN-VIAJE-UN-CONDUCTOR: por qué un viaje aceptado dejó de ser del conductor (una frase). */
export function textoPorQueYaNoEsTuya(paso: PasoConductor, envio: boolean, i: Idioma): string {
  const en = i === 'en';
  if (paso === 'otro_conductor_pedido')
    return en
      ? `The ${envio ? 'customer' : 'rider'} asked for another driver.`
      : `El ${envio ? 'cliente' : 'pasajero'} pidió otro conductor.`;
  return en
    ? `The ${envio ? 'customer canceled the delivery' : 'rider canceled the trip'}.`
    : `El ${envio ? 'cliente canceló el envío' : 'pasajero canceló el viaje'}.`;
}

/** El texto de cada paso, en el idioma del aparato. Sin montos ni lugares. */
export function textoAvisoViaje(
  paso: PasoViaje,
  d: DatosAvisoViaje,
  i: Idioma,
): { titulo: string; cuerpo: string } {
  if (paso === 'llego' && d.lejos && !d.envio) return textoLlegueLejos(d, i);
  const otro = d.tercero ? textoTercero(paso, d, i) : null;
  if (otro) return otro;
  const quien = d.conductor;
  const carro = vehiculoYPlaca(d, i);
  const en = i === 'en';
  const conQuien = [quien, carro].filter(Boolean).join(' · ');
  switch (paso) {
    case 'aceptado':
      return en
        ? {
            titulo: d.envio
              ? 'Your driver accepted and is on the way for your package'
              : 'Your driver accepted and is on the way',
            cuerpo: conQuien
              ? `${conQuien}. Follow them live in the app.`
              : 'Follow them live in the app.',
          }
        : {
            titulo: d.envio
              ? 'Tu conductor aceptó y va por tu paquete'
              : 'Tu conductor aceptó y va por ti',
            cuerpo: conQuien
              ? `${conQuien}. Síguelo en vivo en la app.`
              : 'Síguelo en vivo en la app.',
          };
    case 'llego':
      return en
        ? {
            titulo: d.envio ? 'Your driver is here for your package' : 'Your driver has arrived',
            // C-LLEGUE-LEJOS (9 dic 2026, orden de Richard): desde aquí corre la espera.
            cuerpo: d.envio
              ? `Hand over your package${carro ? ` · ${carro}` : ''}.`
              : `Your wait time starts now; if you take long, waiting is charged${carro ? ` · ${carro}` : ''}.`,
          }
        : {
            titulo: d.envio ? 'Tu conductor llegó por tu paquete' : 'Tu conductor ya llegó',
            cuerpo: d.envio
              ? `Entrégale tu paquete${carro ? ` · ${carro}` : ''}.`
              : `Desde ahora corre el tiempo de espera; si tardas, se cobra la espera${carro ? ` · ${carro}` : ''}.`,
          };
    case 'en_curso':
      return en
        ? {
            titulo: d.envio ? 'Your package is on its way' : 'Your ride has started',
            // C-VIAJE-SIN-PIN: sin código, el pasajero puede avisar si el viaje empezó sin él.
            cuerpo: d.envio
              ? 'Follow it live in the app.'
              : 'Follow it live in the app. If you’re not in the vehicle, let us know there.',
          }
        : {
            titulo: d.envio ? 'Tu paquete va en camino' : 'Empezó tu viaje',
            cuerpo: d.envio
              ? 'Síguelo en vivo en la app.'
              : 'Síguelo en vivo en la app. Si no vas en el vehículo, avísanos desde ahí.',
          };
    case 'terminado':
      return en
        ? {
            titulo: d.envio ? 'Package delivered' : 'Ride complete',
            cuerpo: 'How did it go? Tap to rate your driver.',
          }
        : {
            titulo: d.envio ? 'Paquete entregado' : 'Viaje terminado',
            cuerpo: '¿Cómo te fue? Toca para calificar a tu conductor.',
          };
    case 'liberado':
      return en
        ? {
            titulo: 'Your driver canceled. We’re finding another',
            cuerpo: 'Nothing to do on your end: we’ll let you know when another driver accepts.',
          }
        : {
            titulo: 'Tu conductor canceló, buscamos otro',
            cuerpo: 'No tienes que hacer nada: te avisamos cuando otro conductor acepte.',
          };
    case 'no_show':
      return en
        ? {
            titulo: d.envio
              ? 'Your driver couldn’t pick up your package'
              : 'Your driver couldn’t find you',
            cuerpo: 'They waited at the pickup spot and closed the trip. Open the app for details.',
          }
        : {
            titulo: d.envio
              ? 'Tu conductor no pudo recoger tu paquete'
              : 'Tu conductor no te encontró',
            cuerpo:
              'Esperó en el punto de recogida y cerró el viaje. Abre la app para ver el detalle.',
          };
    case 'sin_conductor':
      // C-RADIO-OFERTA-PRECIO (17 dic 2026): el viaje no se le ofrece a nadie más lejos que su tope; el
      // aviso dice la verdad, como Uber («No cars available») y como la plantilla de WhatsApp
      // (divoox_viaje_sin_conductor): no hubo conductores cerca, no se cobró nada, pídelo otra vez.
      return en
        ? {
            titulo: 'No drivers nearby',
            cuerpo:
              'We couldn’t find a driver near your pickup point, so you weren’t charged. You can request it again in a few minutes.',
          }
        : {
            titulo: 'No hay conductores cerca',
            cuerpo:
              'No encontramos conductores cerca de tu punto de recogida, así que no se te cobró nada. Puedes pedirlo otra vez en unos minutos.',
          };
    case 'cancelado_pasajero':
    case 'otro_conductor_pedido': {
      // C-CANCELACION-TIEMPO-Y-DISTANCIA (7 dic 2026, Richard): si el conductor ya iba en camino o
      // llegó, el aviso dice cuánto se le pagó por su tiempo y su recorrido (antes decía «no vayas»
      // a quien ya estaba en la recogida, y el pago salía en otro aviso que no vio).
      if (paso === 'cancelado_pasajero' && d.pago && d.pago.monto > 0) {
        const m = formatearMonto(d.pago.monto, d.pago.moneda, en ? 'en' : 'es');
        return en
          ? {
              titulo: `The ${d.envio ? 'customer' : 'rider'} canceled: you get ${m}`,
              cuerpo:
                'For your time and the distance you drove to the pickup. It’s in your balance to work with. You’re free to get new offers.',
            }
          : {
              titulo: `El ${d.envio ? 'cliente' : 'pasajero'} canceló: te pagamos ${m}`,
              cuerpo:
                'Es por tu tiempo y lo que manejaste hasta la recogida. Ya está en tu saldo para trabajar. Quedas libre para recibir otras ofertas.',
            };
      }
      const porque = textoPorQueYaNoEsTuya(paso, d.envio, i);
      return en
        ? {
            titulo: d.envio
              ? 'This delivery is no longer yours. Don’t go.'
              : 'This ride is no longer yours. Don’t go.',
            cuerpo: `${porque} You’re free to get new offers.`,
          }
        : {
            titulo: d.envio
              ? 'Este envío ya no es tuyo, no vayas'
              : 'Esta carrera ya no es tuya, no vayas',
            cuerpo: `${porque} Quedas libre para recibir otras ofertas.`,
          };
    }
  }
}

type Fila = {
  cliente_id: string;
  conductor_id: string | null;
  servicio_id: string;
  zona_id: string | null;
  menor_nombre: string | null;
  programado_para: string | null;
  pasajero_nombre: string | null;
  nombre: string | null;
  marca: string | null;
  modelo: string | null;
  placa: string | null;
};

/**
 * Avisa el paso de un viaje a quien corresponde. Se llama justo después de una transición que SÍ
 * cambió el viaje (nunca en un reintento). `conductorId` sirve para «El pasajero canceló»: el viaje
 * cancelado conserva su conductor, pero se puede pasar explícito.
 */
export async function avisarPasoViaje(
  env: Env | undefined,
  db: D1Database,
  operacionId: string,
  paso: PasoViaje,
  opciones: {
    conductorId?: string | null;
    /** C-CANCELACION-TIEMPO-Y-DISTANCIA: lo acreditado al conductor por la cancelación. */
    pago?: { monto: number; moneda: string } | null;
    /** C-LLEGUE-LEJOS-HONESTO: «Llegué» tocado lejos del punto (metros, o null sin ubicación). */
    lejos?: { metros: number | null } | null;
  } = {},
): Promise<void> {
  if (!env) return;
  try {
    const f = await db
      .prepare(
        `SELECT o.cliente_id, o.conductor_id, o.servicio_id, o.zona_id, v.menor_nombre, v.programado_para,
                v.pasajero_nombre, u.nombre, h.marca, h.modelo, h.placa
           FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
           LEFT JOIN usuarios u ON u.id = o.conductor_id
           LEFT JOIN vehiculos h ON h.id = o.vehiculo_id
          WHERE o.id = ?`,
      )
      .bind(operacionId)
      .first<Fila>();
    if (!f) return;
    const paraConductor = (PASOS_CONDUCTOR as readonly string[]).includes(paso);
    const destino = paraConductor ? (opciones.conductorId ?? f.conductor_id) : f.cliente_id;
    if (!destino) return;
    if (!paraConductor && f.menor_nombre && CUBIERTOS_POR_MENOR.has(paso)) return;
    // C-VIAJE-PROGRAMADO: el programado sin conductor ya tiene su propio aviso.
    if (paso === 'sin_conductor' && f.programado_para) return;
    const datos: DatosAvisoViaje = {
      envio: esServicioDeEnvio(f.servicio_id),
      conductor: primerNombre(f.nombre),
      vehiculo: [f.marca, f.modelo].filter(Boolean).join(' '),
      placa: f.placa ?? '',
      ...(f.pasajero_nombre ? { tercero: primerNombre(f.pasajero_nombre) } : {}),
      ...(opciones.pago ? { pago: opciones.pago } : {}),
      ...(paso === 'llego' && opciones.lejos ? { lejos: opciones.lejos } : {}),
      pais: paisDelCodigoZona(f.zona_id),
    };
    const entregado = await notificar(
      env,
      db,
      { id: destino, app: paraConductor ? 'repartidor' : 'cliente' },
      (i) => ({
        ...textoAvisoViaje(paso, datos, i),
        datos: { tipo: 'viaje', viajeId: operacionId, paso, servicio: f.servicio_id },
        // C-SONIDOS-PROPIOS: «llegó tu conductor» con su campanita propia.
        ...(paso === 'llego' ? { canal: 'llego' as const } : {}),
      }),
    );
    // C-SMS-RESPALDO-VIAJE: «Llegué» que no sonó en ningún teléfono del pasajero va por SMS.
    if (paso === 'llego')
      await smsDeRespaldoViaje(env, db, {
        operacionId,
        pasajeroId: destino,
        motivo: 'llego',
        avisosEntregados: entregado.enviados,
        lejos: Boolean(opciones.lejos),
      });
    // C-UN-VIAJE-UN-CONDUCTOR: al conductor que no tiene avisos de Driver en el celular, el mismo
    // aviso por WhatsApp de respaldo (nunca debe ir a una recogida que ya no es suya).
    if (paraConductor && !(await tieneAvisosDriver(db, destino))) {
      const pasoConductor = paso as PasoConductor;
      await whatsappAlConductor(
        env,
        db,
        destino,
        AVISO.conductorCarreraYaNoEsTuya,
        `ya-no-es-tuya:${operacionId}:${destino}`,
        f.zona_id,
        (i) => [textoPorQueYaNoEsTuya(pasoConductor, datos.envio, i)],
      );
    }
    // C-WHATSAPP-PEDIDOS: los pasos que cambian la vida del pasajero también por WhatsApp.
    if (!paraConductor) {
      const { whatsappPasoViaje } = await import('./avisosWhatsappPasos');
      await whatsappPasoViaje(env, db, operacionId, paso);
    }
  } catch (e) {
    console.error('viajes: aviso del paso', paso, operacionId, e);
  }
}
