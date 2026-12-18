import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { MarcaDeAgua } from './MarcaDeAgua';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Modal } from './Hoja';

/**
 * C-HOJA-OFERTA (paquete 13, 19 nov 2026) — todos los países. La hoja de una oferta para el
 * conductor (viaje en moto o carro, envío, pedido de comida), como en Uber Driver y DoorDash Dasher:
 *
 * - `arriba`, primero: el título, la cuenta atrás, lo que gana y lo que cobra en mano
 *   (C-PRECIO-PROTAGONISTA);
 * - `children`, después: lo demás (regalo, mapa, distancias, direcciones);
 * - `abajo`, SIEMPRE entero y fijo al pie: Aceptar y Rechazar.
 *
 * C-OFERTA-BOTON-FIJO (Richard por Gerencia, 17 dic 2026), como DiDi: si lo de arriba y el medio no
 * caben (pantalla del sistema en grande, letra grande, oferta de efectivo con bolívares y viaje
 * largo), los dos se desplazan JUNTOS dentro de la hoja y el botón no se mueve ni se corta. Antes lo
 * de arriba era fijo y empujaba Aceptar fuera de la pantalla. Con la letra normal y una oferta que
 * cabe, la hoja queda igual que siempre.
 *
 * En Android la ventana del Modal se dibuja de borde a borde: la hoja deja libre el alto de la barra
 * de estado y el de los botones del teléfono. La ventana del Modal mide aparte, por eso lleva su propio
 * `SafeAreaProvider` (así lo indica react-native-safe-area-context para los Modal de Android).
 */
/**
 * El medio (mapa, distancias, direcciones, regalo) ocupa por lo menos este alto, como siempre (con
 * él la hoja de una oferta corta queda igual que antes del C-OFERTA-BOTON-FIJO).
 */
const ALTO_MINIMO_MEDIO = 120;
/**
 * C-OFERTA-BOTON-FIJO: con la letra muy grande del sistema, el título de la oferta y el aviso de
 * efectivo crecen hasta 1,3 veces (lo demás, hasta 1,6): así lo que gana y la ruta se siguen viendo.
 */
export const TOPE_LETRA_OFERTA = 1.3;
/** El relleno de abajo del medio: forma parte de su alto mínimo. */
const RELLENO_MEDIO = 4;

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
        {/* C-OFERTA-BOTON-FIJO: lo de arriba y el medio se desplazan juntos; el pie no se encoge. */}
        <ScrollView
          testID={`${testID}-medio`}
          style={{ flexGrow: 0, flexShrink: 1 }}
          contentContainerStyle={{ paddingBottom: RELLENO_MEDIO }}
          showsVerticalScrollIndicator
        >
          <View style={{ gap: 10, paddingBottom: 10 }}>{arriba}</View>
          <View style={{ gap: 10, minHeight: ALTO_MINIMO_MEDIO - RELLENO_MEDIO }}>{children}</View>
        </ScrollView>
        <View style={{ gap: 6, paddingTop: 10, flexShrink: 0 }}>{abajo}</View>
        {/* C-MARCA-DE-AGUA: la oferta se captura y se pasa; toda captura lleva el isotipo. */}
        <MarcaDeAgua testID={`${testID}-marca-de-agua`} />
      </View>
    </View>
  );
}
