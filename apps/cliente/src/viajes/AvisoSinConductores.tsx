import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { ErrorApi } from '@tumbite/compartido';
import { C, COLOR, Icono, Text, useSesion } from '@tumbite/movil';
import { TEXTOS_SIN_CONDUCTORES, textoSinConductores } from './textosSinConductores';

/**
 * C-SIN-CONDUCTORES-CERCA (6 dic 2026) — todos los países. Antes de pedir Moto o Carro, si el servidor
 * dice que no hay ningún conductor de ese servicio conectado cerca, el pasajero lo lee aquí (nunca un
 * «Buscando conductor» mudo después): con «Prueba con Moto» (o Carro) solo si del otro sí hay, y
 * «Avísame cuando haya uno», que avisa UNA vez por la app durante 2 horas.
 */
export function AvisoSinConductores({
  servicio,
  otro,
  origen,
  alProbarOtro,
}: {
  servicio: 'moto' | 'carro';
  otro: 'moto' | 'carro' | null;
  origen: { lat: number; lng: number } | null;
  alProbarOtro: (otro: 'moto' | 'carro') => void;
}) {
  const { api, idioma } = useSesion();
  const i = idioma === 'en' ? 'en' : 'es';
  const t = i === 'en' ? TEXTOS_SIN_CONDUCTORES.en : TEXTOS_SIN_CONDUCTORES.es;
  const [avisado, setAvisado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  async function avisame() {
    if (!origen || guardando) return;
    setGuardando(true);
    setError('');
    try {
      await api.pedir('POST', '/datos/viajes/avisame', { servicio, origen });
      setAvisado(true);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <View
      testID="sin-conductores-cerca"
      accessibilityLiveRegion="polite"
      style={{
        borderWidth: 1,
        borderColor: '#2a2a2a',
        borderRadius: 16,
        padding: 14,
        gap: 10,
        backgroundColor: '#FFFFFF',
      }}
    >
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <Icono nombre="information-circle-outline" tamano={20} color={C.secundario} />
        <Text
          testID="sin-conductores-texto"
          style={{ flex: 1, color: C.secundario, fontWeight: '700' }}
        >
          {textoSinConductores(i, servicio, otro)}
        </Text>
      </View>
      {otro ? (
        <Pressable
          testID={`sin-conductores-probar-${otro}`}
          accessibilityRole="button"
          onPress={() => alProbarOtro(otro)}
          style={({ pressed }) => ({
            minHeight: 48,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? C.acento : C.primario,
          })}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
            {otro === 'carro' ? t.prueba.carro : t.prueba.moto}
          </Text>
        </Pressable>
      ) : null}
      {avisado ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <Icono nombre="checkmark-circle" tamano={20} color={C.exito} />
          <Text testID="sin-conductores-avisado" style={{ flex: 1, color: C.exito }}>
            {t.avisado}
          </Text>
        </View>
      ) : (
        <Pressable
          testID="sin-conductores-avisame"
          accessibilityRole="button"
          accessibilityState={{ disabled: !origen || guardando, busy: guardando }}
          disabled={!origen || guardando}
          onPress={() => void avisame()}
          style={({ pressed }) => ({
            minHeight: 48,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: C.secundario,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? '#F2F2F2' : '#FFFFFF',
          })}
        >
          <Text style={{ color: C.secundario, fontWeight: '700' }}>{t.avisame}</Text>
        </Pressable>
      )}
      {error ? <Text style={{ color: COLOR.error, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}
