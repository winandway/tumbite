import { grupoCamila, InteligenciaCamila, type MotorCamila } from './InteligenciaCamila';
import { MarcaVerificado } from './MarcaVerificado';
import { ControlesAvisos } from './avisosEnVivo';
import { useCallback, useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { ArchivoSoporte, type MedioSoporte } from './ArchivoSoporte';
import { AyudaAqui } from './AyudaAqui';
import { Insignia } from './diseno/Insignia';
import { FallosReportados, PreguntasDiagnostico } from './SuperCamilaFallos';
import { BusquedasDocs } from './SuperDocsBusquedas';
import { ProblemasRepetidos } from './SuperCamilaProblemas';
import { AuditorCamila } from './SuperCamilaAuditor';
import { api, pedir } from './api';
import { palabra } from './diseno/palabras';

/**
 * C-CAMILA-BUZON (17 nov 2026) — todos los países, primero El Vigía y Tucaní. El buzón de Camila
 * Campos, la asistente de soporte de Divoox, en el superadmin: los casos que Camila le pasó al
 * equipo, las conversaciones que una persona del equipo está atendiendo, el gasto de IA del día, la
 * conversación completa (responder en el mismo hilo, devolvérsela a Camila, cerrar el caso), la lista
 * semanal de aprendizaje (el equipo aprueba lo que Camila puede responder) y los ajustes. Los topes viven en el código del servidor: aquí no se pueden pasar.
 */
const T = {
  es: {
    titulo: 'Camila',
    ayuda:
      'Camila Campos es la asistente virtual del equipo de soporte. Responde a los conductores y a los líderes de equipo por la web, por la app Divoox Driver y por correo, en una sola conversación por persona. Lo que no puede resolver te llega aquí.',
    pestanas: {
      bandeja: 'Bandeja',
      conversacion: 'Conversación',
      problemas: 'Problemas repetidos',
      auditor: 'Auditor',
      aprendizaje: 'Aprendizaje',
      fallos: 'Fallos reportados',
      preguntas: 'Preguntas de diagnóstico',
      docs: 'Búsquedas en Docs',
      ajustes: 'Ajustes',
    },
    casos: 'Casos abiertos',
    sinCasos: 'No hay casos abiertos. Camila está resolviendo sola.',
    atendiendo: 'Atendiendo el equipo',
    sinAtendiendo: 'Nadie del equipo tiene una conversación tomada ahora.',
    gastoHoy: 'Gasto de IA de hoy',
    deTope: (g: string, t: string) => `${g} de ${t}`,
    llamadas: (n: number) => (n === 1 ? '1 consulta' : `${n} consultas`),
    regalos: (n: number) => (n === 1 ? '1 regalo de arranque' : `${n} regalos de arranque`),
    // C-SIN-CODIGOS-CRUDOS: cada motivo con el que el servidor abre un caso, dicho en palabras.
    motivo: {
      ayuda: 'Necesita ayuda',
      pide_persona: 'Pidió una persona',
      molesta: 'Está molesto',
      dinero: 'Reclamo de dinero: revisar el pago o el cobro',
      reporte: 'Camila prometió reportarlo al equipo',
      no_supo: 'Camila no supo responder',
      sin_permiso_ia: 'Sin permiso para la IA: lo atiende una persona',
      solo_personas: 'Pidió que no se usen sus datos con IA: lo atiende el equipo',
      respuesta_reportada: 'Reportó una respuesta de Camila',
      resuelto: 'Resuelto por el equipo',
      fallo_sigue: 'Un fallo sigue sin resolverse',
      regalo: 'Regalo de bienvenida: calificaba y no le llegó',
    } as Record<string, string>,
    abrir: 'Abrir la conversación',
    canal: {
      web: 'Web',
      app: 'App Driver',
      correo: 'Correo',
      sms: 'SMS',
      whatsapp: 'WhatsApp',
    } as Record<string, string>,
    hiloDeCorreo: (asunto: string) => `Hilo de correo: ${asunto}`,
    celularCuenta: 'Celular',
    porCorreo: 'Correo',
    hasta: (h: string) => `Tomada hasta ${h}`,
    conversaciones: 'Conversaciones',
    sinConversaciones: 'Nadie espera respuesta ahora.',
    esperandoSoporte: 'Esperando soporte',
    subioADivoox: 'El gerente no respondió',
    elige: 'Elige una conversación de la lista o de la bandeja.',
    mensajes: (n: number) => (n === 1 ? '1 mensaje' : `${n} mensajes`),
    autor: {
      persona: 'Persona',
      camila: 'Camila',
      equipo: 'Equipo',
    } as Record<string, string>,
    sinCuenta: 'Sin cuenta unida',
    tomadaPorEquipo: 'La tiene el equipo: Camila no contesta.',
    responder: 'Responder en el mismo hilo',
    responderAyuda:
      'Al responder tomas la conversación por 12 horas y Camila se calla. Sale por el último canal que usó la persona; si fue el correo, sale por correo en su mismo hilo, firmada con tu nombre.',
    enviar: 'Enviar respuesta',
    enviado: 'Respuesta enviada.',
    // C-CAMILA-NADIE-SIN-RESPUESTA: por dónde salió de verdad cada respuesta del equipo.
    salioPor: 'Salió por',
    via: {
      canal: 'su mismo canal',
      plantilla: 'WhatsApp, como aviso de Divoox',
      aviso: 'un aviso a su celular',
      correo: 'correo electrónico',
    } as Record<string, string>,
    soloCorreo: 'No le llegó por WhatsApp ni al celular: solo la verá si abre su correo.',
    noSalio: 'No salió por ningún lado. Solo la verá si vuelve a abrir el chat.',
    noEnviado:
      'Quedó en el hilo, pero no salió por el canal de la persona. La verá cuando vuelva a abrir el chat.',
    // C-WHATSAPP-ENTRANTE: la regla de Meta.
    fueraDeVentana:
      'Quedó en el hilo, pero por WhatsApp solo se puede responder dentro de las 24 horas desde su último mensaje. Escríbele por otro canal con «Enviar mensaje».',
    devolver: 'Devolver a Camila',
    soloPersonas: 'Pidió que no se usen sus datos con IA: siempre lo atiende el equipo.',
    quitarMarca: 'Quitar la marca de solo personas',
    quitarMarcaPregunta: (n: string) =>
      `${n} pidió que no se usen sus datos con IA. Si quitas la marca, se quita en todas las cuentas unidas por ese celular, se cierra el caso de su pedido y Camila vuelve a leer y a contestar lo que escriba. Hazlo solo si te lo pidió.`,
    quitarMarcaSi: 'Sí, quitar la marca',
    quitarMarcaNo: 'No, dejarla',
    estaPersona: 'esta persona',
    ponerMarca: 'Atender solo con personas',
    ponerMarcaPregunta: (n: string) =>
      `Desde ahora Camila no lee ni contesta lo que escriba ${n}, por ningún canal ni con otra cuenta suya: lo atiende siempre el equipo. Hazlo si pidió que no se usen sus datos con IA.`,
    ponerMarcaSi: 'Sí, solo personas',
    ponerMarcaNo: 'No, dejarlo como está',
    marcaPuesta: 'Listo: a esta persona la atiende siempre el equipo.',
    devuelta: 'Camila vuelve a responder esta conversación.',
    casosDe: 'Casos de esta persona',
    cerrarCaso: 'Cerrar el caso',
    cerrado: 'Caso cerrado.',
    estadoCaso: { abierto: 'Abierto', cerrado: 'Cerrado' } as Record<string, string>,
    aprendizajeAyuda:
      'Cada semana Camila junta lo que no supo responder. Corrige la pregunta y la respuesta en los dos idiomas y apruébala: desde ese momento Camila la usa. Lo que descartes no se usa nunca.',
    armar: 'Armar la lista ahora',
    armada: (n: number) =>
      n === 1 ? 'Se agregó 1 propuesta nueva.' : `Se agregaron ${n} propuestas nuevas.`,
    sinLista: (n: number) =>
      n === 1
        ? '1 pregunta sin respuesta todavía no está en la lista.'
        : `${n} preguntas sin respuesta todavía no están en la lista.`,
    propuestas: 'Para revisar esta semana',
    sinPropuestas: 'No hay propuestas para revisar.',
    veces: (n: number) => (n === 1 ? 'Se preguntó 1 vez' : `Se preguntó ${n} veces`),
    preguntaEs: 'Pregunta en español',
    preguntaEn: 'Pregunta en inglés',
    respuestaEs: 'Respuesta en español',
    respuestaEn: 'Respuesta en inglés',
    aprobar: 'Aprobar',
    descartar: 'Descartar',
    aprobada: 'Aprobada: Camila ya la usa.',
    descartada: 'Descartada.',
    faltaTexto: 'Llena las cuatro casillas: pregunta y respuesta, en español y en inglés.',
    aprobadas: 'Respuestas aprobadas',
    sinAprobadas: 'Todavía no hay respuestas aprobadas.',
    ajustesAyuda:
      'Lo que Camila puede gastar y hacer cada día. Los topes máximos están fijos en el código.',
    ia: 'Respuestas con IA encendidas',
    iaAyuda:
      'Apagadas, Camila responde solo con Docs y con las respuestas aprobadas, y pasa lo demás al equipo.',
    iaSinLlave:
      'La IA todavía no está conectada en este sitio: Camila responde con Docs y lo aprobado.',
    tope: 'Tope diario de IA (dólares)',
    topeAyuda: (m: string) =>
      `Hasta ${m} al día. Al llegar al tope, Camila sigue sin IA y te avisa.`,
    regalosDia: 'Regalos de arranque por día',
    regalosAyuda: (n: number) =>
      `Cuántos regalos de arranque puede entregar Camila en un día (hasta ${n}).`,
    guardar: 'Guardar los ajustes',
    guardado: 'Ajustes guardados.',
    topeMalo: (m: string) => `El tope diario va de 0 a ${m}.`,
    regalosMalo: (n: number) => `Los regalos por día van de 0 a ${n}.`,
    reporta: 'Abrir un caso con número cuando Camila promete reportar',
    reportaAyuda:
      'Encendido, si Camila dice que lo reporta o lo pasa al equipo, se abre el caso en ese momento y ella le da el número a la persona. Si el caso no se pudo abrir, la promesa no sale. Apagado, Camila contesta como antes.',
    numeroCaso: (n: string) => `Caso ${n}`,
    firma: 'Nombre con el que firma el equipo',
    firmaAyuda: (n: string) =>
      `Lo que responde una persona del equipo desde aquí sale firmado «${n ? `${n}, de Soporte Divoox` : 'Soporte Divoox'}». Lo que responde la IA sigue firmado por Camila. Déjalo vacío para firmar solo «Soporte Divoox».`,
    firmaMala: 'El nombre de firma lleva solo letras y espacios, hasta 40.',
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'Camila',
    ayuda:
      'Camila Campos is the Support Team’s virtual assistant. She answers drivers and team leaders on the web, in the Divoox Driver app and by email, in one conversation per person. What she can’t solve comes to you here.',
    pestanas: {
      bandeja: 'Inbox',
      conversacion: 'Conversation',
      problemas: 'Repeated problems',
      auditor: 'Auditor',
      aprendizaje: 'Learning',
      fallos: 'Reported issues',
      preguntas: 'Diagnostic questions',
      docs: 'Docs searches',
      ajustes: 'Settings',
    },
    casos: 'Open cases',
    sinCasos: 'No open cases. Camila is handling everything.',
    atendiendo: 'Handled by the team',
    sinAtendiendo: 'No one on the team has taken a conversation right now.',
    gastoHoy: 'Today’s AI spend',
    deTope: (g: string, t: string) => `${g} of ${t}`,
    llamadas: (n: number) => (n === 1 ? '1 request' : `${n} requests`),
    regalos: (n: number) => (n === 1 ? '1 starter gift' : `${n} starter gifts`),
    motivo: {
      ayuda: 'Needs help',
      pide_persona: 'Asked for a person',
      molesta: 'Upset',
      dinero: 'Money claim: review the payment or the charge',
      reporte: 'Camila promised to report it to the team',
      no_supo: 'Camila didn’t know the answer',
      sin_permiso_ia: 'No AI permission: a person handles it',
      solo_personas: 'Asked us not to use their data with AI: the team handles it',
      respuesta_reportada: 'Reported one of Camila’s answers',
      resuelto: 'Resolved by the team',
      fallo_sigue: 'A failure is still unresolved',
      regalo: 'Welcome gift: qualified but did not get it',
    } as Record<string, string>,
    abrir: 'Open the conversation',
    canal: {
      web: 'Web',
      app: 'Driver app',
      correo: 'Email',
      sms: 'SMS',
      whatsapp: 'WhatsApp',
    } as Record<string, string>,
    hiloDeCorreo: (asunto: string) => `Email thread: ${asunto}`,
    celularCuenta: 'Phone',
    porCorreo: 'Email',
    hasta: (h: string) => `Taken until ${h}`,
    conversaciones: 'Conversations',
    sinConversaciones: 'Nobody is waiting for an answer right now.',
    esperandoSoporte: 'Waiting for support',
    subioADivoox: 'The manager did not reply',
    elige: 'Pick a conversation from the list or the inbox.',
    mensajes: (n: number) => (n === 1 ? '1 message' : `${n} messages`),
    autor: { persona: 'Person', camila: 'Camila', equipo: 'Team' } as Record<string, string>,
    sinCuenta: 'No linked account',
    tomadaPorEquipo: 'The team has it: Camila stays quiet.',
    responder: 'Reply in the same thread',
    responderAyuda:
      'Replying takes the conversation for 12 hours and Camila stays quiet. It goes out on the last channel the person used; if that was email, it goes out by email in their same thread, signed with your name.',
    enviar: 'Send reply',
    enviado: 'Reply sent.',
    salioPor: 'Sent by',
    via: {
      canal: 'the same channel they used',
      plantilla: 'WhatsApp, as a Divoox notice',
      aviso: 'a notification on their phone',
      correo: 'email',
    } as Record<string, string>,
    soloCorreo:
      'It did not reach them by WhatsApp or on their phone: they will only see it if they open their email.',
    noSalio: 'It was not delivered anywhere. They will only see it if they open the chat again.',
    noEnviado:
      'It’s in the thread, but it didn’t go out on the person’s channel. They’ll see it next time they open the chat.',
    fueraDeVentana:
      'It’s in the thread, but on WhatsApp you can only reply within 24 hours of their last message. Write to them on another channel with “Send message.”',
    devolver: 'Give back to Camila',
    soloPersonas: 'Asked us not to use their data with AI: the team always answers.',
    quitarMarca: 'Remove the people-only mark',
    quitarMarcaPregunta: (n: string) =>
      `${n} asked us not to use their data with AI. If you remove the mark, it is removed from every account linked by that phone number, the case for their request is closed, and Camila will read and answer what they write again. Do it only if they asked you to.`,
    quitarMarcaSi: 'Yes, remove the mark',
    quitarMarcaNo: 'No, keep it',
    estaPersona: 'this person',
    ponerMarca: 'People only',
    ponerMarcaPregunta: (n: string) =>
      `From now on, Camila will not read or answer what ${n} writes, on any channel or from another account of theirs: the team always answers. Do it if they asked us not to use their data with AI.`,
    ponerMarcaSi: 'Yes, people only',
    ponerMarcaNo: 'No, leave it as is',
    marcaPuesta: 'Done: the team always answers this person.',
    devuelta: 'Camila is answering this conversation again.',
    casosDe: 'This person’s cases',
    cerrarCaso: 'Close the case',
    cerrado: 'Case closed.',
    estadoCaso: { abierto: 'Open', cerrado: 'Closed' } as Record<string, string>,
    aprendizajeAyuda:
      'Every week Camila collects what she couldn’t answer. Fix the question and the answer in both languages and approve it: from then on Camila uses it. What you discard is never used.',
    armar: 'Build the list now',
    armada: (n: number) =>
      n === 1 ? '1 new proposal was added.' : `${n} new proposals were added.`,
    sinLista: (n: number) =>
      n === 1
        ? '1 unanswered question isn’t on the list yet.'
        : `${n} unanswered questions aren’t on the list yet.`,
    propuestas: 'To review this week',
    sinPropuestas: 'No proposals to review.',
    veces: (n: number) => (n === 1 ? 'Asked once' : `Asked ${n} times`),
    preguntaEs: 'Question in Spanish',
    preguntaEn: 'Question in English',
    respuestaEs: 'Answer in Spanish',
    respuestaEn: 'Answer in English',
    aprobar: 'Approve',
    descartar: 'Discard',
    aprobada: 'Approved: Camila is using it now.',
    descartada: 'Discarded.',
    faltaTexto: 'Fill in all four boxes: question and answer, in Spanish and English.',
    aprobadas: 'Approved answers',
    sinAprobadas: 'No approved answers yet.',
    ajustesAyuda:
      'What Camila can spend and do each day. The maximum limits are fixed in the code.',
    ia: 'AI answers on',
    iaAyuda:
      'Off, Camila answers only with Docs and the approved answers, and hands everything else to the team.',
    iaSinLlave:
      'AI isn’t connected on this site yet: Camila answers with Docs and what’s approved.',
    tope: 'Daily AI limit (dollars)',
    topeAyuda: (m: string) =>
      `Up to ${m} a day. At the limit, Camila keeps going without AI and alerts you.`,
    regalosDia: 'Starter gifts per day',
    regalosAyuda: (n: number) => `How many starter gifts Camila can give in a day (up to ${n}).`,
    guardar: 'Save settings',
    guardado: 'Settings saved.',
    topeMalo: (m: string) => `The daily limit goes from 0 to ${m}.`,
    regalosMalo: (n: number) => `Gifts per day go from 0 to ${n}.`,
    reporta: 'Open a numbered case when Camila promises to report',
    reportaAyuda:
      'On, if Camila says she will report it or pass it to the team, the case is opened right then and she gives the person the number. If the case could not be opened, the promise is not sent. Off, Camila answers as before.',
    numeroCaso: (n: string) => `Case ${n}`,
    firma: 'Name the team signs with',
    firmaAyuda: (n: string) =>
      `What a person on the team answers from here goes out signed «${n ? `${n}, Divoox Support` : 'Divoox Support'}». What the AI answers is still signed by Camila. Leave it empty to sign just «Divoox Support».`,
    firmaMala: 'The signature name uses only letters and spaces, up to 40.',
    cargando: 'Loading…',
  },
};
type Textos = (typeof T)['es'];

type Vista =
  | 'bandeja'
  | 'conversacion'
  | 'problemas'
  | 'auditor'
  | 'aprendizaje'
  | 'fallos'
  | 'preguntas'
  | 'docs'
  | 'ajustes';
const VISTAS: Vista[] = [
  'bandeja',
  'conversacion',
  'problemas',
  'auditor',
  'aprendizaje',
  'fallos',
  'preguntas',
  'docs',
  'ajustes',
];

type Caso = {
  id: string;
  persona_id: string;
  resumen: string;
  motivo: string;
  numero?: string;
  creado_en: string;
  nombre: string;
  canal_ultimo: string;
  humano_hasta: string | null;
};
type Atendida = {
  id: string;
  nombre: string;
  canal_ultimo: string;
  humano_hasta: string | null;
  /** Pidió que no se usen sus datos con IA: la marca no vence. */
  soloPersonas?: boolean;
  ultimo: string | null;
  autor_ultimo: string | null;
};
type Bandeja = {
  casos: Caso[];
  atendiendo: Atendida[];
  hoy: { microdolares: number; llamadas: number; regalos: number; topeMicro: number };
};
type HiloLista = {
  id: string;
  nombre: string;
  correo: string | null;
  canal_ultimo: string;
  mensajes: number;
  humano_hasta: string | null;
  actualizado_en: string;
  usuario_id: string | null;
  /** C-CAMILA-ESPERANDO: la persona espera respuesta del equipo. */
  esperando?: boolean;
  casoAbierto?: boolean;
  /** C-SOPORTE-GERENTE: el gerente de su ciudad lleva horas sin responder: le toca a Divoox. */
  subioADivoox?: boolean;
};
type MensajeEquipo = {
  id: string;
  canal: string;
  medio?: MedioSoporte | null;
  autor: string;
  texto: string;
  creado_en: string;
  autor_nombre: string | null;
  /** Solo en lo del equipo: por dónde salió («canal», «plantilla,correo», «no_salio»). */
  salio_por?: string | null;
};
type HiloCompleto = {
  seguimiento?: {
    tickets: number;
    documentos: number;
    grupo: string | null;
    avisos: number | null;
    enlace: boolean;
  } | null;
  persona: {
    id: string;
    nombre: string;
    correo: string | null;
    canal_ultimo: string;
    usuario_id: string | null;
    equipoAtendiendo: boolean;
    soloPersonas?: boolean;
  };
  mensajes: MensajeEquipo[];
  casos: {
    id: string;
    resumen: string;
    motivo: string;
    estado: string;
    creado_en: string;
    numero?: string;
  }[];
  /** C-CAMILA-CORREO-HILO: el hilo de correo de la persona (el asunto con el que sale la respuesta). */
  correo?: { asunto: string | null; de: string | null } | null;
  /** C-CELULAR-VERIFICADO: su cuenta, con el celular enmascarado y si celular y correo están verificados. */
  cuenta?: {
    id: string;
    telefono: string;
    telefonoVerificado: boolean;
    correoConfirmado: boolean;
  } | null;
};
type Propuesta = {
  id: string;
  pregunta_es: string;
  pregunta_en: string;
  respuesta_es: string;
  respuesta_en: string;
  veces: number;
  semana: string;
};
type Ajustes = {
  ia: boolean;
  topeDiarioCentavos: number;
  regalosPorDia: number;
  nombreFirmaEquipo?: string;
  reportaConCaso?: boolean;
};

const mensajeDe = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

/** Las fechas de la base van en UTC sin zona («2026-11-17 14:05:00»). */
export function fechaCamila(s: string | null | undefined, idioma: Idioma): string {
  if (!s) return '';
  const d = new Date(`${s.replace(' ', 'T')}${/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? '' : 'Z'}`);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const dolares = (centavos: number, idioma: Idioma) =>
  new Intl.NumberFormat(idioma === 'en' ? 'en-US' : 'es-VE', {
    style: 'currency',
    currency: 'USD',
  }).format(centavos / 100);

function leerVista(): { vista: Vista; persona: string } {
  const q = new URLSearchParams(window.location.search);
  const v = q.get('view') as Vista | null;
  // «person» guarda la conversación abierta y, en «Fallos reportados», el fallo abierto.
  return { vista: v && VISTAS.includes(v) ? v : 'bandeja', persona: q.get('person') ?? '' };
}

/** C-CAMILA-NADIE-SIN-RESPUESTA: «Salió por WhatsApp.»; si fue solo por correo, lo advierte. */
function fraseSalida(
  t: {
    salioPor: string;
    via: Record<string, string>;
    canal: Record<string, string>;
    soloCorreo: string;
    noSalio: string;
  },
  salioPor: string,
  canal: string,
  idioma: Idioma,
): string {
  if (salioPor === 'no_salio') return t.noSalio;
  const vias = salioPor
    .split(',')
    .filter((v) => v in t.via)
    .map((v) => (v === 'canal' && canal in t.canal ? palabra(t.canal, canal) : palabra(t.via, v)));
  if (!vias.length) return '';
  const lista = new Intl.ListFormat(idioma === 'en' ? 'en-US' : 'es').format(vias);
  return `${t.salioPor} ${lista}.${salioPor === 'correo' ? ` ${t.soloCorreo}` : ''}`;
}

export function SuperCamila({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [{ vista, persona }, setEstado] = useState(leerVista);
  // C-CAMILA-AVISA-PROBLEMAS: cuántos problemas siguen sin cerrar, en su propia pestaña.
  const [abiertos, setAbiertos] = useState(0);
  const contar = useCallback(() => {
    pedir<{ fallos?: unknown[] }>('GET', '/datos/admin/camila/fallos?estado=nuevo')
      .then((r) => setAbiertos(r.fallos?.length ?? 0))
      .catch((x: unknown) => console.warn('camila: problemas abiertos', x));
  }, []);
  useEffect(contar, [contar]);
  // La pestaña y la conversación abierta viven en la dirección: recargar o compartir el enlace
  // vuelve al mismo lugar.
  const ir = useCallback((v: Vista, p = '') => {
    const q = new URLSearchParams(window.location.search);
    q.set('view', v);
    if (p) q.set('person', p);
    else q.delete('person');
    window.history.replaceState(null, '', `${window.location.pathname}?${q.toString()}`);
    setEstado({ vista: v, persona: p });
  }, []);
  return (
    <div className="super camila" data-testid="super-camila">
      <h2>
        {t.titulo}
        <AyudaAqui guia="camila-support-inbox" idioma={idioma} />
      </h2>
      <p className="pista">{t.ayuda}</p>
      {/* C-ALARMA-INSISTENTE: la alarma de soporte se apaga y se enciende aquí mismo. */}
      <ControlesAvisos idioma={idioma} />
      <div className="fila-botones" role="tablist" aria-label={t.titulo}>
        {VISTAS.map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={vista === v}
            className={vista === v ? 'boton' : 'boton secundario'}
            onClick={() => ir(v, v === 'conversacion' ? persona : '')}
          >
            {new Map(Object.entries(t.pestanas)).get(v)}
            {v === 'fallos' && abiertos ? ` (${abiertos})` : ''}
          </button>
        ))}
      </div>
      {vista === 'bandeja' ? (
        <BandejaCamila t={t} idioma={idioma} abrir={(p) => ir('conversacion', p)} />
      ) : null}
      {vista === 'conversacion' ? (
        <Conversaciones
          t={t}
          idioma={idioma}
          persona={persona}
          elegir={(p) => ir('conversacion', p)}
        />
      ) : null}
      {/* C-CAMILA-PROBLEMAS: lo que se repite y la solución que el equipo aprobó. */}
      {vista === 'problemas' ? <ProblemasRepetidos idioma={idioma} /> : null}
      {/* C-CAMILA-AUDITOR: si lo que se contestó sirvió, medido con registros que Camila no escribe. */}
      {vista === 'auditor' ? (
        <AuditorCamila idioma={idioma} abrir={(p) => ir('conversacion', p)} />
      ) : null}
      {vista === 'aprendizaje' ? <Aprendizaje t={t} idioma={idioma} /> : null}
      {/* C-CAMILA-FALLOS: los fallos que reportaron los usuarios y las preguntas de diagnóstico. */}
      {vista === 'fallos' ? (
        <FallosReportados
          idioma={idioma}
          fallo={persona}
          elegir={(f) => ir('fallos', f)}
          alCambiar={contar}
        />
      ) : null}
      {vista === 'preguntas' ? <PreguntasDiagnostico idioma={idioma} /> : null}
      {/* C-BUSCADOR-SIN-RESULTADO: lo que se buscó en Docs y no se encontró. */}
      {vista === 'docs' ? <BusquedasDocs idioma={idioma} /> : null}
      {vista === 'ajustes' ? <AjustesCamila t={t} idioma={idioma} /> : null}
    </div>
  );
}

function Mensajes({ error, ok }: { error: string; ok: string }) {
  return (
    <>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
    </>
  );
}

function BandejaCamila({
  t,
  idioma,
  abrir,
}: {
  t: Textos;
  idioma: Idioma;
  abrir: (persona: string) => void;
}) {
  const [datos, setDatos] = useState<Bandeja | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    const cargar = () =>
      pedir<Bandeja>('GET', '/datos/admin/camila/bandeja')
        .then((d) => {
          if (!vivo) return;
          setDatos(d);
          setError('');
        })
        .catch((x: unknown) => vivo && setError(mensajeDe(x)));
    void cargar();
    // La bandeja se refresca sola (lee poco: los casos abiertos y los hilos tomados).
    const reloj = window.setInterval(() => void cargar(), 20_000);
    return () => {
      vivo = false;
      window.clearInterval(reloj);
    };
  }, []);
  if (!datos)
    return error ? <Mensajes error={error} ok="" /> : <p className="pista">{t.cargando}</p>;
  const gasto = datos.hoy.microdolares / 10_000;
  const tope = datos.hoy.topeMicro / 10_000;
  const proporcion = tope > 0 ? Math.min(1, gasto / tope) : 0;
  const pct = `${proporcion * 100}%`;
  const casiTope = proporcion >= 0.9;
  return (
    <div data-testid="camila-bandeja">
      <Mensajes error={error} ok="" />
      <div className="flex-tarjeta" data-testid="camila-gasto">
        <h3>{t.gastoHoy}</h3>
        <div
          className="regalo-barra"
          role="img"
          aria-label={t.deTope(dolares(gasto, idioma), dolares(tope, idioma))}
        >
          {/* Gris mientras va bien; rojo solo cuando está por llegar al tope (rojo = problema). */}
          <i className={casiTope ? 'camila-gasto casi' : 'camila-gasto'} style={{ width: pct }} />
        </div>
        <p>
          <strong>{t.deTope(dolares(gasto, idioma), dolares(tope, idioma))}</strong> ·{' '}
          {t.llamadas(datos.hoy.llamadas)} · {t.regalos(datos.hoy.regalos)}
        </p>
      </div>
      <div className="flex-tarjeta">
        <h3>
          {t.casos} ({datos.casos.length})
        </h3>
        {datos.casos.length === 0 ? (
          <p className="pista">{t.sinCasos}</p>
        ) : (
          <ul className="camila-lista">
            {datos.casos.map((c) => (
              <li key={c.id}>
                <button type="button" className="camila-fila" onClick={() => abrir(c.persona_id)}>
                  <span className="camila-fila-cabeza">
                    <strong>{c.nombre || t.sinCuenta}</strong>
                    <span className="camila-chip">{palabra(t.motivo, c.motivo)}</span>
                    <small className="pista">
                      {c.numero ? `${t.numeroCaso(c.numero)} · ` : ''}
                      {t.canal[c.canal_ultimo] ?? c.canal_ultimo} ·{' '}
                      {fechaCamila(c.creado_en, idioma)}
                    </small>
                  </span>
                  <span className="camila-resumen">{c.resumen}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex-tarjeta">
        <h3>
          {t.atendiendo} ({datos.atendiendo.length})
        </h3>
        {datos.atendiendo.length === 0 ? (
          <p className="pista">{t.sinAtendiendo}</p>
        ) : (
          <ul className="camila-lista">
            {datos.atendiendo.map((a) => (
              <li key={a.id}>
                <button type="button" className="camila-fila" onClick={() => abrir(a.id)}>
                  <span className="camila-fila-cabeza">
                    <strong>{a.nombre || t.sinCuenta}</strong>
                    <small className="pista">
                      {t.canal[a.canal_ultimo] ?? a.canal_ultimo} ·{' '}
                      {a.soloPersonas
                        ? t.soloPersonas
                        : t.hasta(fechaCamila(a.humano_hasta, idioma))}
                    </small>
                  </span>
                  {a.ultimo ? (
                    <span className="camila-resumen">
                      {t.autor[a.autor_ultimo ?? ''] ?? ''}: {a.ultimo}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Conversaciones({
  t,
  idioma,
  persona,
  elegir,
}: {
  t: Textos;
  idioma: Idioma;
  persona: string;
  elegir: (p: string) => void;
}) {
  // C-CAMILA-ESPERANDO: sin buscador; solo quien tiene caso abierto o habló de último, y los que
  // esperan respuesta primero (el orden lo da el servidor).
  const [hilos, setHilos] = useState<HiloLista[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<{ hilos: HiloLista[] }>('GET', '/datos/admin/camila/hilos')
      .then((d) => vivo && setHilos(d.hilos))
      .catch((x: unknown) => vivo && setError(mensajeDe(x)));
    return () => {
      vivo = false;
    };
  }, []);
  return (
    <div className="camila-conversaciones" data-testid="camila-conversaciones">
      <aside className="flex-tarjeta camila-hilos">
        <h3>{t.conversaciones}</h3>
        <Mensajes error={error} ok="" />
        {hilos === null ? (
          <p className="pista">{t.cargando}</p>
        ) : hilos.length === 0 ? (
          <p className="pista">{t.sinConversaciones}</p>
        ) : (
          <ul className="camila-lista">
            {hilos.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  className={h.id === persona ? 'camila-fila activa' : 'camila-fila'}
                  aria-current={h.id === persona ? 'true' : undefined}
                  onClick={() => elegir(h.id)}
                >
                  <span className="camila-fila-cabeza">
                    <strong>{h.nombre || h.correo || t.sinCuenta}</strong>
                    {h.subioADivoox ? (
                      <Insignia tono="problema" testId="camila-subio">
                        {t.subioADivoox}
                      </Insignia>
                    ) : h.esperando ? (
                      <Insignia tono="hecho" testId="camila-esperando">
                        {t.esperandoSoporte}
                      </Insignia>
                    ) : null}
                    <small className="pista">
                      {t.canal[h.canal_ultimo] ?? h.canal_ultimo} · {t.mensajes(h.mensajes)} ·{' '}
                      {fechaCamila(h.actualizado_en, idioma)}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
      {persona ? (
        <HiloEquipo key={persona} t={t} idioma={idioma} persona={persona} />
      ) : (
        <p className="pista">{t.elige}</p>
      )}
    </div>
  );
}

function HiloEquipo({ t, idioma, persona }: { t: Textos; idioma: Idioma; persona: string }) {
  const [hilo, setHilo] = useState<HiloCompleto | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [quitando, setQuitando] = useState(false);
  const [poniendo, setPoniendo] = useState(false);
  // Lo escrito no se pierde si se cierra la ventana (regla de los formularios).
  const b = useBorrador({
    formulario: `camila-respuesta-${persona}`,
    cuenta: 'superadmin',
    inicial: { texto: '' },
    almacen: almacenNavegador,
  });
  useEffect(() => {
    let vivo = true;
    const cargar = () =>
      pedir<HiloCompleto>('GET', `/datos/admin/camila/hilos/${encodeURIComponent(persona)}`)
        .then((d) => vivo && setHilo(d))
        .catch((x: unknown) => vivo && setError(mensajeDe(x)));
    void cargar();
    const reloj = window.setInterval(() => void cargar(), 15_000);
    return () => {
      vivo = false;
      window.clearInterval(reloj);
    };
  }, [persona, vuelta]);
  const recargar = () => setVuelta((n) => n + 1);
  async function accion(fn: () => Promise<string>) {
    setError('');
    setOk('');
    setEnviando(true);
    try {
      setOk(await fn());
      recargar();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setEnviando(false);
    }
  }
  if (!hilo)
    return error ? <Mensajes error={error} ok="" /> : <p className="pista">{t.cargando}</p>;
  const p = hilo.persona;
  return (
    <section className="flex-tarjeta camila-hilo" data-testid="camila-hilo">
      <div className="camila-hilo-cabeza">
        <div>
          <h3>{p.nombre || p.correo || t.sinCuenta}</h3>
          <p className="pista">
            {[p.correo, t.canal[p.canal_ultimo] ?? p.canal_ultimo].filter(Boolean).join(' · ')}
          </p>
          {hilo.cuenta ? (
            // C-CELULAR-VERIFICADO: el celular y el correo de su cuenta, con su marca verde o gris.
            <p className="pista camila-cuenta" data-testid="camila-cuenta">
              {hilo.cuenta.telefono ? (
                <>
                  <span>
                    {t.celularCuenta}: {hilo.cuenta.telefono}{' '}
                    <MarcaVerificado
                      tipo="celular"
                      verificado={hilo.cuenta.telefonoVerificado}
                      idioma={idioma}
                    />
                  </span>
                  {' · '}
                </>
              ) : null}
              <span>
                {t.canal.correo}:{' '}
                <MarcaVerificado
                  tipo="correo"
                  verificado={hilo.cuenta.correoConfirmado}
                  idioma={idioma}
                />
              </span>
            </p>
          ) : null}
          {hilo.seguimiento && (
            <p className="pista">
              Tickets · {hilo.seguimiento.tickets} ·{' '}
              {idioma === 'en' ? 'Documents pending' : 'Documentos pendientes'} ·{' '}
              {hilo.seguimiento.documentos}
              {hilo.seguimiento.grupo && (
                <>
                  {' '}
                  · {grupoCamila(hilo.seguimiento.grupo, idioma === 'en')} ·{' '}
                  {hilo.seguimiento.avisos} {idioma === 'en' ? 'reminders' : 'avisos'}
                </>
              )}
              {!hilo.cuenta?.correoConfirmado &&
                hilo.seguimiento.enlace &&
                (idioma === 'en'
                  ? ' · Active confirmation link'
                  : ' · Enlace de confirmación vigente')}
            </p>
          )}
          {hilo.correo?.asunto ? (
            <p className="pista camila-asunto" data-testid="camila-asunto">
              {t.hiloDeCorreo(hilo.correo.asunto)}
            </p>
          ) : null}
        </div>
        {p.equipoAtendiendo ? (
          <div className="camila-tomada">
            <span className="camila-chip">
              {p.soloPersonas ? t.soloPersonas : t.tomadaPorEquipo}
            </span>
            {quitando ? (
              <p className="pista" role="alert">
                {t.quitarMarcaPregunta(p.nombre || p.correo || t.sinCuenta)}
              </p>
            ) : null}
            <button
              type="button"
              className="boton secundario"
              disabled={enviando}
              onClick={() =>
                p.soloPersonas && !quitando
                  ? setQuitando(true)
                  : void accion(async () => {
                      await pedir(
                        'POST',
                        `/datos/admin/camila/hilos/${encodeURIComponent(p.id)}/devolver`,
                        p.soloPersonas ? { quitarMarca: true } : undefined,
                      );
                      setQuitando(false);
                      return t.devuelta;
                    })
              }
            >
              {quitando ? t.quitarMarcaSi : p.soloPersonas ? t.quitarMarca : t.devolver}
            </button>
            {quitando ? (
              <button
                type="button"
                className="boton secundario"
                disabled={enviando}
                onClick={() => setQuitando(false)}
              >
                {t.quitarMarcaNo}
              </button>
            ) : null}
          </div>
        ) : null}
        {p.soloPersonas ? null : (
          <div className="camila-tomada" data-testid="camila-poner-marca">
            {poniendo ? (
              <p className="pista" role="alert">
                {t.ponerMarcaPregunta(p.nombre || p.correo || t.estaPersona)}
              </p>
            ) : null}
            <button
              type="button"
              className="boton secundario"
              disabled={enviando}
              onClick={() =>
                poniendo
                  ? void accion(async () => {
                      await pedir(
                        'POST',
                        `/datos/admin/camila/hilos/${encodeURIComponent(p.id)}/solo-personas`,
                      );
                      setPoniendo(false);
                      return t.marcaPuesta;
                    })
                  : setPoniendo(true)
              }
            >
              {poniendo ? t.ponerMarcaSi : t.ponerMarca}
            </button>
            {poniendo ? (
              <button
                type="button"
                className="boton secundario"
                disabled={enviando}
                onClick={() => setPoniendo(false)}
              >
                {t.ponerMarcaNo}
              </button>
            ) : null}
          </div>
        )}
      </div>
      <ol className="camila-mensajes" aria-label={t.conversaciones}>
        {hilo.mensajes.map((m) => (
          <li
            key={m.id}
            className={`camila-mensaje camila-${m.autor}${m.canal === 'correo' ? ' camila-por-correo' : ''}`}
          >
            <span className="camila-autor">
              {m.autor === 'equipo' && m.autor_nombre
                ? m.autor_nombre
                : (t.autor[m.autor] ?? m.autor)}
              {m.canal === 'correo' ? (
                <span className="camila-marca-correo" data-testid="camila-marca-correo">
                  {t.porCorreo}
                </span>
              ) : null}
              <small>
                {' '}
                · {m.canal === 'correo' ? '' : `${t.canal[m.canal] ?? m.canal} · `}
                {fechaCamila(m.creado_en, idioma)}
              </small>
            </span>
            <span className="camila-texto">{m.texto}</span>
            {m.autor === 'equipo' && m.salio_por ? (
              <small className="camila-salio" data-testid="camila-salio">
                {fraseSalida(t, m.salio_por, m.canal, idioma)}
              </small>
            ) : null}
            {m.medio ? (
              <ArchivoSoporte
                mensaje={m}
                en={idioma === 'en'}
                ver={() =>
                  api.verFoto(
                    `/datos/admin/camila/hilos/${encodeURIComponent(p.id)}/media/${encodeURIComponent(m.id)}`,
                  )
                }
              />
            ) : null}
          </li>
        ))}
      </ol>
      <Mensajes error={error} ok={ok} />
      <form
        className="formulario"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const texto = b.valores.texto.trim();
          if (!texto || enviando) return;
          void accion(async () => {
            const r = await pedir<{ enviado: boolean; por?: string[]; motivo?: string | null }>(
              'POST',
              `/datos/admin/camila/hilos/${encodeURIComponent(p.id)}/responder`,
              { texto },
            );
            await b.limpiar();
            return r.enviado
              ? `${t.enviado} ${fraseSalida(t, r.por?.join(',') ?? '', p.canal_ultimo, idioma)}`.trim()
              : r.motivo === 'fuera_de_ventana'
                ? t.fueraDeVentana
                : t.noEnviado;
          });
        }}
      >
        <AvisoBorrador
          visible={b.recuperado}
          idioma={idioma}
          empezar={() => void b.empezarDeNuevo()}
        />
        <label className="campo">
          {t.responder}
          <textarea
            rows={3}
            value={b.valores.texto}
            onChange={(e) => b.cambiar('texto', e.target.value)}
          />
        </label>
        <p className="pista">{t.responderAyuda}</p>
        <button type="submit" className="boton" disabled={enviando || !b.valores.texto.trim()}>
          {t.enviar}
        </button>
      </form>
      {hilo.casos.length ? (
        <div className="camila-casos">
          <h4>{t.casosDe}</h4>
          <ul className="camila-lista">
            {hilo.casos.map((c) => (
              <li key={c.id} className="camila-caso">
                <span>
                  <strong>{palabra(t.motivo, c.motivo)}</strong> ·{' '}
                  {c.numero ? `${t.numeroCaso(c.numero)} · ` : ''}
                  {t.estadoCaso[c.estado] ?? c.estado} · {fechaCamila(c.creado_en, idioma)}
                  <br />
                  {c.resumen}
                </span>
                {c.estado === 'abierto' ? (
                  <button
                    type="button"
                    className="boton exito"
                    disabled={enviando}
                    onClick={() =>
                      void accion(async () => {
                        await pedir(
                          'POST',
                          `/datos/admin/camila/casos/${encodeURIComponent(c.id)}/cerrar`,
                        );
                        return t.cerrado;
                      })
                    }
                  >
                    {t.cerrarCaso}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function Aprendizaje({ t, idioma }: { t: Textos; idioma: Idioma }) {
  const [datos, setDatos] = useState<{
    motor?: MotorCamila | null;
    propuestas: Propuesta[];
    aprobadas: Propuesta[];
    sinLista: number;
  } | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [armando, setArmando] = useState(false);
  useEffect(() => {
    let vivo = true;
    pedir<{ propuestas: Propuesta[]; aprobadas: Propuesta[]; sinLista: number }>(
      'GET',
      '/datos/admin/camila/aprendizaje',
    )
      .then((d) => vivo && setDatos(d))
      .catch((x: unknown) => vivo && setError(mensajeDe(x)));
    return () => {
      vivo = false;
    };
  }, [vuelta]);
  const recargar = (mensaje: string) => {
    setOk(mensaje);
    setVuelta((n) => n + 1);
  };
  if (!datos)
    return error ? <Mensajes error={error} ok="" /> : <p className="pista">{t.cargando}</p>;
  return (
    <div data-testid="camila-aprendizaje">
      {datos.motor && (
        <InteligenciaCamila
          key={datos.motor.modo}
          m={datos.motor}
          en={idioma === 'en'}
          recargar={recargar}
        />
      )}
      <p className="pista">{t.aprendizajeAyuda}</p>
      <div className="fila-botones">
        <button
          type="button"
          className="boton secundario"
          disabled={armando}
          onClick={() => {
            setArmando(true);
            setError('');
            pedir<{ creadas: number }>('POST', '/datos/admin/camila/aprendizaje/armar')
              .then((r) => recargar(t.armada(r.creadas)))
              .catch((x: unknown) => setError(mensajeDe(x)))
              .finally(() => setArmando(false));
          }}
        >
          {t.armar}
        </button>
        {datos.sinLista > 0 ? <span className="pista">{t.sinLista(datos.sinLista)}</span> : null}
      </div>
      <Mensajes error={error} ok={ok} />
      <h3>
        {t.propuestas} ({datos.propuestas.length})
      </h3>
      {datos.propuestas.length === 0 ? (
        <p className="pista">{t.sinPropuestas}</p>
      ) : (
        datos.propuestas.map((p) => (
          <PropuestaCamila
            key={p.id}
            p={p}
            t={t}
            idioma={idioma}
            alDecidir={recargar}
            setError={setError}
          />
        ))
      )}
      <h3>
        {t.aprobadas} ({datos.aprobadas.length})
      </h3>
      {datos.aprobadas.length === 0 ? (
        <p className="pista">{t.sinAprobadas}</p>
      ) : (
        <ul className="camila-lista" data-testid="camila-aprobadas">
          {datos.aprobadas.map((a) => (
            <li key={a.id} className="camila-aprobada">
              <strong>{idioma === 'en' ? a.pregunta_en : a.pregunta_es}</strong>
              <span>{idioma === 'en' ? a.respuesta_en : a.respuesta_es}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PropuestaCamila({
  p,
  t,
  idioma,
  alDecidir,
  setError,
}: {
  p: Propuesta;
  t: Textos;
  idioma: Idioma;
  alDecidir: (mensaje: string) => void;
  setError: (s: string) => void;
}) {
  const b = useBorrador({
    formulario: `camila-propuesta-${p.id}`,
    cuenta: 'superadmin',
    inicial: {
      preguntaEs: p.pregunta_es,
      preguntaEn: p.pregunta_en,
      respuestaEs: p.respuesta_es,
      respuestaEn: p.respuesta_en,
    },
    almacen: almacenNavegador,
  });
  const [enviando, setEnviando] = useState(false);
  const v = b.valores;
  async function decidir(aprobar: boolean) {
    setError('');
    if (
      aprobar &&
      [v.preguntaEs, v.preguntaEn, v.respuestaEs, v.respuestaEn].some((x) => x.trim().length < 3)
    )
      return setError(t.faltaTexto);
    setEnviando(true);
    try {
      await pedir(
        'POST',
        `/datos/admin/camila/aprendizaje/${encodeURIComponent(p.id)}/${aprobar ? 'aprobar' : 'rechazar'}`,
        aprobar ? v : undefined,
      );
      await b.limpiar();
      alDecidir(aprobar ? t.aprobada : t.descartada);
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setEnviando(false);
    }
  }
  const casilla = (campo: keyof typeof v, valor: string, etiqueta: string, filas: number) => (
    <label className="campo">
      {etiqueta}
      <textarea rows={filas} value={valor} onChange={(e) => b.cambiar(campo, e.target.value)} />
    </label>
  );
  return (
    <div className="flex-tarjeta camila-propuesta" data-testid={`camila-propuesta-${p.id}`}>
      <p>
        <span className="camila-chip">{t.veces(p.veces)}</span>
        {p.semana ? <small className="pista"> · {p.semana}</small> : null}
      </p>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <div className="camila-dos-columnas">
        {casilla('preguntaEs', v.preguntaEs, t.preguntaEs, 2)}
        {casilla('preguntaEn', v.preguntaEn, t.preguntaEn, 2)}
        {casilla('respuestaEs', v.respuestaEs, t.respuestaEs, 4)}
        {casilla('respuestaEn', v.respuestaEn, t.respuestaEn, 4)}
      </div>
      <div className="fila-botones">
        <button
          type="button"
          className="boton exito"
          disabled={enviando}
          onClick={() => void decidir(true)}
        >
          {t.aprobar}
        </button>
        <button
          type="button"
          className="boton secundario"
          disabled={enviando}
          onClick={() => void decidir(false)}
        >
          {t.descartar}
        </button>
      </div>
    </div>
  );
}

function AjustesCamila({ t, idioma }: { t: Textos; idioma: Idioma }) {
  const [datos, setDatos] = useState<{
    ajustes: Ajustes;
    limites: { topeMaximoCentavos: number; regalosPorDiaMaximo: number };
    iaConectada: boolean;
  } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<{
      ajustes: Ajustes;
      limites: { topeMaximoCentavos: number; regalosPorDiaMaximo: number };
      iaConectada: boolean;
    }>('GET', '/datos/admin/camila/ajustes')
      .then((d) => vivo && setDatos(d))
      .catch((x: unknown) => vivo && setError(mensajeDe(x)));
    return () => {
      vivo = false;
    };
  }, []);
  if (!datos)
    return error ? <Mensajes error={error} ok="" /> : <p className="pista">{t.cargando}</p>;
  return (
    <FormAjustes
      t={t}
      idioma={idioma}
      ajustes={datos.ajustes}
      limites={datos.limites}
      iaConectada={datos.iaConectada}
    />
  );
}

function FormAjustes({
  t,
  idioma,
  ajustes,
  limites,
  iaConectada,
}: {
  t: Textos;
  idioma: Idioma;
  ajustes: Ajustes;
  limites: { topeMaximoCentavos: number; regalosPorDiaMaximo: number };
  iaConectada: boolean;
}) {
  const b = useBorrador({
    formulario: 'camila-ajustes',
    cuenta: 'superadmin',
    inicial: {
      ia: ajustes.ia,
      tope: String(ajustes.topeDiarioCentavos / 100),
      regalos: String(ajustes.regalosPorDia),
      firma: ajustes.nombreFirmaEquipo ?? '',
      reporta: ajustes.reportaConCaso !== false,
    },
    almacen: almacenNavegador,
  });
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [enviando, setEnviando] = useState(false);
  const v = b.valores;
  const maximo = dolares(limites.topeMaximoCentavos, idioma);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOk('');
    const tope = Math.round(Number(String(v.tope).replace(',', '.')) * 100);
    const regalos = Number(v.regalos);
    if (!Number.isFinite(tope) || tope < 0 || tope > limites.topeMaximoCentavos)
      return setError(t.topeMalo(maximo));
    if (!Number.isInteger(regalos) || regalos < 0 || regalos > limites.regalosPorDiaMaximo)
      return setError(t.regalosMalo(limites.regalosPorDiaMaximo));
    const firma = String(v.firma).replace(/\s+/g, ' ').trim();
    if (firma && (firma.length > 40 || !/^[\p{L}][\p{L} .'’-]*$/u.test(firma)))
      return setError(t.firmaMala);
    setEnviando(true);
    try {
      await pedir('PUT', '/datos/admin/camila/ajustes', {
        ia: v.ia,
        topeDiarioCentavos: tope,
        regalosPorDia: regalos,
        // Un servidor que todavía no tiene el ajuste no recibe un nombre vacío que lo borre.
        ...(ajustes.nombreFirmaEquipo === undefined ? {} : { nombreFirmaEquipo: firma }),
        ...(ajustes.reportaConCaso === undefined ? {} : { reportaConCaso: v.reporta }),
      });
      await b.limpiar();
      setOk(t.guardado);
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <form
      className="flex-tarjeta formulario"
      noValidate
      onSubmit={(e) => void guardar(e)}
      data-testid="camila-ajustes"
    >
      <p className="pista">{t.ajustesAyuda}</p>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <label className="casilla-fila">
        <input type="checkbox" checked={v.ia} onChange={(e) => b.cambiar('ia', e.target.checked)} />
        {t.ia}
      </label>
      <p className="pista">{iaConectada ? t.iaAyuda : t.iaSinLlave}</p>
      <label className="campo">
        {t.tope}
        <input
          type="number"
          inputMode="decimal"
          min="0"
          max={limites.topeMaximoCentavos / 100}
          step="0.01"
          value={v.tope}
          onChange={(e) => b.cambiar('tope', e.target.value)}
        />
      </label>
      <p className="pista">{t.topeAyuda(maximo)}</p>
      <label className="campo">
        {t.regalosDia}
        <input
          type="number"
          inputMode="numeric"
          min="0"
          max={limites.regalosPorDiaMaximo}
          step="1"
          value={v.regalos}
          onChange={(e) => b.cambiar('regalos', e.target.value)}
        />
      </label>
      <p className="pista">{t.regalosAyuda(limites.regalosPorDiaMaximo)}</p>
      <label className="campo">
        {t.firma}
        <input
          value={v.firma}
          maxLength={40}
          autoComplete="off"
          onChange={(e) => b.cambiar('firma', e.target.value)}
        />
      </label>
      <p className="pista">{t.firmaAyuda(String(v.firma).trim())}</p>
      {ajustes.reportaConCaso === undefined ? null : (
        <>
          <label className="casilla-fila">
            <input
              type="checkbox"
              data-testid="camila-reporta-con-caso"
              checked={v.reporta}
              onChange={(e) => b.cambiar('reporta', e.target.checked)}
            />
            {t.reporta}
          </label>
          <p className="pista">{t.reportaAyuda}</p>
        </>
      )}
      <Mensajes error={error} ok={ok} />
      <button type="submit" className="boton" disabled={enviando}>
        {t.guardar}
      </button>
    </form>
  );
}
