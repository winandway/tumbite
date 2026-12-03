import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Regla de la casa: NINGÚN formulario pierde lo escrito.
 * Se guarda solo mientras se escribe (medio segundo después de la última tecla),
 * se devuelve al volver, se borra al guardar con éxito o al cancelar, y los campos
 * sensibles (contraseñas, códigos, tarjetas) nunca se guardan.
 */
export type Almacen = {
  leer: (llave: string) => Promise<string | null> | string | null;
  guardar: (llave: string, valor: string) => Promise<void> | void;
  borrar: (llave: string) => Promise<void> | void;
};

export const PREFIJO_BORRADOR = 'tumbite.borrador.';

export function llaveBorrador(formulario: string, cuenta?: string | null): string {
  return `${PREFIJO_BORRADOR}${formulario}.${cuenta || 'anonimo'}`;
}

export type OpcionesBorrador<T extends Record<string, unknown>> = {
  formulario: string;
  cuenta?: string | null;
  inicial: T;
  almacen: Almacen;
  sensibles?: (keyof T)[];
  /**
   * C-BORRADOR-ELECCION-SOLA: campos que por sí solos NO hacen un borrador (una elección de una lista).
   * Si solo cambiaron esos, no se guarda ni se avisa; si además hay algo escrito, vuelven con el texto.
   */
  noBastan?: (keyof T)[];
  esperaMs?: number;
  /**
   * Avisa cuando la app se va a segundo plano o la página se cierra, para guardar YA
   * sin esperar el medio segundo. En el navegador se usa solo; en el celular se pasa AppState.
   */
  alSalir?: (guardarYa: () => void) => () => void;
};

type Escuchable = {
  addEventListener?: (evento: string, f: () => void) => void;
  removeEventListener?: (evento: string, f: () => void) => void;
};

function alSalirNavegador(guardarYa: () => void): () => void {
  // Sin tipos del navegador a propósito: este paquete también corre en el servidor y en el celular.
  const ventana = globalThis as unknown as Escuchable & {
    document?: Escuchable & { visibilityState?: string };
  };
  const doc = ventana.document;
  if (
    typeof ventana.addEventListener !== 'function' ||
    !doc ||
    typeof doc.addEventListener !== 'function'
  )
    return () => {};
  const oculto = () => {
    if (doc.visibilityState === 'hidden') guardarYa();
  };
  ventana.addEventListener('pagehide', guardarYa);
  ventana.addEventListener('beforeunload', guardarYa);
  doc.addEventListener('visibilitychange', oculto);
  return () => {
    ventana.removeEventListener?.('pagehide', guardarYa);
    ventana.removeEventListener?.('beforeunload', guardarYa);
    doc.removeEventListener?.('visibilitychange', oculto);
  };
}

/** Un valor tal como cuenta para el borrador: el texto sin espacios de más (solo espacios = vacío). */
const normal = (v: unknown) => (typeof v === 'string' ? v.trim() : v);
const mismo = (a: unknown, b: unknown) => {
  const [x, y] = [normal(a), normal(b)];
  if (Object.is(x, y)) return true;
  // Listas u objetos (casillas marcadas, por ejemplo): iguales si se escriben igual.
  return typeof x === 'object' && typeof y === 'object' && JSON.stringify(x) === JSON.stringify(y);
};

/**
 * La marca que viaja con cada borrador: qué campos DECLARABA el formulario al guardarlo (los de su base)
 * y cuáles había agregado por su cuenta (campos que crecen, como una fila nueva de una lista). Así, al
 * leer, un campo que el formulario declaraba y ya no declara no vuelve, y uno que crece se conserva.
 */
export const CAMPOS_BORRADOR = '__campos';

export function marcaDeCampos(
  valores: Record<string, unknown>,
  base: Record<string, unknown>,
): { declarados: string[]; libres: string[] } {
  const declarados = Object.keys(base);
  const deBase = new Set(declarados);
  return {
    declarados,
    libres: Object.keys(valores).filter((k) => !deBase.has(k) && k !== CAMPOS_BORRADOR),
  };
}

/** ¿Tiene algo escrito? Texto con letras, un número, un sí, una lista u objeto con algo. */
function conContenido(x: unknown): boolean {
  if (x === null || x === undefined || x === false) return false;
  if (typeof x === 'string') return x.trim() !== '';
  if (Array.isArray(x)) return x.length > 0;
  if (typeof x === 'object') return Object.keys(x).length > 0;
  return true;
}

/**
 * Lo guardado, solo con los campos que el formulario tiene hoy. Si el formulario declara sus campos
 * (base con claves): los de su base y los que crecieron solos (`libres` de la marca); un campo que la
 * marca dice declarado y hoy ya no está, o una clave vieja sin marca, se descarta. Un formulario de
 * campos libres (base sin claves) conserva todo.
 */
export function soloCamposDe<T extends Record<string, unknown>>(
  datos: Partial<T> & { [CAMPOS_BORRADOR]?: unknown },
  base: T,
): Partial<T> {
  const deBase = Object.keys(base);
  const sinMarca = Object.entries(datos).filter(([k]) => k !== CAMPOS_BORRADOR);
  if (!deBase.length) return Object.fromEntries(sinMarca) as Partial<T>;
  const marca = new Map(Object.entries(datos)).get(CAMPOS_BORRADOR);
  const libresMarca =
    marca && typeof marca === 'object' && !Array.isArray(marca)
      ? new Map(Object.entries(marca)).get('libres')
      : null;
  const libres = new Set(Array.isArray(libresMarca) ? libresMarca.map(String) : []);
  const campos = new Set(deBase);
  return Object.fromEntries(sinMarca.filter(([k]) => campos.has(k) || libres.has(k))) as Partial<T>;
}

/**
 * C-BORRADOR-SIN-AVISO-VACIO (Richard, 25 nov 2026: «Recuperamos lo que estabas escribiendo» sin haber
 * escrito nada) — todos los formularios. ¿Lo que hay es igual a lo que el formulario tendría sin
 * borrador? Los campos de la base se comparan con la base; un campo que el formulario tiene hoy y no
 * está en su base (campos que crecen) cuenta como cambio si tiene algo escrito. Los campos sensibles no
 * cuentan. `valores` ya viene solo con los campos de hoy (`soloCamposDe` al leer). Pura.
 */
export function borradorSinCambios<T extends Record<string, unknown>>(
  valores: Partial<T>,
  base: T,
  sensibles: readonly (keyof T)[] = [],
): boolean {
  const fuera = new Set<string>(sensibles.map(String));
  fuera.add(CAMPOS_BORRADOR);
  const v = new Map(Object.entries(valores));
  const b = new Map(Object.entries(base));
  for (const [k, valor] of v) {
    if (fuera.has(k)) continue;
    if (b.has(k) ? !mismo(valor, b.get(k)) : conContenido(valor)) return false;
  }
  return true;
}

export function useBorrador<T extends Record<string, unknown>>(op: OpcionesBorrador<T>) {
  const {
    formulario,
    cuenta,
    inicial,
    almacen,
    sensibles = [],
    noBastan = [],
    esperaMs = 500,
    alSalir = alSalirNavegador,
  } = op;
  const llave = llaveBorrador(formulario, cuenta);
  const [valores, setValores] = useState<T>(inicial);
  const [recuperado, setRecuperado] = useState(false);
  const recuperadoRef = useRef(false);
  const listo = useRef(false);
  const inicialRef = useRef(inicial);
  // Lo que ya está guardado de verdad (en blanco, o lo que vino del servidor). Igual a esto = no es borrador.
  const baseRef = useRef<T>(inicial);
  // C-BORRADOR-SIN-AVISO-VACIO: la base también como estado, para decidir el aviso al dibujar (cuando
  // la base llega tarde del servidor, el aviso se va solo si lo recuperado resultó igual).
  const [base, setBase] = useState<T>(inicial);
  const sensiblesRef = useRef(sensibles);
  // Lo que no cuenta para decidir si hay borrador: lo sensible y las elecciones que solas no bastan.
  const [noCuentan] = useState<(keyof T)[]>(() => [...sensibles, ...noBastan]);
  const noCuentanRef = useRef(noCuentan);
  const valoresRef = useRef<T>(inicial);
  // C-TOQUE-ESTABLE: las casillas que la persona cambió con su mano (no las que llenó el borrador).
  const tocados = useRef(new Set<keyof T>());
  useEffect(() => {
    valoresRef.current = valores;
  }, [valores]);

  useEffect(() => {
    let vivo = true;
    listo.current = false;
    Promise.resolve(almacen.leer(llave))
      .then((guardado) => {
        if (!vivo || !guardado) return;
        try {
          const crudo = JSON.parse(guardado) as Partial<T>;
          const datos =
            crudo && typeof crudo === 'object' ? soloCamposDe(crudo, baseRef.current) : null;
          // Un borrador igual a lo que ya estaba (vacío o viejo) se tira sin avisar nada.
          if (!datos || borradorSinCambios(datos, baseRef.current, noCuentanRef.current)) {
            void Promise.resolve(almacen.borrar(llave)).catch(() => {});
            return;
          }
          // C-TOQUE-ESTABLE (3 dic 2026): lo que la persona tocó mientras se leía el borrador (p. ej.
          // mientras se confirmaba su sesión) manda: el borrador viejo no lo pisa.
          setValores((ahora) => ({
            ...baseRef.current,
            ...datos,
            ...(Object.fromEntries(
              Object.entries(ahora).filter(([campo]) => tocados.current.has(campo as keyof T)),
            ) as Partial<T>),
          }));
          recuperadoRef.current = true;
          setRecuperado(true);
        } catch {
          void almacen.borrar(llave);
        }
      })
      .catch((e) => console.warn('borrador: no se pudo leer', e))
      .finally(() => {
        if (vivo) listo.current = true;
      });
    return () => {
      vivo = false;
    };
  }, [almacen, llave]);

  // Lo último escrito, pendiente de guardar (null = ya guardado).
  const pendiente = useRef<T | null>(null);

  const guardarYa = useCallback(() => {
    const v = pendiente.current;
    if (!v) return;
    pendiente.current = null;
    const copia: Record<string, unknown> = { ...v };
    for (const campo of sensiblesRef.current) delete copia[campo as string];
    // Un formulario igual a lo ya guardado (en blanco o lo que vino del servidor) no es borrador.
    const vacio = borradorSinCambios(copia as Partial<T>, baseRef.current, noCuentanRef.current);
    Promise.resolve(
      vacio
        ? almacen.borrar(llave)
        : almacen.guardar(
            llave,
            JSON.stringify({ ...copia, [CAMPOS_BORRADOR]: marcaDeCampos(copia, baseRef.current) }),
          ),
    ).catch((e) => console.warn('borrador: no se pudo guardar', e));
  }, [almacen, llave]);

  useEffect(() => {
    if (!listo.current) return;
    pendiente.current = valores;
    const t = setTimeout(guardarYa, esperaMs);
    return () => clearTimeout(t);
  }, [valores, esperaMs, guardarYa]);

  // Si la página se cierra, la app se va a segundo plano o la pantalla se desmonta: se guarda ya.
  useEffect(() => {
    const quitar = alSalir(guardarYa);
    return () => {
      quitar();
      guardarYa();
    };
  }, [alSalir, guardarYa]);

  const cambiar = useCallback(<K extends keyof T>(campo: K, valor: T[K]) => {
    tocados.current.add(campo);
    setValores((v) => ({ ...v, [campo]: valor }));
  }, []);

  /**
   * Llena el formulario con lo que YA está guardado (lo que vino del servidor, o lo recién
   * guardado). Eso no es un borrador: solo cuenta como borrador lo que la persona cambie después.
   */
  const cargar = useCallback(
    (v: T) => {
      baseRef.current = v;
      setBase(v);
      pendiente.current = null;
      void Promise.resolve(almacen.borrar(llave)).catch(() => {});
      setValores(v);
      recuperadoRef.current = false;
      setRecuperado(false);
    },
    [almacen, llave],
  );

  /**
   * Lo que vino del servidor al abrir la pantalla. Si la persona tenía algo a medio escribir,
   * eso manda y se queda encima; si no, el formulario se llena con lo guardado.
   */
  const cargarBase = useCallback(
    (v: T) => {
      baseRef.current = v;
      setBase(v);
      if (!recuperadoRef.current) {
        setValores(v);
        return;
      }
      // Lo recuperado resultó igual a lo que vino del servidor: no hay nada que avisar.
      if (borradorSinCambios(valoresRef.current, v, noCuentanRef.current)) {
        recuperadoRef.current = false;
        setRecuperado(false);
        void Promise.resolve(almacen.borrar(llave)).catch(() => {});
        setValores(v);
      }
    },
    [almacen, llave],
  );

  /** Al guardar con éxito, al cancelar a propósito o al cerrar sesión. */
  const limpiar = useCallback(async () => {
    listo.current = false;
    pendiente.current = null;
    await almacen.borrar(llave);
    baseRef.current = inicialRef.current;
    setBase(inicialRef.current);
    setValores(inicialRef.current);
    recuperadoRef.current = false;
    setRecuperado(false);
    listo.current = true;
  }, [almacen, llave]);

  /**
   * «Empezar de nuevo»: tira solo el borrador y vuelve a lo que ya estaba guardado (lo que vino
   * del servidor), no a un formulario vacío. Vaciarlo haría creer que se perdieron los datos y
   * se podrían guardar casillas en blanco encima. Si no hay nada guardado, queda vacío.
   */
  const empezarDeNuevo = useCallback(async () => {
    pendiente.current = null;
    await almacen.borrar(llave);
    setValores(baseRef.current);
    recuperadoRef.current = false;
    setRecuperado(false);
  }, [almacen, llave]);

  return {
    valores,
    cambiar,
    setValores,
    cargar,
    cargarBase,
    // El aviso sale solo si lo recuperado difiere de lo que el formulario tendría sin borrador.
    recuperado: recuperado && !borradorSinCambios(valores, base, noCuentan),
    limpiar,
    empezarDeNuevo,
  };
}

/** Al cerrar sesión: borra todos los borradores de esa cuenta. */
export async function borrarBorradoresDe(
  almacen: Almacen & { llaves?: () => Promise<string[]> | string[] },
  cuenta: string,
) {
  const llaves = (await almacen.llaves?.()) ?? [];
  await Promise.all(
    llaves
      .filter((k) => k.startsWith(PREFIJO_BORRADOR) && k.endsWith(`.${cuenta}`))
      .map((k) => almacen.borrar(k)),
  );
}

/** Almacén del navegador. Si el navegador lo bloquea, no rompe el formulario. */
export const almacenNavegador: Almacen & { llaves: () => string[] } = {
  leer: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  guardar: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      console.warn('borrador: el navegador no deja guardar');
    }
  },
  borrar: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* sin almacenamiento: nada que borrar */
    }
  },
  llaves: () => {
    try {
      return Object.keys(localStorage);
    } catch {
      return [];
    }
  },
};
