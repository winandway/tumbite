import { type ReactNode, useEffect, useState } from 'react';
import { Keyboard, Platform, View } from 'react-native';
import { COLOR, RADIO, margenAbajoEnHoja } from '@tumbite/movil';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Lo que falta subir la hoja para quedar encima del teclado. Unos Android encogen la ventana solos y
 * otros (de borde a borde, desde Android 15) no: se descuenta lo que ya encogió.
 */
export const huecoDelTeclado = (teclado: number, altoLibre: number, altoAhora: number): number =>
  teclado > 0 ? Math.max(0, teclado - Math.max(0, altoLibre - altoAhora)) : 0;

/** En iPhone lo resuelve `automaticallyAdjustKeyboardInsets` de la lista: aquí solo Android. */
function useHuecoDelTeclado() {
  const [teclado, setTeclado] = useState(0);
  const [alto, setAlto] = useState({ libre: 0, ahora: 0 });
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const abre = Keyboard.addListener('keyboardDidShow', (e) =>
      setTeclado(e.endCoordinates.height),
    );
    const cierra = Keyboard.addListener('keyboardDidHide', () => setTeclado(0));
    return () => {
      abre.remove();
      cierra.remove();
    };
  }, []);
  const medir = (ahora: number) =>
    setAlto((a) => (a.ahora === ahora ? a : { libre: Math.max(a.libre, ahora), ahora }));
  return { hueco: huecoDelTeclado(teclado, alto.libre, alto.ahora), medir };
}

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. El fondo oscuro y la hoja blanca de abajo de Camiones. Con el
 * teclado abierto sube con él, para que no tape el botón de enviar.
 */
export function FondoHoja({ testID, children }: { testID: string; children: ReactNode }) {
  const bordes = useSafeAreaInsets();
  const { hueco, medir } = useHuecoDelTeclado();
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
