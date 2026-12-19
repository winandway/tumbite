import { afterEach, describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { usarTransporteAvisos } from './notificaciones';
import { revisarRecibosAvisos } from './recibosAvisos';

/**
 * C-RECIBOS-AVISOS (6 dic 2026, Guayana) — todos los países. Expo contesta «ok» al recibir un aviso,
 * pero eso solo dice que lo tomó: si llegó al teléfono se sabe por el RECIBO, que se pide aparte con
 * el número del ticket. Antes no se guardaba el ticket y nadie podía saber si la campaña llegó.
 * Ahora cada aviso de campaña deja su ticket, el reloj pide los recibos y anota entregado o fallo
 * con el motivo; el teléfono que ya no existe se apaga.
 */
type Mensaje = { to: string };

const SF = 'VE-SF';
const muerto = 'ExponentPushToken[muerto]';
const lleno = 'ExponentPushToken[lleno]';
const bueno = 'ExponentPushToken[bueno]';

function expoFalso() {
  const pedidos: string[][] = [];
  usarTransporteAvisos(async (url, init) => {
    if (String(url).includes('getReceipts')) {
      const { ids } = JSON.parse(String(init.body)) as { ids: string[] };
      pedidos.push(ids);
      const data: Record<string, unknown> = {};
      for (const id of ids) {
        if (id === `t-${muerto}`)
          data[id] = {
            status: 'error',
            message: 'not registered',
            details: { error: 'DeviceNotRegistered' },
          };
        else if (id === `t-${lleno}`)
          data[id] = {
            status: 'error',
            message: 'rate',
            details: { error: 'MessageRateExceeded' },
          };
        else if (id === `t-${bueno}`) data[id] = { status: 'ok' };
        // Cualquier otro: Expo todavía no tiene el recibo.
      }
      return new Response(JSON.stringify({ data }), { status: 200 });
    }
    const lote = JSON.parse(String(init.body)) as Mensaje[];
    return new Response(
      JSON.stringify({ data: lote.map((m) => ({ status: 'ok', id: `t-${m.to}` })) }),
      { status: 200 },
    );
  });
  return { pedidos };
}

async function preparar() {
  const m = mundo();
  const admin = await m.cuenta('admin');
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'San Félix', 'VE', 'USD', 'America/Caracas', 8.35, -62.65, 30, 1)",
  )
    .bind(SF)
    .run();
  const ids: Record<string, string> = {};
  for (const token of [muerto, lleno, bueno]) {
    const c = await m.cuenta('cliente');
    await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(SF, c.id).run();
    await m.llamar('POST', '/datos/cuentas/dispositivo', { token, plataforma: 'android' }, c.token);
    ids[token] = c.id;
  }
  return { m, admin, ids };
}

describe('C-RECIBOS-AVISOS: se sabe si cada aviso de campaña llegó', () => {
  afterEach(() => usarTransporteAvisos(null));

  it('dos relojes liquidan cada recibo una vez y respetan la renovación posterior', async () => {
    expoFalso();
    const { m, admin } = await preparar();
    await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: 'cli-conductores-cerca', publico: 'clientes', zona: SF },
      admin.token,
    );
    await m.DB.prepare("UPDATE avisos_recibos SET creado_en=datetime('now','-20 minutes')").run();
    const resultados = await Promise.all([
      revisarRecibosAvisos({} as never, m.DB),
      revisarRecibosAvisos({} as never, m.DB),
    ]);
    expect(resultados.reduce((n, r) => n + r.revisados, 0)).toBe(3);
    expect(
      await m.DB.prepare('SELECT activo FROM dispositivos WHERE token=?')
        .bind(muerto)
        .first('activo'),
    ).toBe(1);
  });
  it('dos relojes solo cuentan una vez y un fallo tardío no apaga al entregado', async () => {
    expoFalso();
    const { m, admin } = await preparar();
    await m.DB.prepare("UPDATE dispositivos SET visto_en=datetime('now','-25 minutes')").run();
    await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: 'cli-conductores-cerca', publico: 'clientes', zona: SF },
      admin.token,
    );
    await m.DB.prepare("UPDATE avisos_recibos SET creado_en=datetime('now','-20 minutes')").run();
    usarTransporteAvisos(async () => {
      // Otro reloj termina una entrega mientras el primero espera a Expo.
      await m.DB.prepare("UPDATE avisos_recibos SET estado='entregado' WHERE token=?")
        .bind(muerto)
        .run();
      return Response.json({
        data: {
          ['t-' + muerto]: { status: 'error', details: { error: 'DeviceNotRegistered' } },
          ['t-' + bueno]: { status: 'ok' },
        },
      });
    });
    expect(await revisarRecibosAvisos({} as never, m.DB)).toMatchObject({
      revisados: 1,
      entregados: 1,
      fallidos: 0,
    });
    expect(
      await m.DB.prepare('SELECT activo FROM dispositivos WHERE token=?')
        .bind(muerto)
        .first('activo'),
    ).toBe(1);
    expect(
      await m.DB.prepare('SELECT estado FROM avisos_recibos WHERE token=?')
        .bind(muerto)
        .first('estado'),
    ).toBe('entregado');
  });

  it('un recibo atrasado no desactiva un registro más reciente', async () => {
    expoFalso();
    const { m, admin } = await preparar();
    await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: 'cli-conductores-cerca', publico: 'clientes', zona: SF },
      admin.token,
    );
    await m.DB.prepare("UPDATE avisos_recibos SET creado_en=datetime('now','-20 minutes')").run();
    expect((await revisarRecibosAvisos({} as never, m.DB)).fallidos).toBe(2);
    expect(
      await m.DB.prepare('SELECT activo FROM dispositivos WHERE token=?')
        .bind(muerto)
        .first('activo'),
    ).toBe(1);
  });

  it('la campaña guarda un ticket por teléfono, unido a la campaña y a la persona', async () => {
    expoFalso();
    const { m, admin, ids } = await preparar();
    const r = await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: 'cli-conductores-cerca', publico: 'clientes', zona: SF },
      admin.token,
    );
    expect(r.estado).toBe(200);
    const campana = await m.DB.prepare('SELECT id FROM avisos_masivos').first<{ id: string }>();
    const t = await m.DB.prepare(
      'SELECT ticket_id, aviso_id, usuario_id, token, estado FROM avisos_recibos ORDER BY token',
    ).all<{
      ticket_id: string;
      aviso_id: string;
      usuario_id: string;
      token: string;
      estado: string;
    }>();
    expect(t.results).toHaveLength(3);
    for (const fila of t.results) {
      expect(fila.aviso_id).toBe(campana?.id);
      expect(fila.ticket_id).toBe(`t-${fila.token}`);
      expect(fila.usuario_id).toBe(ids[fila.token]);
      expect(fila.estado).toBe('enviado');
    }
  });

  it('el reloj pide los recibos: entregado, fallo con su motivo y el teléfono muerto se apaga', async () => {
    const expo = expoFalso();
    const { m, admin } = await preparar();
    await m.DB.prepare("UPDATE dispositivos SET visto_en=datetime('now','-25 minutes')").run();
    await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: 'cli-conductores-cerca', publico: 'clientes', zona: SF },
      admin.token,
    );

    // Recién enviados: Expo todavía no tiene recibos, el reloj no pregunta.
    expect(await revisarRecibosAvisos({} as never, m.DB)).toMatchObject({ revisados: 0 });
    expect(expo.pedidos).toHaveLength(0);

    await m.DB.prepare(
      "UPDATE avisos_recibos SET creado_en = datetime('now', '-20 minutes')",
    ).run();
    const r = await revisarRecibosAvisos({} as never, m.DB);
    expect(r).toMatchObject({ revisados: 3, entregados: 1, fallidos: 2 });
    const filas = await m.DB.prepare('SELECT token, estado, error FROM avisos_recibos').all<{
      token: string;
      estado: string;
      error: string;
    }>();
    const de = (t: string) => filas.results.find((f) => f.token === t);
    expect(de(bueno)).toMatchObject({ estado: 'entregado', error: '' });
    expect(de(muerto)).toMatchObject({ estado: 'fallo', error: 'DeviceNotRegistered' });
    expect(de(lleno)).toMatchObject({ estado: 'fallo', error: 'MessageRateExceeded' });
    const disp = await m.DB.prepare('SELECT activo FROM dispositivos WHERE token = ?')
      .bind(muerto)
      .first<{ activo: number }>();
    expect(disp?.activo).toBe(0);

    // Ya revisados: la vuelta siguiente no vuelve a preguntar ni escribe.
    const pedidosAntes = expo.pedidos.length;
    expect(await revisarRecibosAvisos({} as never, m.DB)).toMatchObject({ revisados: 0 });
    expect(expo.pedidos.length).toBe(pedidosAntes);
  });

  it('un ticket sin recibo después de un día queda «sin recibo» y no se pregunta más', async () => {
    expoFalso();
    const { m } = await preparar();
    await m.DB.prepare(
      "INSERT INTO avisos_recibos (ticket_id, aviso_id, usuario_id, token, creado_en) VALUES ('t-perdido', 'a1', 'u1', 'ExponentPushToken[x]', datetime('now', '-25 hours'))",
    ).run();
    const r = await revisarRecibosAvisos({} as never, m.DB);
    expect(r).toMatchObject({ sinRecibo: 1 });
    const f = await m.DB.prepare(
      "SELECT estado FROM avisos_recibos WHERE ticket_id = 't-perdido'",
    ).first<{ estado: string }>();
    expect(f?.estado).toBe('sin_recibo');
  });
});

it('una renovación durante el envío protege el nuevo registro del mismo titular', async () => {
  const { m, admin } = await preparar();
  await m.DB.prepare("UPDATE dispositivos SET visto_en=datetime('now','-40 minutes')").run();
  usarTransporteAvisos(async (_, init) => {
    await m.DB.prepare(
      "UPDATE dispositivos SET visto_en=datetime('now','-30 minutes') WHERE token=?",
    )
      .bind(muerto)
      .run();
    const lote = JSON.parse(String(init.body)) as Mensaje[];
    return Response.json({ data: lote.map((x) => ({ status: 'ok', id: 't-' + x.to })) });
  });
  try {
    await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: 'cli-conductores-cerca', publico: 'clientes', zona: SF },
      admin.token,
    );
    expoFalso();
    await m.DB.prepare("UPDATE avisos_recibos SET creado_en=datetime('now','-20 minutes')").run();
    expect((await revisarRecibosAvisos({} as never, m.DB)).fallidos).toBe(2);
    expect(
      await m.DB.prepare('SELECT activo FROM dispositivos WHERE token=?')
        .bind(muerto)
        .first('activo'),
    ).toBe(1);
  } finally {
    usarTransporteAvisos(null);
  }
});
