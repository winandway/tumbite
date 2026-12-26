import { type Idioma, errorCasilla, nombreLimpio } from '@tumbite/compartido';

/**
 * C-VIAJE-TERCERO (6 dic 2026, borrador aprobado por Richard: «quedan aprobadas. Está
 * espectacular») — todos los países con Moto o Carro. La lógica del «¿Para quién es el viaje?» de la
 * app del cliente, sin pantalla (se prueba sola): la persona para quien se pide, las últimas guardadas
 * en el celular y los textos. La persona no paga ni ve precios: paga quien pide.
 */
export type PersonaViaje = { nombre: string; telefono: string };

/** Cuántas personas recuerda el celular (las últimas primero). */
export const MAXIMO_PERSONAS = 5;

/** La llave del celular donde viven las personas guardadas de ESTA cuenta. */
export const llavePersonas = (usuarioId: string) => `divoox:viaje-para:${usuarioId}`;

/** El nombre de pila: lo que se dice en los botones y los avisos («Para Rosa»). */
export const pila = (nombre: string) => nombreLimpio(nombre).split(' ')[0] ?? '';

/** La inicial para el círculo («R»). */
export const inicial = (nombre: string) => (pila(nombre)[0] ?? '').toUpperCase();

/** Suma (o sube al primer lugar) una persona; sin repetir el mismo nombre, hasta MAXIMO_PERSONAS. */
export function sumarPersona(lista: readonly PersonaViaje[], p: PersonaViaje): PersonaViaje[] {
  const limpia = { nombre: nombreLimpio(p.nombre), telefono: p.telefono.trim() };
  const clave = limpia.nombre.toLocaleLowerCase();
  return [
    limpia,
    ...lista.filter((x) => nombreLimpio(x.nombre).toLocaleLowerCase() !== clave),
  ].slice(0, MAXIMO_PERSONAS);
}

/** Lo guardado en el celular, leído con cuidado (si algo está dañado, la lista vacía). */
export function leerPersonas(texto: string | null): PersonaViaje[] {
  try {
    const crudo: unknown = JSON.parse(texto ?? '[]');
    if (!Array.isArray(crudo)) return [];
    return crudo
      .filter(
        (x): x is PersonaViaje =>
          typeof x === 'object' &&
          x != null &&
          typeof (x as PersonaViaje).nombre === 'string' &&
          typeof (x as PersonaViaje).telefono === 'string',
      )
      .filter((x) => !errorCasilla('nombre', x.nombre, { idioma: 'es' }))
      .slice(0, MAXIMO_PERSONAS);
  } catch {
    return [];
  }
}

/** La persona elegida en el borrador de Pedir viaje ('' = para mí). */
export function personaDelBorrador(texto: string): PersonaViaje | null {
  if (!texto) return null;
  return leerPersonas(`[${texto}]`)[0] ?? null;
}

/** Los errores del formulario «Otra persona», en palabras (el celular es opcional). */
export function erroresPersona(
  p: PersonaViaje,
  idioma: Idioma,
  pais?: string | null,
): Map<'nombre' | 'telefono', string> {
  const f = new Map<'nombre' | 'telefono', string>();
  const malNombre = errorCasilla('nombre', p.nombre, { idioma, obligatorio: true });
  if (malNombre) f.set('nombre', malNombre);
  if (p.telefono.trim()) {
    const malCel = errorCasilla('celular', p.telefono, { idioma, pais });
    if (malCel) f.set('telefono', malCel);
  }
  return f;
}

/** Lo que va al servidor al pedir. */
export function cuerpoParaOtro(
  p: PersonaViaje,
  pago: { conQuienPide: boolean; ubicacion: { lat: number; lng: number } | null },
) {
  return {
    nombre: nombreLimpio(p.nombre),
    ...(p.telefono.trim() ? { telefono: p.telefono.trim() } : {}),
    ...(pago.conQuienPide ? { conQuienPide: true } : {}),
    ...(pago.ubicacion ? { ubicacion: pago.ubicacion } : {}),
  };
}

export const TEXTOS_PARA_OTRO = {
  es: {
    paraMi: 'Para mí',
    paraMiAyuda: 'Tú viajas',
    para: (n: string) => `Para ${n}`,
    hojaTitulo: '¿Para quién es el viaje?',
    ultima: 'La última persona para quien pediste',
    antes: 'Pediste para esta persona antes',
    otra: 'Otra persona',
    otraAyuda: 'Alguien que no tiene la app',
    pie: 'Tú pagas el viaje y lo sigues en vivo. La persona no paga nada.',
    listo: 'Listo',
    cerrar: 'Cerrar',
    formTitulo: 'Otra persona',
    formAyuda: 'Los datos de quien va a viajar.',
    nombre: 'Nombre y apellido',
    nombreEjemplo: 'Nombre y apellido',
    celular: 'Celular (opcional)',
    celularEjemplo: 'Número de celular',
    celularAyuda:
      'Si pones su celular, le mandamos por mensaje de texto la placa y el enlace para seguir el viaje en vivo, con la foto del conductor. No necesita la app.',
    guardar: (n: string) =>
      n ? `Guardar a ${n} para la próxima vez` : 'Guardar para la próxima vez',
    seguir: 'Seguir',
    volver: 'Volver',
    recogerA: (n: string) => `Recoger a ${n} en`,
    llevarA: (n: string) => `Llevar a ${n} a`,
    dondeEsta: (n: string) => `¿Dónde está ${n}?`,
    estaAqui: (n: string) => `${n} está aquí`,
    faltaRecogida: (n: string) => `Pon dónde recogemos a ${n}.`,
    soloAhora: 'El viaje para otra persona se pide para ahora.',
    pedirPara: (servicio: string, n: string) => `Pedir ${servicio} para ${n}`,
    // Método de pago
    pagarViajeDe: (n: string) => `Pagar el viaje de ${n}`,
    efectivoAyuda: (n: string) => `Solo si estás con ${n} al recogerla`,
    pagoMovilAyuda: (n: string) => `Le pagas al conductor antes de que ${n} suba`,
    tarjetaAyuda: (n: string) => `Se cobra a tu tarjeta. ${n} no paga nada.`,
    casillaEfectivo: (n: string) =>
      `Voy a estar con ${n} cuando la recojan y le pago al conductor.`,
    notaPagado: (n: string) => `${n} no paga nada. El conductor ve el viaje como pagado.`,
    notaEfectivo: (n: string) =>
      `Si no estás en el punto de recogida, elige saldo o pago móvil. El conductor nunca le cobra a ${n}.`,
    faltaCasilla: (n: string) => `Marca que vas a estar con ${n}, o elige otra forma de pago.`,
    sinUbicacion:
      'Para pagar en efectivo necesitamos tu ubicación: así sabemos que estás en el punto de recogida.',
    // Viaje en curso (quien pide lo sigue)
    vaPor: (c: string, n: string) => `${c} va por ${n}`,
    llegoPor: (c: string, n: string) => `${c} llegó por ${n}`,
    vaEnCamino: (n: string) => `${n} va en camino`,
    llegoDestino: (n: string) => `${n} llegó a su destino`,
    // C-VIAJE-SIN-PIN: «Mi pasajero no está en el vehículo» (el viaje va a revisión del equipo).
    // C-INICIO-IMPOSIBLE-DE-OLVIDAR: empezó lejos de la recogida; lo confirma quien lo pidió.
    vaEnElViaje: (n: string) => `¿${n} ya va en el viaje?`,
    vaEnElViajeTexto: (n: string, d: string) =>
      `El conductor inició el viaje de ${n} a ${d} del punto de recogida. El precio no cambia.`,
    vaEnElViajeSi: (n: string) => `Sí, ${n} va en el viaje`,
    noAbordoTitulo: (n: string) => `¿El viaje empezó y ${n} no va en el vehículo?`,
    noAbordoBoton: 'Mi pasajero no está en el vehículo',
    noAbordoConfirmar: (n: string) => ({
      pregunta: `¿Confirmas que ${n} no va en el vehículo? Avisaremos al equipo de soporte.`,
      si: 'Sí, no va en el vehículo',
      no: 'Cancelar',
    }),
    // Solo los viajes que nacieron con código antes del 26 dic 2026.
    codigoDe: (n: string) => `Código de ${n}`,
    codigoAyudaConCel: (n: string) =>
      `Ya se lo mandamos a ${n} por mensaje. Se lo dice al conductor al subir.`,
    codigoAyudaSinCel: (n: string) =>
      `Díselo a ${n}: se lo dice al conductor al subir. Sin el código, el viaje no empieza.`,
    calificar: (n: string, c: string) => `¿Cómo estuvo el viaje de ${n} con ${c}?`,
    viajaN: (n: string) => `Viaja ${n}`,
  },
  en: {
    paraMi: 'For me',
    paraMiAyuda: 'You’re riding',
    para: (n: string) => `For ${n}`,
    hojaTitulo: 'Who is the ride for?',
    ultima: 'The last person you requested a ride for',
    antes: 'You requested a ride for them before',
    otra: 'Someone else',
    otraAyuda: 'Someone who doesn’t have the app',
    pie: 'You pay for the ride and follow it live. They don’t pay anything.',
    listo: 'Done',
    cerrar: 'Close',
    formTitulo: 'Someone else',
    formAyuda: 'Details of the person riding.',
    nombre: 'First and last name',
    nombreEjemplo: 'First and last name',
    celular: 'Mobile number (optional)',
    celularEjemplo: 'Mobile number',
    celularAyuda:
      'If you add their number, we text them the plate and a link to follow the ride live, with the driver’s photo. They don’t need the app.',
    guardar: (n: string) => (n ? `Save ${n} for next time` : 'Save for next time'),
    seguir: 'Continue',
    volver: 'Back',
    recogerA: (n: string) => `Pick up ${n} at`,
    llevarA: (n: string) => `Take ${n} to`,
    dondeEsta: (n: string) => `Where is ${n}?`,
    estaAqui: (n: string) => `${n} is here`,
    faltaRecogida: (n: string) => `Add where we pick up ${n}.`,
    soloAhora: 'A ride for someone else is requested for now.',
    pedirPara: (servicio: string, n: string) => `Request ${servicio} for ${n}`,
    pagarViajeDe: (n: string) => `Pay for ${n}’s ride`,
    efectivoAyuda: (n: string) => `Only if you’re with ${n} at pickup`,
    pagoMovilAyuda: (n: string) => `You pay the driver before ${n} gets in`,
    tarjetaAyuda: (n: string) => `Charged to your card. ${n} doesn’t pay anything.`,
    casillaEfectivo: (n: string) => `I’ll be with ${n} at pickup and pay the driver.`,
    notaPagado: (n: string) => `${n} doesn’t pay anything. The driver sees the ride as paid.`,
    notaEfectivo: (n: string) =>
      `If you’re not at the pickup point, choose balance or card. The driver never charges ${n}.`,
    faltaCasilla: (n: string) => `Confirm you’ll be with ${n}, or choose another payment method.`,
    sinUbicacion: 'To pay in cash we need your location, so we know you’re at the pickup point.',
    vaPor: (c: string, n: string) => `${c} is on the way to pick up ${n}`,
    llegoPor: (c: string, n: string) => `${c} arrived for ${n}`,
    vaEnCamino: (n: string) => `${n} is on the way`,
    llegoDestino: (n: string) => `${n} arrived at the destination`,
    vaEnElViaje: (n: string) => `Is ${n} on the ride?`,
    vaEnElViajeTexto: (n: string, d: string) =>
      `The driver started ${n}’s ride ${d} from the pickup point. The price doesn’t change.`,
    vaEnElViajeSi: (n: string) => `Yes, ${n} is on the ride`,
    noAbordoTitulo: (n: string) => `Did the ride start without ${n}?`,
    noAbordoBoton: 'My rider is not in the vehicle',
    noAbordoConfirmar: (n: string) => ({
      pregunta: `Are you sure ${n} isn’t in the vehicle? We’ll alert our support team.`,
      si: 'Yes, they’re not in the vehicle',
      no: 'Cancel',
    }),
    codigoDe: (n: string) => `${n}’s code`,
    codigoAyudaConCel: (n: string) =>
      `We already texted it to ${n}. They tell it to the driver when getting in.`,
    codigoAyudaSinCel: (n: string) =>
      `Tell it to ${n}: they tell it to the driver when getting in. Without the code, the ride doesn’t start.`,
    calificar: (n: string, c: string) => `How was ${n}’s ride with ${c}?`,
    viajaN: (n: string) => `${n} is riding`,
  },
} as const;

export const textosParaOtro = (idioma: Idioma) =>
  idioma === 'en' ? TEXTOS_PARA_OTRO.en : TEXTOS_PARA_OTRO.es;
