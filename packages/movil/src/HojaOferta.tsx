import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Modal } from './Hoja';

/**
 * C-HOJA-OFERTA (paquete 13, 19 nov 2026) — todos los países. La hoja de una oferta para el
 * conductor (viaje en moto o carro, envío, pedido de comida), como en Uber Driver y DoorDash Dasher:
 *
 * - `arriba`, siempre a la vista: el título, la cuenta atrás, lo que gana y lo que cobra en mano
 *   (C-PRECIO-PROTAGONISTA);
 * - `children`, en el medio: lo demás (regalo, mapa, distancias, direcciones). Si no
 *   cabe (pantalla baja, letra grande del sistema), se desplaza POR DENTRO;
 * - `abajo`, siempre a la vista: Aceptar y Rechazar.
 *
 * En Android la ventana del Modal se dibuja de borde a borde: la hoja deja libre el alto de la barra
 * de estado y el de los botones del teléfono. La ventana del Modal mide aparte, por eso lleva su propio
 * `SafeAreaProvider` (así lo indica react-native-safe-area-context para los Modal de Android).
 */
/**
 * El medio (mapa, distancias, direcciones, regalo) nunca se aplasta del todo: con pantalla baja y letra
 * grande del sistema conserva este alto y se desplaza por dentro.
 */
const ALTO_MINIMO_MEDIO = 120;

/**
 * C-ATRAS-NO-RECHAZA (15 dic 2026, Guayana): el botón atrás de Android NO rechaza la oferta (antes la
 * rechazaba sin que el conductor lo supiera y se perdían viajes). Como el mercado, mientras la oferta
 * está viva atrás no hace nada: se acepta o se rechaza con su botón, o vence sola.
 */
const atrasNoHaceNada = () => {
  // A propósito vacío: la oferta sigue en pantalla.
};

export function HojaOferta({
  testID,
  arriba,
  abajo,
  children,
}: {
  testID: string;
  arriba: ReactNode;
  abajo: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Modal
      visible
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={atrasNoHaceNada}
    >
      <SafeAreaProvider>
        <Contenido testID={testID} arriba={arriba} abajo={abajo}>
          {children}
        </Contenido>
      </SafeAreaProvider>
    </Modal>
  );
}

function Contenido({
  testID,
  arriba,
  abajo,
  children,
}: {
  testID: string;
  arriba: ReactNode;
  abajo: ReactNode;
  children?: ReactNode;
}) {
  const bordes = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: 'rgba(25,25,25,0.55)',
        justifyContent: 'flex-end',
        // Nunca encima del reloj ni de la batería: deja la barra de estado y un respiro.
        paddingTop: bordes.top + 12,
      }}
    >
      <View
        testID={testID}
        style={{
          // C-REDISENO-DRIVER: en tableta la hoja no se estira de borde a borde.
          width: '100%',
          maxWidth: 600,
          alignSelf: 'center',
          backgroundColor: '#fff',
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          paddingTop: 20,
          paddingHorizontal: 20,
          paddingBottom: 12 + bordes.bottom,
          maxHeight: '100%',
        }}
      >
        <View style={{ gap: 10, paddingBottom: 10 }}>{arriba}</View>
        <ScrollView
          testID={`${testID}-medio`}
          style={{ flexGrow: 0, flexShrink: 1, minHeight: ALTO_MINIMO_MEDIO }}
          contentContainerStyle={{ gap: 10, paddingBottom: 4 }}
          showsVerticalScrollIndicator
        >
          {children}
        </ScrollView>
        <View style={{ gap: 6, paddingTop: 10 }}>{abajo}</View>
      </View>
    </View>
  );
}
