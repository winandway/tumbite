import { describe, expect, it } from 'vitest';
import { desfaseValido, diaLocal, rachaDesdeDias } from './rachaConductor';

/** C-RACHA-CONDUCTOR: la llamita de días seguidos del Inicio de Driver. */
describe('C-RACHA-CONDUCTOR', () => {
  it('cuenta los días seguidos hasta hoy', () => {
    expect(
      rachaDesdeDias(['2026-12-14', '2026-12-13', '2026-12-12', '2026-12-10'], '2026-12-14'),
    ).toBe(3);
  });
  it('si hoy todavía no trabajó, la racha de ayer sigue viva', () => {
    expect(rachaDesdeDias(['2026-12-13', '2026-12-12'], '2026-12-14')).toBe(2);
  });
  it('un día sin trabajar la corta', () => {
    expect(rachaDesdeDias(['2026-12-12', '2026-12-11'], '2026-12-14')).toBe(0);
    expect(rachaDesdeDias([], '2026-12-14')).toBe(0);
  });
  it('cruza meses y años', () => {
    expect(rachaDesdeDias(['2027-01-01', '2026-12-31', '2026-12-30'], '2027-01-01')).toBe(3);
  });
  it('el día es el del celular, no el de Greenwich', () => {
    // 14 dic a las 02:00 UTC es todavía 13 dic en Miami (−300 min).
    expect(diaLocal(new Date('2026-12-14T02:00:00Z'), -300)).toBe('2026-12-13');
    expect(desfaseValido('-300')).toBe(-300);
    expect(desfaseValido('99999')).toBe(840);
    expect(desfaseValido('nada')).toBe(0);
    expect(desfaseValido(undefined)).toBe(0);
  });
});
