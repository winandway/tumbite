import { it, expect } from 'vitest';
import { metrosValidos } from './rutas/operacion';
const t = Date.UTC(2026, 11, 19, 12, 1);
const f = { lat: 0, lng: 0, ubicacion_en: '2026-12-19 12:00:00' };
const p = { lat: 0.005, lng: 0, precision: 8, edadMs: 0 };
it('valida solo tramos recientes y ordenados', () => {
  expect(metrosValidos(f, [p], t)).toBeGreaterThan(500);
  expect(metrosValidos(f, [{ ...p, lat: 0.003, edadMs: 20000 }, p], t)).toBeGreaterThan(500);
  expect(metrosValidos(f, [{ ...p, lat: 0.003, edadMs: 20000 }, p], t - 50000)).toBe(0);
});
it.each([
  { lat: 0 },
  { lat: 0.0001 },
  { lat: 0.1 },
  { precision: null },
  { precision: 80 },
  { simulada: true },
  { edadMs: -1 },
  { edadMs: 90001 },
  { edadMs: 59000 },
  { edadMs: 86400001 },
  { leidaEn: 10, enviadaEn: 9 },
])('ignora %j', (x) => {
  expect(metrosValidos(f, [{ ...p, ...x }], t)).toBe(0);
});
it('no acredita un lote repetido ni desordenado', () => {
  expect(metrosValidos(f, [p, p], t)).toBe(0);
  expect(metrosValidos(f, [p, { ...p, edadMs: 1 }], t)).toBe(0);
  expect(metrosValidos({ ...f, ubicacion_en: '2026-12-19 12:01:00' }, [p], t)).toBe(0);
});
