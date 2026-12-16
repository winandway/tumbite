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

/**
 * C-EQUIPO-CIUDAD-DRIVER (15 dic 2026, Loriana en Valencia: «solo sale el WhatsApp de José»): la tarjeta
 * se llama «Equipo Divoox de tu ciudad» y dice quién es cada uno (Gerente de Zona o de Operaciones).
 */
describe('Equipo Divoox de tu ciudad', () => {
  const s = readFileSync(join(import.meta.dirname, 'AgentesCerca.tsx'), 'utf8');
  it('el título nuevo en los dos idiomas y el cargo de cada persona', () => {
    expect(s).toContain("titulo: 'Equipo Divoox de tu ciudad'");
    expect(s).toContain("titulo: 'Divoox team in your city'");
    expect(s).not.toMatch(/Gerentes de Zona cerca de ti|Zone Managers near you/);
    expect(s).toContain("operaciones: 'Gerente de Operaciones'");
    expect(s).toContain("operaciones: 'Operations Manager'");
    expect(s).toMatch(/testID=\{`agente-cerca-papel-\$\{i\}`\}/);
  });
});
