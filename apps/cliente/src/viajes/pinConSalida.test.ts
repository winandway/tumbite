import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-PIN-CON-SALIDA (20 dic 2026, orden de Richard) — todos los países. Si el código no coincidió, el
 * pasajero ve el aviso en la tarjeta de su código y confirma con un toque «Ya estoy con mi conductor».
 */
const pantalla = readFileSync(join(__dirname, 'ViajeEnCurso.tsx'), 'utf8');
const textos = readFileSync(join(__dirname, 'textos.ts'), 'utf8');

describe('C-PIN-CON-SALIDA en la app del pasajero', () => {
  it('el botón «Ya estoy con mi conductor» vive en la tarjeta del código y sale si el código falló', () => {
    const tarjeta = pantalla.indexOf('testID="viaje-codigo"');
    const bloque = pantalla.slice(tarjeta, pantalla.indexOf('</Tarjeta>', tarjeta));
    expect(bloque).toContain('(viaje.codigoNoCoincide ?? 0) > 0');
    expect(bloque).toContain('testID="viaje-confirmar-abordaje"');
    expect(bloque).toContain('testID="viaje-abordaje-confirmado"');
    expect(pantalla).toContain('`/datos/viajes/${viaje.id}/abordaje`');
  });

  it('los textos existen en español y en inglés', () => {
    for (const x of [
      "yaEstoyConMiConductor: 'Ya estoy con mi conductor'",
      "yaEstoyConMiConductor: 'I’m with my driver'",
    ])
      expect(textos).toContain(x);
    expect(textos.match(/codigoNoCoincide:/g)).toHaveLength(2);
    expect(textos.match(/abordajeConfirmado:/g)).toHaveLength(2);
  });
});
