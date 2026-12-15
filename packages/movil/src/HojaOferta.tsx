import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Modal } from './Hoja';

/**
 * C-HOJA-OFERTA (paquete 13, 19 nov 2026) y C-ACEPTAR-SIEMPRE-VISIBLE (14 dic 2026, Richard por
 * Gerencia) — todos los países. La oferta para el conductor (viaje en moto o carro, envío, carga,
 * pedido de comida), como en Uber Driver y DoorDash Dasher, en una TARJETA CENTRADA y en este orden:
 *
 * 1. `arriba`: el encabezado con la cuenta regresiva y «Ganas $X» (C-PRECIO-PROTAGONISTA);
 * 2. `aceptar`: JUSTO DEBAJO, el botón grande «Aceptar». Sus palabras: «el botón tiene que estar en
 *    el medio… ganas 450 arriba, aceptarlo… no puede quedar tan escondido abajo»;
 * 3. `children`: la recogida, el destino, el pago y el resto del detalle. Es lo ÚNICO que se desplaza
 *    si no cabe (pantalla chica, letra grande del sistema);
 * 4. `abajo`: «Rechazar» como texto y la nota de que rechazar no castiga.
 *
 * Lo de arriba y «Aceptar» nunca se desplazan ni se encogen: «Aceptar» nunca baja del centro de la
 * tarjeta (prueba e2e aceptarSiempreVisible.spec.ts). La tarjeta deja aire sobre la barra de estado,
 * la barra de gestos del iPhone y los botones de Android.
 *
 * En Android la ventana del Modal se dibuja de borde a borde. La ventana del Modal mide aparte, por
 * eso lleva su propio `SafeAreaProvider` (así lo indica react-native-safe-area-context).
 */
export function HojaOferta({
  testID,
  alCerrar,
  arriba,
  aceptar,
  abajo,
  children,
}: {
  testID: string;
  /** El botón «atrás» de Android: rechaza la oferta. */
  alCerrar: () => void;
  /** El encabezado con la cuenta regresiva y lo que gana. */
  arriba: ReactNode;
  /** El botón grande «Aceptar», justo debajo de lo que gana. */
  aceptar: ReactNode;
  /** «Rechazar» (texto) y la nota de abajo. */
  abajo: ReactNode;
  /** El detalle: recogida, destino, pago… (se desplaza si no cabe). */
  children?: ReactNode;
}) {
  return (
    <Modal
      visible
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={alCerrar}
    >
      <SafeAreaProvider>
        <Contenido testID={testID} arriba={arriba} aceptar={aceptar} abajo={abajo}>
          {children}
        </Contenido>
      </SafeAreaProvider>
    </Modal>
  );
}

function Contenido({
  testID,
  arriba,
  aceptar,
  abajo,
  children,
}: {
  testID: string;
  arriba: ReactNode;
  aceptar: ReactNode;
  abajo: ReactNode;
  children?: ReactNode;
}) {
  const bordes = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: 'rgba(25,25,25,0.55)',
        // C-ACEPTAR-SIEMPRE-VISIBLE: la tarjeta en el medio de la pantalla.
        justifyContent: 'center',
        paddingHorizontal: 12,
        // Nunca encima del reloj ni de la batería, ni sobre la barra de gestos o los botones.
        paddingTop: bordes.top + 12,
        paddingBottom: bordes.bottom + 16,
      }}
    >
      <View
        testID={testID}
        style={{
          // C-REDISENO-DRIVER: en tableta la tarjeta no se estira de borde a borde.
          width: '100%',
          maxWidth: 600,
          alignSelf: 'center',
          backgroundColor: '#fff',
          borderRadius: 24,
          paddingTop: 20,
          paddingHorizontal: 20,
          paddingBottom: 12,
          maxHeight: '100%',
        }}
      >
        {/* C-ACEPTAR-SIEMPRE-VISIBLE: el encabezado, lo que gana y «Aceptar», fijos y sin encogerse. */}
        <View testID={`${testID}-arriba`} style={{ gap: 10, flexShrink: 0 }}>
          {arriba}
        </View>
        <View testID={`${testID}-aceptar-zona`} style={{ paddingTop: 14, flexShrink: 0 }}>
          {aceptar}
        </View>
        <ScrollView
          testID={`${testID}-medio`}
          style={{ flexGrow: 0, flexShrink: 1, marginTop: 14 }}
          contentContainerStyle={{ gap: 10, paddingBottom: 4 }}
          showsVerticalScrollIndicator
        >
          {children}
        </ScrollView>
        <View testID={`${testID}-botones`} style={{ gap: 4, paddingTop: 8, flexShrink: 0 }}>
          {abajo}
        </View>
      </View>
    </View>
  );
}
