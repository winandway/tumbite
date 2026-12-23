import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALTURA_DEL_CONDUCTOR,
  SEGUNDOS_PARA_VOLVER_A_SEGUIR,
  faltaParaVolverASeguir,
  lugarDelConductor,
  ritmoGpsAlFrente,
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
    expect(textoDistanciaNav(1240, 'es')).toBe('1.2 km');
    expect(textoDistanciaNav(1240, 'en')).toBe('1.2 km');
  });
  // C-LETRERO-EN-MILLAS (20 dic 2026, visto al tomar las capturas de Detroit): el letrero del viaje
  // decía «1.8 km» a un conductor de Estados Unidos, mientras la oferta ya le hablaba en millas.
  it('en Estados Unidos el letrero va en pies y millas (C-DISTANCIA-POR-PAIS)', () => {
    expect(textoDistanciaNav(1800, 'en', true)).toBe('1.1 mi');
    expect(textoDistanciaNav(400, 'en', true)).toBe('0.2 mi');
    expect(textoDistanciaNav(120, 'en', true)).toBe('400 ft');
    expect(textoDistanciaNav(5, 'en', true)).toBe('50 ft');
    expect(textoDistanciaNav(1800, 'es', true)).toBe('1.1 mi');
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

// 21 dic 2026: Richard manejó con la app. El mapa iba «a saltos», se torcía y, tras tocarlo y abrir
// Google Maps, se quedó donde aceptó la carrera («la aplicación iba muerta»).
describe('C-MAPA-SIGUE-AL-CONDUCTOR: el mapa se mueve con el carro', () => {
  it('rodando, manda el rumbo del GPS (no el de dos lecturas ni el de la línea)', () => {
    const r = rumboDelConductor({
      antes: A,
      ahora: { lat: 8.6005, lng: -71.65 },
      linea: [B, C],
      rumboAnterior: 10,
      rumboGps: 270,
      velocidad: 8,
    });
    expect(r).toBe(270);
  });
  it('despacio o sin rumbo del GPS (da -1 cuando no sabe), sigue como antes', () => {
    const base = { antes: B, ahora: B, linea: [B, C], rumboAnterior: 0 };
    expect(Math.round(rumboDelConductor({ ...base, rumboGps: 200, velocidad: 0.4 }))).toBe(90);
    expect(Math.round(rumboDelConductor({ ...base, rumboGps: -1, velocidad: 9 }))).toBe(90);
    expect(Math.round(rumboDelConductor({ ...base, rumboGps: null, velocidad: null }))).toBe(90);
  });
  // C-MAPA-CUADRA-AL-ACEPTAR (21 dic 2026, Richard en Novi: «que no empiece como a volverse loco»):
  // parado, el GPS «tiembla» varios metros y cada salto giraba el mapa hacia un lado distinto.
  it('parado (el GPS dice velocidad cero), un salto del GPS no gira el mapa: manda la línea', () => {
    const salto = { lat: B.lat + 0.00008, lng: B.lng };
    const r = rumboDelConductor({
      antes: B,
      ahora: salto,
      linea: [salto, C],
      rumboAnterior: 0,
      rumboGps: 0,
      velocidad: 0,
    });
    expect(Math.round(r)).toBeGreaterThan(80);
    expect(Math.round(r)).toBeLessThan(100);
  });
  it('parado, un tramito corto al salir no tuerce el mapa: manda hacia dónde sigue la calle', () => {
    // 10 m al norte (la entrada) y después 200 m al este: el mapa mira hacia el este, no al norte.
    const salida = { lat: B.lat + 0.00009, lng: B.lng };
    const calle = { lat: salida.lat, lng: salida.lng + 0.0018 };
    const r = rumboDelConductor({
      antes: B,
      ahora: B,
      linea: [B, salida, calle],
      rumboAnterior: 0,
    });
    expect(Math.round(r)).toBeGreaterThan(60);
  });
  it('con un viaje en curso la app abierta lee la posición cada segundo; esperando, cada pocos', () => {
    expect(ritmoGpsAlFrente(true)).toEqual({ navegacion: true, cadaMs: 1000, cadaMetros: 2 });
    const espera = ritmoGpsAlFrente(false);
    expect(espera.navegacion).toBe(false);
    // Nunca más los diez segundos o treinta metros de antes.
    expect(espera.cadaMs).toBeLessThanOrEqual(5000);
    expect(espera.cadaMetros).toBeLessThanOrEqual(10);
  });
  it('la pantalla de inicio pide la posición con ese ritmo y le pasa el rumbo al mapa del viaje', () => {
    const inicio = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(inicio).toContain("ritmoGpsAlFrente(modoGps === 'activo')");
    expect(inicio).not.toMatch(/distanceInterval: 30, timeInterval: 10_000/);
    expect(inicio).toContain('setCurso({ rumbo: p.coords.heading ?? null');
    expect(inicio).toContain('curso={curso}');
  });
});

describe('C-MAPA-VUELVE-A-SEGUIR: si lo suelta, el mapa vuelve solo', () => {
  it('vuelve a seguirlo a los segundos del último toque', () => {
    const t = 1_000_000;
    const todo = SEGUNDOS_PARA_VOLVER_A_SEGUIR * 1000;
    expect(faltaParaVolverASeguir(t, t)).toBe(todo);
    expect(faltaParaVolverASeguir(t, t + 2000)).toBe(todo - 2000);
    expect(faltaParaVolverASeguir(t, t + todo + 5)).toBe(0);
    expect(SEGUNDOS_PARA_VOLVER_A_SEGUIR).toBeLessThanOrEqual(10);
  });
  it('el viaje y la espera vuelven a seguir con el reloj y al regresar a la app', () => {
    const viaje = readFileSync(join(__dirname, 'ViajeActivo.tsx'), 'utf8');
    expect(viaje).toContain('faltaParaVolverASeguir(toqueMapa, Date.now())');
    expect(viaje).toMatch(
      /AppState\.addEventListener\('change', \(e\) => \{\s*if \(e === 'active'\) setSiguiendo\(true\);/,
    );
    const inicio = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(inicio).toContain('faltaParaVolverASeguir(toqueMapaInicio, Date.now())');
    expect(inicio).toMatch(/if \(e === 'active'\) setSigueInicio\(true\);/);
    // Al volver, el mapa recibe la posición de ahora (antes solo se mandaba al servidor).
    expect(inicio).toMatch(/C-MAPA-VUELVE-A-SEGUIR[^\n]*\n\s*setAqui\(/);
  });
});

describe('C-CONDUCTOR-ABAJO: el conductor va abajo, con la calle por delante', () => {
  it('queda en la parte baja de lo que dejan libre el letrero y la hoja', () => {
    const l = lugarDelConductor({ alto: 800, arriba: 80, abajo: 220 });
    // Libre: 500. A 0,7 de arriba: 80 + 350.
    expect(l.y).toBe(Math.round(80 + ALTURA_DEL_CONDUCTOR * 500));
    // El centro de lo que deja libre ese margen cae justo en el conductor.
    expect(Math.round((l.margenArriba + (800 - 220)) / 2)).toBe(l.y);
    expect(ALTURA_DEL_CONDUCTOR).toBeGreaterThan(0.6);
  });
  it('sin alto medido todavía no se sale de la pantalla', () => {
    expect(lugarDelConductor({ alto: 0, arriba: 80, abajo: 220 })).toEqual({
      y: 80,
      margenArriba: 80,
    });
  });
  it('el mapa del viaje usa ese lugar para su margen y para el puntero fijo', () => {
    const mapa = readFileSync(join(__dirname, '..', 'piezas', 'MapaViaje.tsx'), 'utf8');
    expect(mapa).toContain('top: lugar.margenArriba');
    expect(mapa).toContain('top: lugar.y - LADO_PUNTERO / 2');
    expect(mapa).toContain('testID="viaje-mapa-puntero"');
    expect(mapa).toMatch(/export const ANCHO_LINEA = (\d+);/);
    expect(Number(/export const ANCHO_LINEA = (\d+);/.exec(mapa)?.[1])).toBeGreaterThanOrEqual(8);
  });
});
