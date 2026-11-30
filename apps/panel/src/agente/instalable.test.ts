import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MANIFIESTO_AGENTE, hacerInstalable, manifiestoGerente } from './instalable';

/** C-AGENTE-INSTALABLE: comprobado en ROJO sin el manifiesto y sin enlazarlo al abrir /agent. */
describe('C-AGENTE-INSTALABLE · el panel del agente se instala en la pantalla', () => {
  it('el manifiesto abre /agent como aplicación, con nombre e íconos que existen', () => {
    const publico = join(__dirname, '..', '..', 'public');
    const m = JSON.parse(readFileSync(join(publico, MANIFIESTO_AGENTE), 'utf8')) as {
      name: string;
      start_url: string;
      scope: string;
      display: string;
      icons: { src: string; sizes: string }[];
    };
    expect(m.name).toBe('Divoox Zone Manager');
    expect(m.start_url).toBe('/manager');
    expect(m.scope).toBe('/manager');
    // C-UN-SOLO-NOMBRE: en español, su nombre y su dirección.
    const es = JSON.parse(readFileSync(join(publico, manifiestoGerente('es')), 'utf8')) as {
      name: string;
      start_url: string;
    };
    expect(es).toMatchObject({ name: 'Gerente de Zona Divoox', start_url: '/es/gerente' });
    expect(m.display).toBe('standalone');
    expect(m.icons.map((i) => i.sizes)).toContain('512x512');
    for (const i of m.icons) expect(() => readFileSync(join(publico, i.src))).not.toThrow();
  });

  it('al abrir el panel se enlaza el manifiesto y las marcas de iPhone; al salir se quitan', () => {
    const quitar = hacerInstalable(document);
    expect(document.head.querySelector('link[rel="manifest"]')?.getAttribute('href')).toBe(
      MANIFIESTO_AGENTE,
    );
    expect(
      document.head
        .querySelector('meta[name="apple-mobile-web-app-capable"]')
        ?.getAttribute('content'),
    ).toBe('yes');
    quitar();
    expect(document.head.querySelector('link[rel="manifest"]')).toBeNull();
  });
});
