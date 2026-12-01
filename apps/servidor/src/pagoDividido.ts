import {
  MONEDA_SALDO_DIVOOX,
  type PartesEnMano,
  partesEnMano,
  perfilPasajeros,
  rangoParteDividida,
} from '@tumbite/compartido';
import { apartarSaldoViaje, saldoDeCliente } from './saldoCliente';
import { ErrorDatos } from './validar';

/**
 * C-PAGO-DIVIDIDO (30 nov 2026, orden de Richard; Venezuela y todo país con Saldo Divoox) en la
 * COMIDA. Lo que el cliente paga en mano al repartidor (el total sin propina y, con pago directo al
 * restaurante, sin la comida) se reparte con el mismo orden de los viajes:
 * 1. el Saldo Divoox, hasta donde alcance (se aparta al pedir con la clave `pedido:<id>`, vuelve si el
 *    pedido se cancela y se le paga al repartidor al conciliar, como el regalo de Divoox);
 * 2. el resto, todo en efectivo, todo por Pago Móvil o dividido (`pagoMovilParte` por Pago Móvil y lo
 *    demás en efectivo). La parte del restaurante (pago directo) no cambia: va aparte, como siempre.
 */
export type PlanDividido = {
  saldo: number;
  pagoMovilParte: number | null;
  partes: PartesEnMano;
  monedaSaldo: string;
};

/** Clave del uso del saldo de un pedido de comida (la tabla de usos es común con los viajes). */
export const operacionDePedido = (pedidoId: string) => `pedido:${pedidoId}`;

export async function planDividido(
  db: D1Database,
  p: {
    clienteId: string;
    metodo: string;
    pais: string;
    moneda: string;
    enMano: number;
    usarSaldo: boolean;
    pagoMovilParte: number | null;
  },
): Promise<PlanDividido> {
  const enMano = p.metodo === 'tarjeta' ? 0 : Math.max(0, Math.floor(p.enMano));
  if ((p.usarSaldo || p.pagoMovilParte != null) && p.metodo === 'tarjeta')
    throw new ErrorDatos(
      'El Saldo Divoox y el pago dividido se usan pagando en mano: en efectivo o por Pago Móvil.',
      'metodoPago',
      422,
    );
  let saldo = 0;
  if (p.usarSaldo) {
    if (!perfilPasajeros(p.pais).saldoDivoox || p.moneda !== MONEDA_SALDO_DIVOOX)
      throw new ErrorDatos(
        'El Saldo Divoox todavía no se usa en tu ciudad.',
        'usarSaldoDivoox',
        422,
      );
    saldo = Math.min(enMano, Math.max(0, await saldoDeCliente(db, p.clienteId)));
  }
  const resto = enMano - saldo;
  let pagoMovilParte: number | null = null;
  if (p.pagoMovilParte != null) {
    const rango = rangoParteDividida(resto);
    const mensaje =
      p.metodo !== 'transferencia_repartidor'
        ? 'Para dividir el pago, elige Pago Móvil y escribe cuánto mandas por Pago Móvil; el resto va en efectivo.'
        : !rango
          ? 'Lo que queda por pagar es muy poco para dividirlo. Elige Pago Móvil o Efectivo.'
          : p.pagoMovilParte < rango.min || p.pagoMovilParte > rango.max
            ? `Por Pago Móvil puedes mandar entre ${(rango.min / 100).toFixed(2)} y ${(rango.max / 100).toFixed(2)} ${p.moneda}; el resto va en efectivo.`
            : null;
    if (mensaje) throw new ErrorDatos(mensaje, 'pagoMovilParte', 422);
    pagoMovilParte = p.pagoMovilParte;
  }
  return {
    saldo,
    pagoMovilParte,
    partes: partesEnMano({ enMano: resto, metodo: p.metodo, pagoMovilParte }),
    monedaSaldo: MONEDA_SALDO_DIVOOX,
  };
}

/**
 * Guarda el plan en el pedido recién creado y aparta el saldo. Devuelve false si el saldo ya no
 * alcanza (otro pedido o viaje lo gastó al mismo tiempo): el pedido no debe seguir.
 */
export async function guardarDividido(
  db: D1Database,
  p: { pedidoId: string; clienteId: string; pais: string; aparato: string | null },
  plan: PlanDividido,
): Promise<boolean> {
  if (plan.saldo > 0) {
    const apartado = await apartarSaldoViaje(db, {
      operacionId: operacionDePedido(p.pedidoId),
      clienteId: p.clienteId,
      monto: plan.saldo,
      pais: p.pais,
      aparato: p.aparato,
    });
    if (!apartado) return false;
  }
  if (plan.saldo > 0 || plan.pagoMovilParte != null)
    await db
      .prepare('UPDATE pedidos SET saldo_divoox = ?, pago_movil_parte = ? WHERE id = ?')
      .bind(plan.saldo, plan.pagoMovilParte, p.pedidoId)
      .run();
  return true;
}
