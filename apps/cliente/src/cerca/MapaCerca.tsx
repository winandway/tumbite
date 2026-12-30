import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import type { MarcaCerca } from '@tumbite/compartido';
import { C, margenEncuadre, proveedorDelMapa, usePropsMapaDivoox } from '@tumbite/movil';
import imgMoto from '../../assets/cerca/moto.png';
import imgCarro from '../../assets/cerca/carro.png';
import imgYo from '../../assets/cerca/yo.png';
import imgDestino from '../../assets/cerca/destino.png';
import { type PropsMapaCerca, claveDeMarcas, marcasDelMapa } from './mapaCercaTipos';

const IMAGENES = new Map<MarcaCerca, number>([
  ['moto', imgMoto],
  ['carro', imgCarro],
  ['yo', imgYo],
  ['destino', imgDestino],
]);
const CENTRO = { x: 0.5, y: 0.5 };

/**
 * C-CERCA-ANTES-DE-PEDIR: el mapa pequeño con los vehículos libres. Es una vista previa (no se toca ni
 * le roba el dedo a la pantalla, C-MAPA-VISTA-PREVIA) y siempre queda encuadrado. Los dibujos van como
 * imagen nativa del marcador: sin vista propia que fotografiar en Android (C-MARCADOR-ANDROID).
 */
export function MapaCerca({
  yo,
  destino = null,
  motos,
  carros,
  alto,
  etiqueta,
  pastilla,
  aSangre = false,
}: PropsMapaCerca) {
  const mapa = useRef<MapView>(null);
  const [listo, setListo] = useState(false);
  const { coloresMapa } = usePropsMapaDivoox(yo);
  const marcas = marcasDelMapa({ yo, destino, motos, carros });
  const clave = `${claveDeMarcas(marcas)}|${pastilla ? 1 : 0}`;
  useEffect(() => {
    if (!listo) return;
    // Sin nadie a la vista ni destino, el mapa queda en tu calle (encuadrar un solo punto la pega).
    if (marcas.length < 2) {
      mapa.current?.animateToRegion(
        { latitude: yo.lat, longitude: yo.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 },
        300,
      );
      return;
    }
    mapa.current?.fitToCoordinates(
      marcas.map((m) => ({ latitude: m.lat, longitude: m.lng })),
      {
        edgePadding: margenEncuadre(true, {
          top: pastilla ? 60 : 28,
          right: 44,
          bottom: 26,
          left: 44,
        }),
        animated: true,
      },
    );
    // Se reencuadra cuando cambia algún punto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, clave]);
  return (
    <View
      testID="mapa-cerca"
      pointerEvents="none"
      style={{
        height: alto,
        borderRadius: aSangre ? 0 : 18,
        overflow: 'hidden',
        backgroundColor: '#E9EAEC',
      }}
    >
      <MapView
        ref={mapa}
        provider={proveedorDelMapa()}
        style={{ flex: 1 }}
        initialRegion={{
          latitude: yo.lat,
          longitude: yo.lng,
          latitudeDelta: 0.03,
          longitudeDelta: 0.03,
        }}
        onMapReady={() => setListo(true)}
        showsUserLocation={false}
        toolbarEnabled={false}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        zoomTapEnabled={false}
        moveOnMarkerPress={false}
        accessibilityLabel={etiqueta}
        {...coloresMapa}
      >
        {destino ? (
          <Polyline
            coordinates={[yo, destino].map((p) => ({ latitude: p.lat, longitude: p.lng }))}
            strokeColor={C.secundario}
            strokeWidth={3}
            lineDashPattern={[6, 6]}
          />
        ) : null}
        {marcas.map((m) => (
          <Marker
            key={m.id}
            coordinate={{ latitude: m.lat, longitude: m.lng }}
            image={IMAGENES.get(m.marca)}
            anchor={CENTRO}
            zIndex={m.marca === 'yo' || m.marca === 'destino' ? 10 : 1}
            tracksViewChanges={false}
          />
        ))}
      </MapView>
      {pastilla ? (
        <View style={{ position: 'absolute', top: 12, left: 8, right: 8, alignItems: 'center' }}>
          {pastilla}
        </View>
      ) : null}
    </View>
  );
}
