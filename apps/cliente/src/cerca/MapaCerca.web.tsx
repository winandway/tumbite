import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { View } from 'react-native';
import { LADO_MARCA_CERCA, urlMarcaCerca } from '@tumbite/compartido';
import { MapaGoogleBajoDemanda } from '@tumbite/compartido/src/mapaWebGoogle';
import { useSesion } from '@tumbite/movil';
import { LLAVE_MAPA_WEB, MAP_ID_MAPA_WEB, proveedorMapaWeb } from '../mapaGoogleWeb';
import { crearMapa } from '../mapaWeb';
import { type PropsMapaCerca, claveDeMarcas, marcasDelMapa } from './mapaCercaTipos';

/**
 * C-CERCA-ANTES-DE-PEDIR en la versión web. Con la llave de Google, el mapa se abre al tocar «Ver en el
 * mapa» (C-MAPA-GOOGLE-WEB: mirar no gasta cargas de mapa) y la píldora va encima del botón; sin llave,
 * el mapa abierto de siempre.
 */
export function MapaCerca(props: PropsMapaCerca) {
  return proveedorMapaWeb(['gps']) === 'google' ? (
    <MapaCercaGoogle {...props} />
  ) : (
    <MapaCercaLeaflet {...props} />
  );
}

function MapaCercaGoogle({
  yo,
  destino,
  motos,
  carros,
  alto,
  etiqueta,
  pastilla,
  aSangre,
}: PropsMapaCerca) {
  const { idioma } = useSesion();
  return (
    <View
      testID="mapa-cerca"
      style={{ gap: 10, paddingHorizontal: aSangre ? 16 : 0, paddingTop: aSangre ? 14 : 0 }}
    >
      {pastilla ? <View style={{ alignItems: 'center' }}>{pastilla}</View> : null}
      <MapaGoogleBajoDemanda
        llave={LLAVE_MAPA_WEB}
        mapId={MAP_ID_MAPA_WEB}
        idioma={idioma}
        centro={yo}
        alto={alto}
        etiqueta={etiqueta}
        puntos={marcasDelMapa({ yo, destino, motos, carros }).map((m) => ({
          id: m.id,
          lat: m.lat,
          lng: m.lng,
          color: '#101010',
          imagen: { url: urlMarcaCerca(m.marca), lado: LADO_MARCA_CERCA },
        }))}
        lineas={destino ? [{ id: 'ruta', puntos: [yo, destino], color: '#101010' }] : []}
      />
    </View>
  );
}

function MapaCercaLeaflet({
  yo,
  destino,
  motos,
  carros,
  alto,
  etiqueta,
  pastilla,
  aSangre,
}: PropsMapaCerca) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capas = useRef<L.Layer[]>([]);
  const marcas = marcasDelMapa({ yo, destino, motos, carros });
  const clave = `${claveDeMarcas(marcas)}|${pastilla ? 1 : 0}`;
  useEffect(() => {
    if (!caja.current || mapa.current) return;
    const m = crearMapa(caja.current, yo);
    // Vista previa: no se arrastra ni le roba el dedo a la pantalla.
    m.dragging.disable();
    m.scrollWheelZoom.disable();
    m.doubleClickZoom.disable();
    m.touchZoom.disable();
    m.keyboard.disable();
    m.zoomControl.remove();
    // Encuadre más justo: medio nivel de acercamiento cuenta en un mapa tan bajito.
    m.options.zoomSnap = 0.5;
    mapa.current = m;
    return () => {
      m.remove();
      mapa.current = null;
    };
    // Se crea una sola vez; los puntos se actualizan abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    for (const c of capas.current) c.remove();
    const nuevas: L.Layer[] = marcas.map((x) =>
      L.marker([x.lat, x.lng], {
        icon: L.icon({
          iconUrl: urlMarcaCerca(x.marca),
          iconSize: [LADO_MARCA_CERCA, LADO_MARCA_CERCA],
          iconAnchor: [LADO_MARCA_CERCA / 2, LADO_MARCA_CERCA / 2],
        }),
        interactive: false,
        keyboard: false,
        zIndexOffset: x.marca === 'yo' || x.marca === 'destino' ? 1000 : 0,
      }),
    );
    if (destino)
      nuevas.push(
        L.polyline(
          [
            [yo.lat, yo.lng],
            [destino.lat, destino.lng],
          ],
          { color: '#101010', weight: 3, dashArray: '6 6' },
        ),
      );
    for (const c of nuevas) c.addTo(m);
    capas.current = nuevas;
    if (marcas.length > 1)
      m.fitBounds(
        marcas.map((x) => [x.lat, x.lng] as [number, number]),
        // Arriba queda sitio para la píldora si la hay; abajo, para la línea de créditos del mapa.
        {
          paddingTopLeft: [24, pastilla ? 58 : 22],
          paddingBottomRight: [24, 38],
          maxZoom: 16,
          animate: false,
        },
      );
    else m.setView([yo.lat, yo.lng], 15, { animate: false });
    // Se redibuja cuando cambia algún punto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
  return (
    <View testID="mapa-cerca" style={{ height: alto }}>
      <div
        ref={caja}
        role="img"
        aria-label={etiqueta}
        style={{ height: alto, borderRadius: aSangre ? 0 : 18, overflow: 'hidden', zIndex: 0 }}
      />
      {pastilla ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 12, left: 8, right: 8, alignItems: 'center' }}
        >
          {pastilla}
        </View>
      ) : null}
    </View>
  );
}
