import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-PREGUNTA-CORTA (F0-8, 16 dic 2026) — todos los países · Divoox Merchant. El inicio ya no carga
 * todo cada 5 s: cada vuelta pregunta primero «¿hay algo nuevo para mí?»; los pedidos van cuando
 * algo cambió y cada minuto (esa carga anota la señal del local); el local y su menú, cada cinco
 * minutos o cuando algo cambió. El motor y sus tiempos se prueban en
 * `packages/compartido/src/preguntaCorta.test.ts`.
 */
const inicio = readFileSync(join(import.meta.dirname, 'Inicio.tsx'), 'utf8');
const desde = inicio.indexOf('const cargar = useCallback(');
const cargar = inicio.slice(desde, inicio.indexOf('[api, preguntaCorta]', desde));

describe('C-PREGUNTA-CORTA · Merchant pregunta primero si hay algo nuevo', () => {
  it('el sondeo del inicio es la vuelta de la pregunta corta, como app «restaurante»', () => {
    expect(inicio).toMatch(/useSondeo\(vuelta, 5000, true, true/);
    expect(inicio).toContain('() => preguntaCorta.vuelta({ preguntar, cargar })');
    expect(inicio).not.toMatch(/useSondeo\(cargar\b/);
    expect(inicio).toContain("'/datos/pregunta-corta?app=restaurante'");
  });

  it('los pedidos van en las dos cargas; el local y su menú, solo al cargar todo', () => {
    expect(desde).toBeGreaterThan(0);
    expect(cargar).toContain("'/datos/restaurante/pedidos'");
    expect(cargar).toMatch(
      /alcance === 'todo'\s+\? api\.pedir<[^>]+>\(\s+'GET',\s+'\/datos\/mi-restaurante'/,
    );
  });

  it('una carga hecha por una acción cuenta como la última, y sin decir nada carga todo', () => {
    expect(cargar).toContain('preguntaCorta.cargado(alcance)');
    expect(cargar).toMatch(/async \(alcance: AlcanceCarga = 'todo'\)/);
  });
});
