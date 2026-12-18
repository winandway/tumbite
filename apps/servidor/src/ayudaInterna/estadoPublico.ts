import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-PAGINA-ESTADO (15 dic 2026) — todos los países. «Estado público» del superadmin: lo que ve el
 * público en divoox.com/status, la detección automática, y cómo se publica un incidente con sus
 * actualizaciones. Ayuda INTERNA (no va a Docs públicos). Capturas: scripts/docs/capturas-estado-publico.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `estado-publico-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const estadoPublico: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'public-status',
    titulo: 'Estado público (la página de estado)',
    resumen:
      'Aquí se maneja lo que el público ve en divoox.com/status: la franja verde, amarilla o roja, los incidentes con cada actualización, el mantenimiento programado y el historial de 90 días.',
    explicacion: [
      'Dónde está: en el menú, en Operación, «Estado público». Lo ve quien tiene permiso de monitoreo; publicar, corregir y borrar pide permiso de configuración.',
      'La franja: verde cuando todo funciona; amarilla cuando un servicio va lento o con errores; roja cuando hay un incidente en curso, con la hora en que empezó y un contador que corre solo; gris durante un mantenimiento. La página pública se actualiza sola cada minuto.',
      'Lo medido: cada 10 minutos el sistema mide los diez servicios con datos reales: errores de cada uno (25 en cinco minutos = amarillo; 100 = rojo), base de datos ocupada (un solo error ya la pinta amarilla), viajes y pedidos que se quedan sin conductor (despacho; un solo viaje ofrecido a muchos conductores cuenta como uno), conductores conectados sin ubicación (GPS), mensajes y avisos que no salen (notificaciones), pagos atascados, entregas de Flex atrasadas y, desde fuera, si la web responde. Al lado de cada servicio ves los números de la última medición; el público solo ve el color. Si no hay medición reciente, la página dice «Sin datos», nunca verde. Los umbrales están en el documento de la matriz del Centro de Transparencia.',
      'Lo automático: si un servicio pasa de 25 errores lo pinta amarillo y si pasa de 100, rojo; si la base de datos está muy ocupada, pinta todos. El rojo solo sale en la página si se repite en dos mediciones seguidas (diez minutos): una ráfaga de segundos sale como amarillo y se va sola. Cuando el rojo se repite y nadie abrió un incidente, el sistema abre uno solo («Abierto por el sistema»); al pasar a «Vigilando» tras 10 minutos sin errores la página baja a amarillo, y lo resuelve tras 15 minutos limpios. Si el equipo escribe una actualización, el sistema ya no lo toca: lo cierra el equipo.',
      'Quién se entera: cuando la página entra en amarillo (dos mediciones seguidas) o en rojo (una sola), el equipo recibe un correo de avisos de «sistema» con el servicio, lo que se midió y desde qué hora, y un aviso en la campana; si es rojo, también un SMS. Llega otro al volver a verde, nunca uno cada 10 minutos. Para recibirlo: Equipo interno → «Mis avisos por correo» → Sistema.',
      'El color de cada barra diaria: verde si no pasó nada; amarillo si hubo lentitud, una caída corta o un incidente menor; rojo SOLO si un servicio central (la app, Driver, Merchant, despacho, pagos, la web o la base) estuvo caído de forma confirmada 30 minutos o más ese día. Es el estándar de Statuspage (GitHub, Cloudflare): el color sale del peor incidente confirmado, no de sumar minutos sueltos. GPS, notificaciones y Flex llegan a amarillo como máximo.',
      'Las publicaciones de la plataforma NO salen en la página pública (como en GitHub, Stripe y Uber): quedan en «Publicaciones recientes», abajo de lo medido, solo para el equipo. El mantenimiento público es solo el que programas tú, con hora de inicio y de fin, cuando de verdad va a afectar a los usuarios.',
      'Cómo se escribe: en español y en inglés, en palabras simples, como si se lo explicaras a un cliente. Nunca nombres de proveedores, tablas, rutas ni personas del equipo: el servidor rechaza esas palabras. El botón «Textos de ejemplo» llena un texto para cada paso.',
      'Los pasos de un incidente son los de las grandes páginas de estado: Investigando, Identificado, Vigilando y Resuelto. Al marcar «Resuelto», la franja vuelve a verde y el incidente pasa al historial con su duración. Un mantenimiento va de Programado a En curso (empieza solo a su hora) y a Completado.',
      'Corregir y borrar: en el menú de tres puntos de cada incidente. «Corregir título y horas» sirve para poner la hora real de inicio o de fin. «Borrar» quita de la página algo publicado por error.',
    ],
    capturas: [
      cap(
        'ahora',
        'es',
        'La parte de arriba de «Estado público»: cómo se ve ahora la franja y lo que detecta el sistema por servicio.',
        'Arriba, cómo se ve ahora la página y lo que detecta el sistema.',
      ),
      cap(
        'nuevo',
        'es',
        'El formulario «Nuevo incidente o mantenimiento» con los títulos, los servicios afectados, la gravedad y los textos.',
        'Se escribe en los dos idiomas y se elige qué servicios afecta.',
      ),
      cap(
        'en-curso',
        'es',
        'Un incidente en curso con sus actualizaciones y el formulario para publicar la siguiente.',
        'Cada actualización dice qué estamos haciendo ahora.',
      ),
      cap(
        'celular',
        'es',
        'La pantalla «Estado público» abierta en un celular.',
        'También se usa desde el celular.',
      ),
    ],
    preguntas: [
      '¿Cómo pongo la franja roja en la página de estado?',
      '¿Cómo publico una actualización de un incidente?',
      '¿Cómo marco un incidente como resuelto?',
      '¿Cómo anuncio un mantenimiento programado?',
      '¿Por qué la página dice «rendimiento degradado» si nadie escribió nada?',
      '¿Cómo corrijo la hora de inicio de un incidente?',
    ],
    pasos: [
      'Abre «Estado público» en el menú, en Operación.',
      'En «Nuevo incidente o mantenimiento», elige el tipo y escribe el título en español y en inglés.',
      'Marca los servicios afectados y la gravedad (menor pinta amarillo; mayor o crítica, rojo en la franja de arriba; la barra del día solo se pone roja con 30 minutos o más de caída).',
      'Escribe qué pasa y qué estamos haciendo (o toca «Textos de ejemplo») y toca «Publicar en la página».',
      'Cada vez que haya novedades, elige el paso siguiente en la tarjeta del incidente y toca «Publicar actualización».',
      'Si cargas un incidente después, pon en «Hora de esta actualización» la hora en que pasó cada paso (al lado ves su hora UTC). Puedes cargarlos en cualquier orden: el incidente queda en el paso de la actualización más nueva.',
      'Cuando todo funcione, elige «Resuelto» y publícalo: la franja vuelve a verde.',
    ],
    nota: 'La página pública está en divoox.com/status (inglés) y divoox.com/es/estado (español).',
  },
  en: {
    id: 'public-status',
    titulo: 'Public status (the status page)',
    resumen:
      'This is where you manage what the public sees at divoox.com/status: the green, yellow or red banner, incidents with each update, scheduled maintenance and the 90-day history.',
    explicacion: [
      'Where it is: in the menu, under Operations, “Public status”. Anyone with monitoring permission can see it; publishing, fixing and deleting need settings permission.',
      'The banner: green when everything works; yellow when a service is slow or has errors; red when there is an incident in progress, with its start time and a counter that runs on its own; gray during maintenance. The public page refreshes by itself every minute.',
      'What is measured: every 10 minutes the system measures the ten services with real data: errors in each one (25 in five minutes = yellow; 100 = red), a busy database (a single error turns it yellow), trips and orders left without a driver (dispatch; one trip offered to many drivers counts as one), online drivers without a location (GPS), texts and alerts that fail to send (notifications), stuck payments, late Flex deliveries and, from outside, whether the website responds. Next to each service you see the numbers from the last measurement; the public only sees the color. With no recent measurement the page says “No data”, never green. The thresholds are in the Transparency Center matrix document.',
      'Automatic incidents: over 25 errors in a service turns it yellow and over 100 turns it red; if the database is very busy, it affects every service. Red only shows on the page if it repeats in two measurements in a row (ten minutes): a burst of a few seconds shows as yellow and goes away by itself. When red repeats and nobody opened an incident, the system opens one (“Opened by the system”); once it moves to “Monitoring” after 10 minutes without errors the page drops to yellow, and it resolves after 15 clean minutes. Once the team posts an update, the system leaves it alone: the team closes it.',
      'Who finds out: when the page turns yellow (two measurements in a row) or red (just one), the team gets a «system» alert email with the service, what was measured and since when, plus a notification in the bell; if it is red, also a text message. Another one arrives when it turns green again, never one every 10 minutes. To get it: Internal team → «My email alerts» → System.',
      'The color of each daily bar: green if nothing happened; yellow for slowness, a short outage or a minor incident; red ONLY if a core service (the app, Driver, Merchant, dispatch, payments, the website or the database) was confirmed down for 30 minutes or more that day. This is the Statuspage standard (GitHub, Cloudflare): the color comes from the worst confirmed incident, not from adding up loose minutes. GPS, notifications and Flex reach yellow at most.',
      'Platform releases are NOT shown on the public page (as with GitHub, Stripe and Uber): they appear under “Recent releases”, below the measurements, for the team only. Public maintenance is only what you schedule yourself, with a start and end time, when it will really affect users.',
      'How to write: in Spanish and English, in plain words, as if you were explaining it to a customer. Never provider names, tables, routes or team members: the server rejects those words. The “Sample texts” button fills in a text for each step.',
      'Incident steps are the ones used by the big status pages: Investigating, Identified, Monitoring and Resolved. When you mark it “Resolved”, the banner turns green again and the incident moves to the history with its duration. Maintenance goes from Scheduled to In progress (it starts by itself on time) and Completed.',
      'Fix and delete: in the three-dot menu of each incident. “Fix title and times” sets the real start or end time. “Delete” removes something published by mistake.',
    ],
    capturas: [
      cap(
        'ahora',
        'en',
        'The top of “Public status”: what the banner looks like now and what the system detects per service.',
        'At the top, what the page looks like now and what the system detects.',
      ),
      cap(
        'nuevo',
        'en',
        'The “New incident or maintenance” form with the titles, affected services, severity and texts.',
        'Write it in both languages and choose which services it affects.',
      ),
      cap(
        'en-curso',
        'en',
        'An ongoing incident with its updates and the form to publish the next one.',
        'Each update says what we are doing right now.',
      ),
      cap(
        'celular',
        'en',
        'The “Public status” screen open on a phone.',
        'It also works from your phone.',
      ),
    ],
    preguntas: [
      'How do I turn the status page banner red?',
      'How do I post an incident update?',
      'How do I mark an incident as resolved?',
      'How do I announce scheduled maintenance?',
      'Why does the page say “degraded performance” if nobody wrote anything?',
      'How do I fix the start time of an incident?',
    ],
    pasos: [
      'Open “Public status” in the menu, under Operations.',
      'In “New incident or maintenance”, choose the type and write the title in Spanish and English.',
      'Check the affected services and the severity (minor shows yellow; major or critical, red in the banner above; the day bar turns red only after 30 minutes or more of outage).',
      'Write what is happening and what we are doing (or tap “Sample texts”) and tap “Publish on the page”.',
      'Every time there is news, choose the next step on the incident card and tap “Publish update”.',
      'If you load an incident afterwards, set “Time of this update” to when each step happened (its UTC time shows next to it). Any order works: the incident takes the step of its newest update.',
      'When everything works, choose “Resolved” and publish it: the banner turns green again.',
    ],
    nota: 'The public page is at divoox.com/status (English) and divoox.com/es/estado (Spanish).',
  },
};
