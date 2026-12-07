import MapView, { Marker } from 'react-native-maps';
import { C, usePropsMapaDivoox } from '@tumbite/movil';

export type PuntoEquipo = { id: string; nombre: string; lat: number; lng: number };

/**
 * C-EQUIPO-CONTACTAR (6 dic 2026): el mapa del Gerente con su gente CONECTADA y libre en su ciudad (la
 * ubicación de nadie más llega del servidor). Al tocar a alguien se abre su ficha debajo del mapa.
 */
export function MapaEquipo({
  puntos,
  alElegir,
}: {
  puntos: PuntoEquipo[];
  alElegir: (id: string) => void;
}) {
  const primero = puntos[0];
  // C-MAPA-DIA-NOCHE: colores de día o de noche, como todos los mapas.
  const { coloresMapa } = usePropsMapaDivoox(primero);
  if (!primero) return null;
  return (
    <MapView
      style={{ height: 240, borderRadius: 14 }}
      initialRegion={{
        latitude: primero.lat,
        longitude: primero.lng,
        latitudeDelta: 0.08,
        longitudeDelta: 0.08,
      }}
      accessibilityLabel="map"
      {...coloresMapa}
    >
      {puntos.map((p) => (
        <Marker
          key={p.id}
          coordinate={{ latitude: p.lat, longitude: p.lng }}
          title={p.nombre}
          pinColor={C.exito}
          onPress={() => alElegir(p.id)}
        />
      ))}
    </MapView>
  );
}
