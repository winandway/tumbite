import {
  type ReactNode,
  type RefObject,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Dimensions,
  Keyboard,
  Platform,
  Pressable,
  type ScrollView,
  type StyleProp,
  type TextInput,
  View,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';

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
 * En un teléfono bajo, o con la letra grande, lo de arriba (pestañas y avisos) se recoge mientras el teclado
 * está abierto: en 320 × 568 con la letra al doble no dejaba ver ni el botón. Al cerrarlo, vuelve.
 * Solo cuando lo que escribe es su precio: si es su correo, esa casilla está arriba y se le borraría.
 * Se mide la pantalla y no la ventana: en el navegador, la ventana ya viene sin el teclado.
 */
export function useRecogerArriba(): { recogido: boolean; alEscribirPrecio: () => void } {
  const abierto = useTeclado() !== null;
  const { fontScale } = useWindowDimensions();
  const [enPrecio, setEnPrecio] = useState(false);
  const [estuvo, setEstuvo] = useState(false);
  if (estuvo !== abierto) {
    setEstuvo(abierto);
    if (!abierto) setEnPrecio(false);
  }
  const chico = Dimensions.get('screen').height < 700 || fontScale > 1.3;
  return { recogido: abierto && enPrecio && chico, alEscribirPrecio: () => setEnPrecio(true) };
}

/**
 * Entre lo de arriba y el teclado no caben la línea del respaldo y la casilla: en 320 × 568 con la letra al
 * doble, «Enviar» quedaba debajo del teclado. Mientras escribe, esa línea se recoge; al cerrarlo, vuelve.
 */
export function usePocoSitio(): boolean {
  const teclado = useTeclado();
  const { fontScale } = useWindowDimensions();
  return teclado !== null && teclado.arriba < 160 * fontScale;
}

/** El teclado cabe de sobra en esta parte de abajo de la pantalla, mientras no se sabe su alto. */
const SITIO = 0.55;
/** Lo que tarda la pantalla en quedar puesta, y lo que se espera a un teclado que no salió. */
const PUESTA = 80;
const NO_SALIO = 1_500;

/**
 * `hacer` hace sitio al teclado que va a salir y dice hasta dónde se verá (`null`: todavía no se sabe).
 * `directo`: el toque va a la casilla misma, porque el teclado está abierto o porque se pidió y no salió
 * (un teclado de verdad, o el teléfono no lo mostró).
 */
const Sitio = createContext<{
  abierto: boolean;
  directo: boolean;
  hacer: () => number | null;
} | null>(null);

/**
 * Lo de adentro se encoge con el teclado abierto, para que lo de abajo quede a la vista. En iPhone solo
 * con `enIphone`: una lista con `automaticallyAdjustKeyboardInsets` ya se corre sola.
 * Se mide desde dónde EMPIEZA el teclado: en Android su alto no cuenta la barra de abajo del teléfono.
 * Las casillas de adentro van en `CasillaSobreTeclado`, para que Android no suba además la ventana.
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
  /** Hasta dónde se ve mientras el teclado todavía no sale. */
  const [previo, setPrevio] = useState<number | null>(null);
  const seVeHasta = teclado?.arriba ?? previo;
  const cuenta = seVeHasta !== null && abajo && (enIphone || Platform.OS !== 'ios');
  const [noSalio, setNoSalio] = useState(false);
  const abierto = teclado !== null;
  // Salió: desde aquí manda su sitio de verdad, y al cerrarlo la pantalla vuelve entera.
  if (abierto && previo !== null) setPrevio(null);
  if (abierto && noSalio) setNoSalio(false);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(espera.current), [abierto]);
  const hacer = useCallback(() => {
    if (!abajo) return null;
    const hasta = Math.round(abajo * (1 - SITIO));
    setPrevio(hasta);
    // Cada toque vuelve a contar desde cero; si el teclado sale, el reloj se corta.
    clearTimeout(espera.current);
    espera.current = setTimeout(() => {
      setPrevio(null);
      setNoSalio(true);
    }, NO_SALIO);
    return hasta;
  }, [abajo]);
  const sitio = useMemo(
    () => ({ abierto, directo: abierto || noSalio, hacer }),
    [abierto, noSalio, hacer],
  );
  return (
    <View
      ref={caja}
      onLayout={() => {
        if (!teclado && previo === null)
          caja.current?.measureInWindow((_x, y, _ancho, alto) => setAbajo(y + alto));
      }}
      style={{ flex: 1, paddingBottom: cuenta ? Math.max(0, abajo - seVeHasta) : 0 }}
    >
      <Sitio.Provider value={sitio}>{children}</Sitio.Provider>
    </View>
  );
}

/**
 * La casilla de una pantalla con `EncimaDelTeclado`. En Android, si el teclado la fuera a tapar, el
 * teléfono sube la ventana entera y no avisa cuánto: con la pantalla además encogida quedaba un hueco en
 * el lugar del botón. Por eso el toque primero hace sitio (la pantalla se encoge y, en una lista, la
 * casilla sube con `bajar`) y después abre el teclado.
 */
export function CasillaSobreTeclado({
  casilla,
  bajar,
  estilo,
  children,
}: {
  casilla: RefObject<TextInput | null>;
  bajar?: (cuanto: number) => void;
  estilo?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const sitio = useContext(Sitio);
  const caja = useRef<View>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const enAndroid = Platform.OS === 'android' && sitio !== null;
  const abierto = sitio?.abierto ?? false;
  const vive = useRef(true);
  const estuvo = useRef(false);
  // «Atrás» cierra el teclado y deja la casilla escogida: así el próximo toque no lo abriría.
  useEffect(() => {
    if (enAndroid && estuvo.current && !abierto) casilla.current?.blur();
    estuvo.current = abierto;
  }, [enAndroid, abierto, casilla]);
  useEffect(() => {
    vive.current = true;
    return () => {
      vive.current = false;
      clearTimeout(espera.current);
    };
  }, []);
  const abrir = () => {
    if (!sitio) return;
    const hasta = sitio.hacer();
    clearTimeout(espera.current);
    espera.current = setTimeout(async () => {
      const falta =
        bajar && hasta !== null && caja.current
          ? loQueFaltaBajar(await terminaEn(caja.current), hasta)
          : 0;
      if (!vive.current) return;
      if (falta > 0) bajar?.(falta);
      espera.current = setTimeout(
        () => {
          // Una casilla ya escogida no vuelve a abrir el teclado con `focus`.
          if (casilla.current?.isFocused()) casilla.current.blur();
          casilla.current?.focus();
        },
        falta > 0 ? PUESTA : 0,
      );
    }, PUESTA);
  };
  return (
    <View ref={caja} collapsable={false} style={estilo}>
      {children}
      {enAndroid && !sitio.directo ? (
        // Quien usa lector de pantalla toca la casilla misma, que sigue debajo con su nombre.
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={abrir}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        />
      ) : null}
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
  /** Baja la lista lo que diga, sin animarla. */
  bajar: (cuanto: number) => void;
  /** Con el teclado abierto, en la carga donde escribe sobra lo que ya leyó: así caben la ganancia y el botón. */
  escribeEn: (carga: string) => boolean;
  /** Al entrar a la casilla de esa carga. No se borra al salir: en el navegador, tocar el botón ya la suelta. */
  empezar: (carga: string) => void;
} {
  const teclado = useTeclado();
  const [cual, empezar] = useState<string | null>(null);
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
  const bajar = useCallback((cuanto: number) => {
    lista.current?.scrollTo({ y: m.current.corrido + cuanto, animated: false });
  }, []);
  const escribeEn = (carga: string) => teclado !== null && cual === carga;
  return { lista, corrio, midio: acomodar, alMover, bajar, escribeEn, empezar };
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
