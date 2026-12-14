import { type Idioma, enIdioma } from './idiomas';

/**
 * C-AGUA-RECARGA (9 dic 2026, Richard: «en Venezuela casi todos recargan agua en botellón»).
 * Ficha: docs/investigaciones-rea/2026-12-09-agua-botellon-recarga.md.
 *
 * Un comercio de tipo «agua» (recargadora o distribuidora de agua) trabaja en UNO de dos modos, que
 * elige él mismo en su panel de Merchant:
 * - «recarga»: ida y vuelta. El repartidor recoge los botellones VACÍOS en la casa del cliente, los
 *   lleva a la recargadora, los recibe llenos y los devuelve a la misma casa. Una sola operación con
 *   tres paradas (como la recogida y entrega de las apps de lavandería y de recarga de agua).
 * - «venta»: el comercio vende el botellón lleno; es un pedido normal de comercio a cliente.
 *
 * Qué modos y qué tamaños hay va POR PAÍS (una sola pieza: AGUA_POR_PAIS). Venezuela primero.
 */
export const MODOS_AGUA = ['recarga', 'venta'] as const;
export type ModoAgua = (typeof MODOS_AGUA)[number];

/** Cuántos botellones caben en un viaje en moto (de uno a cuatro, como pidió Richard). */
export const MAX_BOTELLONES_VIAJE = 4;
/** La recarga es ida y vuelta: el envío y el pago del repartidor cubren los dos tramos. */
export const TRAMOS_RECARGA = 2;
/** El pasillo del catálogo donde viven los botellones del comercio. */
export const PASILLO_AGUA = 'Agua en botellón';

export type TamanoAgua = {
  id: string;
  litros: number;
  /** En Estados Unidos el tamaño se muestra en galones (C-CAPTURAS-POR-IDIOMA). */
  galones?: number;
  es: string;
  en: string;
};

export type AguaPais = {
  /** Modos que se pueden elegir en ese país (el primero es el que se propone). */
  modos: readonly ModoAgua[];
  tamanos: readonly TamanoAgua[];
  /** El pasillo del catálogo, en el idioma del país (la tienda de EE. UU. no dice «Agua en botellón»). */
  pasillo: string;
};

/** Los botellones de 5 galones, 20 L y 12 L son los de los botellones retornables de Latinoamérica. */
const TAMANOS_LATAM: readonly TamanoAgua[] = [
  { id: '18_9l', litros: 18.9, es: 'Botellón de 18,9 L (5 galones)', en: '18.9 L jug (5 gal)' },
  { id: '20l', litros: 20, es: 'Botellón de 20 L', en: '20 L jug' },
  { id: '12l', litros: 12, es: 'Botellón de 12 L', en: '12 L jug' },
];
const TAMANOS_EEUU: readonly TamanoAgua[] = [
  { id: '5gal', litros: 18.9, galones: 5, es: 'Botellón de 5 galones', en: '5-gallon jug' },
  { id: '3gal', litros: 11.4, galones: 3, es: 'Botellón de 3 galones', en: '3-gallon jug' },
];

/**
 * Por país. Venezuela, Colombia y Perú recargan (la costumbre de allá) y también venden lleno;
 * Estados Unidos vende el botellón lleno (el canje de botellones va con la venta, como los
 * repartidores de agua de allá). Un país que no esté en la lista trabaja como Estados Unidos.
 */
export const AGUA_POR_PAIS: Record<string, AguaPais> = {
  VE: { modos: ['recarga', 'venta'], tamanos: TAMANOS_LATAM, pasillo: PASILLO_AGUA },
  CO: { modos: ['recarga', 'venta'], tamanos: TAMANOS_LATAM, pasillo: PASILLO_AGUA },
  PE: { modos: ['recarga', 'venta'], tamanos: TAMANOS_LATAM, pasillo: PASILLO_AGUA },
  US: { modos: ['venta'], tamanos: TAMANOS_EEUU, pasillo: 'Bottled water' },
};

export function aguaDelPais(pais: string | null | undefined): AguaPais {
  return AGUA_POR_PAIS[String(pais ?? '').toUpperCase()] ?? AGUA_POR_PAIS.US!;
}

export function modoPermitido(pais: string | null | undefined, modo: string): modo is ModoAgua {
  return (aguaDelPais(pais).modos as readonly string[]).includes(modo);
}

/** SKU fijo de cada tamaño dentro del catálogo del comercio (nunca cambia: es la llave). */
export const skuAgua = (tamano: string) => `AGUA-${tamano.toUpperCase()}`;
export const tamanoDeSku = (sku: string) =>
  sku.startsWith('AGUA-') ? sku.slice(5).toLowerCase() : null;

/** El nombre del producto que ve el cliente, según el modo. */
export function nombreBotellon(t: TamanoAgua, modo: ModoAgua, idioma: Idioma): string {
  const tam = enIdioma({ es: t.es, en: t.en }, idioma);
  if (modo === 'recarga')
    return idioma === 'en'
      ? `Refill · ${tam}`
      : `Recarga · ${tam.replace(/^Botellón/, 'botellón')}`;
  return tam;
}

/** Cuántos botellones lleva un pedido (la suma de sus líneas). */
export const botellonesDe = (lineas: readonly { cantidad: number }[]) =>
  lineas.reduce((s, l) => s + Math.max(0, Math.trunc(l.cantidad)), 0);

/**
 * Las etapas de la recarga, en orden. El pedido sigue su máquina de estados de siempre
 * (aceptado → listo → en_camino → entregado); la etapa dice en qué parada va:
 * - ir_cliente: el repartidor va a la casa del cliente por los vacíos (parada 1).
 * - vacios_recogidos: los lleva a la recargadora (camino a la parada 2). La recargadora recibe el aviso.
 * - en_recargadora: los dejó para llenar (parada 2). La recargadora los llena.
 * - llenos: la recargadora los marcó llenos (pedido «listo»); el repartidor los recibe y sale (parada 3).
 * - sin_recarga: la recargadora no pudo llenarlos; el repartidor devuelve los vacíos al cliente.
 * - cancelada: se canceló (el cliente no entregó los vacíos, o canceló antes).
 */
export const ETAPAS_RECARGA = [
  'ir_cliente',
  'vacios_recogidos',
  'en_recargadora',
  'llenos',
  'sin_recarga',
  'cancelada',
] as const;
export type EtapaRecarga = (typeof ETAPAS_RECARGA)[number];

/** Las transiciones permitidas (el servidor y la base no aceptan otras). */
export const TRANSICIONES_RECARGA: readonly (readonly [EtapaRecarga, EtapaRecarga])[] = [
  ['ir_cliente', 'vacios_recogidos'],
  ['ir_cliente', 'cancelada'],
  ['vacios_recogidos', 'en_recargadora'],
  ['en_recargadora', 'llenos'],
  ['en_recargadora', 'sin_recarga'],
  ['sin_recarga', 'cancelada'],
];

export function recargaPuedePasar(desde: string, hacia: string): boolean {
  return TRANSICIONES_RECARGA.some(([a, b]) => a === desde && b === hacia);
}

/** Las tres paradas que ve el cliente en el seguimiento (y el repartidor en su ruta). */
export type ParadaRecarga = {
  numero: 1 | 2 | 3;
  titulo: string;
  detalle: string;
  estado: 'hecha' | 'ahora' | 'pendiente';
};

export function paradasRecarga(
  etapa: string,
  pedidoEstado: string,
  idioma: Idioma,
  nombres: { comercio: string; botellones: number },
): ParadaRecarga[] {
  const en = idioma === 'en';
  const n = nombres.botellones;
  const vacios = en
    ? `${n} empty ${n === 1 ? 'jug' : 'jugs'}`
    : `${n} ${n === 1 ? 'botellón vacío' : 'botellones vacíos'}`;
  const llenos = en
    ? `${n} full ${n === 1 ? 'jug' : 'jugs'}`
    : `${n} ${n === 1 ? 'botellón lleno' : 'botellones llenos'}`;
  const entregado = pedidoEstado === 'entregado';
  const paso = entregado
    ? 4
    : pedidoEstado === 'en_camino'
      ? 3
      : etapa === 'ir_cliente'
        ? 1
        : // Llenos: la parada dos ya está hecha y se va a la puerta del cliente.
          etapa === 'sin_recarga' || etapa === 'llenos'
          ? 3
          : 2;
  const estado = (k: number): ParadaRecarga['estado'] =>
    k < paso ? 'hecha' : k === paso ? 'ahora' : 'pendiente';
  return [
    {
      numero: 1,
      titulo: en ? 'Pick up your empty jugs' : 'Recoger tus vacíos',
      detalle: en
        ? `Your courier picks up ${vacios} at your door.`
        : `Tu repartidor busca ${vacios} en tu puerta.`,
      estado: estado(1),
    },
    {
      numero: 2,
      titulo: en ? `Refill at ${nombres.comercio}` : `Recargar en ${nombres.comercio}`,
      detalle:
        etapa === 'sin_recarga'
          ? en
            ? 'The refill station couldn’t refill them. We’re bringing them back and you won’t be charged.'
            : 'La recargadora no pudo llenarlos. Te los devolvemos y no se te cobra.'
          : en
            ? 'The refill station fills them.'
            : 'La recargadora los llena.',
      estado: estado(2),
    },
    {
      numero: 3,
      titulo:
        etapa === 'sin_recarga'
          ? en
            ? 'Return your empty jugs'
            : 'Devolverte los vacíos'
          : en
            ? 'Bring them back full'
            : 'Traértelos llenos',
      detalle:
        etapa === 'sin_recarga'
          ? en
            ? `${vacios} back to your door.`
            : `${vacios} de vuelta a tu puerta.`
          : en
            ? `${llenos} to your door.`
            : `${llenos} a tu puerta.`,
      estado: estado(3),
    },
  ];
}

/** Los textos de la recarga que comparten las apps (cliente, Driver, Merchant) y la web. */
export function textosRecarga(idioma: Idioma) {
  const en = idioma === 'en';
  return {
    titulo: en ? 'Jug refill' : 'Recarga de botellones',
    avisoTienda: (max: number) =>
      en
        ? `Round trip: your courier picks up your empty jugs, gets them refilled here and brings them back full. Up to ${max} jugs per trip.`
        : `Ida y vuelta: tu repartidor busca tus botellones vacíos, los recargan aquí y te los trae llenos. Hasta ${max} botellones por viaje.`,
    tope: (max: number) =>
      en ? `Up to ${max} jugs fit in one trip.` : `En un viaje caben hasta ${max} botellones.`,
    envioIdaVuelta: en ? 'Delivery (round trip)' : 'Envío (ida y vuelta)',
    tenVacios: en
      ? 'Have your empty jugs ready at the door: your courier picks them up first.'
      : 'Ten tus botellones vacíos listos en la puerta: tu repartidor los busca primero.',
    tuCodigo: en ? 'Your jug code' : 'Tu código de botellones',
    tuCodigoAyuda: en
      ? 'Give it to your courier when you hand over the empty jugs.'
      : 'Díselo a tu repartidor cuando le entregues los vacíos.',
    cancelar: en ? 'Cancel refill' : 'Cancelar la recarga',
    cancelarSeguro: en
      ? 'Cancel this refill? If your courier is already on the way, the trip is charged.'
      : '¿Cancelar esta recarga? Si tu repartidor ya va en camino, se cobra el viaje.',
    fotoVacios: en ? 'Photo of the empty jugs' : 'Foto de los botellones vacíos',
    fotoDevueltos: en ? 'Photo of the returned jugs' : 'Foto de los botellones devueltos',
    // Driver
    paso1: en ? 'Pick up the empty jugs' : 'Recoge los botellones vacíos',
    paso1Ayuda: (n: number) =>
      en
        ? `Go to the customer’s door and pick up ${n} empty ${n === 1 ? 'jug' : 'jugs'}. Take a photo or ask for their code.`
        : `Ve a la puerta del cliente y recoge ${n} ${n === 1 ? 'botellón vacío' : 'botellones vacíos'}. Toma una foto o pídele su código.`,
    llegueCliente: en ? 'I’m at the door' : 'Llegué a la puerta',
    fotoDeVacios: en ? 'Photo of the empty jugs' : 'Foto de los vacíos',
    conCodigo: en ? 'Use the customer’s code' : 'Usar el código del cliente',
    codigo: en ? '4-digit code' : 'Código de 4 números',
    confirmarCodigo: en ? 'Confirm code' : 'Confirmar código',
    noEntrego: en ? 'Customer didn’t hand them over' : 'No me entregó los vacíos',
    noEntregoSeguro: en
      ? 'Close the order because the customer didn’t hand over the empty jugs? The trip is charged to them.'
      : '¿Cerrar el pedido porque el cliente no entregó los vacíos? Se le cobra el viaje.',
    paso2: en ? 'Take them to the refill station' : 'Llévalos a la recargadora',
    paso2Ayuda: (comercio: string) =>
      en
        ? `Drop the jugs off at ${comercio} to be refilled.`
        : `Deja los botellones en ${comercio} para recargarlos.`,
    entregueRecargadora: en ? 'I dropped them off' : 'Los dejé en la recargadora',
    esperandoLlenos: en
      ? 'The refill station is filling them. You’ll get a notice when they’re full.'
      : 'La recargadora los está llenando. Te avisamos cuando estén llenos.',
    sinRecarga: en ? 'They couldn’t be refilled' : 'No se pudieron recargar',
    sinRecargaAyuda: en
      ? 'Take the empty jugs back to the customer and take a photo at their door. Your trip is paid.'
      : 'Devuélvele los vacíos al cliente y toma una foto en su puerta. Tu viaje se paga.',
    devolver: en ? 'Photo: jugs returned' : 'Foto: vacíos devueltos',
    paso3: en ? 'Bring them back full' : 'Llévalos llenos',
    // Merchant
    modo: en ? 'How you sell water' : 'Cómo vendes el agua',
    modoRecarga: en ? 'Refill (round trip)' : 'Recarga (ida y vuelta)',
    modoRecargaAyuda: en
      ? 'The courier brings you the customer’s empty jugs, you fill them and the courier takes them back full.'
      : 'El repartidor te trae los botellones vacíos del cliente, los llenas y él se los lleva llenos.',
    modoVenta: en ? 'Direct sale' : 'Venta directa',
    modoVentaAyuda: en
      ? 'You sell full jugs and the courier delivers them like any order.'
      : 'Vendes el botellón lleno y el repartidor lo entrega como un pedido normal.',
    tamanos: en ? 'Jug sizes and prices' : 'Tamaños y precios',
    guardar: en ? 'Save' : 'Guardar',
    guardado: en ? 'Saved' : 'Guardado',
    // C-AGUA-FOTO: cada botellón lleva su foto.
    foto: en ? 'Photo' : 'Foto',
    fotoDe: (nombre: string) => (en ? `Photo of ${nombre}` : `Foto de ${nombre}`),
    vaciosEnCamino: en ? 'Empty jugs on the way to you' : 'Los vacíos van en camino',
    vaciosAqui: en ? 'Empty jugs dropped off: fill them' : 'Vacíos recibidos: llénalos',
    marcarLlenos: en ? 'Jugs are full' : 'Ya están llenos',
    noPude: en ? 'Couldn’t refill' : 'No pude recargar',
    noPudeMotivo: en ? 'Why couldn’t you refill them?' : '¿Por qué no pudiste recargarlos?',
    /** El nombre de cada etapa (vacío si no existe). */
    etapa: (e: string, pedidoEstado?: string) =>
      new Map<string, string>(
        Object.entries({
          ir_cliente: en ? 'Picking up the empty jugs' : 'Recogiendo los vacíos',
          vacios_recogidos: en ? 'Empty jugs on the way' : 'Vacíos en camino',
          en_recargadora: en ? 'At the refill station' : 'En la recargadora',
          llenos:
            pedidoEstado === 'entregado'
              ? en
                ? 'Delivered'
                : 'Entregados'
              : en
                ? 'Full, on the way back'
                : 'Llenos, de regreso',
          sin_recarga: en ? 'Not refilled: returning them' : 'Sin recarga: se devuelven',
          cancelada: en ? 'Canceled' : 'Cancelada',
        }),
      ).get(e) ?? '',
  };
}
