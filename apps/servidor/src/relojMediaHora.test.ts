import { describe, expect, it } from 'vitest';
import { TAREAS_RELOJ } from './rutas/operacion';
import { yaEsSuMinuto } from './reloj';

/**
 * C-RELOJ-MEDIA-HORA-ESCALONADA (16 dic 2026, emergencia, Gerencia): a las 14:30 UTC todas las de media
 * hora corrían juntas en la misma vuelta y la base dio 8 «overloaded» en un minuto. Cada una que no es de
 * dinero tiene su propio minuto entre el 1 y el 29 de su media hora, sin chocar con las horarias
 * escalonadas. Las críticas (dinero) siguen en el minuto 0, sin cambio.
 */
describe('C-RELOJ-MEDIA-HORA-ESCALONADA', () => {
  const media = TAREAS_RELOJ.filter((t) => t.cada === 'media_hora');
  const horarias = TAREAS_RELOJ.filter((t) => t.cada === 'hora' && t.minuto);

  it('cada una que puede esperar tiene su minuto propio, y ninguna cae con otra pesada', () => {
    const espaciables = media.filter((t) => !t.critica);
    expect(espaciables.length).toBeGreaterThanOrEqual(4);
    const minutos = espaciables.map((t) => t.minuto ?? 0);
    for (const m of minutos) {
      expect(m).toBeGreaterThan(0);
      expect(m).toBeLessThan(30);
      // Nunca un múltiplo de cinco: ahí van las horarias escalonadas y lo de dinero.
      expect(m % 5).not.toBe(0);
    }
    expect(new Set(minutos).size).toBe(minutos.length);
    const ocupados = new Set(horarias.map((t) => (t.minuto ?? 0) % 30));
    for (const m of minutos) expect(ocupados.has(m)).toBe(false);
  });

  it('lo de dinero no cambia: sigue en el minuto 0 de su media hora', () => {
    for (const t of media.filter((x) => x.critica)) {
      expect(t.minuto ?? 0).toBe(0);
      expect(yaEsSuMinuto(t, '2026-12-16T14:30')).toBe(true);
    }
  });

  it('una que espera su minuto no corre antes, y corre en la segunda media hora también', () => {
    const t = { cada: 'media_hora' as const, minuto: 13 };
    expect(yaEsSuMinuto(t, '2026-12-16T14:30')).toBe(false);
    expect(yaEsSuMinuto(t, '2026-12-16T14:43')).toBe(true);
    expect(yaEsSuMinuto(t, '2026-12-16T14:10')).toBe(false);
    expect(yaEsSuMinuto(t, '2026-12-16T14:13')).toBe(true);
  });
});
