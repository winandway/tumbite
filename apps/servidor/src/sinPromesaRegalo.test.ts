import { describe, expect, it } from 'vitest';
import { regaloDeBienvenidaHoy } from './camila/cerebro';
import { PLANTILLAS_BASE } from './marketing';

/**
 * C-SIN-PROMESA-REGALO (8 dic 2026, Richard) — todos los países. El regalo de 5 USD terminó: Camila
 * dice que terminó (no lo ofrece) y ninguna plantilla de avisos del equipo lo promete. Rojo comprobado
 * con las plantillas «cli-regalo-5» de vuelta.
 */
describe('C-SIN-PROMESA-REGALO (servidor)', () => {
  it('Camila, después del corte, dice que terminó y no lo ofrece', () => {
    const hoy = regaloDeBienvenidaHoy(new Date('2026-12-09T00:00:00Z'));
    expect(hoy).toMatch(/TERMIN/);
    expect(hoy).not.toMatch(/reciben 5 US\$|hasta el/);
  });

  it('ninguna plantilla de avisos de fábrica promete el regalo de $5', () => {
    const malas = PLANTILLAS_BASE.filter((p) =>
      /\$\s?5\b|\b5\s?USD\b|5 US\$/i.test(
        `${p.tituloEs} ${p.cuerpoEs} ${p.tituloEn} ${p.cuerpoEn}`,
      ),
    ).map((p) => p.id);
    expect(malas).toEqual([]);
  });
});
