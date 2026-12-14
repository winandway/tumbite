/**
 * C-AVISOS-GENERALES (13 dic 2026, Richard por Gerencia: «programar las notificaciones generales para
 * todos los conductores de todo lo que se haga») — todos los países. Lo que comparten el servidor, el
 * panel y la app Driver: los botones que puede llevar un aviso, los topes y los límites del texto.
 *
 * Antes cada novedad (arreglo de la desconexión, cambiar la foto, recargar por pago móvil) la contaba
 * Richard a mano por WhatsApp en cada grupo. Ahora sale de la app: aviso al celular y queda guardado en
 * «Avisos» de Driver.
 */

/** Las pantallas de Driver que puede abrir el botón de un aviso. Ninguna otra existe. */
export const BOTONES_AVISO_GENERAL = {
  inicio: { es: 'Ir al inicio', en: 'Go to home' },
  billetera: { es: 'Recargar saldo', en: 'Add balance' },
  foto: { es: 'Cambiar mi foto', en: 'Change my photo' },
  papeles: { es: 'Ver mis papeles', en: 'See my documents' },
  vehiculo: { es: 'Ver mi vehículo', en: 'See my vehicle' },
  equipo: { es: 'Ver mi equipo', en: 'See my team' },
  ayuda: { es: 'Abrir ayuda', en: 'Open help' },
  actualizar: { es: 'Actualizar la app', en: 'Update the app' },
} as const;

export type BotonAvisoGeneral = keyof typeof BOTONES_AVISO_GENERAL;

export const CLAVES_BOTON_AVISO = Object.keys(BOTONES_AVISO_GENERAL) as BotonAvisoGeneral[];

export const esBotonAvisoGeneral = (x: unknown): x is BotonAvisoGeneral =>
  typeof x === 'string' && (CLAVES_BOTON_AVISO as string[]).includes(x);

/** Para no molestar: como mucho dos avisos generales al celular en 24 horas (salvo los urgentes). */
export const TOPE_AVISOS_GENERALES_DIA = 2;

/** Desde cuántos conductores la pantalla pide confirmar con el número escrito. */
export const UMBRAL_CONFIRMAR_AVISO = 50;

/** Largo máximo: el título y el texto que se ve en el celular; el texto completo vive en «Avisos». */
export const LARGO_AVISO_GENERAL = { titulo: 60, cuerpo: 500, resumenCelular: 178 } as const;

/** Lo que dice el celular: el texto completo si cabe, o cortado en una palabra con «…». */
export function resumenParaCelular(cuerpo: string, max = LARGO_AVISO_GENERAL.resumenCelular) {
  const t = cuerpo.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max - 1);
  const espacio = corte.lastIndexOf(' ');
  return `${(espacio > max * 0.6 ? corte.slice(0, espacio) : corte).replace(/[\s,.;:]+$/, '')}…`;
}

/** El aviso general tal como lo ve el conductor en «Avisos». */
export type AvisoGeneralConductor = {
  id: string;
  titulo: string;
  cuerpo: string;
  imagen: string | null;
  boton: BotonAvisoGeneral | null;
  textoBoton: string | null;
  urgente: boolean;
  en: string;
  abierto: boolean;
};

/** La pantalla de Driver que abre cada botón. «tienda» abre la ficha de la app para actualizarla. */
export type DestinoBotonAviso =
  'inicio' | 'billetera' | 'datos' | 'papeles' | 'vehiculo' | 'miEquipo' | 'ayuda' | 'tienda';

const DESTINOS: Record<BotonAvisoGeneral, DestinoBotonAviso> = {
  inicio: 'inicio',
  billetera: 'billetera',
  // La foto de perfil se cambia en «Cuenta» → «Mis datos y vehículo» → «Tomar una foto nueva».
  foto: 'datos',
  papeles: 'papeles',
  vehiculo: 'vehiculo',
  equipo: 'miEquipo',
  ayuda: 'ayuda',
  actualizar: 'tienda',
};

/** A dónde lleva el botón de un aviso. Uno desconocido (de un servidor más nuevo) no lleva a nada. */
export function destinoBotonAviso(boton: unknown): DestinoBotonAviso | null {
  // eslint-disable-next-line security/detect-object-injection -- llave de una lista cerrada de este archivo
  return esBotonAvisoGeneral(boton) ? DESTINOS[boton] : null;
}
