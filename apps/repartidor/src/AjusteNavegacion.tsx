import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import {
  LLAVE_APP_MAPAS,
  type PreferenciaMapa,
  leerPreferenciaMapa,
  nombrePreferenciaMapa,
  preferenciasDe,
  textosNavegacion,
} from '@tumbite/compartido';
import { C, Text, almacenTelefono, e, useSesion } from '@tumbite/movil';

/**
 * C-NAVEGAR-CON-SU-APP (6 dic 2026, Gerencia) — todos los países. «Navegar con» en el perfil del
 * conductor, como Ajustes → Navegación de Uber Driver: Google Maps, Waze, Apple Maps (solo iPhone) o
 * preguntar cada vez. «Cómo llegar» (comoLlegar.ts) abre la elegida directo con el destino.
 */
export function AjusteNavegacion() {
  const { idioma } = useSesion();
  const i = idioma === 'en' ? 'en' : 'es';
  const t = textosNavegacion(i);
  const [pref, setPref] = useState<PreferenciaMapa>('preguntar');
  useEffect(() => {
    void Promise.resolve(almacenTelefono.leer(LLAVE_APP_MAPAS))
      .then((x: string | null) => setPref(leerPreferenciaMapa(x)))
      .catch(() => undefined);
  }, []);
  const elegir = (p: PreferenciaMapa) => {
    setPref(p);
    void Promise.resolve(almacenTelefono.guardar(LLAVE_APP_MAPAS, p)).catch(() => undefined);
  };
  if (Platform.OS === 'web') return null;
  return (
    <View testID="ajuste-navegacion" style={[e.tarjeta, { gap: 8 }]}>
      <Text style={{ fontWeight: '700', fontSize: 15 }}>{t.titulo}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t.titulo} style={{ gap: 6 }}>
        {preferenciasDe(Platform.OS).map((p) => {
          const activa = pref === p;
          return (
            <Pressable
              key={p}
              testID={`ajuste-navegacion-${p}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: activa, checked: activa }}
              onPress={() => elegir(p)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                minHeight: 44,
                paddingHorizontal: 12,
                borderRadius: 10,
                borderWidth: activa ? 2 : 1,
                borderColor: activa ? C.secundario : '#D6D8DC',
              }}
            >
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 10,
                  borderWidth: 2,
                  borderColor: activa ? C.secundario : '#6B7078',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {activa ? (
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      backgroundColor: C.secundario,
                    }}
                  />
                ) : null}
              </View>
              <Text
                style={{ fontWeight: activa ? '700' : '400', color: C.secundario, flexShrink: 1 }}
              >
                {nombrePreferenciaMapa(p, i)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: '#666B73', fontSize: 13 }}>{t.ayuda}</Text>
    </View>
  );
}
