import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CREDITO-SOLO-GRAVES (26 dic 2026, Richard por Gerencia) — todos los países. Por qué un conductor
 * tiene el crédito para comisiones apagado: solo las señales graves lo apagan; los avisos normales de
 * un viaje quedan anotados y no lo tocan. Ayuda INTERNA (nunca va a Docs públicos). Las capturas las
 * saca scripts/recorrido/capturas-credito-apagado.mjs: en español con El Vigía, en inglés con Novi.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `credito-apagado-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const creditoApagado: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'driver-credit-turned-off',
    titulo: 'Por qué un conductor tiene el crédito apagado',
    resumen:
      'Divoox le presta al conductor la comisión de una carrera cuando su saldo no alcanza. Ese crédito se apaga solo por una señal grave de fraude o por un freno de dinero. Los avisos normales de un viaje quedan anotados y no lo apagan. La tabla «Crédito apagado» dice quién lo tiene apagado, por qué y cuándo vuelve.',
    explicacion: [
      'Dónde se ve: en «Saldo de conductores», elige la ciudad y baja a «Crédito para comisiones». Debajo de «Quién debe» está «Crédito apagado», con los conductores de esa ciudad que hoy no tienen crédito.',
      'Qué apaga el crédito 30 días (señales graves): fraude con regalos o con saldo de regalo, fraude con invitados o con clientes propios, saldo promocional repetido del mismo Gerente, un pasajero que avisó que no iba en el vehículo y «No se presentó» marcado en un viaje que antes tuvo otro conductor.',
      'Qué lo apaga hasta que se resuelva: un retiro por pago móvil pendiente (vuelve cuando el retiro se paga o se anula), un viaje con regalo en revisión (vuelve cuando el equipo lo resuelve; si ese viaje dejó además una señal grave, como un viaje sin moverse, la señal lo mantiene apagado sus 30 días aunque el regalo se apruebe) y la pausa por el corte semanal de una flota (vuelve cuando paga la semana).',
      'Qué NO lo apaga (avisos normales): el pasajero se bajó antes del destino, «Llegué» marcado lejos del punto, un viaje iniciado lejos de la recogida, un paso guardado sin señal, un cargo por espera o cancelación en revisión, un viaje que el equipo cerró como hecho y el aviso de un bono de bienvenida pendiente. Quedan anotados para revisión y la columna «Avisos anotados» dice cuántos lleva.',
      'La columna «Vuelve»: con una señal grave dice el día en que se cumplen los 30 días. Con cualquier otro freno dice «Al resolverse». Si tiene las dos cosas, dice «Al resolverse, y no antes del» con ese día.',
      'Quién más lo ve: el Gerente de Zona ve la misma tabla, solo con los conductores de su zona, en Pagos de su panel.',
      'Quién no aparece: un conductor que nunca tuvo saldo todavía no tiene crédito (el crédito es para seguir trabajando cuando el saldo se acaba) y no sale en la tabla. Tampoco sale nadie si el límite de la ciudad está en cero: ahí el crédito está apagado para todos.',
      'El 26 de diciembre de 2026 se cambió la regla: antes cualquier aviso apagaba el crédito. Ese día el sistema dejó anotado a quién le volvió, y la línea de arriba de la tabla dice cuántos fueron.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'es',
        'La tarjeta «Crédito para comisiones» de El Vigía en «Saldo de conductores»: el límite por conductor, «Quién debe» y debajo «Crédito apagado» con dos conductores y sus motivos.',
        'El crédito de la ciudad: el límite, quién debe y quién lo tiene apagado.',
      ),
      cap(
        'tabla',
        'es',
        'La tabla «Crédito apagado»: un conductor con una señal grave («El pasajero avisó que no iba en el vehículo»), el día en que vuelve y dos avisos anotados; y otro con un retiro por pago móvil pendiente, que vuelve al resolverse.',
        'Cada conductor con su motivo, cuándo vuelve y cuántos avisos normales lleva.',
      ),
    ],
    preguntas: [
      '¿Por qué un conductor no puede tomar carreras si le falta saldo para la comisión?',
      '¿Por qué tiene el crédito apagado?',
      '¿Cuándo le vuelve el crédito?',
      '¿Marcar «Llegué» lejos le quita el crédito?',
      '¿El Gerente de Zona puede ver por qué se le apagó el crédito a un conductor?',
    ],
    pasos: [
      'Abre «Saldo de conductores» y elige la ciudad del conductor.',
      'Baja a «Crédito para comisiones» y busca al conductor en «Crédito apagado».',
      'Lee el motivo. Si es una señal grave, mira cuál fue y el día en que vuelve.',
      'Si es un retiro pendiente o un regalo en revisión, resuélvelo en su bandeja: el crédito vuelve solo, salvo que también tenga una señal grave.',
      'Si el conductor no está en la tabla y no tiene crédito, revisa si alguna vez tuvo saldo y el límite de la ciudad.',
    ],
    nota: 'Nada de esto mueve dinero: el crédito se enciende o se apaga. Para levantar una señal grave antes de los 30 días hace falta que Gerencia la revise; no se borra a mano.',
  },
  en: {
    id: 'driver-credit-turned-off',
    titulo: 'Why a driver has credit turned off',
    resumen:
      'Divoox lends a driver the fee for a ride when their balance runs short. That credit turns off only for a serious fraud flag or a money hold. Routine ride notices are logged and don’t turn it off. The “Credit turned off” table says who has it off, why, and when it comes back.',
    explicacion: [
      'Where to see it: in “Driver balance,” pick the city and scroll to “Credit for fees.” Under “Who owes” is “Credit turned off,” with the drivers in that city who have no credit today.',
      'What turns credit off for 30 days (serious flags): fraud with gifts or gift balance, fraud with invites or own customers, repeated promotional balance from the same manager, a rider who reported they were not in the vehicle, and “No-show” marked on a ride another driver had before.',
      'What turns it off until it’s resolved: a gift ride under review (it comes back when the team resolves it; if that ride also left a serious flag, such as a ride with no movement, the flag keeps it off for its 30 days even if the gift is approved) and a pause from a fleet’s weekly cut-off (it comes back when the week is paid).',
      'What does NOT turn it off (routine notices): the rider got off before the drop-off, “Arrived” marked far from the pickup, a ride started far from the pickup, a step saved offline, a wait or cancellation fee under review, a ride the team closed as done, and the notice of a pending welcome bonus. They are logged for review and the “Logged notices” column says how many there are.',
      'The “Comes back” column: with a serious flag it shows the day the 30 days end. With any other hold it says “Once resolved.” With both, it says “Once resolved, and not before” with that day.',
      'Who else sees it: the Zone Manager sees the same table, only with the drivers in their zone, under Payments in their panel.',
      'Who doesn’t appear: a driver who never had a balance doesn’t have credit yet (credit is for working on when the balance runs out) and isn’t in the table. No one appears either if the city’s limit is zero: there, credit is off for everyone.',
      'On December 26, 2026 the rule changed: before, any notice turned credit off. That day the system logged who got it back, and the line above the table says how many.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'en',
        'The “Credit for fees” card for Novi in “Driver balance”: the limit per driver, “Who owes,” and below it “Credit turned off” with two drivers and their reasons.',
        'The city’s credit: the limit, who owes, and who has it turned off.',
      ),
      cap(
        'tabla',
        'en',
        'The “Credit turned off” table: one driver with a serious flag (“The rider reported they were not in the vehicle”), the day it comes back and two logged notices; and another with a gift ride under review, which comes back once resolved.',
        'Each driver with their reason, when it comes back, and how many routine notices they have.',
      ),
    ],
    preguntas: [
      'Why can’t a driver take rides when they’re short on balance for the fee?',
      'Why is their credit turned off?',
      'When does their credit come back?',
      'Does marking “Arrived” far away take their credit?',
      'Can the Zone Manager see why a driver’s credit was turned off?',
    ],
    pasos: [
      'Open “Driver balance” and pick the driver’s city.',
      'Scroll to “Credit for fees” and find the driver under “Credit turned off.”',
      'Read the reason. If it’s a serious flag, check which one and the day it comes back.',
      'If it’s a gift ride under review, resolve it in its queue: credit comes back by itself, unless they also have a serious flag.',
      'If the driver isn’t in the table and has no credit, check whether they ever had a balance and the city’s limit.',
    ],
    nota: 'None of this moves money: credit turns on or off. Lifting a serious flag before the 30 days needs management to review it; it is never deleted by hand.',
  },
};
