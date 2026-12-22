import { describe, expect, it } from 'vitest';
import { destinoDeMudanza } from './mudanza';

/** C-DOMINIO-DIVISIONES: con el sitio aparte encendido, el panel de divoox.com muda a la empresa. */
describe('C-DOMINIO-DIVISIONES: la mudanza al sitio aparte', () => {
  const aqui = { origin: 'https://divoox.com', pathname: '/panel/business/envios', search: '?p=1' };

  it('encendido: misma dirección en flex.divoox.com', () => {
    expect(destinoDeMudanza('https://flex.divoox.com', aqui)).toBe(
      'https://flex.divoox.com/panel/business/envios?p=1',
    );
  });

  it('apagado, ya en el sitio aparte o con una dirección rara: no se mueve', () => {
    expect(destinoDeMudanza(null, aqui)).toBeNull();
    expect(destinoDeMudanza('', aqui)).toBeNull();
    expect(destinoDeMudanza('http://flex.divoox.com', aqui)).toBeNull();
    expect(destinoDeMudanza('no es una dirección', aqui)).toBeNull();
    expect(
      destinoDeMudanza('https://flex.divoox.com', { ...aqui, origin: 'https://flex.divoox.com' }),
    ).toBeNull();
  });
});
