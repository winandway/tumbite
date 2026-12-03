import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-router', () => ({ router: { push: vi.fn() } }));
vi.mock('@tumbite/movil', () => ({ useSesion: () => ({}) }));

/**
 * C-TOQUE-MIENTRAS-CARGA (2 dic 2026) — todos los países. Un toque que necesita cuenta, hecho mientras
 * la sesión guardada todavía se confirma, ya no manda a «Entrar» a quien tiene la sesión abierta: espera
 * y se hace al llegar la cuenta. Comprobado en ROJO: la vuelta 10 de 20 del recorrido de Comida tocó el
 * corazón en ese instante y no se guardó nada.
 */
const { decidirConCuenta } = await import('./toqueConCuenta');
const leer = (r: string) => readFileSync(join(import.meta.dirname, r), 'utf8');

describe('C-TOQUE-MIENTRAS-CARGA', () => {
  it('con cuenta se hace ya; mientras carga espera; sin cuenta va a entrar', () => {
    expect(decidirConCuenta({ conCuenta: true, cargando: true })).toBe('ahora');
    expect(decidirConCuenta({ conCuenta: false, cargando: true })).toBe('esperar');
    expect(decidirConCuenta({ conCuenta: false, cargando: false })).toBe('entrar');
  });
  it('el corazón y el pedido en grupo pasan por useConCuenta, nunca por «sin usuario → Entrar»', () => {
    for (const r of [
      'app/restaurants.tsx',
      'app/restaurant/[id].tsx',
      'app/store/[id].tsx',
      'inicio/useFavoritos.ts',
    ]) {
      const s = leer(r);
      expect(s, r).toContain('useConCuenta()');
      expect(s, r).not.toMatch(/if \(!(usuario|conSesion)\) \{\s*router\.push\('\/sign-in'\)/);
    }
  });
});
