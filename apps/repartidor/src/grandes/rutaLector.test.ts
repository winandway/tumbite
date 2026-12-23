import { expect, it } from 'vitest';
import { esRutaLector, esMensajeLector } from './rutaLector';
it('admite el 307 del sitio sin entregar la foto a otra página', () => {
  const sitio = 'https://example.org';
  expect(esRutaLector(sitio, sitio + '/lector/movil.html')).toBe(true);
  expect(esRutaLector(sitio, sitio + '/lector/movil')).toBe(true);
  for (const ruta of [
    'https://otro.example/lector/movil',
    sitio + '/lector/movil?url=otra',
    sitio + '/lector/movil/otro',
  ])
    expect(esRutaLector(sitio, ruta)).toBe(false);
});
it('Android devuelve el origen del mensaje solo tras cargar la página verificada', () => {
  const sitio = 'https://example.org';
  expect(esMensajeLector(sitio, sitio, true)).toBe(true);
  expect(esMensajeLector(sitio, sitio, false)).toBe(false);
  expect(esMensajeLector(sitio, sitio + '.otro', true)).toBe(false);
  expect(esMensajeLector(sitio, sitio + '/otra', true)).toBe(false);
});
