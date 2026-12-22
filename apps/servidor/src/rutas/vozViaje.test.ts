import { describe, expect, it } from 'vitest';
import { app } from '../app';
import { mundo } from '../pruebas/ayuda';
import { crearAlmacenPruebas } from '../pruebas/r2';

/**
 * C-VOZ-BIENVENIDA (22 dic 2026, Richard). La voz de Driver que saluda y despide al pasajero:
 * encendida de fábrica, el conductor la apaga (una fila, mirar no escribe), y los audios de los
 * nombres se sirven desde el almacén con caché larga.
 */
describe('C-VOZ-BIENVENIDA · servidor', () => {
  it('encendida de fábrica; apagar escribe una fila; repetir y mirar no escriben', async () => {
    const m = mundo();
    const conductor = await m.cuenta('repartidor');
    const cambios = async () =>
      Number((await m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>())?.n ?? 0);
    const leer = () => m.llamar('GET', '/datos/conductor/voz-viaje', undefined, conductor.token);

    expect((await leer()).datos).toEqual({ activa: true });
    const antes = await cambios();
    await leer();
    expect(await cambios()).toBe(antes);

    const r = await m.llamar(
      'PUT',
      '/datos/conductor/voz-viaje',
      { activa: false },
      conductor.token,
    );
    expect(r.estado).toBe(200);
    expect(await cambios()).toBe(antes + 1);
    expect((await leer()).datos).toEqual({ activa: false });

    await m.llamar('PUT', '/datos/conductor/voz-viaje', { activa: false }, conductor.token);
    expect(await cambios()).toBe(antes + 1);

    await m.llamar('PUT', '/datos/conductor/voz-viaje', { activa: true }, conductor.token);
    expect((await leer()).datos).toEqual({ activa: true });
  });

  it('solo el conductor la cambia, y solo con un sí o un no', async () => {
    const m = mundo();
    const cliente = await m.cuenta('cliente');
    const conductor = await m.cuenta('repartidor');
    expect(
      (await m.llamar('GET', '/datos/conductor/voz-viaje', undefined, cliente.token)).estado,
    ).toBe(403);
    expect((await m.llamar('GET', '/datos/conductor/voz-viaje')).estado).toBe(401);
    const malo = await m.llamar(
      'PUT',
      '/datos/conductor/voz-viaje',
      { activa: 'si' },
      conductor.token,
    );
    expect(malo.estado).toBe(400);
  });

  it('sirve el audio de un nombre desde el almacén; lo demás no existe', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await r2.bucket.put('voz-nombre/es/gloria-saludo.mp3', new Uint8Array([0xff, 0xfb, 1, 2, 3]));
    const ver = (url: string, method = 'GET') =>
      app.request(url, { method }, { DB: m.DB, BUCKET: r2.bucket });

    const ok = await ver('/datos/voz/es/gloria-saludo.mp3');
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('audio/mpeg');
    expect(ok.headers.get('cache-control')).toContain('max-age=604800');
    expect(new Uint8Array(await ok.arrayBuffer())).toEqual(new Uint8Array([0xff, 0xfb, 1, 2, 3]));
    expect((await ver('/datos/voz/es/gloria-saludo.mp3', 'HEAD')).status).toBe(200);

    expect((await ver('/datos/voz/es/maria-saludo.mp3')).status).toBe(404);
    expect((await ver('/datos/voz/fr/gloria-saludo.mp3')).status).toBe(404);
    expect((await ver('/datos/voz/es/..%2Fsecreto.mp3')).status).toBe(404);
    expect((await ver('/datos/voz/es/gloria-otro.mp3')).status).toBe(404);
  });

  it('el viaje del conductor dice en qué idioma saluda la voz (y nada más del pasajero)', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const viajes = readFileSync(join(__dirname, 'viajes.ts'), 'utf8');
    expect(viajes).toContain('p.idioma AS pasajero_idioma');
    expect(viajes).toContain(
      "voz_idioma: f.pasajero_idioma === 'en' ? 'en' : f.pasajero_idioma === 'es' ? 'es' : null,",
    );
  });
});
