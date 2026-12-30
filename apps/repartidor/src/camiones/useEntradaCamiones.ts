import { useEffect, useRef, useState } from 'react';
import type { Api } from '@tumbite/compartido';
import { camionesEnEstaCompilacion } from './enEstaCompilacion';
import {
  type EntradaCamiones,
  type RespuestaCargas,
  type RespuestaFicha,
  entradaDe,
} from './logica';

const FRESCO_MS = 60_000;

/**
 * C-CAMIONES-CLASIFICADOS: ¿sale «Camiones» en el inicio y en Cuenta? Pregunta al llegar a una de las
 * dos, como mucho una vez por minuto (al volver de Camiones, siempre). Sin camión registrado se queda
 * en la primera consulta. Si falla la red, se conserva lo último sabido. En el paquete sin Camiones
 * (C-CAMIONES-FUERA-DE-TIENDA) no hay entrada ni se pregunta.
 */
export function useEntradaCamiones(api: Api, vista: string): EntradaCamiones | null {
  const [entrada, setEntrada] = useState<EntradaCamiones | null>(null);
  const leidaEn = useRef(0);
  useEffect(() => {
    if (!camionesEnEstaCompilacion()) return;
    if (vista === 'camiones') leidaEn.current = 0;
    if (vista !== 'inicio' && vista !== 'cuenta') return;
    if (Date.now() - leidaEn.current < FRESCO_MS) return;
    leidaEn.current = Date.now();
    let vivo = true;
    void (async () => {
      try {
        const ficha = await api.pedir<RespuestaFicha>('GET', '/datos/conductor/camiones/ficha');
        const cargas =
          ficha.abierto && ficha.camiones.some((c) => c.estado === 'aprobado' && c.visible)
            ? await api.pedir<RespuestaCargas>('GET', '/datos/conductor/camiones/cargas')
            : null;
        if (vivo) setEntrada(entradaDe(ficha, cargas));
        else leidaEn.current = 0;
      } catch (e) {
        leidaEn.current = 0;
        console.warn('camiones: no se pudo leer la entrada', e);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [api, vista]);
  return entrada;
}
