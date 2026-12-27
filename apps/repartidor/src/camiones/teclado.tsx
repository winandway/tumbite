import { type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, type LayoutChangeEvent, Platform, type ScrollView, View } from 'react-native';

/**
 * Lo que falta subir para quedar encima del teclado. Unos Android encogen la ventana solos y otros (de
 * borde a borde, desde Android 15) no: se descuenta lo que ya encogió.
 */
export const huecoDelTeclado = (teclado: number, altoLibre: number, altoAhora: number): number =>
  teclado > 0 ? Math.max(0, teclado - Math.max(0, altoLibre - altoAhora)) : 0;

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
 * Lo de adentro se encoge con el teclado abierto, para que lo de abajo quede a la vista. En iPhone solo
 * con `enIphone`: una lista con `automaticallyAdjustKeyboardInsets` ya se corre sola.
 * Se mide desde dónde EMPIEZA el teclado: en Android su alto no cuenta la barra de abajo del teléfono.
 */
export function EncimaDelTeclado({
  enIphone = false,
  children,
}: {
  enIphone?: boolean;
  children: ReactNode;
}) {
  const teclado = useTeclado();
  const caja = useRef<View>(null);
  /** Dónde termina esta caja, medido con el teclado cerrado. */
  const [abajo, setAbajo] = useState(0);
  const cuenta = teclado && abajo && (enIphone || Platform.OS !== 'ios');
  return (
    <View
      ref={caja}
      onLayout={() => {
        if (!teclado) caja.current?.measureInWindow((_x, y, _ancho, alto) => setAbajo(y + alto));
      }}
      style={{ flex: 1, paddingBottom: cuenta ? Math.max(0, abajo - teclado.arriba) : 0 }}
    >
      {children}
    </View>
  );
}

/** Aire entre el botón y el borde de lo que se ve. */
const AIRE = 12;

/**
 * Cuánto bajar la lista para que el botón que termina en `fin` se vea entero; cero si ya se ve. Con la
 * letra muy grande no caben los dos: el botón manda, y la casilla queda a un gesto.
 */
export const loQueFaltaBajar = (fin: number, corrido: number, visible: number): number =>
  Math.max(0, fin + AIRE - (corrido + visible));

/**
 * «Enviar mi precio» siempre a la vista: mientras escribe, al salir la ganancia la lista baja lo justo.
 * `medidas` va en la lista; cada carga avisa dónde termina su botón con `alMover`.
 */
export function useBotonALaVista(): {
  lista: RefObject<ScrollView | null>;
  corrio: (y: number) => void;
  midio: (alto: number) => void;
  alMover: (fin: number) => void;
  /** Con el teclado abierto sobra lo que ya leyó: así caben la casilla, la ganancia y el botón. */
  escribiendo: boolean;
} {
  const teclado = useTeclado()?.alto ?? 0;
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lista = useRef<ScrollView>(null);
  const m = useRef({ corrido: 0, alto: 0, fin: 0, teclado: 0 });
  // Al abrirse el teclado cambian varias medidas seguidas: se baja una sola vez, con todas puestas.
  const acomodar = useCallback(() => {
    clearTimeout(espera.current);
    espera.current = setTimeout(() => {
      const { corrido, alto, fin, teclado: abierto } = m.current;
      if (!abierto || !fin || !alto) return;
      // En iPhone la lista no se encoge: el teclado le tapa lo de abajo.
      const falta = loQueFaltaBajar(fin, corrido, alto - (Platform.OS === 'ios' ? abierto : 0));
      if (falta > 0) lista.current?.scrollTo({ y: corrido + falta, animated: true });
    }, 80);
  }, []);
  useEffect(() => () => clearTimeout(espera.current), []);
  useEffect(() => {
    m.current.teclado = teclado;
    acomodar();
  }, [teclado, acomodar]);
  const corrio = useCallback((y: number) => {
    m.current.corrido = y;
  }, []);
  const midio = useCallback(
    (alto: number) => {
      m.current.alto = alto;
      acomodar();
    },
    [acomodar],
  );
  const alMover = useCallback(
    (fin: number) => {
      m.current.fin = fin;
      acomodar();
    },
    [acomodar],
  );
  return { lista, corrio, midio, alMover, escribiendo: teclado > 0 };
}

/** Dónde termina el botón de una carga dentro de la lista; solo avisa la carga en la que se escribe. */
export function useFinDelBoton(alMover: (fin: number) => void) {
  const p = useRef({ tarjeta: 0, boton: 0, escribe: false });
  const avisar = () => {
    if (p.current.escribe) alMover(p.current.tarjeta + p.current.boton);
  };
  return {
    tarjeta: (e: LayoutChangeEvent) => {
      p.current.tarjeta = e.nativeEvent.layout.y;
      avisar();
    },
    boton: (e: LayoutChangeEvent) => {
      p.current.boton = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
      avisar();
    },
    alEntrar: () => {
      p.current.escribe = true;
      avisar();
    },
    alSalir: () => {
      p.current.escribe = false;
    },
  };
}
