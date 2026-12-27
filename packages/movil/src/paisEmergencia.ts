import { useEffect, useState } from 'react';
import { almacenTelefono } from './almacen';

/** El país guardado en el teléfono para saber a qué número de emergencias llamar sin internet. */
export const llavePaisEmergencia = (cuenta: string) => `divoox.emergencia.pais.v1.${cuenta}`;

/**
 * C-EMERGENCIA-LLAMA-PRIMERO: el país de la zona de la cuenta, o el último que se supo. Se guarda cada
 * vez que el servidor lo dice; abrir la app sin señal lo recuerda. Si nunca se supo, null (y
 * `numeroEmergencia` da el 911). Va por cuenta: quien entra con otra no hereda el país de la anterior.
 */
export function usePaisEmergencia(
  cuenta: string | null | undefined,
  pais: string | null,
): string | null {
  const [guardado, setGuardado] = useState<{ cuenta: string; pais: string | null } | null>(null);
  useEffect(() => {
    if (!cuenta) return;
    if (pais) {
      void Promise.resolve(almacenTelefono.guardar(llavePaisEmergencia(cuenta), pais)).catch(
        (x: unknown) => console.warn('emergencia: no se guardó el país', x),
      );
      return;
    }
    void Promise.resolve(almacenTelefono.leer(llavePaisEmergencia(cuenta))).then(
      (v) => setGuardado({ cuenta, pais: v ?? null }),
      (x: unknown) => console.warn('emergencia: no se leyó el país', x),
    );
  }, [cuenta, pais]);
  return pais ?? (guardado && guardado.cuenta === cuenta ? guardado.pais : null);
}
