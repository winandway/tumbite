import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ESPERA_REINTENTO_MS,
  ESPERA_REPEDIR_MS,
  REINTENTOS_MAXIMOS,
  RUTA_VACIA,
  type EstadoRuta,
  claveDeEtapa,
  debePedirRuta,
  decodificarPolilinea,
  distanciaALinea,
} from './rutaMapaLogica';

/**
 * C-RUTA-AL-PASAJERO (17 dic 2026) — todos los países · Driver (Android). Al aceptar, la ruta por las
 * calles hasta el pasajero se dibuja de una vez; se pide UNA vez por etapa y solo se repite si el
 * conductor se salió de la ruta, porque cada consulta cuesta megas y dinero.
 */
const ELVIGIA = { lat: 8.6219, lng: -71.6506 };
// El ejemplo de la documentación de Google: (38.5,-120.2) (40.7,-120.95) (43.252,-126.453).
const LINEA_GOOGLE = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';

describe('decodificarPolilinea', () => {
  it('decodifica el ejemplo oficial de Google', () => {
    expect(decodificarPolilinea(LINEA_GOOGLE)).toEqual([
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ]);
  });
  it('texto vacío o dañado: lista vacía, nunca una excepción', () => {
    expect(decodificarPolilinea('')).toEqual([]);
    expect(decodificarPolilinea('_p~iF')).toEqual([]);
    expect(decodificarPolilinea('¡¡¡')).toEqual([]);
  });
});

describe('distanciaALinea', () => {
  const linea = [
    { lat: 8.62, lng: -71.65 },
    { lat: 8.63, lng: -71.65 },
  ];
  it('sobre la línea es cero y a 111 m al este son unos 110 m', () => {
    expect(distanciaALinea({ lat: 8.625, lng: -71.65 }, linea)).toBeLessThan(1);
    const al_este = distanciaALinea({ lat: 8.625, lng: -71.649 }, linea);
    expect(al_este).toBeGreaterThan(100);
    expect(al_este).toBeLessThan(120);
  });
  it('pasado el final, cuenta hasta el extremo (no la recta infinita)', () => {
    expect(distanciaALinea({ lat: 8.64, lng: -71.65 }, linea)).toBeGreaterThan(1000);
  });
  it('sin línea, infinito', () => {
    expect(distanciaALinea(ELVIGIA, [])).toBe(Infinity);
  });
});

describe('claveDeEtapa', () => {
  it('asignado y conductor_llego son la misma etapa (la recogida)', () => {
    expect(claveDeEtapa('v1', 'asignado', -1, false)).toBe(
      claveDeEtapa('v1', 'conductor_llego', -1, false),
    );
  });
  it('en curso: cada parada y el destino son etapas distintas, y cada viaje la suya', () => {
    const claves = new Set([
      claveDeEtapa('v1', 'asignado', -1, false),
      claveDeEtapa('v1', 'en_curso', -1, false),
      claveDeEtapa('v1', 'en_curso', 0, true),
      claveDeEtapa('v1', 'en_curso', 1, true),
      claveDeEtapa('v2', 'asignado', -1, false),
    ]);
    expect(claves.size).toBe(5);
  });
});

describe('debePedirRuta · una consulta por etapa', () => {
  const linea = [
    { lat: 8.62, lng: -71.65 },
    { lat: 8.63, lng: -71.65 },
  ];
  const clave = 'v1|recogida';
  const base = { mapaDeGoogle: true, yo: { lat: 8.625, lng: -71.65 }, clave, ahora: 1_000_000 };
  const conLinea = (pedidaEn: number): EstadoRuta => ({ clave, linea, pedidaEn, fallos: 0 });

  it('recién aceptado, con ubicación: se pide ya (de una vez)', () => {
    expect(debePedirRuta({ ...base, estado: RUTA_VACIA })).toBe(true);
  });
  it('sin ubicación todavía: no se pide', () => {
    expect(debePedirRuta({ ...base, yo: null, estado: RUTA_VACIA })).toBe(false);
  });
  it('iPhone y web no piden: la ruta de Google no se dibuja sobre el mapa de Apple ni el de OSM', () => {
    // iPhone sin su llave y la web: no es el mapa de Google.
    expect(debePedirRuta({ ...base, mapaDeGoogle: false, estado: RUTA_VACIA })).toBe(false);
  });
  it('con la línea de esta etapa y sobre la ruta, NO se vuelve a pedir (ni pasado el rato)', () => {
    expect(debePedirRuta({ ...base, estado: conLinea(base.ahora - 10_000) })).toBe(false);
    expect(debePedirRuta({ ...base, estado: conLinea(base.ahora - 10 * ESPERA_REPEDIR_MS) })).toBe(
      false,
    );
  });
  it('cambia la etapa (llegó y sube el pasajero): se pide la nueva enseguida', () => {
    expect(
      debePedirRuta({ ...base, clave: 'v1|destino', estado: conLinea(base.ahora - 1_000) }),
    ).toBe(true);
  });
  it('se salió de la ruta (más de 150 m): se repite, pero no antes de 90 s', () => {
    const fuera = { lat: 8.625, lng: -71.6475 }; // ~280 m al este
    expect(debePedirRuta({ ...base, yo: fuera, estado: conLinea(base.ahora - 30_000) })).toBe(
      false,
    );
    expect(
      debePedirRuta({ ...base, yo: fuera, estado: conLinea(base.ahora - ESPERA_REPEDIR_MS) }),
    ).toBe(true);
  });
  it('si no llegó línea (sin señal, sin tope): reintenta cada minuto, tres veces como mucho', () => {
    const sin = (fallos: number, hace: number): EstadoRuta => ({
      clave,
      linea: null,
      pedidaEn: base.ahora - hace,
      fallos,
    });
    expect(debePedirRuta({ ...base, estado: sin(1, 10_000) })).toBe(false);
    expect(debePedirRuta({ ...base, estado: sin(1, ESPERA_REINTENTO_MS) })).toBe(true);
    expect(
      debePedirRuta({ ...base, estado: sin(REINTENTOS_MAXIMOS, 10 * ESPERA_REINTENTO_MS) }),
    ).toBe(false);
  });
});

describe('Driver usa la ruta en el viaje activo y el mapa la dibuja', () => {
  const viaje = readFileSync(join(import.meta.dirname, 'ViajeActivo.tsx'), 'utf8');
  const mapa = readFileSync(join(import.meta.dirname, '..', 'piezas', 'Mapa.tsx'), 'utf8');
  const gancho = readFileSync(join(import.meta.dirname, 'useRutaMapa.ts'), 'utf8');

  it('el viaje activo llama al gancho ANTES de cualquier salida anticipada y le pasa la ruta al mapa', () => {
    const iGancho = viaje.indexOf('useRutaMapa({');
    const iSalida = viaje.indexOf("if ((viaje.estado === 'terminado'");
    expect(iGancho).toBeGreaterThan(0);
    expect(iGancho).toBeLessThan(iSalida);
    // C-VIAJE-MAPA-COMPLETO (20 dic 2026): la línea va al mapa de pantalla completa.
    expect(viaje).toContain('ruta={rutaCalles.linea}');
    // Mientras llega la línea por calles: la recta del conductor a donde va, no recogida → destino.
    const mapaViaje = readFileSync(
      join(import.meta.dirname, '..', 'piezas', 'MapaViaje.tsx'),
      'utf8',
    );
    expect(mapaViaje).toMatch(
      /ruta && ruta\.length >= 2 \? recortarRuta\(ruta, yo\) : yo \? \[yo, punto\] : null/,
    );
  });
  it('el mapa dibuja la ruta dada y, sin ella, la de siempre', () => {
    expect(mapa).toMatch(/rutaDada \?\? \(restaurante && casa \? \[restaurante, casa\] : null\)/);
  });
  it('el gancho pide al servidor la ruta del viaje con la ubicación y nunca lanza', () => {
    expect(gancho).toContain('/ruta-mapa?lat=');
    expect(gancho).toContain('.catch(');
    expect(gancho).toContain('debePedirRuta');
  });
});
