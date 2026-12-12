import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { TEXTOS_PROMO_FUNDADOR } from '@tumbite/compartido';
import { Text } from './diseno';
import { useSesion } from './sesion';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia): la tarjeta del inicio del cliente
 * nuevo de una ciudad con «El Aguinaldo Divoox» encendido (el nombre y los textos viven en
 * `TEXTOS_PROMO_FUNDADOR`). NUNCA dice «saldo»: no es dinero en su billetera, no se guarda ni se
 * devuelve. Si la promoción terminó antes de que la usara, dice «Promoción terminada», sin reproches.
 */
type PrimeraCarrera = { estado: 'viva' | 'terminada'; montoMax: number; moneda: string };

export function TarjetaPrimeraCarrera() {
  const { api, idioma, usuario } = useSesion();
  const [dato, setDato] = useState<PrimeraCarrera | null>(null);
  useEffect(() => {
    if (!usuario) return;
    let vivo = true;
    api
      .pedir<{ primeraCarrera: PrimeraCarrera | null }>('GET', '/datos/cliente/primera-carrera')
      .then((r) => {
        if (vivo) setDato(r.primeraCarrera ?? null);
      })
      .catch((x: unknown) => console.error('primera carrera: no se pudo leer', x));
    return () => {
      vivo = false;
    };
  }, [api, usuario]);
  if (!dato || !usuario) return null;
  const t = idioma === 'en' ? TEXTOS_PROMO_FUNDADOR.en : TEXTOS_PROMO_FUNDADOR.es;
  const terminada = dato.estado === 'terminada';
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
        backgroundColor: terminada ? '#FFFFFF' : '#101010',
      }}
    >
      <Text style={{ color: terminada ? '#101010' : '#FFFFFF', fontSize: 18, fontWeight: '700' }}>
        {terminada ? `${t.nombre} · ${t.terminada}` : t.tarjeta(dato.montoMax)}
      </Text>
      {!terminada && t.deDiciembre ? (
        <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>{t.deDiciembre}</Text>
      ) : null}
      <Text style={{ color: terminada ? '#666B73' : '#FFFFFF', opacity: 0.85, fontSize: 14 }}>
        {terminada ? t.terminadaAyuda : t.uso}
      </Text>
    </View>
  );
}
