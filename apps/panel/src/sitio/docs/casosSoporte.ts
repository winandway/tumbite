import { DOMINIO_DIVOOX } from '@tumbite/compartido';
import type { Guia } from './guias';

/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard) — todos los países; arranca en Venezuela. La guía pública de
 * «Mis casos»: cómo una gerencia (Gerente de Zona, Gerente de Operaciones o Fleet Partner) le pide algo
 * al equipo de Divoox y sigue cada pedido por su número, desde su panel o desde su correo.
 *
 * Capturas reales del panel del Gerente de Zona (scripts/docs/capturas-casos-soporte.mjs), con datos
 * neutros: una ciudad de ejemplo y personas de ejemplo (C-DOCS-SIN-DATOS-REALES). Cada idioma con su
 * pasada (C-CAPTURAS-POR-IDIOMA).
 */
/**
 * El buzón donde una gerencia abre o contesta un caso. Este sí recibe: lo atiende la entrada de correo
 * de Divoox (la misma de Camila, C-CAMILA-CORREO-HILO). Se arma desde el dominio, en un solo sitio.
 */
const CORREO_DE_CASOS = `support@${DOMINIO_DIVOOX}`;

export const GUIA_CASOS_SOPORTE: Record<'es' | 'en', Guia> = {
  es: {
    id: 'support-cases',
    titulo: 'Mis casos: pídele algo al equipo de Divoox y síguelo por su número',
    resumen:
      'Todo lo que le pides al equipo de Divoox como Gerente de Zona, Gerente de Operaciones o Fleet Partner es un caso con su número. Lo ves en «Mis casos», te llega por correo en cada cambio y puedes contestar desde el mismo correo.',
    explicacion: [
      'Cada vez que le pides algo al equipo de Divoox, eso se vuelve un caso con su número, por ejemplo «C-12». El número no cambia nunca y va en el asunto de cada correo, así que el tema no se pierde aunque pasen varios días.',
      'Tú también tienes un código de soporte, con las letras de tu ciudad y un número. Lo ves arriba en «Mis casos». Dilo cuando nos escribas por WhatsApp o por correo y encontramos todos tus casos de una vez.',
      'Entra a tu panel. Si eres Gerente de Zona o Gerente de Operaciones, abre la pestaña «Mis casos». Si eres Fleet Partner, baja hasta el final de tu pantalla «Fleet Partner»: ahí está «Mis casos». La primera vez, pon el correo donde quieres recibir tus casos y toca «Guardar mi correo». Desde ese momento te escribimos ahí en cada cambio.',
      `Para pedir algo, escribe qué necesitas y toca «Abrir un caso nuevo». Di de quién se trata y qué pasó, con el nombre o el celular de la persona. Mientras más claro, más rápido se resuelve. También puedes abrirlo por correo: escribe a ${CORREO_DE_CASOS} desde el correo de tu cuenta de Divoox (tiene que estar confirmado: si «Mis casos» te avisa que falta, toca «Confirmar mi correo» y abre el enlace que te llega), y te contestamos con el número de tu caso.`,
      'Cada caso te dice en palabras simples cuatro cosas: qué entendimos, qué hicimos, qué falta y qué te toca a ti. Cuando el equipo necesita algo tuyo, el caso dice «Te toca a ti» y te explica qué mandar.',
      'El caso pasa por cuatro puntos: recibido, en proceso, esperando tu respuesta y resuelto. En cada cambio te llega un correo con el número del caso en el asunto.',
      'Puedes contestar de dos formas. Desde tu panel, abre el caso, escribe en «Escribe sobre este caso» y toca «Enviar». O responde el correo que te llegó, sin cambiar el asunto: tu respuesta cae sola en ese caso. Si te pidieron una captura, adjúntala al correo como imagen y queda guardada en el caso.',
      'También puedes preguntar cómo va algo sin buscar el número. En «Pregúntale a Camila» escribe, por ejemplo, «¿cómo va lo de Carlos?». Camila, del equipo de soporte, te contesta el punto real del caso. Si preguntas por un conductor, un cliente o un comercio de tu ciudad, te dice lo que se ve hoy en su cuenta.',
      'Por seguridad, Camila solo te da información de tu ciudad, nunca muestra una cédula completa ni una foto, y no mueve dinero. Lo que ella no puede resolver se lo pasa al equipo con todo anotado, y te da el número del caso.',
      'Si eres Gerente de Zona, debajo de tus casos ves «Casos de tu ciudad»: los que pidieron las otras gerencias de tu ciudad, para que sepas en qué va cada uno.',
      'Cuando el caso se resuelve, te llega el correo con lo que se hizo. Si el problema vuelve, responde ese mismo correo: el caso se abre otra vez. Un caso resuelto sigue abierto 72 horas; si no escribes en ese plazo, se cierra solo. Si el problema vuelve después, tu respuesta abre un caso nuevo, con su número, que sigue al anterior.',
    ],
    capturas: [
      {
        src: '/docs/gerente-casos-lista-es.webp',
        alt: 'La pestaña «Mis casos» del panel del Gerente de Zona: arriba el código de soporte, la casilla «Pregúntale a Camila» con los botones «Preguntar» y «Abrir un caso nuevo», y debajo la lista «Tus casos» con el número de cada caso y su estado.',
        pie: 'Tu código de soporte arriba y, debajo, tus casos con su número y su estado.',
      },
      {
        src: '/docs/gerente-casos-caso-es.webp',
        alt: 'Un caso abierto en «Mis casos»: el número del caso, su estado, lo que el equipo entendió, lo que hizo, lo que falta y el recuadro «Te toca a ti» con lo que hay que mandar, y debajo la casilla «Escribe sobre este caso» con el botón «Enviar».',
        pie: 'Cada caso dice qué entendimos, qué hicimos, qué falta y qué te toca a ti.',
      },
      {
        src: '/docs/gerente-casos-camila-es.webp',
        alt: 'La casilla «Pregúntale a Camila» con una pregunta escrita sobre un conductor de ejemplo y, debajo, la respuesta de Camila, del equipo de soporte, con el punto en que va el caso y el botón para ver el caso.',
        pie: 'Pregunta cómo va algo y Camila te contesta el punto real del caso.',
      },
      {
        src: '/docs/gerente-casos-flota-es.webp',
        alt: '«Mis casos» al final de la pantalla «Fleet Partner»: el código de soporte del Fleet Partner, la casilla «Pregúntale a Camila» con los botones «Preguntar» y «Abrir un caso nuevo», y la lista «Tus casos» con un caso que espera su respuesta.',
        pie: 'Si eres Fleet Partner, «Mis casos» está al final de tu pantalla «Fleet Partner».',
      },
      {
        src: '/docs/gerente-casos-confirmar-es.webp',
        alt: '«Mis casos» con el aviso «Falta confirmar el correo de tu cuenta» y el botón rojo «Confirmar mi correo», encima de la casilla «Pregúntale a Camila».',
        pie: 'Si falta confirmar el correo de tu cuenta, «Mis casos» te avisa. Toca «Confirmar mi correo» y abre el enlace que te llega.',
      },
      {
        src: '/docs/gerente-casos-celular-es.webp',
        alt: 'La pestaña «Mis casos» en un celular, con el código de soporte, la casilla para preguntar y la lista de casos uno debajo del otro.',
        pie: 'En el celular se ve igual: tu código, la casilla y tus casos.',
      },
    ],
    preguntas: [
      '¿Cómo le pido algo al equipo de Divoox siendo Gerente de Zona?',
      '¿Dónde veo en qué va lo que pedí?',
      '¿Qué es mi código de soporte?',
      '¿Qué es el número de caso?',
      '¿Puedo contestar un caso desde mi correo?',
      '¿Cómo mando la captura que me pidieron?',
      '¿Cómo pregunto por un conductor de mi ciudad?',
      '¿Un Fleet Partner también tiene casos de soporte?',
    ],
    pasos: [
      'Entra a tu panel y abre «Mis casos»: es una pestaña en el panel del Gerente, y está al final de la pantalla «Fleet Partner» si eres Fleet Partner.',
      'La primera vez, escribe tu correo y toca «Guardar mi correo».',
      'Escribe qué necesitas, con el nombre o el celular de la persona, y toca «Abrir un caso nuevo».',
      'Anota el número que te da, por ejemplo «C-12». Te llega también por correo.',
      'Cuando el caso diga «Te toca a ti», abre el caso y contesta ahí, o responde el correo sin cambiar el asunto.',
      'Para saber cómo va, abre el caso o pregúntale a Camila.',
    ],
    nota: 'No abras un caso nuevo para el mismo tema: contesta en el caso que ya tienes y todo queda junto.',
  },
  en: {
    id: 'support-cases',
    titulo: 'My cases: ask the Divoox team for something and follow it by its number',
    resumen:
      'Everything you ask the Divoox team for as a Zone Manager, Operations Manager or Fleet Partner is a case with its own number. You see it under “My cases,” you get an email on every change, and you can reply from that same email.',
    explicacion: [
      'Every time you ask the Divoox team for something, it becomes a case with its own number, for example “C-12.” The number never changes and it is in the subject of every email, so the topic is never lost, even after several days.',
      'You also have a support code, made of your city’s letters and a number. You see it at the top of “My cases.” Mention it when you write to us by WhatsApp or email and we find all your cases at once.',
      'Sign in to your panel. If you are a Zone Manager or an Operations Manager, open the “My cases” tab. If you are a Fleet Partner, scroll to the bottom of your “Fleet Partner” screen: “My cases” is there. The first time, add the email where you want to get your cases and click “Save my email.” From then on we write to you there on every change.',
      `To ask for something, write what you need and click “Open a new case.” Say who it is about and what happened, with the person’s name or phone number. The clearer it is, the faster it gets solved. You can also open one by email: write to ${CORREO_DE_CASOS} from the email of your Divoox account (it must be confirmed: if “My cases” says it is not, tap “Confirm my email” and open the link you receive), and we reply with your case number.`,
      'Each case tells you four things in plain words: what we understood, what we did, what is left, and what you need to do. When the team needs something from you, the case says “It’s your turn” and explains what to send.',
      'A case goes through four stages: received, in progress, waiting for your reply, and solved. On every change you get an email with the case number in the subject.',
      'You can reply in two ways. From your panel, open the case, type in “Write about this case” and click “Send.” Or reply to the email you got, without changing the subject: your reply lands in that case on its own. If we asked for a screenshot, attach it to the email as an image and it is saved in the case.',
      'You can also ask how something is going without looking up the number. Under “Ask Camila,” type, for example, “How is Mike’s case going?” Camila, from the support team, tells you where the case really stands. If you ask about a driver, a customer or a business in your city, she tells you what their account shows today.',
      'For safety, Camila only gives you information about your city, never shows a full ID number or a photo, and never moves money. What she cannot solve she hands to the team with everything written down, and she gives you the case number.',
      'If you are a Zone Manager, below your cases you see “Cases in your city”: the ones other managers in your city asked for, so you know where each one stands.',
      'When the case is solved, you get an email with what was done. If the problem comes back, reply to that same email: the case opens again. A solved case stays open for 72 hours; if you do not write in that time, it closes on its own. If the problem comes back later, your reply opens a new case, with its own number, that follows the earlier one.',
    ],
    capturas: [
      {
        src: '/docs/gerente-casos-lista-en.webp',
        alt: 'The “My cases” tab of the Zone Manager panel: the support code at the top, the “Ask Camila” box with the “Ask” and “Open a new case” buttons, and below it the “Your cases” list with each case number and its status.',
        pie: 'Your support code on top and, below, your cases with their number and status.',
      },
      {
        src: '/docs/gerente-casos-caso-en.webp',
        alt: 'An open case under “My cases”: the case number, its status, what the team understood, what it did, what is left and the “It’s your turn” box with what to send, and below it the “Write about this case” box with the “Send” button.',
        pie: 'Each case says what we understood, what we did, what is left and what you need to do.',
      },
      {
        src: '/docs/gerente-casos-camila-en.webp',
        alt: 'The “Ask Camila” box with a question about a sample driver and, below it, the reply from Camila, from the support team, with where the case stands and the button to view the case.',
        pie: 'Ask how something is going and Camila tells you where the case really stands.',
      },
      {
        src: '/docs/gerente-casos-flota-en.webp',
        alt: '“My cases” at the bottom of the “Fleet Partner” screen: the Fleet Partner’s support code, the “Ask Camila” box with the “Ask” and “Open a new case” buttons, and the “Your cases” list with one case waiting for a reply.',
        pie: 'If you are a Fleet Partner, “My cases” is at the bottom of your “Fleet Partner” screen.',
      },
      {
        src: '/docs/gerente-casos-confirmar-en.webp',
        alt: '“My cases” with the notice that the email on the account is not confirmed yet and the red “Confirm my email” button, above the “Ask Camila” box.',
        pie: 'If the email on your account is not confirmed, “My cases” tells you. Tap “Confirm my email” and open the link you receive.',
      },
      {
        src: '/docs/gerente-casos-celular-en.webp',
        alt: 'The “My cases” tab on a phone, with the support code, the box to ask a question and the list of cases one below the other.',
        pie: 'It looks the same on a phone: your code, the box and your cases.',
      },
    ],
    preguntas: [
      'How do I ask the Divoox team for something as a Zone Manager?',
      'Where do I see the status of what I asked for?',
      'What is my support code?',
      'What is a case number?',
      'Can I reply to a case from my email?',
      'How do I send the screenshot you asked for?',
      'How do I ask about a driver in my city?',
      'Does a Fleet Partner also have support cases?',
    ],
    pasos: [
      'Sign in to your panel and open “My cases”: it is a tab in the Manager panel, and it sits at the bottom of the “Fleet Partner” screen if you are a Fleet Partner.',
      'The first time, enter your email and click “Save my email.”',
      'Write what you need, with the person’s name or phone number, and click “Open a new case.”',
      'Write down the number you get, for example “C-12.” You also get it by email.',
      'When the case says “It’s your turn,” open the case and reply there, or reply to the email without changing the subject.',
      'To see how it is going, open the case or ask Camila.',
    ],
    nota: 'Don’t open a new case for the same topic: reply in the case you already have and everything stays together.',
  },
};
