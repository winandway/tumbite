import { useEffect, useState } from 'react';
import { useRespuestaUnica } from '@tumbite/movil';
import type { Idioma } from '@tumbite/compartido';
import { reanudarOferta, useAlarmaOferta } from '../sonidoOferta';

/**
 * C-BOTON-RESPONDE y C-OFERTA-NO-SE-QUEDA-MUDA: Aceptar y Rechazar de la hoja, igual en viajes y en comida.
 * El toque calla la oferta en el acto. Si el envío falla o no contesta nadie y la hoja sigue ahí, la oferta
 * sigue viva: vuelve a sonar. Con el envío de camino, nunca.
 */
export function useRespuestaOferta(p: {
  id: string;
  venceEn: number;
  idioma: Idioma;
  alAceptar: () => unknown;
  /** `false` = no salió. */
  alRechazar: () => unknown;
  /** Tocó Aceptar y no hubo respuesta. */
  sinRespuesta: boolean;
}) {
  const callar = useAlarmaOferta(p.id, p.venceEn, p.idioma);
  const { enCurso, correr } = useRespuestaUnica<'aceptar' | 'rechazar'>();
  const [tocoEn, setTocoEn] = useState<number | null>(null);
  // Un Rechazar que sí salió manda sobre el Aceptar que antes se quedó sin respuesta.
  const [rechazo, setRechazo] = useState<'no' | 'salio' | 'fallo'>('no');
  const fallo = enCurso === null && (rechazo === 'fallo' || (rechazo === 'no' && p.sinRespuesta));
  useEffect(() => {
    if (fallo) reanudarOferta(p.id);
  }, [fallo, p.id]);
  return {
    enCurso,
    tocoEn,
    aceptar: () => {
      callar('aceptada');
      if (!enCurso) {
        setTocoEn(Date.now());
        setRechazo('no');
      }
      void correr('aceptar', p.alAceptar);
    },
    rechazar: () => {
      callar('rechazada');
      void correr('rechazar', async () => {
        setRechazo('salio');
        if ((await p.alRechazar()) === false) setRechazo('fallo');
      });
    },
  };
}
