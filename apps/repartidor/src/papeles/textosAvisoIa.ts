import type { Idioma } from '@tumbite/compartido';

/**
 * C-AVISO-IA-UNICO (21 nov 2026, dictamen duodécimo del auditor de tiendas). El texto exacto de la
 * pantalla única del aviso de IA en el iPhone (fotos de verificación y chat de ayuda), en español y en inglés.
 * En Android cambian dos textos: `SOLO_LAS_FOTOS`, abajo.
 * Cambiar una palabra exige un dictamen nuevo y subir VERSION_AVISO_IA en el servidor
 * (apps/servidor/src/avisoIaVersion.ts). C-AVISO-IA-ROBOT (1 dic 2026, dictamen del 30 nov): dice que,
 * si todo cuadra, una revisión automática puede aprobar sin una persona; nunca rechaza una máquina.
 */
export const TEXTOS_AVISO_IA = {
  es: {
    // C-AVISO-IA-AMIGABLE (12 dic 2026, orden de Richard por Gerencia): la pantalla del paso es corta y
    // amable; el texto completo (`texto`, sin cambiar una palabra) se abre con «Leer más».
    titulo: 'Verificamos tus documentos en segundos',
    subtitulo: 'Revisamos tus fotos al momento para que empieces a ganar antes.',
    puntos: [
      'Tu documento, tu licencia y tu seguro',
      'Una foto de tu cara',
      'Si todo cuadra, te aprobamos al momento; si no, lo revisa una persona',
    ],
    // Palabras exactas del dictamen del 12 dic 2026 (auditor de tiendas): qué se comparte, con quién y
    // dónde puede guardarse, sin tener que abrir «Leer más».
    casillaCorta:
      'Acepto que un servicio de inteligencia artificial de un proveedor externo reciba y revise las fotos de mis documentos y de mi cara, y mis mensajes de ayuda, y que pueda guardarlos fuera de mi país, incluida China.',
    // Lo que se ve junto a la casilla (pedido de Richard, 12 dic 2026): el arranque de `casillaCorta`,
    // palabra por palabra, hasta «las fotos». El resto se lee con «Leer más».
    casillaVisible:
      'Acepto que un servicio de inteligencia artificial de un proveedor externo reciba y revise las fotos…',
    leerMas: 'Leer más',
    entendido: 'Entendido',
    acepto: 'Acepto',
    volver: 'Volver',
    siguiente: 'Siguiente',
    personaCorta: 'Prefiero que lo revise una persona',
    tituloDetalle: 'Cómo revisamos tus documentos',
    texto:
      'Para verificar tu documento de identidad, licencia, seguro y la foto de tu cara, y para contestarte en el chat de ayuda, usamos un servicio automático de inteligencia artificial de un proveedor externo. Recibe tus fotos y tus mensajes, y puede tratarlos y guardarlos fuera de tu país, incluida China. Si todo cuadra, una revisión automática puede aprobar tu verificación sin una persona. Nunca te rechaza una máquina: si algo no cuadra, lo revisa una persona de nuestro equipo. Puedes cambiar esto cuando quieras en tu perfil. Más información en nuestra política de privacidad.',
    politica: 'Ver la política de privacidad',
    falta: 'Marca la casilla para continuar.',
  },
  en: {
    titulo: 'We verify your documents in seconds',
    subtitulo: 'We check your photos right away so you can start earning sooner.',
    puntos: [
      'Your ID, license and insurance',
      'A photo of your face',
      'If everything matches, you’re approved right away; if not, a person reviews it',
    ],
    casillaCorta:
      'I agree that an artificial intelligence service from an outside provider receives and reviews photos of my documents and my face, and my help messages, and may store them outside my country, including in China.',
    casillaVisible:
      'I agree that an artificial intelligence service from an outside provider receives and reviews photos…',
    leerMas: 'Read more',
    entendido: 'Got it',
    acepto: 'I agree',
    volver: 'Back',
    siguiente: 'Next',
    personaCorta: 'I’d rather have a person review it',
    tituloDetalle: 'How we check your documents',
    texto:
      'To verify your ID, license, insurance and a photo of your face, and to answer you in the help chat, we use an automated artificial intelligence service from an outside provider. It receives your photos and your messages, and may process and store them outside your country, including in China. If everything matches, an automated check can approve your verification without a person. A machine never rejects you: if something doesn’t match, a person on our team reviews it. You can change this anytime in your profile. More in our privacy policy.',
    politica: 'See the privacy policy',
    falta: 'Check the box to continue.',
  },
} as const;

/**
 * C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026): en Android el aviso es solo de las fotos. Es el mismo texto sin
 * «mis mensajes de ayuda» y sin el país (C-IA-SIN-PAIS-NI-PROVEEDOR), y dice, como la política, que el proveedor
 * puede usar las fotos para mejorar su servicio, según sus condiciones. Lo demás no cambia una palabra. Su versión es `VERSION_AVISO_IA_FOTOS`. El iPhone sigue con el de arriba.
 */
const SOLO_LAS_FOTOS = {
  es: {
    casillaCorta:
      'Acepto que un servicio de inteligencia artificial de un proveedor externo reciba y revise las fotos de mis documentos y de mi cara, y que pueda guardarlas fuera de mi país y usarlas para mejorar su servicio, según sus condiciones.',
    texto:
      'Para verificar tu documento de identidad, licencia, seguro y la foto de tu cara, usamos un servicio automático de inteligencia artificial de un proveedor externo. Recibe tus fotos, y puede tratarlas y guardarlas fuera de tu país y usarlas para mejorar su servicio, según sus condiciones. Si todo cuadra, una revisión automática puede aprobar tu verificación sin una persona. Nunca te rechaza una máquina: si algo no cuadra, lo revisa una persona de nuestro equipo. Puedes cambiar esto cuando quieras en tu perfil. Más información en nuestra política de privacidad.',
  },
  en: {
    casillaCorta:
      'I agree that an artificial intelligence service from an outside provider receives and reviews photos of my documents and my face, and may store them outside my country and use them to improve its service, under its own terms.',
    texto:
      'To verify your ID, license, insurance and a photo of your face, we use an automated artificial intelligence service from an outside provider. It receives your photos, and may process and store them outside your country and use them to improve its service, under its own terms. If everything matches, an automated check can approve your verification without a person. A machine never rejects you: if something doesn’t match, a person on our team reviews it. You can change this anytime in your profile. More in our privacy policy.',
  },
} as const;

export type PlataformaAviso = 'ios' | 'android' | 'web';

export const textosAvisoIa = (idioma: Idioma, plataforma: PlataformaAviso) => {
  const todo = idioma === 'en' ? TEXTOS_AVISO_IA.en : TEXTOS_AVISO_IA.es;
  if (plataforma === 'ios') return todo;
  return { ...todo, ...(idioma === 'en' ? SOLO_LAS_FOTOS.en : SOLO_LAS_FOTOS.es) };
};

/** La plataforma que se le dice al servidor (todo lo que no es iPhone ni Android cuenta como web). */
export const plataformaAviso = (os: string): PlataformaAviso =>
  os === 'ios' ? 'ios' : os === 'android' ? 'android' : 'web';

/**
 * C-AVISO-IA-AMIGABLE (12 dic 2026, orden de Richard por Gerencia): decir que no es posible en las
 * tres plataformas, sin castigo (sus fotos las revisa una persona). Ya no hay diferencia entre
 * iPhone, Android y la web.
 */
export const avisoConAlternativa = (p: PlataformaAviso) => ['ios', 'android', 'web'].includes(p);

export const politicaDePrivacidad = (idioma: Idioma) =>
  idioma === 'en' ? 'https://divoox.com/privacy' : 'https://divoox.com/es/privacy';

/** Se muestra mientras el servidor lo diga (un servidor viejo no manda el dato: no se muestra). */
export const hayQueMostrarAvisoIa = (v: { avisoIaPendiente?: boolean } | null | undefined) =>
  v?.avisoIaPendiente === true;
