/**
 * C-FECHA-NO-ES-BOMBA: ningún recorrido escribe una fecha fija en una casilla.
 * El 25 de diciembre de 2026 el recorrido de un pedido marcaba «2026-12-25» como día de cierre del
 * restaurante; ese día el restaurante quedó cerrado de verdad y ningún tren pudo subir a main.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const CARPETA = join(__dirname, '../../../e2e/recorrido');
/** Una fecha escrita a mano dentro de un `.fill(...)`: año-mes-día entre comillas. */
export const FECHA_FIJA_EN_CASILLA = /\.fill\(\s*['"`]20\d\d-\d\d-\d\d['"`]\s*\)/;

describe('C-FECHA-NO-ES-BOMBA', () => {
  it('reconoce una fecha fija y deja pasar una calculada', () => {
    expect(FECHA_FIJA_EN_CASILLA.test(".fill('2026-12-25')")).toBe(true);
    expect(FECHA_FIJA_EN_CASILLA.test('.fill(navidad)')).toBe(false);
  });

  it('ningún recorrido llena una casilla con una fecha fija', () => {
    const culpables = readdirSync(CARPETA)
      .filter((f) => f.endsWith('.ts'))
      .filter((f) => FECHA_FIJA_EN_CASILLA.test(readFileSync(join(CARPETA, f), 'utf8')));
    expect(culpables).toEqual([]);
  });
});
