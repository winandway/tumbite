import { useEffect, useRef, useState } from 'react';
import { decodificarRuta } from '@tumbite/compartido';
import { type Punto, debePedirLinea } from './rutaPasajero';

type Api = { pedir: <T>(metodo: 'GET', ruta: string) => Promise<T> };
type Etapa = 'recogida' | 'destino';

/**
 * C-MAPA-DEL-PASAJERO: la línea por las calles del tramo en marcha. El viaje trae solo una marca
 * (`rutaMarca`); la línea se pide aparte y solo cuando esa marca cambia (no cada 4 segundos). Sin
 * marca, sin línea. Mientras llega la línea nueva de la MISMA etapa se sigue viendo la anterior (sin
 * parpadeo); la de otra etapa nunca se muestra. Si la consulta falla, se queda con lo que tenía y lo
 * vuelve a intentar con la marca siguiente: nunca se inventa una recta.
 */
export function useLineaDelViaje(
  api: Api,
  viajeId: string,
  marca: number | null | undefined,
  etapa: Etapa | null,
): readonly Punto[] | null {
  const [linea, setLinea] = useState<{ etapa: Etapa | null; puntos: Punto[] } | null>(null);
  const pedida = useRef<number | null>(null);
  useEffect(() => {
    if (marca == null) {
      pedida.current = null;
      return;
    }
    if (!debePedirLinea(marca, pedida.current)) return;
    pedida.current = marca;
    let vivo = true;
    api
      .pedir<{ etapa: Etapa | null; puntos: string | null }>(
        'GET',
        `/datos/viajes/${viajeId}/ruta-mapa`,
      )
      .then((r) => {
        if (!vivo) return;
        const puntos = decodificarRuta(r.puntos);
        setLinea(puntos.length > 1 ? { etapa: r.etapa, puntos } : null);
      })
      .catch((e: unknown) => {
        console.warn('viaje: no se pudo traer la línea del mapa', e);
      });
    return () => {
      vivo = false;
    };
  }, [api, viajeId, marca]);
  return lineaVigente(marca, etapa, linea);
}

/** La línea que se muestra: solo con marca vigente y solo la de la etapa en marcha. */
export function lineaVigente(
  marca: number | null | undefined,
  etapa: Etapa | null,
  linea: { etapa: Etapa | null; puntos: Punto[] } | null,
): readonly Punto[] | null {
  return marca != null && etapa != null && linea?.etapa === etapa ? linea.puntos : null;
}
