import type { Idioma } from './idiomas';

/**
 * C-CHAT-WEB-SIN-MURO (23 nov 2026, orden de Richard, decisión de Gerencia) — todos los países.
 *
 * La ÚNICA pieza que decide cómo se informa del procesamiento con IA en el chat de ayuda según dónde
 * corre. Nada de condiciones sueltas por pantalla.
 *
 *  - Web (`web`, el chat de divoox.com en el navegador): SIN muro. Una línea discreta debajo de la
 *    casilla informa, con enlace a la política de privacidad y «Prefiero que me atienda una persona».
 *    Al enviar, el servidor guarda una vez cuándo y con qué versión del texto se informó. Es informar, no
 *    pedir: nadie da ni retira un permiso aquí (C-CAMILA-SOPORTE-SIN-PERMISO, 26 dic 2026).
 *  - Android (`android`, Divoox Driver; C-CAMILA-ANDROID-SIN-PERMISO, 26 dic 2026): igual que la web, la
 *    línea junto a «Enviar», sin el botón de pedir una persona. La marca viaja con CADA mensaje: el que llega sin ella (una app vieja, algo de
 *    antes) sigue la regla del permiso.
 *  - iPhone (`ios`): permiso EXPLÍCITO, exactamente como siempre (Apple 5.1.2(i)). Los papeles del
 *    conductor («Cómo revisamos tus documentos») NO pasan por aquí: siguen con su pantalla en todas.
 *
 * Camila no se presenta como asistente virtual (C-CAMILA-SIN-AVISO): la línea habla de privacidad y de
 * cómo se procesa el mensaje, nunca de «soy una IA».
 */
export type PlataformaIa = 'ios' | 'android' | 'web';

/** La plataforma (todo lo que no es iPhone ni Android cuenta como web). */
export const plataformaIa = (os: string): PlataformaIa =>
  os === 'ios' ? 'ios' : os === 'android' ? 'android' : 'web';

export type ModoPermisoIa = 'explicito' | 'linea';

/** iPhone, permiso explícito; la web y Android, la línea informativa. */
export const modoPermisoIa = (p: PlataformaIa): ModoPermisoIa =>
  p === 'ios' ? 'explicito' : 'linea';

/**
 * La versión del texto de la línea. Cambiar una palabra de `LINEA_IA` exige subir esta fecha: queda
 * guardada con la persona como prueba de qué se le dijo.
 */
export const VERSION_LINEA_IA = 'linea-2026-12-26b';
/** Las de antes (solo la web): valen para lo que ya se envió con ellas. */
export const VERSIONES_LINEA_IA_ANTERIORES = ['linea-2026-12-26', 'linea-2026-12-10'] as const;

/** La marca que viaja con el mensaje para que el servidor registre que se informó. */
export const marcaLineaIa = (p: 'web' | 'android') => `${VERSION_LINEA_IA}/${p}`;
/**
 * La misma, cuando además tenía arriba el aviso de `AVISO_DEL_NO`. Es lo único que el servidor acepta como
 * primer envío de quien había dicho «no» en la app.
 */
export const marcaConAviso = (p: 'web' | 'android') => `${marcaLineaIa(p)}/aviso`;
export const esMarcaConAviso = (s: unknown) => typeof s === 'string' && s.endsWith('/aviso');

/** La web y Android; una marca de iPhone no vale (allí el permiso es explícito). */
export const PATRON_MARCA_LINEA_IA = /^linea-\d{4}-\d{2}-\d{2}[a-z]?\/(web|android)(\/aviso)?$/;
export const esMarcaLineaIa = (s: unknown): s is string =>
  typeof s === 'string' && PATRON_MARCA_LINEA_IA.test(s);

/**
 * La línea junto a la casilla del chat de ayuda (la web y Driver en Android). Texto exacto de Gerencia
 * (26 dic 2026): dice el proveedor externo, qué recibe y que puede guardarlo fuera; no nombra un país ni un
 * proveedor, ni promete por él qué hace con lo que recibe (C-IA-SIN-PAIS-NI-PROVEEDOR). La tecnología la explica la política, a un toque.
 */
const LINEA_IA = {
  es: {
    linea:
      'Al enviar, un proveedor externo procesa automáticamente tus mensajes, capturas y datos de tu cuenta, como nombre, ciudad y saldo, para responderte. Puede guardarlos fuera de tu país y usarlos para mejorar su servicio, según sus condiciones.',
    privacidad: 'Privacidad',
    prefieroPersona: 'Prefiero que me atienda una persona',
    /** Lo que manda ese botón (solo la web): un mensaje normal que abre su caso para el equipo. */
    pidePersona: 'Quiero hablar con una persona',
  },
  en: {
    linea:
      'When you send, an outside provider automatically processes your messages, screenshots, and account details, like your name, city, and balance, to answer you. It may store them outside your country and use them to improve its service, under its own terms.',
    privacidad: 'Privacy',
    prefieroPersona: 'I’d rather talk to a person',
    pidePersona: 'I want to talk to a person',
  },
} as const;
export const textosLineaIa = (idioma: Idioma) => (idioma === 'en' ? LINEA_IA.en : LINEA_IA.es);

/**
 * C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026, decidido por Richard): lo que ve arriba del chat de Driver, hasta su
 * primer envío, solo quien antes había dicho «no». Informa; no hay nada que tocar. Las frases que propone las
 * reconoce `pideSinIa` antes de cualquier llamada al proveedor: si cambian aquí, cambian allá.
 */
export const AVISO_DEL_NO = {
  es: 'Antes elegiste que te atendiera una persona. Ahora te contestamos enseguida por aquí, como explica la línea de abajo. Si prefieres que no, escríbenos: “No usen mis datos”.',
  en: 'You chose before to have a person help you. Now we answer you right away here, as the line below explains. If you’d rather not, write to us: ‘Don’t use my data.’',
} as const;

export const enlacePrivacidad = (idioma: Idioma) =>
  idioma === 'en' ? 'https://divoox.com/privacy' : 'https://divoox.com/es/privacy';
