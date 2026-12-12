import { describe, expect, it } from 'vitest';
import {
  clasificarLote,
  codigoClasificacion,
  COLORES_GRUPO,
  frasePaquete,
  letraSubgrupo,
  type PaqueteClasificable,
} from './flexClasificar';

// C-FLEX-CLASIFICAR: lote → grupos por corredor → subgrupos seguidos de la ruta.
const CENTRO = { lat: 8.62, lng: -71.65 };

/** n paquetes en línea desde el centro, en un rumbo (grados) y a 0,5 km de distancia entre sí. */
function corredor(prefijo: string, rumboGrados: number, n: number): PaqueteClasificable[] {
  return Array.from({ length: n }, (_, i) => {
    const km = 0.5 * (i + 1);
    const r = (rumboGrados * Math.PI) / 180;
    return {
      id: `${prefijo}-${String(i).padStart(3, '0')}`,
      lat: CENTRO.lat + (km / 111) * Math.cos(r),
      lng: CENTRO.lng + (km / (111 * Math.cos((CENTRO.lat * Math.PI) / 180))) * Math.sin(r),
    };
  });
}

describe('clasificar un lote', () => {
  const lote = [
    ...corredor('norte', 5, 30),
    ...corredor('este', 95, 30),
    ...corredor('sur', 185, 30),
    ...corredor('oeste', 275, 30),
  ];

  it('arma un grupo por corredor, sin mezclar corredores', () => {
    const c = clasificarLote(lote, CENTRO);
    expect(c.grupos).toHaveLength(4);
    for (const g of c.grupos) {
      const ids = g.subgrupos.flatMap((s) => s.paqueteIds);
      expect(ids).toHaveLength(30);
      expect(new Set(ids.map((id) => id.split('-')[0])).size).toBe(1);
    }
    expect(c.grupos.map((g) => g.codigo)).toEqual(['G1', 'G2', 'G3', 'G4']);
    expect(c.grupos.map((g) => g.color)).toEqual(COLORES_GRUPO.slice(0, 4));
  });

  it('cada subgrupo es un tramo SEGUIDO de la ruta del grupo (1–20 = A, 21–30 = B)', () => {
    const c = clasificarLote(lote, CENTRO);
    for (const g of c.grupos) {
      expect(g.subgrupos.map((s) => s.letra)).toEqual(['A', 'B']);
      expect(g.subgrupos.map((s) => s.paqueteIds.length)).toEqual([20, 10]);
      // En un corredor recto, la ruta va del más cercano al más lejano: A son los 20 primeros.
      const a = g.subgrupos[0]!.paqueteIds.map((id) => Number(id.split('-')[1]));
      expect(a).toEqual(Array.from({ length: 20 }, (_, i) => i));
    }
  });

  it('cada paquete queda en un solo lugar y nadie se pierde', () => {
    const c = clasificarLote(lote, CENTRO);
    const todos = c.grupos.flatMap((g) => g.subgrupos.flatMap((s) => s.paqueteIds));
    expect(todos).toHaveLength(lote.length);
    expect(new Set(todos).size).toBe(lote.length);
  });

  it('fuera del radio y sin ubicación no entran a ningún grupo', () => {
    const c = clasificarLote(
      [
        ...corredor('norte', 5, 3),
        { id: 'lejos', lat: 10.5, lng: -66.9 },
        { id: 'sin', lat: null, lng: null },
      ],
      CENTRO,
    );
    expect(c.fueraDeZona).toEqual(['lejos']);
    expect(c.sinUbicacion).toEqual(['sin']);
    expect(c.grupos.flatMap((g) => g.subgrupos.flatMap((s) => s.paqueteIds))).toHaveLength(3);
  });

  it('un corredor más grande que el máximo se parte en dos grupos', () => {
    const c = clasificarLote(corredor('norte', 5, 150), CENTRO, { maxPorGrupo: 100, radioKm: 100 });
    expect(c.grupos.map((g) => g.subgrupos.flatMap((s) => s.paqueteIds).length)).toEqual([100, 50]);
  });

  it('el mismo lote da siempre la misma clasificación', () => {
    const a = clasificarLote(lote, CENTRO);
    const b = clasificarLote([...lote].reverse(), CENTRO);
    expect(b).toEqual(a);
  });

  it('el corredor del norte no se parte en dos por pasar de 359° a 0°', () => {
    const c = clasificarLote([...corredor('a', 355, 10), ...corredor('b', 3, 10)], CENTRO);
    expect(c.grupos).toHaveLength(1);
  });

  it('código grande, letras y frase en voz alta', () => {
    expect(codigoClasificacion(2, 'B', 7)).toBe('G2-B·07');
    expect([0, 1, 7, 8, 13, 23, 24, 25].map(letraSubgrupo)).toEqual([
      'A',
      'B',
      'H',
      'J',
      'P',
      'Z',
      'AA',
      'AB',
    ]);
    expect(frasePaquete({ grupo: 2, letra: 'B', posicion: 7, color: '#1565C0' }, 'es')).toBe(
      'Grupo 2, azul. Bolsa B. Número 7.',
    );
    expect(frasePaquete({ grupo: 2, letra: 'B', posicion: 7, color: '#1565C0' }, 'en')).toBe(
      'Group 2, blue. Bag B. Number 7.',
    );
  });
});
