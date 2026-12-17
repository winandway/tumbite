/**
 * C-VIAJE-DIRECTO (17 dic 2026): los textos de «Pedir directo a tu conductor» en la app Divoox.
 */
export const TEXTOS_DIRECTO = {
  es: {
    fila: '¿Ya estás con tu conductor?',
    filaDetalle: 'Pídele el viaje directo con su código',
    titulo: 'Pedir directo a tu conductor',
    explica:
      'Escribe el código que te dicta tu conductor (lo ve en Divoox Driver) o escanea su QR con la cámara.',
    etiqueta: 'Código del conductor',
    ejemplo: 'Por ejemplo, 0428',
    buscar: 'Buscar',
    buscando: 'Buscando…',
    falta: 'Escribe el código que te dicta tu conductor.',
    esEl: '¿Es tu conductor?',
    confirmar: (n: string) => `Sí, pedir a ${n}`,
    noEsEl: 'No es mi conductor',
    directoA: 'Directo a',
    quitar: 'Quitar',
    ayuda: (n: string, s: number) =>
      `El viaje le llega solo a ${n} por ${s} segundos. Si no lo toma, te buscamos el conductor más cercano. El precio es el mismo.`,
    cerrar: 'Cerrar',
  },
  en: {
    fila: 'Already with your driver?',
    filaDetalle: 'Request the ride straight to them with their code',
    titulo: 'Request your driver directly',
    explica:
      'Enter the code your driver tells you (they see it in Divoox Driver) or scan their QR with your camera.',
    etiqueta: 'Driver code',
    ejemplo: 'For example, 0428',
    buscar: 'Search',
    buscando: 'Searching…',
    falta: 'Enter the code your driver tells you.',
    esEl: 'Is this your driver?',
    confirmar: (n: string) => `Yes, request ${n}`,
    noEsEl: 'Not my driver',
    directoA: 'Direct to',
    quitar: 'Remove',
    ayuda: (n: string, s: number) =>
      `The ride goes only to ${n} for ${s} seconds. If they don’t take it, we’ll find you the nearest driver. The price stays the same.`,
    cerrar: 'Close',
  },
};
