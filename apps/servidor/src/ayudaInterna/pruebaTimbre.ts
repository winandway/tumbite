import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-PRUEBA-TIMBRE (17 dic 2026, Richard por Gerencia) — todos los países. «Probar timbre de la zona»,
 * dentro de Operación de ciudad. Ayuda INTERNA (no va a Docs públicos). Capturas:
 * scripts/recorrido/capturas-prueba-timbre.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `prueba-timbre-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const pruebaTimbreAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'ring-test',
    titulo: 'Probar el timbre de una ciudad',
    resumen:
      'Manda una oferta de PRUEBA a cada conductor de una ciudad con Moto o Carro activo, conectado o no, y te dice quién la recibió. Quien toca «Aceptar» queda verificado: «Me llegó». No es un viaje: nadie cobra ni paga nada.',
    explicacion: [
      'Dónde está: Operación → «Operación de ciudad», arriba, justo debajo de la ciudad. Elige la ciudad, elige Moto o Carro y toca «Probar timbre de la zona». La pantalla pide que confirmes, porque a cada conductor le va a sonar el celular.',
      'Qué recibe el conductor: una oferta normal, con su aviso, su sonido y su pantalla de oferta, que dice «PRUEBA DE TIMBRE · toca Aceptar para confirmar que te llegó». No lleva precio. Funciona con las apps que ya tienen instaladas: no hay que actualizar nada.',
      'Qué NO es: no es un viaje. No se crea un viaje, ni un cobro, ni una comisión, ni un bono, ni se mueve su tasa de aceptación ni su estado. Si la ignora o la rechaza, tampoco cuenta en su contra, y nunca aparece en su historial de viajes ni en las métricas.',
      'A quién no se le manda: a quien está en un viaje o tiene una oferta real abierta. Si una oferta real le llega mientras la prueba está abierta, la real manda y la prueba no se muestra. Cada conductor recibe una prueba cada 24 horas; quien ya tocó «Aceptar» queda verificado y no vuelve a recibirla ese día.',
      'Cómo leer el resultado: cada conductor sale con uno de estos resultados. «Me llegó»: tocó Aceptar (o Rechazar) y dice a los cuántos segundos. «En su pantalla»: la app la mostró y todavía no tocó. «No respondió»: no hay señal de que haya llegado. «Aviso llegó, la app no la mostró»: el celular recibió el aviso pero la oferta no apareció; casi siempre es la app cerrada o sin internet, o el sonido apagado. «El aviso falló»: el servicio de avisos no pudo entregarla (por ejemplo, la app ya no está en ese celular). «Sin aviso registrado»: no tiene un celular con avisos; que abra Divoox Driver y toque «Permitir». «En un viaje u oferta»: no se le probó para no estorbar.',
      'Qué más dice cada fila: si está conectado o no y hace cuánto se le vio, la versión de su app, si su celular tiene el tono largo de oferta y cómo fue el aviso (entregado, esperando recibo o fallo con su motivo). El servidor no puede saber si el sonido está apagado en el celular: si el aviso llegó y la oferta no apareció, eso es lo primero que hay que revisar.',
      'Un conductor desconectado recibe el aviso y el sonido, pero su app no trae ofertas hasta que se conecta. Si toca el aviso y se conecta, la prueba todavía puede estar abierta.',
      'Para probar a UNA sola persona usa «Mandar carrera de prueba», en Cuentas trabadas o en la ficha del conductor. Su resultado sale ahí, no en esta lista de la ciudad.',
      'Repetir solo a los que faltan: manda otra prueba únicamente a quienes ya la tuvieron y no confirmaron. Nunca a quien ya confirmó, a quien tiene una abierta o a quien recibió una hace menos de un minuto. Es la única forma de mandar una segunda prueba el mismo día.',
      'La prueba sale de a poco: unos 30 conductores por minuto, no todos de golpe. Así los celulares no abren la app a la vez y no se satura la base (el 17 de diciembre una prueba a 84 conductores de golpe la saturó, y con tandas de 15 cada 3 segundos todavía se cayó unos segundos). En una ciudad grande tarda varios minutos en llegarle a todos (unos 10 en Valencia): los que esperan su turno salen «En cola» y la pantalla dice cuántos faltan. Déjala abierta: mientras haya gente en cola, ella misma pide seguir. Si la cierras, lo que quedó en cola se manda cuando la vuelvas a abrir, y lo que espera más de 40 minutos se descarta.',
      'La prueba dura lo mismo que una oferta real de ese servicio (la que se fija en Configuración, «Segundos para aceptar un viaje»), contados desde que le toca su turno. La pantalla se actualiza sola cada pocos segundos mientras haya pruebas abiertas o en cola.',
      'Esta prueba masiva es una herramienta de soporte. La prueba normal la hace cada conductor por su cuenta, apenas lo aprobamos: al abrir Divoox Driver conectado ve «Vamos a probar que te lleguen los viajes», toca «Hacer la prueba», espera 20 segundos con una cuenta regresiva y le llega la oferta de prueba. Nunca le llega si está desconectado. Puede repetirla cuando quiera desde Cuenta, en «Probar el timbre»; hasta 8 veces al día, con 20 segundos de espera entre una y otra.',
      'Dónde se ve el resultado de esa prueba: en la ficha del conductor (Verificaciones), una línea «Timbre»: «probado» con la fecha y los segundos que tardó en aceptar, «falló» con el motivo y qué revisar (notificaciones, sonido, ahorro de batería o internet), o «sin probar». También cuenta la prueba que le hiciste desde Operación de ciudad. Un conductor con «falló» necesita una llamada o un mensaje tuyo antes de su primer viaje.',
      'Quién puede hacerlo: quien tiene permiso de soporte sobre conductores; cada envío queda en la auditoría con quién, en qué ciudad y a cuántos.',
    ],
    capturas: [
      cap(
        'boton',
        'es',
        'La tarjeta «Probar timbre de la zona» de Operación de ciudad con el selector de servicio, los botones «Probar timbre de la zona» y «Repetir solo a los que faltan» y la pregunta de confirmación.',
        'El botón, con su confirmación antes de mandar.',
      ),
      cap(
        'resultado',
        'es',
        'El resultado de la prueba por conductor: quién confirmó y en cuántos segundos, quién no respondió, quién no tiene aviso y la versión de su app.',
        'El resultado de cada conductor, con la versión de su app.',
      ),
    ],
    preguntas: [
      '¿Cómo sé si a los conductores de una ciudad les suena el timbre de las ofertas?',
      '¿Qué hago con un conductor que no respondió la prueba?',
      '¿Por qué un conductor sale «Aviso llegó, la app no la mostró»?',
    ],
    pasos: [
      'Abre Operación → «Operación de ciudad» y elige la ciudad.',
      'En «Probar timbre de la zona» elige Moto o Carro y toca «Probar timbre de la zona».',
      'Confirma con «Sí, mandar». A los conductores les llega una oferta de prueba.',
      'Mira el resultado: los que tocaron «Aceptar» salen «Me llegó».',
      'Llama a quien no respondió o no tiene aviso, y cuando lo arreglen toca «Repetir solo a los que faltan».',
    ],
    nota: 'La prueba no cuesta nada ni cambia nada de los conductores: se puede hacer cuando haga falta, una vez al día por conductor.',
  },
  en: {
    id: 'ring-test',
    titulo: 'Test a city’s ring',
    resumen:
      'Sends a TEST offer to every driver in a city with Moto or Car on, online or not, and tells you who got it. Anyone who taps “Accept” is verified: “Got it.” It is not a ride: nobody is paid or charged.',
    explicacion: [
      'Where it is: Operations → “City operations,” at the top, right below the city. Choose the city, choose Moto or Car and click “Test the zone’s ring.” The screen asks you to confirm, because every driver’s phone is going to ring.',
      'What the driver gets: a normal offer, with its notification, its sound and its offer screen, which says “RING TEST · tap Accept to confirm you got it.” It has no price. It works with the apps they already have installed: nothing needs updating.',
      'What it is NOT: it is not a ride. No ride, charge, commission or bonus is created, and their acceptance rate and status don’t move. If they ignore or decline it, it doesn’t count against them either, and it never shows in their ride history or in the metrics.',
      'Who it is not sent to: anyone on a ride or with a real offer open. If a real offer reaches them while the test is open, the real one wins and the test isn’t shown. Each driver gets one test every 24 hours; anyone who tapped “Accept” is verified and doesn’t get it again that day.',
      'How to read the result: each driver shows one of these results. “Got it”: they tapped Accept (or Decline) and it says after how many seconds. “On their screen”: the app showed it and they haven’t tapped yet. “No response”: there is no sign it arrived. “Notification arrived, the app didn’t show it”: the phone got the notification but the offer didn’t appear; it’s almost always the app closed or offline, or the sound off. “Notification failed”: the notification service couldn’t deliver it (for example, the app is no longer on that phone). “No notification on file”: they don’t have a phone with notifications; they should open Divoox Driver and tap “Allow.” “On a ride or an offer”: not tested, so we don’t get in the way.',
      'What else each row says: whether they are online and how long ago they were seen, their app version, whether their phone has the long offer tone, and how the notification went (delivered, awaiting receipt, or failed with its reason). The server can’t know whether the sound is off on the phone: if the notification arrived and the offer didn’t show, check that first.',
      'An offline driver gets the notification and the sound, but their app doesn’t fetch offers until they go online. If they tap the notification and go online, the test may still be open.',
      'To test ONE person use “Send test ride,” in Stuck accounts or on the driver’s profile. Its result shows there, not on this city list.',
      'Repeat only to those missing: sends another test only to those who already had one and didn’t confirm. Never to someone who already confirmed, who has one open, or who got one less than a minute ago. It is the only way to send a second test on the same day.',
      'The test goes out a little at a time: about 30 drivers per minute, not all at once. That way the phones don’t open the app together and the database isn’t overloaded (on December 17 a test to 84 drivers at once overloaded it, and batches of 15 every 3 seconds still knocked it over for a few seconds). In a big city it takes several minutes to reach everyone (about 10 in Valencia): those waiting for their turn show “In line” and the screen says how many are left. Leave it open: while people are in line, it asks to continue by itself. If you close it, whatever stayed in line goes out when you open it again, and anything that waits more than 40 minutes is dropped.',
      'The test lasts as long as a real offer for that service (the value set in Settings, “Seconds to accept a ride”), counted from when their turn comes. The screen refreshes by itself every few seconds while tests are open or in line.',
      'This bulk test is a support tool. The normal test is done by each driver on their own, as soon as we approve them: when they open Divoox Driver online they see “Let’s test that trips reach you,” tap “Do the test,” wait 20 seconds with a countdown and the test offer arrives. It never reaches them if they are offline. They can repeat it any time from Account, in “Test the ring,” up to 8 times a day, with 20 seconds between tries.',
      'Where you see that test’s result: on the driver’s file (Verifications), a “Ring test” line: “tested” with the date and how many seconds they took to accept, “failed” with the reason and what to check (notifications, sound, battery saver or internet), or “not tested.” The test you ran from City operations counts too. A driver with “failed” needs a call or a message from you before their first trip.',
      'Who can do it: people with support permission over drivers; every send is kept in the audit log with who, in which city and to how many.',
    ],
    capturas: [
      cap(
        'boton',
        'en',
        'The “Test the zone’s ring” card in City operations with the service selector, the “Test the zone’s ring” and “Repeat only to those missing” buttons and the confirmation question.',
        'The button, with its confirmation before sending.',
      ),
      cap(
        'resultado',
        'en',
        'The test result per driver: who confirmed and after how many seconds, who didn’t respond, who has no notification and their app version.',
        'Each driver’s result, with their app version.',
      ),
    ],
    preguntas: [
      'How do I know whether drivers in a city hear the offer ring?',
      'What do I do about a driver who didn’t respond to the test?',
      'Why does a driver show “Notification arrived, the app didn’t show it”?',
    ],
    pasos: [
      'Open Operations → “City operations” and choose the city.',
      'In “Test the zone’s ring” choose Moto or Car and click “Test the zone’s ring.”',
      'Confirm with “Yes, send.” Drivers get a test offer.',
      'Check the result: those who tapped “Accept” show “Got it.”',
      'Call anyone who didn’t respond or has no notification, and when they fix it click “Repeat only to those missing.”',
    ],
    nota: 'The test costs nothing and changes nothing on the drivers’ accounts: you can run it whenever it’s needed, once a day per driver.',
  },
};
