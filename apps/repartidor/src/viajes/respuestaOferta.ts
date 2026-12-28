import { useEffect, useState } from 'react';
import { useRespuestaUnica } from '@tumbite/movil';
import type { Idioma } from '@tumbite/compartido';
import { reanudarOferta, useAlarmaOferta } from '../sonidoOferta';
import { VUELVE_A_SONAR_MS, topeDelEnvio } from './envioConTope';

/**
 * C-BOTON-RESPONDE y C-OFERTA-NO-SE-QUEDA-MUDA: Aceptar y Rechazar de la hoja, igual en viajes y en comida.
 * El toque calla la oferta en el acto. Si el envío falla o no contesta nadie y la hoja sigue ahí, la oferta
 * sigue viva: vuelve a sonar. También si el Aceptar tarda (C-ACEPTAR-NO-SE-CUELGA), hasta que se confirma.
 */
export function useRespuestaOferta(p: {
  id: string;
  venceEn: number;
  idioma: Idioma;
  /** Reciben cuánto pueden esperar la respuesta. */
  alAceptar: (topeMs: number) => unknown;
  /** `false` = no salió. */
  alRechazar: (topeMs: number) => unknown;
  /** Tocó Aceptar y no hubo respuesta. */
  sinRespuesta: boolean;
  /** El servidor ya dijo que es suya. */
  confirmada: boolean;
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
  const esperando = enCurso === 'aceptar' && !p.confirmada;
  useEffect(() => {
    if (!esperando) return;
    const reloj = setTimeout(() => reanudarOferta(p.id), VUELVE_A_SONAR_MS);
    return () => clearTimeout(reloj);
  }, [esperando, p.id]);
  useEffect(() => {
    if (p.confirmada) callar('confirmada');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.confirmada]);
  return {
    enCurso,
    tocoEn,
    aceptar: () => {
      // Con un envío de camino, otro toque no manda nada: tampoco calla lo que ya volvió a sonar.
      if (enCurso) return;
      callar('aceptada');
      setTocoEn(Date.now());
      setRechazo('no');
      void correr('aceptar', () => p.alAceptar(topeDelEnvio(p.venceEn)));
    },
    rechazar: () => {
      if (enCurso) return;
      callar('rechazada');
      void correr('rechazar', async () => {
        setRechazo('salio');
        if ((await p.alRechazar(topeDelEnvio(p.venceEn))) === false) setRechazo('fallo');
      });
    },
  };
}
