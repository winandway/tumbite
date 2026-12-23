import type { ReactNode } from 'react';
import { View } from 'react-native';
import {
  type Idioma,
  enIdioma,
  explicarNegativo,
  formatearMonto,
  nombrarMovimiento,
} from '@tumbite/compartido';
import { Boton, C, e, Text } from '@tumbite/movil';
import { etiquetaMovimiento } from './billetera/etiquetaMovimiento';
import { resumenDelMes } from './billetera/resumenMes';

export type Movimiento = {
  id: string;
  pedidoId: string | null;
  monto: number;
  concepto: 'venta' | 'entrega' | 'propina' | 'retiro' | 'ajuste' | 'regalo';
  fecha: string;
  /** El viaje del movimiento (cobro con tarjeta o regalo que lo pagó): una carrera por viaje. */
  operacionId?: string | null;
  /**
   * C-SALDO-CLIENTE: «saldo_divoox» = lo que Divoox le paga por el Saldo Divoox del pasajero.
   * C-ETIQUETAS-BILLETERA: también «pago_movil», «cobro_efectivo», «cobro_efectivo_devuelto» y
   * «regalo_a_saldo» (cada uno con su nombre en la billetera).
   */
  origen?: string | null;
  /** C-AJUSTE-CON-NOMBRE: el viaje en que cobró una cancelación anterior, y cómo se pagó. */
  viajeFecha?: string | null;
  metodoViaje?: string | null;
};
export type DatosBilletera = {
  saldo: number;
  cuentaConectada: boolean;
  pagosActivos: boolean;
  movimientos?: Movimiento[];
  /** Fase 0: false = retiros en pausa (la billetera lo dice en vez del botón). */
  retirosActivos?: boolean;
  /** Fase 0: retiros que Stripe todavía está confirmando. */
  retirosEnProceso?: { id: string; monto: number; estado: string; fecha: string }[];
  /**
   * C-RETIRO-PAGO-MOVIL: fuera de EE. UU. el retiro no va por Stripe: lo paga el Gerente de Zona por
   * pago móvil. Un servidor viejo no lo manda y la billetera sigue como siempre.
   */
  retiroPorGerente?: boolean;
};

const T = {
  es: {
    disponible: 'Disponible para retirar',
    ganadoMes: 'Ganado este mes',
    // C-PROMO-PASADA-A-SALDO: lo que se puede retirar va aparte de lo que ya está en el saldo.
    ganadoRetirable: 'Ganado para retirar',
    pasadoASaldo: 'Con promoción, en tu saldo',
    reglaPromo: (monto: string) =>
      `Este mes ${monto} de tus carreras los pagó una promoción de Divoox y ya están en tu saldo para comisiones. Por eso no aparecen aquí para retirar: no se perdieron ni se te deben en efectivo.`,
    propinasMes: 'Propinas este mes',
    retirado: 'Retirado este mes',
    retirar: 'Retirar a mi banco',
    minimo: 'Puedes retirar desde 1 dólar.',
    conectar: 'Conectar mi cuenta bancaria',
    conectarAyuda: 'Tus datos bancarios los escribes en Stripe. Divoox nunca los ve.',
    movimientos: 'Movimientos',
    sinMovimientos: 'Aquí verás cada entrega, propina y retiro.',
    pedido: 'Pedido',
    enProcesoTitulo: 'Retiros en proceso',
    enProceso: 'En proceso',
    enProcesoAyuda:
      'Ya salió de tu saldo y Stripe lo está confirmando. Llega a tu banco en cuanto se confirme.',
    pausa: 'Los retiros están en pausa por mantenimiento. Tu saldo está a salvo.',
  },
  en: {
    disponible: 'Available to withdraw',
    ganadoMes: 'Earned this month',
    ganadoRetirable: 'Earned to withdraw',
    pasadoASaldo: 'With a promotion, in your balance',
    reglaPromo: (monto: string) =>
      `This month ${monto} of your trips was paid by a Divoox promotion and is already in your balance for commissions. That is why it does not show here to withdraw: it was not lost and is not owed to you in cash.`,
    propinasMes: 'Tips this month',
    retirado: 'Withdrawn this month',
    retirar: 'Withdraw to my bank',
    minimo: 'You can withdraw from $1.',
    conectar: 'Connect my bank account',
    conectarAyuda: 'You enter your bank details on Stripe. Divoox never sees them.',
    movimientos: 'Activity',
    sinMovimientos: 'Every delivery, tip, and withdrawal will show up here.',
    pedido: 'Order',
    enProcesoTitulo: 'Withdrawals in progress',
    enProceso: 'In progress',
    enProcesoAyuda:
      'It already left your balance and Stripe is confirming it. It reaches your bank once confirmed.',
    pausa: 'Withdrawals are paused for maintenance. Your balance is safe.',
  },
};

/**
 * La billetera del repartidor, como la de una app de banco: el saldo grande arriba, lo ganado,
 * las propinas y lo retirado del mes, y cada movimiento con su fecha. Candado C-BILLETERA-REP.
 */
export function BilleteraRepartidor({
  datos,
  idioma,
  retirar,
  conectar,
  retiroGerente,
  pasarSaldo,
}: {
  datos: DatosBilletera;
  idioma: Idioma;
  retirar: () => void;
  conectar: () => void;
  /** C-RETIRO-PAGO-MOVIL: «Retirar a mi banco» con el Gerente de Zona (va en lugar de Stripe). */
  retiroGerente?: ReactNode;
  pasarSaldo?: ReactNode;
}) {
  const t = enIdioma(T, idioma);
  const movs = datos.movimientos ?? [];
  // C-PROMO-PASADA-A-SALDO: lo que salió de sus ganancias hacia su saldo para comisiones (carreras
  // pagadas con promoción) nunca se suma como retirable.
  const { ganado, pasadoASaldo, ganadoRetirable, propinas, retirado } = resumenDelMes(
    movs,
    new Date().toISOString().slice(0, 7),
  );
  // Billetera de Stripe: solo pedidos con tarjeta, que hoy solo se cobran en USD (C-TARIFAS-PAIS).
  const dinero = (c: number) => formatearMonto(c, 'USD', idioma);
  // C-AJUSTE-CON-NOMBRE: con saldo negativo no se habla de «retirar»: se explica de qué es.
  const negativo = explicarNegativo(datos.saldo, movs, idioma);
  const fecha = (f: string) =>
    new Date(`${f.replace(' ', 'T')}Z`).toLocaleString(idioma, {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });

  return (
    <View>
      <View
        style={{
          backgroundColor: negativo ? C.secundario : '#087442',
          borderRadius: 20,
          padding: 20,
          marginBottom: 12,
        }}
        accessibilityRole="summary"
      >
        <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>
          {negativo?.titulo ?? t.disponible}
        </Text>
        <Text style={{ color: '#FFFFFF', fontSize: 40, fontWeight: '800', marginVertical: 6 }}>
          {dinero(Math.abs(datos.saldo))}
        </Text>
        {negativo ? (
          <Text
            testID="billetera-negativo"
            style={{ color: '#FFFFFF', lineHeight: 20, marginBottom: 8 }}
          >
            {negativo.texto}
          </Text>
        ) : null}
        {pasadoASaldo > 0 ? (
          <Text
            testID="billetera-regla-promo"
            style={{ color: '#FFFFFF', lineHeight: 20, marginBottom: 8 }}
          >
            {t.reglaPromo(dinero(pasadoASaldo))}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 }}>
          {(pasadoASaldo > 0
            ? [
                [t.ganadoRetirable, ganadoRetirable],
                [t.pasadoASaldo, pasadoASaldo],
                [t.propinasMes, propinas],
                [t.retirado, retirado],
              ]
            : [
                [t.ganadoMes, ganado],
                [t.propinasMes, propinas],
                [t.retirado, retirado],
              ]
          ).map(([titulo, monto]) => (
            <View key={String(titulo)} style={{ flex: 1, minWidth: 120 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 12 }}>{titulo}</Text>
              <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{dinero(Number(monto))}</Text>
            </View>
          ))}
        </View>
      </View>
      {datos.retirosEnProceso?.length ? (
        <View style={e.tarjeta} accessibilityLabel={t.enProcesoTitulo}>
          <Text style={{ fontWeight: '800', marginBottom: 4 }}>{t.enProcesoTitulo}</Text>
          {datos.retirosEnProceso.map((r) => (
            <View
              key={r.id}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                gap: 8,
                paddingVertical: 4,
              }}
            >
              <Text style={{ flexShrink: 0, color: '#087442' }}>{dinero(r.monto)}</Text>
              <Text
                style={{ fontWeight: '700', color: '#087442', flexShrink: 1, textAlign: 'right' }}
              >
                {t.enProceso}
              </Text>
            </View>
          ))}
          <Text style={{ color: '#666B73', fontSize: 13, marginTop: 4 }}>{t.enProcesoAyuda}</Text>
        </View>
      ) : null}
      {datos.retiroPorGerente && retiroGerente ? (
        retiroGerente
      ) : datos.pagosActivos && datos.retirosActivos === false ? (
        <Text style={{ color: '#666B73', marginBottom: 12 }}>{t.pausa}</Text>
      ) : datos.pagosActivos ? (
        datos.saldo >= 100 ? (
          <Boton texto={t.retirar} exito alTocar={retirar} />
        ) : negativo ? null : (
          <Text style={{ color: '#666B73', marginBottom: 12 }}>{t.minimo}</Text>
        )
      ) : (
        <View style={{ marginBottom: 8 }}>
          <Boton texto={t.conectar} alTocar={conectar} secundario />
          <Text style={{ color: '#666B73', marginTop: -4, marginBottom: 8 }}>
            {t.conectarAyuda}
          </Text>
        </View>
      )}
      {pasarSaldo}
      <Text style={{ fontSize: 18, fontWeight: '800', color: C.secundario, marginVertical: 8 }}>
        {t.movimientos}
      </Text>
      {movs.length === 0 ? <Text style={e.tarjeta}>{t.sinMovimientos}</Text> : null}
      {movs.length > 0 ? (
        <View style={e.tarjeta}>
          {movs.map((m, i) => {
            const nombre = nombrarMovimiento(m, idioma);
            return (
              <View
                key={m.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: 10,
                  borderTopWidth: i === 0 ? 0 : 1,
                  borderTopColor: '#EEEEEE',
                }}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ fontWeight: '700' }}>
                    {/* C-ETIQUETAS-BILLETERA: el nombre sale de una sola pieza, por su origen;
                        C-AJUSTE-CON-NOMBRE pone antes el nombre que explica una cancelación. */}
                    {m.origen === 'saldo_divoox' || m.origen === 'pago_movil'
                      ? etiquetaMovimiento(m, idioma)
                      : (nombre?.titulo ?? etiquetaMovimiento(m, idioma))}
                  </Text>
                  {nombre?.explicacion ? (
                    <Text style={{ color: '#4A4F57', fontSize: 13, marginVertical: 2 }}>
                      {nombre.explicacion}
                    </Text>
                  ) : null}
                  <Text style={{ color: '#666B73', fontSize: 13 }}>
                    {fecha(m.fecha)}
                    {m.pedidoId ? ` · ${t.pedido} #${m.pedidoId.slice(0, 4).toUpperCase()}` : ''}
                  </Text>
                </View>
                <Text style={{ fontWeight: '800', color: m.monto < 0 ? C.secundario : '#0D7A3A' }}>
                  {m.monto > 0 ? '+' : ''}
                  {dinero(m.monto)}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
