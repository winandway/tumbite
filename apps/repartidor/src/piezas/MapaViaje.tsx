import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { MarcaIsotipo, useCapturaMarcador, usePropsMapaDivoox } from '@tumbite/movil';
import { altitudDeZoom } from '@tumbite/compartido/src/mapaLlegada';
import { IMG } from './recursos';
import {
  INCLINACION_MANEJANDO,
  type Punto,
  ZOOM_MANEJANDO,
  recortarRuta,
  rumboDelConductor,
} from '../viajes/navegacionLogica';

/** Zoom al acercarse al punto (igual en la recogida y en el destino). */
export const ZOOM_LLEGANDO = 17.6;
/** A menos de esto del punto, el mapa se acerca (un solo escalón: nunca hasta un color plano). */
export const METROS_ZOOM_LLEGANDO = 250;

const NEGRO = '#101010';
const ROJO = '#F20D20';
const BLANCO = '#FFFFFF';

export type PropsMapaViaje = {
  yo: Punto | null;
  /** A dónde va en esta etapa (la recogida, la parada o el destino). Solo ese punto se dibuja. */
  punto: Punto;
  tipo: 'recogida' | 'parada' | 'destino';
  /** La línea por las calles de esta etapa, si ya llegó; sin ella, recta del conductor al punto. */
  ruta: readonly Punto[] | null;
  /** Metros que faltan (para acercar el mapa al llegar). */
  metrosAlPunto: number | null;
  /** El mapa sigue al conductor y gira con él. Si lo mueve con el dedo, deja de seguir. */
  siguiendo: boolean;
  alSoltar: () => void;
  /** Lo que tapan el letrero de arriba y la hoja de abajo, en puntos: el conductor queda en medio. */
  margen: { arriba: number; abajo: number };
  etiquetas: { yo: string; punto: string };
};

/**
 * C-VIAJE-MAPA-COMPLETO (20 dic 2026, Richard; todos los países): el mapa del viaje a pantalla completa,
 * como Uber Driver. Sigue al conductor y gira hacia donde va; dibuja solo el punto de esta etapa (la
 * recogida en negro, el destino en rojo, iguales en Android y en iPhone) y la línea que FALTA (lo ya
 * recorrido se borra). El conductor es el isotipo de Divoox (C-MAPA-ISOTIPO) con una punta que dice
 * hacia dónde va. Android usa el mapa de Google; iPhone, el de Apple.
 */
export function MapaViaje({
  yo,
  punto,
  tipo,
  ruta,
  metrosAlPunto,
  siguiendo,
  alSoltar,
  margen,
  etiquetas,
}: PropsMapaViaje) {
  const mapa = useRef<MapView>(null);
  const [listo, setListo] = useState(false);
  // C-MAPA-DIA-NOCHE: de día o de noche. C-MAPA-GOOGLE-AL-MANEJAR: el mapa de Google, con edificios y
  // locales.
  const { coloresMapa, tema } = usePropsMapaDivoox(yo ?? punto, { manejo: true });
  // C-MARCADOR-ANDROID: la foto de los marcadores con vista propia se toma cuando ya se dibujaron.
  const vista = useCapturaMarcador(`${tipo}|${tema}`);
  const { marcador } = vista;

  // La línea que falta: de donde va el conductor hasta el punto.
  const restante = useMemo(
    () => (ruta && ruta.length >= 2 ? recortarRuta(ruta, yo) : yo ? [yo, punto] : null),
    [ruta, yo, punto],
  );

  // Hacia dónde mira: su movimiento; quieto, la línea que sigue. Se calcula al cambiar la lectura.
  const [nav, setNav] = useState<{ p: Punto | null; rumbo: number }>({ p: null, rumbo: 0 });
  if (yo && (nav.p?.lat !== yo.lat || nav.p?.lng !== yo.lng))
    setNav({
      p: yo,
      rumbo: rumboDelConductor({
        antes: nav.p,
        ahora: yo,
        linea: restante,
        rumboAnterior: nav.rumbo,
      }),
    });
  const rumbo = nav.rumbo;
  const lat = yo?.lat;
  const lng = yo?.lng;

  const cerca = metrosAlPunto != null && metrosAlPunto <= METROS_ZOOM_LLEGANDO;
  const zoom = cerca ? ZOOM_LLEGANDO : ZOOM_MANEJANDO;
  useEffect(() => {
    if (!listo || !siguiendo || lat == null || lng == null) return;
    mapa.current?.animateCamera(
      {
        center: { latitude: lat, longitude: lng },
        heading: rumbo,
        // C-MAPA-EN-3D: inclinado mientras sigue al conductor.
        pitch: INCLINACION_MANEJANDO,
        zoom,
        altitude: altitudDeZoom(zoom),
      },
      { duration: 700 },
    );
  }, [listo, siguiendo, lat, lng, rumbo, zoom, margen.arriba, margen.abajo]);
  // El rumbo con el que quedó la cámara: siguiendo, el del conductor; si movió el mapa, el de ese
  // momento (la punta se gira respecto de él, C-PUNTA-CON-EL-MAPA).
  const [rumboAlSoltar, setRumboAlSoltar] = useState(0);
  const rumboCamara = siguiendo ? rumbo : rumboAlSoltar;
  const soltar = () => {
    if (!siguiendo) return;
    setRumboAlSoltar(rumbo);
    alSoltar();
  };

  const relleno = useMemo(
    () => ({ top: margen.arriba, right: 0, bottom: margen.abajo, left: 0 }),
    [margen.arriba, margen.abajo],
  );
  const centro = yo ?? punto;
  const colorPunto = tipo === 'destino' ? ROJO : NEGRO;
  // De noche la línea va en blanco (el negro no se vería sobre el mapa oscuro).
  const noche = tema === 'noche';
  const coordenadas = restante?.map((p) => ({ latitude: p.lat, longitude: p.lng })) ?? null;
  return (
    <View style={{ flex: 1 }} testID="viaje-mapa">
      <MapView
        ref={mapa}
        style={{ flex: 1 }}
        initialCamera={{
          center: { latitude: centro.lat, longitude: centro.lng },
          heading: 0,
          pitch: INCLINACION_MANEJANDO,
          zoom: ZOOM_MANEJANDO,
          altitude: altitudDeZoom(ZOOM_MANEJANDO),
        }}
        // C-VIAJE-MAPA-COMPLETO: los márgenes van SOLO con el mapa ya cargado. En Android la librería
        // llama a `GoogleMap.setPadding` apenas recibe la propiedad y, si el mapa de Google todavía no
        // existe, la app se cierra (visto el 20 dic 2026 en el emulador al aceptar un viaje).
        mapPadding={listo ? relleno : undefined}
        onMapReady={() => {
          setListo(true);
          vista.listo();
        }}
        onPanDrag={soltar}
        onRegionChangeComplete={(_region, detalle) => {
          if (detalle?.isGesture) soltar();
        }}
        showsUserLocation={false}
        showsCompass={false}
        showsMyLocationButton={false}
        toolbarEnabled={false}
        moveOnMarkerPress={false}
        accessibilityLabel={etiquetas.yo}
        {...coloresMapa}
        // C-MAPA-EN-3D: en el viaje los edificios se levantan (la cámara va inclinada).
        showsBuildings
      >
        {coordenadas ? (
          <>
            <Polyline
              coordinates={coordenadas}
              strokeColor={noche ? NEGRO : BLANCO}
              strokeWidth={9}
              zIndex={1}
            />
            <Polyline
              coordinates={coordenadas}
              strokeColor={noche ? BLANCO : NEGRO}
              strokeWidth={5}
              zIndex={2}
            />
          </>
        ) : null}
        <Marker
          coordinate={{ latitude: punto.lat, longitude: punto.lng }}
          title={etiquetas.punto}
          anchor={{ x: 0.5, y: 1 }}
          zIndex={8}
          tracksViewChanges={vista.seguir}
          ref={marcador}
        >
          <View testID={`viaje-mapa-punto-${tipo}`} style={{ alignItems: 'center' }}>
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: colorPunto,
                borderWidth: 3,
                borderColor: BLANCO,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: tipo === 'destino' ? 2 : 5,
                  backgroundColor: BLANCO,
                }}
              />
            </View>
            <View style={{ width: 4, height: 10, backgroundColor: colorPunto }} />
          </View>
        </Marker>
        {yo ? (
          <>
            {/* C-PUNTA-CON-EL-MAPA: la punta que dice hacia dónde va se gira respecto de la CÁMARA
                (rumbo del conductor menos rumbo del mapa), así mira hacia adelante aunque el mapa esté
                girado. En Android con `rotation` (sin `flat`: no giraba el marcador con el mapa y la
                punta quedaba contra el norte); el mapa de Apple no gira marcadores, ahí se gira la vista. */}
            <Marker
              coordinate={{ latitude: yo.lat, longitude: yo.lng }}
              anchor={{ x: 0.5, y: 0.5 }}
              zIndex={9}
              rotation={Platform.OS === 'android' ? rumbo - rumboCamara : 0}
              tracksViewChanges={Platform.OS === 'ios' ? true : vista.seguir}
              ref={marcador}
              tappable={false}
            >
              <View
                style={{
                  // C-ICONO-CHICO-AL-MANEJAR: la punta acompaña a la marca pequeña.
                  width: 60,
                  height: 60,
                  alignItems: 'center',
                  transform:
                    Platform.OS === 'ios' ? [{ rotate: `${rumbo - rumboCamara}deg` }] : undefined,
                }}
              >
                <View
                  style={{
                    width: 0,
                    height: 0,
                    borderLeftWidth: 8,
                    borderRightWidth: 8,
                    borderBottomWidth: 14,
                    borderLeftColor: 'transparent',
                    borderRightColor: 'transparent',
                    borderBottomColor: NEGRO,
                  }}
                />
              </View>
            </Marker>
            <Marker
              coordinate={{ latitude: yo.lat, longitude: yo.lng }}
              title={etiquetas.yo}
              anchor={{ x: 0.5, y: 0.5 }}
              zIndex={10}
              tracksViewChanges={vista.seguir}
              ref={marcador}
            >
              <MarcaIsotipo fuente={IMG.mascota} alCargar={vista.listo} chico />
            </Marker>
          </>
        ) : null}
      </MapView>
    </View>
  );
}
