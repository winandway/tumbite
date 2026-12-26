import { PETROLEO, useColoresViaje } from '../viajes/coloresViaje';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { DK, proveedorDelMapa, useCapturaMarcador, usePropsMapaDivoox } from '@tumbite/movil';
import { altitudDeZoom } from '@tumbite/compartido/src/mapaLlegada';
import {
  INCLINACION_MANEJANDO,
  MS_CAMARA_SIGUIENDO,
  type Punto,
  ZOOM_MANEJANDO,
  lugarDelConductor,
  recortarRuta,
  rumboDelConductor,
  hayQueRecalcularRumbo,
  camaraFueraDeLugar,
  MAX_CORRECCIONES_CAMARA,
  MS_REPETIR_CAMARA,
  proximaManiobra,
  suavizarZoom,
  zoomDeManejo,
} from '../viajes/navegacionLogica';

/**
 * Ancho de la línea por donde va (C-MAPA-SIGUE-AL-CONDUCTOR: Richard, «sigo viendo la misma rayita
 * finita»). Gruesa, como la de un navegador: se ve de reojo, sin buscarla.
 */
export const ANCHO_LINEA = 10;

const AZUL_RUTA = PETROLEO.ruta;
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
  /** Lo que dice el GPS: hacia dónde va (grados) y a qué velocidad (m/s). Rodando, manda sobre lo demás. */
  curso?: { rumbo: number | null; velocidad: number | null } | null;
  /** El mapa sigue al conductor y gira con él. Si lo mueve con el dedo, deja de seguir. */
  siguiendo: boolean;
  /** Desplazamiento temporal sobre el zoom de manejo. */
  ajusteZoom?: number;
  /** Cada vez que el conductor mueve el mapa con el dedo (también cuando ya no lo seguía). */
  alSoltar: () => void;
  /** Lo que tapan el letrero de arriba y la hoja de abajo, en puntos: el conductor queda abajo, en lo libre. */
  margen: { arriba: number; abajo: number };
  etiquetas: { yo: string; punto: string };
};

const EN_PRUEBAS = /staging\.tumbite\.com/.test(process.env.EXPO_PUBLIC_API_URL ?? '');

/**
 * C-VIAJE-MAPA-COMPLETO (20 dic 2026, Richard; todos los países): el mapa del viaje a pantalla completa,
 * como Uber Driver. Sigue al conductor y gira hacia donde va; dibuja solo el punto de esta etapa (la
 * recogida en negro, el destino en rojo, iguales en Android y en iPhone) y la línea que FALTA (lo ya
 * recorrido se borra). El conductor es el isotipo de Divoox (C-MAPA-ISOTIPO) con una punta que dice
 * hacia dónde va. Android usa el mapa de Google; iPhone, el de Apple.
 *
 * C-MAPA-SIGUE-AL-CONDUCTOR y C-CONDUCTOR-ABAJO (21 dic 2026, Richard tras manejar con la app): la
 * cámara llega a cada lectura en lo que tarda la siguiente (se mueve corrido, no a saltos), gira con
 * el rumbo del GPS, y el conductor va abajo con la calle por delante, como en Google Maps. Mientras
 * lo sigue, en Android el puntero es una vista fija sobre el mapa (el mapa se mueve debajo): así no
 * salta entre lectura y lectura.
 *
 * C-PUNTERO-DE-NAVEGACION (21 dic 2026, orden de Richard: «si tiene que quitar el puntero mío con el
 * logo… quítelo. Ponga el mapa original de Google»): manejando, el conductor es un puntero de
 * navegación como el de Google Maps (una flecha en un disco blanco), no el isotipo. El isotipo sigue
 * en los demás mapas (C-MAPA-ISOTIPO).
 */
export function MapaViaje({
  yo,
  punto,
  tipo,
  ruta,
  metrosAlPunto,
  curso,
  siguiendo,
  ajusteZoom = 0,
  alSoltar,
  margen,
  etiquetas,
}: PropsMapaViaje) {
  const mapa = useRef<MapView>(null);
  const [listo, setListo] = useState(false);
  const [alto, setAlto] = useState(0);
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
  // C-MAPA-COMO-GOOGLE: el zoom también se calcula con cada lectura (de cerca antes del giro y al
  // llegar; más lejos en recta y rápido), y cambia de a poco.
  const giro = useMemo(() => {
    const m = proximaManiobra(restante);
    return m && (m.tipo === 'izquierda' || m.tipo === 'derecha') ? m.metros : null;
  }, [restante]);
  const [nav, setNav] = useState<{
    p: Punto | null;
    ruta: unknown;
    rumbo: number;
    zoom: number | null;
  }>({
    p: null,
    ruta: null,
    rumbo: 0,
    zoom: null,
  });
  // C-MAPA-CUADRA-AL-ACEPTAR: también al llegar la línea, aunque el conductor esté quieto.
  if (yo && hayQueRecalcularRumbo(nav, yo, ruta))
    setNav({
      p: yo,
      ruta,
      rumbo: rumboDelConductor({
        antes: nav.p,
        ahora: yo,
        linea: restante,
        rumboAnterior: nav.rumbo,
        rumboGps: curso?.rumbo,
        velocidad: curso?.velocidad,
      }),
      zoom: suavizarZoom(
        nav.zoom,
        zoomDeManejo({ velocidad: curso?.velocidad, metrosAlGiro: giro, metrosAlPunto }),
      ),
    });
  const rumbo = nav.rumbo;
  const lat = yo?.lat ?? punto.lat;
  const lng = yo?.lng ?? punto.lng;

  // C-CONDUCTOR-ABAJO: dónde queda el conductor en el mapa libre y el margen que lo pone ahí.
  const lugar = useMemo(
    () => lugarDelConductor({ alto, arriba: margen.arriba, abajo: margen.abajo }),
    [alto, margen.arriba, margen.abajo],
  );
  const zoom = (nav.zoom ?? ZOOM_MANEJANDO) + ajusteZoom;
  // C-MAPA-CUADRA-AL-ACEPTAR: el primer giro se pierde mientras el mapa carga; se repite dos veces.
  const [repetirCamara, setRepetirCamara] = useState(0);
  useEffect(() => {
    if (!listo) return;
    const relojes = MS_REPETIR_CAMARA.map((ms) =>
      setTimeout(() => setRepetirCamara((n) => n + 1), ms),
    );
    return () => relojes.forEach(clearTimeout);
  }, [listo, lugar.margenArriba, margen.abajo]);
  // C-MAPA-CUADRA-AL-ACEPTAR: al volver la app al frente (aceptó encima del bloqueo y desbloqueó),
  // la cámara se vuelve a poner: escondida, Android no la mueve.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') setRepetirCamara((n) => n + 1);
    });
    return () => sub.remove();
  }, []);
  // C-MAPA-CUADRA-AL-ACEPTAR: después de cada movimiento se mira hacia dónde quedó la cámara; si no
  // mira hacia donde va el conductor, se vuelve a poner (pocas veces, para no pelear con nada).
  const [camaraVista, setCamaraVista] = useState<number | null>(null);
  const correcciones = useRef(0);
  useEffect(() => {
    if (!listo || !siguiendo || lat == null || lng == null) return;
    let vivo = true;
    const reloj = setTimeout(() => {
      void mapa.current
        ?.getCamera()
        .then((c) => {
          if (!vivo) return;
          setCamaraVista(c.heading);
          // C-MAPA-COMO-GOOGLE: no solo el giro; también si quedó plana o en otro zoom (los videos
          // de Novi: plana y lejos).
          const fuera = camaraFueraDeLugar(
            { heading: c.heading, pitch: c.pitch, zoom: c.zoom },
            { rumbo, inclinacion: INCLINACION_MANEJANDO, zoom },
          );
          if (fuera && correcciones.current < MAX_CORRECCIONES_CAMARA) {
            correcciones.current += 1;
            setRepetirCamara((n) => n + 1);
          } else if (!fuera) correcciones.current = 0;
        })
        .catch(() => undefined);
    }, MS_CAMARA_SIGUIENDO + 300);
    return () => {
      vivo = false;
      clearTimeout(reloj);
    };
  }, [listo, siguiendo, lat, lng, rumbo, zoom, repetirCamara]);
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
      { duration: MS_CAMARA_SIGUIENDO },
    );
  }, [listo, siguiendo, lat, lng, rumbo, zoom, lugar.margenArriba, margen.abajo, repetirCamara]);
  // El rumbo con el que quedó la cámara: siguiendo, el del conductor; si movió el mapa, el de ese
  // momento (la punta se gira respecto de él, C-PUNTA-CON-EL-MAPA).
  const [rumboAlSoltar, setRumboAlSoltar] = useState(0);
  const rumboCamara = siguiendo ? rumbo : rumboAlSoltar;
  // Cada toque avisa (reinicia la cuenta para volver a seguirlo), no más de dos veces por segundo.
  const ultimoAviso = useRef(0);
  const soltar = () => {
    if (siguiendo) setRumboAlSoltar(rumbo);
    else if (Date.now() - ultimoAviso.current < 500) return;
    ultimoAviso.current = Date.now();
    alSoltar();
  };

  // Solo en la app de pruebas (sitio de pruebas): el rumbo y la cámara al registro del teléfono.
  const diag = `${Math.round(rumbo)}|${camaraVista == null ? 'x' : Math.round(camaraVista)}|${siguiendo ? 1 : 0}|${listo ? 1 : 0}|${restante?.length ?? 0}|${curso?.velocidad == null ? 'x' : Math.round(curso.velocidad)}`;
  useEffect(() => {
    if (EN_PRUEBAS) console.warn(`[divoox-mapa] rumbo|camara|sigue|listo|linea|vel ${diag}`);
  }, [diag]);
  const relleno = useMemo(
    () => ({ top: lugar.margenArriba, right: 0, bottom: margen.abajo, left: 0 }),
    [lugar.margenArriba, margen.abajo],
  );
  // En Android, mientras lo sigue, el puntero es una vista fija (el mapa se mueve debajo de ella).
  const punteroFijo = Platform.OS === 'android' && siguiendo && listo && alto > 0 && yo != null;
  const centro = yo ?? punto;
  const colorPunto = tipo === 'destino' ? ROJO : NEGRO;
  // El borde oscuro separa el azul de las vías claras.
  const noche = tema === 'noche';
  const coordenadas = restante?.map((p) => ({ latitude: p.lat, longitude: p.lng })) ?? null;
  return (
    <View
      style={{ flex: 1 }}
      testID="viaje-mapa"
      onLayout={(ev) => setAlto(Math.round(ev.nativeEvent.layout.height))}
    >
      <MapView
        ref={mapa}
        provider={proveedorDelMapa()}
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
              strokeColor={noche ? PETROLEO.fondo : BLANCO}
              strokeWidth={ANCHO_LINEA + 6}
              zIndex={1}
            />
            <Polyline
              coordinates={coordenadas}
              strokeColor={noche ? AZUL_RUTA : NEGRO}
              strokeWidth={ANCHO_LINEA}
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
        {yo && !punteroFijo ? (
          // C-PUNTA-CON-EL-MAPA: el puntero se gira respecto de la CÁMARA (rumbo del conductor menos
          // rumbo del mapa), así mira hacia adelante aunque el mapa esté girado. En Android con
          // `rotation` (sin `flat`, que no giraba con el mapa); el mapa de Apple no gira marcadores,
          // ahí se gira la vista.
          <Marker
            coordinate={{ latitude: yo.lat, longitude: yo.lng }}
            title={etiquetas.yo}
            anchor={{ x: 0.5, y: 0.5 }}
            zIndex={10}
            rotation={Platform.OS === 'android' ? rumbo - rumboCamara : 0}
            tracksViewChanges={Platform.OS === 'ios' ? true : vista.seguir}
            ref={marcador}
            tappable={false}
          >
            <View
              style={{
                transform:
                  Platform.OS === 'ios' ? [{ rotate: `${rumbo - rumboCamara}deg` }] : undefined,
              }}
            >
              <PunteroNavegacion />
            </View>
          </Marker>
        ) : null}
      </MapView>
      {punteroFijo ? (
        <View
          pointerEvents="none"
          testID="viaje-mapa-puntero"
          accessibilityLabel={etiquetas.yo}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: lugar.y - LADO_PUNTERO / 2,
            alignItems: 'center',
          }}
        >
          <PunteroNavegacion />
        </View>
      ) : null}
    </View>
  );
}

/** Lado del puntero de navegación (el disco blanco). */
const LADO_PUNTERO = 54;

/**
 * C-PUNTERO-DE-NAVEGACION: el puntero del conductor manejando, como el de Google Maps: una flecha
 * grande que mira hacia donde va, en un disco blanco con sombra. Azul petróleo, el color de Driver
 * (C-ICONOS-POR-APP). Solo vistas: en Android el marcador lo fotografía sin esperar imágenes.
 */
function PunteroNavegacion() {
  const colores = useColoresViaje();
  const disco = colores?.puntero ?? BLANCO;
  const triangulo = (ancho: number, largo: number, color: string) =>
    ({
      width: 0,
      height: 0,
      borderLeftWidth: ancho / 2,
      borderRightWidth: ancho / 2,
      borderBottomWidth: largo,
      borderLeftColor: 'transparent',
      borderRightColor: 'transparent',
      borderBottomColor: color,
    }) as const;
  return (
    <View
      style={{
        width: LADO_PUNTERO,
        height: LADO_PUNTERO,
        borderRadius: LADO_PUNTERO / 2,
        backgroundColor: disco,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colores?.puntero ?? '#D5D8DC',
        shadowColor: '#000',
        shadowOpacity: 0.3,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
        elevation: 6,
      }}
    >
      <View style={[triangulo(30, 32, colores?.flecha ?? DK.petroleo), { marginTop: -6 }]} />
      {/* La muesca de abajo, como la flecha de navegación de Google. */}
      <View
        style={[triangulo(30, 9, disco), { position: 'absolute', top: LADO_PUNTERO / 2 + 8 }]}
      />
    </View>
  );
}
