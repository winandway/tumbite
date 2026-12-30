import { formatearMonto } from '@tumbite/compartido';
import { SOLO_VIAJES } from '../variante';

/** C-IPHONE-SOLO-VIAJES: en la app de solo viajes el saldo que da Divoox se llama crédito de viaje. */
const REGALO_ES = SOLO_VIAJES ? 'crédito de viaje' : 'regalo';
const REGALO_EN = SOLO_VIAJES ? 'ride credit' : 'gift';

/**
 * C-WALLET-SALDO (30 nov 2026, prueba real de los 5 $ de bienvenida): la pestaña Wallet del cliente
 * muestra su Saldo Divoox (como el saldo de Uber Cash o de DoorDash), con lo que es regalo, cuándo
 * vence y los últimos movimientos. Antes llevaba a «Tarjetas de regalo», que fuera de EE. UU. decía
 * «llegan muy pronto», y el cliente que recibía los 5 $ no los veía en ninguna parte.
 * Esta pieza solo arma los textos: la pantalla (app/wallet.tsx) los pinta.
 */

export type SaldoWallet = {
  habilitado: boolean;
  disponible: number;
  regalo?: number;
  prepago?: number;
  proximoVence?: { monto: number; venceEn: string } | null;
  /** C-PROMO-VENCE-ZONA: el aviso del servidor (ya en el idioma de la persona) o null. */
  avisoVence?: { texto: string; cuenta: string } | null;
  /** C-PROMO-TERMINADA: «Promoción de lanzamiento terminada» y su agradecimiento, o null. */
  promoTerminada?: { titulo: string; cuerpo: string } | null;
  moneda: string;
  movimientos: { id: string; monto: number; concepto: string; creadoEn: string }[];
};

type Idioma = 'es' | 'en';

const CONCEPTO: Record<Idioma, Map<string, string>> = {
  es: new Map(
    Object.entries({
      regalo: SOLO_VIAJES ? 'Crédito de viaje' : 'Regalo de Divoox',
      recarga: 'Recarga de saldo',
      uso_viaje: 'Pago de un viaje',
      devolucion: 'Devolución',
      ajuste: 'Ajuste del equipo',
      cierre_cuenta: 'Cierre de la cuenta',
      vencimiento: 'Promoción terminada',
    }),
  ),
  en: new Map(
    Object.entries({
      regalo: SOLO_VIAJES ? 'Ride credit' : 'Gift from Divoox',
      recarga: 'Balance top-up',
      uso_viaje: 'Ride payment',
      devolucion: 'Refund',
      ajuste: 'Team adjustment',
      cierre_cuenta: 'Account closed',
      vencimiento: 'Promotion ended',
    }),
  ),
};

/**
 * «2026-12-30 02:45:42» (hora del servidor, UTC) → la fecha en la hora del teléfono («29 dic» en
 * Venezuela), la misma que dice el aviso del regalo.
 */
export function fechaCorta(utc: string, idioma: Idioma): string {
  const d = new Date(`${utc.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return '';
  return d
    .toLocaleDateString(idioma === 'en' ? 'en-US' : 'es', {
      day: 'numeric',
      month: 'short',
    })
    .replace('.', '');
}

export type ResumenWallet = {
  /** Si se muestra la tarjeta del saldo (país con saldo, o algo de saldo). */
  mostrar: boolean;
  total: string;
  /** «Incluye 5,00 US$ de regalo» (solo si hay regalo). */
  detalle: string | null;
  /** «Tu regalo de 5,00 US$ vence el 29 dic». */
  vence: string | null;
  /** C-PROMO-VENCE-ZONA: «Vence en 3 días» + «Tu saldo de promoción de … vence el 15 de diciembre». */
  aviso: { texto: string; cuenta: string } | null;
  terminada: { titulo: string; cuerpo: string } | null;
  movimientos: { id: string; texto: string; monto: string; entra: boolean; fecha: string }[];
};

export function resumenWallet(s: SaldoWallet | null, idioma: Idioma): ResumenWallet | null {
  if (!s) return null;
  const dinero = (c: number) => formatearMonto(c, s.moneda || 'USD', idioma);
  const regalo = Number(s.regalo ?? 0);
  const prepago = Number(s.prepago ?? 0);
  let detalle: string | null = null;
  if (regalo > 0 && prepago > 0)
    detalle =
      idioma === 'en'
        ? `${dinero(regalo)} ${REGALO_EN} + ${dinero(prepago)} prepaid`
        : `${dinero(regalo)} de ${REGALO_ES} + ${dinero(prepago)} prepagado`;
  else if (regalo > 0)
    detalle =
      idioma === 'en'
        ? `Includes ${dinero(regalo)} ${REGALO_EN}`
        : `Incluye ${dinero(regalo)} de ${REGALO_ES}`;
  const pv = s.proximoVence;
  const vence =
    pv && pv.monto > 0
      ? idioma === 'en'
        ? `Your ${dinero(pv.monto)} ${REGALO_EN} expires on ${fechaCorta(pv.venceEn, idioma)}`
        : `Tu ${REGALO_ES} de ${dinero(pv.monto)} vence el ${fechaCorta(pv.venceEn, idioma)}`
      : null;
  const conceptos = idioma === 'en' ? CONCEPTO.en : CONCEPTO.es;
  return {
    mostrar: s.habilitado || s.disponible > 0 || s.movimientos.length > 0,
    total: dinero(Math.max(0, s.disponible)),
    detalle,
    // Con el aviso de la regla, la línea de «vence el …» sobra (el aviso dice lo mismo, más claro).
    vence: s.avisoVence ? null : vence,
    aviso: s.avisoVence ?? null,
    terminada: s.promoTerminada ?? null,
    movimientos: s.movimientos.map((m) => ({
      id: m.id,
      texto: conceptos.get(m.concepto) ?? conceptos.get('ajuste') ?? '',
      monto: `${m.monto >= 0 ? '+' : '−'}${dinero(Math.abs(m.monto))}`,
      entra: m.monto >= 0,
      fecha: fechaCorta(m.creadoEn, idioma),
    })),
  };
}
