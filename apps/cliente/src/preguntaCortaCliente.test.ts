import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-PREGUNTA-CORTA (F0-8, 16 dic 2026) — todos los países · app Divoox. El seguimiento del pedido y
 * el del viaje ya no cargan todo en cada vuelta: preguntan primero «¿hay algo nuevo?» y cargan
 * cuando algo cambió y cada minuto; el punto del repartidor o del conductor en camino se mueve con
 * cada pregunta. El motor y sus tiempos se prueban en `packages/compartido/src/preguntaCorta.test.ts`.
 */
const leer = (r: string) => readFileSync(join(import.meta.dirname, r), 'utf8');
const pedido = leer('app/order/[id].tsx');
const viaje = leer('app/ride.tsx');

describe('C-PREGUNTA-CORTA · el seguimiento del pedido pregunta primero', () => {
  it('el sondeo es la vuelta de la pregunta corta, con su pedido', () => {
    expect(pedido).toMatch(/useSondeo\(vueltaSeguimiento, 5000, true, true/);
    expect(pedido).toContain(
      '() => preguntaCorta.vuelta({ preguntar: preguntarPedido, cargar: cargarSeguimiento })',
    );
    expect(pedido).not.toMatch(/useSondeo\(cargarSeguimiento\b/);
    expect(pedido).toContain('/datos/pregunta-corta?app=cliente&pedido=');
  });
  it('el repartidor en camino se mueve con cada pregunta, con su hora', () => {
    expect(pedido).toMatch(/const u = r\.activa \? r\.ubicacion : null;/);
    expect(pedido).toMatch(/lat: u\.lat,\s+lng: u\.lng,\s+haceSegundos: u\.haceSegundos,/);
    expect(pedido).toMatch(/if \(u\) \{[\s\S]{0,400}setRecibido\(Date\.now\(\)\);/);
  });
  it('una carga hecha por una acción cuenta como la última', () => {
    const cargar = pedido.slice(pedido.indexOf('const cargarSeguimiento = useCallback('));
    expect(cargar.slice(0, 1200)).toContain("preguntaCorta.cargado('todo')");
  });
});

describe('C-PREGUNTA-CORTA · el viaje del pasajero pregunta primero', () => {
  it('con un viaje abierto, la vuelta es la pregunta corta con su viaje', () => {
    expect(viaje).toMatch(
      /viajeId && !terminado\.current\s+\? preguntaCorta\.vuelta\(\{ preguntar: preguntarViaje, cargar \}\)\s+: true/,
    );
    expect(viaje).toContain('/datos/pregunta-corta?app=cliente&viaje=');
  });
  it('el conductor se mueve en el mapa con cada pregunta', () => {
    expect(viaje).toMatch(
      /conductor: \{ \.\.\.v\.conductor, ubicacion: \{ lat: u\.lat, lng: u\.lng \} \}/,
    );
  });
  it('las dos cargas del viaje cuentan como la última', () => {
    const cargar = viaje.slice(viaje.indexOf('const cargar = useCallback('));
    expect(cargar.slice(0, 2500).match(/preguntaCorta\.cargado\('todo'\)/g)).toHaveLength(2);
  });
});
