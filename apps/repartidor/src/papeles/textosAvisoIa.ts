import type { Idioma } from '@tumbite/compartido';

/**
 * C-AVISO-IA-UNICO (21 nov 2026, dictamen duodécimo del auditor de tiendas). El texto exacto de la
 * pantalla única del aviso de IA (fotos de verificación y chat de ayuda), en español y en inglés.
 * Cambiar una palabra exige un dictamen nuevo y subir VERSION_AVISO_IA en el servidor
 * (apps/servidor/src/avisoIaVersion.ts). C-AVISO-IA-ROBOT (1 dic 2026, dictamen del 30 nov): dice que,
 * si todo cuadra, una revisión automática puede aprobar sin una persona; nunca rechaza una máquina.
 */
export const TEXTOS_AVISO_IA = {
  es: {
    titulo: 'Cómo revisamos tus documentos',
    texto:
      'Para verificar tu documento de identidad, licencia, seguro y la foto de tu cara, y para contestarte en el chat de ayuda, usamos un servicio automático de inteligencia artificial de un proveedor externo. Recibe tus fotos y tus mensajes, y puede tratarlos y guardarlos fuera de tu país, incluida China. Si todo cuadra, una revisión automática puede aprobar tu verificación sin una persona. Nunca te rechaza una máquina: si algo no cuadra, lo revisa una persona de nuestro equipo. Puedes cambiar esto cuando quieras en tu perfil. Más información en nuestra política de privacidad.',
    politica: 'Ver la política de privacidad',
    casilla:
      'Doy mi permiso para que mis fotos de documentos y mis mensajes de ayuda se revisen con inteligencia artificial, como se explica arriba.',
    boton: 'Aceptar y continuar',
    alternativa: 'Prefiero revisión solo por una persona',
    falta: 'Marca la casilla para continuar.',
  },
  en: {
    titulo: 'How we check your documents',
    texto:
      'To verify your ID, license, insurance and a photo of your face, and to answer you in the help chat, we use an automated artificial intelligence service from an outside provider. It receives your photos and your messages, and may process and store them outside your country, including in China. If everything matches, an automated check can approve your verification without a person. A machine never rejects you: if something doesn’t match, a person on our team reviews it. You can change this anytime in your profile. More in our privacy policy.',
    politica: 'See the privacy policy',
    casilla:
      'I give my permission for my document photos and help messages to be reviewed with artificial intelligence, as explained above.',
    boton: 'Accept and continue',
    alternativa: 'I prefer review by a person only',
    falta: 'Check the box to continue.',
  },
} as const;

export const textosAvisoIa = (idioma: Idioma) =>
  idioma === 'en' ? TEXTOS_AVISO_IA.en : TEXTOS_AVISO_IA.es;

export type PlataformaAviso = 'ios' | 'android' | 'web';

/** La plataforma que se le dice al servidor (todo lo que no es iPhone ni Android cuenta como web). */
export const plataformaAviso = (os: string): PlataformaAviso =>
  os === 'ios' ? 'ios' : os === 'android' ? 'android' : 'web';

/**
 * La ÚNICA diferencia entre plataformas (excepción escrita en CANDADOS.md): en iPhone la pantalla
 * ofrece seguir sin la IA (Apple 5.1.1(iv)); en Android y en la web es obligatoria (Google no exige
 * alternativa y Gerencia lo ordenó así).
 */
export const avisoConAlternativa = (p: PlataformaAviso) => p === 'ios';

export const politicaDePrivacidad = (idioma: Idioma) =>
  idioma === 'en' ? 'https://divoox.com/privacy' : 'https://divoox.com/es/privacy';

/** Se muestra mientras el servidor lo diga (un servidor viejo no manda el dato: no se muestra). */
export const hayQueMostrarAvisoIa = (v: { avisoIaPendiente?: boolean } | null | undefined) =>
  v?.avisoIaPendiente === true;
