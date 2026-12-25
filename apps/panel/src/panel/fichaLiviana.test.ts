import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-FICHA-LIVIANA (24 dic 2026, Richard mandó la captura de una ficha con la foto a medio pintar).
 * Medido en producción ese día: la ficha de un conductor bajaba 9,9 MB, de ellos 7 MB en fotos; el
 * círculo de 76 px de la cabecera pedía la foto ORIGINAL de la cara (336 KB) teniendo una miniatura
 * de 2 KB, y todas las fotos de documentos se pedían a la vez al abrir, se vieran o no.
 */
const aqui = (...r: string[]) => join(__dirname, ...r);
const tsx = (carpeta: string) =>
  readdirSync(carpeta, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))
    .map((f) => join(carpeta, f));

describe('C-FICHA-LIVIANA · la ficha no baja fotos que no se ven', () => {
  it('el círculo de la cabecera pide la miniatura de la cara, nunca la original', () => {
    const ficha = readFileSync(aqui('SuperKycFicha.tsx'), 'utf8');
    const desde = ficha.indexOf('<CabeceraFicha');
    expect(desde).toBeGreaterThan(0);
    const cabecera = ficha.slice(desde, desde + 2500);
    expect(cabecera).toMatch(/foto\/selfie\?mini=1/);
    expect(cabecera).not.toMatch(/foto\/selfie`/);
  });

  it('toda foto del panel de operación y del panel de zona carga diferida', () => {
    // Fuera: los logos y la cabecera, que están arriba y se ven al abrir.
    const arriba = /(Armazon|Menu|CabeceraFicha|PanelApp)\.tsx$/;
    const sinDiferir: string[] = [];
    for (const archivo of [...tsx(aqui()), ...tsx(aqui('..', 'agente'))]) {
      if (arriba.test(archivo)) continue;
      const texto = readFileSync(archivo, 'utf8');
      for (const etiqueta of texto.match(/<img\b[^>]*>/g) ?? [])
        if (!/\bloading=/.test(etiqueta)) sinDiferir.push(`${archivo}: ${etiqueta.slice(0, 60)}`);
    }
    expect(sinDiferir).toEqual([]);
  });
});
