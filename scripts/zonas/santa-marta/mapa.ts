import * as L from 'leaflet';
import {
  santaMarta as z,
  contextoSantaMarta,
} from '../../../packages/compartido/src/pilotoSantaMarta';
import type { Poligono } from '../../../packages/compartido/src/territorio';
const mapa = L.map('mapa', { scrollWheelZoom: false });
const texto = (id: string, t: string) => {
  document.getElementById(id)!.textContent = t;
};
let puntos: Poligono = z.poligono.map(([x, y]) => [x, y]);
const area = L.polygon(
  puntos.map(([x, y]) => [y, x] as L.LatLngTuple),
  { color: '#ff3008', fillOpacity: 0.16, weight: 3 },
).addTo(mapa);
const ajustar = () => mapa.fitBounds(area.getBounds(), { padding: [32, 32] });
ajustar();
const pin = L.circleMarker([z.lat, z.lng], {
  radius: 9,
  color: '#fff',
  fillColor: '#191919',
  fillOpacity: 1,
  weight: 3,
}).addTo(mapa);
function probar(lat: number, lng: number) {
  const c = contextoSantaMarta(lat, lng, puntos);
  pin.setLatLng([lat, lng]);
  texto('estado', c.dentroDelBorrador ? 'Dentro del borrador' : 'Fuera del borrador');
  texto('punto', lat.toFixed(5) + ' , ' + lng.toFixed(5));
}
mapa.on('click', (e) => probar(e.latlng.lat, e.latlng.lng));
const nodos = L.layerGroup().addTo(mapa);
function dibujar() {
  nodos.clearLayers();
  area.setLatLngs(puntos.map(([x, y]) => [y, x] as L.LatLngTuple));
  puntos.forEach(([x, y], i) => {
    const nodo = L.marker([y, x], {
      draggable: true,
      title: 'Vértice ' + (i + 1),
      icon: L.divIcon({ className: 'nodo', iconSize: [16, 16] }),
    }).addTo(nodos);
    nodo.on('dragend', () => {
      const { lat, lng } = nodo.getLatLng();
      const nuevos: Poligono = puntos.map((p, j) => (i === j ? [lng, lat] : p));
      try {
        contextoSantaMarta(lat, lng, nuevos);
      } catch {
        nodo.setLatLng([y, x]);
        texto('red', 'Borde inválido. Se conservó el trazado anterior.');
        return;
      }
      puntos = nuevos;
      area.setLatLngs(puntos.map(([a, b]) => [b, a] as L.LatLngTuple));
      const actual = pin.getLatLng();
      probar(actual.lat, actual.lng);
      texto('red', 'Cambio local. Descarga el GeoJSON para conservarlo.');
    });
  });
}
dibujar();
probar(z.lat, z.lng);
document.getElementById('centro')!.onclick = () => {
  probar(z.lat, z.lng);
  ajustar();
};
document.getElementById('fuera')!.onclick = () => {
  probar(11.22, -74.2);
  mapa.panTo([11.22, -74.2]);
};
document.getElementById('reset')!.onclick = () => {
  puntos = z.poligono.map(([x, y]) => [x, y]);
  dibujar();
  ajustar();
  probar(z.lat, z.lng);
  texto('red', 'Borrador inicial restaurado.');
};
document.getElementById('guardar')!.onclick = () => {
  const geo = area.toGeoJSON(7);
  geo.properties = {
    id: z.areaId,
    zona: z.id,
    estado: 'borrador',
    divipola: z.divipola,
    activa: false,
  };
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(
    new Blob([JSON.stringify(geo)], { type: 'application/geo+json' }),
  );
  enlace.download = 'Divoox-Santa-Marta-borrador.geojson';
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
};

// La vista funciona también desde un archivo local, sin enviar la posición del usuario.
mapa.attributionControl.addAttribution(
  '<a href="https://openfreemap.org/">OpenFreeMap</a> © OpenMapTiles © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
);
async function callejero() {
  const capa = { ...L } as typeof L & { maplibreGL: (op: { style: string }) => L.Layer };
  Object.assign(window, { L: capa });
  for (const url of [
    'https://cdn.jsdelivr.net/npm/maplibre-gl@5.6.2/dist/maplibre-gl.js',
    'https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.1.3/leaflet-maplibre-gl.js',
  ]) {
    await new Promise<void>((ok, fallo) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = () => ok();
      script.onerror = fallo;
      document.head.appendChild(script);
    });
  }
  capa.maplibreGL({ style: 'https://tiles.openfreemap.org/styles/liberty' }).addTo(mapa);
}
void callejero().catch(() =>
  texto('red', 'No se pudo cargar el callejero. El trazado sigue siendo editable.'),
);
