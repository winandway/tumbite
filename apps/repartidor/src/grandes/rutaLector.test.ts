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

it('acepta el origen HTTPS normalizado solo después de inyectar y no permite otras rutas', () => {
  const s = 'https://example.org';
  for (const url of [s + '/', s + ':443', s + ':443/']) {
    expect(esMensajeLector(s, url, true)).toBe(true);
    expect(esMensajeLector(s, url, false)).toBe(false);
  }
  for (const url of [s + ':444', s + '/otra', s + '/?a=1', s + '.otro/'])
    expect(esMensajeLector(s, url, true)).toBe(false);
});

import { imagenLector, solicitudLector } from './rutaLector';
it('restaura el tipo a partir de los bytes de una imagen local y descarta datos ajenos', () => {
  for (const [prefijo, tipo] of [
    ['/9j/4AAQ', 'jpeg'],
    ['iVBORw0KGgo=', 'png'],
    ['UklGRiIAAABXRUJQ', 'webp'],
  ]) {
    for (const mime of ['', 'application/octet-stream', 'image/' + tipo]) {
      expect(imagenLector('data:' + mime + ';base64,' + prefijo)).toBe(
        'data:image/' + tipo + ';base64,' + prefijo,
      );
    }
  }
  for (const x of [null, 'data:text/html;base64,/9j/', 'data:image/jpeg;base64,AAAA', 'data:,'])
    expect(imagenLector(x)).toBeNull();
});
it('comprueba el documento antes de inyectar y usa el motor con errores explícitos', () => {
  const js = solicitudLector('https://example.org', 'data:image/jpeg;base64,/9j/');
  expect(js).toContain('location.href');
  expect(js).toContain('motor-ausente');
  expect(js).toContain('motor-error');
  expect(js).toContain('tiempo-lectura');
  expect(js).toContain('carga-motor');
  expect(js).not.toContain('fallo:error.message');
  expect(js).not.toContain('recibirPago');
});
