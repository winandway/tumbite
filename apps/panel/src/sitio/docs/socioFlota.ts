import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-SOCIO-FLOTA (16 dic 2026, orden de Richard por Gerencia) — todos los países. La guía pública
 * «Socio de Flota: tu código QR y tu flota» (sección «Repartidores»), en español e inglés: cómo se
 * comparte el código, qué pasa cuando alguien se registra con él y qué se ve en «Mi flota».
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-socio-flota.mjs` contra el servidor local del
 * recorrido, con datos neutros (C-DOCS-SIN-DATOS-REALES) y cada idioma con su pasada
 * (C-CAPTURAS-POR-IDIOMA). Ninguna guía sin capturas: entra en Docs SOLO cuando
 * `SOCIO_FLOTA_PUBLICADA` es true; `socioFlota.test.ts` se pone en rojo si las capturas existen y la guía
 * sigue sin publicar, o al revés.
 */
export const SOCIO_FLOTA_PUBLICADA = true;

/** Los nombres de las capturas, en su orden. */
export const CAPTURAS_SOCIO_FLOTA = ['invitacion', 'registro', 'mi-flota'] as const;

const foto = (
  nombre: (typeof CAPTURAS_SOCIO_FLOTA)[number],
  idioma: Idioma,
  alt: string,
  pie: string,
): Captura => ({ src: `/docs/recorrido-socio-flota-${nombre}-${idioma}.webp`, alt, pie });

const ES: Guia = {
  id: 'fleet-partner',
  titulo: 'Socio de Flota: tu código QR y tu flota',
  resumen:
    'Como Socio de Flota tienes tu propio código, tu enlace y tu código QR. Cada conductor que se registra con ellos entra a tu flota, con cualquier vehículo y sin límite, y lo ves en «Mi flota».',
  explicacion: [
    'Divoox te entrega tu código, tu enlace y tu código QR listo para imprimir. Puedes ponerlo en tu local, en tus vehículos o mandarlo por WhatsApp.',
    'Quien abre tu enlace o escanea tu QR ve que entra a tu flota y crea su cuenta de conductor con tu código ya puesto. También puede escribirlo en Divoox Driver, en «Código de invitación».',
    'Sirve cualquier vehículo: moto, moto de carga, motocarro, carro, camioneta o camión. No hay un número máximo de conductores.',
    'Cada conductor de tu flota también forma parte del equipo del Gerente de Zona de su ciudad, que lo atiende en el día a día. Las dos cosas pasan a la vez.',
    'En «Mi flota», dentro de tu panel en la web, ves a cada conductor con su vehículo y su estado: registrado, en verificación, aprobado y si está conectado ahora.',
    'La verificación de cada conductor la hace el equipo de Divoox. Tú solo ves cómo avanza.',
  ],
  capturas: [
    foto(
      'invitacion',
      'es',
      'La página del enlace del Socio de Flota en la web de Divoox: dice que entras a su flota, muestra el código y el botón para crear la cuenta de conductor.',
      'Quien abre tu enlace o escanea tu QR ve que entra a tu flota.',
    ),
    foto(
      'registro',
      'es',
      'La pantalla «Crear cuenta» de Divoox Driver con el código del Socio de Flota ya puesto en «Código de invitación».',
      'Al crear su cuenta, tu código ya viene puesto.',
    ),
    foto(
      'mi-flota',
      'es',
      'La pantalla «Mi flota» del panel de Divoox con los números de arriba, el código QR del socio y la lista de conductores con su vehículo y su estado.',
      'En «Mi flota» ves a cada conductor, su vehículo y su estado.',
    ),
  ],
  preguntas: [
    '¿Qué es un Socio de Flota?',
    '¿Cómo inscribo conductores en mi flota?',
    '¿Dónde veo a los conductores de mi flota?',
    '¿Mis conductores también son del Gerente de Zona?',
  ],
  pasos: [
    'Pide al equipo de Divoox tu código de Socio de Flota.',
    'Entra a divoox.com/panel con tu cuenta de Divoox y toca «Mi flota».',
    'Toca «Descargar mi QR para imprimir» o copia tu enlace.',
    'Comparte el QR o el enlace con los conductores que quieras sumar.',
    'Cuando se registren, los ves en «Mi flota» con su vehículo y su estado.',
  ],
  nota: 'Si alguien se registró sin tu código, puede escribirlo después en Divoox Driver, en «Mi equipo e invitaciones».',
};

const EN: Guia = {
  id: 'fleet-partner',
  titulo: 'Fleet Partner: your QR code and your fleet',
  resumen:
    'As a Fleet Partner you have your own code, link and QR code. Every driver who signs up with them joins your fleet, with any vehicle and no limit, and you see them in “My fleet.”',
  explicacion: [
    'Divoox gives you your code, your link and a print-ready QR code. Put it up at your shop, on your vehicles, or send it by text message.',
    'Anyone who opens your link or scans your QR sees they are joining your fleet and creates a driver account with your code already filled in. They can also type it in Divoox Driver under “Invitation code.”',
    'Any vehicle works: motorcycle, cargo motorcycle, motorcycle with cart, car, pickup or truck. There is no maximum number of drivers.',
    'Every driver in your fleet is also part of their city’s Zone Manager team, who supports them day to day. Both happen at the same time.',
    'In “My fleet,” in your web panel, you see each driver with their vehicle and status: signed up, being verified, approved, and whether they are online now.',
    'The Divoox team verifies each driver. You simply see how it’s going.',
  ],
  capturas: [
    foto(
      'invitacion',
      'en',
      'The Fleet Partner link page on the Divoox website: it says you are joining their fleet, shows the code and the button to create a driver account.',
      'Anyone who opens your link or scans your QR sees they are joining your fleet.',
    ),
    foto(
      'registro',
      'en',
      'The “Create account” screen in Divoox Driver with the Fleet Partner code already filled in under “Invitation code.”',
      'When they create their account, your code is already filled in.',
    ),
    foto(
      'mi-flota',
      'en',
      'The “My fleet” screen in the Divoox panel with the numbers at the top, the partner’s QR code and the list of drivers with their vehicle and status.',
      'In “My fleet” you see every driver, their vehicle and their status.',
    ),
  ],
  preguntas: [
    'What is a Fleet Partner?',
    'How do I sign up drivers for my fleet?',
    'Where do I see the drivers in my fleet?',
    'Are my drivers also part of the Zone Manager team?',
  ],
  pasos: [
    'Ask the Divoox team for your Fleet Partner code.',
    'Go to divoox.com/panel with your Divoox account and tap “My fleet.”',
    'Tap “Download my QR to print” or copy your link.',
    'Share the QR or the link with the drivers you want to bring on.',
    'When they sign up, you see them in “My fleet” with their vehicle and status.',
  ],
  nota: 'If someone signed up without your code, they can add it later in Divoox Driver, under “My team and invitations.”',
};

export const GUIAS_SOCIO_FLOTA: Record<Idioma, Guia> = { es: ES, en: EN };
