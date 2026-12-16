import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { crearApi } from './api';
import {
  escucharRegionNoDisponible,
  jurisdiccionBloqueada,
  lugarSimulado,
  olvidarRegionNoDisponible,
  regionNoDisponible,
} from './geobloqueo';

/** C-GEOBLOQUEO-SANCIONES (16 dic 2026, Stripe): lo que comparten las apps, la web y el servidor. */
describe('C-GEOBLOQUEO-SANCIONES · compartido', () => {
  afterEach(() => olvidarRegionNoDisponible());

  it('la lista: Cuba, Irán, Corea del Norte, Siria y las regiones ocupadas', () => {
    for (const p of ['CU', 'cu', 'IR', 'KP', 'SY'])
      expect(jurisdiccionBloqueada({ pais: p })).toBe(p.toUpperCase());
    for (const p of ['US', 'VE', 'CO', 'PE', 'ES', 'UA', 'RU', '', null])
      expect(jurisdiccionBloqueada({ pais: p })).toBeNull();
    expect(jurisdiccionBloqueada({ pais: 'UA', regionCode: '43' })).toBe('UA-43');
    expect(jurisdiccionBloqueada({ pais: 'UA', regionCode: 'UA-14' })).toBe('UA-14');
    expect(jurisdiccionBloqueada({ pais: 'UA', regionCode: '30' })).toBeNull();
    expect(lugarSimulado('ua-43')).toEqual({ pais: 'UA', regionCode: '43', region: null });
    expect(lugarSimulado('Cuba')).toBeNull();
  });

  it('un 451 marcado del servidor avisa a la pantalla; otro error no', async () => {
    let avisos = 0;
    const quitar = escucharRegionNoDisponible(() => avisos++);
    const respuesta = (estado: number, cuerpo: unknown) =>
      (async () => new Response(JSON.stringify(cuerpo), { status: estado })) as typeof fetch;
    const otro = crearApi({ base: '', fetch: respuesta(422, { error: 'x' }) });
    await expect(otro.pedir('POST', '/datos/pedidos', {})).rejects.toThrow();
    expect(regionNoDisponible()).toBe(false);
    const bloqueada = crearApi({
      base: '',
      fetch: respuesta(451, {
        error: 'Divoox is not available in your region.',
        codigo: 'region_no_disponible',
      }),
    });
    await expect(bloqueada.pedir('POST', '/datos/pedidos', {})).rejects.toThrow(
      'Divoox is not available in your region.',
    );
    expect(regionNoDisponible()).toBe(true);
    expect(avisos).toBe(1);
    quitar();
  });

  it('las tres apps montan la pantalla «no disponible en tu región»', () => {
    for (const app of ['cliente', 'repartidor', 'restaurante']) {
      const raiz = readFileSync(
        resolve(__dirname, `../../../apps/${app}/src/app/_layout.tsx`),
        'utf8',
      );
      expect(raiz, app).toContain('<RegionNoDisponible />');
    }
    const web = readFileSync(resolve(__dirname, '../../../apps/panel/src/App.tsx'), 'utf8');
    expect(web).toContain('escucharRegionNoDisponible');
  });
});
