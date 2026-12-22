import { describe, expect, it } from 'vitest';
import {
  destinoEnDivision,
  divisionDeHost,
  enlaceDivision,
  rutaDeDivision,
  sitioDeDivision,
} from './divisiones';

/** C-DOMINIO-DIVISIONES: Divoox Flex vive en flex.divoox.com; pruebas y vistas previas no se mueven. */
describe('C-DOMINIO-DIVISIONES', () => {
  it('reconoce el subdominio de Flex', () => {
    expect(divisionDeHost('flex.divoox.com')).toBe('flex');
    expect(divisionDeHost('FLEX.divoox.com:443')).toBe('flex');
    expect(divisionDeHost('divoox.com')).toBeNull();
    expect(divisionDeHost('staging.tumbite.com')).toBeNull();
  });

  it('los enlaces de producción van al subdominio; los de pruebas se quedan en pruebas', () => {
    expect(sitioDeDivision('flex', 'https://divoox.com')).toBe('https://flex.divoox.com');
    expect(sitioDeDivision('flex', 'https://divoox.com/')).toBe('https://flex.divoox.com');
    expect(sitioDeDivision('flex', 'https://staging.tumbite.com')).toBe(
      'https://staging.tumbite.com',
    );
    expect(sitioDeDivision('flex', 'http://localhost:8787')).toBe('http://localhost:8787');
  });

  it('en el subdominio: la raíz a la portada de Flex, lo de Flex se queda, lo demás a divoox.com', () => {
    const d = (r: string, m = 'GET') =>
      destinoEnDivision(new URL(`https://flex.divoox.com${r}`), m);
    expect(d('/')).toBe('/flex');
    expect(d('/es')).toBe('/es/flex');
    expect(d('/?ref=x')).toBe('/flex?ref=x');
    expect(d('/flex')).toBeNull();
    expect(d('/es/flex')).toBeNull();
    expect(d('/panel/business')).toBeNull();
    expect(d('/panel/business/owner/abc')).toBeNull();
    expect(d('/track/DVXABCDEFGHJK')).toBeNull();
    expect(d('/es/track')).toBeNull();
    expect(d('/deliver/xyz')).toBeNull();
    expect(d('/datos/v1/flex/empresas')).toBeNull();
    expect(d('/assets/index-abc.js')).toBeNull();
    expect(d('/docs/flex-getting-started')).toBe('https://divoox.com/docs/flex-getting-started');
    expect(d('/app')).toBe('https://divoox.com/app');
    expect(d('/flexi')).toBe('https://divoox.com/flexi');
    expect(d('/app', 'POST')).toBeNull();
    expect(destinoEnDivision(new URL('https://divoox.com/'), 'GET')).toBeNull();
  });

  it('las rutas que pertenecen a Flex, con y sin /es', () => {
    expect(rutaDeDivision('flex', '/es/panel/business')).toBe(true);
    expect(rutaDeDivision('flex', '/driver/join/tok')).toBe(true);
    expect(rutaDeDivision('flex', '/driver')).toBe(false);
  });

  it('el botón de la página pública: absoluto desde divoox.com, relativo en cualquier otro sitio', () => {
    expect(enlaceDivision('flex', '/panel/business', 'divoox.com')).toBe(
      'https://flex.divoox.com/panel/business',
    );
    expect(enlaceDivision('flex', '/panel/business', 'flex.divoox.com')).toBe('/panel/business');
    expect(enlaceDivision('flex', '/panel/business', 'localhost:5173')).toBe('/panel/business');
  });
});
