import type { Idioma } from './idiomas';

/**
 * C-CAMILA-CHAT (17 nov 2026) — todos los países, primero El Vigía y Tucaní.
 *
 * Lo que comparten el chat de soporte de la web (la burbuja de divoox.com), el de Divoox Driver y el
 * buzón del superadmin: cómo se llama cada autor y la ficha anónima del navegador. Una sola pieza
 * para las tres pantallas.
 */
export type AutorCamila = 'persona' | 'camila' | 'equipo';
export type MensajeCamila = {
  id: string;
  autor: AutorCamila;
  texto: string;
  creado_en: string;
  /** C-CAMILA-REPORTAR: la persona ya reportó esta respuesta de Camila. */
  reportado?: boolean;
  /** C-CAMILA-REPORTE-CONVERSADO: la captura que viajó con este mensaje (su id), si la trae. */
  adjunto?: string | null;
};
export type HiloCamila = {
  /** Quedaron de la versión anterior del chat (la captura ya no se pide aparte): siempre falsos. */
  pideCaptura?: boolean;
  capturaPuesta?: boolean;
  /** C-CAMILA-REPORTE-CONVERSADO: la captura que quedó en el borrador sin enviarse (su id). */
  adjuntoPendiente?: string | null;
  verificada: boolean;
  equipoAtendiendo: boolean;
  /** C-PERMISO-IA-CHAT: null = todavía no contestó; true = dio su permiso; false = dijo que no. */
  permisoIa?: boolean | null;
  /** C-CAMILA-SOPORTE-SIN-PERMISO: pidió con sus palabras que no se usen sus datos con IA: Camila no le contesta y nada va al proveedor. */
  soloPersonas?: boolean;
  /** C-CAMILA-ANDROID-SIN-PERMISO: había dicho «no» en la app y todavía no envió nada con el aviso a la vista. */
  avisoDelNo?: boolean;
  mensajes: MensajeCamila[];
};
export type RespuestaCamila = HiloCamila & { respuesta: string | null };

/**
 * C-CAMILA-ENLACE-GUIA (18 nov 2026, Richard) — todos los países. Toda respuesta de Camila que sale
 * de una guía de Docs termina con el enlace a esa guía. En el texto viaja como una línea
 * «Ver la guía con capturas → https://…»; el chat de la web y el de Divoox Driver la pintan como un
 * enlace que se toca (solo la etiqueta, nunca la dirección larga) y el correo como su botón.
 */
export const ETIQUETA_GUIA = {
  es: 'Ver la guía con capturas →',
  en: 'See the guide with screenshots →',
} as const;
/**
 * C-DOCS-VIDEO (19 nov 2026) — todos los países. Cuando la guía tiene video, debajo de su enlace va
 * otra línea igual de tocable: «Ver el video → https://…#video», que abre la guía en el video.
 */
export const ETIQUETA_VIDEO = {
  es: 'Ver el video →',
  en: 'Watch the video →',
} as const;
const LINEA_GUIA =
  /^(Ver la guía con capturas →|See the guide with screenshots →) (https:\/\/divoox\.com\/(?:es\/)?docs\/[a-z0-9/-]+)$/;
const LINEA_VIDEO =
  /^(Ver el video →|Watch the video →) (https:\/\/divoox\.com\/(?:es\/)?docs\/[a-z0-9/-]+#video|https:\/\/www\.youtube\.com\/shorts\/[A-Za-z0-9_-]{11})$/;
/**
 * C-CAMILA-REDES-VIDEOS (30 nov 2026): las redes de Divoox también van como renglón tocable
 * («YouTube → https://www.youtube.com/@divooxapp»): solo los cuatro dominios oficiales.
 */
/** La sección pública «Marketing y tutoriales», también como renglón tocable. */
export const ETIQUETA_MARKETING = {
  es: 'Ver todos los videos y tutoriales →',
  en: 'See all videos and tutorials →',
} as const;
const LINEA_SECCION =
  /^(Ver todos los videos y tutoriales →|See all videos and tutorials →) (https:\/\/divoox\.com\/(?:es\/)?docs\/marketing)$/;
const LINEA_RED =
  /^(Facebook →|Instagram →|TikTok →|YouTube →) (https:\/\/www\.(?:facebook|instagram|tiktok|youtube)\.com\/[A-Za-z0-9@._/-]+)$/;
/** El renglón tocable: el enlace a una guía de Docs, a un video o a una red de Divoox. */
export type TipoEnlaceChat = 'guia' | 'video' | 'red' | 'seccion';
export type TrozoMensaje =
  { texto: string } | { etiqueta: string; url: string; tipo: TipoEnlaceChat };
/** Parte el texto de un mensaje en párrafos de texto y enlaces a guías, en su orden. */
export function trozosDeMensaje(texto: string): TrozoMensaje[] {
  const trozos: TrozoMensaje[] = [];
  let parrafo: string[] = [];
  const cerrar = () => {
    const t = parrafo.join('\n').trim();
    if (t) trozos.push({ texto: t });
    parrafo = [];
  };
  for (const linea of texto.split('\n')) {
    const l = linea.trim();
    const guia = LINEA_GUIA.exec(l);
    const video = guia ? null : LINEA_VIDEO.exec(l);
    const red = guia || video ? null : LINEA_RED.exec(l);
    const seccion = guia || video || red ? null : LINEA_SECCION.exec(l);
    const m = guia ?? video ?? red ?? seccion;
    if (m?.[1] && m[2]) {
      cerrar();
      // C-CAMILA-REDES-VIDEOS: cada renglón dice qué es (el chat le pone su propia marca).
      trozos.push({
        etiqueta: m[1],
        url: m[2],
        tipo: guia ? 'guia' : video ? 'video' : red ? 'red' : 'seccion',
      });
    } else parrafo.push(linea);
  }
  cerrar();
  return trozos;
}

const CHAT_ES = {
  burbuja: 'Habla con nuestro equipo de soporte',
  titulo: 'Soporte de Divoox',
  camila: 'Camila Campos, del equipo de soporte de Divoox',
  // En cada mensaje va solo el nombre: quién es ya lo dice el encabezado (no se repite).
  camilaCorto: 'Camila',
  equipo: 'Equipo de soporte de Divoox',
  tu: 'Tú',
  // Un solo saludo, corto, y solo cuando la conversación está vacía.
  saludo: 'Hola. ¿En qué te ayudo?',
  escribe: 'Escribe tu mensaje…',
  enviar: 'Enviar',
  enviando: 'Enviando…',
  /** El mensaje ya llegó y Camila «escribe»: el botón lo dice en vez de quedarse mudo. */
  unMomento: 'Un momento…',
  escribiendo: 'Camila está escribiendo',
  equipoAtiende: 'Una persona del equipo te va a responder aquí.',
  cerrar: 'Cerrar',
  unir: '¿Ya tienes cuenta? Une este chat a tu correo',
  unirAyuda:
    'Te mandamos un código de seis números a tu correo. Así seguimos la misma conversación en la web, en la app y por correo.',
  correo: 'Tu correo',
  mandarCodigo: 'Mandar el código',
  codigo: 'Código de seis números',
  confirmar: 'Unir el chat',
  codigoEnviado: (c: string) => `Te mandamos el código a ${c}. Vale por 15 minutos.`,
  unido: 'Listo: este chat quedó unido a tu correo.',
  otroCorreo: 'Usar otro correo',
  ahoraNo: 'Ahora no',
  prefieresCorreo: '¿Prefieres escribirnos un correo?',
  formulario: 'Usa el formulario de contacto',
  sinRed: 'No pudimos conectar. Revisa tu internet e inténtalo otra vez.',
  reintentar: 'Reintentar',
  cargando: 'Cargando la conversación…',
  reportar: 'Reportar respuesta',
  reportada: 'Respuesta reportada. El equipo la va a revisar.',
  // C-CAMILA-REPORTE-CONVERSADO: adjuntar una captura la deja en el borrador del mensaje (miniatura
  // con su equis) y se envía junto con lo que la persona escriba.
  capturaTitulo: 'Adjunta tu captura de pantalla',
  capturaAviso: 'Antes de adjuntarla, tapa cualquier contraseña o número de tarjeta.',
  // C-QUIEN-LO-VE (décimo dictamen del auditor): con el permiso de IA dado, también la lee la asistente.
  // Solo donde se pide ese permiso (Driver para iPhone).
  capturaPrivada:
    'Solo la ve el equipo de Divoox y, si diste tu permiso de IA, también nuestra asistente. Se borra a los 90 días.',
  // C-CAMILA-ANDROID-SIN-PERMISO: Driver para Android, donde no hay permiso; dice lo mismo que la línea.
  // La web no pinta ninguno de los tres: lo dice la política.
  capturaPrivadaLinea:
    'La ve el equipo de Divoox y la procesa un proveedor externo para responderte. En Divoox se borra a los 90 días.',
  // La misma, para quien pidió que no se usen sus datos con IA: nada suyo va al proveedor.
  capturaPrivadaEquipo: 'La ve el equipo de Divoox. En Divoox se borra a los 90 días.',
  subirArchivos: 'Subir desde archivos',
  tomarFoto: 'Tomar foto',
  adjuntar: 'Adjuntar captura',
  cancelarCaptura: 'Cancelar',
  capturaLista: 'Captura lista. Se envía con tu mensaje.',
  quitarCaptura: 'Quitar la captura',
  capturaAlt: 'Captura de pantalla',
  escribeConCaptura: 'Escribe qué pasó y toca Enviar',
  subiendo: 'Subiendo la captura…',
  capturaGrande: 'La captura pesa demasiado. El máximo es 10 MB.',
  capturaTipo: 'Manda una imagen JPG, PNG, WebP o HEIC.',
  reintentarCaptura: 'Volver a intentar',
};
const CHAT_EN: typeof CHAT_ES = {
  burbuja: 'Talk to our support team',
  titulo: 'Divoox Support',
  camila: 'Camila Campos, Divoox Support Team',
  camilaCorto: 'Camila',
  equipo: 'Divoox Support Team',
  tu: 'You',
  saludo: 'Hi. How can I help?',
  escribe: 'Write your message…',
  enviar: 'Send',
  enviando: 'Sending…',
  unMomento: 'One moment…',
  escribiendo: 'Camila is typing',
  equipoAtiende: 'A person on our team will reply to you here.',
  cerrar: 'Close',
  unir: 'Already have an account? Link this chat to your email',
  unirAyuda:
    'We’ll email you a six-digit code. That way we keep the same conversation on the web, in the app and by email.',
  correo: 'Your email',
  mandarCodigo: 'Send the code',
  codigo: 'Six-digit code',
  confirmar: 'Link the chat',
  codigoEnviado: (c: string) => `We sent the code to ${c}. It’s valid for 15 minutes.`,
  unido: 'Done: this chat is now linked to your email.',
  otroCorreo: 'Use another email',
  ahoraNo: 'Not now',
  prefieresCorreo: 'Would you rather send us an email?',
  formulario: 'Use the contact form',
  sinRed: 'We couldn’t connect. Check your internet and try again.',
  reintentar: 'Try again',
  cargando: 'Loading the conversation…',
  reportar: 'Report reply',
  reportada: 'Reply reported. Our team will review it.',
  capturaTitulo: 'Attach your screenshot',
  capturaAviso: 'Before attaching it, cover any password or card number.',
  capturaPrivada:
    'Only the Divoox team sees it and, if you gave your AI permission, our assistant too. It’s deleted after 90 days.',
  capturaPrivadaLinea:
    'The Divoox team sees it, and an outside provider processes it to answer you. Divoox deletes it after 90 days.',
  capturaPrivadaEquipo: 'The Divoox team sees it. Divoox deletes it after 90 days.',
  subirArchivos: 'Upload from files',
  tomarFoto: 'Take photo',
  adjuntar: 'Attach screenshot',
  cancelarCaptura: 'Cancel',
  capturaLista: 'Screenshot ready. It’s sent with your message.',
  quitarCaptura: 'Remove the screenshot',
  capturaAlt: 'Screenshot',
  escribeConCaptura: 'Write what happened and tap Send',
  subiendo: 'Uploading the screenshot…',
  capturaGrande: 'The screenshot is too large. The maximum is 10 MB.',
  capturaTipo: 'Send a JPG, PNG, WebP or HEIC image.',
  reintentarCaptura: 'Try again',
};
export const TEXTOS_CHAT_SOPORTE = { es: CHAT_ES, en: CHAT_EN };

/** El nombre que va encima de cada mensaje, en el idioma de la pantalla. */
export function nombreAutorCamila(autor: AutorCamila, idioma: Idioma): string {
  const t = idioma === 'en' ? TEXTOS_CHAT_SOPORTE.en : TEXTOS_CHAT_SOPORTE.es;
  return autor === 'camila' ? t.camilaCorto : autor === 'equipo' ? t.equipo : t.tu;
}

/**
 * C-CAMILA-TONO (18 nov 2026, Richard): Camila no contesta al instante, como una máquina. Entre que
 * llega la respuesta y se muestra, el chat enseña «Camila está escribiendo» con tres puntitos, de 2
 * a 4 segundos según el largo de lo que va a decir.
 */
let espera = (texto: string) => Math.min(4000, Math.max(2000, 2000 + texto.length * 8));
export const esperaDeEscrituraMs = (texto: string) => espera(texto);
/** Pruebas: sin espera (null vuelve a la de verdad). */
export function usarEsperaDeEscritura(f: ((texto: string) => number) | null) {
  espera = f ?? ((texto: string) => Math.min(4000, Math.max(2000, 2000 + texto.length * 8)));
}
/** Lo que falta esperar para que la respuesta salga con su ritmo, contando lo que ya tardó el servidor. */
export const pausaDeEscritura = (texto: string | null, desdeMs: number, ahoraMs: number) =>
  new Promise<void>((listo) =>
    setTimeout(listo, texto ? Math.max(0, esperaDeEscrituraMs(texto) - (ahoraMs - desdeMs)) : 0),
  );

/**
 * Se llama al mandar el mensaje; devuelve la función que, con la respuesta ya en la mano, espera lo
 * que falte para que salga con su ritmo.
 */
export function cronometroDeEscritura() {
  const inicio = Date.now();
  return (texto: string | null) => pausaDeEscritura(texto, inicio, Date.now());
}

/** La ficha anónima del navegador (cabecera x-camila-visita): 32 a 80 letras, números, - o _. */
export const PATRON_VISITA_CAMILA = /^[A-Za-z0-9_-]{32,80}$/;
export const esVisitaCamila = (s: unknown): s is string =>
  typeof s === 'string' && PATRON_VISITA_CAMILA.test(s);

const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Una ficha nueva: 43 caracteres al azar (256 bits). */
export function nuevaVisitaCamila(
  azar: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n)),
): string {
  return [...azar(43)].map((b) => BASE64URL.charAt(b % 64)).join('');
}

export const LLAVE_VISITA_CAMILA = 'divoox.camila.visita';

/**
 * La ficha guardada en este navegador, o una nueva (que se guarda). Si el navegador no deja guardar
 * (ventana privada, almacenamiento bloqueado), igual devuelve una ficha válida para esta visita.
 */
export function visitaCamila(
  almacen: {
    getItem: (k: string) => string | null;
    setItem: (k: string, v: string) => void;
  } | null,
): string {
  try {
    const guardada = almacen?.getItem(LLAVE_VISITA_CAMILA);
    if (esVisitaCamila(guardada)) return guardada;
  } catch {
    /* sin almacenamiento: se usa una ficha de esta visita */
  }
  const nueva = nuevaVisitaCamila();
  try {
    almacen?.setItem(LLAVE_VISITA_CAMILA, nueva);
  } catch {
    /* sin almacenamiento: la conversación vive mientras dure la página */
  }
  return nueva;
}

/** C-CAMILA-FALLOS: la captura de un reporte de fallo, como la recibe el servidor. */
export const CAPTURA_MAX_BYTES = 10 * 1024 * 1024;
/** Un mensaje que es solo una captura (sin texto) lleva esta marca: el chat muestra la imagen. */
export const esMarcaDeCaptura = (texto: string) =>
  texto === '[Captura enviada]' || texto === '[Screenshot sent]';

export const TIPOS_CAPTURA = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

/** Revisa la captura antes de subirla. Devuelve el motivo para no subirla, o null si sirve. */
export function problemaDeCaptura(
  archivo: { size: number; type: string },
  idioma: Idioma,
): string | null {
  const t = idioma === 'en' ? TEXTOS_CHAT_SOPORTE.en : TEXTOS_CHAT_SOPORTE.es;
  if (archivo.size > CAPTURA_MAX_BYTES) return t.capturaGrande;
  // Sin tipo (el iPhone a veces lo deja vacío) se deja pasar: el servidor revisa los bytes.
  if (archivo.type && !TIPOS_CAPTURA.includes(archivo.type.toLowerCase())) return t.capturaTipo;
  return null;
}

/**
 * C-PERMISO-IA-CHAT (21 nov 2026, decisión delegada por Richard; Apple 5.1.2(i)) — todos los países.
 * El permiso explícito que el chat de ayuda pide UNA vez, antes del primer mensaje: para responder más
 * rápido, lo que la persona escribe y las capturas que adjunta se procesan con un servicio de
 * inteligencia artificial de un proveedor. Puede decir que no (la atiende una persona) y cambiarlo
 * después en Ajustes. El servidor lo hace cumplir. Este aviso y la política de privacidad son los
 * únicos textos que nombran la IA: Camila conserva su nombre y su trato en la conversación.
 */
/**
 * C-PERMISO-DEL-TEXTO-DE-HOY (10 dic 2026) — todos los países. La versión de este texto. Un «sí» dado
 * a un texto anterior (no decía que el proveedor puede guardar los mensajes en China) no vale.
 * - 2026-11-21: el permiso explícito.
 * - 2026-12-10: dice que el proveedor puede guardarlo fuera del país, incluida China.
 */
export const VERSION_PERMISO_IA_CHAT = '2026-12-10';
/** La que se guarda si la app no dice qué texto mostró (las ya publicadas). */
export const VERSION_PERMISO_IA_CHAT_ANTERIOR = '2026-11-21';

const PERMISO_IA_CHAT = {
  es: {
    titulo: 'Antes de escribirnos: tu permiso',
    texto:
      'Para responderte más rápido, lo que escribas aquí y las capturas que adjuntes se procesan con un servicio de inteligencia artificial de un proveedor externo, por encargo nuestro y para atenderte. Ese proveedor puede guardarlo fuera de tu país, incluida China. Puedes decir que no.',
    si: 'Sí, doy mi permiso',
    no: 'No, que me atienda una persona',
    nota: 'Si eliges que no, nada de lo que escribas en este chat se envía a ese servicio: tu mensaje llega a nuestro equipo y una persona te responde aquí mismo. Puedes cambiarlo cuando quieras en Ajustes.',
    error: 'No se pudo guardar tu respuesta. Revisa tu conexión e inténtalo otra vez.',
    ajuste: 'Ayuda con inteligencia artificial',
    ajusteAyuda:
      'Con tu permiso, lo que escribes en el chat de ayuda y las capturas que adjuntas se procesan con un servicio de inteligencia artificial de un proveedor externo, que puede guardarlo fuera de tu país, incluida China, para responderte más rápido. Sin tu permiso, te atiende una persona de nuestro equipo.',
    permitido: 'Permitido',
    noPermitido: 'No permitido',
    sinContestar: 'Todavía no has contestado',
    permitir: 'Dar mi permiso',
    retirar: 'Retirar mi permiso',
  },
  en: {
    titulo: 'Before you write to us: your permission',
    texto:
      'To answer you faster, what you write here and the screenshots you attach are processed with an artificial intelligence service from an outside provider, on our behalf, to help you. That provider may store it outside your country, including in China. You can say no.',
    si: 'Yes, I give my permission',
    no: 'No, have a person help me',
    nota: 'If you choose no, nothing you write in this chat is sent to that service: your message goes to our team and a person replies right here. You can change this anytime in Settings.',
    error: 'Couldn’t save your answer. Check your connection and try again.',
    ajuste: 'Help with artificial intelligence',
    ajusteAyuda:
      'With your permission, what you write in the help chat and the screenshots you attach are processed with an artificial intelligence service from an outside provider, which may store it outside your country, including in China, to answer you faster. Without your permission, a person on our team helps you.',
    permitido: 'Allowed',
    noPermitido: 'Not allowed',
    sinContestar: 'You haven’t answered yet',
    permitir: 'Give my permission',
    retirar: 'Withdraw my permission',
  },
} as const;
export const textosPermisoIaChat = (idioma: Idioma) =>
  idioma === 'en' ? PERMISO_IA_CHAT.en : PERMISO_IA_CHAT.es;
/** El chat pide el permiso mientras la persona no haya contestado (ni sí ni no). */
export const faltaPermisoIaChat = (hilo: { permisoIa?: boolean | null } | null | undefined) =>
  hilo != null && hilo.permisoIa == null;
