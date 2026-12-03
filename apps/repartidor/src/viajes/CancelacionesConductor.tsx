import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { enIdioma, formatearMonto } from '@tumbite/compartido';
import { C, e, useSesion, Text } from '@tumbite/movil';

/**
 * C-CANCELACION-JUSTA, ajuste de Richard (2 dic 2026: «al conductor afectado se le paga AL INSTANTE…
 * en su billetera de saldo para trabajar») — todos los países. Lo que el conductor recibió por las
 * cancelaciones y los «no se presentó» de sus pasajeros: cada uno se acredita al momento en su saldo
 * para trabajar (paga comisiones y carreras dentro de Divoox; no es efectivo y no se retira).
 */
type Cancelacion = {
  id: string;
  motivo: 'cancelacion' | 'no_se_presento';
  monto: number;
  moneda: string;
  creadaEn: string;
};

const T = {
  es: {
    titulo: 'Cancelaciones',
    total: (m: string) => `Recibiste ${m} en los últimos 30 días`,
    linea: (m: string, que: string, dia: string) => `Te acreditamos ${m} por ${que} del ${dia}`,
    que: { cancelacion: 'la cancelación', no_se_presento: 'el «no se presentó»' },
    ayuda:
      'Va a tu saldo para trabajar: paga tus comisiones y carreras dentro de Divoox. No es efectivo y no se retira.',
  },
  en: {
    titulo: 'Cancellations',
    total: (m: string) => `You received ${m} in the last 30 days`,
    linea: (m: string, que: string, dia: string) => `We credited you ${m} for ${que} on ${dia}`,
    que: { cancelacion: 'the cancellation', no_se_presento: 'the no-show' },
    ayuda:
      'It goes to your balance to work with: it pays your commissions and rides inside Divoox. It’s not cash and can’t be withdrawn.',
  },
};

export function CancelacionesConductor() {
  const { api, idioma } = useSesion();
  const t = enIdioma(T, idioma);
  const [d, setD] = useState<{
    acreditado: number;
    moneda: string;
    cancelaciones: Cancelacion[];
  } | null>(null);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ acreditado: number; moneda: string; cancelaciones: Cancelacion[] }>(
        'GET',
        '/datos/conductor/cancelaciones',
      )
      .then((r) => {
        if (vivo) setD(r);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api]);
  if (!d || !d.cancelaciones.length) return null;
  const m = (n: number, moneda: string) => formatearMonto(n, moneda, idioma);
  return (
    <View style={e.tarjeta} testID="cancelaciones-conductor">
      <Text style={{ fontWeight: '800', color: C.secundario }}>{t.titulo}</Text>
      <Text style={{ fontWeight: '700', color: C.exito }} testID="cancelaciones-acreditado">
        {t.total(m(d.acreditado, d.moneda))}
      </Text>
      {d.cancelaciones.map((c) => (
        <Text key={c.id} style={{ color: C.secundario }}>
          {t.linea(
            m(c.monto, c.moneda),
            c.motivo === 'no_se_presento' ? t.que.no_se_presento : t.que.cancelacion,
            c.creadaEn.slice(0, 10),
          )}
        </Text>
      ))}
      <Text style={{ color: '#666B73', fontSize: 12, marginTop: 4 }}>{t.ayuda}</Text>
    </View>
  );
}
