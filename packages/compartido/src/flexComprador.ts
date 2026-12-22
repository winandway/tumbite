/**
 * C-FLEX-COMPRADOR (21 dic 2026, orden de Richard) — todos los países. Lo que ve el COMPRADOR de un
 * paquete de Divoox Flex en la app Divoox: la línea de tiempo de punta a punta, como la de Amazon,
 * DHL y Mercado Libre [OBS: sus páginas públicas de seguimiento]: pocas etapas grandes, con su
 * fecha, la que está pasando ahora resaltada y las que faltan en gris. Los eventos de custodia
 * (`paquete_eventos`) son muchos y técnicos; aquí se agrupan en las etapas que entiende cualquiera.
 *
 * Una sola pieza para el servidor (que arma la línea) y para la app (que la dibuja). Los tipos de
 * evento que no conoce se ignoran: así una etapa nueva del lado de la empresa nunca rompe la app.
 */

/** Las etapas, en el orden del camino. */
export const ETAPAS_COMPRADOR = [
  'registrado',
  'origen',
  'internacional',
  'aduana',
  'pais',
  'centro',
  'traslado',
  'ruta',
  'siguiente',
  'entregado',
] as const;
export type EtapaComprador = (typeof ETAPAS_COMPRADOR)[number];

/** Las etapas de un paquete que viene de afuera (importación). */
const INTERNACIONALES: readonly EtapaComprador[] = ['origen', 'internacional', 'aduana', 'pais'];

/**
 * Cada tipo de evento de `paquete_eventos` y la etapa que cumple. Los internacionales los escribe
 * la empresa con el manifiesto de carga (C-FLEX-MANIFIESTO) o por la API; el traslado entre
 * centros es el manifiesto «troncal» (C-FLEX-TRONCAL).
 */
const EVENTO_A_ETAPA: Readonly<Record<string, EtapaComprador>> = {
  creado: 'registrado',
  origen_recibido: 'origen',
  recibido_origen: 'origen',
  manifiesto_salida: 'internacional',
  transito_internacional: 'internacional',
  aduana_entrada: 'aduana',
  en_aduana: 'aduana',
  aduana_liberado: 'aduana',
  manifiesto_llegada: 'pais',
  llegada_pais: 'pais',
  registrado_centro: 'centro',
  traslado_salida: 'traslado',
  traslado_llegada: 'traslado',
  cargado: 'ruta',
  en_transito: 'ruta',
  entregado: 'entregado',
};

/** Los eventos que son un problema o un final distinto de «entregado». */
const EVENTO_A_PROBLEMA: Readonly<Record<string, ProblemaComprador>> = {
  entrega_fallida: 'fallida',
  en_devolucion: 'devolucion',
  devuelto: 'devuelto',
  cancelado: 'cancelado',
};
export type ProblemaComprador = 'fallida' | 'devolucion' | 'devuelto' | 'cancelado';

/** La etapa que cumple un tipo de evento (null: no se muestra al comprador). */
export function etapaDeEvento(tipo: string): EtapaComprador | null {
  return Object.prototype.hasOwnProperty.call(EVENTO_A_ETAPA, tipo)
    ? // eslint-disable-next-line security/detect-object-injection -- llave comprobada arriba
      EVENTO_A_ETAPA[tipo]!
    : null;
}

export type EventoComprador = { tipo: string; en: string; detalle?: string | null };

export type PasoComprador = {
  etapa: EtapaComprador;
  estado: 'hecha' | 'actual' | 'pendiente';
  /** Cuándo se cumplió (la primera vez), en la hora de la base («AAAA-MM-DD HH:MM:SS», UTC). */
  en: string | null;
  /** Lo que dice el evento (la ciudad de origen, «liberado de aduana»…), si lo trae. */
  detalle: string | null;
};

export type LineaComprador = {
  pasos: PasoComprador[];
  /** Si el paquete tuvo un problema o terminó sin entregarse: el último. */
  problema: { tipo: ProblemaComprador; en: string } | null;
  /** El paquete viene de afuera (tiene al menos una etapa internacional). */
  internacional: boolean;
};

/**
 * La línea de tiempo del comprador a partir de los eventos del paquete (en orden de llegada).
 * `siguiente` no es un evento: es cuando el conductor ya está en la calle y tu parada es la próxima.
 */
export function lineaComprador(
  eventos: readonly EventoComprador[],
  p: { siguiente: boolean; seRetira?: boolean },
): LineaComprador {
  const cumplidas = new Map<EtapaComprador, { en: string; detalle: string | null }>();
  let problema: LineaComprador['problema'] = null;
  for (const ev of eventos) {
    const etapa = etapaDeEvento(ev.tipo);
    if (etapa) {
      const previa = cumplidas.get(etapa);
      // La fecha es la primera vez; el detalle, el último que se supo (p. ej. «liberado»).
      cumplidas.set(etapa, {
        en: previa?.en ?? ev.en,
        detalle: ev.detalle ?? previa?.detalle ?? null,
      });
      // Volver a salir a la calle o entregarse después de un intento fallido borra el problema.
      if (etapa === 'ruta' || etapa === 'entregado') problema = null;
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(EVENTO_A_PROBLEMA, ev.tipo))
      problema = { tipo: EVENTO_A_PROBLEMA[ev.tipo]!, en: ev.en };
  }
  const entregado = cumplidas.has('entregado');
  if (p.siguiente && !entregado && cumplidas.has('ruta') && !problema)
    cumplidas.set('siguiente', { en: '', detalle: null });
  const internacional = INTERNACIONALES.some((x) => cumplidas.has(x));
  const visibles = ETAPAS_COMPRADOR.filter((x) => {
    if (cumplidas.has(x)) return true;
    // Lo que falta: solo las etapas grandes que sí le tocan a este paquete.
    if (INTERNACIONALES.includes(x)) return internacional;
    if (x === 'traslado') return false;
    // Un paquete que se retira en el centro no sale a la calle.
    if (p.seRetira && (x === 'ruta' || x === 'siguiente')) return false;
    return x !== 'registrado';
  });
  // La etapa de ahora es la última cumplida en el orden del camino.
  let actual = -1;
  visibles.forEach((x, i) => {
    if (cumplidas.has(x)) actual = i;
  });
  const pasos = visibles.map((etapa, i): PasoComprador => {
    const c = cumplidas.get(etapa);
    return {
      etapa,
      // Una etapa saltada (sin evento, antes de la de ahora) se da por pasada sin fecha.
      estado: i < actual ? 'hecha' : i === actual ? 'actual' : 'pendiente',
      en: c?.en || null,
      detalle: c?.detalle ?? null,
    };
  });
  if (entregado) for (const x of pasos) x.estado = 'hecha';
  return { pasos, problema: entregado ? null : problema, internacional };
}

const ES = {
  registrado: 'Envío registrado',
  origen: 'Recibido en el almacén de origen',
  internacional: 'En tránsito internacional',
  aduana: 'En aduana',
  pais: 'Llegó al país',
  centro: 'En el centro de distribución',
  traslado: 'En traslado a tu ciudad',
  ruta: 'En ruta de entrega',
  siguiente: 'Eres la próxima parada',
  entregado: 'Entregado',
} satisfies Record<EtapaComprador, string>;
const EN = {
  registrado: 'Shipment registered',
  origen: 'Received at the origin warehouse',
  internacional: 'In international transit',
  aduana: 'In customs',
  pais: 'Arrived in the country',
  centro: 'At the distribution center',
  traslado: 'In transit to your city',
  ruta: 'Out for delivery',
  siguiente: 'You’re the next stop',
  entregado: 'Delivered',
} satisfies Record<EtapaComprador, string>;

/** El nombre de cada etapa, con el país de llegada si se sabe («Llegó a Venezuela»). */
export function nombreEtapa(etapa: EtapaComprador, idioma: string, pais?: string | null): string {
  const en = idioma === 'en';
  if (etapa === 'pais' && pais) return en ? `Arrived in ${pais}` : `Llegó a ${pais}`;
  // eslint-disable-next-line security/detect-object-injection -- etapa de la lista cerrada
  return (en ? EN : ES)[etapa];
}

/** El nombre del país de la empresa para «Llegó a…». */
export function nombrePaisLlegada(codigo: string, idioma: string): string | null {
  const en = idioma === 'en';
  switch (codigo.toUpperCase()) {
    case 'VE':
      return 'Venezuela';
    case 'US':
      return en ? 'the United States' : 'Estados Unidos';
    case 'CO':
      return 'Colombia';
    case 'PE':
      return en ? 'Peru' : 'Perú';
    default:
      return null;
  }
}

/** El texto de un problema del paquete. */
export function textoProblema(tipo: ProblemaComprador, idioma: string): string {
  const en = idioma === 'en';
  switch (tipo) {
    case 'fallida':
      return en
        ? 'We couldn’t deliver it this time. The company will try again.'
        : 'No pudimos entregarlo esta vez. La empresa lo intentará de nuevo.';
    case 'devolucion':
      return en ? 'It’s being returned to the sender.' : 'Va de regreso a la empresa que lo envió.';
    case 'devuelto':
      return en ? 'It was returned to the sender.' : 'Se devolvió a la empresa que lo envió.';
    default:
      return en ? 'The shipment was canceled.' : 'El envío se canceló.';
  }
}

/**
 * Las etapas que le avisan al comprador con un aviso al celular. «En ruta», «eres la próxima
 * parada» y «entregado» ya los manda C-AVISO-PAQUETE en el momento; estas son las de antes.
 */
export const ETAPAS_CON_AVISO: readonly EtapaComprador[] = [
  'origen',
  'internacional',
  'aduana',
  'pais',
  'centro',
  'traslado',
];

/** Los tipos de evento que disparan el aviso de una etapa (para buscarlos en la base). */
export const EVENTOS_CON_AVISO: readonly string[] = Object.entries(EVENTO_A_ETAPA)
  .filter(([, etapa]) => ETAPAS_CON_AVISO.includes(etapa))
  .map(([tipo]) => tipo);

/** El aviso al celular de una etapa (sin datos de nadie: la empresa y la etapa). */
export function avisoEtapa(
  etapa: EtapaComprador,
  idioma: string,
  d: { empresa: string; pais?: string | null; tipo?: string },
): { titulo: string; cuerpo: string } {
  const en = idioma === 'en';
  const liberado = d.tipo === 'aduana_liberado';
  const llegada = d.tipo === 'traslado_llegada';
  if (etapa === 'aduana' && liberado)
    return en
      ? { titulo: 'Cleared customs', cuerpo: `Your ${d.empresa} package cleared customs.` }
      : {
          titulo: 'Salió de la aduana',
          cuerpo: `Tu paquete de ${d.empresa} ya salió de la aduana.`,
        };
  if (etapa === 'traslado' && llegada)
    return en
      ? {
          titulo: 'At the center in your city',
          cuerpo: `Your ${d.empresa} package arrived at the center in your city.`,
        }
      : {
          titulo: 'Llegó a tu ciudad',
          cuerpo: `Tu paquete de ${d.empresa} llegó al centro de tu ciudad.`,
        };
  const titulo = nombreEtapa(etapa, idioma, d.pais);
  return {
    titulo,
    cuerpo: en
      ? `Your ${d.empresa} package: ${titulo.toLowerCase()}. Follow it in the app.`
      : `Tu paquete de ${d.empresa}: ${titulo.toLowerCase()}. Síguelo en la app.`,
  };
}

/**
 * Lo que abre la ficha del paquete (`/package/<id>`): el número de guía (DVX…, con espacios o
 * guiones de más) o el id del envío, que es un UUID y SE QUEDA con sus guiones (21 dic 2026: la
 * ficha los quitaba y respondía «no encontramos ese paquete»).
 */
export function leerIdPaquete(id: string): { codigo: string } | { envioId: string } {
  const crudo = id.trim();
  const limpio = crudo.replace(/[\s-]/g, '').toUpperCase();
  return /^DVX[A-Z2-9]{10}$/.test(limpio) ? { codigo: limpio } : { envioId: crudo };
}
