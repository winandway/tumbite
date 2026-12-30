import { useEffect, useState } from 'react';
import { ubicacionGuardada } from '../puntoGuardado';
import { type Punto, lecturaSiHayPermiso } from '../ubicacion';

/**
 * Dónde está la persona, para preguntar qué servicios hay ahí: su ubicación SOLO si ya dio el permiso
 * (nunca abre la pregunta) o la última que guardó el teléfono. `listo` avisa que ya se miró.
 */
export function usePuntoConocido(): { punto: Punto | null; listo: boolean } {
  const [estado, setEstado] = useState<{ punto: Punto | null; listo: boolean }>({
    punto: null,
    listo: false,
  });
  useEffect(() => {
    let vivo = true;
    void (async () => {
      const l = await lecturaSiHayPermiso();
      const punto = l ? { lat: l.lat, lng: l.lng } : await ubicacionGuardada();
      if (vivo) setEstado({ punto, listo: true });
    })();
    return () => {
      vivo = false;
    };
  }, []);
  return estado;
}
