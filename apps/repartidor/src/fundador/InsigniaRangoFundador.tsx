import { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  type Api,
  type Idioma,
  type RangoFundador,
  textosRangoFundador,
} from '@tumbite/compartido';
import { DK, FUENTE, Icono, Text } from '@tumbite/movil';

/**
 * C-RANGO-FUNDADOR: el distintivo permanente de «Conductor fundador» en la Cuenta de Driver
 * (app y web /driver). Solo aparece si el conductor tiene el rango; nunca hay estado vacío.
 * Tarjeta oscura sobria, con su número dentro de la ciudad y la frase de orgullo.
 */
export function InsigniaRangoFundador({ api, idioma }: { api: Api; idioma: Idioma }) {
  const [rango, setRango] = useState<RangoFundador | null>(null);
  const t = textosRangoFundador(idioma);

  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ rango: RangoFundador | null }>('GET', '/datos/repartidor/rango-fundador')
      .then((r) => {
        if (vivo) setRango(r.rango ?? null);
      })
      .catch((x: unknown) => console.error('rango-fundador: no se pudo leer el rango', x));
    return () => {
      vivo = false;
    };
  }, [api]);

  if (!rango) return null;
  return (
    <View
      testID="insignia-rango-fundador"
      accessibilityRole="summary"
      accessibilityLabel={`${t.insignia(rango)}. ${t.orgullo}`}
      style={{
        backgroundColor: DK.negro,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: DK.bordeOscuro,
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
      }}
    >
      <View
        style={{
          width: 58,
          height: 58,
          borderRadius: 29,
          borderWidth: 2,
          borderColor: DK.rojo,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(242,13,32,0.12)',
        }}
      >
        <Text
          testID="insignia-rango-fundador-numero"
          style={{
            fontFamily: FUENTE.titulo,
            fontSize: rango.numero >= 1000 ? 14 : 18,
            color: DK.blanco,
          }}
        >
          {`#${rango.numero}`}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icono nombre="ribbon" tamano={16} color={DK.rojo} />
          <Text
            style={{ flexShrink: 1, fontFamily: FUENTE.titulo, fontSize: 16, color: DK.blanco }}
          >
            {t.titulo}
          </Text>
        </View>
        <Text
          testID="insignia-rango-fundador-lugar"
          style={{ fontFamily: FUENTE.textoFuerte, fontSize: 13, color: DK.gris2 }}
        >
          {t.lugar(rango)}
        </Text>
        <Text style={{ fontFamily: FUENTE.texto, fontSize: 13, color: DK.blanco, marginTop: 4 }}>
          {t.orgullo}
        </Text>
      </View>
    </View>
  );
}
