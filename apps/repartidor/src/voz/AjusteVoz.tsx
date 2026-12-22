import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Text, e, useSesion } from '@tumbite/movil';
import { textosVoz } from './textosVoz';
import { useVozViaje } from './vozDelViaje';

/**
 * C-VOZ-BIENVENIDA (22 dic 2026, Richard) — «Voz de bienvenida» en Cuenta, encendida de fábrica. Es la
 * misma preferencia que la bocina de la pantalla del viaje; se guarda en la cuenta del conductor.
 */
export function AjusteVoz() {
  const { api, idioma } = useSesion();
  const t = textosVoz(idioma);
  const { activa, cambiar } = useVozViaje(api);
  const [aviso, setAviso] = useState('');
  const alternar = (v: boolean) => {
    setAviso('');
    void cambiar(v).catch(() => setAviso(t.noGuardo));
  };
  return (
    <View testID="ajuste-voz-bienvenida" style={[e.tarjeta, { gap: 8 }]}>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: activa }}
        accessibilityLabel={t.titulo}
        onPress={() => alternar(!activa)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontWeight: '700', fontSize: 15 }}>{t.titulo}</Text>
          <Text style={{ color: '#666B73', fontSize: 13 }}>{t.ayuda}</Text>
        </View>
        <Switch
          testID="ajuste-voz-bienvenida-interruptor"
          value={activa}
          onValueChange={alternar}
          accessibilityLabel={`${t.titulo}: ${activa ? t.encendida : t.apagada}`}
        />
      </Pressable>
      {aviso ? (
        <Text testID="ajuste-voz-bienvenida-aviso" style={{ color: '#666B73', fontSize: 12 }}>
          {aviso}
        </Text>
      ) : null}
    </View>
  );
}
