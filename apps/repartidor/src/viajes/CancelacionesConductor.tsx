import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { enIdioma, formatearMonto } from '@tumbite/compartido';
import { C, e, useSesion, Text } from '@tumbite/movil';

/**
 * C-CANCELACION-JUSTA (2 dic 2026, Richard: «se le suma directamente al mototaxista») — todos los
 * países. Lo que el conductor cobra por las cancelaciones y los «no se presentó» de sus pasajeros:
 * «Cobrado» (ya está en sus ganancias) o «Por cobrar» (lo recibe en cuanto el pasajero pague, al
 * recargar su saldo o en su próximo viaje). Divoox no lo adelanta: se dice tal cual.
 */
type Cancelacion = {
  id: string;
  motivo: 'cancelacion' | 'no_se_presento';
  monto: number;
  moneda: string;
  cobrada: boolean;
  creadaEn: string;
};

const T = {
  es: {
    titulo: 'Cancelaciones',
    porCobrar: (m: string) => `Por cobrar: ${m}`,
    ayuda:
      'Lo recibes en cuanto el pasajero pague: al recargar su saldo o en su próximo viaje. El pasajero no puede pedir otro viaje hasta pagarlo.',
    linea: (estado: 'cobrado' | 'pendiente', m: string, que: string, dia: string) =>
      `${estado === 'cobrado' ? 'Cobrado' : 'Por cobrar'}: ${m} por ${que} del ${dia}`,
    que: { cancelacion: 'la cancelación', no_se_presento: '«no se presentó»' },
  },
  en: {
    titulo: 'Cancellations',
    porCobrar: (m: string) => `To collect: ${m}`,
    ayuda:
      'You get it as soon as the rider pays: when they top up their balance or on their next ride. The rider can’t request another ride until they pay.',
    linea: (estado: 'cobrado' | 'pendiente', m: string, que: string, dia: string) =>
      `${estado === 'cobrado' ? 'Collected' : 'To collect'}: ${m} for ${que} on ${dia}`,
    que: { cancelacion: 'the cancellation', no_se_presento: 'the no-show' },
  },
};

export function CancelacionesConductor() {
  const { api, idioma } = useSesion();
  const t = enIdioma(T, idioma);
  const [d, setD] = useState<{
    porCobrar: number;
    moneda: string;
    cancelaciones: Cancelacion[];
  } | null>(null);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ porCobrar: number; moneda: string; cancelaciones: Cancelacion[] }>(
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
      {d.porCobrar > 0 ? (
        <Text style={{ fontWeight: '700', color: C.secundario }} testID="cancelaciones-por-cobrar">
          {t.porCobrar(m(d.porCobrar, d.moneda))}
        </Text>
      ) : null}
      {d.cancelaciones.map((c) => (
        <Text key={c.id} style={{ color: c.cobrada ? C.exito : C.secundario }}>
          {t.linea(
            c.cobrada ? 'cobrado' : 'pendiente',
            m(c.monto, c.moneda),
            c.motivo === 'no_se_presento' ? t.que.no_se_presento : t.que.cancelacion,
            c.creadaEn.slice(0, 10),
          )}
        </Text>
      ))}
      {d.porCobrar > 0 ? (
        <Text style={{ color: '#666B73', fontSize: 12, marginTop: 4 }}>{t.ayuda}</Text>
      ) : null}
    </View>
  );
}
