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
/** Antes de abrir el mapa, el marco solo lleva el botón «Ver en el mapa». */
const ALTO_DEL_BOTON = 56;

/** El alto que pide el marco, dentro de lo razonable (nunca más que el mapa con su ajuste). */
export function altoDelMarco(pedido: number, tope: number): number {
  if (!Number.isFinite(pedido)) return tope;
  return Math.min(tope, Math.max(ALTO_DEL_BOTON, Math.ceil(pedido)));
}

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
  const tope = datos.alto + (datos.conAjuste ? ALTO_DEL_AJUSTE : 0);
  // Sin huecos en blanco: el marco mide lo que mide su contenido (el botón, y luego el mapa).
  const [alto, setAlto] = useState(datos.abierto ? tope : ALTO_DEL_BOTON);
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
      if (m?.divooxMapa === 'alto' && typeof m.alto === 'number')
        setAlto(altoDelMarco(m.alto, tope));
    };
    window.addEventListener('message', oir);
    return () => window.removeEventListener('message', oir);
  }, [tope]);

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
        height: alto,
        border: 0,
      }}
    />
  );
}
