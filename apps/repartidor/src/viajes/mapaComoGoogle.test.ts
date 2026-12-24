import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { estiloMapaManejoDe } from '@tumbite/compartido/src/estiloMapaDivoox';
import { temaMapaManejo } from '@tumbite/compartido/src/temaMapa';
import {
  INCLINACION_MANEJANDO,
  camaraFueraDeLugar,
  suavizarZoom,
  zoomDeManejo,
} from './navegacionLogica';

/**
 * C-MAPA-COMO-GOOGLE (22 dic 2026, Richard tras manejar en Novi con Driver 0.1.160: «el mapa hace
 * zoom, se estira, alarga… Google lo hace… esos movimientos están por defecto en el cerebro de
 * nosotros») — todos los países · Driver. Ficha:
 * docs/investigaciones-rea/2026-12-22-mapa-de-manejo-como-google.md.
 *
 * En sus videos el mapa iba plano, lejos (cada avenida, una raya fina) y claro a las diez de la noche.
 * Este candado falla si alguien quita:
 *  - el zoom que se acerca antes del giro y al llegar, y se aleja en recta y a más velocidad;
 *  - que la cámara se vuelva a poner si quedó plana o en otro zoom (no solo si quedó girada);
 *  - la noche automática del mapa de manejo (por el sol del lugar).
 * Rojo comprobado antes del arreglo: ni zoomDeManejo, ni camaraFueraDeLugar, ni temaMapaManejo.
 */
const leer = (r: string) => readFileSync(join(__dirname, '../../../..', r), 'utf8');
const kmh = (n: number) => n / 3.6;

describe('C-MAPA-COMO-GOOGLE: el zoom se mueve como en Google Maps', () => {
  it('en recta despacio se ve de cerca; rápido, más lejos; en autopista, más todavía', () => {
    const lejos = { metrosAlGiro: 2000, metrosAlPunto: 3000 };
    expect(zoomDeManejo({ velocidad: kmh(20), ...lejos })).toBe(17.5);
    expect(zoomDeManejo({ velocidad: kmh(50), ...lejos })).toBe(17);
    expect(zoomDeManejo({ velocidad: kmh(70), ...lejos })).toBe(16);
    expect(zoomDeManejo({ velocidad: kmh(100), ...lejos })).toBe(15.5);
    // Sin velocidad (GPS sin dato): como despacio.
    expect(zoomDeManejo({ velocidad: null, ...lejos })).toBe(17.5);
  });

  it('se acerca antes de cada giro y al llegar, aunque vaya rápido', () => {
    expect(zoomDeManejo({ velocidad: kmh(70), metrosAlGiro: 120, metrosAlPunto: 3000 })).toBe(18);
    expect(zoomDeManejo({ velocidad: kmh(20), metrosAlGiro: 3000, metrosAlPunto: 140 })).toBe(18);
    expect(zoomDeManejo({ velocidad: kmh(20), metrosAlGiro: 3000, metrosAlPunto: 50 })).toBe(18.5);
  });

  it('el cambio es gradual y sin temblor: nada por menos de medio escalón, nunca de golpe', () => {
    expect(suavizarZoom(17.5, 17.3)).toBe(17.5);
    expect(suavizarZoom(17.5, 15.5)).toBe(16.75);
    expect(suavizarZoom(16.75, 15.5)).toBe(16);
    expect(suavizarZoom(16, 18)).toBe(16.75);
    expect(suavizarZoom(null, 18)).toBe(18);
  });

  it('manejando, la cámara va inclinada como un navegador', () => {
    expect(INCLINACION_MANEJANDO).toBeGreaterThanOrEqual(45);
    expect(INCLINACION_MANEJANDO).toBeLessThanOrEqual(60);
  });
});

describe('C-MAPA-COMO-GOOGLE: la cámara se vuelve a poner si quedó plana o lejos', () => {
  const quiere = { rumbo: 90, inclinacion: 55, zoom: 17.5 };
  it('plana (el mapa de los videos) o en otro zoom: se corrige', () => {
    expect(camaraFueraDeLugar({ heading: 90, pitch: 0, zoom: 17.5 }, quiere)).toBe(true);
    expect(camaraFueraDeLugar({ heading: 90, pitch: 55, zoom: 15.4 }, quiere)).toBe(true);
    expect(camaraFueraDeLugar({ heading: 10, pitch: 55, zoom: 17.5 }, quiere)).toBe(true);
  });
  it('en su sitio (o casi): no se toca', () => {
    expect(camaraFueraDeLugar({ heading: 95, pitch: 50, zoom: 17.2 }, quiere)).toBe(false);
    // Google Maps baja la inclinación máxima de lejos: no se pelea por eso.
    expect(camaraFueraDeLugar({ heading: 90, pitch: 45, zoom: 17.5 }, quiere)).toBe(false);
  });
  it('el mapa del viaje usa las dos piezas', () => {
    const src = leer('apps/repartidor/src/piezas/MapaViaje.tsx');
    expect(src).toMatch(/zoomDeManejo\(/);
    expect(src).toMatch(/suavizarZoom\(/);
    expect(src).toMatch(/camaraFueraDeLugar\(/);
    expect(src).toMatch(/pitch: c\.pitch/);
  });
});

describe('C-MAPA-COMO-GOOGLE: de noche, el mapa de manejo se oscurece solo', () => {
  const novi = { lat: 42.48, lng: -83.47 };
  it('en automático sigue al sol del lugar (las 22:20 en Novi son de noche)', () => {
    const noche = new Date('2026-12-22T03:20:00Z');
    const dia = new Date('2026-12-22T17:00:00Z');
    expect(temaMapaManejo({ ajuste: 'auto', ahora: noche, punto: novi })).toBe('noche');
    expect(temaMapaManejo({ ajuste: 'auto', ahora: dia, punto: novi })).toBe('dia');
    expect(temaMapaManejo({ ajuste: 'claro', ahora: noche, punto: novi })).toBe('dia');
    expect(temaMapaManejo({ ajuste: 'oscuro', ahora: dia, punto: novi })).toBe('noche');
  });
  it('la pieza única lo usa solo en los mapas de manejo', () => {
    const src = leer('packages/movil/src/mapaDivoox.tsx');
    expect(src).toMatch(/useTemaMapaManejo\(/);
  });
  it('de noche, las vías se distinguen: autopista, avenida y calle con su tono', () => {
    const reglas = estiloMapaManejoDe('noche');
    const color = (tipo: string) =>
      reglas.find((r) => r.featureType === tipo && r.elementType === 'geometry.fill')?.stylers[0]
        ?.color;
    const autopista = color('road.highway');
    const avenida = color('road.arterial');
    const calle = color('road.local');
    expect(autopista && avenida && calle).toBeTruthy();
    expect(new Set([autopista, avenida, calle]).size).toBe(3);
    expect(JSON.stringify(reglas)).not.toMatch(/simplified/);
  });
});

describe('Legibilidad de noche y zoom manual de Driver', () => {
  it('cada vía contrasta al menos 3 a 1 con las manzanas y el suelo', () => {
    const reglas = estiloMapaManejoDe('noche');
    const luz = (tipo: string | undefined, elemento: string) => {
      const color = String(
        reglas.find((r) => r.featureType === tipo && r.elementType === elemento)?.stylers[0]?.color,
      );
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
      return [0.2126, 0.7152, 0.0722].reduce((l, p, i) => {
        const c = parseInt(color.slice(1 + i * 2, 3 + i * 2), 16) / 255;
        return l + p * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      }, 0.05);
    };
    const fondo = Math.max(luz(undefined, 'geometry'), luz('landscape.man_made', 'geometry'));
    for (const via of ['road.local', 'road.arterial', 'road.highway']) {
      expect(luz(via, 'geometry.fill') / fondo).toBeGreaterThanOrEqual(3);
      expect(luz(via, 'labels.text.fill') / fondo).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('mantiene ambos controles al seguir al conductor y suma el ajuste al zoom automático', () => {
    const pantalla = leer('apps/repartidor/src/viajes/ViajeActivo.tsx');
    expect(pantalla).toContain('<ZoomViaje');
    const mapa = leer('apps/repartidor/src/piezas/MapaViaje.tsx');
    expect(mapa).toContain('(nav.zoom ?? ZOOM_MANEJANDO) + ajusteZoom');
    expect(mapa).toContain('noche ? AZUL_RUTA : NEGRO');
  });
});
