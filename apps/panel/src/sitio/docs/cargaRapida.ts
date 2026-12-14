import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-CARTA-FACIL y C-ASISTENTE-COMERCIO (14 dic 2026, orden de Richard por Gerencia) — todos los países.
 * La guía pública «Prepara tu negocio paso a paso desde el celular» (sección «Restaurantes»): el alta
 * en tres datos y el asistente (productos con foto, nombre y precio viendo cómo los ve el cliente,
 * la carta leída desde una foto con revisión del dueño, la portada, el horario y «Encender mi
 * negocio»). Vale igual para restaurantes, tiendas y comercios de agua en botellón.
 *
 * C-CAPTURAS-POR-IDIOMA: capturas REALES de Divoox Merchant a 375 px; en español, una arepera; en
 * inglés, una pizzería con precios en dólares. Sin ciudades ni datos reales (C-DOCS-SIN-DATOS-REALES).
 * Las originales viven en `docs/capturas/recorrido/<nombre>-<es|en>.png`.
 */
export const CAPTURAS_CARGA_RAPIDA = [
  'asistente-alta',
  'asistente-inicio',
  'asistente-producto',
  'asistente-vista',
  'carga-rapida-revisar',
  'asistente-portada',
  'asistente-horario',
  'asistente-listo',
] as const;

const foto = (
  nombre: (typeof CAPTURAS_CARGA_RAPIDA)[number],
  idioma: Idioma,
  alt: string,
  pie: string,
): Captura => ({ src: `/docs/recorrido-${nombre}-${idioma}.webp`, alt, pie });

const ES: Guia = {
  id: 'quick-menu-upload',
  titulo: 'Prepara tu negocio paso a paso desde el celular',
  resumen:
    'Crea tu negocio con tres datos y sigue los pasos: tus productos con foto, nombre y precio, tu foto de portada, tu horario y «Encender mi negocio». Todo desde el celular, en pocos minutos.',
  explicacion: [
    'Al entrar por primera vez a Divoox Merchant, eliges qué vendes, escribes el nombre del negocio y su dirección, y tocas tu dirección en la lista para ubicarte en el mapa. El teléfono es el de tu cuenta, si no escribes otro.',
    'Después te acompañamos paso a paso. Primero tus productos: tomas la foto o la eliges de la galería, escribes el nombre y el precio, y tocas «Guardar y agregar otro». Debajo ves tu negocio tal como lo verán tus clientes, y se llena mientras avanzas.',
    '¿Tienes tu carta o tu lista de precios impresa? Tómale una foto. Leemos cada producto con su precio y te mostramos la lista para que la revises: corriges lo que haga falta y tocas «Publicar». Nada se publica sin que tú lo confirmes.',
    'Luego subes tu foto de portada, que es lo primero que ve el cliente, y eliges los días y las horas en que abres. Si cada día tienes un horario distinto, lo cambias después en «Más», «Horario».',
    'Al final, la pantalla te muestra todo lo que está listo y tocas «Encender mi negocio». Si algo falta, te dice exactamente qué. Si tu ciudad todavía no abre, tu negocio queda completo y te avisamos apenas abramos.',
    'Las tiendas siguen los mismos pasos. Si vendes agua en botellón, el primer paso es el precio de cada tamaño, con su foto, y si recargas los botellones del cliente o los vendes llenos.',
    'Si sales a mitad de camino, el inicio te muestra «Termina de preparar tu negocio» para seguir donde ibas. Lo que escribiste no se pierde.',
  ],
  capturas: [
    foto(
      'asistente-alta',
      'es',
      'Pantalla «Tu negocio en un minuto» de Divoox Merchant: qué vendes, el nombre y la dirección del negocio.',
      'Tu negocio queda creado con tres datos.',
    ),
    foto(
      'asistente-inicio',
      'es',
      'El inicio de Merchant con la tarjeta «Termina de preparar tu negocio» y el botón «Seguir paso a paso».',
      'Desde el inicio sigues donde ibas.',
    ),
    foto(
      'asistente-producto',
      'es',
      'Paso 2 de 5, «Sube tu carta»: la foto de una arepa, su nombre y su precio, y el botón «Guardar y agregar otro».',
      'Foto, nombre y precio. Nada más es obligatorio.',
    ),
    foto(
      'asistente-vista',
      'es',
      'La tarjeta «Así te ven tus clientes» con el nombre del negocio y los productos con su foto y su precio.',
      'Ves tu negocio como lo verá el cliente mientras lo llenas.',
    ),
    foto(
      'carga-rapida-revisar',
      'es',
      'Pantalla «Revisa antes de publicar» con los platos leídos de la foto de una carta, cada uno con su nombre, precio y descripción.',
      'Si subes la foto de tu carta, revisas lo que leímos antes de publicarlo.',
    ),
    foto(
      'asistente-portada',
      'es',
      'Paso 3 de 5, «Tu foto de portada», con la foto ya guardada y los botones para tomar o elegir otra.',
      'Tu portada es lo primero que ve el cliente.',
    ),
    foto(
      'asistente-horario',
      'es',
      'Paso 4 de 5, «¿Cuándo abres?»: los días de la semana para tocar y las horas de abrir y cerrar.',
      'Tocas los días que abres y escribes las horas.',
    ),
    foto(
      'asistente-listo',
      'es',
      'Paso 5 de 5, «Enciende tu negocio», con todo marcado en verde y el aviso de que el negocio quedó completo.',
      'Revisas que todo esté listo y enciendes tu negocio.',
    ),
  ],
  preguntas: [
    '¿Cómo subo mi menú desde el celular?',
    '¿Qué datos necesito para crear mi negocio?',
    '¿Puedo subir una foto de mi carta en lugar de escribirla?',
    '¿Cómo enciendo mi negocio para recibir pedidos?',
    '¿Qué pasa si salgo a mitad de los pasos?',
    '¿Las tiendas y las recargadoras de agua también pueden usarlo?',
  ],
  pasos: [
    'Abre Divoox Merchant, elige qué vendes, escribe el nombre del negocio y su dirección, toca tu dirección en la lista y toca «Guardar».',
    'Sube cada producto: foto, nombre y precio, y «Guardar y agregar otro». O toma una foto de tu carta y revisa la lista antes de publicar.',
    'Toca «Siguiente» y sube tu foto de portada.',
    'Toca «Siguiente», elige los días que abres, escribe las horas y toca «Guardar horario».',
    'Revisa que todo esté marcado y toca «Encender mi negocio».',
  ],
  nota: 'Una foto de frente, con buena luz y sin reflejos se ve mejor y se lee mejor. Puedes volver al asistente cuando quieras desde el inicio.',
};

const EN: Guia = {
  id: 'quick-menu-upload',
  titulo: 'Set up your business step by step from your phone',
  resumen:
    'Create your business with three details and follow the steps: your items with a photo, a name and a price, your cover photo, your hours and «Turn on my business». All from your phone, in a few minutes.',
  explicacion: [
    'The first time you open Divoox Merchant, you pick what you sell, type your business name and address, and tap your address in the list to place you on the map. The phone number is the one on your account, unless you type another.',
    'Then we walk you through it step by step. First your items: take a photo or pick one from your gallery, type the name and the price, and tap «Save and add another». Below, you see your business just like your customers will, and it fills in as you go.',
    'Have a printed menu or price list? Take a photo of it. We read each item with its price and show you the list to review: fix anything you need and tap «Publish». Nothing goes live until you confirm it.',
    'Next, add your cover photo, the first thing customers see, and pick the days and hours you are open. If each day has different hours, change them later in «More», «Hours».',
    'At the end, the screen shows everything that is ready and you tap «Turn on my business». If something is missing, it tells you exactly what. If your city is not open yet, your business stays complete and we let you know as soon as we open.',
    'Stores follow the same steps. If you sell bottled water, the first step is the price of each jug size, with its photo.',
    'If you leave halfway, the home screen shows «Finish setting up your business» so you can pick up where you left off. Nothing you typed is lost.',
  ],
  capturas: [
    foto(
      'asistente-alta',
      'en',
      'The «Your business in a minute» screen in Divoox Merchant: what you sell, your business name and address.',
      'Your business is set up with three details.',
    ),
    foto(
      'asistente-inicio',
      'en',
      'The Merchant home screen with the «Finish setting up your business» card and the «Continue step by step» button.',
      'From the home screen you pick up where you left off.',
    ),
    foto(
      'asistente-producto',
      'en',
      'Step 2 of 5, «Upload your menu»: a photo of a pepperoni pizza, its name and price, and the «Save and add another» button.',
      'A photo, a name and a price. Nothing else is required.',
    ),
    foto(
      'asistente-vista',
      'en',
      'The «What your customers see» card with the business name and the items with their photos and prices.',
      'You see your business the way customers will while you fill it in.',
    ),
    foto(
      'carga-rapida-revisar',
      'en',
      'The «Review before publishing» screen with the dishes read from a photo of a printed menu, each with its name, price and description.',
      'If you upload a photo of your menu, you review what we read before it goes live.',
    ),
    foto(
      'asistente-portada',
      'en',
      'Step 3 of 5, «Your cover photo», with the photo saved and the buttons to take or pick another one.',
      'Your cover photo is the first thing customers see.',
    ),
    foto(
      'asistente-horario',
      'en',
      'Step 4 of 5, «When are you open?»: the days of the week to tap and the opening and closing times.',
      'Tap the days you are open and type the hours.',
    ),
    foto(
      'asistente-listo',
      'en',
      'Step 5 of 5, «Turn on your business», with everything checked in green and the notice that the business is complete.',
      'Check that everything is ready and turn on your business.',
    ),
  ],
  preguntas: [
    'How do I upload my menu from my phone?',
    'What do I need to set up my business?',
    'Can I upload a photo of my menu instead of typing it?',
    'How do I turn on my business to take orders?',
    'What happens if I leave halfway through the steps?',
    'Can stores and water delivery businesses use it too?',
  ],
  pasos: [
    'Open Divoox Merchant, pick what you sell, type your business name and address, tap your address in the list and tap «Save».',
    'Add each item: a photo, a name and a price, then «Save and add another». Or take a photo of your menu and review the list before publishing.',
    'Tap «Next» and add your cover photo.',
    'Tap «Next», pick the days you are open, type the hours and tap «Save hours».',
    'Check that everything is marked and tap «Turn on my business».',
  ],
  nota: 'A straight-on photo with good light and no glare looks better and reads better. You can go back to the setup steps anytime from the home screen.',
};

export const GUIA_CARGA_RAPIDA: Record<Idioma, Guia> = { es: ES, en: EN };
