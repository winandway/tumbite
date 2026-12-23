import { useEffect, useState, type ReactNode } from 'react';
import { View, Pressable } from 'react-native';
import {
  type Idioma,
  diaDelTelefono,
  enIdioma,
  explicarNegativo,
  formatearMonto,
  retiroMinimo,
  nombrarMovimiento,
} from '@tumbite/compartido';
import { TarjetaFondos, Accion } from './billetera/Portada';
import { Icono, Boton, C, e, Text } from '@tumbite/movil';
import { etiquetaMovimiento } from './billetera/etiquetaMovimiento';
import { avisoParcial, periodoIncompleto } from './grandes/resumenPeriodo';
import { perteneceAlMes, resumenDelMes } from './billetera/resumenMes';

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
    ganadoRetirable: 'Ganado menos traspasos',
    pasadoASaldo: 'Pasado a saldo para viajes',
    reglaTraspaso: (monto: string) =>
      `Este mes se transfirieron ${monto} de tus ganancias al saldo para viajes. Ese importe se usa para pagar comisiones y ya no está disponible para retirar.`,
    propinasMes: 'Propinas este mes',
    retirado: 'Retiros del mes, incluidos los pendientes',
    retirar: 'Retirar a mi banco',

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
    ganadoRetirable: 'Earnings minus transfers',
    pasadoASaldo: 'Moved to trip balance',
    reglaTraspaso: (monto: string) =>
      `This month, ${monto} moved from your earnings to your trip balance to cover fees. That amount is no longer available to withdraw.`,
    propinasMes: 'Tips this month',
    retirado: 'Withdrawals this month, including pending requests',
    retirar: 'Withdraw to my bank',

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
  ve,
  us,
  oculto,
  mostrarImportes,
  refrescar,
  idioma,
  retirar,
  conectar,
  retiroGerente,
  pasarSaldo,
}: {
  datos: DatosBilletera;
  ve: boolean;
  us: boolean;
  oculto: boolean;
  mostrarImportes: () => void;
  refrescar: () => void;
  idioma: Idioma;
  retirar: () => Promise<string | undefined>;
  conectar: () => void;
  /** C-RETIRO-PAGO-MOVIL: «Retirar a mi banco» con el Gerente de Zona (va en lugar de Stripe). */
  retiroGerente?: ReactNode;
  pasarSaldo?: ReactNode;
}) {
  const t = enIdioma(T, idioma);
  const en = idioma === 'en';
  const [todos, ampliar] = useState(false);
  const [confirmando, confirmar] = useState<number | null>(null);
  const [ocupado, procesar] = useState(false);
  // El comprobante vive solo en esta pantalla. El estado pendiente real permanece en retirosEnProceso.
  const [recibo, mostrarRecibo] = useState<string>();
  useEffect(() => {
    if (!recibo) return;
    const fin = setTimeout(() => mostrarRecibo(undefined), 8000);
    return () => clearTimeout(fin);
  }, [recibo]);
  const minimo = retiroMinimo('USD');
  const movs = datos.movimientos ?? [];
  const mes = diaDelTelefono(new Date()).slice(0, 7);
  const mesParcial = periodoIncompleto(movs, (m) => perteneceAlMes(m, mes));
  const { ganado, pasadoASaldo, ganadoRetirable, propinas, retirado } = resumenDelMes(movs, mes);
  // Billetera de Stripe: solo pedidos con tarjeta, que hoy solo se cobran en USD (C-TARIFAS-PAIS).
  const dinero = (c: number) => (oculto ? '••••' : formatearMonto(c, 'USD', idioma));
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
          borderRadius: 22,
          marginBottom: 14,
        }}
      >
        <TarjetaFondos
          titulo={negativo?.titulo ?? t.disponible}
          importe={dinero(Math.abs(datos.saldo))}
          moneda="USD"
          pie={
            ve
              ? en
                ? 'Withdraw or move to your trip balance.'
                : 'Retira o pasa a tu saldo.'
              : us
                ? en
                  ? 'U.S. bank payouts via Stripe Connect'
                  : 'Pagos a tu banco por Stripe Connect'
                : en
                  ? 'My earnings'
                  : 'Mis ganancias'
          }
          oscura={!!negativo}
          oculto={oculto}
        />
      </View>
      {
        <>
          {negativo || pasadoASaldo > 0 ? (
            <View
              style={{
                padding: 14,
                borderRadius: 16,
                marginBottom: 12,
                backgroundColor: negativo ? C.secundario : '#087442',
              }}
            >
              {negativo ? (
                <Text
                  testID="billetera-negativo"
                  style={{ color: '#FFFFFF', lineHeight: 20, marginBottom: 8 }}
                >
                  {oculto ? '••••' : negativo.texto}
                </Text>
              ) : null}
              {pasadoASaldo > 0 ? (
                <Text
                  testID="billetera-regla-promo"
                  style={{ color: '#FFFFFF', lineHeight: 20, marginBottom: 8 }}
                >
                  {t.reglaTraspaso(dinero(pasadoASaldo))}
                </Text>
              ) : null}
            </View>
          ) : null}
          {recibo && us && !oculto ? (
            <Text accessibilityRole="alert" style={{ color: C.exito, fontWeight: '700' }}>
              {recibo}
            </Text>
          ) : null}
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
                    style={{
                      fontWeight: '700',
                      color: '#087442',
                      flexShrink: 1,
                      textAlign: 'right',
                    }}
                  >
                    {t.enProceso}
                  </Text>
                </View>
              ))}
              <Text style={{ color: '#666B73', fontSize: 13, marginTop: 4 }}>
                {t.enProcesoAyuda}
              </Text>
            </View>
          ) : null}
          {us && datos.retiroPorGerente === false ? (
            <View style={{ gap: 12, marginBottom: 18 }}>
              {!datos.pagosActivos ? (
                <>
                  <Accion
                    accion={conectar}
                    id="banco-stripe"
                    tono="verde"
                    icono="business-outline"
                    texto={
                      datos.cuentaConectada
                        ? en
                          ? 'Finish linking my bank'
                          : 'Terminar de conectar mi banco'
                        : t.conectar
                    }
                  />
                  <Text style={{ color: '#555' }}>
                    {en
                      ? 'Enter your U.S. bank details securely with Stripe Connect. Divoox does not see your bank details.'
                      : 'Ingresa tu cuenta bancaria de Estados Unidos en Stripe Connect. Divoox no ve tus datos bancarios.'}
                  </Text>
                </>
              ) : datos.retirosActivos !== true || minimo === null ? (
                <Text>{t.pausa}</Text>
              ) : datos.saldo >= minimo ? (
                !oculto && confirmando === datos.saldo ? (
                  <>
                    <Text>
                      {en
                        ? 'Send the full balance to your linked bank?'
                        : '¿Enviar todo el saldo a tu banco conectado?'}{' '}
                      {dinero(datos.saldo)}
                    </Text>
                    <Boton
                      texto={en ? 'Confirm withdrawal' : 'Confirmar retiro'}
                      exito
                      cargando={ocupado}
                      alTocar={async () => {
                        if (ocupado) return;
                        procesar(true);
                        try {
                          mostrarRecibo(await retirar());
                        } finally {
                          procesar(false);
                          confirmar(null);
                        }
                      }}
                    />
                    <Boton
                      texto={en ? 'Cancel' : 'Cancelar'}
                      secundario
                      alTocar={() => confirmar(null)}
                    />
                  </>
                ) : (
                  <Accion
                    id="retiro-stripe"
                    texto={t.retirar}
                    accion={() => {
                      mostrarImportes();
                      confirmar(datos.saldo);
                    }}
                    tono="verde"
                    icono="push-outline"
                  />
                )
              ) : (
                <Text>
                  {en ? 'The minimum bank withdrawal is ' : 'El retiro mínimo a tu banco es de '}
                  {dinero(minimo)}.
                </Text>
              )}
              <Pressable
                testID="actualizar-banco"
                accessibilityRole="button"
                onPress={refrescar}
                style={{ paddingVertical: 10 }}
              >
                <Text style={{ color: '#087442', fontWeight: '700' }}>
                  {en ? 'Refresh bank status' : 'Actualizar estado del banco'}
                </Text>
              </Pressable>
            </View>
          ) : !us && datos.retiroPorGerente ? (
            retiroGerente
          ) : (
            <View>
              <Text>
                {en
                  ? 'We could not verify your payout method.'
                  : 'No pudimos verificar tu método de retiro.'}
              </Text>
              <Boton texto={en ? 'Retry' : 'Reintentar'} alTocar={refrescar} />
            </View>
          )}
          {pasarSaldo}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 8,
            }}
          >
            <Text
              style={{
                flexShrink: 1,
                fontSize: 18,
                fontWeight: '800',
                color: C.secundario,
                marginVertical: 8,
              }}
            >
              {t.movimientos}
            </Text>
            {movs.length > 4 ? (
              <Pressable accessibilityRole="button" onPress={() => ampliar(!todos)}>
                <Text style={{ fontWeight: '700', color: '#087442' }}>
                  {todos ? (en ? 'Show less' : 'Ver menos') : en ? 'View all' : 'Ver todos'}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {movs.length === 0 ? <Text style={e.tarjeta}>{t.sinMovimientos}</Text> : null}
          {movs.length > 0 ? (
            <View style={e.tarjeta}>
              {movs.slice(0, todos ? undefined : 4).map((m, i) => {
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
                    <View
                      style={{
                        marginRight: 10,
                        backgroundColor: m.monto > 0 ? '#E4F5EC' : '#F4F4F4',
                        borderRadius: 21,
                        padding: 10,
                      }}
                    >
                      <Icono
                        nombre={
                          m.concepto === 'regalo'
                            ? 'gift-outline'
                            : m.concepto === 'retiro'
                              ? 'push-outline'
                              : 'swap-horizontal-outline'
                        }
                        tamano={19}
                        color={m.monto > 0 ? '#087442' : C.secundario}
                      />
                    </View>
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
                        {m.pedidoId
                          ? ` · ${t.pedido} #${m.pedidoId.slice(0, 4).toUpperCase()}`
                          : ''}
                      </Text>
                    </View>
                    <Text style={{ fontWeight: '800', color: m.monto < 0 ? '#EB1700' : '#0D7A3A' }}>
                      {m.monto > 0 ? '+' : ''}
                      {dinero(m.monto)}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}
          <View
            style={{ padding: 14, marginTop: 14, borderRadius: 16, backgroundColor: '#F6F6F6' }}
          >
            {mesParcial ? (
              <Text
                testID="billetera-mes-parcial"
                style={{ color: C.secundario, fontWeight: '700', fontSize: 13 }}
              >
                {avisoParcial(idioma)}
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
                  <Text style={{ color: C.secundario, fontSize: 12 }}>{titulo}</Text>
                  <Text style={{ color: '#087442', fontWeight: '700' }}>
                    {dinero(Number(monto))}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </>
      }
    </View>
  );
}
