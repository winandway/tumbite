import type { Idioma } from './idiomas';

/**
 * C-PERMISO-IA-COMERCIO (22 dic 2026, Apple 5.1.2(i), orden de Gerencia) — todos los países. El aviso
 * único que Divoox Merchant y el panel de comercios muestran ANTES de mandar la foto de un producto,
 * de una lista de precios o del menú a la inteligencia artificial. Mismo estándar que el aviso de
 * Driver (C-PERMISO-IA): qué se manda, a quién, dónde puede tratarse, y un «no» que deja escribir a
 * mano. Sin nombre de marca del proveedor (C-IA-SIN-MARCA). El servidor guarda la versión del texto
 * con la respuesta: cambiar una palabra exige subir `VERSION_PERMISO_IA_COMERCIO`.
 */
export const VERSION_PERMISO_IA_COMERCIO = 'comercio-2026-12-22';

export const TEXTOS_PERMISO_IA_COMERCIO = {
  es: {
    titulo: 'Antes de leer tu foto: tu permiso',
    texto:
      'Para leer los productos y los precios de tu foto, la mandamos a un proveedor de inteligencia artificial externo, que puede tratarla fuera de tu país, incluida China. Solo se usa en ese momento para rellenar tu catálogo: nada se guarda sin que lo revises. No subas fotos con datos de personas. Puedes cambiar de opinión cuando quieras. Más información en nuestra política de privacidad.',
    acepto: 'Sí, doy mi permiso',
    noAcepto: 'No, prefiero escribirlos a mano',
    politica: 'Ver la política de privacidad',
    aMano:
      'Listo: escribe los datos a mano. Si cambias de opinión, toca otra vez el botón de la foto.',
    // C-PERMISO-IA-COMERCIO-QUITAR: la fila para quitar el permiso (Más en Merchant, Productos en el panel).
    filaTitulo: 'Leer fotos con inteligencia artificial',
    filaDado:
      'Diste tu permiso: tus fotos del menú y de los productos se leen solas. Puedes quitarlo cuando quieras.',
    filaSinDar:
      'Sin permiso: no mandamos tus fotos. Te lo preguntamos la próxima vez que quieras leer una foto.',
    quitar: 'Quitar mi permiso',
    quitado: 'Listo: quitaste tu permiso. Ya no mandamos tus fotos a leer.',
  },
  en: {
    titulo: 'Before we read your photo: your permission',
    texto:
      'To read the products and prices in your photo, we send it to an outside artificial intelligence provider, which may process it outside your country, including in China. It is used only at that moment to fill in your catalog: nothing is saved until you review it. Don’t upload photos with personal information. You can change your mind anytime. More in our privacy policy.',
    acepto: 'Yes, I give my permission',
    noAcepto: 'No, I’ll type them myself',
    politica: 'See the privacy policy',
    aMano:
      'Got it: type the details yourself. If you change your mind, tap the photo button again.',
    filaTitulo: 'Read photos with artificial intelligence',
    filaDado:
      'You gave your permission: photos of your menu and products are read automatically. You can remove it anytime.',
    filaSinDar:
      'No permission: we don’t send your photos. We’ll ask you the next time you want to read a photo.',
    quitar: 'Remove my permission',
    quitado: 'Done: you removed your permission. We no longer send your photos to be read.',
  },
} as const;

export const textosPermisoIaComercio = (idioma: Idioma) =>
  idioma === 'en' ? TEXTOS_PERMISO_IA_COMERCIO.en : TEXTOS_PERMISO_IA_COMERCIO.es;

/**
 * ¿Hay que mostrar el aviso antes de leer la foto? Solo un «sí» guardado deja pasar directo; sin
 * contestar o con un «no», el toque en el botón de la foto vuelve a preguntar (la persona pidió leer).
 */
export const hayQuePedirPermisoIaComercio = (permisoIa: boolean | null | undefined) =>
  permisoIa !== true;

/**
 * C-COMERCIO-FOTO-SIN-PERMISO (26 dic 2026, orden de Richard) — todos los países. «Queda totalmente
 * prohibido hacerle firmar cosas a la gente… Eso solamente se hace si Google nos obliga». La ventana
 * del permiso tuvo cero respuestas en producción: el comercio se quedaba ahí.
 *
 * La ÚNICA pieza que decide dónde se pide ese permiso: SOLO en el iPhone (Apple 5.1.2(i)). En Android
 * y en la web no hay ventana, ni «sí», ni «no», ni fila para quitarlo: una línea junto al botón de la
 * foto dice cómo se procesa, con el enlace a la política. El servidor decide con la misma función.
 */
export type PlataformaComercio = 'ios' | 'android' | 'web';

/** Todo lo que no es iPhone ni Android cuenta como web (el panel de comercios no manda plataforma). */
export const plataformaComercio = (os: string | null | undefined): PlataformaComercio =>
  os === 'ios' ? 'ios' : os === 'android' ? 'android' : 'web';

/** La plataforma de la cabecera `x-tumbite-app` («restaurante/0.1.48 ios»). Sin cabecera, web. */
export const plataformaDeCabeceraApp = (cabecera: string | null | undefined): PlataformaComercio =>
  plataformaComercio(/\s(ios|android|web)\s*$/.exec(cabecera ?? '')?.[1]);

/** ¿Hace falta el «sí» guardado para leer la foto? Solo en el iPhone. */
export const exigePermisoIaComercio = (p: PlataformaComercio) => p === 'ios';

/**
 * La línea de Android y de la web, junto al botón de la foto. Sin país, sin proveedor y sin prometer
 * qué hará el proveedor (regla de Richard del 26 dic 2026). Informa; no pide nada.
 */
const LINEA_FOTO_COMERCIO = {
  es: {
    linea:
      'Al leer la foto, un proveedor externo la procesa automáticamente; puede guardarla fuera de tu país y usarla para mejorar su servicio, según sus condiciones. No subas fotos con datos de personas.',
    privacidad: 'Privacidad',
  },
  en: {
    linea:
      'When we read the photo, an outside provider processes it automatically; it may store it outside your country and use it to improve its service, under its terms. Don’t upload photos with personal information.',
    privacidad: 'Privacy',
  },
} as const;
export const textosLineaFotoComercio = (idioma: Idioma) =>
  idioma === 'en' ? LINEA_FOTO_COMERCIO.en : LINEA_FOTO_COMERCIO.es;

/** El servidor responde 403 con este código cuando falta el «sí» (solo al iPhone). */
export const CODIGO_FALTA_PERMISO_IA = 'permiso_ia';
