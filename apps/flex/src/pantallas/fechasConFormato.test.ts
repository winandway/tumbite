/**
 * C-FLEX-IDIOMA-CHINO (22 dic 2026): ninguna fecha de la base se muestra cruda («2026-12-22 06:30:00»)
 * en el panel de empresas. Toda fecha pasa por fechaHoraLocal, que la pone en la hora y el idioma de
 * quien mira (español, inglés o chino). Barre las pantallas: un campo de fecha (termina en «En»,
 * como creadoEn, ultimoUsoEn u ofertaVenceEn) metido directo en el JSX o en un texto falla aquí.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const CARPETA = __dirname;
// {x.creadoEn}  ${x.creadoEn}  {x.ultimoUsoEn ?? …}
const CRUDA = /(?:\$\{|\{)\s*[\w.?]+\.(\w+En)\s*(?:\}|\?\?)/g;

describe('C-FLEX-IDIOMA-CHINO · fechas con formato en el panel de empresas', () => {
  it('ninguna pantalla muestra una fecha de la base sin fechaHoraLocal', () => {
    const crudas: string[] = [];
    for (const archivo of readdirSync(CARPETA)) {
      if (!archivo.endsWith('.tsx') || archivo.includes('.test.')) continue;
      const lineas = readFileSync(join(CARPETA, archivo), 'utf8').split('\n');
      lineas.forEach((linea, i) => {
        for (const m of linea.matchAll(CRUDA)) crudas.push(`${archivo}:${i + 1} ${m[1]}`);
      });
    }
    expect(crudas).toEqual([]);
  });
});
