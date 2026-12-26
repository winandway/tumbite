import { type RefObject, useEffect, useRef, useState } from 'react';
import type { Api } from '@tumbite/compartido';
import type { FaltaServidor } from '../piezas/queTeFaltaLogica';
import {
  type VehiculoConDocs,
  type VehiculoDeFotos,
  pasoFotosSolas,
  vehiculoParaFotos,
} from './vehiculoSinFotoLogica';

/**
 * C-VEHICULO-SIN-FOTOS (26 dic 2026) — todos los países. Una sola vez por apertura de la app: si su
 * vehículo quedó guardado sin la foto del frente, abre sus fotos. Si algo más importante está en
 * pantalla (`interrumpido`), en esta apertura ya no; si hay una hoja encima, espera a que se cierre.
 */
export function useFotosSolas({
  api,
  vistasRef,
  interrumpido,
  hojaEncima,
  cargado,
  faltas,
  abrir,
}: {
  api: Api;
  /** `true` = en esta apertura ya se abrieron (o ya no toca). Lo pone también el toque de un aviso. */
  vistasRef: RefObject<boolean>;
  interrumpido: boolean;
  hojaEncima: boolean;
  cargado: boolean;
  faltas: readonly FaltaServidor[] | null;
  abrir: (v: VehiculoDeFotos) => void;
}) {
  const [v, setV] = useState<VehiculoDeFotos | null>(null);
  const mirando = useRef(false);
  const abrirRef = useRef(abrir);
  useEffect(() => {
    abrirRef.current = abrir;
  });

  useEffect(() => {
    if (vistasRef.current) return;
    const paso = pasoFotosSolas({ interrumpido, cargado, faltas });
    if (paso === 'descartar') vistasRef.current = true;
    if (paso !== 'mirar' || mirando.current) return;
    mirando.current = true;
    api
      .pedir<{ vehiculos: VehiculoConDocs[] }>('GET', '/datos/conductor/vehiculos')
      .then((r) => {
        const suyo = vehiculoParaFotos(r.vehiculos);
        if (suyo) setV(suyo);
        else vistasRef.current = true;
      })
      .catch((x: unknown) => {
        // Sin señal: se vuelve a mirar cuando el inicio vuelva a leer qué le falta.
        mirando.current = false;
        console.warn('fotos del vehículo: no se pudo mirar', x);
      });
  }, [api, vistasRef, interrumpido, cargado, faltas]);

  useEffect(() => {
    if (vistasRef.current || !v || interrumpido || hojaEncima) return;
    vistasRef.current = true;
    abrirRef.current(v);
  }, [v, vistasRef, interrumpido, hojaEncima]);
}
