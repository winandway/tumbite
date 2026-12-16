import { describe, expect, it } from 'vitest';
import { RUTA_RELOJ_GITHUB, SONDAS, correrSondas, tocarRelojProduccion } from './relojProduccion';

describe('C-RELOJ-PRODUCCION-CLOUDFLARE', () => {
  const env = { BACKEND_URL: 'https://prod.ejemplo.com', RELOJ_SECRETO: 'r'.repeat(48) };

  it('llama a la ruta del reloj de GitHub con el secreto y reintenta ante fallas del servidor', async () => {
    const vistas: { url: string; secreto: string | null; metodo?: string }[] = [];
    const respuestas = [503, 200];
    const r = await tocarRelojProduccion(env, async (u, init) => {
      vistas.push({
        url: String(u),
        secreto: new Headers(init?.headers).get('x-reloj-secreto'),
        metodo: init?.method,
      });
      return new Response('{}', { status: respuestas.shift() ?? 500 });
    });
    expect(r).toEqual({ ok: true, estado: 200, intentos: 2 });
    expect(vistas[0]).toEqual({
      url: `https://prod.ejemplo.com${RUTA_RELOJ_GITHUB}`,
      secreto: env.RELOJ_SECRETO,
      metodo: 'POST',
    });
  });

  it('un 404 (secreto equivocado) no se reintenta, y sin secreto no llama a nadie', async () => {
    let llamadas = 0;
    const no = await tocarRelojProduccion(env, async () => {
      llamadas++;
      return new Response('', { status: 404 });
    });
    expect(no).toEqual({ ok: false, estado: 404, intentos: 1 });
    expect(llamadas).toBe(1);
    expect(await tocarRelojProduccion({ BACKEND_URL: env.BACKEND_URL })).toEqual({
      ok: false,
      estado: 0,
      intentos: 0,
    });
  });

  it('se rinde tras tres intentos si la red falla siempre', async () => {
    const r = await tocarRelojProduccion(env, async () => {
      throw new Error('sin red');
    });
    expect(r).toEqual({ ok: false, estado: 0, intentos: 3 });
  });

  it('su configuración apunta a producción, cada minuto, y no es el Worker de pruebas', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const c = readFileSync(join(__dirname, '..', 'wrangler.reloj-produccion.jsonc'), 'utf8');
    expect(c).toMatch(/"name": "tumbite-reloj-produccion"/);
    expect(c).toMatch(/"BACKEND_URL": "https:\/\/divoox\.com"/);
    expect(c).toMatch(/"crons": \["\* \* \* \* \*"\]/);
    expect(c).not.toMatch(/RELOJ_SECRETO"\s*:/);
  });

  it('C-ESTADO-MEDIDO: las sondas solo LEEN páginas públicas (GET), miden y viajan con la vuelta', async () => {
    const vistas: { url: string; metodo?: string }[] = [];
    let t = 1000;
    const r = await correrSondas(
      'https://prod.ejemplo.com',
      async (u, init) => {
        vistas.push({ url: String(u), metodo: init?.method });
        t += 120;
        if (String(u).endsWith('/status')) return new Response('', { status: 503 });
        if (String(u).endsWith('/datos/version')) throw new Error('sin red');
        return new Response('<html>', { status: 200 });
      },
      () => t,
    );
    // Ninguna sonda escribe: solo GET, y solo páginas públicas (nada de pedidos, cobros ni mensajes).
    expect(vistas.every((v) => v.metodo === 'GET')).toBe(true);
    for (const s of SONDAS) expect(s.ruta).not.toMatch(/pedido|cobro|pago|aviso|sms|reloj/);
    expect(r.map((x) => [x.nombre, x.http])).toEqual([
      ['portada', 200],
      ['estado', 503],
      ['api', 0],
    ]);
    expect(r.every((x) => x.ms >= 0)).toBe(true);

    const cabeceras: (string | null)[] = [];
    await tocarRelojProduccion(
      env,
      async (_u, init) => {
        cabeceras.push(new Headers(init?.headers).get('x-sondas'));
        return new Response('{}', { status: 200 });
      },
      3,
      r,
    );
    expect(JSON.parse(cabeceras[0] ?? 'null')).toEqual(r);
  });
});
