import { afterEach, describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { AVISOS, notificar, usarTransporteAvisos } from './notificaciones';
import { avisoOfertaOperacion } from './operaciones';
import { avisoPrueba } from './pruebaTimbre';
import { leerOfertaPantalla } from '@tumbite/compartido';

/**
 * C-OFERTA-SUENA-EN-BUCLE (18 nov 2026; todos los países): con la app cerrada, la oferta llega por el
 * canal NUEVO «ofertas» de Android (importancia máxima) con el tono de 29 s, que iOS también toca.
 * Solo a los teléfonos que dijeron tener ese canal: Driver 25 y anteriores no lo tienen, y Android
 * NO muestra un aviso de un canal que no existe. Esos siguen por «pedidos» con oferta.wav.
 */
type Mensaje = { to: string; channelId?: string; sound?: string; data: Record<string, string> };

function expoFalso() {
  const mandados: Mensaje[] = [];
  usarTransporteAvisos(async (_url, init) => {
    const lote = JSON.parse(String(init.body)) as Mensaje[];
    mandados.push(...lote);
    return new Response(JSON.stringify({ data: lote.map(() => ({ status: 'ok' })) }), {
      status: 200,
    });
  });
  return mandados;
}

describe('la oferta va por el canal de ofertas solo donde existe', () => {
  afterEach(() => usarTransporteAvisos(null));

  it('Driver nuevo: canal «ofertas» con el tono largo; Driver 25: «pedidos» con oferta.wav', async () => {
    const mandados = expoFalso();
    const m = mundo();
    const rep = await m.cuenta('repartidor');
    const nuevo = 'ExponentPushToken[driver-nuevo]';
    const viejo = 'ExponentPushToken[driver-25]';
    expect(
      (
        await m.llamar(
          'POST',
          '/datos/cuentas/dispositivo',
          { token: nuevo, plataforma: 'android', capacidades: ['ofertas-bucle'] },
          rep.token,
        )
      ).estado,
    ).toBe(200);
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: viejo, plataforma: 'android' },
      rep.token,
    );

    for (const aviso of [
      (i: 'es' | 'en') => AVISOS.ofertaNueva(i, '$8.00', '1.2'),
      (i: 'es' | 'en') => avisoOfertaOperacion(i, 'moto', 500, 'USD', 2),
    ]) {
      mandados.length = 0;
      await notificar({} as never, m.DB, rep.id, aviso);
      const n = mandados.find((x) => x.to === nuevo);
      const v = mandados.find((x) => x.to === viejo);
      expect(n).toMatchObject({ channelId: 'ofertas', sound: 'oferta_larga.wav' });
      expect(n?.data.tipo).toMatch(/^oferta/);
      expect(v).toMatchObject({ channelId: 'pedidos', sound: 'oferta.wav' });
    }

    // Lo que no es una oferta sigue por «pedidos», también en el Driver nuevo.
    mandados.length = 0;
    await notificar({} as never, m.DB, rep.id, { titulo: 'a', cuerpo: 'b' });
    expect(mandados.find((x) => x.to === nuevo)).toMatchObject({ channelId: 'pedidos' });
  });

  it('volver a registrarse sin capacidades no borra las que el teléfono ya dijo', async () => {
    const mandados = expoFalso();
    const m = mundo();
    const rep = await m.cuenta('repartidor');
    const t = 'ExponentPushToken[driver-x]';
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: t, capacidades: ['ofertas-bucle'] },
      rep.token,
    );
    await m.llamar('POST', '/datos/cuentas/dispositivo', { token: t }, rep.token);
    await notificar({} as never, m.DB, rep.id, (i) => AVISOS.ofertaNueva(i, '$8.00', '1.2'));
    expect(mandados.at(-1)).toMatchObject({ channelId: 'ofertas' });
  });

  // C-CANALES-AVISOS (24 nov 2026): una capacidad desconocida ya no tumba el registro (una app más
  // nueva que el servidor seguiría sin avisos); se ignora y no llega a la base.
  it('una capacidad desconocida no entra (se ignora sin tumbar el registro)', async () => {
    const m = mundo();
    const rep = await m.cuenta('repartidor');
    expect(
      (
        await m.llamar(
          'POST',
          '/datos/cuentas/dispositivo',
          { token: 'ExponentPushToken[driver-y]', capacidades: ['<script>'] },
          rep.token,
        )
      ).estado,
    ).toBeLessThan(300);
    const f = await m.DB.prepare('SELECT capacidades FROM dispositivos WHERE token = ?')
      .bind('ExponentPushToken[driver-y]')
      .first<{ capacidades: string | null }>();
    expect(f?.capacidades).toBeNull();
  });
});

describe('C-OFERTA-SOBRE-BLOQUEO · la oferta como aviso de datos al Driver que la pinta sobre el bloqueo', () => {
  afterEach(() => usarTransporteAvisos(null));

  it('con la capacidad: aviso de datos con sus textos y su vigencia; sin ella, como siempre', async () => {
    const mandados = expoFalso() as (Mensaje & {
      title?: string;
      ttl?: number;
      priority?: string;
    })[];
    const m = mundo();
    const rep = await m.cuenta('repartidor');
    const pantalla = 'ExponentPushToken[driver-pantalla]';
    const normal = 'ExponentPushToken[driver-normal]';
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      {
        token: pantalla,
        plataforma: 'android',
        capacidades: ['ofertas-bucle', 'oferta-pantalla-completa'],
      },
      rep.token,
    );
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: normal, plataforma: 'android', capacidades: ['ofertas-bucle'] },
      rep.token,
    );
    await notificar({} as never, m.DB, rep.id, (i) =>
      avisoOfertaOperacion(i, 'carro', 1082, 'USD', 2.6, 'op-1', 35),
    );
    const p = mandados.find((x) => x.to === pantalla);
    const n = mandados.find((x) => x.to === normal);
    expect(p?.title).toBeUndefined();
    expect(p?.channelId).toBeUndefined();
    expect(p).toMatchObject({ priority: 'high', ttl: 35 });
    expect(p?.data).toMatchObject({
      tipo: 'oferta_pantalla',
      tipoOferta: 'oferta_operacion',
      operacionId: 'op-1',
      segundos: '35',
    });
    expect(p?.data.titulo).toContain('$10.82');
    expect(n).toMatchObject({ channelId: 'ofertas', sound: 'oferta_larga.wav' });
    expect(n?.title).toContain('$10.82');

    // Lo que no es oferta le llega normal también al teléfono con la capacidad.
    mandados.length = 0;
    await notificar({} as never, m.DB, rep.id, { titulo: 'a', cuerpo: 'b' });
    expect(mandados.find((x) => x.to === pantalla)?.title).toBe('a');
  });
});

/**
 * C-OFERTA-MUDA (26 dic 2026; todos los países, Android). Medido en Android 16: con un aviso de Driver
 * sin atender, el sistema junta el siguiente aviso NORMAL y lo marca silencioso; la oferta llegaba muda.
 * La que pinta la propia app suena, tenga o no el permiso de pantalla completa. Por eso va por datos a
 * todo Driver de Android que trae el módulo (0.1.160 en adelante), aunque no declare la capacidad.
 */
describe('C-OFERTA-MUDA · la oferta por datos a todo Driver de Android que la sabe pintar', () => {
  afterEach(() => usarTransporteAvisos(null));

  type Mandado = Mensaje & { title?: string; ttl?: number; priority?: string };
  type Telefono = {
    version: string | null;
    plataforma?: string;
    app?: string | null;
    capacidades?: string | null;
  };
  const deViaje = (i: 'es' | 'en') =>
    avisoOfertaOperacion(i, 'carro', 1082, 'USD', 2.6, 'op-1', 35);

  async function conductorCon(telefonos: Telefono[]) {
    const mandados = expoFalso() as Mandado[];
    const m = mundo();
    const rep = await m.cuenta('repartidor');
    const token = (n: number) => `ExponentPushToken[t-${n}]`;
    for (const [n, t] of telefonos.entries())
      await m.DB.prepare(
        "INSERT INTO dispositivos (token, usuario_id, plataforma, idioma, app, version, capacidades) VALUES (?, ?, ?, 'es', ?, ?, ?)",
      )
        .bind(
          token(n),
          rep.id,
          t.plataforma ?? 'android',
          t.app === undefined ? 'repartidor' : t.app,
          t.version,
          t.capacidades === undefined ? 'ofertas-bucle' : t.capacidades,
        )
        .run();
    const de = (n: number) => mandados.find((x) => x.to === token(n));
    return { m, rep, mandados, de };
  }

  it('Driver 0.1.160 y más nuevas, sin la capacidad: aviso de datos', async () => {
    const telefonos = ['0.1.160', '0.1.188', '0.1.200', '0.1.1000', '0.2.0', '1.0.0'].map(
      (version) => ({ version }),
    );
    const { m, rep, de } = await conductorCon(telefonos);
    await notificar({} as never, m.DB, rep.id, deViaje);
    for (const [n, t] of telefonos.entries()) {
      const p = de(n);
      expect(p?.data, t.version).toMatchObject({
        tipo: 'oferta_pantalla',
        tipoOferta: 'oferta_operacion',
        operacionId: 'op-1',
        segundos: '35',
      });
      expect(p?.data.titulo).toContain('$10.82');
      expect(p?.title).toBeUndefined();
      expect(p?.channelId).toBeUndefined();
      expect(p).toMatchObject({ priority: 'high', ttl: 35 });
    }
  });

  it('por el registro de verdad de la app (la versión sale de su cabecera)', async () => {
    const { m, rep, mandados } = await conductorCon([]);
    const t = 'ExponentPushToken[driver-real]';
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: t, plataforma: 'android', capacidades: ['ofertas-bucle', 'timbre-bienvenida'] },
      rep.token,
      { 'x-tumbite-app': 'repartidor/0.1.188 android' },
    );
    expect(r.estado).toBe(200);
    await notificar({} as never, m.DB, { id: rep.id, app: 'repartidor' }, deViaje);
    expect(mandados.find((x) => x.to === t)?.data.tipo).toBe('oferta_pantalla');
  });

  it('ante la duda, el aviso normal: versión vieja, vacía o rara, iPhone, web, otra app o sin el canal', async () => {
    const telefonos: Telefono[] = [
      { version: '0.1.99' }, // como texto sería «mayor» que 0.1.160
      { version: '0.1.159' },
      { version: '0.1.0' },
      { version: null },
      { version: '' },
      { version: '0.1' },
      { version: 'v0.1.200' },
      { version: '0.1.200-beta' },
      { version: '0.1.200', plataforma: 'ios' },
      { version: '0.1.200', plataforma: 'web' },
      { version: '0.1.200', app: null },
    ];
    const { m, rep, de } = await conductorCon([
      ...telefonos,
      { version: '0.1.200', capacidades: null },
    ]);
    await notificar({} as never, m.DB, rep.id, deViaje);
    for (const [n, t] of telefonos.entries()) {
      expect(de(n)?.title, JSON.stringify(t)).toContain('$10.82');
      expect(de(n)).toMatchObject({ channelId: 'ofertas', sound: 'oferta_larga.wav' });
      expect(de(n)?.data.tipo).toBe('oferta_operacion');
    }
    // Sin el canal de ofertas declarado, Android no mostraría lo que pinte la app: sigue por «pedidos».
    expect(de(telefonos.length)).toMatchObject({ channelId: 'pedidos', sound: 'oferta.wav' });
  });

  it('una oferta sin su número va normal: la app no sabría pintarla y se perdería', async () => {
    const { m, rep, de } = await conductorCon([{ version: '0.1.200' }]);
    await notificar({} as never, m.DB, rep.id, (i) => AVISOS.ofertaNueva(i, '$8.00', '1.2'));
    expect(de(0)?.title).toContain('$8.00');
    expect(de(0)).toMatchObject({ channelId: 'ofertas' });
  });

  it('quien declara la capacidad recibe lo mismo de siempre, y sin declararla llega idéntica', async () => {
    const { m, rep, de } = await conductorCon([
      { version: null, capacidades: 'ofertas-bucle,oferta-pantalla-completa' },
      { version: '0.1.188', capacidades: 'ofertas-bucle,oferta-pantalla-completa' },
      { version: '0.1.188' },
    ]);
    await notificar({} as never, m.DB, rep.id, deViaje);
    const sinToken = (n: number) => ({ ...de(n), to: '' });
    expect(de(0)?.data.tipo).toBe('oferta_pantalla');
    expect(sinToken(1)).toEqual(sinToken(0));
    expect(sinToken(2)).toEqual(sinToken(0));
  });

  it('dinero, pánico y lo demás siguen como avisos normales en la Driver nueva', async () => {
    const { m, rep, mandados, de } = await conductorCon([
      { version: '0.1.200', capacidades: 'ofertas-bucle,canal-panico,canal-dinero' },
    ]);
    for (const [aviso, canal] of [
      [{ titulo: 'a', cuerpo: 'b' }, 'pedidos'],
      [{ titulo: 'a', cuerpo: 'b', canal: 'dinero' }, 'dinero'],
      [{ titulo: 'a', cuerpo: 'b', canal: 'panico' }, 'panico'],
    ] as const) {
      mandados.length = 0;
      await notificar({} as never, m.DB, rep.id, aviso);
      expect(de(0)).toMatchObject({ title: 'a', channelId: canal });
    }
  });

  it('las ofertas reales (viaje, comida y prueba de timbre) las sabe leer la app', async () => {
    const { m, rep, mandados, de } = await conductorCon([{ version: '0.1.160' }]);
    for (const [aviso, id] of [
      [deViaje, 'op-1'],
      [(i: 'es' | 'en') => AVISOS.ofertaNueva(i, '$8.00', '1.2', 'ped-1', 45), 'ped-1'],
      [(i: 'es' | 'en') => avisoPrueba(i, 'moto', 'timbre-1', 35), 'timbre-1'],
    ] as const) {
      mandados.length = 0;
      await notificar({} as never, m.DB, rep.id, aviso);
      expect(leerOfertaPantalla({ data: de(0)?.data })).toMatchObject({ id });
    }
  });

  /** Expo contesta a cada pedido lo que diga `respuestas` (el último vale para los siguientes). */
  function expoQueContesta(...respuestas: ((lote: Mandado[]) => Response)[]) {
    const pedidos: Mandado[][] = [];
    usarTransporteAvisos(async (_url, init) => {
      const lote = JSON.parse(String(init.body)) as Mandado[];
      pedidos.push(lote);
      return respuestas.at(Math.min(pedidos.length, respuestas.length) - 1)!(lote);
    });
    return pedidos;
  }
  const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status });
  const todoOk = (lote: Mandado[]) => json({ data: lote.map((x) => ({ status: 'ok', id: x.to })) });

  it('si Expo rechaza la de datos de un teléfono, ese recibe la normal; el que sí la tomó, solo una', async () => {
    const { m, rep } = await conductorCon([{ version: '0.1.200' }, { version: '0.1.188' }]);
    const malo = 'ExponentPushToken[t-0]';
    const pedidos = expoQueContesta(
      (lote) =>
        json({
          data: lote.map((x) =>
            x.to === malo
              ? { status: 'error', message: 'x', details: { error: 'MessageTooBig' } }
              : { status: 'ok', id: x.to },
          ),
        }),
      todoOk,
    );
    const r = await notificar({} as never, m.DB, rep.id, deViaje);
    expect(pedidos).toHaveLength(2);
    expect(pedidos[1]).toHaveLength(1);
    expect(pedidos[1]![0]).toMatchObject({ to: malo, channelId: 'ofertas' });
    expect(pedidos[1]![0]!.title).toContain('$10.82');
    expect(r.enviados).toBe(2);
    expect(r.tickets).toHaveLength(2);
  });

  it('si Expo rechaza el pedido entero, sale el aviso normal a todos', async () => {
    const { m, rep } = await conductorCon([{ version: '0.1.200' }, { version: '0.1.99' }]);
    const pedidos = expoQueContesta(
      () => json({ errors: [{ code: 'VALIDATION_ERROR' }] }, 400),
      todoOk,
    );
    const r = await notificar({} as never, m.DB, rep.id, deViaje);
    expect(pedidos).toHaveLength(2);
    expect(pedidos[1]!.map((x) => x.channelId)).toEqual(['ofertas', 'ofertas']);
    expect(r.enviados).toBe(2);
  });

  it('nunca dos avisos: si salió, si no se sabe o si el teléfono ya no existe, no se repite', async () => {
    const { m, rep } = await conductorCon([{ version: '0.1.200' }]);
    const rechazo = (error: string) => (lote: Mandado[]) =>
      json({ data: lote.map(() => ({ status: 'error', details: { error } })) });
    for (const respuesta of [
      todoOk,
      () => json({ data: [] }), // contestó algo que no se entiende: pudo haber salido
      rechazo('DeviceNotRegistered'),
    ]) {
      const pedidos = expoQueContesta(respuesta);
      await notificar({} as never, m.DB, rep.id, deViaje);
      expect(pedidos).toHaveLength(1);
    }
  });

  it('un rechazo de un aviso normal no se repite (sigue como siempre)', async () => {
    const { m, rep } = await conductorCon([{ version: '0.1.99' }]);
    const pedidos = expoQueContesta((lote) =>
      json({ data: lote.map(() => ({ status: 'error', details: { error: 'MessageTooBig' } })) }),
    );
    await notificar({} as never, m.DB, rep.id, deViaje);
    expect(pedidos).toHaveLength(1);
  });
});
