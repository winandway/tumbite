import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { C, Icono, Text, useSesion } from '@tumbite/movil';
import { textosOne } from './textos';
import { CamilaCara } from './CamilaCara';
import { ultimaUbicacionConocida } from '../ubicacion';

/**
 * C-DIVOOX-ONE: la entrada a Divoox One en la pantalla de pedir Moto o Carro, debajo del dibujo del
 * servicio. Solo aparece donde el equipo lo encendió (y con el tope del día sin alcanzar). El pedido a
 * mano sigue igual, justo debajo.
 */
export function EntradaOne({ servicio }: { servicio: 'moto' | 'carro' }) {
  const { api, idioma } = useSesion();
  const t = textosOne(idioma);
  const [ver, setVer] = useState(false);
  useEffect(() => {
    let vivo = true;
    ultimaUbicacionConocida()
      .then((u) =>
        api.pedir<{ disponible: boolean }>(
          'GET',
          `/datos/one/estado${u ? `?lat=${u.lat}&lng=${u.lng}` : ''}`,
        ),
      )
      .then((r) => {
        if (vivo) setVer(r.disponible === true);
      })
      // Sin respuesta no se muestra: el pedido a mano está justo debajo.
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api]);
  if (!ver) return null;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/one', params: { servicio } })}
      accessibilityRole="button"
      accessibilityLabel={`${t.titulo}. ${t.entrada}`}
      testID="one-entrada"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        padding: 14,
        borderRadius: 16,
        backgroundColor: C.secundario,
        opacity: pressed ? 0.9 : 1,
      })}
    >
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <CamilaCara tamano={44} mini quieta />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 17 }}>{t.titulo}</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 15 }}>{t.entrada}</Text>
        <Text style={{ color: '#B9BCC2', fontSize: 13, marginTop: 2 }}>{t.entradaDetalle}</Text>
      </View>
      <Icono nombre="chevron-forward" tamano={20} color="#FFFFFF" />
    </Pressable>
  );
}
