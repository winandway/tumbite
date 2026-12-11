import type { Idioma } from '@tumbite/compartido';

/**
 * C-PASAR-A-SALDO-CONFIRMA (9 dic 2026, Gerencia; caso José Guerrero, Guayana) — todos los países con
 * saldo prepago. Un conductor tocó «Pasar a mi saldo» creyendo que retiraba: ese dinero va a su saldo
 * para pagar comisiones y ya no se retira. Ahora el botón dice para qué es, no se parece al de retirar
 * (no va en verde) y pide confirmación con esas palabras antes de mover nada.
 */
const T = {
  es: {
    boton: 'Pasar a mi saldo para comisiones',
    nota: 'Ese dinero queda para pagar las comisiones de tus carreras y ya no se puede retirar. Si quieres cobrarlo, usa «Retirar».',
    confirmar: (monto: string) =>
      `¿Pasar ${monto} a tu saldo para trabajar? Ese dinero queda para pagar las comisiones de tus carreras y ya no se puede retirar. Si quieres cobrarlo, toca «No» y usa «Retirar».`,
  },
  en: {
    boton: 'Move to my balance for commissions',
    nota: 'That money is used to pay your ride commissions and can no longer be withdrawn. If you want to cash it out, use «Withdraw».',
    confirmar: (monto: string) =>
      `Move ${monto} to your driving balance? That money is used to pay your ride commissions and can no longer be withdrawn. If you want to cash it out, tap «No» and use «Withdraw».`,
  },
};

export const textosPasarASaldo = (idioma: Idioma) => (idioma === 'en' ? T.en : T.es);

/**
 * Pasa los regalos por cobrar al saldo solo si el conductor lo confirma. Devuelve lo que pasó, o
 * null si dijo que no (entonces no se llama al servidor).
 */
export async function pasarASaldo(p: {
  monto: string;
  idioma: Idioma;
  confirmar: (texto: string) => Promise<boolean>;
  pedir: () => Promise<{ monto: number }>;
}): Promise<{ monto: number } | null> {
  if (!(await p.confirmar(textosPasarASaldo(p.idioma).confirmar(p.monto)))) return null;
  return p.pedir();
}
