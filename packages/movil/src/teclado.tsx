import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, View } from 'react-native';

/** El teclado abierto: su alto y dónde empieza, desde arriba de la pantalla. */
export type TecladoAbierto = { alto: number; arriba: number };

/** El teclado, o `null` cerrado. En la web lo dice la parte de la página que quedó a la vista. */
export function useTeclado(): TecladoAbierto | null {
  const [teclado, setTeclado] = useState<TecladoAbierto | null>(null);
  useEffect(() => {
    if (Platform.OS === 'web') {
      const vista = typeof window === 'undefined' ? null : window.visualViewport;
      if (!vista) return;
      const medir = () => {
        const arriba = Math.round(vista.height + vista.offsetTop);
        const alto = window.innerHeight - arriba;
        // Con la página ampliada con los dedos, lo que falta no es un teclado.
        const abierto = vista.scale <= 1.05 && alto > 80;
        setTeclado((t) =>
          !abierto ? null : t?.alto === alto && t.arriba === arriba ? t : { alto, arriba },
        );
      };
      vista.addEventListener('resize', medir);
      vista.addEventListener('scroll', medir);
      return () => {
        vista.removeEventListener('resize', medir);
        vista.removeEventListener('scroll', medir);
      };
    }
    const abre = Keyboard.addListener('keyboardDidShow', ({ endCoordinates: c }) =>
      setTeclado({ alto: c.height, arriba: c.screenY }),
    );
    const cierra = Keyboard.addListener('keyboardDidHide', () => setTeclado(null));
    return () => {
      abre.remove();
      cierra.remove();
    };
  }, []);
  return teclado;
}

/**
 * C-CAMIONES-ASISTENTE — el botón de abajo queda encima del teclado, en la web, iPhone y Android: así se
 * contesta y se sigue sin tener que cerrarlo primero. Para pantallas con la casilla arriba: Android no
 * necesita subir la ventana, y no se suma un hueco.
 */
export function BotonSobreTeclado({ children }: { children: ReactNode }) {
  const teclado = useTeclado();
  const caja = useRef<View>(null);
  /** Dónde termina la pantalla, medido con el teclado cerrado. */
  const [abajo, setAbajo] = useState(0);
  return (
    <View
      ref={caja}
      onLayout={() => {
        if (!teclado) caja.current?.measureInWindow((_x, y, _ancho, alto) => setAbajo(y + alto));
      }}
      style={{ flex: 1, paddingBottom: teclado && abajo ? Math.max(0, abajo - teclado.arriba) : 0 }}
    >
      {children}
    </View>
  );
}
