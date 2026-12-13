import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-DIVOOX-ONE (13 dic 2026, Richard) — todos los países. Cómo se enciende Divoox One por ciudad, qué
 * gasta al día y cómo se lee la medición del piloto. Solo ayuda interna: nunca va a las Docs públicas.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `divoox-one-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const divooxOneAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'divoox-one',
    titulo: 'Divoox One: encenderlo por ciudad y vigilar su gasto',
    resumen:
      'Configuración → «Divoox One». Marcas la ciudad y queda encendido al instante. Arriba ves el gasto de hoy contra el tope fijo de 5 dólares; abajo, cómo le va al piloto en cada ciudad.',
    explicacion: [
      'Divoox One deja que el cliente pida su Moto o su Carro hablando o escribiendo. Prepara la tarjeta con el precio normal de la ciudad y el viaje solo se pide cuando la persona toca «Confirmar viaje». Eso lo exige el servidor: aunque el modelo lo intente, no puede pedir un viaje solo.',
      'Nace apagado en todas las ciudades. Se enciende marcando la casilla de la ciudad y se apaga quitándola. Cada cambio queda en la auditoría con tu nombre y la hora. Con la ciudad apagada, el cliente no ve la tarjeta y pide a mano como siempre.',
      '«Gasto de hoy» es lo que costaron hoy los mensajes al modelo, sumando todas las ciudades. El tope es de 5 dólares al día y está fijo en el código: al llegar, Divoox One se apaga solo hasta el día siguiente, el cliente ve un aviso amable y sigue pidiendo a mano. El aviso de salud del sistema también lo marca.',
      'Si aparece «El modelo intentó pedir… sin el toque de la persona», el servidor ya los negó: ningún viaje nació. Sirve para vigilar que el modelo se porte bien.',
      'La medición del piloto cubre treinta días por ciudad: cuántas frases llegaron, qué parte terminó con tarjeta, cuántas se confirmaron, cuántas se cambiaron y cuántos viajes se cancelaron, comparado con los pedidos a mano. «Viajes sin el toque de la persona» siempre tiene que decir cero.',
    ],
    capturas: [
      cap(
        'panel',
        'es',
        'Sección Divoox One de Configuración: el gasto de hoy con su barra contra 5 dólares, la casilla de la ciudad encendida, «Viajes sin el toque de la persona: cero» y la tabla de la medición del piloto.',
        'El gasto del día, el interruptor por ciudad y la medición del piloto.',
      ),
    ],
    preguntas: [
      '¿Cómo enciendo Divoox One en una ciudad?',
      '¿Cuánto gasta Divoox One al día?',
      '¿Qué pasa cuando llega al tope?',
      '¿Puede Divoox One pedir un viaje sin que el cliente lo confirme?',
    ],
    pasos: [
      'Abre Configuración y baja hasta «Divoox One».',
      'Marca la casilla de la ciudad para encenderlo; quítala para apagarlo.',
      'Revisa el gasto de hoy y la medición del piloto.',
    ],
    nota: 'Antes de encenderlo en una ciudad, comprueba que Moto o Carro ya funcionen ahí a mano.',
  },
  en: {
    id: 'divoox-one',
    titulo: 'Divoox One: turning it on by city and watching its spend',
    resumen:
      'Configuration → “Divoox One.” Check the city and it is on right away. At the top you see today’s spend against the fixed $5 cap; below, how the pilot is doing in each city.',
    explicacion: [
      'Divoox One lets customers request their Moto or Car by speaking or typing. It prepares the card with the city’s normal price, and the ride is only requested when the person taps “Confirm ride.” The server enforces this: even if the model tries, it cannot request a ride on its own.',
      'It starts off in every city. Check the city’s box to turn it on and uncheck it to turn it off. Every change is logged in the audit with your name and the time. With the city off, customers do not see the card and request by hand as usual.',
      '“Spend today” is what the model messages cost today, across all cities. The cap is $5 a day and is fixed in the code: when it is reached, Divoox One turns itself off until the next day, customers see a friendly notice and keep requesting by hand. The system health check flags it too.',
      'If you see “The model tried to request… without the person’s tap,” the server already refused them: no ride was created. It helps you watch that the model behaves.',
      'The pilot measurement covers thirty days per city: how many phrases came in, how many ended with a card, how many were confirmed, how many were changed and how many rides were canceled, compared with rides requested by hand. “Rides without the person’s tap” must always say zero.',
    ],
    capturas: [
      cap(
        'panel',
        'en',
        'Divoox One section in Configuration: today’s spend with its bar against $5, the city box turned on, “Rides without the person’s tap: zero” and the pilot measurement table.',
        'The day’s spend, the switch by city and the pilot measurement.',
      ),
    ],
    preguntas: [
      'How do I turn on Divoox One in a city?',
      'How much does Divoox One spend per day?',
      'What happens when it reaches the cap?',
      'Can Divoox One request a ride without the customer confirming?',
    ],
    pasos: [
      'Open Configuration and scroll to “Divoox One.”',
      'Check the city’s box to turn it on; uncheck it to turn it off.',
      'Review today’s spend and the pilot measurement.',
    ],
    nota: 'Before turning it on in a city, make sure Moto or Car already works there by hand.',
  },
};
