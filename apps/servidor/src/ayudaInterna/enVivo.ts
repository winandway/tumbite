import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-EN-VIVO-ZONA (0.5b-1) y C-PILOTO-TABLERO (P4), 30 nov 2026, Richard vía Gerencia — todos los
 * países. Cómo leer la pantalla «En vivo» y cómo llevar la prueba piloto de una ciudad. Solo ayuda
 * interna: nunca va a las Docs públicas (los límites del semáforo son del equipo).
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `en-vivo-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const enVivo: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'live-board',
    titulo: 'En vivo: cada zona ahora y la prueba piloto',
    resumen:
      'Operación → «En vivo» muestra cada zona en este momento con su semáforo: conductores, clientes con la app abierta, pedidos por minuto, espera y lo que se quedó sin conductor. Al elegir una zona ves su prueba piloto y das de alta a los clientes piloto con su saldo de regalo.',
    explicacion: [
      'Cada tarjeta es una zona activa o en modo piloto (las de modo piloto van primero y llevan la etiqueta «Modo piloto»). La pantalla se refresca sola cada 15 segundos mientras la tienes a la vista.',
      'Conductores: «aprobados» son los que tienen un vehículo aprobado; «conectados» los que tienen la app en línea (y cuántos en pausa); «ocupados» los que llevan un viaje o un pedido; «libres» los conectados sin pausa y sin nada en curso.',
      '«Clientes con la app abierta» cuenta a quienes abrieron la app o pidieron un precio en los últimos 15 minutos. «Pedidos por minuto» es el promedio de los últimos 15 minutos (viajes y pedidos de comida), con el total de la última hora al lado.',
      '«Espera hasta tener conductor» es el promedio de la última hora. «Esperando conductor ahora» dice cuántos están esperando en este momento y cuánto lleva el que más espera. «Sin conductor» cuenta los pedidos de la última hora que terminaron sin que nadie los tomara.',
      'El semáforo: rojo si alguien espera y no hay ningún conductor libre, si la espera pasa de diez minutos o si tres o más pedidos se quedaron sin conductor en la hora. Amarillo si la espera pasa de cinco minutos, si uno se quedó sin conductor, si no hay nadie conectado o si quedan pocos libres. Verde cuando hay conductores libres y nadie espera de más. Al lado del color va el motivo en palabras.',
      'Al tocar «Ver la prueba de esta zona» bajas a su prueba piloto: las carreras de las últimas 24 horas (pedidas, hechas, en curso, sin conductor, canceladas), los tiempos promedio (hasta tener conductor, hasta que llega y la duración del viaje) y las últimas diez carreras con su estado. Aquí se cuentan también las cuentas de prueba: es la prueba.',
      'Clientes piloto: la lista de las cuentas de prueba de esa ciudad con su saldo y cuánto de él es regalo. Con «Agregar cliente piloto» creas la cuenta con nombre, celular y, si quieres, un saldo de regalo en dólares. Hay que marcar que la persona aceptó participar. El regalo pasa por los mismos topes y el mismo libro que «Saldo de clientes»; si no pasa, la cuenta queda creada igual y la pantalla dice por qué. La persona entra a la app con su celular.',
    ],
    capturas: [
      cap(
        'zonas',
        'es',
        'La pantalla En vivo con dos zonas: cada tarjeta con su semáforo, el motivo en palabras, la etiqueta Modo piloto y los números de conductores, clientes, pedidos y espera.',
        'Cada zona con su semáforo y sus números, al momento.',
      ),
      cap(
        'prueba',
        'es',
        'La prueba piloto de una zona: las carreras de las últimas 24 horas, los tiempos promedio y las últimas carreras con su estado.',
        'La prueba de la zona: carreras, tiempos y fallos.',
      ),
      cap(
        'clientes',
        'es',
        'La lista de clientes piloto con su celular, su saldo y su regalo, y el formulario Agregar cliente piloto con la casilla del consentimiento.',
        'Los clientes piloto con su saldo, y el alta de uno nuevo.',
      ),
    ],
    preguntas: [
      '¿Dónde veo cuántos conductores hay conectados ahora en una zona?',
      '¿Qué significa el semáforo rojo de una zona?',
      '¿Cómo agrego un cliente a la prueba piloto con saldo de regalo?',
    ],
    pasos: [
      'Abre Operación → «En vivo».',
      'Mira el semáforo de cada zona y el motivo escrito al lado.',
      'Toca «Ver la prueba de esta zona» para ver sus carreras, tiempos y fallos.',
      'En «Agregar cliente piloto» escribe el nombre, el celular y el regalo, marca el consentimiento y toca «Crear cliente piloto».',
    ],
    nota: 'Si una zona se pone en rojo, lo primero es conseguir conductores conectados: llama al Gerente de Zona.',
  },
  en: {
    id: 'live-board',
    titulo: 'Live: every zone right now and the pilot',
    resumen:
      'Operations → “Live” shows every zone right now with its traffic light: drivers, customers with the app open, requests per minute, wait time and what found no driver. Choosing a zone shows its pilot, where you add pilot customers with their gift balance.',
    explicacion: [
      'Each card is an active zone or one in pilot mode (pilot-mode zones come first and carry the “Pilot mode” label). The screen refreshes on its own every 15 seconds while you are looking at it.',
      'Drivers: “approved” have an approved vehicle; “online” have the app online (and how many are paused); “busy” are on a ride or delivery; “free” are online, not paused and with nothing in progress.',
      '“Customers with the app open” counts those who opened the app or got a quote in the last 15 minutes. “Requests per minute” is the average over the last 15 minutes (rides and food orders), with the last hour’s total next to it.',
      '“Wait until a driver is assigned” is the last hour’s average. “Waiting for a driver now” says how many are waiting right now and how long the longest has waited. “No driver found” counts last hour’s requests that ended with nobody taking them.',
      'The traffic light: red if someone is waiting and no driver is free, if the wait goes over ten minutes or if three or more requests found no driver in the hour. Yellow if the wait goes over five minutes, if one request found no driver, if nobody is online or if few drivers are free. Green when drivers are free and nobody is waiting too long. The reason is written next to the color.',
      'Tapping “See this zone’s pilot” takes you to its pilot: rides in the last 24 hours (requested, completed, in progress, no driver, canceled), average times (until assigned, until the driver arrives and ride duration) and the latest ten rides with their status. Test accounts are counted here too: this is the pilot.',
      'Pilot customers: the list of that city’s test accounts with their balance and how much of it is a gift. With “Add a pilot customer” you create the account with name, mobile number and, if you want, a gift balance in US dollars. You must check that the person agreed to take part. The gift goes through the same limits and ledger as “Customer balance”; if it doesn’t pass, the account is still created and the screen says why. The person signs in to the app with their mobile number.',
    ],
    capturas: [
      cap(
        'zonas',
        'en',
        'The Live screen with two zones: each card with its traffic light, the written reason, the Pilot mode label and the driver, customer, request and wait numbers.',
        'Every zone with its traffic light and numbers, right now.',
      ),
      cap(
        'prueba',
        'en',
        'A zone’s pilot: rides in the last 24 hours, average times and the latest rides with their status.',
        'The zone’s pilot: rides, times and failures.',
      ),
      cap(
        'clientes',
        'en',
        'The pilot customers list with mobile number, balance and gift, and the Add a pilot customer form with the consent box.',
        'Pilot customers with their balance, and adding a new one.',
      ),
    ],
    preguntas: [
      'Where do I see how many drivers are online in a zone right now?',
      'What does a zone’s red traffic light mean?',
      'How do I add a customer to the pilot with a gift balance?',
    ],
    pasos: [
      'Open Operations → “Live.”',
      'Check each zone’s traffic light and the reason written next to it.',
      'Tap “See this zone’s pilot” to see its rides, times and failures.',
      'In “Add a pilot customer” type the name, mobile number and gift, check the consent box and tap “Create pilot customer.”',
    ],
    nota: 'If a zone turns red, the first thing is to get drivers online: call the Zone Manager.',
  },
};
