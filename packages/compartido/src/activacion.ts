import type { Idioma } from './idiomas';

/**
 * Lista de activación del restaurante (como exigen los grandes antes de encender una tienda):
 * sin teléfono, dirección con pin, horario y al menos un plato vendible, no se abre. Las fotos de
 * los platos se recomiendan y no bloquean.
 *
 * C-COMERCIO-LISTA-UNICA (26 dic 2026): la cuenta de cobro bloquea SOLO donde el cliente le paga
 * directo al comercio (`cobroExigido`): allí, sin cuenta, el cliente recibe «todavía no puede
 * recibir pagos» al pedir, así que decir «encendido» era falso. En los demás países se recomienda
 * (el dinero espera en la billetera). La portada entra aquí porque el revisor ya la exigía para
 * aprobar y la lista no la nombraba: frena solo mientras el comercio no esté aprobado.
 */
export type ClaveActivacion =
  'telefono' | 'direccion' | 'horario' | 'platos' | 'portada' | 'fotos' | 'cobro';
export type ItemActivacion = { clave: ClaveActivacion; listo: boolean; obligatorio: boolean };
/**
 * `puntos` es la lista entera y la única que se muestra. `items` es la forma que conocen las apps
 * Merchant ya instaladas (sin la portada, que ellas agregan por su cuenta): se sigue mandando para
 * que no muestren una palabra cruda ni un punto repetido hasta que actualicen.
 */
export type Activacion = { items: ItemActivacion[]; puntos?: ItemActivacion[]; lista: boolean };

/** Platos con foto que se recomiendan antes de abrir. */
export const MINIMO_PLATOS_CON_FOTO = 5;

export function listaActivacion(d: {
  telefono: string;
  lat: number | null;
  lng: number | null;
  turnos: number;
  platosVendibles: number;
  platosConFoto: number;
  cobroConectado: boolean;
  /** El comercio ya tiene su foto de portada. */
  portada: boolean;
  /**
   * Todavía no está aprobado: el revisor pide la portada para aprobarlo, así que frena. A uno ya
   * aprobado (también a mano por el equipo) no se le traba el interruptor por la foto.
   */
  portadaExigida: boolean;
  /** En este país el cliente le paga directo al comercio: sin cuenta no puede recibir pedidos. */
  cobroExigido: boolean;
}): Activacion {
  const puntos: ItemActivacion[] = [
    { clave: 'telefono', listo: d.telefono.trim().length >= 7, obligatorio: true },
    { clave: 'direccion', listo: d.lat != null && d.lng != null, obligatorio: true },
    { clave: 'horario', listo: d.turnos > 0, obligatorio: true },
    { clave: 'platos', listo: d.platosVendibles > 0, obligatorio: true },
    { clave: 'portada', listo: d.portada, obligatorio: d.portadaExigida },
    { clave: 'cobro', listo: d.cobroConectado, obligatorio: d.cobroExigido },
    { clave: 'fotos', listo: d.platosConFoto >= MINIMO_PLATOS_CON_FOTO, obligatorio: false },
  ];
  // La forma de siempre, en su orden de siempre, para las apps ya instaladas.
  const de = (c: ClaveActivacion) => puntos.find((x) => x.clave === c)!;
  const items = (['telefono', 'direccion', 'horario', 'platos', 'fotos', 'cobro'] as const).map(de);
  return { items, puntos, lista: puntos.every((i) => i.listo || !i.obligatorio) };
}

const TEXTOS_ES = new Map<ClaveActivacion, string>([
  ['telefono', 'Teléfono del restaurante'],
  ['direccion', 'Dirección con el pin en el mapa'],
  ['horario', 'Horario cargado (al menos un turno)'],
  ['platos', 'Al menos un plato disponible con precio'],
  ['fotos', `Al menos ${MINIMO_PLATOS_CON_FOTO} platos con foto (recomendado)`],
  ['portada', 'Foto de portada de tu negocio'],
  ['cobro', 'Cuenta donde recibes tu dinero'],
]);
const TEXTOS_EN = new Map<ClaveActivacion, string>([
  ['telefono', 'Restaurant phone number'],
  ['direccion', 'Address with the pin on the map'],
  ['horario', 'Hours set (at least one shift)'],
  ['platos', 'At least one available dish with a price'],
  ['fotos', `At least ${MINIMO_PLATOS_CON_FOTO} dishes with a photo (recommended)`],
  ['portada', 'Cover photo of your business'],
  ['cobro', 'Account where you get paid'],
]);

/**
 * El texto de un punto. La cuenta de cobro solo dice «(recomendado)» donde no bloquea: pasar
 * `obligatorio` cuando se muestra la lista entera (el panel web).
 */
export const textoActivacion = (clave: ClaveActivacion, idioma: Idioma, obligatorio = true) =>
  ((idioma === 'en' ? TEXTOS_EN : TEXTOS_ES).get(clave) ?? clave) +
  (clave === 'cobro' && !obligatorio
    ? idioma === 'en'
      ? ' (recommended)'
      : ' (recomendado)'
    : '');

/** Lo que todavía frena el encendido: los puntos obligatorios sin hacer, en el orden de la lista. */
export const pendientesActivacion = (a: Activacion | null | undefined): ItemActivacion[] =>
  puntosActivacion(a).filter((i) => i.obligatorio && !i.listo);

/** La lista entera para mostrar (un servidor anterior solo manda `items`). */
export const puntosActivacion = (a: Activacion | null | undefined): ItemActivacion[] =>
  a?.puntos ?? a?.items ?? [];
