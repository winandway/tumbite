import { useCallback, useEffect, useRef, useState } from 'react';
import { sinPlusCode } from './puntoExacto';
import { lugarBloqueado } from './geobloqueo';

/**
 * C-DIRECCION-SUGERENCIAS (regla de Richard, 28 oct 2026): TODA casilla de dirección sugiere
 * direcciones reales mientras se escribe (Google Places por el servidor) y, al elegir una, trae las
 * coordenadas exactas. Vale para la portada, comida, Moto (recogida y destino), Flex, envíos de A a B
 * y cualquier casilla futura. Una sola pieza: la web y las apps usan este hook; cada plataforma solo
 * dibuja la lista.
 */
export type SugerenciaDireccion = {
  id: string;
  texto: string;
  /** C-DESTINO-RESULTADOS: nombre del lugar y su zona por separado, y la distancia a la persona. */
  principal?: string;
  secundario?: string;
  distanciaM?: number;
  /** C-DISTANCIA-POR-PAIS: el país donde está la persona, que decide millas o kilómetros. */
  paisPersona?: string | null;
};
/** C-SIN-PLUS-CODE: una sugerencia para mostrar, sin plus codes en ninguna de sus partes. */
export function limpiarSugerencia(x: SugerenciaDireccion): SugerenciaDireccion {
  const limpio = (t: string) => sinPlusCode(t) || t;
  return {
    ...x,
    texto: limpio(x.texto),
    ...(x.principal !== undefined ? { principal: limpio(x.principal) } : {}),
    ...(x.secundario !== undefined ? { secundario: sinPlusCode(x.secundario) } : {}),
  };
}
export type DireccionElegida = { punto: { lat: number; lng: number }; direccion: string };
export type PedirLugares = <R>(metodo: 'GET', ruta: string) => Promise<R>;

/** Lo mínimo para pedir sugerencias: 2 letras (el buscador serio: desde la segunda letra). */
export const MINIMO_SUGERENCIAS = 2;
/**
 * C-BUSCADOR-MENOS-CONSULTAS (1 ene 2027): cuánto se espera sin teclear antes de buscar. Google cobra
 * cada consulta, y la pausa normal entre dos letras en un celular pasa a menudo de los 300 que había.
 */
export const ESPERA_MS = 500;
/** Lo escrito, para saber si es la misma búsqueda: «Sambil », «sambil» y « SAMBIL» son una sola. */
export const mismaBusqueda = (texto: string) => texto.trim().replace(/\s+/g, ' ').toLowerCase();
/**
 * C-DESTINO-RESULTADOS: tope diario de búsquedas del mapa por teléfono (además de los topes del
 * proyecto en Google Cloud). Al pasarlo quedan los recientes, los populares y «Fijar en el mapa».
 */
export const TOPE_BUSQUEDAS_DIA = 150;
const usoDelDia = { dia: '', n: 0 };
/** Cuenta una búsqueda y dice si todavía quedan las de hoy. */
export function quedanBusquedas(ahora = new Date()): boolean {
  const dia = ahora.toISOString().slice(0, 10);
  if (usoDelDia.dia !== dia) {
    usoDelDia.dia = dia;
    usoDelDia.n = 0;
  }
  if (usoDelDia.n >= TOPE_BUSQUEDAS_DIA) return false;
  usoDelDia.n++;
  return true;
}

/** Token de sesión de Google (agrupa lo escrito y lo elegido en un solo cobro). */
export function nuevaSesionLugares(): string {
  const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 24; i++) s += letras[Math.floor(Math.random() * letras.length)];
  return s;
}

/** La dirección de la consulta de sugerencias (pura, para probarla). */
export function rutaSugerencias(
  texto: string,
  sesion: string,
  op: { pais?: string | null; cerca?: { lat: number; lng: number } | null } = {},
): string {
  const p = new URLSearchParams({ q: texto.trim(), sesion });
  if (op.pais) p.set('pais', op.pais);
  if (op.cerca) {
    p.set('lat', String(op.cerca.lat));
    p.set('lng', String(op.cerca.lng));
  }
  return `/datos/lugares/sugerencias?${p.toString()}`;
}

export function useSugerenciasDireccion(op: {
  pedir: PedirLugares;
  pais?: string | null;
  cerca?: { lat: number; lng: number } | null;
  /** Desde cuántas letras se busca (3 por defecto; «¿A dónde vas?» desde la segunda). */
  minimo?: number;
  /** Con tope diario de búsquedas (solo «¿A dónde vas?»; las demás casillas no lo usan). */
  tope?: boolean;
}) {
  const [sugerencias, setSugerencias] = useState<SugerenciaDireccion[]>([]);
  const [agotado, setAgotado] = useState(false);
  const [buscando, setBuscando] = useState(false);
  // C-LUGARES-SANCIONADOS: lo escrito o lo elegido es un lugar donde Divoox no puede prestar servicio.
  const [sinServicio, setSinServicio] = useState(false);
  const sesion = useRef(nuevaSesionLugares());
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultima = useRef('');
  // C-BUSCADOR-MENOS-CONSULTAS: la última consulta hecha y su lista (solo en esta pantalla, mientras está
  // abierta). Si lo escrito vuelve a ser lo mismo, se muestra esa lista sin preguntar otra vez.
  const hecha = useRef<{ clave: string; lista?: SugerenciaDireccion[]; sinServicio?: boolean }>({
    clave: '',
  });
  const opRef = useRef(op);
  useEffect(() => {
    opRef.current = op;
  });
  useEffect(
    () => () => {
      if (reloj.current) clearTimeout(reloj.current);
    },
    [],
  );

  /** Llamar en cada tecla: espera un respiro y pide las sugerencias de lo último escrito. */
  const buscar = useCallback((texto: string) => {
    const { pais: suPais, cerca: suCerca } = opRef.current;
    // Con el país y el lugar de la persona (a un kilómetro): si cambian, es otra búsqueda.
    const clave = [
      mismaBusqueda(texto),
      suPais ?? '',
      suCerca ? `${suCerca.lat.toFixed(2)},${suCerca.lng.toFixed(2)}` : '',
    ].join('|');
    ultima.current = clave;
    setSinServicio(false);
    if (reloj.current) clearTimeout(reloj.current);
    if (texto.trim().length < (opRef.current.minimo ?? MINIMO_SUGERENCIAS)) {
      setSugerencias([]);
      setBuscando(false);
      return;
    }
    if (hecha.current.clave === clave) {
      // Contestada: su lista. Todavía en camino: al llegar se muestra sola.
      const { lista } = hecha.current;
      if (lista) setSugerencias(lista);
      if (lista) setSinServicio(hecha.current.sinServicio === true);
      setBuscando(!lista);
      return;
    }
    setBuscando(true);
    reloj.current = setTimeout(() => {
      if (opRef.current.tope && !quedanBusquedas()) {
        setAgotado(true);
        setSugerencias([]);
        setBuscando(false);
        return;
      }
      // Día nuevo (o casilla sin tope): se puede volver a buscar.
      setAgotado(false);
      const { pedir, pais, cerca } = opRef.current;
      hecha.current = { clave };
      pedir<{ sugerencias: SugerenciaDireccion[]; sinServicio?: boolean }>(
        'GET',
        rutaSugerencias(texto, sesion.current, { pais, cerca }),
      )
        .then((r) => {
          // Solo si sigue siendo lo último escrito (una respuesta vieja no pisa la nueva).
          const lista = r.sugerencias.map(limpiarSugerencia);
          if (hecha.current.clave === clave)
            hecha.current = { clave, lista, sinServicio: r.sinServicio === true };
          if (ultima.current !== clave) return;
          setSugerencias(lista);
          setSinServicio(r.sinServicio === true);
        })
        .catch(() => {
          // Falló: la próxima vez sí se vuelve a preguntar.
          if (hecha.current.clave === clave) hecha.current = { clave: '' };
          if (ultima.current === clave) setSugerencias([]);
        })
        .finally(() => {
          if (ultima.current === clave) setBuscando(false);
        });
    }, ESPERA_MS);
  }, []);

  /** La persona eligió una sugerencia: trae la dirección completa y su punto exacto. */
  const elegir = useCallback(async (id: string): Promise<DireccionElegida | null> => {
    setSugerencias([]);
    // Ya eligió: lo que estaba por buscarse no sale, y lo que venga en camino no reabre la lista.
    if (reloj.current) clearTimeout(reloj.current);
    ultima.current = '';
    setBuscando(false);
    hecha.current = { clave: '' };
    try {
      const r = await opRef.current.pedir<DireccionElegida>(
        'GET',
        `/datos/lugares/punto/${encodeURIComponent(id)}?sesion=${sesion.current}`,
      );
      // C-SIN-PLUS-CODE: el destino elegido nunca lleva plus code (aunque el servidor sea viejo).
      const d = { ...r, direccion: sinPlusCode(r.direccion) || r.direccion };
      if (!lugarBloqueado({ direccion: d.direccion, ...d.punto })) return d;
      setSinServicio(true);
      return null;
    } catch (e) {
      if (
        (e as { datos?: { codigo?: unknown } } | null)?.datos?.codigo === 'direccion_no_permitida'
      )
        setSinServicio(true);
      return null;
    } finally {
      sesion.current = nuevaSesionLugares();
    }
  }, []);

  const cerrar = useCallback(() => setSugerencias([]), []);
  return { sugerencias, buscar, elegir, cerrar, agotado, buscando, sinServicio };
}

// C-LUGARES-PROPIOS (27 nov 2026): cómo se compara un nombre de lugar, igual en el buscador de la
// app (servidor) y en la lista del panel.
/** «Kilómetro 9», «km9», «K.M. 9», «KM-9» → «km 9», sin acentos ni mayúsculas. */
export const llanoLugar = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .replace(/\bkilometros?\b/g, 'km')
    .replace(/\bk m\b/g, 'km')
    .replace(/\bkm(\d)/g, 'km $1')
    .replace(/\s+/g, ' ')
    .trim();
