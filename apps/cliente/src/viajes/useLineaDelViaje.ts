import { useEffect, useRef, useState } from 'react';
import { decodificarRuta } from '@tumbite/compartido';
import { type Punto, debePedirLinea } from './rutaPasajero';

type Api = { pedir: <T>(metodo: 'GET', ruta: string) => Promise<T> };

/**
 * C-MAPA-DEL-PASAJERO: la línea por las calles del tramo en marcha. El viaje trae solo una marca
 * (`rutaMarca`); la línea se pide aparte y solo cuando esa marca cambia (no cada 4 segundos). Sin
 * marca, sin línea. Si la consulta falla, se queda sin línea y lo vuelve a intentar con la marca
 * siguiente: nunca se inventa una recta.
 */
export function useLineaDelViaje(
  api: Api,
  viajeId: string,
  marca: number | null | undefined,
): readonly Punto[] | null {
  const [linea, setLinea] = useState<{ marca: number; puntos: Punto[] } | null>(null);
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
      .pedir<{ puntos: string | null; marca: number | null }>(
        'GET',
        `/datos/viajes/${viajeId}/ruta-mapa`,
      )
      .then((r) => {
        if (!vivo) return;
        const puntos = decodificarRuta(r.puntos);
        setLinea(puntos.length > 1 ? { marca, puntos } : null);
      })
      .catch((e: unknown) => {
        console.warn('viaje: no se pudo traer la línea del mapa', e);
        if (vivo) setLinea(null);
      });
    return () => {
      vivo = false;
    };
  }, [api, viajeId, marca]);
  // Solo la línea de la marca vigente: la de un tramo anterior no se muestra mientras llega la nueva.
  return marca != null && linea?.marca === marca ? linea.puntos : null;
}
