/**
 * C-VIAJE-DIRECTO (17 dic 2026, orden de Richard por Gerencia) — todos los países, nace en El Vigía.
 * El pasajero que ya está con su conductor (la fila de taxis de noche: sube al carro, baja Divoox y
 * pide) le manda el viaje DIRECTO a ese conductor con su código, sin haber viajado antes con él.
 *
 * - El código es el ID que el conductor ya tiene en su ciudad (VE-ELV-000428). Se dicta corto:
 *   «0428». Se busca solo entre los conductores conectados de la ciudad de la recogida.
 * - La oferta va solo a él por el minuto del conductor de confianza; si no la toma, pasa al despacho
 *   normal y al pasajero se le avisa. Al aceptarla queda como su conductor de confianza.
 * - Precio, comisión y bono: los de siempre.
 * Ficha con las fuentes: docs/investigaciones-rea/2026-12-17-viaje-directo-por-codigo.md.
 */
export const VIAJE_DIRECTO = {
  /**
   * Lo más lejos que puede estar el conductor de la recogida: el pasajero está con él (dentro del
   * carro o en la parada). Estudio de Richard: «Llegué» a 75 m con GPS de 50 m o mejor; aquí se
   * dobla y algo más por el GPS de dos celulares y el largo de una fila de carros [INF].
   */
  metrosMaximo: 200,
  /** La ubicación del conductor tiene que ser de los últimos 2 minutos (en la fila casi no se mueve). */
  segundosUbicacion: 120,
  /** Pedidos directos por pasajero en 24 horas (un pasajero real hace pocos viajes al día). */
  porClienteDia: 6,
  /** Pedidos directos que puede recibir un conductor por hora (un viaje real dura más de 10 min). */
  porConductorHora: 4,
  /** Búsquedas de código por pasajero y hora (frena a quien prueba números al azar). */
  busquedasPorHora: 20,
} as const;

/** Lo que se guarda: el número de 6 cifras del ID («428» → «000428»), o el ID entero en mayúsculas. */
export function normalizarCodigoConductor(
  texto: string,
): { tipo: 'numero'; numero: string } | { tipo: 'completo'; codigo: string } | null {
  const limpio = texto.trim().toUpperCase().replace(/\s+/g, '');
  if (/^\d{1,6}$/.test(limpio)) {
    const n = Number(limpio);
    return n > 0 ? { tipo: 'numero', numero: String(n).padStart(6, '0') } : null;
  }
  if (/^[A-Z]{2}-[A-Z]{3}-\d{6}$/.test(limpio)) return { tipo: 'completo', codigo: limpio };
  return null;
}

/** El código que el conductor dicta: el número de su ID, sin ceros de más y con 4 cifras como mínimo. */
export function codigoCortoConductor(codigo: string | null | undefined): string {
  const m = /(\d{1,6})$/.exec(String(codigo ?? '').trim());
  if (!m?.[1]) return '';
  return String(Number(m[1])).padStart(4, '0');
}

/**
 * El enlace del QR del conductor: abre Divoox en «Pedir viaje» con él ya buscado (ruta del cliente,
 * C-ENLACES-ABREN-APP: /app/ride abre la app si está instalada, y la web si no).
 */
export function enlaceViajeDirecto(
  sitio: string,
  codigo: string,
  servicio?: 'moto' | 'carro',
): string {
  const conServicio = servicio === 'carro' ? '&servicio=carro' : '';
  return `${sitio.replace(/\/$/, '')}/app/ride?conductor=${encodeURIComponent(codigo)}${conServicio}`;
}
