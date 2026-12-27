import { type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, type ScrollView, View } from 'react-native';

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

/** Cuánto bajar la lista para que el botón que termina en `fin` se vea entero; cero si ya se ve. */
export const loQueFaltaBajar = (fin: number, seVeHasta: number): number =>
  Math.max(0, fin + AIRE - seVeHasta);

type Caja = Pick<View, 'measureInWindow'>;
/** Dónde termina esa pieza en la pantalla, medido ahora mismo. */
const terminaEn = (pieza: Caja): Promise<number> =>
  new Promise((listo) => pieza.measureInWindow((_x, y, _ancho, alto) => listo(y + alto)));

/**
 * «Enviar mi precio» siempre a la vista: mientras escribe, al salir la ganancia la lista baja lo justo.
 * `midio` y `corrio` van en la lista; cada carga avisa con `alMover` cuál es su botón cuando algo cambió.
 * El botón se mide en el momento: en el navegador, `onLayout` no avisa si cambió de sitio sin cambiar de
 * tamaño, y una posición guardada se queda vieja.
 */
export function useBotonALaVista(): {
  lista: RefObject<ScrollView | null>;
  corrio: (y: number) => void;
  midio: () => void;
  alMover: (boton: Caja | null) => void;
  /** Con el teclado abierto sobra lo que ya leyó: así caben la casilla, la ganancia y el botón. */
  escribiendo: boolean;
} {
  const teclado = useTeclado();
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lista = useRef<ScrollView>(null);
  const m = useRef<{ corrido: number; boton: Caja | null; teclado: TecladoAbierto | null }>({
    corrido: 0,
    boton: null,
    teclado: null,
  });
  // Al abrirse el teclado cambian varias medidas seguidas: se baja una sola vez, con todas puestas.
  const acomodar = useCallback(() => {
    clearTimeout(espera.current);
    espera.current = setTimeout(async () => {
      const { boton, teclado: abierto } = m.current;
      const caja = lista.current as (ScrollView & Caja) | null;
      if (!abierto || !boton || !caja) return;
      const [fin, abajo] = await Promise.all([terminaEn(boton), terminaEn(caja)]);
      // En iPhone la lista no se encoge: se ve hasta donde empieza el teclado.
      const seVeHasta = Platform.OS === 'ios' ? Math.min(abajo, abierto.arriba) : abajo;
      const falta = loQueFaltaBajar(fin, seVeHasta);
      if (falta > 0 && m.current.teclado)
        caja.scrollTo({ y: m.current.corrido + falta, animated: true });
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
  const alMover = useCallback(
    (boton: Caja | null) => {
      m.current.boton = boton;
      acomodar();
    },
    [acomodar],
  );
  return { lista, corrio, midio: acomodar, alMover, escribiendo: teclado !== null };
}

/**
 * El botón de una carga dentro de la lista; solo avisa la carga en la que se escribe. `cambio` va en la
 * tarjeta entera: al salir la ganancia crece, y eso sí lo avisan el teléfono y el navegador.
 */
export function useFinDelBoton(alMover: (boton: Caja | null) => void) {
  const pieza = useRef<View>(null);
  const boton = useCallback((v: View | null) => {
    pieza.current = v;
  }, []);
  const escribe = useRef(false);
  const cambio = () => {
    if (escribe.current) alMover(pieza.current);
  };
  return {
    boton,
    cambio,
    alEntrar: () => {
      escribe.current = true;
      cambio();
    },
    alSalir: () => {
      escribe.current = false;
    },
  };
}
