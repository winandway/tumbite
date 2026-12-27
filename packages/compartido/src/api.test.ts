import { describe, expect, it, vi } from 'vitest';
import { ESTADO_CANCELADA, ErrorApi, crearApi } from './api';

// C-FOTO-CARA-A-LA-VISTA (23 nov 2026): con mala señal la subida de la foto de la cara se quedaba
// esperando para siempre, sin mensaje. Ahora se corta y dice qué pasó, con su motivo.
describe('subida de fotos con tiempo límite', () => {
  const colgada: typeof fetch = (_u, init) =>
    new Promise((_ok, falla) => {
      init?.signal?.addEventListener('abort', () => falla(new Error('abortado')));
    });
  it('una subida que no responde se corta y avisa que tardó (motivo «tiempo»)', async () => {
    const api = crearApi({ base: '', idioma: () => 'es', tiempoFotoMs: 30, fetch: colgada });
    const e = await api.subirFotoCon(new Blob(['x']), '/datos/foto').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorApi);
    expect(e).toMatchObject({ estado: 0, datos: { motivo: 'tiempo' } });
    expect((e as ErrorApi).message).toMatch(/tard/i);
  });
  it('sin red, el motivo es «sin_conexion»', async () => {
    const api = crearApi({
      base: '',
      fetch: () => Promise.reject(new Error('sin red')),
    });
    await expect(api.subirFoto(new Blob(['x']), '/datos/foto')).rejects.toMatchObject({
      estado: 0,
      datos: { motivo: 'sin_conexion' },
    });
  });
  it('el hito del embudo nunca rompe la pantalla, aunque falle', async () => {
    const pedidos: string[] = [];
    const api = crearApi({
      base: '',
      fetch: (u, init) => {
        pedidos.push(`${String(init?.method)} ${String(u)} ${String(init?.body)}`);
        return Promise.reject(new Error('sin red'));
      },
    });
    await expect(api.hito('camara_abierta')).resolves.toBe(false);
    expect(pedidos[0]).toBe('POST /datos/rastro/hito {"hito":"camara_abierta","motivo":""}');
  });
});

describe('cliente del servidor', () => {
  it('una respuesta que nunca llega se corta a tiempo y se cuenta como sin conexión', async () => {
    // Candado C-PEDIDO-CON-LIMITE: en el sitio de pruebas una petición quedó sin respuesta y la
    // pantalla del panel se quedó cargando para siempre.
    const api = crearApi({
      base: '',
      idioma: () => 'es',
      tiempoMs: 30,
      fetch: (_u, init) =>
        new Promise((_ok, falla) => {
          init?.signal?.addEventListener('abort', () => falla(new Error('abortado')));
        }),
    });
    await expect(api.pedir('GET', '/datos/lento')).rejects.toMatchObject({ estado: 0 });
  });

  // C-LECTURA-REINTENTO (30 oct 2026, hallado con REA): en el sitio de pruebas una sola petición de
  // lectura se perdía y la pantalla del caso de dinero se quedaba en «…»; ahora se repite una vez.
  it('una lectura que no responde se repite sola una vez y entrega los datos', async () => {
    let llamadas = 0;
    const api = crearApi({
      base: '',
      tiempoMs: 30,
      fetch: (_u, init) => {
        llamadas++;
        if (llamadas === 1)
          return new Promise((_ok, falla) => {
            init?.signal?.addEventListener('abort', () => falla(new Error('abortado')));
          });
        return Promise.resolve(new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
      },
    });
    await expect(api.pedir('GET', '/datos/caso')).resolves.toEqual({ ok: 1 });
    expect(llamadas).toBe(2);
  });

  it('un envío que no responde NO se repite (no se duplica la acción)', async () => {
    let llamadas = 0;
    const api = crearApi({
      base: '',
      tiempoMs: 30,
      fetch: (_u, init) => {
        llamadas++;
        return new Promise((_ok, falla) => {
          init?.signal?.addEventListener('abort', () => falla(new Error('abortado')));
        });
      },
    });
    await expect(api.pedir('POST', '/datos/accion', {})).rejects.toMatchObject({ estado: 0 });
    expect(llamadas).toBe(1);
  });

  // C-LECTURA-CORTADA (27 dic 2026): la app de clientes se cerró con «Cannot read property 'viajes' of
  // null»: la respuesta llegó cortada y se entregaba como `null`, igual que una buena.
  const cortada = () => new Response('{"viajes":[{"id":"v1"', { status: 200 });
  it('una lectura que llega cortada se repite y entrega los datos', async () => {
    let llamadas = 0;
    const api = crearApi({
      base: '',
      fetch: async () =>
        ++llamadas === 1
          ? cortada()
          : new Response(JSON.stringify({ viajes: [] }), { status: 200 }),
    });
    await expect(api.pedir('GET', '/datos/viajes/historial')).resolves.toEqual({ viajes: [] });
    expect(llamadas).toBe(2);
  });

  it('si llega cortada las dos veces, es «Sin conexión» y nunca un vacío', async () => {
    const api = crearApi({ base: '', idioma: () => 'es', fetch: async () => cortada() });
    await expect(api.pedir('GET', '/datos/viajes/historial')).rejects.toMatchObject({
      estado: 0,
      message: expect.stringContaining('Sin conexión'),
    });
  });

  it('un envío con la respuesta cortada no se repite ni se da por fallido', async () => {
    let llamadas = 0;
    const api = crearApi({
      base: '',
      fetch: async () => {
        llamadas++;
        return cortada();
      },
    });
    await expect(api.pedir('POST', '/datos/accion', {})).resolves.toBeNull();
    expect(llamadas).toBe(1);
  });

  it('una lectura que responde con error no se repite', async () => {
    let llamadas = 0;
    const api = crearApi({
      base: '',
      fetch: async () => {
        llamadas++;
        return new Response(JSON.stringify({ error: 'No' }), { status: 500 });
      },
    });
    await expect(api.pedir('GET', '/datos/x')).rejects.toMatchObject({ estado: 500 });
    expect(llamadas).toBe(1);
  });

  it('manda el token y devuelve los datos', async () => {
    let cabecera = '';
    const api = crearApi({
      base: 'https://x.test',
      token: () => 'abc',
      fetch: async (_url, init) => {
        cabecera = String((init?.headers as Record<string, string>).authorization);
        return new Response(JSON.stringify({ usuario: { id: '1' } }), { status: 200 });
      },
    });
    const r = await api.yo();
    expect(r.usuario.id).toBe('1');
    expect(cabecera).toBe('Bearer abc');
  });

  it('las apps (con token) no mandan la cookie del navegador; el panel (sin token) sí', async () => {
    // Candado C-SESION-APP: en la web la app y el panel comparten sitio; la cookie del panel
    // cambiaba de persona a la app del cliente.
    const vistas: (string | undefined)[] = [];
    const responder = async (_u: unknown, init?: RequestInit) => {
      vistas.push(init?.credentials);
      return new Response(JSON.stringify({ usuario: { id: '1' } }), { status: 200 });
    };
    await crearApi({ base: '', token: () => 'abc', fetch: responder }).yo();
    await crearApi({ base: '', token: () => null, fetch: responder }).yo();
    await crearApi({ base: '', fetch: responder }).yo();
    expect(vistas).toEqual(['omit', 'omit', 'include']);
  });

  it('convierte los errores del servidor en mensajes claros con su campo', async () => {
    const api = crearApi({
      base: '',
      fetch: async () =>
        new Response(JSON.stringify({ error: 'Ya existe', campo: 'correo' }), { status: 409 }),
    });
    await expect(api.entrar({ correo: 'a@b.com', clave: 'x' })).rejects.toMatchObject({
      estado: 409,
      campo: 'correo',
    });
  });

  it('sin internet avisa que lo escrito sigue ahí', async () => {
    const api = crearApi({ base: '', fetch: async () => Promise.reject(new TypeError('red')) });
    const e = await api.salir().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorApi);
    expect((e as ErrorApi).sinConexion).toBe(true);
    expect((e as ErrorApi).message).toContain('sigue aquí');
  });

  it('una respuesta rota no explota', async () => {
    const api = crearApi({ base: '', fetch: async () => new Response('no json', { status: 500 }) });
    await expect(api.yo()).rejects.toMatchObject({ estado: 500 });
  });

  // C-BUSCADOR-SERIO (15 nov 2026): el buscador cancela la búsqueda anterior al escribir otra letra.
  it('una lectura cancelada a propósito no se repite y termina como «cancelada»', async () => {
    let llamadas = 0;
    const api = crearApi({
      base: '',
      tiempoMs: 1_000,
      fetch: (_u, init) => {
        llamadas++;
        return new Promise((_ok, falla) => {
          init?.signal?.addEventListener('abort', () => falla(new Error('abortado')));
        });
      },
    });
    const corte = new AbortController();
    const promesa = api.pedir('GET', '/datos/admin/buscar?q=40', undefined, {
      senal: corte.signal,
    });
    corte.abort();
    await expect(promesa).rejects.toMatchObject({ estado: ESTADO_CANCELADA });
    expect(llamadas).toBe(1);
    // Ya cancelada antes de salir: ni siquiera sale.
    const otra = api.pedir('GET', '/datos/x', undefined, { senal: corte.signal });
    await expect(otra).rejects.toMatchObject({ estado: ESTADO_CANCELADA });
    expect(llamadas).toBe(1);
  });
});

/**
 * C-SIN-RED-LECTURA (23 dic 2026, prueba en el emulador de Gerencia) — todos los países. Al solo leer
 * (abrir la billetera, el inicio) sin señal salía «Sin conexión. Lo que escribiste sigue aquí», sin
 * haber escrito nada. En una lectura el aviso habla solo de la conexión; en un envío se queda como
 * estaba. Vista en ROJO antes del arreglo.
 */
describe('C-SIN-RED-LECTURA · el aviso sin red de una lectura no habla de lo escrito', () => {
  const sinRed: typeof fetch = () => Promise.reject(new Error('sin red'));
  for (const idioma of ['es', 'en'] as const) {
    it(`lectura (${idioma}): solo la conexión`, async () => {
      const api = crearApi({ base: '', idioma: () => idioma, fetch: sinRed });
      const e = (await api.pedir('GET', '/datos/billetera').catch((x: unknown) => x)) as ErrorApi;
      expect(e).toMatchObject({ estado: 0 });
      expect(e.message).toMatch(idioma === 'es' ? /^Sin conexión\./ : /^No connection\./);
      expect(e.message).not.toMatch(/escribiste|sigue aquí|your info|is safe/i);
    });
    it(`envío (${idioma}): lo escrito sigue aquí`, async () => {
      const api = crearApi({ base: '', idioma: () => idioma, fetch: sinRed });
      const e = (await api.pedir('POST', '/datos/algo', {}).catch((x: unknown) => x)) as ErrorApi;
      expect(e.message).toMatch(
        idioma === 'es' ? /Lo que escribiste sigue aquí/ : /Your info is safe here/,
      );
    });
  }
});

describe('C-PASO-GUARDADO-ANTES · el tope no depende de que la red obedezca al corte (T6, 23 dic 2026)', () => {
  const nunca = () => new Promise<never>(() => undefined);
  const lento = { base: '', tiempoMs: 20, tiempoFotoMs: 20 };

  it('una red que ignora el corte no deja la petición esperando para siempre', async () => {
    const api = crearApi({ ...lento, fetch: nunca as never });
    await expect(api.pedir('POST', '/x', {})).rejects.toMatchObject({ estado: 0 });
    await expect(api.pedir('GET', '/x')).rejects.toMatchObject({ estado: 0 });
    await expect(api.subirFoto(new Blob(['x']))).rejects.toMatchObject({
      estado: 0,
      datos: { motivo: 'tiempo' },
    });
  });

  it('llegó el encabezado y el resto nunca: también se corta', async () => {
    const aMedias = async () => ({ ok: true, status: 200, headers: new Headers(), json: nunca });
    const api = crearApi({ ...lento, fetch: aMedias as never });
    await expect(api.pedir('POST', '/x', {})).rejects.toMatchObject({ estado: 0 });
  });

  it('la petición sale en el mismo momento: lo que se guarda al cerrar una pantalla alcanza a salir', () => {
    // Rojo comprobado (23 dic): salía un instante después y el filtro del panel no se guardaba al salir.
    const hacer = vi.fn(nunca);
    const api = crearApi({ ...lento, fetch: hacer as never });
    api.pedir('PUT', '/x', {}).catch(() => undefined);
    expect(hacer).toHaveBeenCalledTimes(1);
  });

  it('cancelar a propósito suelta la espera aunque la red no conteste', async () => {
    const corte = new AbortController();
    const api = crearApi({ base: '', fetch: nunca as never });
    const p = api.pedir('GET', '/x', undefined, { senal: corte.signal });
    corte.abort();
    await expect(p).rejects.toMatchObject({ estado: -1 });
  });
});
