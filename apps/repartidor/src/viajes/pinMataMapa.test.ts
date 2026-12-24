import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-PIN-MATA-MAPA (8 dic 2026, orden de Richard) — todos los países. Lejos del punto, Driver no
 * bloquea: pide el PIN del pasajero («¿Ya estás con el pasajero? Pídele su PIN») y con él desliza
 * para empezar, también sin haber marcado «Llegué». Los envíos no (llevan la foto del paquete).
 */
const viaje = readFileSync(join(__dirname, 'ViajeActivo.tsx'), 'utf8');
const textos = readFileSync(join(__dirname, 'textos.ts'), 'utf8');

describe('C-PIN-MATA-MAPA en Driver', () => {
  it('el servidor dice «lejos» y la app abre la casilla del PIN', () => {
    expect(viaje.replace(/\s+/g, ' ')).toContain(
      "x.datos?.codigo === 'PIN_PARA_INICIAR') setConPinLejos(true)",
    );
    expect(viaje).toContain('const pinLejos = conCodigo && conPinLejos && !esEnvio;');
  });

  it('antes de «Llegué» hay «Empieza con su PIN» y el deslizador manda el PIN', () => {
    expect(viaje).toContain('testID="viaje-empezar-con-pin"');
    const desliza = viaje.indexOf('testID="viaje-iniciar-pin"');
    expect(desliza).toBeGreaterThan(0);
    expect(viaje.slice(desliza, desliza + 600)).toContain(
      "paso('iniciar', {\n                        ...(abordaje ? {} : { pin }),",
    );
  });

  it('los textos dicen PIN en español y en inglés', () => {
    expect(textos).toContain("pinLejosTitulo: '¿Ya estás con el pasajero? Pídele su PIN'");
    expect(textos).toContain("pinLejosTitulo: 'Already with your rider? Ask for their PIN'");
  });
});
