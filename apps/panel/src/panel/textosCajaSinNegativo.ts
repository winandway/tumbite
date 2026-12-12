import type { Idioma } from '@tumbite/compartido';

/**
 * C-CAJA-SIN-NEGATIVO y C-EFECTIVO-EN (9 dic 2026, orden de Richard) — Venezuela: los textos del
 * superadmin para la moneda del efectivo, el aviso de fondo en bolívares y lo que Divoox debe en la
 * zona del Gerente. Sus «?» abren los párrafos 22, 23 y 24 de la guía interna «divoox-agents».
 */
const ES = {
  efectivoEn: 'El efectivo se entrega en',
  efectivoDolares: 'Dólares',
  efectivoBolivares: 'Bolívares a la tasa del día',
  saldoVenderEn: 'Saldo para vender',
  saldoDolares: 'Dólares',
  saldoBolivares: 'Bolívares (prepago)',
  colEfectivo: 'Efectivo en',
  colSaldo: 'Saldo para vender en',
  deudaTitulo: 'Lo que Divoox debe en su zona',
  deudaConductores: (n: number) =>
    n === 1 ? '1 conductor con saldo por cobrar' : `${n} conductores con saldo por cobrar`,
  deudaBilleteras: 'En sus billeteras',
  deudaRetiros: (n: number) =>
    n === 1 ? '1 retiro esperando su pago' : `${n} retiros esperando su pago`,
  deudaTotal: 'Total que se debe',
  fondoQueda: 'Fondo que le queda',
  seDebe: 'Lo que se debe en su zona',
  noAlcanza: (falta: string) =>
    `El fondo no alcanza: faltan ${falta}. Recárgale antes de que los conductores esperen.`,
  alcanza: 'El fondo alcanza para lo que se debe en su zona.',
  sinTasa: 'Hoy no hay tasa: no se puede comparar en bolívares.',
  colConductor: 'Conductor',
  colBilletera: 'En billetera',
  colRetiro: 'Retiro esperando',
  colTotal: 'Total',
  sinDeuda: 'Nadie en su zona tiene saldo por cobrar.',
  avisoBs: 'Avisarme cuando el fondo baje de (Bs.)',
  avisoBsPista: 'Vacío: se usa el aviso en dólares de sus topes, a la tasa de hoy.',
  guardar: 'Guardar',
  guardado: 'Guardado.',
};
type T = typeof ES;
const EN: T = {
  efectivoEn: 'Cash is paid in',
  efectivoDolares: 'Dollars',
  efectivoBolivares: 'Bolívares at today’s rate',
  saldoVenderEn: 'Balance to sell',
  saldoDolares: 'Dollars',
  saldoBolivares: 'Bolívares (prepaid)',
  colEfectivo: 'Cash in',
  colSaldo: 'Balance sold in',
  deudaTitulo: 'What Divoox owes in their zone',
  deudaConductores: (n: number) =>
    n === 1 ? '1 driver with a balance to collect' : `${n} drivers with a balance to collect`,
  deudaBilleteras: 'In their wallets',
  deudaRetiros: (n: number) =>
    n === 1 ? '1 withdrawal waiting to be paid' : `${n} withdrawals waiting to be paid`,
  deudaTotal: 'Total owed',
  fondoQueda: 'Fund left',
  seDebe: 'What is owed in their zone',
  noAlcanza: (falta: string) =>
    `The fund doesn’t cover it: ${falta} short. Top them up before drivers have to wait.`,
  alcanza: 'The fund covers what is owed in their zone.',
  sinTasa: 'No rate today: it can’t be compared in bolívares.',
  colConductor: 'Driver',
  colBilletera: 'In wallet',
  colRetiro: 'Withdrawal waiting',
  colTotal: 'Total',
  sinDeuda: 'Nobody in their zone has a balance to collect.',
  avisoBs: 'Alert me when the fund drops below (Bs.)',
  avisoBsPista: 'Empty: the dollar alert from their limits is used, at today’s rate.',
  guardar: 'Save',
  guardado: 'Saved.',
};
export const textosCajaSinNegativo = (idioma: Idioma): T => (idioma === 'es' ? ES : EN);

/** Los párrafos de la guía interna «divoox-agents» que explica cada parte (mismo orden en ES y EN). */
export const PARRAFO_SIN_NEGATIVO = 22;
export const PARRAFO_AVISO_BS = 23;
export const PARRAFO_EFECTIVO_EN = 24;
