import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-COPIA-A-SU-HORA (16 dic 2026, fase cero F0-9) — todos los países. «Copia de la base» en
 * Configuración: la última copia completa, la que va en curso y el interruptor del reloj.
 * Ayuda INTERNA (no va a Docs públicos). Capturas: scripts/recorrido/capturas-copia-base.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `copia-base-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const copiaBaseAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'database-backup',
    titulo: 'Copia de la base: a su hora, completa y vigilada',
    resumen:
      'Cada día, a las 08:00 UTC, se guarda una copia completa de la base. Aquí ves la última, la que va en curso y el interruptor que decide quién la empieza.',
    explicacion: [
      'Dónde está: Configuración, tarjeta «Copia de la base». Dice si la copia está al día, cuándo empezó y terminó la última copia completa, cuántas tablas y filas guardó y quién la hizo (el reloj, GitHub o el equipo a mano).',
      'Cuándo se hace: todos los días a las 08:00 UTC en punto (las 3 de la madrugada en Miami, las 4 en Venezuela). La empieza el reloj de cada minuto y avanza por partes, unos segundos cada minuto, hasta terminar; así nunca frena al resto del sistema. El reloj de GitHub la sigue pidiendo de respaldo: si a esa hora todavía no hay copia, la hace él.',
      'Qué se guarda: cada tabla de la base, menos las sesiones abiertas (por seguridad). Una tabla grande se guarda en varias partes. Al terminar, la copia lleva su marca de «completa»: una copia cortada a la mitad nunca cuenta como buena. Se guardan los últimos 30 días.',
      'Cuándo se pone en rojo: si pasan más de 25 horas sin una copia completa. Entonces la salud del sistema marca la copia en rojo y el equipo recibe el aviso por correo y por SMS. El sitio sigue funcionando: es un aviso para actuar, no una caída.',
      'El interruptor: encendido (lo normal), la copia la empieza el reloj a su hora. Apagado, queda solo el reloj de GitHub, como antes, que a veces se atrasa horas. Se apaga solo si el equipo técnico lo pide.',
      'Restaurar: en el sitio de pruebas se ensaya con la guía técnica del repositorio. En producción nunca se restaura desde aquí: se hace a mano, con el equipo técnico y Gerencia delante.',
      'Quién lo cambia: cualquiera del equipo con permiso de configuración. Quien solo puede ver, ve el interruptor sin poder tocarlo.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'es',
        'La tarjeta «Copia de la base» de Configuración: «Al día» en verde, la última copia completa con su hora de inicio y de fin, cuántas tablas y filas guardó, y el interruptor encendido.',
        'La última copia completa y el interruptor del reloj.',
      ),
      cap(
        'apagado',
        'es',
        'La misma tarjeta con el interruptor apagado y el mensaje verde «Apagado. La copia queda solo con el reloj de GitHub».',
        'Apagado, la copia la pide solo GitHub, como antes.',
      ),
    ],
    preguntas: [
      '¿Cuándo fue la última copia de la base?',
      '¿Por qué la copia de la base está en rojo?',
      '¿A qué hora se hace la copia de la base?',
      '¿Quién empieza la copia de la base?',
    ],
    pasos: [
      'Abre Configuración y baja a «Copia de la base».',
      'Mira el estado: «Al día» en verde es lo normal.',
      'Si dice «Atrasada», avisa al equipo técnico con la hora de la última copia completa.',
      'Solo si el equipo técnico lo pide, toca el interruptor para apagarlo o encenderlo y espera el mensaje verde.',
    ],
    nota: 'Una copia en rojo no tumba el sitio, pero se atiende el mismo día: sin copia reciente, un daño en la base no tendría de dónde volver.',
  },
  en: {
    id: 'database-backup',
    titulo: 'Database backup: on time, complete and monitored',
    resumen:
      'Every day at 08:00 UTC a full copy of the database is saved. Here you see the last one, the one in progress and the switch that decides who starts it.',
    explicacion: [
      'Where it is: Settings, “Database backup” card. It shows whether the backup is up to date, when the last full copy started and finished, how many tables and rows it saved and who made it (the clock, GitHub or the team by hand).',
      'When it runs: every day at exactly 08:00 UTC (3 a.m. in Miami). The every-minute clock starts it and moves forward in parts, a few seconds each minute, until it finishes, so it never slows down the rest of the system. The GitHub clock still asks for it as a backup: if there is no copy by then, it makes one.',
      'What is saved: every table in the database except open sessions (for security). A large table is saved in several parts. When it finishes, the copy is marked “complete”: a copy cut off halfway never counts as good. The last 30 days are kept.',
      'When it turns red: if more than 25 hours go by without a full copy. The system health check then shows the backup in red and the team gets an alert by email and text message. The site keeps working: it is a call to act, not an outage.',
      'The switch: on (the normal setting), the clock starts the copy on time. Off, only the GitHub clock asks for it, as before, and it sometimes runs hours late. Turn it off only if the tech team asks.',
      'Restoring: on the test site it is rehearsed with the technical guide in the repository. In production it is never restored from here: it is done by hand, with the tech team and Management present.',
      'Who can change it: anyone on the team with configuration permission. People who can only view see the switch but cannot use it.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'en',
        'The “Database backup” card in Settings: “Up to date” in green, the last full copy with its start and end time, how many tables and rows it saved, and the switch turned on.',
        'The last full copy and the clock switch.',
      ),
      cap(
        'apagado',
        'en',
        'The same card with the switch turned off and the green message “Off. Only the GitHub clock makes the copy.”',
        'When off, only GitHub asks for the copy, as before.',
      ),
    ],
    preguntas: [
      'When was the last database backup?',
      'Why is the database backup red?',
      'What time does the database backup run?',
      'Who starts the database backup?',
    ],
    pasos: [
      'Open Settings and scroll to “Database backup.”',
      'Check the status: “Up to date” in green is normal.',
      'If it says “Late,” let the tech team know the time of the last full copy.',
      'Only if the tech team asks, click the switch to turn it off or on and wait for the green message.',
    ],
    nota: 'A red backup does not take the site down, but it is handled the same day: without a recent copy, damage to the database would have nothing to go back to.',
  },
};
