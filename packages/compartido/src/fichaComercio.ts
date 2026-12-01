/**
 * C-MIS-COMERCIOS (1 dic 2026, Richard por Gerencia) — todos los países. La ficha de lo que le falta a
 * un comercio del equipo del Gerente de Zona, UNA sola pieza para Driver (celular y web): qué es,
 * dónde se hace y la frase lista para decírsela. Si le faltan los productos, el mensaje lleva la guía
 * pública para subirlos con la plantilla de Excel (la de menú para restaurantes; la de catálogo para
 * supermercados, repuestos y las demás tiendas).
 */
export type ClaveFaltaComercio =
  | 'sin_tienda'
  | 'en_revision'
  | 'rechazado'
  | 'pausado'
  | 'sin_productos'
  | 'sin_saldo'
  | 'sin_primer_pedido';

type Idioma = 'es' | 'en';
export type FichaComercio = {
  clave: ClaveFaltaComercio;
  que: string;
  donde: string;
  frase: string;
  loHaceDivoox: boolean;
};

/** La guía pública para subir productos con Excel, en su idioma. */
export function guiaProductos(tipo: string | null | undefined, idioma: Idioma): string {
  const id = !tipo || tipo === 'restaurante' ? 'menu-spreadsheet' : 'store-catalog';
  return `https://divoox.com${idioma === 'es' ? '/es' : ''}/docs/restaurants/${id}`;
}

const TEXTOS: Record<
  Idioma,
  Record<ClaveFaltaComercio, Omit<FichaComercio, 'clave' | 'loHaceDivoox'>>
> = {
  es: {
    sin_tienda: {
      que: 'Crear su comercio',
      donde: 'Divoox Merchant → «Completar mi negocio» (o divoox.com → Panel)',
      frase:
        'Abre Divoox Merchant y toca «Completar mi negocio»: nombre, tipo de negocio, teléfono, dirección y una foto.',
    },
    en_revision: {
      que: 'Revisión de su comercio',
      donde: 'Lo revisa Divoox',
      frase:
        'Divoox está revisando tu comercio; no tienes que hacer nada, te avisamos al aprobarlo.',
    },
    rechazado: {
      que: 'Corregir lo que pidió Divoox',
      donde: 'Divoox Merchant → avisos',
      frase:
        'Abre Divoox Merchant, mira el aviso de Divoox y corrige lo que te pidieron para volver a revisión.',
    },
    pausado: {
      que: 'Comercio en pausa',
      donde: 'Lo revisa Divoox',
      frase: 'Tu comercio está en pausa; escríbenos desde Soporte en Divoox Merchant y lo vemos.',
    },
    sin_productos: {
      que: 'Subir sus productos',
      donde: 'Divoox Merchant → «Más» → «Productos», o el panel con la plantilla de Excel',
      frase:
        'Sube tus productos: descarga la plantilla de Excel, llena una fila por producto con su precio y súbela. Aquí está la guía paso a paso:',
    },
    sin_saldo: {
      que: 'Recargar saldo',
      donde: 'Divoox Merchant → «Recargar saldo», o conmigo',
      frase:
        'Recarga tu saldo para recibir pedidos: desde Divoox Merchant en «Recargar saldo», o te lo vendo yo.',
    },
    sin_primer_pedido: {
      que: 'Recibir su primer pedido',
      donde: 'Divoox Merchant → «Abrir»',
      frase:
        'Ya estás listo: toca «Abrir» en Divoox Merchant y comparte tu tienda con tus clientes.',
    },
  },
  en: {
    sin_tienda: {
      que: 'Create their business',
      donde: 'Divoox Merchant → “Complete my business” (or divoox.com → Panel)',
      frase:
        'Open Divoox Merchant and tap “Complete my business”: name, type of business, phone, address and a photo.',
    },
    en_revision: {
      que: 'Business review',
      donde: 'Divoox reviews it',
      frase:
        'Divoox is reviewing your business; you don’t need to do anything, we’ll let you know.',
    },
    rechazado: {
      que: 'Fix what Divoox asked for',
      donde: 'Divoox Merchant → notifications',
      frase:
        'Open Divoox Merchant, read Divoox’s notice and fix what was asked so it goes back to review.',
    },
    pausado: {
      que: 'Business paused',
      donde: 'Divoox reviews it',
      frase:
        'Your business is paused; write to us from Support in Divoox Merchant and we’ll look into it.',
    },
    sin_productos: {
      que: 'Upload their products',
      donde: 'Divoox Merchant → “More” → “Products”, or the panel with the Excel template',
      frase:
        'Upload your products: download the Excel template, fill in one row per product with its price and upload it. Here is the step-by-step guide:',
    },
    sin_saldo: {
      que: 'Add balance',
      donde: 'Divoox Merchant → “Top up balance”, or with me',
      frase:
        'Add balance to receive orders: in Divoox Merchant tap “Top up balance”, or I can sell it to you.',
    },
    sin_primer_pedido: {
      que: 'Get their first order',
      donde: 'Divoox Merchant → “Open”',
      frase:
        'You’re all set: tap “Open” in Divoox Merchant and share your store with your customers.',
    },
  },
};

const DE_DIVOOX = new Set<ClaveFaltaComercio>(['en_revision', 'pausado']);

export function fichaComercio(clave: ClaveFaltaComercio, idioma: Idioma): FichaComercio {
  const textos = idioma === 'en' ? TEXTOS.en : TEXTOS.es;
  const t = new Map(Object.entries(textos)).get(clave) ?? textos.sin_tienda;
  return { clave, ...t, loHaceDivoox: DE_DIVOOX.has(clave) };
}

/** El WhatsApp al comercio: saludo, lo que le toca numerado y, si faltan productos, la guía. */
export function mensajeComercio(
  nombre: string,
  claves: ClaveFaltaComercio[],
  tipo: string | null | undefined,
  idioma: Idioma,
): string {
  const suyas = claves.map((c) => fichaComercio(c, idioma)).filter((f) => !f.loHaceDivoox);
  const hola =
    idioma === 'es'
      ? `Hola, ${nombre}. Soy tu Gerente de Zona en Divoox.`
      : `Hi, ${nombre}. I’m your Zone Manager on Divoox.`;
  if (!suyas.length)
    return `${hola} ${idioma === 'es' ? '¿Te ayudo con algo?' : 'Can I help you with anything?'}`;
  const lineas = suyas.map(
    (f, i) =>
      `${i + 1}) ${f.frase}${f.clave === 'sin_productos' ? ` ${guiaProductos(tipo, idioma)}` : ''}`,
  );
  return [hola, ...lineas].join('\n');
}
