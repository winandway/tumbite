import { Component, createContext, useContext, useState, type ReactNode } from 'react';
import {
  Modal as ModalNativo,
  Platform,
  StatusBar,
  View,
  type ColorValue,
  type ModalProps,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { PantallaConFallo, appDivooxActual } from './PantallaConFallo';
import { MargenRealAbajo } from './SobreLosBotones';

/**
 * C-NUNCA-EN-BLANCO (16 nov 2026, iPhone de Richard: guardar una dirección dejó la app en blanco y
 * sin salida) — todos los países. TODA ventana (Modal) de las tres apps pasa por aquí: lleva dentro
 * su propio atrapador de errores. Si algo falla dentro de la ventana, en vez de una hoja en blanco
 * se ve «Algo falló en esta pantalla» con «Volver», que cierra la ventana; y el fallo llega al
 * registro de errores del servidor. El candado `candadoNuncaEnBlanco.test.ts` exige que ninguna
 * pantalla importe `Modal` de react-native directamente.
 *
 * Regla de la casa: una ventana NO se abre encima de otra ventana. En el iPhone, cerrar dos a la vez
 * deja la de abajo vacía y sin salida (esa fue la pantalla blanca): los pasos van dentro de la misma.
 */
type Estado = { error: Error | null };

export class AtrapaFallos extends Component<
  { pantalla: string; volver: () => void; children?: ReactNode },
  Estado
> {
  override state: Estado = { error: null };

  static getDerivedStateFromError(error: Error): Estado {
    return { error };
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children ?? null;
    return (
      <PantallaConFallo
        app={appDivooxActual()}
        error={error}
        pantalla={this.props.pantalla}
        volver={() => {
          this.setState({ error: null });
          this.props.volver();
        }}
      />
    );
  }
}

/**
 * C-BOTONES-SOBRE-LA-BARRA (21 dic 2026, Android de Richard con barra de tres botones) — todos los
 * países, Android. Con Expo 57 / React Native 0.86 (edge-to-edge obligatorio, targetSdk 36) la
 * ventana se dibuja DEBAJO de la barra de navegación del sistema: «Ahora no» de la hoja de batería y
 * «No, sigo al destino» quedaban tapados por los tres botones. Aquí, en la pieza única, se arregla
 * para toda ventana presente o futura:
 * - En Android, lo de adentro termina justo encima de la barra (relleno abajo = margen del sistema).
 * - La franja de la barra se pinta de `colorBarra` (blanco si no se dice otro): el color del borde de
 *   abajo de la ventana (negro en cámaras y fotos a pantalla completa, el color del fondo oscuro en
 *   los avisos centrados). Así nunca se ve una franja que desentone ni la app de atrás.
 * - Dentro de la ventana el margen de abajo vale cero, para que nadie lo sume dos veces. El
 *   `SafeAreaView` nativo de adentro se mide a sí mismo: como ya termina encima de la barra, da cero.
 *   Quien lea el margen FUERA de la ventana (en el componente que la abre) usa `margenAbajoEnHoja`.
 * - En iPhone no cambia nada.
 */
function RellenoBarra({ colorBarra, children }: { colorBarra: ColorValue; children: ReactNode }) {
  const margenes = useContext(SafeAreaInsetsContext);
  // Dentro de la app el margen de abajo llega en CERO (SobreLosBotones ya lo descontó de las
  // pantallas); la ventana es otra ventana del sistema y necesita el alto de verdad.
  const real = useContext(MargenRealAbajo);
  if (Platform.OS !== 'android') return <>{children}</>;
  const abajo = real ?? margenes?.bottom ?? 0;
  return (
    <View style={{ flex: 1, paddingBottom: abajo }}>
      <SafeAreaInsetsContext.Provider
        value={margenes ? { ...margenes, bottom: 0 } : { top: 0, right: 0, left: 0, bottom: 0 }}
      >
        {children}
      </SafeAreaInsetsContext.Provider>
      {abajo > 0 ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: abajo,
            backgroundColor: colorBarra,
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * C-BARRA-DE-ARRIBA (26 dic 2026, prueba manejando) — todos los países, Android. Una ventana a pantalla
 * completa copia los íconos de arriba (hora, señal, batería) de la pantalla que la abre: desde una
 * portada oscura salían blancos sobre una hoja blanca. Aquí los decide el fondo de la ventana: oscuros
 * sobre blanco, claros en cámaras y fotos. Las transparentes dejan ver la pantalla de atrás y no los
 * tocan; en iPhone la hoja no llega hasta arriba.
 */
function IconosDeArriba({ colorBarra }: { colorBarra: ColorValue }) {
  if (Platform.OS !== 'android') return null;
  return <StatusBar barStyle={colorBarra === '#FFFFFF' ? 'dark-content' : 'light-content'} />;
}

/**
 * El margen de abajo que va DENTRO de una ventana cuando se leyó fuera de ella (con
 * `useSafeAreaInsets()` en el componente que abre la ventana): en Android la Hoja ya lo rellenó.
 */
export function margenAbajoEnHoja(abajo: number): number {
  return Platform.OS === 'android' ? 0 : abajo;
}

export type PropsHoja = ModalProps & {
  /** Color de la franja de la barra del sistema en Android: el del borde de abajo de la ventana. */
  colorBarra?: ColorValue;
};

/**
 * C-OFERTA-SOBRE-BLOQUEO (27 dic 2026): con la app encima del bloqueo, una tapa cubre todo. En Android, la
 * ventana que se abre después queda arriba: mientras esto es true, las que quieran abrirse esperan. Las que
 * ya estaban abiertas siguen, debajo. Sin tapa (Divoox, Merchant, iPhone y web) nada cambia.
 */
export const VentanasEnEspera = createContext(false);
export const ventanaVisible = (o: { pedida: boolean; abierta: boolean; enEspera: boolean }) =>
  o.pedida && (o.abierta || !o.enEspera);

export function Modal({
  children,
  onRequestClose,
  testID,
  colorBarra = '#FFFFFF',
  visible: pedida = true,
  ...props
}: PropsHoja) {
  const enEspera = useContext(VentanasEnEspera);
  const [abierta, setAbierta] = useState(false);
  const visible = ventanaVisible({ pedida, abierta, enEspera });
  if (visible !== abierta) setAbierta(visible);
  return (
    <ModalNativo {...props} visible={visible} testID={testID} onRequestClose={onRequestClose}>
      {props.transparent ? null : <IconosDeArriba colorBarra={colorBarra} />}
      <RellenoBarra colorBarra={colorBarra}>
        <AtrapaFallos
          pantalla={`hoja ${testID ?? ''}`.trim()}
          volver={() => onRequestClose?.(undefined as never)}
        >
          {children}
        </AtrapaFallos>
      </RellenoBarra>
    </ModalNativo>
  );
}
