import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MAX_EDAD_ULTIMA_MS,
  PRECISION_ULTIMA_M,
  recogidaEsAutomatica,
  recogidaDebeRefrescarse,
} from './recogidaGps';

/**
 * C-RECOGIDA-GPS-FRESCA (17 dic 2026, Gerencia) — todos los países, app cliente. En El Vigía tres
 * pedidos seguidos salieron con la recogida a 1,6 km de la clienta, el mismo punto idéntico: la app
 * ponía la última ubicación conocida del teléfono (hasta 10 min, sin mirar su precisión) y, si la
 * lectura nueva no llegaba en 8 s, el punto viejo se quedaba en silencio; el borrador también lo
 * guardaba. Ahora: la última conocida solo si es de menos de 2 min y precisa; la recogida que salió
 * del GPS (no la que la persona eligió) se vuelve a leer al reabrir el borrador.
 */
describe('C-RECOGIDA-GPS-FRESCA', () => {
  it('la última ubicación conocida solo vale si es reciente y precisa', () => {
    expect(MAX_EDAD_ULTIMA_MS).toBeLessThanOrEqual(2 * 60_000);
    expect(PRECISION_ULTIMA_M).toBeLessThanOrEqual(100);
  });
  it('la recogida automática: la marcada «gps», o la vieja sin marca y sin referencia', () => {
    expect(recogidaEsAutomatica('gps', '')).toBe(true);
    expect(recogidaEsAutomatica('', '')).toBe(true);
    expect(recogidaEsAutomatica('', 'portón azul')).toBe(false);
    expect(recogidaEsAutomatica('manual', '')).toBe(false);
  });
  it('se vuelve a leer solo si el punto nuevo está a más de 50 m', () => {
    const a = { lat: 8.6188, lng: -71.649 };
    expect(recogidaDebeRefrescarse(a, { lat: 8.615, lng: -71.6627 })).toBe(true);
    expect(recogidaDebeRefrescarse(a, { lat: 8.61882, lng: -71.64901 })).toBe(false);
  });
  const fuente = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
  it('ubicacion.ts pide precisión alta y exige edad y precisión a la última conocida', () => {
    const u = fuente('ubicacion.ts');
    expect(u).toContain('requiredAccuracy: PRECISION_ULTIMA_M');
    expect(u).toContain('maxAge: MAX_EDAD_ULTIMA_MS');
    expect(u).not.toContain('maxAge: 10 * 60_000');
    expect(u).toContain('Location.Accuracy.High');
  });
  it('antes de pagar se abre el mapa con el pin y el botón dice «Confirmar recogida»', () => {
    const p = fuente('viajes/PedirMoto.tsx');
    expect(p).toContain('recogidaConfirmada !== puntoRecogidaClave');
    for (const f of ['PuntoExacto.tsx', 'PuntoExacto.web.tsx'])
      expect(fuente(f)).toContain("tipo === 'encuentro' ? t.confirmarRecogida : t.confirmar");
  });
  it('el formulario marca de dónde salió la recogida y refresca la automática del borrador', () => {
    const p = fuente('viajes/PedirMoto.tsx');
    expect(p).toContain("recogidaOrigen: ''");
    expect(p).toContain('recogidaEsAutomatica(');
    expect(p).toContain('recogidaDebeRefrescarse(');
  });
});
