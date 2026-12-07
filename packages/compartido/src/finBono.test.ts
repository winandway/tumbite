import { describe, expect, it } from 'vitest';
import { FIN_BONO_BIENVENIDA, bonoBienvenidaVigente, cuentaDespuesDelFinBono } from './finBono';
import { VIDEOS_PUBLICADOS, videosVigentes } from './videosPublicados';

/** C-FIN-BONO-12DIC: el fin del regalo de bienvenida, el 12 dic 2026 a las 00:00 de Venezuela. */
describe('C-FIN-BONO-12DIC', () => {
  it('es el 12 dic a las 00:00 en Venezuela (04:00 UTC), al segundo', () => {
    expect(FIN_BONO_BIENVENIDA).toBe('2026-12-12T04:00:00Z');
    expect(bonoBienvenidaVigente(new Date('2026-12-11T23:59:59-04:00'))).toBe(true);
    expect(bonoBienvenidaVigente(new Date('2026-12-12T00:00:00-04:00'))).toBe(false);
    expect(cuentaDespuesDelFinBono('2026-12-12 03:59:59')).toBe(false);
    expect(cuentaDespuesDelFinBono('2026-12-12 04:00:00')).toBe(true);
    expect(cuentaDespuesDelFinBono(null)).toBe(false);
  });

  it('todo video que promete el regalo lleva su marca, y después del corte ya no se ofrece', () => {
    const prometen = VIDEOS_PUBLICADOS.filter((v) =>
      /regalo|5 \$|\$5|gift|bienvenida|welcome/i.test(
        [v.es.titulo, v.es.resumen, v.en.titulo, v.en.resumen, ...v.dice].join(' '),
      ),
    );
    expect(prometen.length).toBeGreaterThan(0);
    for (const v of prometen) expect(v.anunciaBono, v.id).toBe(true);
    const despues = videosVigentes(new Date('2026-12-12T04:00:01Z'));
    expect(despues.some((v) => v.anunciaBono)).toBe(false);
    expect(videosVigentes(new Date('2026-12-11T12:00:00Z')).length).toBe(VIDEOS_PUBLICADOS.length);
  });
});
