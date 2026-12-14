import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ESTADO_RESPUESTA_ILEGIBLE, ErrorApi, crearApi, mensajeError } from './api';

/**
 * C-RESPUESTA-ILEGIBLE (14 dic 2026, orden de Gerencia) — todos los países; Driver, Divoox, Merchant y
 * el panel. Caso real: un conductor de Valencia (Driver 0.1.96, Android) vio en rojo, en su inicio,
 * «TypeError: Cannot read property 'bloqueFlex' of null». Una respuesta «bien» (200) que llegó cortada
 * o sin JSON se devolvía como vacía; la pantalla leía una propiedad de ese vacío y mostraba el fallo
 * técnico tal cual, en inglés.
 */
const responder = (cuerpo: string, tipo = 'application/json') =>
  (() =>
    Promise.resolve(
      new Response(cuerpo, { status: 200, headers: { 'content-type': tipo } }),
    )) as typeof fetch;

describe('C-RESPUESTA-ILEGIBLE · el cliente del servidor', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);

  it('un 200 cortado (JSON a medias) es un error amable en el idioma de la persona, nunca «vacío»', async () => {
    for (const [idioma, texto] of [
      ['es', /No pudimos cargar/],
      ['en', /couldn’t load/],
    ] as const) {
      const api = crearApi({ base: '', idioma: () => idioma, fetch: responder('{"conectado":tr') });
      const e = await api.pedir('GET', '/datos/repartidor/estado').catch((x: unknown) => x);
      expect(e).toBeInstanceOf(ErrorApi);
      expect(e).toMatchObject({ estado: ESTADO_RESPUESTA_ILEGIBLE });
      expect((e as ErrorApi).message).toMatch(texto);
    }
  });

  it('un 200 vacío, con «null» o con una página HTML intermedia también es un error', async () => {
    for (const [cuerpo, tipo] of [
      ['', 'application/json'],
      ['null', 'application/json'],
      ['<html>Portal</html>', 'text/html'],
    ] as const) {
      const api = crearApi({ base: '', idioma: () => 'es', fetch: responder(cuerpo, tipo) });
      await expect(api.pedir('GET', '/datos/repartidor/estado')).rejects.toMatchObject({
        estado: ESTADO_RESPUESTA_ILEGIBLE,
      });
    }
  });

  it('una respuesta buena llega igual, y las descargas (CSV) no cambian', async () => {
    const ok = crearApi({ base: '', fetch: responder('{"conectado":true}') });
    await expect(ok.pedir('GET', '/datos/repartidor/estado')).resolves.toEqual({ conectado: true });
    const csv = crearApi({ base: '', fetch: responder('a,b\n1,2', 'text/csv') });
    await expect(csv.pedir('GET', '/datos/admin/informes?csv=1')).resolves.toBeNull();
  });
});

describe('C-RESPUESTA-ILEGIBLE · lo que ve la persona', () => {
  it('un fallo técnico (TypeError) nunca se muestra tal cual; un aviso del servidor o de la app sí', () => {
    const tecnico = new TypeError("Cannot read property 'bloqueFlex' of null");
    expect(mensajeError(tecnico, 'es')).toBe(
      'No pudimos cargar la información. Revisa tu conexión e intenta de nuevo.',
    );
    expect(mensajeError(tecnico, 'en')).not.toMatch(/TypeError|bloqueFlex|null/);
    expect(mensajeError(new ErrorApi('Ese viaje ya terminó.', 409))).toBe('Ese viaje ya terminó.');
    expect(mensajeError(new Error('Toma la foto de la puerta.'))).toBe(
      'Toma la foto de la puerta.',
    );
    expect(mensajeError('algo raro', 'es')).toMatch(/No pudimos cargar/);
  });

  it('candado: ninguna pantalla de Driver, Divoox, Merchant ni del panel muestra String(x) de un error', () => {
    const raiz = join(__dirname, '..', '..', '..');
    const carpetas = [
      'apps/repartidor/src',
      'apps/cliente/src',
      'apps/restaurante/src',
      'apps/panel/src',
      'packages/movil/src',
    ];
    const archivos: string[] = [];
    const recorrer = (d: string) => {
      for (const n of readdirSync(d)) {
        const r = join(d, n);
        if (statSync(r).isDirectory()) recorrer(r);
        else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) archivos.push(r);
      }
    };
    for (const c of carpetas) recorrer(join(raiz, c));
    expect(archivos.length).toBeGreaterThan(300);
    const malo = /instanceof (ErrorApi|Error) \? \w+\.message : String\(/;
    const conFallo = archivos
      .filter((a) => malo.test(readFileSync(a, 'utf8')))
      .map((a) => a.slice(raiz.length + 1));
    expect(conFallo).toEqual([]);
  });
});
