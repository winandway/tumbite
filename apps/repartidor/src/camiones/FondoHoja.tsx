import { type ReactNode, useState } from 'react';
import { Platform, View } from 'react-native';
import { COLOR, RADIO, margenAbajoEnHoja } from '@tumbite/movil';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { huecoDelTeclado, useTeclado } from './teclado';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. El fondo oscuro y la hoja blanca de abajo de Camiones. Con el
 * teclado abierto sube con él, para que no tape el botón de enviar.
 */
export function FondoHoja({ testID, children }: { testID: string; children: ReactNode }) {
  const bordes = useSafeAreaInsets();
  // En iPhone lo resuelve `automaticallyAdjustKeyboardInsets` de la lista.
  const abierto = useTeclado()?.alto ?? 0;
  const teclado = Platform.OS === 'ios' ? 0 : abierto;
  const [alto, setAlto] = useState({ libre: 0, ahora: 0 });
  const medir = (ahora: number) =>
    setAlto((a) => (a.ahora === ahora ? a : { libre: Math.max(a.libre, ahora), ahora }));
  const hueco = huecoDelTeclado(teclado, alto.libre, alto.ahora);
  return (
    <View
      testID={testID}
      onLayout={(e) => medir(e.nativeEvent.layout.height)}
      style={{
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(16,16,16,0.45)',
        paddingBottom: hueco,
      }}
    >
      <View
        style={{
          backgroundColor: COLOR.blanco,
          borderTopLeftRadius: RADIO.hoja,
          borderTopRightRadius: RADIO.hoja,
          maxHeight: '90%',
          paddingBottom: margenAbajoEnHoja(bordes.bottom),
        }}
      >
        {children}
      </View>
    </View>
  );
}
