import { type Comprobado, di } from './comprobarComun';
import { comprobarCarreras } from './comprobarCarreras';
import { DEBE, QUIERE_RECARGAR, comprobarDinero } from './comprobarDinero';
import {
  algoDelPasajero,
  hablaDeCarreras,
  hablaDeSuDinero,
  hablaDeSuViaje,
  hablaDeUnViajeSuyo,
  noLePagaron,
} from './comprobarTexto';
import {
  comprobarOlvidado,
  comprobarSinPago,
  comprobarViaje,
  comprobarViajeDelConductor,
  sinViajeAceptado,
} from './comprobarViaje';
import { normalizar } from './conocimiento';
import { esCasoDeDinero } from './dinero';
import { type Contexto, papelDe } from './herramientas';

/**
 * C-CAMILA-COMPRUEBA (23 dic 2026, orden de Richard por Gerencia: «no tenemos la capacidad de atender
 * esto… se tiene que automatizar… puede ver si lo que está preguntando el usuario es real o no») — todos
 * los países. Antes de contestar, Camila mira la cuenta de QUIEN ESCRIBE y dice lo que hay.
 *
 * - Solo lee, con índice y con tope, y solo la cuenta ligada por la vía de siempre (`usuario_id`).
 * - Nunca sale nada de otra persona: ni nombre, ni teléfono, ni dónde está.
 * - No mueve dinero, no aprueba y no reembolsa: si hace falta una persona, el caso se abre con lo ya
 *   comprobado para que el equipo solo decida.
 * - Lo que encuentra lo escribe el código: no pasa por el proveedor de IA, ni ahora ni en el historial.
 */
export const TEMAS_COMPROBAR = ['carreras', 'viaje', 'dinero'] as const;
export type TemaComprobar = (typeof TEMAS_COMPROBAR)[number];
/** La marca con la que se guarda una respuesta con datos de su cuenta: nunca vuelve al modelo. */
export const COMPROBADO = 'comprobado:';

const puedeMirar = (c: Contexto) =>
  Boolean(c.persona.usuario_id) && !c.sinCuenta && ['conductor', 'pasajero'].includes(papelDe(c));

/** Lo que la persona cuenta, comprobado en su cuenta. Null: no cuenta nada de esto (o no hay cuenta). */
export async function comprobarCuenta(c: Contexto): Promise<Comprobado | null> {
  if (!puedeMirar(c)) return null;
  const texto = c.pregunta;
  const reclamo = esCasoDeDinero(texto);
  const deDinero = hablaDeSuDinero(texto);
  const viaje = hablaDeSuViaje(texto);
  let r: Comprobado | null = null;
  if (papelDe(c) === 'conductor') {
    const carreras = hablaDeCarreras(texto);
    const suyo = hablaDeUnViajeSuyo(texto);
    if (noLePagaron(texto)) return comprobarSinPago(c);
    if (algoDelPasajero(texto)) return comprobarOlvidado(c);
    if (deDinero || QUIERE_RECARGAR.test(normalizar(texto))) r = await comprobarDinero(c);
    // «El cliente no llegó» es de su viaje: nunca se le contesta con los pedidos de su ciudad.
    if (!r && suyo) r = await comprobarViajeDelConductor(c);
    if (!r && carreras && !suyo) r = await comprobarCarreras(c, carreras);
    // Un conductor también pide viajes: solo si de verdad pidió uno.
    if (!r && viaje) r = await comprobarViaje(c, viaje, { soloSiHay: true });
    if (!r && suyo) r = sinViajeAceptado(c);
  } else {
    if (viaje) r = await comprobarViaje(c, viaje);
    if (!r && (deDinero || DEBE.test(normalizar(texto)))) r = await comprobarDinero(c);
  }
  // C-CAMILA-DINERO-AL-EQUIPO: un reclamo de dinero sigue yendo siempre a una persona.
  return r && reclamo ? { ...r, caso: 'dinero' } : r;
}

/** El modelo dijo de qué se trata (una señal de una lista cerrada): el código mira y contesta. */
export async function comprobarTema(c: Contexto, tema: TemaComprobar): Promise<Comprobado | null> {
  if (!puedeMirar(c)) return null;
  const conductor = papelDe(c) === 'conductor';
  if (tema === 'carreras')
    return conductor
      ? comprobarCarreras(c, hablaDeCarreras(c.pregunta) ?? 'sin_carreras')
      : comprobarViaje(c, 'no_llega');
  if (tema === 'dinero') return comprobarDinero(c);
  const viaje = hablaDeSuViaje(c.pregunta) ?? 'no_llega';
  return conductor
    ? ((await comprobarViajeDelConductor(c)) ?? comprobarViaje(c, viaje, { soloSiHay: true }))
    : comprobarViaje(c, viaje);
}

/** Lo que se agrega cuando se abre el caso: nunca antes de abrirlo. */
export const conCaso = (i: Contexto['idioma'], insiste: boolean) =>
  insiste
    ? di(
        i,
        'Ya lo había revisado y sigo viendo lo mismo, así que le pasé tu caso a nuestro equipo con todo esto. Te responden por aquí.',
        'I had already checked and I still see the same, so I passed your case to our team with all of this. They will reply right here.',
      )
    : di(
        i,
        'Le pasé tu caso a nuestro equipo con todo esto, para que lo revise una persona. Te responden por aquí.',
        'I passed your case to our team with all of this, so a person can review it. They will reply right here.',
      );
