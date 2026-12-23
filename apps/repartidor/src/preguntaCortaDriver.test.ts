import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-PREGUNTA-CORTA (F0-7, 16 dic 2026) — todos los países · Driver. El inicio ya no carga todo cada
 * 5 s: cada vuelta pregunta primero «¿hay algo nuevo para mí?» y solo carga lo que toca (el motor y
 * sus tiempos se prueban en `packages/compartido/src/preguntaCorta.test.ts`, con el tiempo hasta que
 * aparece la oferta antes y después). Con la pregunta apagada en el servidor, la vuelta es la de
 * siempre, sin actualizar la app.
 */
const inicio = readFileSync(join(import.meta.dirname, 'Inicio.tsx'), 'utf8');
const desde = inicio.indexOf('const cargar = useCallback(');
const cargar = inicio.slice(desde, inicio.indexOf('[api, recargarPanel, preguntaCorta]', desde));

describe('C-PREGUNTA-CORTA · Driver pregunta primero si hay algo nuevo', () => {
  it('el sondeo del inicio es la vuelta de la pregunta corta, como app «driver»', () => {
    expect(inicio).toMatch(/useSondeo\(preguntaCorta\.vuelta, 5000, true, true/);
    expect(inicio).not.toMatch(/useSondeo\(cargar\b/);
    expect(inicio).toContain("'/datos/pregunta-corta?app=driver'");
  });

  it('servicios y Flex van al cargar todo o vivo; la billetera solo al cargar todo', () => {
    expect(desde).toBeGreaterThan(0);
    expect(cargar).toMatch(/if \(vivo\) void recargarPanel\(\)/);
    expect(cargar).toMatch(/if \(vivo\)\s+api\s+\.pedir<\{ rutas: RutaFlexInicio\[\] \}>/);
    expect(cargar).toMatch(/if \(todo\)\s*\{?\s*setBilletera\(/);
  });

  it('el estado, las ofertas y el viaje van en las dos cargas', () => {
    for (const ruta of [
      '/datos/repartidor/estado',
      '/datos/repartidor/ofertas',
      '/datos/conductor/operaciones/actual',
      '/datos/conductor/operaciones/ofertas',
    ])
      expect(cargar, ruta).toContain(`'${ruta}'`);
  });

  it('una carga hecha por una acción, un aviso o al volver al frente cuenta como la última', () => {
    expect(cargar).toContain('preguntaCorta.cargado(alcance)');
    // Quien llama a `cargar()` sin decir nada carga todo, como antes.
    expect(cargar).toMatch(/async \(alcance: AlcanceCarga = 'todo'\)/);
  });

  it('la billetera se lee al abrir su pantalla', () => {
    const efecto = inicio.slice(inicio.indexOf("if (vista !== 'billetera') return;"));
    expect(efecto.slice(0, 600)).toMatch(/\.pedir<Billetera>\('GET', '\/datos\/billetera'\)/);
  });
});
