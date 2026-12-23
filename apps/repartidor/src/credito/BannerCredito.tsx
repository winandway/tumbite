import { useState } from 'react';
import { View } from 'react-native';
import { type Api, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { Boton, C, Text } from '@tumbite/movil';
import { type Credito, nivelCredito } from './logica';

/**
 * C-CREDITO-CONDUCTOR (8 dic 2026, Richard): el aviso de lo que debe a Divoox, arriba en Inicio y en la
 * Billetera. Explica que lo prestado es la COMISIÓN (no el precio del viaje) y ofrece pagarlo con sus
 * ganancias de un toque o recargar. Al llegar al límite lo dice claro y amable: nunca un bloqueo sin
 * explicación.
 */
const T = {
  es: {
    debeTitulo: (x: string) => `Le debes ${x} a Divoox`,
    debe: (x: string) =>
      `Divoox te prestó para pagar la comisión de tus carreras, no el precio del viaje. Te quedan ${x} de crédito. Tus ganancias nuevas pagan primero esta deuda.`,
    limiteTitulo: 'Llegaste al límite de tu crédito',
    limite: (x: string) =>
      `Le debes ${x} a Divoox por comisiones. Para seguir tomando carreras, paga con tus ganancias o recarga tu saldo.`,
    pagar: (x: string) => `Pagar con mis ganancias (${x})`,
    recargar: 'Recargar',
    pagado: (x: string) => `Listo: pagaste ${x} de tu deuda con tus ganancias.`,
  },
  en: {
    debeTitulo: (x: string) => `You owe Divoox ${x}`,
    debe: (x: string) =>
      `Divoox covered the fee for your rides, not the trip price. You have ${x} of credit left. Your new earnings pay this first.`,
    limiteTitulo: 'You reached your credit limit',
    limite: (x: string) =>
      `You owe Divoox ${x} in fees. To keep taking rides, pay with your earnings or top up your balance.`,
    pagar: (x: string) => `Pay with my earnings (${x})`,
    recargar: 'Top up',
    pagado: (x: string) => `Done: you paid ${x} of what you owe with your earnings.`,
  },
};

export function BannerCredito({
  api,
  idioma,
  credito,
  moneda,
  comisionTipica,
  alRecargar,
  alPagado,
  mostrarImportes,
}: {
  mostrarImportes?: () => void;

  api: Api;
  idioma: Idioma;
  credito: Credito | null | undefined;
  moneda: string;
  comisionTipica: number;
  alRecargar?: () => void;
  alPagado: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState('');
  const dinero = (c: number) => (mostrarImportes ? '••••' : formatearMonto(c, moneda, idioma));
  const nivel = nivelCredito(credito, comisionTipica);
  const aviso = listo ? (
    <Text testID="credito-pagado" style={{ color: C.exito, fontWeight: '700' }}>
      {listo}
    </Text>
  ) : null;
  if (!nivel || !credito) return aviso;
  const enLimite = nivel === 'limite';

  const pagar = async () => {
    setOcupado(true);
    setError('');
    try {
      const r = await api.pedir<{ pagado: number }>('POST', '/datos/repartidor/credito/pagar', {});
      setListo(t.pagado(dinero(r.pagado)));
      alPagado();
    } catch (x) {
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <View
      testID={enLimite ? 'credito-limite' : 'credito-debe'}
      accessibilityRole={enLimite ? 'alert' : undefined}
      style={{
        borderWidth: 1,
        borderColor: '#2a2a2a',
        borderRadius: 12,
        padding: 14,
        gap: 10,
        backgroundColor: '#fff',
      }}
    >
      <Text
        style={{ fontWeight: '800', fontSize: 17, color: enLimite ? C.primario : C.secundario }}
      >
        {enLimite ? t.limiteTitulo : t.debeTitulo(dinero(credito.debe))}
      </Text>
      <Text style={{ color: '#666B73' }}>
        {enLimite ? t.limite(dinero(credito.debe)) : t.debe(dinero(credito.disponible))}
      </Text>
      {!mostrarImportes ? aviso : null}
      {credito.ganancias > 0 ? (
        <Boton
          texto={t.pagar(dinero(Math.min(credito.ganancias, credito.debe)))}
          exito
          cargando={ocupado}
          testID="credito-pagar"
          alTocar={mostrarImportes ?? (() => void pagar())}
        />
      ) : null}
      {alRecargar ? (
        <Boton
          texto={t.recargar}
          secundario={credito.ganancias > 0}
          testID="credito-recargar"
          alTocar={alRecargar}
        />
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
