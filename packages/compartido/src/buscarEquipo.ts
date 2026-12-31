import { useCallback, useEffect, useState } from 'react';
import { ErrorApi } from './api';

/**
 * C-EQUIPO-GRANDE-SE-BUSCA (31 dic 2026, caso C-28 de Valencia) — todos los países. La vista de un equipo
 * trae como mucho 200 personas; a las demás se las busca en el servidor. Una sola regla y un solo gancho
 * para el panel del Gerente, Divoox Driver y el servidor.
 */
export const LETRAS_PARA_BUSCAR = 3;
export const MAX_LETRAS_BUSQUEDA = 80;
/** Cuánto se espera a que termine de escribir: una búsqueda por palabra, no una por letra. */
const MS_ANTES_DE_BUSCAR = 400;

const llano = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const junto = (s: string) => llano(s).replace(/[^\p{L}\p{N}]+/gu, '');

/** ¿La persona coincide? Por nombre o placa, sin acentos, espacios ni guiones, en cualquier orden. */
export function coincideEnEquipo(busqueda: string, nombre: string, placas: string): boolean {
  const todo = junto(busqueda);
  if (!todo) return false;
  if (junto(nombre).includes(todo) || junto(placas).includes(todo)) return true;
  const donde = llano(`${nombre} ${placas}`);
  return llano(busqueda)
    .split(/\s+/)
    .filter(Boolean)
    .every((p) => donde.includes(p));
}

export type HallazgoEquipo<P> = {
  personas: P[];
  /** Coincide más gente de la que vino: hay que escribir algo más preciso. */
  hayMas: boolean;
};
type Resultado<P> = HallazgoEquipo<P> & { texto: string; fallo: 'espera' | 'red' | null };

/**
 * Busca en todo el equipo cuando la lista en pantalla no está completa (`activo`). `buscar` debe ser
 * estable; al cambiar `refresco` se repite la búsqueda sin borrar lo que se ve.
 */
export function useBuscarEquipo<P extends { id: string }>(
  escrito: string,
  activo: boolean,
  buscar: (texto: string) => Promise<HallazgoEquipo<P>>,
  refresco?: unknown,
) {
  const texto = escrito.trim();
  const [r, setR] = useState<Resultado<P> | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const busca = activo && texto.length >= LETRAS_PARA_BUSCAR;
  useEffect(() => {
    if (!busca) return;
    let vivo = true;
    const espera = setTimeout(() => {
      buscar(texto).then(
        (x) => {
          if (vivo) setR({ texto, personas: x.personas, hayMas: x.hayMas, fallo: null });
        },
        (x: unknown) => {
          console.warn('equipo: no se pudo buscar', x);
          if (!vivo) return;
          const fallo = x instanceof ErrorApi && x.estado === 429 ? 'espera' : 'red';
          // Si ya había un resultado de este mismo texto, se queda a la vista.
          setR((a) =>
            a?.texto === texto ? { ...a, fallo } : { texto, personas: [], hayMas: false, fallo },
          );
        },
      );
    }, MS_ANTES_DE_BUSCAR);
    return () => {
      vivo = false;
      clearTimeout(espera);
    };
  }, [busca, texto, buscar, refresco, vuelta]);
  const mio = busca && r?.texto === texto ? r : null;
  const reintentar = useCallback(() => {
    setR(null);
    setVuelta((v) => v + 1);
  }, []);
  return {
    personas: mio?.personas ?? [],
    hayMas: Boolean(mio?.hayMas),
    /** Todavía no alcanza para buscar en todo el equipo. */
    faltanLetras: activo && texto.length > 0 && texto.length < LETRAS_PARA_BUSCAR,
    buscando: busca && !mio,
    fallo: mio?.fallo ?? null,
    reintentar,
  };
}
