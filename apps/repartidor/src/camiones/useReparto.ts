import { useEffect, useState } from 'react';
import type { Api } from '@tumbite/compartido';
import type { Reparto } from './logica';

const ESPERA_MS = 400;

/**
 * C-CAMIONES-CLASIFICADOS: la ganancia mientras escribe el precio. La calcula el servidor (la comisión
 * de la zona vive allá), con una espera corta entre teclas; una respuesta vieja nunca pisa a la nueva.
 */
export function useReparto(api: Api, cargaId: string, precio: number | null): Reparto | null {
  const [leido, setLeido] = useState<Reparto | null>(null);
  useEffect(() => {
    if (!precio) return;
    let vivo = true;
    const reloj = setTimeout(() => {
      api
        .pedir<Reparto>(
          'GET',
          `/datos/conductor/camiones/cargas/${encodeURIComponent(cargaId)}/reparto?precio=${precio}`,
        )
        .then((r) => {
          if (vivo) setLeido({ precio: r.precio, comision: r.comision, ganancia: r.ganancia });
        })
        .catch((e: unknown) => console.warn('camiones: no se pudo calcular la ganancia', e));
    }, ESPERA_MS);
    return () => {
      vivo = false;
      clearTimeout(reloj);
    };
  }, [api, cargaId, precio]);
  // Solo vale para el precio que está escrito ahora.
  return leido && leido.precio === precio ? leido : null;
}
