import { describe, expect, it } from 'vitest';
import { unirRespuestas } from './celdas';

/**
 * C-COLAS-DE-TODOS-LOS-ESTADOS — la página siguiente de una lista del equipo: el cursor que vuelve al
 * panel guarda el de cada base, y la base que ya terminó no vuelve a aparecer.
 */
const leer = (c: unknown) =>
  JSON.parse(
    atob(String(c).slice('celdas~'.length).replace(/-/g, '+').replace(/_/g, '/')),
  ) as Record<string, string>;

describe('C-COLAS-DE-TODOS-LOS-ESTADOS: el cursor de cada base', () => {
  it('junta el cursor de la central y el del estado en uno solo', () => {
    const r = unirRespuestas([
      { celda: 'CENTRAL', cuerpo: { lista: [{ id: 'a' }], siguiente: '2026-12-18|a' } },
      { celda: 'VE-CAR', cuerpo: { lista: [{ id: 'b' }], siguiente: '2026-12-17|b' } },
    ]) as { lista: unknown[]; siguiente: string };
    expect(r.lista).toHaveLength(2);
    expect(r.siguiente.startsWith('celdas~')).toBe(true);
    expect(leer(r.siguiente)).toEqual({ CENTRAL: '2026-12-18|a', 'VE-CAR': '2026-12-17|b' });
  });
  it('la base que terminó (sin siguiente) sale del cursor; si todas terminaron, no hay más', () => {
    const una = unirRespuestas([
      { celda: 'CENTRAL', cuerpo: { lista: [], siguiente: null } },
      { celda: 'VE-CAR', cuerpo: { lista: [{ id: 'b' }], siguiente: 'x|b' } },
    ]) as { siguiente: string };
    expect(leer(una.siguiente)).toEqual({ 'VE-CAR': 'x|b' });
    // La página de una sola base también vuelve envuelta (si no, la siguiente iría a todas).
    const sola = unirRespuestas([
      { celda: 'VE-CAR', cuerpo: { lista: [{ id: 'c' }], siguiente: 'y|c' } },
    ]) as { siguiente: string };
    expect(leer(sola.siguiente)).toEqual({ 'VE-CAR': 'y|c' });
    const fin = unirRespuestas([
      { celda: 'CENTRAL', cuerpo: { lista: [], siguiente: null } },
      { celda: 'VE-CAR', cuerpo: { lista: [], siguiente: null } },
    ]) as { siguiente: unknown };
    expect(fin.siguiente).toBeNull();
  });
});
