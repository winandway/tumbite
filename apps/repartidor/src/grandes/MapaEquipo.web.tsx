import { useEffect, useRef } from 'react';
import type L from 'leaflet';
import { MapaGoogleBajoDemanda } from '@tumbite/compartido/src/mapaWebGoogle';
import { useSesion } from '@tumbite/movil';
import { crearMapa, punto } from '../piezas/mapaWeb';
import { LLAVE_MAPA_WEB, MAP_ID_MAPA_WEB, proveedorMapaWeb } from '../flex/mapaGoogleWeb';

export type PuntoEquipo = { id: string; nombre: string; lat: number; lng: number };

type Props = { puntos: PuntoEquipo[]; alElegir: (id: string) => void };

/** Verde de «conectado», el mismo de la lista. */
const VERDE = '#0F7B3F';

/**
 * C-EQUIPO-CONTACTAR en la versión web: con la llave del navegador, el mapa de Google bajo demanda
 * (C-MAPA-GOOGLE-WEB); sin llave, Leaflet. Un punto verde por cada persona conectada y libre.
 */
export function MapaEquipo(props: Props) {
  return proveedorMapaWeb(['google']) === 'google' ? (
    <MapaEquipoGoogle {...props} />
  ) : (
    <MapaEquipoLeaflet {...props} />
  );
}

function MapaEquipoGoogle({ puntos, alElegir }: Props) {
  const { idioma } = useSesion();
  const primero = puntos[0];
  if (!primero) return null;
  return (
    <MapaGoogleBajoDemanda
      llave={LLAVE_MAPA_WEB}
      mapId={MAP_ID_MAPA_WEB}
      idioma={idioma}
      centro={primero}
      zoom={13}
      etiqueta="map"
      puntos={puntos.map((p) => ({
        id: p.id,
        lat: p.lat,
        lng: p.lng,
        color: VERDE,
        radio: 9,
        etiqueta: p.nombre,
        alTocar: () => alElegir(p.id),
      }))}
    />
  );
}

function MapaEquipoLeaflet({ puntos, alElegir }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capas = useRef<L.Layer[]>([]);
  const primero = puntos[0];

  useEffect(() => {
    if (!caja.current || mapa.current || !primero) return;
    mapa.current = crearMapa(caja.current, primero, 13);
    return () => {
      mapa.current?.remove();
      mapa.current = null;
    };
    // Se crea una sola vez; los puntos se actualizan abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(primero)]);

  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    for (const c of capas.current) c.remove();
    capas.current = puntos.map((p) => {
      const c = punto(p, VERDE, 9, p.nombre);
      c.on('click', () => alElegir(p.id));
      c.addTo(m);
      return c;
    });
    if (puntos.length > 1)
      m.fitBounds(
        puntos.map((p) => [p.lat, p.lng] as [number, number]),
        { padding: [30, 30], maxZoom: 15 },
      );
  }, [puntos, alElegir]);

  if (!primero) return null;
  return <div ref={caja} style={{ height: 240, borderRadius: 14, overflow: 'hidden' }} />;
}
