import { useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { Idioma } from '@tumbite/compartido';
import { Text, C } from '@tumbite/movil';
export function FilaCopiar({
  etiqueta,
  valor,
  idioma,
  alCopiar,
  testID,
}: {
  etiqueta: string;
  valor: string;
  idioma: Idioma;
  alCopiar: (v: string) => void;
  testID: string;
}) {
  const [fallo, setFallo] = useState(false);
  const en = idioma === 'en';
  const PETROLEO = '#1F4D69';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: '#666B73', fontSize: 12 }}>{etiqueta}</Text>
        <Text style={{ color: C.secundario, fontWeight: '700' }}>{valor}</Text>
        {fallo ? (
          <Text accessibilityRole="alert">{en ? 'Could not copy.' : 'No se pudo copiar.'}</Text>
        ) : null}
      </View>
      <Pressable
        onPress={() => {
          void Clipboard.setStringAsync(valor)
            .then((ok) => {
              setFallo(!ok);
              if (ok) alCopiar(valor);
            })
            .catch(() => setFallo(true));
        }}
        accessibilityRole="button"
        testID={testID}
        style={{
          borderWidth: 1,
          borderColor: PETROLEO,
          borderRadius: 10,
          paddingHorizontal: 14,
          paddingVertical: 8,
        }}
      >
        <Text style={{ color: PETROLEO, fontWeight: '700' }}>{en ? 'Copy' : 'Copiar'}</Text>
      </Pressable>
    </View>
  );
}
