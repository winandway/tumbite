import { useEffect, useRef, useState } from 'react';
import {
  type DatosMapaEnMarco,
  type MensajeAlMarco,
  type MensajeDelMarco,
  RUTA_MARCO_MAPA,
  mensajeDeConfianza,
} from '@tumbite/compartido/src/marcoMapa';

/** Lo que ocupa debajo del mapa el ajuste de día y noche (C-MAPA-DIA-NOCHE). */
const ALTO_DEL_AJUSTE = 64;

/**
 * C-MAPA-EN-MARCO: el mapa de Google de una página del sitio, metido en un marco con dirección fija.
 * Es la única forma permitida de poner un mapa de Google en una página que se abre con un código
 * secreto: la página nunca carga Google; se lo pide al marco por mensajes.
 */
export function MapaEnMarco({
  alMoverCentro,
  ...datos
}: Omit<DatosMapaEnMarco, 'mueveCentro'> & {
  alMoverCentro?: (p: { lat: number; lng: number }) => void;
}) {
  const marco = useRef<HTMLIFrameElement>(null);
  // Cada vez que el marco avisa que está listo (también si se recarga) se le manda todo otra vez.
  const [listo, setListo] = useState(0);
  const alMover = useRef(alMoverCentro);
  useEffect(() => {
    alMover.current = alMoverCentro;
  }, [alMoverCentro]);

  useEffect(() => {
    const oir = (e: MessageEvent) => {
      if (!mensajeDeConfianza(e, window.location.origin, marco.current?.contentWindow)) return;
      const m = e.data as Partial<MensajeDelMarco> | null;
      if (m?.divooxMapa === 'listo') setListo((n) => n + 1);
      if (m?.divooxMapa === 'centro' && m.punto) alMover.current?.(m.punto);
    };
    window.addEventListener('message', oir);
    return () => window.removeEventListener('message', oir);
  }, []);

  const carga = JSON.stringify({ ...datos, mueveCentro: Boolean(alMoverCentro) });
  useEffect(() => {
    if (!listo) return;
    const m: MensajeAlMarco = {
      divooxMapa: 'pintar',
      datos: JSON.parse(carga) as DatosMapaEnMarco,
    };
    marco.current?.contentWindow?.postMessage(m, window.location.origin);
  }, [listo, carga]);

  return (
    <iframe
      ref={marco}
      src={RUTA_MARCO_MAPA}
      title={datos.etiqueta}
      data-testid="mapa-en-marco"
      style={{
        display: 'block',
        width: '100%',
        height: datos.alto + (datos.conAjuste ? ALTO_DEL_AJUSTE : 0),
        border: 0,
      }}
    />
  );
}
