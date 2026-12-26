import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALTO_MENSAJES_MAXIMO,
  ALTO_MENSAJES_MINIMO,
  MARGENES_DEL_CHAT,
  altoDeMensajes,
} from './altoMensajes';

const leer = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');

/** C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026) — todos los países: la línea y «Enviar» se ven sin deslizar. */
describe('la caja de mensajes deja a la vista la línea y «Enviar»', () => {
  it.each([
    ['Android chico', { libre: 450, arriba: 78, abajo: 150 }],
    ['Android mediano', { libre: 600, arriba: 78, abajo: 150 }],
    ['con el aviso de arriba y letra grande', { libre: 640, arriba: 210, abajo: 220 }],
    ['pantalla alta', { libre: 1100, arriba: 78, abajo: 150 }],
  ])('%s: todo cabe en lo que se ve', (_n, m) => {
    const alto = altoDeMensajes(m);
    expect(alto).toBeLessThanOrEqual(ALTO_MENSAJES_MAXIMO);
    expect(m.arriba + alto + m.abajo + MARGENES_DEL_CHAT).toBeLessThanOrEqual(m.libre);
  });

  it('nunca se achica tanto que no se pueda leer, y sin medir usa la altura de siempre', () => {
    expect(altoDeMensajes({ libre: 260, arriba: 78, abajo: 150 })).toBe(ALTO_MENSAJES_MINIMO);
    expect(altoDeMensajes({ libre: 0, arriba: 78, abajo: 150 })).toBe(ALTO_MENSAJES_MAXIMO);
    expect(altoDeMensajes({ libre: 600, arriba: 0, abajo: 150 })).toBe(ALTO_MENSAJES_MAXIMO);
  });

  it('las tres medidas llegan de la pantalla y ninguna altura fija vuelve a la caja', () => {
    const chat = leer('soporte', 'ChatSoporteApp.tsx');
    expect(chat).toContain(
      'maxHeight: altoDeMensajes({ libre: LIBRE_MEDIDO ? libre : 0, arriba, abajo })',
    );
    // El iPhone queda como estaba.
    expect(chat).toContain("const LIBRE_MEDIDO = PLATAFORMA !== 'ios';");
    expect(chat).not.toMatch(/maxHeight: 460/);
    expect(leer('soporte', 'AyudaDriver.tsx')).toContain('<ChatSoporteApp libre={');
    expect(leer('Inicio.tsx')).toContain('altoVisible={altoLienzo}');
  });
});
