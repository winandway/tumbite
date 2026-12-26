import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import {
  C,
  MarcaIsotipo,
  esMapaDeGoogle,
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
import { IMG_COMIDA } from './comida/recursos';
import { carroEnElMapa, debeEncuadrar, lineaDelPasajero } from './viajes/rutaPasajero';

export type Punto = { lat: number; lng: number };

/**
 * Mapa en vivo de la entrega: el restaurante, tu casa y el repartidor acercándose.
 * El repartidor se mueve con cada actualización (cada 5 s). iOS usa Apple Maps;
 * Android necesita la llave de Google Maps en app.json (pendiente de Richard).
 * C-SEGUIMIENTO-HONESTO (BRE-2): sin señal del repartidor (más de 60 s) su punto se ve apagado y
 * sin la línea de ruta, para no presentar una ubicación vieja como si fuera en vivo.
 * C-MAPA-LLEGADA: a menos de 200 m de la casa el mapa se acerca solo y muestra la casa y el
 * repartidor juntos, con el número de la dirección a la vista (igual que en la web).
 * C-MAPA-DIA-NOCHE y C-MAPA-ISOTIPO: colores de día o de noche (`usePropsMapaDivoox`) y el repartidor
 * con el isotipo de Divoox (`MarcaIsotipo`), igual que en la web.
 */
export function MapaEntrega({
  restaurante,
  casa,
  repartidor,
  nombreRepartidor,
  etiquetas,
  sinSenal = false,
  direccion,
  meta = 'casa',
  paradas = [],
  alto = 260,
  vistaPrevia = false,
  lineaReal,
  textoRecentrar,
}: {
  restaurante: Punto | null;
  casa: Punto | null;
  repartidor: Punto | null;
  nombreRepartidor?: string;
  etiquetas: { restaurante: string; casa: string; repartidor: string };
  sinSenal?: boolean;
  /** La dirección de entrega (o el destino del viaje): su número se lee sobre el punto al llegar. */
  direccion?: string | null;
  /** Hacia dónde va ahora: tu casa (o el destino) o, en un viaje que viene a buscarte, la recogida. */
  meta?: 'casa' | 'restaurante';
  /** C-VIAJE-PARADAS: las paradas intermedias de un viaje (se pintan numeradas, en gris). */
  paradas?: readonly (Punto & { etiqueta: string })[];
  /**
   * C-MAPA-PRECIO-PEDIR: el alto del mapa (260 de siempre; 160 en el precio antes de pedir).
   * C-MAPA-DEL-PASAJERO: «lleno» ocupa todo el espacio (el mapa a pantalla completa del viaje).
   */
  alto?: number | 'lleno';
  /**
   * C-MAPA-DEL-PASAJERO (26 dic 2026): el mapa de un VIAJE. Con esta propiedad (aunque venga en null)
   * el mapa deja la raya punteada recta: pinta la línea real por las calles que mandó el servidor, o
   * ninguna; el conductor va encajado sobre ella; y la cámara respeta a la persona (si movió el mapa,
   * no se le vuelve a encuadrar hasta que toque «Volver a centrar»). Los mapas de comida no la pasan.
   */
  lineaReal?: readonly Punto[] | null;
  /** El texto del botón «Volver a centrar» (solo en el mapa de un viaje). */
  textoRecentrar?: string;
  /** Solo en la web (C-MAPA-GOOGLE-WEB): el mapa de Google se carga al tocarlo. En el teléfono, nada. */
  bajoDemanda?: boolean;
  /**
   * C-MAPA-VISTA-PREVIA (paquete 13): el mapa pequeño del precio antes de pedir. Como Uber, no se
   * toca (sin gestos y sin robarle el toque a la pantalla que se desplaza) y queda siempre encuadrado
   * en la recogida y el destino. Los mapas grandes de seguimiento no lo llevan.
   */
  vistaPrevia?: boolean;
}) {
  const mapa = useRef<MapView>(null);
  const puntos = [restaurante, casa, repartidor].filter((p): p is Punto => p != null);

  // También en el mapa pequeño de vista previa (sin gestos, pero se acerca solo al llegar).
  const llegada = useVistaDeLlegada(repartidor, meta === 'restaurante' ? restaurante : casa);
  // El encuadre corre también cuando el mapa termina de cargar (antes, en Android, a veces se
  // perdía porque corría con el mapa todavía sin cargar).
  const [listo, setListo] = useState(false);
  const rotulo = llegada ? rotuloDestino(direccion) : '';
  const cerca = llegada != null;
  const { coloresMapa } = usePropsMapaDivoox(casa ?? restaurante ?? repartidor);
  // C-MARCADOR-ANDROID: la foto de los marcadores con vista propia se toma cuando ya se dibujaron.
  const vista = useCapturaMarcador(`${rotulo}|${sinSenal ? 1 : 0}|${paradas.length}`);
  // Cada marcador con vista propia se registra para repintarse (`redraw()`, segunda vuelta).
  const { marcador } = vista;

  // Estando cerca, la cámara se mueve solo al entrar al radio y en cada escalón de zoom
  // (`llegada.clave`), no en cada lectura de GPS (se puede mover el mapa con el dedo).
  // C-MAPA-DEL-PASAJERO: en un viaje, la cámara no pelea con la persona.
  const deViaje = lineaReal !== undefined;
  const [laMovio, setLaMovio] = useState(false);
  const etapaEncuadrada = useRef<string | null>(null);
  // La línea de Google solo va sobre el mapa de Google: en iPhone el mapa es el de Apple.
  const linea = deViaje
    ? lineaDelPasajero({
        mapaDeGoogle: esMapaDeGoogle(),
        linea: lineaReal,
        carro: repartidor,
        sinSenal,
      })
    : null;
  const carro = deViaje ? carroEnElMapa(repartidor, linea) : repartidor;

  const latMovil = cerca ? 0 : repartidor?.lat;
  const lngMovil = cerca ? 0 : repartidor?.lng;

  useEffect(() => {
    if (!listo || puntos.length < 1) return;
    if (deViaje) {
      if (!debeEncuadrar({ etapa: meta, etapaEncuadrada: etapaEncuadrada.current, laMovio }))
        return;
      if (etapaEncuadrada.current !== meta && laMovio) setLaMovio(false);
      etapaEncuadrada.current = meta;
    }
    if (llegada) {
      // Cerca de la casa no se encuadra todo el recorrido: la casa y el repartidor juntos, de cerca.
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
    mapa.current?.fitToCoordinates(
      puntos.map((p) => ({ latitude: p.lat, longitude: p.lng })),
      {
        edgePadding: margenEncuadre(vistaPrevia, { top: 60, right: 60, bottom: 60, left: 60 }),
        animated: true,
      },
    );
    // Se reencuadra cuando cambia algún punto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    listo,
    restaurante?.lat,
    restaurante?.lng,
    casa?.lat,
    casa?.lng,
    latMovil,
    lngMovil,
    llegada?.clave,
    laMovio,
    meta,
  ]);

  if (puntos.length === 0) return null;
  const centro = puntos[0] as Punto;
  // La raya punteada recta es de los mapas de comida. En un viaje nunca: o la línea real, o ninguna.
  const ruta =
    !deViaje && !sinSenal && (repartidor ?? restaurante) && casa
      ? [repartidor ?? restaurante, casa]
      : null;

  return (
    <View
      style={
        alto === 'lleno'
          ? { flex: 1 }
          : { height: alto, borderRadius: 16, overflow: 'hidden', marginBottom: 12 }
      }
      pointerEvents={vistaPrevia ? 'none' : 'auto'}
    >
      <MapView
        ref={mapa}
        provider={proveedorDelMapa()}
        style={{ flex: 1 }}
        initialRegion={{
          latitude: centro.lat,
          longitude: centro.lng,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }}
        onMapReady={() => {
          setListo(true);
          vista.listo();
        }}
        onPanDrag={deViaje && !vistaPrevia ? () => setLaMovio(true) : undefined}
        // Acercar con dos dedos o con doble toque también cuenta como «la movió» (no solo arrastrar).
        onRegionChangeComplete={
          deViaje && !vistaPrevia
            ? (_region, detalle) => {
                if (detalle?.isGesture) setLaMovio(true);
              }
            : undefined
        }
        showsUserLocation={false}
        toolbarEnabled={false}
        scrollEnabled={!vistaPrevia}
        zoomEnabled={!vistaPrevia}
        rotateEnabled={!vistaPrevia}
        pitchEnabled={!vistaPrevia}
        zoomTapEnabled={!vistaPrevia}
        moveOnMarkerPress={!vistaPrevia}
        accessibilityLabel={etiquetas.repartidor}
        {...coloresMapa}
      >
        {restaurante && (
          <Marker
            coordinate={{ latitude: restaurante.lat, longitude: restaurante.lng }}
            title={etiquetas.restaurante}
            pinColor={C.secundario}
          />
        )}
        {casa && !(rotulo && meta === 'casa') && (
          <Marker
            coordinate={{ latitude: casa.lat, longitude: casa.lng }}
            title={etiquetas.casa}
            pinColor={C.primario}
          />
        )}
        {restaurante && rotulo && meta === 'restaurante' ? (
          <Marker
            coordinate={{ latitude: restaurante.lat, longitude: restaurante.lng }}
            anchor={{ x: 0.5, y: 1.6 }}
            tracksViewChanges={vista.seguir}
            ref={marcador}
          >
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 15,
                backgroundColor: C.secundario,
                borderWidth: 3,
                borderColor: '#fff',
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{rotulo}</Text>
            </View>
          </Marker>
        ) : null}
        {casa && rotulo && meta === 'casa' ? (
          <Marker
            coordinate={{ latitude: casa.lat, longitude: casa.lng }}
            title={etiquetas.casa}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={vista.seguir}
            ref={marcador}
          >
            <View
              testID="mapa-rotulo-casa"
              style={{
                minHeight: 30,
                paddingHorizontal: 10,
                borderRadius: 15,
                backgroundColor: C.primario,
                borderWidth: 3,
                borderColor: '#fff',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{rotulo}</Text>
            </View>
          </Marker>
        ) : null}
        {paradas.map((p, i) => (
          <Marker
            key={`parada-${i + 1}`}
            coordinate={{ latitude: p.lat, longitude: p.lng }}
            title={p.etiqueta}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={vista.seguir}
            ref={marcador}
          >
            <View
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                backgroundColor: '#666B73',
                borderWidth: 3,
                borderColor: '#fff',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>{i + 1}</Text>
            </View>
          </Marker>
        ))}
        {carro && (
          <Marker
            coordinate={{ latitude: carro.lat, longitude: carro.lng }}
            title={nombreRepartidor ?? etiquetas.repartidor}
            anchor={{ x: 0.5, y: 0.5 }}
            zIndex={10}
            tracksViewChanges={vista.seguir}
            ref={marcador}
          >
            <MarcaIsotipo fuente={IMG_COMIDA.mascota} apagado={sinSenal} alCargar={vista.listo} />
          </Marker>
        )}
        {linea ? (
          <Polyline
            testID="mapa-linea-real"
            coordinates={linea.map((p) => ({ latitude: p.lat, longitude: p.lng }))}
            strokeColor={C.secundario}
            strokeWidth={5}
            lineCap="round"
            lineJoin="round"
          />
        ) : null}
        {ruta && ruta[0] && ruta[1] && (
          <Polyline
            coordinates={ruta.map((p) => ({
              latitude: (p as Punto).lat,
              longitude: (p as Punto).lng,
            }))}
            strokeColor={C.primario}
            strokeWidth={3}
            lineDashPattern={[6, 6]}
          />
        )}
      </MapView>
      {deViaje && laMovio && textoRecentrar ? (
        <Pressable
          testID="mapa-recentrar"
          accessibilityRole="button"
          accessibilityLabel={textoRecentrar}
          onPress={() => setLaMovio(false)}
          style={{
            position: 'absolute',
            right: 10,
            bottom: 10,
            minHeight: 44,
            justifyContent: 'center',
            backgroundColor: '#fff',
            borderRadius: 999,
            borderWidth: 1,
            borderColor: '#2a2a2a',
            paddingHorizontal: 14,
          }}
        >
          <Text style={{ fontWeight: '700', color: C.secundario }}>{textoRecentrar}</Text>
        </Pressable>
      ) : null}
      {repartidor && nombreRepartidor && alto !== 'lleno' ? (
        <View
          style={{
            position: 'absolute',
            left: 10,
            bottom: 10,
            backgroundColor: '#fff',
            borderRadius: 999,
            paddingHorizontal: 12,
            paddingVertical: 6,
          }}
        >
          <Text style={{ fontWeight: '700', color: C.secundario }}>{nombreRepartidor}</Text>
        </View>
      ) : null}
    </View>
  );
}
