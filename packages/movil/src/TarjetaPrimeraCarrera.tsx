import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { formatearMonto } from '@tumbite/compartido';
import { Text } from './diseno';
import { useSesion } from './sesion';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia): la tarjeta del inicio del cliente
 * nuevo de una ciudad con el programa encendido. NUNCA dice «saldo»: no es dinero en su billetera, no
 * se guarda ni se devuelve. Dice «Tu primera carrera va por Divoox · hasta 2 dólares» y para qué sirve.
 */
const T = {
  es: {
    titulo: (m: string) => `Tu primera carrera va por Divoox · hasta ${m}`,
    uso: 'Pide tu primera carrera en Moto o Carro y págala en efectivo o Pago Móvil: hasta ese monto no pagas nada. Si cuesta más, pagas solo la diferencia.',
  },
  en: {
    titulo: (m: string) => `Your first ride is on Divoox · up to ${m}`,
    uso: 'Request your first Moto or Car ride and pay in cash or mobile payment: up to that amount you pay nothing. If it costs more, you pay only the difference.',
  },
};

/** El monto como lo dice la promoción: «2 dólares» en español, «$2» en inglés. */
export function montoPrimeraCarrera(centavos: number, moneda: string, idioma: 'es' | 'en') {
  if (moneda === 'USD' && centavos > 0 && centavos % 100 === 0) {
    const n = centavos / 100;
    return idioma === 'en' ? `$${n}` : `${n} ${n === 1 ? 'dólar' : 'dólares'}`;
  }
  return formatearMonto(centavos, moneda, idioma);
}

export function TarjetaPrimeraCarrera() {
  const { api, idioma, usuario } = useSesion();
  const [dato, setDato] = useState<{ montoMax: number; moneda: string } | null>(null);
  useEffect(() => {
    if (!usuario) return;
    let vivo = true;
    api
      .pedir<{ primeraCarrera: { montoMax: number; moneda: string } | null }>(
        'GET',
        '/datos/cliente/primera-carrera',
      )
      .then((r) => {
        if (vivo) setDato(r.primeraCarrera ?? null);
      })
      .catch((x: unknown) => console.error('primera carrera: no se pudo leer', x));
    return () => {
      vivo = false;
    };
  }, [api, usuario]);
  if (!dato || !usuario) return null;
  const i = idioma === 'en' ? 'en' : 'es';
  const t = i === 'en' ? T.en : T.es;
  return (
    <View
      testID="tarjeta-primera-carrera"
      accessible
      style={{
        width: '100%',
        maxWidth: 420,
        alignSelf: 'center',
        borderWidth: 1,
        borderColor: '#2a2a2a',
        borderRadius: 16,
        padding: 16,
        gap: 6,
        backgroundColor: '#101010',
      }}
    >
      <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700' }}>
        {t.titulo(montoPrimeraCarrera(dato.montoMax, dato.moneda, i))}
      </Text>
      <Text style={{ color: '#FFFFFF', opacity: 0.8, fontSize: 14 }}>{t.uso}</Text>
    </View>
  );
}
