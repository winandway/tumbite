import { useState } from 'react';

/**
 * C-BOTON-RESPONDE (24 dic 2026, Richard: los botones de aceptar y confirmar «se sienten lentos y
 * duros»). Entre el toque y la respuesta del servidor pasaban una o más vueltas de red sin que nada
 * cambiara en la pantalla, y el botón seguía vivo: invitaba a tocar otra vez y mandaba la orden dos
 * veces. Con esta pieza, el mismo toque:
 *  - marca la acción como «en curso» en ese cuadro (el botón muestra su círculo de espera), y
 *  - cierra la puerta a un segundo toque hasta que la primera orden termina, bien o mal.
 * La guarda es una referencia, no el estado: dos toques en el mismo cuadro ven el estado viejo.
 */
export function crearRespuestaUnica<N extends string>(avisar: (enCurso: N | null) => void) {
  let ocupada = false;
  return async (nombre: N, accion: () => unknown): Promise<boolean> => {
    if (ocupada) return false;
    ocupada = true;
    avisar(nombre);
    try {
      await accion();
    } finally {
      ocupada = false;
      avisar(null);
    }
    return true;
  };
}

export function useRespuestaUnica<N extends string>() {
  const [enCurso, setEnCurso] = useState<N | null>(null);
  // Si la hoja ya se cerró cuando llega la respuesta, React descarta el aviso: no hace falta guarda.
  const [correr] = useState(() => crearRespuestaUnica<N>(setEnCurso));
  return { enCurso, correr };
}
