import { afterEach, describe, expect, it, vi } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { usarTransporteAvisos } from './notificaciones';
import { usarTransporteCorreo } from './correo';

type Mensaje = {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
  channelId?: string;
  sound?: string;
};

function expoFalso(respuesta?: (m: Mensaje[]) => object) {
  const mandados: Mensaje[] = [];
  usarTransporteAvisos(async (_url, init) => {
    const lote = JSON.parse(String(init.body)) as Mensaje[];
    mandados.push(...lote);
    const cuerpo = respuesta ? respuesta(lote) : { data: lote.map(() => ({ status: 'ok' })) };
    return new Response(JSON.stringify(cuerpo), { status: 200 });
  });
  return mandados;
}
const TOKEN = 'ExponentPushToken[prueba-cliente-1]';

describe('avisos al celular', () => {
  afterEach(() => {
    usarTransporteAvisos(null);
    usarTransporteCorreo(null);
    vi.unstubAllGlobals();
  });

  it('el teléfono se registra, y un token mal formado no entra', async () => {
    const m = mundo();
    const u = await m.cuenta('cliente');
    expect(
      (
        await m.llamar(
          'POST',
          '/datos/cuentas/dispositivo',
          { token: 'basura', plataforma: 'ios' },
          u.token,
        )
      ).estado,
    ).toBe(400);
    expect(
      (
        await m.llamar(
          'POST',
          '/datos/cuentas/dispositivo',
          { token: TOKEN, plataforma: 'ios' },
          u.token,
        )
      ).estado,
    ).toBe(200);
    // Registrarlo dos veces no duplica.
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: TOKEN, plataforma: 'ios' },
      u.token,
    );
    const n = await m.DB.prepare('SELECT count(*) AS n FROM dispositivos').first<{ n: number }>();
    expect(n?.n).toBe(1);
    // Otra cuenta no puede quedarse con el token mientras siga activo; al salir, sí.
    const otra = await m.cuenta('cliente');
    expect(
      (await m.llamar('POST', '/datos/cuentas/dispositivo', { token: TOKEN }, otra.token)).estado,
    ).toBe(409);
    await m.llamar('DELETE', '/datos/cuentas/dispositivo', { token: TOKEN }, u.token);
    expect(
      (await m.llamar('POST', '/datos/cuentas/dispositivo', { token: TOKEN }, otra.token)).estado,
    ).toBe(200);
  });

  it('aceptado, en camino y entregado avisan al cliente; la oferta al repartidor; el pago al restaurante', async () => {
    const mandados = expoFalso();
    usarTransporteCorreo(
      async () => new Response(JSON.stringify({ success: true, rebotados: [] })),
    );
    vi.stubGlobal('fetch', async (url: string) =>
      /\/(payment_intents|customers|customer_sessions)/.test(url)
        ? new Response(JSON.stringify({ id: 'cs_1', client_secret: 'cs_1_secret_x' }))
        : new Response('{}', { status: 404 }),
    );
    const ENV = { STRIPE_SECRET_KEY: 'sk_test_x', YAD_TOKEN: 'x'.repeat(40) };
    const m = mundo(ENV);
    const dueno = await m.cuenta('restaurante', 'Luis Prueba');
    const admin = await m.cuenta('admin');
    const cliente = await m.cuenta('cliente', 'Rosa Prueba');
    const rep = await m.cuenta('repartidor', 'Pedro Veloz');
    for (const [u, tk] of [
      [cliente, 'cliente'],
      [dueno, 'dueno'],
      [rep, 'rep'],
    ] as const)
      await m.llamar(
        'POST',
        '/datos/cuentas/dispositivo',
        { token: `ExponentPushToken[${tk}]` },
        u.token,
      );
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    await m.llamar(
      'PATCH',
      `/datos/admin/restaurantes/${r.datos.restaurante.id}`,
      { estado: 'aprobado' },
      admin.token,
    );
    const p = await m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      { nombreEs: 'Cubano', precioCentavos: 1500 },
      dueno.token,
    );
    await m.abrir(dueno.token);
    const pedido = await m.llamar(
      'POST',
      '/datos/pedidos',
      {
        restauranteId: r.datos.restaurante.id,
        lineas: [{ platoId: p.datos.plato.id, cantidad: 2 }],
        propinaCentavos: 400,
        direccion: '200 Calle Prueba, Miami',
        lat: 25.78,
        lng: -80.2,
      },
      cliente.token,
    );
    const id = pedido.datos.pedidoId as string;
    await m.DB.prepare(
      "UPDATE pedidos SET estado = 'pagado', pagado_en = datetime('now') WHERE id = ?",
    )
      .bind(id)
      .run();

    await m.llamar('POST', `/datos/restaurante/pedidos/${id}/aceptar`, { minutos: 5 }, dueno.token);
    expect(mandados.at(-1)).toMatchObject({
      to: 'ExponentPushToken[cliente]',
      title: 'Your order is being prepared',
    });

    await m.llamar(
      'POST',
      '/datos/repartidor/conectar',
      { conectado: true, lat: 25.771, lng: -80.191 },
      rep.token,
    );
    await m.llamar('GET', '/datos/repartidor/ofertas', undefined, rep.token);
    const oferta = mandados.find((x) => x.to === 'ExponentPushToken[rep]');
    expect(oferta?.title).toContain('New delivery');

    await m.llamar('POST', `/datos/repartidor/ofertas/${id}/aceptar`, {}, rep.token);
    await m.llamar('POST', `/datos/restaurante/pedidos/${id}/listo`, {}, dueno.token);
    await m.recoger(id, rep.token, dueno.token);
    expect(mandados.at(-1)).toMatchObject({
      to: 'ExponentPushToken[cliente]',
      body: 'Pedro picked up your food.',
    });
    await m.entregar(id, rep.token);
    expect(mandados.at(-1)?.title).toContain('Delivered');
    expect(mandados.at(-1)?.data.pedidoId).toBe(id);
  });

  it('un teléfono que ya no existe se apaga solo y el canario marca otros fallos', async () => {
    expoFalso((lote) => ({
      data: lote.map((x) =>
        x.to.includes('viejo')
          ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
          : { status: 'ok' },
      ),
    }));
    const m = mundo();
    const u = await m.cuenta('cliente');
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: 'ExponentPushToken[viejo]' },
      u.token,
    );
    const { notificar } = await import('./notificaciones');
    await notificar({} as never, m.DB, u.id, { titulo: 'a', cuerpo: 'b' });
    const f = await m.DB.prepare('SELECT activo FROM dispositivos WHERE token = ?')
      .bind('ExponentPushToken[viejo]')
      .first<{ activo: number }>();
    expect(f?.activo).toBe(0);
    expect((await m.llamar('GET', '/datos/salud')).datos.piezas.avisosCelular).toBe('ok');
  });

  it('C-AVISOS-POR-PROYECTO: con teléfonos de dos apps, cada proyecto sale en su envío y llega a todos', async () => {
    // Expo real: un envío con tokens de proyectos distintos se rechaza ENTERO con 400 y el mapa.
    const proyecto = (t: string) => (t.includes('driver') ? '@divoox/driver' : '@divoox/cliente');
    const envios: string[][] = [];
    usarTransporteAvisos(async (_url, init) => {
      const lote = JSON.parse(String(init.body)) as Mensaje[];
      envios.push(lote.map((x) => x.to));
      const grupos = new Map<string, string[]>();
      for (const x of lote)
        grupos.set(proyecto(x.to), [...(grupos.get(proyecto(x.to)) ?? []), x.to]);
      if (grupos.size > 1)
        return new Response(
          JSON.stringify({
            errors: [
              {
                code: 'PUSH_TOO_MANY_EXPERIENCE_IDS',
                message:
                  'All push notification messages in the same request must be for the same project',
                details: Object.fromEntries(grupos),
              },
            ],
          }),
          { status: 400 },
        );
      return new Response(JSON.stringify({ data: lote.map(() => ({ status: 'ok', id: 'x' })) }), {
        status: 200,
      });
    });
    const m = mundo();
    const u = await m.cuenta('cliente');
    for (const token of ['ExponentPushToken[cliente-1]', 'ExponentPushToken[driver-1]'])
      await m.llamar('POST', '/datos/cuentas/dispositivo', { token }, u.token);
    const { notificar, enviarALosTelefonos } = await import('./notificaciones');
    const r = await notificar({} as never, m.DB, u.id, { titulo: 'a', cuerpo: 'b' });
    expect(r.enviados).toBe(2);
    expect(envios.slice(1).map((e) => e.length)).toEqual([1, 1]);
    // Lo mismo en los lotes de los avisos masivos, y los boletos vuelven en su orden.
    const lote = await enviarALosTelefonos({} as never, [
      { to: 'ExponentPushToken[driver-2]', title: 't', body: 'b' },
      { to: 'ExponentPushToken[cliente-2]', title: 't', body: 'b' },
      { to: 'ExponentPushToken[driver-3]', title: 't', body: 'b' },
    ]);
    expect([lote.ok, lote.fallos]).toEqual([3, 0]);
    expect(lote.tickets.map((t) => t.token)).toEqual([
      'ExponentPushToken[driver-2]',
      'ExponentPushToken[cliente-2]',
      'ExponentPushToken[driver-3]',
    ]);
    expect((await m.llamar('GET', '/datos/salud')).datos.piezas.avisosCelular).toBe('ok');
  });

  it('C-AVISOS-CONTADOS: cada aviso que falla queda contado en la base con su código y sobrevive al reinicio', async () => {
    const m = mundo();
    const u = await m.cuenta('cliente');
    const otra = await m.cuenta('cliente');
    await m.llamar('POST', '/datos/cuentas/dispositivo', { token: TOKEN }, u.token);
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: 'ExponentPushToken[otra-1]' },
      otra.token,
    );
    const { notificar, enviarALosTelefonos } = await import('./notificaciones');
    // Un fallo suelto (credenciales del proveedor) a una persona: contado, pero la pieza sigue en ok.
    expoFalso((lote) => ({
      data: lote.map(() => ({
        status: 'error',
        message: 'sin credenciales',
        details: { error: 'InvalidCredentials' },
      })),
    }));
    await notificar({} as never, m.DB, u.id, { titulo: 'a', cuerpo: 'b' });
    usarTransporteAvisos(null); // «reinicio»: la memoria de la instancia se borra
    let salud = (await m.llamar('GET', '/datos/salud')).datos;
    expect(salud.piezas.avisosCelular).toBe('ok');
    expect(salud.detalles.avisosCelular).toMatchObject({
      fallos24h: 1,
      personasSinAviso24h: 1,
      codigos: { InvalidCredentials: 1 },
    });
    // El envío entero rechazado (400) a otra persona y un lote masivo: tres fallos más en la hora.
    usarTransporteAvisos(
      async () =>
        new Response(JSON.stringify({ errors: [{ code: 'PUSH_TOO_MANY_NOTIFICATIONS' }] }), {
          status: 400,
        }),
    );
    await notificar({} as never, m.DB, otra.id, { titulo: 'a', cuerpo: 'b' });
    await enviarALosTelefonos({ DB: m.DB } as never, [
      { to: 'ExponentPushToken[x-1]', title: 't', body: 'b' },
      { to: 'ExponentPushToken[x-2]', title: 't', body: 'b' },
    ]);
    usarTransporteAvisos(null);
    salud = (await m.llamar('GET', '/datos/salud')).datos;
    expect(salud.piezas.avisosCelular).toBe('error');
    expect(salud.detalles.avisosCelular).toMatchObject({
      fallos24h: 4,
      personasSinAviso24h: 2,
      fallosUltimaHora: 4,
      codigos: { InvalidCredentials: 1, PUSH_TOO_MANY_NOTIFICATIONS: 3 },
      origen: 'nuestro',
    });
    // Ninguna llave de teléfono en la salud.
    expect(JSON.stringify(salud.detalles.avisosCelular)).not.toContain('ExponentPushToken');
  });

  it('C-AVISOS-REINTENTO: un 503 de Expo se reintenta con espera y llega; si Expo sigue caído, el canario dice que es del servicio externo', async () => {
    const m = mundo();
    const u = await m.cuenta('repartidor');
    await m.llamar('POST', '/datos/cuentas/dispositivo', { token: TOKEN }, u.token);
    const { notificar, ESPERAS_REINTENTO_AVISOS_MS } = await import('./notificaciones');
    const esperas: number[] = [];
    const espera = async (ms: number) => {
      esperas.push(ms);
    };
    // Expo contesta 503 dos veces y a la tercera acepta: el aviso llega y no se cuenta como fallo.
    let llamadas = 0;
    usarTransporteAvisos(async (_url, init) => {
      llamadas += 1;
      if (llamadas <= 2) return new Response('Service Unavailable', { status: 503 });
      const lote = JSON.parse(String(init.body)) as Mensaje[];
      return new Response(JSON.stringify({ data: lote.map(() => ({ status: 'ok', id: 't' })) }), {
        status: 200,
      });
    }, espera);
    await notificar({} as never, m.DB, u.id, { titulo: 'Oferta', cuerpo: 'Nueva oferta' });
    expect(llamadas).toBe(3);
    expect(esperas).toEqual([...ESPERAS_REINTENTO_AVISOS_MS]);
    let salud = (await m.llamar('GET', '/datos/salud')).datos;
    expect(salud.piezas.avisosCelular).toBe('ok');
    expect(salud.detalles.avisosCelular).toBeUndefined();
    // Un corte de red también se reintenta.
    llamadas = 0;
    usarTransporteAvisos(async (_url, init) => {
      llamadas += 1;
      if (llamadas === 1) throw new TypeError('network connection lost');
      const lote = JSON.parse(String(init.body)) as Mensaje[];
      return new Response(JSON.stringify({ data: lote.map(() => ({ status: 'ok', id: 't' })) }), {
        status: 200,
      });
    }, espera);
    await notificar({} as never, m.DB, u.id, { titulo: 'Oferta', cuerpo: 'Nueva oferta' });
    expect(llamadas).toBe(2);
    // Un 400 (algo nuestro) NO se reintenta.
    llamadas = 0;
    usarTransporteAvisos(async () => {
      llamadas += 1;
      return new Response(JSON.stringify({ errors: [{ code: 'VALIDATION_ERROR' }] }), {
        status: 400,
      });
    }, espera);
    await notificar({} as never, m.DB, u.id, { titulo: 'a', cuerpo: 'b' });
    expect(llamadas).toBe(1);
    salud = (await m.llamar('GET', '/datos/salud')).datos;
    expect(salud.detalles.avisosCelular).toMatchObject({ origen: 'nuestro' });
    // Expo caído de verdad: tres intentos y se cuenta como fallo del servicio externo.
    const m2 = mundo();
    const v = await m2.cuenta('repartidor');
    await m2.llamar('POST', '/datos/cuentas/dispositivo', { token: TOKEN }, v.token);
    llamadas = 0;
    usarTransporteAvisos(async () => {
      llamadas += 1;
      return new Response('Service Unavailable', { status: 503 });
    }, espera);
    for (let i = 0; i < 3; i += 1)
      await notificar({} as never, m2.DB, v.id, { titulo: 'a', cuerpo: 'b' });
    expect(llamadas).toBe(9);
    salud = (await m2.llamar('GET', '/datos/salud')).datos;
    expect(salud.piezas.avisosCelular).toBe('error');
    expect(salud.detalles.avisosCelular).toMatchObject({
      fallos24h: 3,
      codigos: { http_503: 3 },
      origen: 'servicio_externo',
    });
    expect(salud.detalles.avisosCelular.explicacion).toContain('Expo');
  });

  it('todo aviso va por el canal «pedidos» y el pedido nuevo suena con la alarma del restaurante', async () => {
    const mandados = expoFalso();
    const m = mundo();
    const u = await m.cuenta('restaurante');
    await m.llamar('POST', '/datos/cuentas/dispositivo', { token: TOKEN }, u.token);
    const { notificar, AVISOS } = await import('./notificaciones');
    await notificar({} as never, m.DB, u.id, { titulo: 'a', cuerpo: 'b' });
    expect(mandados.at(-1)).toMatchObject({ channelId: 'pedidos', sound: 'default' });
    await notificar({} as never, m.DB, u.id, AVISOS.pedidoNuevo('es', 'ABC12345'));
    expect(mandados.at(-1)).toMatchObject({ channelId: 'pedidos', sound: 'alarma.wav' });
    await notificar({} as never, m.DB, u.id, AVISOS.pedidoNuevo('en', 'ABC12345'));
    expect(mandados.at(-1)?.sound).toBe('alarma.wav');
  });
});

describe('avisos a más de cien registros', () => {
  afterEach(() => usarTransporteAvisos(null));
  it('envía 176 destinos en dos tandas y conserva la asociación entre boleto y dispositivo', async () => {
    const m = mundo();
    const u = await m.cuenta('cliente');
    const tokens = Array.from({ length: 176 }, (_, i) => 'ExponentPushToken[prueba-' + i + ']');
    await m.DB.batch(
      tokens.map((t) =>
        m.DB.prepare('INSERT INTO dispositivos(token,usuario_id) VALUES (?,?)').bind(t, u.id),
      ),
    );
    const tamanos: number[] = [];
    expoFalso((l) => {
      tamanos.push(l.length);
      return { data: l.map((x) => ({ status: 'ok', id: x.to })) };
    });
    const { notificar } = await import('./notificaciones');
    const r = await notificar({} as never, m.DB, u.id, { titulo: 'Prueba', cuerpo: 'Prueba' });
    expect(tamanos).toEqual([100, 76]);
    expect(r.enviados).toBe(176);
    expect(new Set(r.tickets.map((t) => t.token))).toEqual(new Set(tokens));
    expect(r.tickets.every((t) => t.id === t.token)).toBe(true);
  });
  it('un error intermedio no pierde los demás boletos ni repite envíos', async () => {
    const { enviarALosTelefonos } = await import('./notificaciones');
    const envios: number[] = [];
    usarTransporteAvisos(async (_url, init) => {
      const lote = JSON.parse(String(init.body)) as Mensaje[];
      envios.push(lote.length);
      if (envios.length === 2)
        return new Response(JSON.stringify({ errors: [{ code: 'VALIDATION_ERROR' }] }), {
          status: 400,
        });
      return new Response(JSON.stringify({ data: lote.map((x) => ({ id: x.to, status: 'ok' })) }));
    });
    const lista = Array.from({ length: 201 }, (_, i) => ({
      to: 'ExponentPushToken[lote-' + i + ']',
      title: 'a',
      body: 'b',
    }));
    const r = await enviarALosTelefonos({} as never, lista);
    expect(envios).toEqual([100, 100, 1]);
    expect(r.ok).toBe(101);
    expect(r.fallos).toBe(100);
    expect(r.tickets.at(-1)?.token).toBe(lista.at(-1)?.to);
  });
});

describe('respuestas tardías y parciales de Expo', () => {
  afterEach(() => usarTransporteAvisos(null));
  it('conserva 175 boletos si el segundo proyecto agota el tiempo y no repite el primero', async () => {
    const { enviarALosTelefonos } = await import('./notificaciones');
    const lista = Array.from({ length: 176 }, (_, i) => ({
      to: 'ExponentPushToken[ensayo-' + i + ']',
      title: 'a',
      body: 'b',
    }));
    const cantidades: number[] = [];
    usarTransporteAvisos(async (_url, init) => {
      const lote = JSON.parse(String(init.body)) as Mensaje[];
      cantidades.push(lote.length);
      if (cantidades.length === 1)
        return Response.json(
          {
            errors: [
              {
                code: 'PUSH_TOO_MANY_EXPERIENCE_IDS',
                details: { uno: [lote[0]!.to], dos: [lote[1]!.to] },
              },
            ],
          },
          { status: 400 },
        );
      if (cantidades.length === 3)
        throw Object.assign(new Error('tiempo'), { name: 'TimeoutError' });
      return Response.json({ data: lote.map((x) => ({ status: 'ok', id: x.to })) });
    });
    const m = mundo();
    const r = await enviarALosTelefonos({ DB: m.DB } as never, lista);
    expect(cantidades).toEqual([100, 1, 1, 98, 76]);
    expect(r.tickets.map((t) => t.id)).toEqual(lista.filter((_, i) => i !== 1).map((x) => x.to));
    expect(r.fallos).toBe(1);
  });
  it.each([0, 1, 3])('descarta %i boletos para dos aparatos', async (n) => {
    const { enviarALosTelefonos } = await import('./notificaciones');
    expoFalso(() => ({
      data: Array.from({ length: n }, () => ({
        status: 'error',
        details: { error: 'DeviceNotRegistered' },
      })),
    }));
    const r = await enviarALosTelefonos(
      { DB: mundo().DB } as never,
      ['a', 'b'].map((to) => ({ to, title: 'a', body: 'b' })),
    );
    expect(r).toMatchObject({ fallos: 2, noRegistrados: [], tickets: [] });
  });
  it.each([true, false])('protege la reinscripción con cambio de titular %s', async (cambio) => {
    const m = mundo(),
      u = await m.cuenta('cliente'),
      v = cambio ? await m.cuenta('cliente') : u;
    const alta = (token: string) =>
      m.llamar('POST', '/datos/cuentas/dispositivo', { token: TOKEN, plataforma: 'ios' }, token);
    await alta(u.token);
    usarTransporteAvisos(async () => {
      await m.DB.prepare('UPDATE dispositivos SET activo=0 WHERE token=?').bind(TOKEN).run();
      await alta(v.token);
      return Response.json({
        data: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }],
      });
    });
    const { notificar } = await import('./notificaciones');
    await notificar({} as never, m.DB, u.id, { titulo: 'a', cuerpo: 'b' });
    expect(
      await m.DB.prepare('SELECT usuario_id,activo FROM dispositivos WHERE token=?')
        .bind(TOKEN)
        .first(),
    ).toEqual({ usuario_id: v.id, activo: 1 });
  });
});
