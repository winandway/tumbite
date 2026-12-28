import { describe, expect, it, vi } from 'vitest';
import { type SugerenciaDireccion, rutaSugerencias } from '@tumbite/compartido';
import { buscadorConBarrios } from './barrios';

/** C-CAMIONES-BARRIOS (Richard, 27 dic 2026): buscó Rosa Virginia y tuvo que escoger otro lugar. */
const armar = (op: { barrios?: unknown; mapa?: unknown } = {}) => {
  const alSinPunto = vi.fn();
  const pedir = vi.fn(async (_m: string, ruta: string) => {
    const r = ruta.startsWith('/datos/camiones/barrios')
      ? op.barrios
      : ruta.startsWith('/datos/lugares/sugerencias')
        ? op.mapa
        : { punto: { lat: 1, lng: 2 }, direccion: 'De Google' };
    if (!r) throw new Error('sin red');
    return r;
  });
  const b = buscadorConBarrios({
    pedir: pedir as never,
    zona: 'VE-1',
    ciudad: 'El Vigía',
    usarEscrito: (x) => `Usar «${x}»`,
    alSinPunto,
  });
  const buscar = (q: string) =>
    b<{ sugerencias: SugerenciaDireccion[] }>('GET', rutaSugerencias(q, 's')).then(
      (r) => r.sugerencias,
    );
  const elegir = (id: string) =>
    b<unknown>('GET', `/datos/lugares/punto/${encodeURIComponent(id)}?sesion=s`);
  return { buscar, elegir, alSinPunto, pedir };
};
const MAPA = { sugerencias: [{ id: 'g1', texto: 'Calle Rosa' }] };

describe('C-CAMIONES-BARRIOS', () => {
  it('primero los barrios, después el mapa y al final lo que escribió', async () => {
    const x = armar({
      barrios: { barrios: [{ nombre: 'Rosa Virginia', punto: null }] },
      mapa: MAPA,
    });
    const s = await x.buscar('Rosa Virginia');
    expect(s.map((y) => y.texto)).toEqual([
      'Rosa Virginia, El Vigía',
      'Calle Rosa',
      'Usar «Rosa Virginia»',
    ]);
    // Sin punto conocido abre el mapa con su nombre puesto: nunca un punto inventado.
    await expect(x.elegir(s[0]?.id ?? '')).rejects.toThrow();
    expect(x.alSinPunto).toHaveBeenCalledWith('Rosa Virginia, El Vigía');
  });

  it('un barrio con su punto y una dirección del mapa se eligen de una vez', async () => {
    const punto = { lat: 8.63, lng: -71.62 };
    const x = armar({ barrios: { barrios: [{ nombre: 'La Blanca', punto }] }, mapa: MAPA });
    const s = await x.buscar('La Bl');
    expect(await x.elegir(s[0]?.id ?? '')).toEqual({ punto, direccion: 'La Blanca, El Vigía' });
    expect(await x.elegir('g9')).toEqual({ punto: { lat: 1, lng: 2 }, direccion: 'De Google' });
    expect(x.alSinPunto).not.toHaveBeenCalled();
  });

  it('sin red ni barrios, siempre se puede usar lo escrito, con tildes y signos', async () => {
    const x = armar();
    const s = await x.buscar('Vía Ñoño 50% & más/allá');
    expect(s).toHaveLength(1);
    await expect(x.elegir(s[0]?.id ?? '')).rejects.toThrow();
    expect(x.alSinPunto).toHaveBeenCalledWith('Vía Ñoño 50% & más/allá');
  });

  it('una sugerencia del mapa conserva el nombre que la persona tocó', async () => {
    const x = armar({
      mapa: {
        sugerencias: [{ id: 'g2', texto: 'Bubuqui III, El Vigía', principal: 'Bubuqui III' }],
      },
    });
    await x.buscar('Bubu');
    expect(await x.elegir('g2')).toMatchObject({ direccion: 'Bubuqui III, De Google' });
  });

  it('un lugar donde no se presta servicio no se ofrece por la puerta de atrás', async () => {
    const x = armar({ barrios: { barrios: [] }, mapa: { sugerencias: [], sinServicio: true } });
    expect(await x.buscar('Lugar')).toEqual([]);
  });

  it('si la pantalla se dibuja otra vez antes del toque, el barrio conserva su punto y su nombre', async () => {
    const pedir = (async (_: string, ruta: string) =>
      ruta.includes('/barrios')
        ? { barrios: [{ nombre: 'La Blanca', punto: { lat: 8.6, lng: -71.6 } }] }
        : { sugerencias: [] }) as never;
    const alSinPunto = vi.fn();
    const nuevo = () =>
      buscadorConBarrios({
        pedir,
        zona: 'z-otra',
        ciudad: 'El Vigía',
        usarEscrito: (x) => x,
        alSinPunto,
      });
    await nuevo()('GET', '/datos/lugares/sugerencias?q=La%20Bla');
    expect(
      await nuevo()(
        'GET',
        `/datos/lugares/punto/${encodeURIComponent('barrio:La Blanca')}?sesion=1`,
      ),
    ).toEqual({ punto: { lat: 8.6, lng: -71.6 }, direccion: 'La Blanca, El Vigía' });
    expect(alSinPunto).not.toHaveBeenCalled();
  });
});
