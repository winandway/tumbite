import { formatearMonto } from './dinero';
import type { Idioma } from './idiomas';

/**
 * C-CUPON-COMIDA-GERENTE (26 dic 2026, Richard: «poner exactamente qué combo lleva el cupón… que la
 * comida es gratis, que el dueño del cupón debe pagarle al de la moto cuando llegue con la comida. Eso
 * debe ir en el tiquecito del cupón») — todos los países. El texto del tique de un cupón de comida, el
 * mismo en el panel del equipo y en el del Gerente de Zona, para WhatsApp, correo e impresión.
 * Siempre «conductor», nunca «repartidor».
 */
export type TiqueCuponComida = {
  codigo: string;
  /** Centavos de la moneda del comercio. */
  valor: number;
  moneda: string;
  restaurante: string;
  /** Qué combo lleva (vacío en los cupones viejos, que solo dicen el monto). */
  combo: string;
  /** AAAA-MM-DD (el último día que sirve, en la fecha de la ciudad), o null si no vence. */
  vence: string | null;
};

export type LineasTique = {
  titulo: string;
  /** «Combo: perro caliente con refresco» (o el monto, si el cupón no nombra un combo). */
  queLleva: string;
  donde: string;
  codigo: string;
  gratis: string;
  carrera: string;
  pasos: string[];
  vigencia: string;
};

/** «2027-01-15» → «15 de enero de 2027» / «January 15, 2027». Nunca la fecha cruda en un tique. */
export function diaDelTique(dia: string, idioma: Idioma): string {
  const [y, m, d] = dia.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return dia;
  try {
    return new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(y, m - 1, d)));
  } catch {
    return dia;
  }
}

/** Las piezas del tique (para dibujarlo o imprimirlo). */
export function lineasTiqueCuponComida(c: TiqueCuponComida, idioma: Idioma): LineasTique {
  const monto = formatearMonto(c.valor, c.moneda, idioma);
  const combo = c.combo.trim();
  if (idioma === 'en')
    return {
      titulo: 'Divoox food coupon',
      queLleva: combo ? `Combo: ${combo}` : `Worth ${monto} of food`,
      donde: `At ${c.restaurante}`,
      codigo: c.codigo,
      gratis: 'The food is free: it is already paid for.',
      carrera:
        'When your order arrives, you pay the driver the delivery and the service shown in the app.',
      pasos: [
        combo
          ? `Open the Divoox app and order “${combo}” at ${c.restaurante}.`
          : `Open the Divoox app and order at ${c.restaurante}.`,
        'In your cart, enter the code under “Coupon”.',
        `The coupon covers up to ${monto} of food. If you order more, you pay the difference.`,
      ],
      vigencia: c.vence ? `Single use, valid until ${diaDelTique(c.vence, 'en')}.` : 'Single use.',
    };
  return {
    titulo: 'Cupón de comida de Divoox',
    queLleva: combo ? `Combo: ${combo}` : `Vale ${monto} de comida`,
    donde: `En ${c.restaurante}`,
    codigo: c.codigo,
    gratis: 'La comida es gratis: ya está pagada.',
    carrera:
      'Cuando llegue tu pedido, le pagas al conductor la carrera y el servicio que te muestra la app.',
    pasos: [
      combo
        ? `Abre la app Divoox y pide «${combo}» en ${c.restaurante}.`
        : `Abre la app Divoox y pide en ${c.restaurante}.`,
      'En tu carrito, escribe el código en «Cupón».',
      `El cupón cubre hasta ${monto} de comida. Si pides algo más, pagas la diferencia.`,
    ],
    vigencia: c.vence
      ? `Sirve una sola vez, hasta el ${diaDelTique(c.vence, 'es')}.`
      : 'Sirve una sola vez.',
  };
}

/** El tique en texto plano, listo para WhatsApp o correo. */
export function textoTiqueCuponComida(c: TiqueCuponComida, idioma: Idioma): string {
  const l = lineasTiqueCuponComida(c, idioma);
  return [
    l.titulo,
    '',
    l.queLleva,
    l.donde,
    '',
    `${idioma === 'en' ? 'Your code' : 'Tu código'}: ${l.codigo}`,
    '',
    l.gratis,
    l.carrera,
    '',
    idioma === 'en' ? 'How to use it:' : 'Cómo usarlo:',
    ...l.pasos.map((p, i) => `${i + 1}. ${p}`),
    '',
    l.vigencia,
  ].join('\n');
}
