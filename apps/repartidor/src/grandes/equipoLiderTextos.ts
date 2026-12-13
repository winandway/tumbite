import type { Idioma } from '@tumbite/compartido';

/**
 * C-EQUIPO-LIDER-REYES (29 nov 2026): cómo se le dice al líder qué le falta a cada persona de su
 * equipo. Las claves salen de la MISMA barra que la luz «Puede trabajar» del superadmin
 * (`faltanDeBarra` en el servidor); aquí solo se ponen en palabras, separando lo que tiene que hacer
 * la persona de lo que revisa Divoox. Sin datos sensibles: solo el nombre del paso.
 */
export type Falta = { clave: string; quien: string };

const LO_HACE: Record<Idioma, Record<string, string>> = {
  es: {
    telefono: 'confirmar su celular',
    cara: 'tomarse la foto de la cara',
    documento: 'subir su documento de identidad',
    identidad: 'enviar su identidad',
    vehiculo: 'registrar su vehículo',
    foto_vehiculo: 'subir la foto de su vehículo',
    vehiculo_aprobado: 'enviar su vehículo a revisión',
    vehiculo_activo: 'elegir su vehículo en la app',
    servicio: 'elegir su servicio',
    zona: 'elegir su ciudad',
    saldo: 'recargar saldo',
    papeles: 'enviar sus papeles',
    papeles_pais: 'subir los papeles de su país',
    requisitos: 'completar un requisito de su servicio',
    conectado: 'conectarse en la app',
    pago_movil: 'agregar su pago móvil',
  },
  en: {
    telefono: 'confirm their phone',
    cara: 'take their face photo',
    documento: 'upload their ID',
    identidad: 'send their identity',
    vehiculo: 'add their vehicle',
    foto_vehiculo: 'upload the photo of their vehicle',
    vehiculo_aprobado: 'send their vehicle for review',
    vehiculo_activo: 'choose their vehicle in the app',
    servicio: 'choose their service',
    zona: 'choose their city',
    saldo: 'add balance',
    papeles: 'send their documents',
    papeles_pais: 'upload their country’s documents',
    requisitos: 'complete a service requirement',
    conectado: 'go online in the app',
    pago_movil: 'add their mobile payment account',
  },
};

const LO_REVISA: Record<Idioma, Record<string, string>> = {
  es: {
    identidad: 'su identidad',
    vehiculo_aprobado: 'su vehículo',
    vehiculo_activo: 'su vehículo',
    servicio: 'su servicio',
    zona: 'su ciudad',
    requisitos: 'un requisito de su servicio',
    papeles: 'sus papeles',
    papeles_pais: 'los papeles de su país',
  },
  en: {
    identidad: 'their identity',
    vehiculo_aprobado: 'their vehicle',
    vehiculo_activo: 'their vehicle',
    servicio: 'their service',
    zona: 'their city',
    requisitos: 'a service requirement',
    papeles: 'their documents',
    papeles_pais: 'their country’s documents',
  },
};

const unir = (xs: string[], idioma: Idioma) =>
  xs.length <= 1
    ? (xs[0] ?? '')
    : `${xs.slice(0, -1).join(', ')} ${idioma === 'en' ? 'and' : 'y'} ${xs.at(-1)}`;

/**
 * Lo que le falta en dos frases: lo que tiene que hacer la persona y lo que revisa Divoox.
 * Vacías si no le falta nada de ese lado.
 */
export function queLeFalta(
  faltan: readonly Falta[],
  idioma: Idioma,
): { tieneQue: string; revisaDivoox: string } {
  const en = idioma === 'en';
  const hace = new Map(Object.entries(en ? LO_HACE.en : LO_HACE.es));
  const revisa = new Map(Object.entries(en ? LO_REVISA.en : LO_REVISA.es));
  const suyo: string[] = [];
  const nuestro: string[] = [];
  for (const f of faltan) {
    if (f.quien === 'conductor') {
      const x = hace.get(f.clave);
      if (x && !suyo.includes(x)) suyo.push(x);
    } else if (f.quien === 'equipo') {
      // Lo que hace el sistema solo (p. ej. dejar el vehículo en uso al aprobarlo) no se nombra.
      const x = revisa.get(f.clave) ?? hace.get(f.clave);
      if (x && !nuestro.includes(x)) nuestro.push(x);
    }
  }
  return {
    tieneQue: suyo.length
      ? idioma === 'en'
        ? `Needs to ${unir(suyo, idioma)}.`
        : `Tiene que ${unir(suyo, idioma)}.`
      : '',
    revisaDivoox: nuestro.length
      ? idioma === 'en'
        ? `Divoox is reviewing ${unir(nuestro, idioma)}.`
        : `Divoox está revisando ${unir(nuestro, idioma)}.`
      : '',
  };
}

/** El celular sin «+» ni espacios, para wa.me. */
export const soloDigitos = (t: string) => t.replace(/\D/g, '');

/** Códigos de país de una y dos cifras de los países donde trabaja Divoox (el resto sale entero). */
const CODIGOS_PAIS = ['1', '51', '52', '57', '58'];

/**
 * C-FICHA-FALTA: el número a la vista junto a WhatsApp y Llamar, por grupos y con su código de país
 * («+1 248 555 1234», «+58 412 181 2345»), para que el Gerente lo lea o lo dicte.
 */
export function celularVisible(t: string): string {
  const d = soloDigitos(t);
  if (!d) return '';
  const codigo = CODIGOS_PAIS.find((c) => d.startsWith(c) && d.length - c.length >= 9);
  if (!codigo) return `+${d}`;
  const resto = d.slice(codigo.length);
  const grupos = [resto.slice(0, 3), resto.slice(3, 6), resto.slice(6)].filter(Boolean);
  return `+${codigo} ${grupos.join(' ')}`;
}

/** El mensaje de WhatsApp listo: saluda y le dice qué le falta (lo de su lado). */
export function mensajeWhatsApp(nombre: string, tieneQue: string, idioma: Idioma) {
  const primero = nombre.trim().split(/\s+/)[0] ?? '';
  if (idioma === 'en')
    return `Hi ${primero}, I’m your Zone Manager on Divoox. ${tieneQue ? `To start driving you ${tieneQue.replace(/^Needs to /, 'need to ')} ` : ''}Can I help you?`.replace(
      /\s+/g,
      ' ',
    );
  return `Hola ${primero}, soy tu Gerente de Zona en Divoox. ${tieneQue ? `Para empezar a trabajar te falta ${tieneQue.replace(/^Tiene que /, '')} ` : ''}¿Te ayudo?`.replace(
    /\s+/g,
    ' ',
  );
}
