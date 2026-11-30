import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-AGENTES-CERCA (30 nov 2026): «Agentes cerca de ti» vive en la billetera de Divoox Driver, junto a
 * «Cobrar en efectivo»; solo aparece si la ciudad tiene agentes; el botón abre WhatsApp con un saludo.
 */
describe('Agentes cerca de ti en Divoox Driver', () => {
  const s = readFileSync(join(import.meta.dirname, 'AgentesCerca.tsx'), 'utf8');
  const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
  it('está en la billetera, después de «Cobrar en efectivo»', () => {
    const cobrar = inicio.indexOf('<CobrarEfectivo');
    const cerca = inicio.indexOf('<AgentesCerca api={api} idioma={idioma} />');
    expect(cobrar).toBeGreaterThan(0);
    expect(cerca).toBeGreaterThan(cobrar);
  });
  it('sin agentes en la ciudad no muestra nada', () => {
    expect(s).toMatch(/setAgentes\(d\.disponible \? d\.agentes : \[\]\)/);
    expect(s).toMatch(/if \(!agentes\.length\) return null;/);
  });
  it('WhatsApp con el saludo escrito, en español y en inglés', async () => {
    const { enlaceWhatsApp } = await import('./AgentesCerca').catch(() => ({
      enlaceWhatsApp: null,
    }));
    // La app usa react-native: si no se puede cargar aquí, se comprueba el texto del archivo.
    if (enlaceWhatsApp) {
      expect(enlaceWhatsApp('https://wa.me/584145550101', 'es')).toMatch(
        /^https:\/\/wa\.me\/584145550101\?text=Hola%2C%20soy%20conductor%20de%20Divoox/,
      );
    } else {
      expect(s).toMatch(/\$\{base\}\?text=\$\{encodeURIComponent\(/);
    }
    expect(s).toMatch(/Hola, soy conductor de Divoox/);
    expect(s).toMatch(/Hi, I am a Divoox driver/);
  });
});
