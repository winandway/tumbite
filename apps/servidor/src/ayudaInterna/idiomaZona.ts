import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-ZONA-IDIOMA (26 dic 2026, Gerencia) — todos los países. Ayuda INTERNA del equipo: la casilla
 * «Idioma de la ciudad» de Zonas. Lo que dice que cambia sale del código: el único lector de
 * `zonas.idioma` es el correo de invitación (correoInvitacionLider.ts). Si otro lugar empieza a
 * leerlo, esta guía se pone al día en el mismo cambio. Capturas: scripts/recorrido/capturas-carro-eeuu.mjs,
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
      'Qué cambia hoy: una sola cosa, el idioma del correo que invita a alguien que todavía no tiene cuenta a llevar un equipo en esa ciudad. Se usa el idioma que tenga la ciudad en el momento de mandarlo; un correo que ya salió no cambia. Hoy ese correo no se manda desde ningún botón de este panel, así que no esperes ver un cambio al elegir otro idioma.',
      'Qué no cambia: el idioma de las apps, de la web ni de este panel, y tampoco el de los avisos, correos y mensajes que recibe un cliente, un conductor o un comercio con cuenta. Esos usan el idioma de cada persona. Tampoco cambia el nombre de la ciudad, su moneda, su hora, sus tarifas ni si está activa.',
      'Con qué idioma nace una ciudad: la que crea el equipo, en «Zonas» o en «Países y servicios», nace en Inglés, también en un país de habla hispana. La que se abre sola porque se registraron conductores nace en Español, también en Estados Unidos. Por eso conviene mirar la casilla en cada ciudad nueva.',
      'Un cuidado: si guardas otra vez una ciudad que ya existe con el formulario de zona nueva, su idioma vuelve a Inglés. Abrir un servicio en una ciudad que ya existe, desde «Países y servicios», no le toca el idioma.',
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
      'What it changes today: one thing only, the language of the email that invites someone without an account to lead a team in that city. It uses the language the city has at the moment it is sent; an email already sent does not change. No button in this panel sends that email today, so don’t expect to see a difference when you choose another language.',
      'What it does not change: the language of the apps, the website or this panel, or of the notifications, emails and messages received by a customer, driver or business with an account. Those use each person’s language. It also does not change the city’s name, currency, time zone, pricing or whether it is active.',
      'Which language a city starts with: one created by the team, in “Zones” or in “Countries and services,” starts in English, even in a Spanish-speaking country. One that opens on its own because drivers signed up starts in Spanish, even in the United States. That is why it is worth checking the box on every new city.',
      'One caution: if you save a city that already exists again with the new zone form, its language goes back to English. Opening a service in an existing city from “Countries and services” does not touch its language.',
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
