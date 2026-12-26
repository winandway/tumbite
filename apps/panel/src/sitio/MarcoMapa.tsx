import { useEffect, useRef, useState } from 'react';
import { MapaGoogleBajoDemanda, elegirMapaWeb } from '@tumbite/compartido/src/mapaWebGoogle';
import {
  type DatosMapaEnMarco,
  type MensajeAlMarco,
  type MensajeDelMarco,
  mensajeDeConfianza,
} from '@tumbite/compartido/src/marcoMapa';

/**
 * C-MAPA-EN-MARCO: lo que corre DENTRO del marco (`/map-frame`). Esta página no tiene código en su
 * dirección, así que lo que Google lee de ella no dice nada de nadie. Solo pinta lo que le manda su
 * página (mismo sitio, la ventana que la enmarca) y le avisa cuando la persona mueve el mapa. Abierta
 * sola, fuera de un marco, no muestra nada.
 */
export function MarcoMapa() {
  const [datos, setDatos] = useState<DatosMapaEnMarco | null>(null);
  const llave = (import.meta.env.VITE_GOOGLE_MAPS_WEB_KEY as string | undefined) ?? '';
  const mapId = (import.meta.env.VITE_GOOGLE_MAPS_WEB_MAP_ID as string | undefined) ?? '';
  const enMarco = window.parent !== window;

  useEffect(() => {
    if (!enMarco) return;
    const oir = (e: MessageEvent) => {
      if (!mensajeDeConfianza(e, window.location.origin, window.parent)) return;
      const m = e.data as Partial<MensajeAlMarco> | null;
      if (m?.divooxMapa === 'pintar' && m.datos) setDatos(m.datos);
    };
    window.addEventListener('message', oir);
    const listo: MensajeDelMarco = { divooxMapa: 'listo' };
    window.parent.postMessage(listo, window.location.origin);
    return () => window.removeEventListener('message', oir);
  }, [enMarco]);

  // El marco le dice a su página cuánto mide por dentro: antes de abrir el mapa es solo el botón.
  const caja = useRef<HTMLDivElement>(null);
  const hayMapa = enMarco && datos != null && elegirMapaWeb({ llave }) === 'google';
  useEffect(() => {
    const c = caja.current;
    if (!hayMapa || !c || typeof ResizeObserver === 'undefined') return;
    const avisar = () => {
      const m: MensajeDelMarco = {
        divooxMapa: 'alto',
        alto: Math.ceil(c.getBoundingClientRect().height),
      };
      window.parent.postMessage(m, window.location.origin);
    };
    const ojo = new ResizeObserver(avisar);
    ojo.observe(c);
    avisar();
    return () => ojo.disconnect();
  }, [hayMapa]);

  if (!hayMapa || !datos) return null;
  const avisarCentro = (punto: { lat: number; lng: number }) => {
    const m: MensajeDelMarco = { divooxMapa: 'centro', punto };
    window.parent.postMessage(m, window.location.origin);
  };
  return (
    <div ref={caja}>
      <MapaGoogleBajoDemanda
        llave={llave}
        mapId={mapId}
        idioma={datos.idioma}
        centro={datos.centro}
        zoom={datos.zoom}
        alto={datos.alto}
        etiqueta={datos.etiqueta}
        abierto={datos.abierto}
        deslizar={datos.deslizar}
        conAjuste={datos.conAjuste}
        puntos={datos.puntos}
        lineas={datos.lineas ?? []}
        alMoverCentro={datos.mueveCentro ? avisarCentro : undefined}
      />
    </div>
  );
}
