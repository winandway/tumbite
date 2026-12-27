import { useEffect, useState } from 'react';
import { almacenTelefono } from './almacen';

/** El país guardado en el teléfono para saber a qué número de emergencias llamar sin internet. */
export const LLAVE_PAIS_EMERGENCIA = 'divoox.emergencia.pais.v1';

/**
 * C-EMERGENCIA-LLAMA-PRIMERO: el país de la zona de la cuenta, o el último que se supo. Se guarda cada
 * vez que el servidor lo dice; abrir la app sin señal lo recuerda. Si nunca se supo, null (y
 * `numeroEmergencia` da el 911).
 */
export function usePaisEmergencia(pais: string | null): string | null {
  const [guardado, setGuardado] = useState<string | null>(null);
  useEffect(() => {
    if (pais) {
      void Promise.resolve(almacenTelefono.guardar(LLAVE_PAIS_EMERGENCIA, pais)).catch(
        (x: unknown) => console.warn('emergencia: no se guardó el país', x),
      );
      return;
    }
    void Promise.resolve(almacenTelefono.leer(LLAVE_PAIS_EMERGENCIA)).then(
      (v) => setGuardado(v ?? null),
      (x: unknown) => console.warn('emergencia: no se leyó el país', x),
    );
  }, [pais]);
  return pais ?? guardado;
}
