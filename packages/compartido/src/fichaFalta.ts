import type { Idioma } from './idiomas';

/**
 * C-FICHA-FALTA (30 nov 2026, orden de Richard por Gerencia) — todos los países. LA ficha de lo que le
 * falta a un conductor para poder trabajar: una sola pieza para «Mi equipo» del Gerente de Zona (Driver
 * en el celular y en la web) y el buscador público. Las claves salen del MISMO cálculo que la luz
 * «Puede trabajar» del superadmin y el reparto (`barraActivacion` + `faltanDeBarra` del servidor): el
 * paso (`clave`), quién lo hace (`quien`) y la falta detallada que ve el conductor (`falta`).
 *
 * Cada punto dice: QUÉ es, DÓNDE se hace en Divoox Driver (con el botón exacto que ve el conductor en
 * Inicio, el de `queTeFaltaLogica.ts`) y la FRASE lista para decírsela. Nada sensible: solo el nombre
 * del paso. Nunca «+5»: la lista va entera.
 */
export type FaltaPersona = { clave: string; quien: string; falta?: string };

export type FichaFalta = {
  clave: string;
  que: string;
  donde: string;
  frase: string;
  /** Lo hace o lo revisa Divoox: la persona no tiene que hacer nada. */
  loHaceDivoox: boolean;
};

type Texto = { que: string; donde: string; frase: string };
type Par = Record<Idioma, Texto>;

const DRIVER = { es: 'Divoox Driver → Inicio →', en: 'Divoox Driver → Home →' };
const btn = (idioma: Idioma, b: string) =>
  idioma === 'en' ? `${DRIVER.en} “${b}”` : `${DRIVER.es} «${b}»`;
const DIVOOX = { es: 'Lo revisa Divoox', en: 'Divoox reviews it' };

/** Lo que hace la persona, por la falta detallada (la que ve en Driver) o por el paso. */
const SUYO: Record<string, Par> = {
  telefono: {
    es: {
      que: 'Confirmar su celular',
      donde: `${DRIVER.es} el código que llega por SMS`,
      frase:
        'Abre Divoox Driver y escribe en Inicio el código que te llegó por SMS para confirmar tu celular.',
    },
    en: {
      que: 'Confirm their phone',
      donde: `${DRIVER.en} the code sent by text`,
      frase: 'Open Divoox Driver and enter the code we texted you on Home to confirm your phone.',
    },
  },
  cara: {
    es: {
      que: 'Foto de la cara',
      donde: btn('es', 'Tomar mi foto'),
      frase:
        'Abre Divoox Driver, toca «Tomar mi foto» en Inicio y tómate la foto de frente, con buena luz y sin lentes oscuros.',
    },
    en: {
      que: 'Face photo',
      donde: btn('en', 'Take my photo'),
      frase:
        'Open Divoox Driver, tap “Take my photo” on Home and take it facing the camera, in good light and without sunglasses.',
    },
  },
  documento: {
    es: {
      que: 'Documento de identidad',
      donde: `${DRIVER.es} verificación de identidad`,
      frase:
        'Abre Divoox Driver y en Inicio sube la foto de tu documento de identidad completo, que se lea bien.',
    },
    en: {
      que: 'ID document',
      donde: `${DRIVER.en} identity check`,
      frase: 'Open Divoox Driver and on Home upload a clear photo of your whole ID.',
    },
  },
  identidad: {
    es: {
      que: 'Enviar su identidad',
      donde: `${DRIVER.es} verificación de identidad`,
      frase: 'Abre Divoox Driver y termina en Inicio tu verificación de identidad.',
    },
    en: {
      que: 'Send their identity',
      donde: `${DRIVER.en} identity check`,
      frase: 'Open Divoox Driver and finish your identity check on Home.',
    },
  },
  sin_vehiculo: {
    es: {
      que: 'Registrar su vehículo',
      donde: 'Divoox Driver → Cuenta → «Agrega tu vehículo»',
      frase:
        'Abre Divoox Driver, toca Cuenta y luego «Agrega tu vehículo». Elige tu vehículo, escribe los datos y toma la foto del frente y la de la placa.',
    },
    en: {
      que: 'Add their vehicle',
      donde: 'Divoox Driver → Account → “Add your vehicle”',
      frase:
        'Open Divoox Driver, tap Account and then “Add your vehicle”. Choose your vehicle, enter the details and take the front photo and the license plate photo.',
    },
  },
  // C-FOTO-VEHICULO-PARA-EMPEZAR: la foto del frente del vehículo, la que ve el cliente.
  foto_vehiculo: {
    es: {
      que: 'Subir la foto de su vehículo',
      donde: btn('es', 'Tomar la foto'),
      frase:
        'En Divoox Driver toca «Tomar la foto» en Inicio y toma la foto del frente de tu vehículo: es la que ve tu cliente.',
    },
    en: {
      que: 'Upload the photo of their vehicle',
      donde: btn('en', 'Take the photo'),
      frase:
        'In Divoox Driver tap “Take the photo” on Home and take the front photo of your vehicle: it’s the one your customer sees.',
    },
  },
  sin_placa: {
    es: {
      que: 'Placa del vehículo',
      donde: btn('es', 'Completar la placa'),
      frase:
        'En Divoox Driver toca «Completar la placa» en Inicio y escribe la placa de tu vehículo.',
    },
    en: {
      que: 'License plate',
      donde: btn('en', 'Add the plate'),
      frase: 'In Divoox Driver tap “Add the plate” on Home and enter your license plate.',
    },
  },
  vehiculo_rechazado: {
    es: {
      que: 'Corregir su vehículo',
      donde: btn('es', 'Corregir'),
      frase:
        'En Divoox Driver toca «Corregir» en Inicio, revisa lo que te pedimos y envía tu vehículo otra vez.',
    },
    en: {
      que: 'Fix their vehicle',
      donde: btn('en', 'Fix it'),
      frase: 'In Divoox Driver tap “Fix it” on Home, check what we asked for and send it again.',
    },
  },
  vehiculo_sin_enviar: {
    es: {
      que: 'Terminar su vehículo (fotos del frente y la placa)',
      donde: 'Divoox Driver → Cuenta → su vehículo',
      frase:
        'Abre Divoox Driver, toca Cuenta y entra a tu vehículo. Toma la foto del frente y la de la placa: con esas dos fotos pasa solo a revisión.',
    },
    en: {
      que: 'Finish their vehicle (front and plate photos)',
      donde: 'Divoox Driver → Account → their vehicle',
      frase:
        'Open Divoox Driver, tap Account and open your vehicle. Take the front photo and the license plate photo: with those two it goes to review on its own.',
    },
  },
  vehiculo_sin_activar: {
    es: {
      que: 'Usar su vehículo',
      donde: `${DRIVER.es} el botón «Usar» de su vehículo`,
      frase: 'En Divoox Driver toca en Inicio el botón «Usar» de tu vehículo para dejarlo en uso.',
    },
    en: {
      que: 'Use their vehicle',
      donde: `${DRIVER.en} the “Use” button on their vehicle`,
      frase: 'In Divoox Driver tap the “Use” button on your vehicle on Home so it’s in use.',
    },
  },
  papeles_sin_enviar: {
    es: {
      que: 'Sus papeles',
      donde: btn('es', 'Enviar a revisión'),
      frase: 'En Divoox Driver sube tus papeles y toca «Enviar a revisión» en Inicio.',
    },
    en: {
      que: 'Their documents',
      donde: btn('en', 'Send for review'),
      frase: 'In Divoox Driver upload your documents and tap “Send for review” on Home.',
    },
  },
  sin_servicio_encendido: {
    es: {
      que: 'Encender un servicio',
      donde: btn('es', 'Encender mis servicios'),
      frase:
        'En Divoox Driver toca «Encender mis servicios» en Inicio y enciende el servicio con el que vas a trabajar.',
    },
    en: {
      que: 'Turn on a service',
      donde: btn('en', 'Turn on my services'),
      frase:
        'In Divoox Driver tap “Turn on my services” on Home and turn on the service you’ll work with.',
    },
  },
  zona: {
    es: {
      que: 'Elegir su ciudad',
      donde: 'Divoox Driver → ventana «¿Dónde vives?» al entrar',
      frase: 'Abre Divoox Driver y elige tu ciudad en la ventana «¿Dónde vives?».',
    },
    en: {
      que: 'Choose their city',
      donde: 'Divoox Driver → “Where do you live?” when opening it',
      frase: 'Open Divoox Driver and choose your city in “Where do you live?”.',
    },
  },
  sin_saldo: {
    es: {
      que: 'Recargar saldo',
      donde: btn('es', 'Recargar saldo'),
      frase:
        'En Divoox Driver toca «Recargar saldo» en Inicio. También puedes recargar con un Punto Divoox de tu ciudad.',
    },
    en: {
      que: 'Add balance',
      donde: btn('en', 'Add balance'),
      frase:
        'In Divoox Driver tap “Add balance” on Home. You can also top up at a Divoox Point in your city.',
    },
  },
  sin_pago_movil: {
    es: {
      que: 'Cuenta de pago móvil',
      donde: btn('es', 'Agregar mi cuenta'),
      frase:
        'En Divoox Driver toca «Agregar mi cuenta» en Inicio y escribe tu cuenta de pago móvil.',
    },
    en: {
      que: 'Mobile payment account',
      donde: btn('en', 'Add my account'),
      frase: 'In Divoox Driver tap “Add my account” on Home and enter your mobile payment account.',
    },
  },
  ubicacion_vieja: {
    es: {
      que: 'Su ubicación',
      donde: btn('es', 'Revisar mi ubicación'),
      frase: 'En Divoox Driver toca «Revisar mi ubicación» y deja que la app use tu ubicación.',
    },
    en: {
      que: 'Their location',
      donde: btn('en', 'Check my location'),
      frase: 'In Divoox Driver tap “Check my location” and let the app use your location.',
    },
  },
  requisitos: {
    es: {
      que: 'Requisito de su servicio',
      donde: `${DRIVER.es} lo que le falta de su servicio`,
      frase: 'Abre Divoox Driver y completa en Inicio el requisito que te falta para tu servicio.',
    },
    en: {
      que: 'Service requirement',
      donde: `${DRIVER.en} what their service still needs`,
      frase: 'Open Divoox Driver and complete on Home the requirement your service still needs.',
    },
  },
};

/** El paso de la barra → la falta del conductor que lo explica cuando no viene la detallada. */
const PASO_A_FALTA: Record<string, string> = {
  vehiculo: 'sin_vehiculo',
  foto_vehiculo: 'foto_vehiculo',
  vehiculo_aprobado: 'vehiculo_sin_enviar',
  vehiculo_activo: 'vehiculo_sin_activar',
  servicio: 'sin_servicio_encendido',
  saldo: 'sin_saldo',
  papeles: 'papeles_sin_enviar',
  papeles_pais: 'papeles_sin_enviar',
  pago_movil: 'sin_pago_movil',
};

/** Lo que revisa o hace Divoox (la persona no tiene que hacer nada). */
const NUESTRO: Record<string, Record<Idioma, string>> = {
  identidad: { es: 'Revisión de su identidad', en: 'Identity review' },
  documento: { es: 'Revisión de su documento', en: 'ID review' },
  cara: { es: 'Revisión de su foto', en: 'Photo review' },
  telefono: { es: 'Revisión de su celular', en: 'Phone review' },
  vehiculo: { es: 'Revisión de su vehículo', en: 'Vehicle review' },
  vehiculo_aprobado: { es: 'Revisión de su vehículo', en: 'Vehicle review' },
  vehiculo_activo: { es: 'Revisión de su vehículo', en: 'Vehicle review' },
  vehiculo_en_revision: { es: 'Revisión de su vehículo', en: 'Vehicle review' },
  vehiculo_rechazado: { es: 'Su vehículo está en revisión', en: 'Their vehicle is under review' },
  servicio: { es: 'Aprobación de su servicio', en: 'Service approval' },
  sin_habilitacion: { es: 'Aprobación de su servicio', en: 'Service approval' },
  servicio_no_disponible: {
    es: 'Servicio abierto en su ciudad',
    en: 'A service open in their city',
  },
  sin_restaurantes: { es: 'Restaurantes en su zona', en: 'Restaurants in their area' },
  zona: { es: 'Apertura de su ciudad', en: 'Their city opening' },
  papeles: { es: 'Revisión de sus papeles', en: 'Document review' },
  papeles_pais: { es: 'Revisión de sus papeles', en: 'Document review' },
  papeles_sin_enviar: { es: 'Revisión de sus papeles', en: 'Document review' },
  requisitos: { es: 'Revisión de un requisito', en: 'Requirement review' },
  saldo: { es: 'Su saldo', en: 'Their balance' },
  pago_movil: { es: 'Su cuenta de pago móvil', en: 'Their payment account' },
  // C-PAGO-MOVIL-VALE-YA: la cuenta nueva espera su hora tras reemplazar una que valía.
  pago_movil_en_revision: {
    es: 'Revisión de su cuenta de pago móvil',
    en: 'Mobile payment account review',
  },
};

/** Faltas que siempre son de Divoox aunque el paso diga otra cosa (nada que tocar en la app). */
const SIEMPRE_NUESTRAS = new Set([
  'vehiculo_en_revision',
  'sin_habilitacion',
  'servicio_no_disponible',
  'sin_restaurantes',
  'pago_movil_en_revision',
]);

const FRASE_NUESTRA: Record<Idioma, (que: string) => string> = {
  es: (q) =>
    `Eso lo está revisando Divoox (${q.charAt(0).toLowerCase()}${q.slice(1)}); no tienes que hacer nada más, te avisamos por la app.`,
  en: (q) =>
    `Divoox is handling that (${q.charAt(0).toLowerCase()}${q.slice(1)}); you don’t need to do anything else, we’ll let you know in the app.`,
};

const SUYO_M = new Map(Object.entries(SUYO));
const PASO_A_FALTA_M = new Map(Object.entries(PASO_A_FALTA));
const NUESTRO_M = new Map(Object.entries(NUESTRO));
const elegir = <V>(par: Record<Idioma, V>, i: Idioma): V => (i === 'en' ? par.en : par.es);

/** La ficha de un punto: qué es, dónde se hace y la frase (lo de Divoox no le pide nada a la persona). */
export function fichaFalta(f: FaltaPersona, idioma: Idioma): FichaFalta {
  const i: Idioma = idioma === 'en' ? 'en' : 'es';
  const nuestra =
    f.quien !== 'conductor' || (f.falta !== undefined && SIEMPRE_NUESTRAS.has(f.falta));
  if (nuestra) {
    const par = (f.falta ? NUESTRO_M.get(f.falta) : undefined) ?? NUESTRO_M.get(f.clave);
    const que = par ? elegir(par, i) : i === 'en' ? 'Divoox review' : 'Revisión de Divoox';
    return {
      clave: f.clave,
      que,
      donde: elegir(DIVOOX, i),
      frase: elegir(FRASE_NUESTRA, i)(que),
      loHaceDivoox: true,
    };
  }
  const par =
    (f.falta ? SUYO_M.get(f.falta) : undefined) ??
    SUYO_M.get(f.clave) ??
    SUYO_M.get(PASO_A_FALTA_M.get(f.clave) ?? '') ??
    SUYO.requisitos!;
  return { clave: f.clave, ...elegir(par, i), loHaceDivoox: false };
}

/**
 * La ficha entera de una persona, en el orden del servidor: sin «conectado» (no es algo que le falte
 * para poder trabajar) y sin repetir el mismo punto.
 */
export function fichasDe(faltan: readonly FaltaPersona[], idioma: Idioma): FichaFalta[] {
  const vistos = new Set<string>();
  const out: FichaFalta[] = [];
  for (const f of faltan) {
    if (f.clave === 'conectado') continue;
    const ficha = fichaFalta(f, idioma);
    if (vistos.has(ficha.que)) continue;
    vistos.add(ficha.que);
    out.push(ficha);
  }
  return out;
}

/** El WhatsApp listo: saluda y le dice, numerado, lo que le toca hacer (lo de Divoox no se le pide). */
export function mensajeFaltas(nombre: string, fichas: readonly FichaFalta[], idioma: Idioma) {
  const primero = nombre.trim().split(/\s+/)[0] ?? '';
  const suyas = fichas.filter((f) => !f.loHaceDivoox);
  const lista = suyas.map((f, n) => `${n + 1}) ${f.frase}`).join(' ');
  if (idioma === 'en')
    return `Hi ${primero}, I’m your Zone Manager on Divoox. ${suyas.length ? `To start driving: ${lista} ` : ''}Can I help you?`;
  return `Hola ${primero}, soy tu Gerente de Zona en Divoox. ${suyas.length ? `Para empezar a trabajar: ${lista} ` : ''}¿Te ayudo?`;
}

/**
 * C-CAMILA-FORMULARIO (1 dic 2026): la misma ficha dicha A la persona (Camila le habla a ella), no a
 * su Gerente: «Enviar su identidad» → «Enviar tu identidad», «Confirm their phone» → «Confirm your
 * phone». Solo cambia la persona del posesivo; el resto del texto es el mismo.
 */
export function queParaLaPersona(que: string, idioma: Idioma): string {
  if (idioma === 'en') return que.replace(/\btheir\b/g, 'your').replace(/\bTheir\b/g, 'Your');
  return que
    .replace(/\bsus\b/g, 'tus')
    .replace(/\bSus\b/g, 'Tus')
    .replace(/\bsu\b/g, 'tu')
    .replace(/\bSu\b/g, 'Tu');
}
