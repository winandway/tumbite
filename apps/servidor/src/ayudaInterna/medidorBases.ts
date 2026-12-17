import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-MEDIDOR-BASES (F0-4, 16 dic 2026) — todos los países. «Capacidad de las bases» en el Resumen y
 * «Topes del medidor» en Configuración. Ayuda INTERNA (no va a Docs públicos): no lleva cifras de
 * capacidad. Capturas: scripts/recorrido/capturas-medidor-bases.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `medidor-bases-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const medidorBasesAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'capacity-meter',
    titulo: 'Capacidad de las bases y topes del medidor',
    resumen:
      'Cada minuto el sistema mide cuánto pesa cada base: conductores en línea, viajes y pedidos por hora, cuentas y tamaño. Al 70 % de un tope avisa al equipo por correo y por SMS, y vuelve a avisar cuando todo baja del 60 %.',
    explicacion: [
      'Dónde está: en el Resumen, la tarjeta «Capacidad de las bases»; en Configuración, la tarjeta «Topes del medidor». Hay una base central y una por cada estado que esté encendido: cada una se mide aparte, porque si una se llena las demás siguen trabajando.',
      'Qué mide: conductores en línea (con el interruptor encendido y señal de los últimos cinco minutos), viajes y pedidos creados en la última hora, cuentas guardadas (se cuentan una vez por hora) y el tamaño de la base. Debajo dice cuántos tienen el interruptor encendido en las últimas dos horas y si la base rechazó algo por estar ocupada en el último minuto.',
      'Cómo se lee cada cifra: el número, «de» su tope, una barra y el estado con palabras: «Bien» en verde, «Cerca del tope» en ámbar desde el 70 % y «Sobre el tope» en rojo desde el 100 %. Sin tope dice «Sin tope: se cuenta y no avisa». También muestra lo más alto de las últimas 24 horas.',
      'El aviso: cuando una cifra de cualquier base llega al 70 % de su tope, el equipo recibe un correo con la base, la cifra y el porcentaje, y un SMS. Se avisa una sola vez; el siguiente correo llega cuando todo baja del 60 %. Entre el 60 y el 70 % no se avisa nada, para no mandar un aviso en cada vaivén.',
      'Los topes: los pone el equipo en Configuración, uno por medida, y valen para todas las bases. Un tope vacío cuenta la cifra sin avisar. El tamaño nace con 7 GB (avisa cerca de los 5 GB) y admite hasta 10. Los cambios valen desde la siguiente medición, en un minuto, y cada cambio queda en la auditoría con quién lo hizo y cuándo.',
      'Mirar no cambia nada: la tarjeta del Resumen mide en vivo cada minuto mientras está abierta y no escribe en la base. La historia (lo más alto de cada hora, 90 días) la guarda el reloj en la base central.',
      'Qué hacer con un aviso: mira qué base y qué cifra lo dio, revisa en el Resumen si sigue subiendo y avisa a Gerencia en el momento. Si la cifra es de conductores en línea o de viajes por hora, es la señal para repartir la carga; si es el tamaño, para preparar la limpieza de lo viejo.',
    ],
    capturas: [
      cap(
        'resumen',
        'es',
        'La tarjeta «Capacidad de las bases» del Resumen: la base central con conductores en línea, viajes y pedidos por hora, cuentas y tamaño, cada uno con su tope, su barra y su estado en palabras.',
        'Cada base con sus cifras contra su tope.',
      ),
      cap(
        'topes',
        'es',
        'La tarjeta «Topes del medidor» de Configuración con los cuatro topes, el botón «Guardar topes» y el mensaje verde de guardado.',
        'Los topes se cambian en Configuración.',
      ),
    ],
    preguntas: [
      '¿Cómo sé cuánto aguanta cada base?',
      '¿Por qué me llegó el aviso de capacidad?',
      '¿Dónde cambio los topes del medidor?',
    ],
    pasos: [
      'Abre el Resumen y busca la tarjeta «Capacidad de las bases».',
      'Mira el estado de cada cifra: «Bien», «Cerca del tope» o «Sobre el tope».',
      'Para cambiar un tope, toca «Cambiar los topes», escribe el número y toca «Guardar topes».',
    ],
    nota: 'Un aviso de capacidad no es una caída: el sitio sigue funcionando. Es la señal para actuar antes de que la base se llene.',
  },
  en: {
    id: 'capacity-meter',
    titulo: 'Database capacity and meter limits',
    resumen:
      'Every minute the system measures how much each database carries: drivers online, rides and orders per hour, accounts and size. At 70 % of a limit it alerts the team by email and text, and alerts again when everything drops below 60 %.',
    explicacion: [
      'Where it is: on the Summary, the “Database capacity” card; in Settings, the “Meter limits” card. There is a central database and one for each state that is turned on: each one is measured separately, because if one fills up the others keep working.',
      'What it measures: drivers online (switch on and a signal in the last five minutes), rides and orders created in the last hour, stored accounts (counted once an hour) and the database size. Below, it shows how many have had the switch on in the last two hours and whether the database rejected anything for being busy in the last minute.',
      'How to read each figure: the number, “of” its limit, a bar and the status in words: “Fine” in green, “Near the limit” in amber from 70 % and “Over the limit” in red from 100 %. Without a limit it says “No limit: counted, no alert.” It also shows the highest value in the last 24 hours.',
      'The alert: when a figure in any database reaches 70 % of its limit, the team gets an email with the database, the figure and the percentage, plus a text. It is sent only once; the next email arrives when everything drops below 60 %. Between 60 and 70 % nothing is sent, so the alert does not fire on every swing.',
      'The limits: the team sets them in Settings, one per measure, and they apply to every database. An empty limit counts the figure without alerting. Size starts at 7 GB (it alerts near 5 GB) and accepts up to 10. Changes apply from the next reading, within a minute, and every change is kept in the audit log with who made it and when.',
      'Looking changes nothing: the Summary card measures live every minute while it is open and writes nothing to the database. The history (the highest value of each hour, 90 days) is kept by the clock in the central database.',
      'What to do with an alert: check which database and which figure raised it, watch on the Summary whether it keeps rising, and tell Management right away. If the figure is drivers online or rides per hour, it is the signal to spread the load; if it is size, to prepare the cleanup of old data.',
    ],
    capturas: [
      cap(
        'resumen',
        'en',
        'The “Database capacity” card on the Summary: the central database with drivers online, rides and orders per hour, accounts and size, each with its limit, its bar and its status in words.',
        'Each database with its figures against its limit.',
      ),
      cap(
        'topes',
        'en',
        'The “Meter limits” card in Settings with the four limits, the “Save limits” button and the green saved message.',
        'Limits are changed in Settings.',
      ),
    ],
    preguntas: [
      'How do I know how much each database can take?',
      'Why did I get the capacity alert?',
      'Where do I change the meter limits?',
    ],
    pasos: [
      'Open the Summary and find the “Database capacity” card.',
      'Check the status of each figure: “Fine,” “Near the limit” or “Over the limit.”',
      'To change a limit, tap “Change the limits,” type the number and tap “Save limits.”',
    ],
    nota: 'A capacity alert is not an outage: the site keeps working. It is the signal to act before the database fills up.',
  },
};
