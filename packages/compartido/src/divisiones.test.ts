import { describe, expect, it } from 'vitest';
import { destinoEnDivision, divisionDeHost, sitioDeDivision } from './divisiones';

/**
 * C-DOMINIO-DIVISIONES: el panel de Divoox Flex es un sitio aparte que se enciende con su variable;
 * el sitio principal nunca sirve flex.divoox.com.
 */
describe('C-DOMINIO-DIVISIONES', () => {
  it('reconoce el subdominio de Flex', () => {
    expect(divisionDeHost('flex.divoox.com')).toBe('flex');
    expect(divisionDeHost('FLEX.divoox.com:443')).toBe('flex');
    expect(divisionDeHost('divoox.com')).toBeNull();
    expect(divisionDeHost('staging.tumbite.com')).toBeNull();
  });

  it('sin la variable los enlaces se quedan en el sitio principal; con ella van al sitio aparte', () => {
    expect(sitioDeDivision('flex', 'https://divoox.com/')).toBe('https://divoox.com');
    expect(sitioDeDivision('flex', 'https://divoox.com', '')).toBe('https://divoox.com');
    expect(sitioDeDivision('flex', 'https://divoox.com', 'https://flex.divoox.com/')).toBe(
      'https://flex.divoox.com',
    );
    expect(sitioDeDivision('flex', 'https://divoox.com', 'http://flex.divoox.com')).toBe(
      'https://divoox.com',
    );
    expect(sitioDeDivision('flex', 'https://divoox.com', 'no es una dirección')).toBe(
      'https://divoox.com',
    );
    expect(sitioDeDivision('flex', 'https://staging.tumbite.com')).toBe(
      'https://staging.tumbite.com',
    );
  });

  it('el sitio principal manda cada página del subdominio a la misma dirección en divoox.com', () => {
    const d = (r: string, m = 'GET') =>
      destinoEnDivision(new URL(`https://flex.divoox.com${r}`), m);
    // La raíz del subdominio es el panel de empresas, nunca la portada general (22 dic 2026).
    expect(d('/')).toBe('https://divoox.com/panel/business');
    expect(d('/?idioma=zh')).toBe('https://divoox.com/panel/business?idioma=zh');
    expect(d('/panel/business?x=1')).toBe('https://divoox.com/panel/business?x=1');
    expect(d('/es/flex')).toBe('https://divoox.com/es/flex');
    expect(d('/datos/v1/flex/empresas')).toBeNull();
    expect(d('/assets/index-abc.js')).toBeNull();
    expect(d('/panel', 'POST')).toBeNull();
    expect(destinoEnDivision(new URL('https://divoox.com/'), 'GET')).toBeNull();
  });
});
