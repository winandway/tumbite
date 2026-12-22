import { claveNombre } from './claveNombre';
import frases from './frases.json';
import { NOMBRES_CON_VOZ } from './nombresConVoz';

/**
 * C-VOZ-BIENVENIDA (22 dic 2026, Richard; todos los países) — Driver. Cuando el conductor desliza
 * «Ya tengo al pasajero · Iniciar viaje», el celular saluda al pasajero por su nombre con la voz de
 * Divoox («¡Hola, Gloria! Te damos la bienvenida a Divoox…»); al terminar, lo despide e invita a
 * calificar («…No olvides calificarnos en la app. ¡Hasta pronto, Gloria!»).
 *
 * Aquí solo se decide QUÉ suena (puro, con sus pruebas); `vozDelViaje.ts` lo toca. Reglas:
 * - Solo viajes con pasajero (Moto, Carro, Motocarro). Envíos, carga, comida y Flex no hablan.
 * - Audios pregrabados una sola vez (ElevenLabs, sin conexión): nunca una llamada en vivo por viaje.
 * - El nombre de pila solo si tiene audio; si no, la frase va sin nombre. Nunca otro dato.
 * - Formas sin género («Te damos la bienvenida»): no sabemos con certeza el de nadie.
 * - El idioma es el del pasajero (su app); si no se sabe, el de Driver.
 * - Ficha: docs/investigaciones-rea/2026-12-22-voz-bienvenida-pasajero.md.
 */

export type IdiomaVoz = 'es' | 'en';
export type MomentoVoz = 'inicio' | 'fin';
export type PiezaVoz =
  | { tipo: 'frase'; idioma: IdiomaVoz; archivo: string }
  | { tipo: 'nombre'; idioma: IdiomaVoz; ruta: string };

const frasesDe = (idioma: IdiomaVoz) => (idioma === 'en' ? frases.frases.en : frases.frases.es);
const conNombreDe = (idioma: IdiomaVoz) =>
  idioma === 'en' ? frases.conNombre.en : frases.conNombre.es;
const listaDe = (idioma: IdiomaVoz, momento: MomentoVoz) =>
  momento === 'inicio' ? frasesDe(idioma).inicio : frasesDe(idioma).fin;

/** Servicios que llevan personas: solo ahí habla la voz. */
const CON_PASAJERO = new Set(['moto', 'carro', 'motocarro']);

export function viajeConPasajero(servicioId: string | null | undefined): boolean {
  return CON_PASAJERO.has(servicioId || 'moto');
}

export function idiomaDeVoz(
  delPasajero: string | null | undefined,
  deDriver: string | null | undefined,
): IdiomaVoz {
  if (delPasajero === 'en' || delPasajero === 'es') return delPasajero;
  return deDriver === 'en' ? 'en' : 'es';
}

/** El paso que acaba de salir bien y si es un momento de la voz. */
export function momentoDelPaso(nombrePaso: string, final?: string): MomentoVoz | null {
  if (nombrePaso === 'iniciar') return 'inicio';
  if (nombrePaso === 'terminar' && final === 'terminado') return 'fin';
  return null;
}

/** La clave del nombre solo si hay audio de ese nombre en ese idioma. */
export function nombreConVoz(nombre: string | null | undefined, idioma: IdiomaVoz): string | null {
  const clave = claveNombre(nombre);
  const lista = idioma === 'en' ? NOMBRES_CON_VOZ.en : NOMBRES_CON_VOZ.es;
  return clave && lista.includes(clave) ? clave : null;
}

export function cuantasVariantes(idioma: IdiomaVoz, momento: MomentoVoz): number {
  return listaDe(idioma, momento).length;
}

/** La misma frase para el mismo viaje (si se repite el paso no cambia); otra en el siguiente. */
export function varianteDe(viajeId: string, momento: MomentoVoz, total: number): number {
  let h = momento === 'inicio' ? 7 : 13;
  for (const ch of viajeId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % total) + 1;
}

/** Lo que suena, en orden. Inicio: saludo + bienvenida. Fin: llegada + despedida. */
export function piezasDeVoz(args: {
  momento: MomentoVoz;
  idioma: IdiomaVoz;
  nombre: string | null | undefined;
  viajeId: string;
}): PiezaVoz[] {
  const { momento, idioma } = args;
  const clave = nombreConVoz(args.nombre, idioma);
  const variante = varianteDe(args.viajeId, momento, cuantasVariantes(idioma, momento));
  const frase: PiezaVoz = { tipo: 'frase', idioma, archivo: `${momento}-${variante}` };
  const corta = momento === 'inicio' ? 'saludo' : 'despedida';
  const conNombre: PiezaVoz = clave
    ? { tipo: 'nombre', idioma, ruta: `/datos/voz/${idioma}/${clave}-${corta}.mp3` }
    : { tipo: 'frase', idioma, archivo: corta };
  return momento === 'inicio' ? [conNombre, frase] : [frase, conNombre];
}

/** El texto de lo que suena (para el lector de pantalla y las pruebas). */
export function textoDePiezas(piezas: PiezaVoz[], nombre: string | null | undefined): string {
  return piezas
    .map((p) => {
      if (p.tipo === 'nombre') {
        const corta = p.ruta.endsWith('-saludo.mp3') ? 'saludo' : 'despedida';
        const pila =
          String(nombre ?? '')
            .trim()
            .split(/\s+/)[0] ?? '';
        const plantilla = conNombreDe(p.idioma);
        return (corta === 'saludo' ? plantilla.saludo : plantilla.despedida).replace('{n}', pila);
      }
      const [momento, n] = p.archivo.split('-');
      const f = frasesDe(p.idioma);
      if (!n) return momento === 'saludo' ? f.saludo : f.despedida;
      return listaDe(p.idioma, momento === 'inicio' ? 'inicio' : 'fin').at(Number(n) - 1) ?? '';
    })
    .join(' ');
}
