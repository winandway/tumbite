import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-ATRAS-NO-RECHAZA (15 dic 2026, emergencia de Guayana por Gerencia) — todos los países · Driver.
 * En Puerto Ordaz se perdieron viajes: el botón ATRÁS de Android rechazaba la oferta sin que el
 * conductor lo supiera (la hoja tenía onRequestClose = rechazar). Como el mercado: atrás NO rechaza;
 * mientras la oferta está viva, atrás no hace nada y la oferta sigue en pantalla hasta que la acepte,
 * la rechace con su botón o venza. Rojo comprobado: con `alCerrar={rechazar}` falla.
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-ATRAS-NO-RECHAZA: el botón atrás nunca rechaza una oferta', () => {
  it('la hoja de la oferta no deja que «atrás» la cierre ni la rechace', () => {
    const s = leer('packages/movil/src/HojaOferta.tsx');
    expect(s).not.toMatch(/alCerrar/);
    expect(s).toMatch(/onRequestClose=\{atrasNoHaceNada\}/);
    expect(s).toMatch(/const atrasNoHaceNada = \(\) => \{\s*\/\//);
  });

  it('ninguna oferta de Driver pasa «rechazar» a la hoja', () => {
    for (const f of [
      'apps/repartidor/src/viajes/OfertaViaje.tsx',
      'apps/repartidor/src/grandes/Oferta.tsx',
    ]) {
      const s = leer(f);
      const hoja = s.slice(
        s.indexOf('<HojaOferta'),
        s.indexOf('arriba=', s.indexOf('<HojaOferta')),
      );
      expect(hoja, f).not.toMatch(/rechaz/i);
      expect(hoja, f).not.toMatch(/alCerrar/);
    }
  });
});
