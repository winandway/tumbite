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

export type Movimiento = {
  id: string;
  pedidoId: string | null;
  monto: number;
  concepto: 'venta' | 'entrega' | 'propina' | 'retiro' | 'ajuste' | 'regalo';
  fecha: string;
  /** El viaje del movimiento (cobro con tarjeta o regalo que lo pagó): una carrera por viaje. */
  operacionId?: string | null;
  /** C-SALDO-CLIENTE: «saldo_divoox» = lo que Divoox le paga por el Saldo Divoox del pasajero. */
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
    propinasMes: 'Propinas este mes',
    retirado: 'Retirado este mes',
    retirar: 'Retirar a mi banco',
    minimo: 'Puedes retirar desde 1 dólar.',
    conectar: 'Conectar mi cuenta bancaria',
    conectarAyuda: 'Tus datos bancarios los escribes en Stripe. Divoox nunca los ve.',
    movimientos: 'Movimientos',
    sinMovimientos: 'Aquí verás cada entrega, propina y retiro.',
    saldoPasajero: 'Saldo Divoox del pasajero',
    retiroPagoMovil: 'Retiro a tu pago móvil',
    devueltoPagoMovil: 'Retiro anulado: volvió a tu saldo',
    conceptos: {
      venta: 'Venta',
      entrega: 'Entrega',
      propina: 'Propina',
      retiro: 'Retiro a tu banco',
      ajuste: 'Ajuste hecho por Divoox',
      regalo: 'Regalo',
    },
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
    propinasMes: 'Tips this month',
    retirado: 'Withdrawn this month',
    retirar: 'Withdraw to my bank',
    minimo: 'You can withdraw from $1.',
    conectar: 'Connect my bank account',
    conectarAyuda: 'You enter your bank details on Stripe. Divoox never sees them.',
    movimientos: 'Activity',
    sinMovimientos: 'Every delivery, tip, and withdrawal will show up here.',
    saldoPasajero: 'Rider’s Divoox Balance',
    retiroPagoMovil: 'Withdrawal to your mobile payment',
    devueltoPagoMovil: 'Withdrawal canceled: back in your balance',
    conceptos: {
      venta: 'Sale',
      entrega: 'Delivery',
      propina: 'Tip',
      retiro: 'Withdrawal to your bank',
      ajuste: 'Adjustment made by Divoox',
      regalo: 'Gift',
    },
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
}: {
  datos: DatosBilletera;
  idioma: Idioma;
  retirar: () => void;
  conectar: () => void;
  /** C-RETIRO-PAGO-MOVIL: «Retirar a mi banco» con el Gerente de Zona (va en lugar de Stripe). */
  retiroGerente?: ReactNode;
}) {
  const t = enIdioma(T, idioma);
  const movs = datos.movimientos ?? [];
  const mes = new Date().toISOString().slice(0, 7);
  const delMes = movs.filter((m) => m.fecha.slice(0, 7) === mes);
  const suma = (f: (m: Movimiento) => boolean) => delMes.filter(f).reduce((s, m) => s + m.monto, 0);
  const ganado = suma((m) => m.monto > 0);
  const propinas = suma((m) => m.concepto === 'propina');
  const retirado = Math.max(0, -suma((m) => m.concepto === 'retiro'));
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
          backgroundColor: C.secundario,
          borderRadius: 20,
          padding: 20,
          marginBottom: 12,
        }}
        accessibilityRole="summary"
      >
        <Text style={{ color: '#BDBDBD', fontWeight: '600' }}>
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
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 6 }}>
          {[
            [t.ganadoMes, ganado],
            [t.propinasMes, propinas],
            [t.retirado, retirado],
          ].map(([titulo, monto]) => (
            <View key={String(titulo)} style={{ flex: 1 }}>
              <Text style={{ color: '#BDBDBD', fontSize: 12 }}>{titulo}</Text>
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
              style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}
            >
              <Text>{dinero(r.monto)}</Text>
              <Text style={{ fontWeight: '700', color: '#8A5300' }}>{t.enProceso}</Text>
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
          <Boton texto={t.retirar} alTocar={retirar} />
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
                    {m.origen === 'saldo_divoox'
                      ? t.saldoPasajero
                      : m.origen === 'pago_movil'
                        ? m.monto < 0
                          ? t.retiroPagoMovil
                          : t.devueltoPagoMovil
                        : (nombre?.titulo ?? t.conceptos[m.concepto] ?? m.concepto)}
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
