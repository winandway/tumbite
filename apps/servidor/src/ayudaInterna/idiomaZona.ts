import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-ZONA-IDIOMA (26 dic 2026, Gerencia) — todos los países. Ayuda INTERNA del equipo: la casilla
 * «Idioma de la ciudad» de Zonas. Lo que dice que cambia sale del código: es el respaldo de
 * `idiomaDeCiudad` (compartido) para quien no tiene idioma propio. Si otro lugar empieza a usarla,
 * `carroEeuu.test.ts` falla y esta guía se pone al día en el mismo cambio. Capturas: scripts/recorrido/capturas-carro-eeuu.mjs,
 * en español con El Vigía, en inglés con Novi, Michigan.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `idioma-zona-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const idiomaZonaAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'city-language',
    titulo: 'Zonas: el idioma de cada ciudad',
    resumen:
      'Cada ciudad tiene su idioma, español o inglés, en su tarjeta de Zonas. Es el idioma de la ciudad, no el de las personas: cada quien sigue viendo Divoox en el idioma de su propia cuenta.',
    explicacion: [
      'Dónde está: en «Zonas», en la tarjeta de cada ciudad, la casilla «Idioma de la ciudad» con dos opciones, Español e Inglés. Se guarda al elegir, sin otro botón. Si no se pudo guardar, sale el error y la casilla vuelve a lo que había.',
      'Qué cambia: el idioma en que le escribimos a quien todavía no ha elegido el suyo. Son cinco casos: el correo que invita a llevar un equipo en esa ciudad; el correo con que un restaurante invita a un repartidor sin cuenta; la cuenta y el primer mensaje del conductor que registra el equipo o el Gerente de Zona; la cuenta que se le crea a un Gerente al activar su ciudad y la de un Gerente de Operaciones, si no se eligió otro; y los correos de los casos de soporte a un Fleet Partner sin cuenta.',
      'El idioma de la persona siempre manda. Si ya tiene cuenta, recibe todo en el idioma de su cuenta, diga lo que diga la ciudad. A quien registra el equipo le queda el de la ciudad, y lo cambia cuando quiera en su app.',
      'En un país de habla hispana, como Venezuela, Colombia o Perú, a esas personas se les escribe siempre en español, aunque la casilla diga Inglés. La misma tarjeta lo dice debajo de la casilla. La elección cuenta de verdad en países como Estados Unidos, donde hay ciudades de los dos idiomas.',
      'Qué no cambia: el idioma de las apps, de la web ni de este panel, ni los mensajes que ya salieron. Tampoco las cuentas que ya existen, el nombre de la ciudad, su moneda, su hora, sus tarifas ni si está activa. Tampoco el mensaje a quien recibe un paquete o un viaje que pidió otra persona: ese no mira esta casilla.',
      'Con qué idioma nace una ciudad: con el de su país, la cree el equipo o se abra sola. Estados Unidos nace en Inglés; Venezuela, Colombia, Perú y los demás de habla hispana, en Español. Las ciudades que ya existían antes de este cambio se quedaron como estaban: si una de Estados Unidos dice Español y no debe, cámbiala aquí.',
      'Guardar otra vez una ciudad que ya existe, o abrirle un servicio desde «Países y servicios», no le toca el idioma. Solo cambia cuando alguien elige otro en esta casilla.',
    ],
    capturas: [
      cap(
        'casilla',
        'es',
        'La tarjeta de El Vigía en Zonas con la casilla «Idioma de la ciudad» en Español.',
        'La casilla está en la tarjeta de cada ciudad y se guarda al elegir.',
      ),
    ],
    preguntas: [
      '¿Cómo cambio el idioma de una ciudad?',
      '¿Qué cambia al poner una ciudad en inglés?',
      '¿Por qué un cliente sigue viendo la app en otro idioma?',
      '¿Con qué idioma nace una ciudad nueva?',
    ],
    pasos: [
      'Abre «Zonas» y busca la tarjeta de la ciudad.',
      'En «Idioma de la ciudad», elige Español o Inglés. Por ejemplo: El Vigía en Español; Novi, Michigan, en Inglés.',
      'Comprueba que la casilla se quedó en lo que elegiste y que no salió ningún error.',
    ],
    nota: 'Para cambiar el idioma en que una persona ve Divoox, lo cambia ella misma en su app o en su cuenta; esta casilla no lo hace.',
  },
  en: {
    id: 'city-language',
    titulo: 'Zones: each city’s language',
    resumen:
      'Every city has its language, Spanish or English, on its card in Zones. It is the city’s language, not people’s: everyone keeps seeing Divoox in the language of their own account.',
    explicacion: [
      'Where it is: in “Zones,” on each city’s card, the “City language” box with two options, Spanish and English. It saves when you choose, with no other button. If it could not be saved, the error shows and the box goes back to what it had.',
      'What it changes: the language we use to write to someone who has not chosen their own yet. There are five cases: the email that invites someone to lead a team in that city; the email a restaurant sends to invite a courier without an account; the account and first message of a driver registered by the team or the Zone Manager; the account created for a Manager when their city is activated, and an Operations Manager’s, if no other was chosen; and support case emails to a Fleet Partner without an account.',
      'The person’s language always wins. If they already have an account, they get everything in their account’s language, whatever the city says. Someone the team registers starts with the city’s language and can change it in their app at any time.',
      'In a Spanish-speaking country, such as Mexico or Colombia, we always write to those people in Spanish, even if the box says English. The card says so right under the box. The choice really matters in countries like the United States, where there are cities of both languages.',
      'What it does not change: the language of the apps, the website or this panel, or messages already sent. It also does not change existing accounts, the city’s name, currency, time zone, pricing or whether it is active. Nor the message to someone receiving a package or a ride another person requested: that one does not look at this box.',
      'Which language a city starts with: its country’s, whether the team creates it or it opens on its own. The United States starts in English; Mexico, Colombia, Peru and the other Spanish-speaking countries start in Spanish. Cities that existed before this change stayed as they were: if one in the United States says Spanish and should not, change it here.',
      'Saving an existing city again, or opening a service in it from “Countries and services,” does not touch its language. It only changes when someone picks another one in this box.',
    ],
    capturas: [
      cap(
        'casilla',
        'en',
        'The Novi card in Zones with the “City language” box set to English.',
        'The box is on each city’s card and saves when you choose.',
      ),
    ],
    preguntas: [
      'How do I change a city’s language?',
      'What changes when I set a city to English?',
      'Why does a customer still see the app in another language?',
      'Which language does a new city start with?',
    ],
    pasos: [
      'Open “Zones” and find the city’s card.',
      'In “City language,” choose Spanish or English. For example: Novi, Michigan, in English.',
      'Check that the box stayed on what you chose and that no error came up.',
    ],
    nota: 'To change the language a person sees Divoox in, they change it themselves in their app or account; this box does not do it.',
  },
};
