import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  encuadreDeEtapa,
  metrosDeLinea,
  proximaManiobra,
  recortarRuta,
  rumboDelConductor,
  textoDistanciaNav,
  textoMinutosNav,
} from './navegacionLogica';

// C-VIAJE-MAPA-COMPLETO (20 dic 2026): la pantalla del viaje es el mapa, y el mapa sigue al conductor.
// Una L por las calles de El Vigía: 500 m al norte y 300 m al este.
const A = { lat: 8.6, lng: -71.65 };
const B = { lat: 8.6045, lng: -71.65 };
const C = { lat: 8.6045, lng: -71.64727 };
const L = [A, B, C];

describe('C-VIAJE-MAPA-COMPLETO: la línea se borra por donde ya pasó', () => {
  it('recorta la línea desde el punto más cercano al conductor', () => {
    const yo = { lat: 8.60225, lng: -71.65002 };
    const r = recortarRuta(L, yo);
    expect(r).not.toBeNull();
    expect(r?.[0]?.lat).toBeCloseTo(8.60225, 4);
    expect(Math.round(metrosDeLinea(r ?? []) / 10) * 10).toBe(550);
  });
  it('ya en el segundo tramo, el primero no se dibuja', () => {
    const r = recortarRuta(L, { lat: 8.6045, lng: -71.649 });
    expect(r?.length).toBe(2);
    expect(metrosDeLinea(r ?? [])).toBeLessThan(200);
  });
  it('sin línea o sin conductor, queda lo que había', () => {
    expect(recortarRuta(null, A)).toBeNull();
    expect(recortarRuta(L, null)).toEqual(L);
  });
});

describe('C-VIAJE-MAPA-COMPLETO: el letrero dice la próxima vuelta y a cuántos metros', () => {
  it('antes de la esquina: gira a la derecha, a unos 250 m', () => {
    const m = proximaManiobra(recortarRuta(L, { lat: 8.60225, lng: -71.65 }));
    expect(m?.tipo).toBe('derecha');
    expect(m?.metros).toBeGreaterThan(220);
    expect(m?.metros).toBeLessThan(280);
  });
  it('una vuelta a la izquierda se dice a la izquierda', () => {
    const m = proximaManiobra([A, B, { lat: 8.6045, lng: -71.653 }]);
    expect(m?.tipo).toBe('izquierda');
  });
  it('sin más vueltas: sigue recto hasta el final', () => {
    const m = proximaManiobra(recortarRuta(L, { lat: 8.6045, lng: -71.649 }));
    expect(m?.tipo).toBe('recto');
  });
  it('a menos de 40 m del final: llegada', () => {
    expect(proximaManiobra([{ lat: 8.6045, lng: -71.6475 }, C])?.tipo).toBe('llegada');
  });
  it('una curva suave de la misma calle no es una vuelta', () => {
    const curva = [
      A,
      { lat: 8.602, lng: -71.6499 },
      { lat: 8.604, lng: -71.6496 },
      { lat: 8.606, lng: -71.6491 },
    ];
    expect(proximaManiobra(curva)?.tipo).toBe('recto');
  });
  it('sin línea no hay maniobra', () => {
    expect(proximaManiobra(null)).toBeNull();
  });
});

describe('C-VIAJE-MAPA-COMPLETO: el mapa mira hacia donde va el conductor', () => {
  it('si se movió, el rumbo es el de su movimiento', () => {
    const r = rumboDelConductor({
      antes: A,
      ahora: { lat: 8.6005, lng: -71.65 },
      linea: null,
      rumboAnterior: 90,
    });
    expect(Math.round(r)).toBe(0);
  });
  it('quieto, mira hacia donde sigue la línea', () => {
    const r = rumboDelConductor({ antes: B, ahora: B, linea: [B, C], rumboAnterior: 0 });
    expect(Math.round(r)).toBe(90);
  });
  it('quieto y sin línea, conserva el rumbo que traía', () => {
    expect(rumboDelConductor({ antes: A, ahora: A, linea: null, rumboAnterior: 123 })).toBe(123);
  });
});

describe('C-VIAJE-MAPA-COMPLETO: el mapa encuadra solo el tramo de ahora', () => {
  const origen = { lat: 8.62, lng: -71.65 };
  const destino = { lat: 8.624, lng: -71.672 };
  it('yendo a recoger no entra el destino', () => {
    expect(encuadreDeEtapa({ estado: 'asignado', origen, destino, parada: null })).toEqual({
      punto: origen,
      tipo: 'recogida',
    });
  });
  it('esperando al pasajero, sigue en la recogida', () => {
    expect(encuadreDeEtapa({ estado: 'conductor_llego', origen, destino, parada: null }).tipo).toBe(
      'recogida',
    );
  });
  it('con el pasajero a bordo, el destino', () => {
    expect(encuadreDeEtapa({ estado: 'en_curso', origen, destino, parada: null })).toEqual({
      punto: destino,
      tipo: 'destino',
    });
  });
  it('con una parada pendiente, la parada', () => {
    const parada = { lat: 8.621, lng: -71.66 };
    expect(encuadreDeEtapa({ estado: 'en_curso', origen, destino, parada })).toEqual({
      punto: parada,
      tipo: 'parada',
    });
  });
});

describe('C-VIAJE-MAPA-COMPLETO: distancias y minutos como se leen manejando', () => {
  it('metros redondeados de 10 en 10 y kilómetros con un decimal', () => {
    expect(textoDistanciaNav(247, 'es')).toBe('250 m');
    expect(textoDistanciaNav(7, 'es')).toBe('10 m');
    expect(textoDistanciaNav(1240, 'es')).toBe('1,2 km');
    expect(textoDistanciaNav(1240, 'en')).toBe('1.2 km');
  });
  // C-LETRERO-EN-MILLAS (20 dic 2026, visto al tomar las capturas de Detroit): el letrero del viaje
  // decía «1.8 km» a un conductor de Estados Unidos, mientras la oferta ya le hablaba en millas.
  it('en Estados Unidos el letrero va en pies y millas (C-DISTANCIA-POR-PAIS)', () => {
    expect(textoDistanciaNav(1800, 'en', true)).toBe('1.1 mi');
    expect(textoDistanciaNav(400, 'en', true)).toBe('0.2 mi');
    expect(textoDistanciaNav(120, 'en', true)).toBe('400 ft');
    expect(textoDistanciaNav(5, 'en', true)).toBe('50 ft');
    expect(textoDistanciaNav(1800, 'es', true)).toBe('1,1 mi');
  });
  it('la pantalla del viaje decide la unidad por el país de la zona del conductor', () => {
    const viaje = readFileSync(join(__dirname, 'ViajeActivo.tsx'), 'utf8');
    const inicio = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(viaje).toMatch(/const enMillas = usaMillas\(pais, idioma\);/);
    expect(viaje).not.toMatch(/textoDistanciaNav\([^)]*idiomaCorto\)/);
    expect(inicio).toMatch(
      /<ViajeActivo[\s\S]{0,200}pais=\{paisDelCodigoZona\(estado\?\.zonaId\)\}/,
    );
  });
  it('los minutos nunca bajan de uno', () => {
    expect(textoMinutosNav(20)).toBe('1 min');
    expect(textoMinutosNav(400)).toBe('7 min');
  });
});
