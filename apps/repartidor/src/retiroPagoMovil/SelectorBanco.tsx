import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { BANCOS_VENEZUELA, bancoVenezuela } from '@tumbite/compartido';
import { C, Text } from '@tumbite/movil';

/** El banco del pago móvil en Venezuela: la misma lista al pedir el retiro y al corregirlo. */
export function SelectorBanco({
  etiqueta,
  elegir,
  valor,
  cambiar,
  conFallo,
}: {
  etiqueta: string;
  elegir: string;
  valor: string;
  cambiar: (codigo: string) => void;
  conFallo: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const nombre = bancoVenezuela(valor)?.nombre;
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ fontWeight: '700', color: C.secundario }}>{etiqueta}</Text>
      <Pressable
        accessibilityRole="button"
        testID="retiro-pm-banco"
        onPress={() => setAbierto((x) => !x)}
        style={{
          borderWidth: 1,
          borderColor: conFallo ? C.primario : '#BDBDBD',
          borderRadius: 10,
          padding: 12,
        }}
      >
        <Text style={{ color: nombre ? C.secundario : '#666B73' }}>
          {nombre ? `${valor} · ${nombre}` : elegir} ▾
        </Text>
      </Pressable>
      {abierto ? (
        <View style={{ borderWidth: 1, borderColor: '#EEEEEE', borderRadius: 10 }}>
          {BANCOS_VENEZUELA.map((x) => (
            <Pressable
              key={x.codigo}
              accessibilityRole="button"
              onPress={() => {
                cambiar(x.codigo);
                setAbierto(false);
              }}
              style={{
                paddingVertical: 10,
                paddingHorizontal: 12,
                borderTopWidth: 1,
                borderTopColor: '#EEEEEE',
              }}
            >
              <Text style={{ color: C.secundario }}>
                {x.codigo} · {x.nombre}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
