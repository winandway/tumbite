import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 0.5b-3 (30 nov 2026): «Metas con bono» en Ganancias de Driver: el avance con su barra, cuánto falta,
 * el bono y hasta cuándo; sin metas no se muestra nada (nada de «pronto»).
 */
describe('0.5b-3 · metas con bono en Driver', () => {
  const s = readFileSync(join(import.meta.dirname, 'MetasBono.tsx'), 'utf8');
  const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
  it('lee las metas del servidor y no muestra nada si no hay', () => {
    expect(s).toMatch(/'GET', '\/datos\/repartidor\/metas'/);
    expect(s).toMatch(/if \(!metas\.length\) return null;/);
    const textos = s.slice(s.indexOf('const T = {'), s.indexOf('function fechaCorta'));
    expect(textos).not.toMatch(/[Pp]ronto|[Ss]oon/);
  });
  it('barra de avance, cuánto falta, cobrado y agotada, en los dos idiomas; va en Ganancias', () => {
    expect(s).toContain('accessibilityRole="progressbar"');
    expect(s).toContain("cobrado: 'Cumpliste: el bono ya está en tu saldo'");
    expect(s).toContain("cobrado: 'Done: the bonus is in your balance'");
    // Cumplida y todavía sin pagar (el reloj paga en minutos): nunca «te faltan 0».
    expect(s).toMatch(/m\.hechos >= m\.objetivo\s*\?\s*t\.cumplida/);
    expect(inicio).toMatch(/<MetasBono api=\{api\} idioma=\{idioma\} \/>/);
  });
});
