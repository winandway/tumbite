import { diaDelTelefonoDeServidor } from '@tumbite/compartido';
import { esIngreso } from '../grandes/resumenPeriodo';

/**
 * C-PROMO-PASADA-A-SALDO (12 dic 2026, Gerencia) — todos los países. Los números del mes de la pestaña
 * Ganancias de Driver, en una pieza que se puede probar. Lo que salió de las ganancias hacia el saldo
 * para comisiones NUNCA se suma como retirable: va en su propio renglón.
 */
export type MovimientoMes = {
  monto: number;
  concepto: string;
  fecha: string;
  origen?: string | null;
};

export type ResumenMes = {
  /** Todo lo que entró en el mes. */
  ganado: number;
  /** Lo que salió de sus ganancias y está en su saldo para comisiones. No se retira. */
  pasadoASaldo: number;
  /** Lo ganado en el mes que sí queda para retirar: lo ganado menos lo pasado al saldo. */
  ganadoRetirable: number;
  propinas: number;
  retirado: number;
};

export const perteneceAlMes = (m: { fecha: string }, mes: string) =>
  diaDelTelefonoDeServidor(m.fecha).slice(0, 7) === mes;

export function resumenDelMes(movs: MovimientoMes[], mes: string): ResumenMes {
  const delMes = movs.filter((m) => perteneceAlMes(m, mes));
  const suma = (f: (m: MovimientoMes) => boolean) =>
    delMes.filter(f).reduce((s, m) => s + m.monto, 0);
  // La devolución no es dinero nuevo: es el mismo que ya se contó al ganarlo.
  const ganado = suma(esIngreso);
  // C-DEVOLVER-A-GANANCIAS: lo que el equipo devolvió a sus ganancias ya no está en el saldo.
  const devuelto = suma((m) => m.origen === 'saldo_a_ganancias');
  const pasadoASaldo = Math.max(0, -suma((m) => m.origen === 'regalo_a_saldo') - devuelto);
  return {
    ganado,
    pasadoASaldo,
    ganadoRetirable: Math.max(0, ganado - pasadoASaldo),
    propinas: suma((m) => m.concepto === 'propina' || m.origen === 'propina_extra'),
    retirado: Math.max(0, -suma((m) => m.concepto === 'retiro')),
  };
}
