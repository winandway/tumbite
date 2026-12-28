import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MS_REPREGUNTAR_TRAS_ACEPTAR } from '../cargaViva';
import { MS_REPREGUNTAR_AVISO } from './aceptarOferta';
import {
  MS_REPETIR_CAMARA,
  camaraDesviada,
  hayQueRecalcularRumbo,
  rumboDelConductor,
} from './navegacionLogica';

/**
 * C-MAPA-CUADRA-AL-ACEPTAR (21 dic 2026, Richard en Novi): al aceptar con el carro quieto el mapa
 * quedó con el norte arriba y la línea saliendo por detrás; tuvo que tocar «centrar».
 */
const yo = { lat: 42.5153, lng: -83.4647 };
const alSur = [yo, { lat: 42.5133, lng: -83.4647 }, { lat: 42.51, lng: -83.4647 }];

describe('C-MAPA-CUADRA-AL-ACEPTAR', () => {
  it('quieto, cuando llega la línea se vuelve a calcular el rumbo', () => {
    const antes = { p: yo, ruta: null };
    expect(hayQueRecalcularRumbo(antes, yo, alSur)).toBe(true);
    expect(hayQueRecalcularRumbo({ p: yo, ruta: alSur }, yo, alSur)).toBe(false);
    expect(hayQueRecalcularRumbo({ p: null, ruta: null }, null, alSur)).toBe(false);
  });

  it('con la línea hacia el sur, el carro mira al sur (no al norte)', () => {
    const r = rumboDelConductor({ antes: yo, ahora: yo, linea: alSur, rumboAnterior: 0 });
    expect(Math.round(r)).toBe(180);
  });

  it('la cámara se repite después de cargar el mapa (el primer giro se pierde en Android)', () => {
    expect(MS_REPETIR_CAMARA.length).toBeGreaterThanOrEqual(2);
    const fuente = readFileSync(join(__dirname, '..', 'piezas', 'MapaViaje.tsx'), 'utf8');
    expect(fuente).toContain('hayQueRecalcularRumbo(nav, yo, ruta)');
    expect(fuente).toMatch(/MS_REPETIR_CAMARA\.map/);
    expect(fuente).toMatch(/margen\.abajo, repetirCamara\]\)/);
  });

  it('la cámara que quedó con el norte arriba y el carro mirando al este se corrige sola', () => {
    expect(camaraDesviada(0, 85)).toBe(true);
    expect(camaraDesviada(359, 3)).toBe(false);
    expect(camaraDesviada(180, 175)).toBe(false);
    const fuente = readFileSync(join(__dirname, '..', 'piezas', 'MapaViaje.tsx'), 'utf8');
    expect(fuente).toMatch(/getCamera\(\)/);
    // C-MAPA-COMO-GOOGLE (22 dic 2026): la misma corrección mira también la inclinación y el zoom.
    expect(fuente).toMatch(
      /camaraFueraDeLugar\(\s*\{ heading: c\.heading, pitch: c\.pitch, zoom: c\.zoom \}/,
    );
    expect(fuente).toMatch(/e === 'active'\) setRepetirCamara/);
  });

  it('si al aceptar la primera lectura no trae el viaje, la app vuelve a preguntar enseguida', () => {
    const inicio = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');
    // C-ACEPTAR-NO-SE-PEGA: los mismos ratos, y sigue preguntando mientras no se sepa de quién es.
    expect(MS_REPREGUNTAR_AVISO.slice(0, 3)).toEqual([...MS_REPREGUNTAR_TRAS_ACEPTAR]);
    expect(inicio).toMatch(/MS_REPREGUNTAR_AVISO\.forEach/);
    // En duda (C-ACEPTAR-NO-SE-CUELGA) pregunta al cortarse, al volver y una última vez: su prueba está allí.
    expect(inicio).toMatch(/a\?\.id === id && a\.tipo === 'confirmado'\) void cargar\(\)/);
  });
});
