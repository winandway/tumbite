import { useEffect, useState } from 'react';
import type { CotizacionViaje, ServicioCerca } from '@tumbite/compartido';

/** Un precio guardado sirve este rato para no pedirlo dos veces al ir y volver entre Moto y Carro. */
export const MS_PRECIO_GUARDADO = 4 * 60_000;
const guardados = new Map<string, { cotizacion: CotizacionViaje | null; en: number }>();
const llave = (s: ServicioCerca, trayecto: string) => `${s}|${trayecto}`;

/** Deja a mano el precio real de este trayecto (null: ese servicio no lo puede hacer). */
export function guardarPrecio(
  s: ServicioCerca,
  trayecto: string,
  cotizacion: CotizacionViaje | null,
  ahora = Date.now(),
): void {
  for (const [k, g] of guardados) if (ahora - g.en > MS_PRECIO_GUARDADO) guardados.delete(k);
  guardados.set(llave(s, trayecto), { cotizacion, en: ahora });
}
export function precioGuardado(s: ServicioCerca, trayecto: string, ahora = Date.now()) {
  const g = guardados.get(llave(s, trayecto));
  return g && ahora - g.en <= MS_PRECIO_GUARDADO ? g : null;
}

/**
 * C-CERCA-ANTES-DE-PEDIR: el precio del OTRO servicio para el mismo trayecto, de la misma cotización de
 * siempre (`/datos/viajes/cotizar`, que reutiliza la ruta ya medida). Se pide una vez, después del
 * precio del servicio elegido. Si ese servicio no lo puede hacer, devuelve «no» y su fila no sale.
 */
export function useOtroPrecio(p: {
  activo: boolean;
  servicio: ServicioCerca;
  trayecto: string;
  cotizar: () => Promise<CotizacionViaje>;
}): CotizacionViaje | 'no' | null {
  const { activo, servicio, trayecto, cotizar } = p;
  const [, setVuelta] = useState(0);
  useEffect(() => {
    if (!activo || precioGuardado(servicio, trayecto)) return;
    let vivo = true;
    void cotizar()
      .then((c) => guardarPrecio(servicio, trayecto, c))
      .catch((e: unknown) => {
        console.warn('cerca: sin precio del otro servicio', e);
        guardarPrecio(servicio, trayecto, null);
      })
      .finally(() => vivo && setVuelta((n) => n + 1));
    return () => {
      vivo = false;
    };
    // `cotizar` cambia en cada vuelta: lo que manda es el trayecto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo, servicio, trayecto]);
  const g = precioGuardado(servicio, trayecto);
  return g ? (g.cotizacion ?? 'no') : null;
}
