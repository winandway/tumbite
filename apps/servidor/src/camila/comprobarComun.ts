import { formatearMonto } from '@tumbite/compartido';
import type { Contexto } from './herramientas';
import type { IdiomaCamila } from './identidad';

/** C-CAMILA-COMPRUEBA — todos los países. Lo que comparten las tres revisiones de la cuenta. */
export type Comprobado = {
  tema: 'carreras' | 'viaje' | 'dinero';
  /** Lo que Camila le dice a la persona, entero y desde el código: nunca vuelve al proveedor. */
  respuesta: string;
  /** Lo que el equipo lee en el caso, ya comprobado (en español, sin datos de otra persona). */
  resumen: string;
  /** El motivo con el que se abre el caso, o null si no hace falta una persona. */
  caso: 'dinero' | 'ayuda' | null;
  /** Lo arregla la propia persona (actualizar, conectarse…): insistir no abre un caso. */
  leTocaASuTelefono?: boolean;
  /** De qué se quejó exactamente: repetir ESA queja es insistir; otra queja del mismo tema, no. */
  queja?: string;
  /** No se encontró nada: contestarlo no da por resuelto un caso que ya estaba abierto. */
  nada?: boolean;
};

export const di = (idioma: IdiomaCamila, es: string, en: string) => (idioma === 'en' ? en : es);
export const plata = (monto: number, moneda: string, idioma: IdiomaCamila) =>
  formatearMonto(Math.abs(monto), moneda, idioma);

const aFecha = (s: string) =>
  new Date(/[TZ]/.test(s) ? (s.endsWith('Z') ? s : `${s}Z`) : `${s.replace(' ', 'T')}Z`);
export const minutosDesde = (s: string, ahora = Date.now()) =>
  Math.floor((ahora - aFecha(s).getTime()) / 60_000);

/** «hoy a las 3:20 p. m.», «ayer a las…», «el 21 de diciembre a las…», en la hora de su ciudad. */
export function cuandoFue(s: string, tz: string, idioma: IdiomaCamila, ahora = new Date()): string {
  const d = aFecha(s);
  const lengua = idioma === 'en' ? 'en-US' : 'es-US';
  const dia = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: tz });
  const hora = d.toLocaleTimeString(lengua, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: tz,
  });
  const ayer = new Date(ahora.getTime() - 86_400_000);
  const cual =
    dia(d) === dia(ahora)
      ? di(idioma, 'hoy', 'today')
      : dia(d) === dia(ayer)
        ? di(idioma, 'ayer', 'yesterday')
        : `${di(idioma, 'el ', 'on ')}${d.toLocaleDateString(lengua, { day: 'numeric', month: 'long', timeZone: tz })}`;
  return di(idioma, `${cual} a las ${hora}`, `${cual} at ${hora}`);
}

export const unir = (partes: string[], idioma: IdiomaCamila) =>
  partes.length < 2
    ? (partes[0] ?? '')
    : `${partes.slice(0, -1).join(', ')} ${di(idioma, 'y', 'and')} ${partes.at(-1)}`;

const SERVICIOS = new Map<string, [string, string]>([
  ['moto', ['Moto', 'Moto']],
  ['carro', ['Carro', 'Car']],
  ['comida', ['Comida', 'Food']],
  ['envios', ['Envíos', 'Deliveries']],
  ['tiendas', ['Tiendas', 'Stores']],
  ['carga', ['Carga', 'Cargo']],
  ['motocarga', ['Motocarga', 'Cargo moto']],
  ['motocarro', ['Motocarro', 'Moto taxi']],
]);
export const nombreDe = (s: string, idioma: IdiomaCamila) =>
  SERVICIOS.get(s)?.[idioma === 'en' ? 1 : 0] ?? s.replace(/_/g, ' ');

/** La hora de la ciudad de la persona (su zona); sin zona, la de Caracas para Venezuela o Miami. */
export async function horaDe(c: Contexto): Promise<string> {
  const f = c.persona.zona_id
    ? await c.db
        .prepare('SELECT zona_horaria FROM zonas WHERE id = ?')
        .bind(c.persona.zona_id)
        .first<{ zona_horaria: string }>()
    : null;
  return f?.zona_horaria ?? (c.persona.pais === 'VE' ? 'America/Caracas' : 'America/New_York');
}
