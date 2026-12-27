import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { AVISOS, notificar, usarTransporteAvisos } from './notificaciones';
import { avisoOfertaOperacion } from './operaciones';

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

describe('C-OFERTA-AVISO-NORMAL · la vuelta atrás: la oferta como aviso normal, con interruptor', () => {
  afterEach(() => usarTransporteAvisos(null));

  type Completo = Mensaje & { title?: string; ttl?: number };

  async function conductor() {
    const m = mundo();
    const rep = await m.cuenta('repartidor');
    const admin = await m.cuenta('admin');
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      {
        token: 'ExponentPushToken[driver-pinta]',
        plataforma: 'android',
        capacidades: ['ofertas-bucle', 'oferta-pantalla-completa'],
      },
      rep.token,
    );
    const ofrecer = (db: D1Database = m.DB) =>
      notificar({} as never, db, rep.id, (i) =>
        avisoOfertaOperacion(i, 'carro', 1082, 'USD', 2.6, 'op-1', 35),
      );
    const poner = (encendido: unknown, token = admin.token) =>
      m.llamar('PUT', '/datos/admin/oferta-aviso-normal', { encendido }, token);
    return { m, rep, admin, ofrecer, poner };
  }

  it('nace como hoy; encendido va la normal entera; apagado vuelve la de datos, sin publicar', async () => {
    const mandados = expoFalso() as Completo[];
    const { m, admin, ofrecer, poner } = await conductor();
    const ver = async () =>
      (await m.llamar('GET', '/datos/admin/oferta-aviso-normal', undefined, admin.token)).datos;
    expect(await ver()).toEqual({ encendido: false });
    await ofrecer();
    expect(mandados.at(-1)?.data.tipo).toBe('oferta_pantalla');
    expect(mandados.at(-1)?.title).toBeUndefined();

    expect((await poner(true)).estado).toBe(200);
    expect(await ver()).toEqual({ encendido: true });
    await ofrecer();
    expect(mandados.at(-1)).toMatchObject({
      channelId: 'ofertas',
      sound: 'oferta_larga.wav',
      ttl: 35,
      data: { tipo: 'oferta_operacion', operacionId: 'op-1' },
    });
    expect(mandados.at(-1)?.title).toContain('$10.82');

    await poner(false);
    await ofrecer();
    expect(mandados.at(-1)?.data.tipo).toBe('oferta_pantalla');
    expect(mandados).toHaveLength(3);
    const { results } = await m.DB.prepare(
      "SELECT actor_id FROM auditoria_admin WHERE accion = 'oferta_aviso_normal.cambiar'",
    ).all<{ actor_id: string }>();
    expect(results).toEqual([{ actor_id: admin.id }, { actor_id: admin.id }]);
  });

  it('solo el equipo con permiso lo cambia, y solo con sí o no', async () => {
    const { rep, poner } = await conductor();
    expect((await poner(true, rep.token)).estado).toBe(403);
    expect((await poner('si')).estado).toBe(400);
  });

  it('una lectura por minuto, ninguna en otros avisos, y si no se puede leer sigue como hoy', async () => {
    const mandados = expoFalso() as Completo[];
    const { m, rep, ofrecer } = await conductor();
    let lecturas = 0;
    let falla = false;
    const espia = () =>
      new Proxy(m.DB, {
        get(t, k) {
          if (k === 'prepare')
            return (sql: string) => {
              if (sql !== 'SELECT valor FROM config WHERE clave = ?') return t.prepare(sql);
              lecturas += 1;
              if (falla) throw new Error('base ocupada');
              return t.prepare(sql);
            };
          const v = Reflect.get(t, k) as unknown;
          return typeof v === 'function' ? (v as () => unknown).bind(t) : v;
        },
      });
    const db = espia();
    await notificar({} as never, db, rep.id, { titulo: 'a', cuerpo: 'b' });
    expect(lecturas).toBe(0);
    await ofrecer(db);
    await ofrecer(db);
    expect(lecturas).toBe(1);

    falla = true;
    const registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await ofrecer(espia());
    expect(mandados.at(-1)?.data.tipo).toBe('oferta_pantalla');
    expect(registro).toHaveBeenCalled();
    registro.mockRestore();
  });

  it('encendido, todas llevan la misma etiqueta (la nueva reemplaza a la vencida); la app vieja, nada', async () => {
    const mandados = expoFalso() as (Completo & { tag?: string })[];
    const { m, rep, ofrecer, poner } = await conductor();
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      {
        token: 'ExponentPushToken[driver-vieja]',
        plataforma: 'android',
        capacidades: ['ofertas-bucle'],
      },
      rep.token,
    );
    const de = (token: string) =>
      mandados.filter((x) => (x as { to?: string }).to === `ExponentPushToken[${token}]`);
    await ofrecer();
    expect(mandados.some((x) => 'tag' in x)).toBe(false);
    const viejaAntes = de('driver-vieja');
    expect(viejaAntes).toHaveLength(1);

    await poner(true);
    mandados.length = 0;
    await ofrecer();
    await notificar({} as never, m.DB, rep.id, (i) =>
      AVISOS.ofertaNueva(i, '$5.00', '1.2', 'pedido-2', 45),
    );
    const [viaje, comida] = de('driver-pinta');
    expect(viaje?.tag).toBeTruthy();
    expect(comida?.tag).toBe(viaje?.tag);
    expect(de('driver-vieja')[0]).toEqual(viejaAntes[0]);
    expect(de('driver-vieja').some((x) => 'tag' in x)).toBe(false);

    // Otro aviso no la lleva: borraría la oferta de la bandeja.
    mandados.length = 0;
    await notificar({} as never, m.DB, rep.id, { titulo: 'a', cuerpo: 'b' });
    expect(mandados.length).toBeGreaterThan(0);
    expect(mandados.some((x) => 'tag' in x)).toBe(false);
  });
});
