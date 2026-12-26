import { useEffect, useState } from 'react';
import type { PendienteItem } from './armazon/menus';
import { pedir } from './api';

/**
 * C-CASOS-SOPORTE-ALARMA: el número de «Casos» en el menú del superadmin (los abiertos) y su punto en
 * rojo cuando alguno lleva 24 horas sin moverse. Los dos números los cuenta el servidor (`resumen`,
 * todos los del alcance de quien mira, no solo los de la lista): una lectura al entrar, cada dos
 * minutos con la pestaña a la vista y enseguida cuando se mueve un caso.
 */
export const EVENTO_CASOS = 'divoox:casos';
export const avisarCambioDeCasos = () => window.dispatchEvent(new Event(EVENTO_CASOS));
const CADA_MS = 120_000;

export function useCasosPendientes(activo: boolean): ({ clave: string } & PendienteItem)[] {
  const [resumen, setResumen] = useState({ abiertos: 0, alarma: 0 });
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    const leer = () => {
      if (document.visibilityState === 'hidden') return;
      pedir<{ resumen?: { abiertos: number; alarma: number } }>(
        'GET',
        '/datos/admin/casos-soporte?estado=abiertos',
      )
        .then((r) => {
          if (vivo && r.resumen) setResumen(r.resumen);
        })
        .catch((e: unknown) => console.warn('casos: no se pudo contar', e));
    };
    leer();
    const reloj = window.setInterval(leer, CADA_MS);
    window.addEventListener(EVENTO_CASOS, leer);
    return () => {
      vivo = false;
      window.clearInterval(reloj);
      window.removeEventListener(EVENTO_CASOS, leer);
    };
  }, [activo]);
  if (!activo || resumen.abiertos === 0) return [];
  const { abiertos, alarma: urgentes } = resumen;
  return [{ clave: 'cases', cantidad: abiertos, tono: urgentes ? 'urgente' : 'trabajo', urgentes }];
}
