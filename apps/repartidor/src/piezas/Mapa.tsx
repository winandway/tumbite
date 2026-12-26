import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import MapView, { Circle, Marker, Polyline } from 'react-native-maps';
import {
  C,
  MarcaIsotipo,
  margenEncuadre,
  proveedorDelMapa,
  usePropsMapaDivoox,
  useCapturaMarcador,
  Text,
} from '@tumbite/movil';
import {
  altitudDeZoom,
  rotuloDestino,
  useVistaDeLlegada,
} from '@tumbite/compartido/src/mapaLlegada';
import { IMG } from './recursos';
import type { Punto, ZonaDemanda } from './mapaWeb';
import {
  INCLINACION_MANEJANDO,
  ZOOM_ESPERANDO,
  rumboDelConductor,
} from '../viajes/navegacionLogica';

/**
 * Mapa del repartidor (celular): su ubicación con el isotipo de Divoox (C-MAPA-ISOTIPO), los restaurantes cercanos, el
 * restaurante del pedido y la casa del cliente con la línea de la ruta. iOS usa Apple Maps;
 * Android necesita la llave de Google Maps en app.json. Con `zonasDemanda`, las zonas con más
 * pedidos ahora (C-MAPA-DEMANDA) como círculos rojos translúcidos.
 */
export function Mapa({
  yo,
  restaurante,
  casa,
  marcadores = [],
  zonasDemanda = [],
  etiquetaZona,
  alto = 300,
  etiquetas,
  direccionDestino,
  vistaPrevia = false,
  centroInicial = null,
  ruta: rutaDada,
  manejando = null,
  ajusteZoom = 0,
}: {
  yo: Punto | null;
  restaurante?: Punto | null;
  casa?: Punto | null;
  marcadores?: { id: string; punto: Punto; nombre: string }[];
  zonasDemanda?: ZonaDemanda[];
  /** En el celular solo se dibuja sobre las zonas con pago pico (C-PAGO-PICO). */
  etiquetaZona?: (pedidos: number, pico?: number) => string;
  alto?: number;
  etiquetas: { yo: string; restaurante: string; casa: string };
  /** La dirección del destino de ahora (el local o la casa): su número se lee al llegar. */
  direccionDestino?: string | null;
  /**
   * C-MAPA-VISTA-PREVIA (paquete 13): el mapa pequeño de la oferta y del viaje. Como Uber Driver y
   * DoorDash Dasher no se toca (sin gestos y sin robar el toque a la hoja que se desplaza) y queda
   * siempre encuadrado en la recogida, el destino y el conductor.
   */
  vistaPrevia?: boolean;
  /**
   * C-MAPA-AL-ABRIR: dónde abrir el mapa mientras todavía no hay lectura del GPS (la última posición
   * conocida). Solo centra: no dibuja al conductor ahí.
   */
  centroInicial?: Punto | null;
  /**
   * C-RUTA-AL-PASAJERO: la línea que se dibuja (por las calles, o recta mientras llega). Sin esto, la
   * línea de siempre: de la recogida al destino.
   */
  ruta?: readonly Punto[] | null;
  /**
   * C-ESPERA-EN-MAPA y C-MAPA-EN-3D (Richard, 20 dic 2026): conectado y esperando carreras, el mapa
   * sigue al conductor de cerca, inclinado y mirando hacia donde va, para que sepa por dónde rueda.
   * `abajo` y `arriba` son lo que tapan la hoja y los botones: el conductor queda en medio de lo que
   * se ve. Si mueve el mapa con el dedo deja de seguir; `alSoltar` avisa para ofrecer «Centrar».
   */
  manejando?: { arriba: number; abajo: number; siguiendo: boolean; alSoltar: () => void } | null;
  /** Desplazamiento temporal de los botones − y + sobre el acercamiento de la espera. */
  ajusteZoom?: number;
}) {
  const mapa = useRef<MapView>(null);
  const puntos = [yo, restaurante ?? null, casa ?? null].filter((p): p is Punto => p != null);
  // C-MAPA-ENCUADRE (31 oct 2026): el encuadre corre al cambiar un punto Y cuando el mapa termina
  // de cargar; antes corría una sola vez, con el mapa todavía sin cargar, y en la entrega se veía
  // solo al repartidor sin el restaurante ni la casa.
  const [listo, setListo] = useState(false);
  // C-MAPA-LLEGADA: a menos de 200 m del destino (el local o la casa) el mapa se acerca solo y el
  // punto muestra el número de la dirección (igual que en la web).
  const destino = casa ?? restaurante ?? null;
  // También en el mapa pequeño de vista previa (sin gestos, pero se acerca solo al llegar).
  const llegada = useVistaDeLlegada(yo, destino);
  const rotulo = llegada ? rotuloDestino(direccionDestino) : '';
  const cerca = llegada != null;
  const enManejo = Boolean(manejando) && !restaurante && !casa;
  // C-MAPA-DIA-NOCHE: colores de día o de noche, como todos los mapas. C-MAPA-GOOGLE-AL-MANEJAR:
  // esperando carreras va el mapa de Google, con edificios y locales.
  const { coloresMapa } = usePropsMapaDivoox(yo ?? restaurante ?? casa, { manejo: enManejo });
  // C-MARCADOR-ANDROID: la foto de los marcadores con vista propia se toma cuando ya se dibujaron.
  const vista = useCapturaMarcador(`${rotulo}|${zonasDemanda.length}`);
  // Cada marcador con vista propia se registra para repintarse (`redraw()`, segunda vuelta).
  const { marcador } = vista;
  // Estando cerca, la cámara se mueve solo al entrar al radio y en cada escalón de zoom
  // (`llegada.clave`), no en cada lectura de GPS (se puede mover el mapa con el dedo).
  const latMovil = cerca ? 0 : yo?.lat;
  const lngMovil = cerca ? 0 : yo?.lng;
  // C-ESPERA-EN-MAPA: hacia dónde va (su movimiento; quieto, el rumbo que traía).
  const [nav, setNav] = useState<{ p: Punto | null; rumbo: number }>({ p: null, rumbo: 0 });
  if (manejando && yo && (nav.p?.lat !== yo.lat || nav.p?.lng !== yo.lng))
    setNav({
      p: yo,
      rumbo: rumboDelConductor({ antes: nav.p, ahora: yo, linea: null, rumboAnterior: nav.rumbo }),
    });
  const sigue = enManejo && Boolean(manejando?.siguiendo);
  const zoomEspera = ZOOM_ESPERANDO + ajusteZoom;
  const rellenoArriba = manejando?.arriba ?? 0;
  const rellenoAbajo = manejando?.abajo ?? 0;
  const relleno = useMemo(
    () => ({ top: rellenoArriba, right: 0, bottom: rellenoAbajo, left: 0 }),
    [rellenoArriba, rellenoAbajo],
  );
  useEffect(() => {
    if (!listo || !sigue || yo?.lat == null || yo?.lng == null) return;
    const centro = { latitude: yo.lat, longitude: yo.lng };
    const mover = () =>
      mapa.current?.animateCamera(
        {
          center: centro,
          heading: nav.rumbo,
          pitch: INCLINACION_MANEJANDO,
          zoom: zoomEspera,
          altitude: altitudDeZoom(zoomEspera),
        },
        { duration: 700 },
      );
    mover();
    // Visto en el emulador (20 dic 2026): al entrar en la espera, los márgenes del mapa llegan en el
    // mismo instante y Android suelta el movimiento de cámara; quieto (sin lecturas nuevas del GPS)
    // el mapa se quedaba lejos y plano. Se repite una vez, ya con los márgenes puestos.
    const otraVez = setTimeout(mover, 900);
    return () => clearTimeout(otraVez);
  }, [listo, sigue, yo?.lat, yo?.lng, nav.rumbo, zoomEspera, rellenoArriba, rellenoAbajo]);
  const soltar = () => {
    if (sigue) manejando?.alSoltar();
  };
  useEffect(() => {
    if (!listo) return;
    // Manejando (sin pedido), la cámara es la de arriba: nunca el encuadre amplio de siempre.
    if (enManejo) return;
    if (llegada) {
      mapa.current?.animateCamera(
        {
          center: { latitude: llegada.centro.lat, longitude: llegada.centro.lng },
          zoom: llegada.zoom,
          altitude: altitudDeZoom(llegada.zoom),
        },
        { duration: 600 },
      );
      return;
    }
    // C-MAPA-SIGUE-AL-REPARTIDOR (31 oct 2026): con un solo punto (el repartidor, sin pedido) el mapa
    // se quedaba donde abrió (Miami) aunque estuviera en Michigan. Ahora va a ese punto.
    const [solo] = puntos;
    if (puntos.length === 1 && solo) {
      mapa.current?.animateToRegion(
        { latitude: solo.lat, longitude: solo.lng, latitudeDelta: 0.03, longitudeDelta: 0.03 },
        300,
      );
      return;
    }
    if (puntos.length < 2) return;
    mapa.current?.fitToCoordinates(
      puntos.map((p) => ({ latitude: p.lat, longitude: p.lng })),
      {
        edgePadding: margenEncuadre(vistaPrevia, { top: 60, right: 50, bottom: 60, left: 50 }),
        animated: true,
      },
    );
    // Se reencuadra cuando cambia algún punto o cuando el mapa termina de cargar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    listo,
    latMovil,
    lngMovil,
    restaurante?.lat,
    restaurante?.lng,
    casa?.lat,
    casa?.lng,
    llegada?.clave,
    enManejo,
  ]);
  // C-MAPA-ABRE-DONDE-ESTAS: sin ningún punto todavía no hay mapa (nunca una ciudad fija): queda el
  // hueco gris del mismo alto hasta que llega la ubicación.
  const centro =
    yo ?? restaurante ?? casa ?? marcadores[0]?.punto ?? zonasDemanda[0] ?? centroInicial ?? null;
  const ruta = rutaDada ?? (restaurante && casa ? [restaurante, casa] : null);
  if (!centro)
    return (
      <View testID="mapa-sin-ubicacion" style={{ height: alto, backgroundColor: '#E9EEF5' }} />
    );
  return (
    <View
      style={{ height: alto, overflow: 'hidden' }}
      pointerEvents={vistaPrevia ? 'none' : 'auto'}
    >
      <MapView
        ref={mapa}
        provider={proveedorDelMapa()}
        style={{ flex: 1 }}
        initialRegion={{
          latitude: centro.lat,
          longitude: centro.lng,
          latitudeDelta: 0.03,
          longitudeDelta: 0.03,
        }}
        // C-VIAJE-MAPA-COMPLETO: los márgenes van SOLO con el mapa ya cargado (en Android, antes de eso
        // la app se cierra).
        mapPadding={listo && enManejo ? relleno : undefined}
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
        toolbarEnabled={false}
        scrollEnabled={!vistaPrevia}
        zoomEnabled={!vistaPrevia}
        rotateEnabled={!vistaPrevia}
        pitchEnabled={!vistaPrevia}
        zoomTapEnabled={!vistaPrevia}
        moveOnMarkerPress={!vistaPrevia}
        accessibilityLabel={etiquetas.yo}
        {...coloresMapa}
        // C-MAPA-EN-3D: manejando, los edificios se levantan (la cámara va inclinada).
        showsBuildings={enManejo}
      >
        {zonasDemanda.map((z) => (
          <Circle
            key={`${z.lat},${z.lng}`}
            center={{ latitude: z.lat, longitude: z.lng }}
            radius={600}
            strokeWidth={1}
            strokeColor="rgba(242,13,32,0.6)"
            fillColor={z.nivel === 'alta' ? 'rgba(242,13,32,0.35)' : 'rgba(242,13,32,0.18)'}
          />
        ))}
        {zonasDemanda
          .filter((z) => z.pico)
          .map((z) => (
            <Marker
              key={`pico-${z.lat},${z.lng}`}
              coordinate={{ latitude: z.lat, longitude: z.lng }}
              tracksViewChanges={vista.seguir}
              ref={marcador}
              anchor={{ x: 0.5, y: 0.5 }}
            >
              <View
                style={{
                  backgroundColor: C.secundario,
                  borderRadius: 14,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                }}
              >
                <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>
                  {etiquetaZona?.(z.pedidos, z.pico) ?? ''}
                </Text>
              </View>
            </Marker>
          ))}
        {marcadores.map((m) => (
          <Marker
            key={m.id}
            coordinate={{ latitude: m.punto.lat, longitude: m.punto.lng }}
            title={m.nombre}
            pinColor={C.primario}
          />
        ))}
        {restaurante && (
          <Marker
            coordinate={{ latitude: restaurante.lat, longitude: restaurante.lng }}
            title={etiquetas.restaurante}
            pinColor={C.secundario}
          />
        )}
        {casa && (
          <Marker
            coordinate={{ latitude: casa.lat, longitude: casa.lng }}
            title={etiquetas.casa}
            pinColor={C.primario}
          />
        )}
        {destino && rotulo ? (
          <Marker
            coordinate={{ latitude: destino.lat, longitude: destino.lng }}
            anchor={{ x: 0.5, y: 1.6 }}
            tracksViewChanges={vista.seguir}
            ref={marcador}
          >
            <View
              testID="mapa-rotulo-destino"
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 15,
                backgroundColor: casa ? C.primario : C.secundario,
                borderWidth: 3,
                borderColor: '#fff',
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{rotulo}</Text>
            </View>
          </Marker>
        ) : null}
        {yo && (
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
        )}
        {ruta && (
          <Polyline
            coordinates={ruta.map((p) => ({ latitude: p.lat, longitude: p.lng }))}
            strokeColor={C.primario}
            strokeWidth={4}
          />
        )}
      </MapView>
    </View>
  );
}
