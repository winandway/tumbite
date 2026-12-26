import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard: «ya no aguanto más estar perdiendo el hilo de un tema») —
 * todos los países; arranca en Venezuela. Cómo lleva el equipo los casos de las gerencias: abrir,
 * anotar un paso en dos capas, cerrar con lo aprendido, y la alarma de 24 horas. Ayuda INTERNA (nunca
 * va a Docs públicos).
 *
 * Capturas en la carpeta privada (~/Divoox-privado/ayuda-interna/capturas), con datos neutros. Las
 * saca scripts/docs/capturas-casos-soporte.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `casos-soporte-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const casosSoporteAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'cases',
    titulo: 'Casos: lo que pide cada gerencia, con su número y sin perder el hilo',
    resumen:
      'Todo lo que pide un Gerente de Zona, un Gerente de Operaciones o un Fleet Partner es un caso con número. Aquí se abre, se anota cada paso y se cierra. Lo que escribes arriba le llega a la persona; la nota interna nunca sale.',
    explicacion: [
      'Cada gerencia tiene su código por ciudad: las letras de la ciudad y un número. Se asigna solo y nunca se repite. Cada caso tiene su número, que tampoco se repite y va en el asunto de cada correo. Con el código o con el número encuentras todo en el buscador de arriba.',
      'La lista muestra primero los casos abiertos, y entre ellos el que lleva más tiempo sin moverse. Cada tarjeta dice la ciudad, quién lo pidió, de quién se trata, quién lo lleva y cuánto lleva quieto. Arriba puedes filtrar por ciudad y por estado.',
      'Un caso que lleva más de 24 horas sin moverse sale marcado «Más de 24 h sin moverse» y sube el contador rojo del menú. El equipo recibe además un correo, una sola vez por caso.',
      'Para abrir un caso toca «Abrir caso», elige a la persona que lo pide y escribe un resumen corto. Si se trata de un conductor, un cliente o un comercio, escribe su nombre o su celular: el caso queda enlazado a su cuenta y aparece también en su ficha.',
      'Al anotar un paso hay dos partes y es lo más importante de esta pantalla. La de arriba, «Esto sí lo ve quien lo pidió», sale en su correo y en su panel: lo que entendimos, lo que hicimos, lo que falta y lo que le toca hacer. Escríbela en palabras simples, sin tablas ni términos técnicos.',
      'La de abajo, «Nota interna», es solo para el equipo y no se envía nunca. Ahí va lo técnico: qué se revisó, qué consulta se hizo, qué cambio se subió.',
      'El caso tiene cuatro estados: recibido, en proceso, esperando al Gerente y resuelto. Para pasarlo a «esperando al Gerente» hay que decirle qué le toca hacer; si no, la pantalla no lo deja guardar.',
      'Cuando la persona contesta el correo, su respuesta cae sola en el caso y el caso vuelve a «en proceso». Si adjunta una captura, queda guardada debajo de su nota. Camila le contesta en el mismo hilo con el punto real del caso, usando solo la parte que la persona puede ver.',
      'Para cerrar un caso toca el botón que dice «Cerrar el caso de» con el nombre de la persona. Hay que escribir cuál era el problema, cuál fue la causa y cómo se resolvió, con un tema en pocas palabras. Eso se escribe sin nombres, celulares ni cédulas, porque sirve para el próximo caso igual.',
      'Si el caso tiene una cuenta afectada, al cerrar puedes escribirle un aviso. Le llega por su app y por su correo confirmado. Si lo dejas vacío, no se le avisa.',
      'La pestaña «Lo aprendido» junta los cierres por tema y por país. Cuando el mismo tema se cierra tres veces, sube a la fila para arreglarlo de raíz y el equipo recibe un aviso. Al abrir un caso parecido, la pantalla te muestra cómo se resolvió la vez anterior.',
      'Quien trabaja solo unas ciudades ve y toca solo los casos de esas ciudades.',
      'Las sesiones de trabajo también abren, anotan y cierran casos por su puerta. Por eso a veces verás que un paso lo anotó una sesión, con su nombre.',
      'Si quien pidió el caso, o la cuenta afectada, pidió que no usemos sus datos con IA, las sesiones no ven ese caso ni le escriben: lo lleva una persona del equipo desde esta pantalla. La marca la pide la propia persona, también respondiendo el correo de su caso, y se quita en su conversación con Camila. Tampoco ven el caso donde la gerencia escribió desde una página abierta dentro de la app sin su permiso de la app: lo dice una nota interna y lo llevas tú desde aquí.',
      'La marca «Escrito en la app» la pone el sistema solo cuando ve que la gerencia escribió dentro de la app. Los casos que entraron por «Mis casos» antes de que este cambio entrara en producción no la tienen: los marcas tú. En la lista, abre el filtro «Estado» y elige «De «Mis casos», sin marca de la app»: salen los abiertos y los resueltos. Entra a cada uno con «Ver y anotar el caso de» (o «Ver el caso de», si está resuelto), y en el primer recuadro toca «Marcar el caso de … como escrito en la app: no sale por las puertas automáticas». Confirma. Arriba queda en verde «Caso C-… marcado como escrito en la app. Ya no sale por las puertas automáticas.», y el caso lleva la marca «Escrito en la app». A la persona no le llega nada.',
      'Si la marcaste por error, en el mismo sitio toca «Quitar la marca «escrito en la app» del caso de …». La nota interna guarda quién la puso y quién la quitó. La que puso el sistema no se puede quitar. Si la gerencia dio su permiso en la app, sus casos sí los ven las sesiones, aunque lleven la marca. En esa lista también salen los que se escribieron desde un navegador: no hay que marcarlos si lo sabes con certeza; si dudas, márcalos.',
    ],
    capturas: [
      cap(
        'lista',
        'es',
        'La pantalla «Casos» del panel de operaciones: el buscador, el filtro por estado (y por ciudad cuando hay más de una), el botón «Abrir caso» y las tarjetas de los casos abiertos, una de ellas marcada «Más de 24 h sin moverse».',
        'Los casos abiertos, con el que lleva más tiempo quieto arriba.',
      ),
      cap(
        'detalle',
        'es',
        'El detalle de un caso: a la izquierda «Lo que ve quien lo pidió» con cada paso, y aparte «Nota interna (nunca sale)» con las notas del equipo.',
        'Las dos capas, separadas: lo que ve la persona y la nota interna.',
      ),
      cap(
        'paso',
        'es',
        'El formulario «Anotar un paso»: arriba «Esto sí lo ve quien lo pidió» con lo que entendimos, lo que hicimos, lo que falta y lo que le toca hacer; abajo «Nota interna», solo para el equipo.',
        'Arriba, lo que le llega a la persona. Abajo, lo que se queda en el equipo.',
      ),
      cap(
        'cerrar',
        'es',
        'El formulario para cerrar un caso: lo que hicimos, y «Lo aprendido» con cuál era el problema, cuál fue la causa, cómo se resolvió y el tema en pocas palabras.',
        'Cerrar pide el problema, la causa y la solución.',
      ),
      cap(
        'aprendido',
        'es',
        'La pestaña «Lo aprendido»: los temas resueltos por país, con cuántas veces pasó cada uno y cuáles subieron a la fila.',
        'Lo aprendido, por tema y por país.',
      ),
      cap(
        'filtro-app',
        'es',
        'La pantalla «Casos» con el filtro «Estado» en «De «Mis casos», sin marca de la app» y la tarjeta de un caso por marcar.',
        'Los casos que entraron por «Mis casos» y todavía no tienen la marca.',
      ),
      cap(
        'marcar-app',
        'es',
        'El primer recuadro de un caso, con el botón «Marcar el caso de Ana Pérez como escrito en la app: no sale por las puertas automáticas».',
        'El botón para marcarlo está en el primer recuadro del caso.',
      ),
      cap(
        'marcado-app',
        'es',
        'El mismo caso ya marcado: arriba, en verde, el aviso de que ya no sale por las puertas automáticas; en el recuadro, la marca «Escrito en la app» y el botón para quitarla.',
        'Así queda marcado, con el botón para quitar la marca.',
      ),
    ],
    preguntas: [
      '¿Dónde veo lo que pidió un Gerente?',
      '¿Cómo abro un caso?',
      '¿Qué parte de lo que escribo le llega a la persona?',
      '¿Qué es la nota interna?',
      '¿Por qué un caso sale en rojo?',
      '¿Qué tengo que escribir para cerrar un caso?',
      '¿Cómo busco un caso por el código de la persona?',
      '¿Cómo marco un caso como escrito en la app?',
    ],
    pasos: [
      'Abre «Casos» en el menú, debajo de Tickets.',
      'Busca por número, código, nombre o tema, o toca «Abrir caso».',
      'Abre el caso con el botón «Ver y anotar el caso de» y el nombre de la persona.',
      'En «Anotar un paso», escribe arriba lo que la persona debe saber y abajo la nota interna.',
      'Si necesitas algo de la persona, elige «esperando al Gerente» y escribe qué le toca hacer.',
      'Al terminar, toca «Cerrar el caso de» con su nombre y escribe el problema, la causa y la solución.',
    ],
    nota: 'Nunca escribas en la parte de arriba algo que la persona no deba leer: sale tal cual en su correo.',
  },
  en: {
    id: 'cases',
    titulo: 'Cases: what each manager asks for, with its number and without losing the thread',
    resumen:
      'Everything a Zone Manager, an Operations Manager or a Fleet Partner asks for is a numbered case. Here you open it, write down each step and close it. What you write on top reaches the person; the internal note never leaves.',
    explicacion: [
      'Each manager has a code by city: the city’s letters and a number. It is assigned automatically and never repeats. Each case has its own number, which never repeats either and is in the subject of every email. With the code or the number you find everything in the search box at the top.',
      'The list shows open cases first, and among them the one that has gone the longest without moving. Each card shows the city, who asked, who it is about, who is handling it and how long it has been idle. At the top you can filter by city and by status.',
      'A case that goes more than 24 hours without moving is marked “Over 24 h without moving” and raises the red counter in the menu. The team also gets an email, once per case.',
      'To open a case click “Open case,” choose the person asking and write a short summary. If it is about a driver, a customer or a business, enter their name or phone number: the case is linked to their account and also shows on their profile.',
      'Writing down a step has two parts, and this is the most important thing on this screen. The top one, “The person who asked sees this,” goes to their email and their panel: what we understood, what we did, what is left and what they need to do. Write it in plain words, with no tables or technical terms.',
      'The bottom one, “Internal note,” is for the team only and is never sent. That is where the technical part goes: what was checked, what query was run, what change was shipped.',
      'A case has four statuses: received, in progress, waiting for the manager, and solved. To move it to “waiting for the manager” you must tell them what they need to do; otherwise the screen will not let you save.',
      'When the person replies to the email, the reply lands in the case on its own and the case goes back to “in progress.” If they attach a screenshot, it is saved below their note. Camila replies in the same thread with where the case really stands, using only the part the person can see.',
      'To close a case click the button that says “Close” with the person’s name. You must write what the problem was, what caused it and how it was solved, with a topic in a few words. Write that with no names, phone numbers or ID numbers, because it is used for the next case like it.',
      'If the case has an affected account, when closing you can write them a notice. It reaches them through their app and their confirmed email. If you leave it empty, they are not notified.',
      'The “What we learned” tab groups closings by topic and by country. When the same topic is closed three times, it goes up to the queue to be fixed at the root and the team gets a notice. When you open a similar case, the screen shows how it was solved last time.',
      'Team members who work only some cities see and touch only the cases of those cities.',
      'Work sessions also open, update and close cases through their own door. That is why you will sometimes see a step written by a session, with its name.',
      'If the person who asked for the case, or the affected account, asked us not to use their data with AI, work sessions can’t see that case or write to them: someone on the team handles it from this screen. The person makes that request themselves, including by replying to their case email, and it is removed in their conversation with Camila. They also can’t see a case where the manager wrote from a page opened inside the app without the app permission: an internal note says so, and you handle it from here.',
      'The system adds the “Written in the app” mark on its own when it sees the manager write inside the app. Cases that came in through “My cases” before this change went live in production don’t have it: you mark them. In the list, open the “Status” filter and choose “From “My cases,” no app mark”: it shows open and resolved ones. Open each one with “View and update” (or “View,” if it is resolved), and in the first box click “Mark …’s case as written in the app: it won’t go out through the automated doors.” Confirm. At the top it says in green “Case C-… marked as written in the app. It no longer goes out through the automated doors,” and the case carries the “Written in the app” mark. The person gets nothing.',
      'If you marked it by mistake, click “Remove the “written in the app” mark from …’s case” in the same place. The internal note keeps who added it and who removed it. The one the system added can’t be removed. If the manager gave permission in the app, work sessions do see their cases, even with the mark. That list also shows cases written from a browser: you don’t have to mark those if you know for sure; if in doubt, mark them.',
    ],
    capturas: [
      cap(
        'lista',
        'en',
        'The “Cases” screen of the operations panel: the search box, the filter by status (and by city when there is more than one), the “Open case” button and the cards of open cases, one of them marked “Over 24 h without moving.”',
        'Open cases, with the one idle the longest on top.',
      ),
      cap(
        'detalle',
        'en',
        'The detail of a case: “What the person who asked sees” with each step, and separately “Internal note (never sent)” with the team’s notes.',
        'The two layers, kept apart: what the person sees and the internal note.',
      ),
      cap(
        'paso',
        'en',
        'The form to write down a step: on top “The person who asked sees this” with what we understood, what we did, what is left and what they need to do; below, “Internal note,” for the team only.',
        'On top, what reaches the person. Below, what stays with the team.',
      ),
      cap(
        'cerrar',
        'en',
        'The form to close a case: what we did, and “What we learned” with what the problem was, what caused it, how it was solved and the topic in a few words.',
        'Closing asks for the problem, the cause and the solution.',
      ),
      cap(
        'aprendido',
        'en',
        'The “What we learned” tab: solved topics by country, with how many times each happened and which ones went up to the queue.',
        'What we learned, by topic and by country.',
      ),
      cap(
        'filtro-app',
        'en',
        'The “Cases” screen with the “Status” filter set to “From “My cases,” no app mark” and the card of a case to mark.',
        'Cases that came in through “My cases” and don’t have the mark yet.',
      ),
      cap(
        'marcar-app',
        'en',
        'The first box of a case, with the button “Mark Alex Carter’s case as written in the app: it won’t go out through the automated doors.”',
        'The button to mark it is in the first box of the case.',
      ),
      cap(
        'marcado-app',
        'en',
        'The same case, now marked: at the top, in green, the notice that it no longer goes out through the automated doors; in the box, the “Written in the app” mark and the button to remove it.',
        'This is how it looks once marked, with the button to remove the mark.',
      ),
    ],
    preguntas: [
      'Where do I see what a Manager asked for?',
      'How do I open a case?',
      'Which part of what I write reaches the person?',
      'What is the internal note?',
      'Why does a case show in red?',
      'What do I need to write to close a case?',
      'How do I search for a case by the person’s code?',
      'How do I mark a case as written in the app?',
    ],
    pasos: [
      'Open “Cases” in the menu, below Tickets.',
      'Search by number, code, name or topic, or click “Open case.”',
      'Open the case with the “View and update” button that has the person’s name.',
      'Under “Add an update,” write on top what the person needs to know and below the internal note.',
      'If you need something from the person, choose “waiting for the manager” and write what they need to do.',
      'When done, click “Close” with their name and write the problem, the cause and the solution.',
    ],
    nota: 'Never write on the top part anything the person should not read: it goes to their email exactly as written.',
  },
};
