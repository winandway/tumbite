import { datosPais } from './pais/paises';
import { puntoEnPoligonoOBorde, validarPoligono, type Poligono } from './territorio';

// Solo para ensayo. Centro GeoNames 3668614 (CC BY 4.0), DIVIPOLA 47001.
// Los vértices son manuales, no constituyen el límite administrativo ni cobertura publicada.
export const santaMarta = {
  id: 'CO-MAG-SANTA-MARTA',
  pais: 'CO',
  departamento: 'Magdalena',
  divipola: '47001',
  nombre: 'Santa Marta',
  lat: 11.24348,
  lng: -74.20835,
  areaId: 'area-co-mag-santa-marta-piloto',
  poligono: [
    [-74.214, 11.248],
    [-74.2, 11.248],
    [-74.19, 11.239],
    [-74.194, 11.228],
    [-74.207, 11.228],
    [-74.213, 11.238],
  ] as Poligono,
} as const;

export function contextoSantaMarta(
  lat: number,
  lng: number,
  poligono: Poligono = santaMarta.poligono,
) {
  const pais = datosPais(santaMarta.pais);
  if (!pais || validarPoligono(poligono)) throw new Error('Revisar país y polígono del piloto');
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    throw new Error('Coordenadas inválidas');
  return {
    paisServicio: pais.iso,
    zonaId: santaMarta.id,
    moneda: pais.monedaCobro,
    zonaHoraria: pais.zonaHoraria,
    prefijo: pais.prefijo,
    // Solo para el borrador. Tolerancia de redondeo en grados, limitada al segmento.
    dentroDelBorrador:
      puntoEnPoligonoOBorde(lat, lng, poligono) ||
      poligono.some(([x, y], i) => {
        const [u, v] = poligono[(i + 1) % poligono.length]!;
        const dx = u - x,
          dy = v - y;
        const t = Math.max(0, Math.min(1, ((lng - x) * dx + (lat - y) * dy) / (dx * dx + dy * dy)));
        return Math.hypot(lng - x - t * dx, lat - y - t * dy) <= 1e-12;
      }),
    aceptaPedidos: false as const,
  };
}
