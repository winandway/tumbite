import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';

/**
 * C-BONO-FALTA-CELULAR (2 dic 2026, Richard por Gerencia): nueve clientes reales quedaron con el saldo
 * en cero porque no confirmaron su celular, y el panel no lo decía. Junto al saldo se dice «Bono de 5 USD
 * pendiente: falta confirmar su celular»; Soporte le reenvía el código (solo el código, con sus topes,
 * sin confirmar ni regalar nada) y el tablero cuenta «Sin celular confirmado: N» con su lista.
 */
const TWILIO = {
  TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
  TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
  TWILIO_FROM: '+13055550000',
};

function espiarSms() {
  const sms: { para: string; texto: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('api.twilio.com')) {
      const b = new URLSearchParams(String(init?.body));
      sms.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
      return new Response(JSON.stringify({ sid: `SM${sms.length}` }), { status: 200 });
    }
    return new Response('{}', { status: 200 });
  });
  return sms;
}

async function escenario() {
  const m = mundo(TWILIO);
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare(
    "INSERT OR REPLACE INTO config (clave, valor) VALUES ('regalo_todas_las_cuentas', ?)",
  )
    .bind(JSON.stringify({ activo: true, monto: 500, presupuesto: 100000 }))
    .run();
  const luis = await m.cuenta('cliente', 'Luis Pendiente');
  await m.DB.prepare(
    "UPDATE usuarios SET telefono = '+13055551234', telefono_exigido_en = datetime('now') WHERE id = ?",
  )
    .bind(luis.id)
    .run();
  const ana = await m.cuenta('cliente', 'Ana Confirmada');
  await m.DB.prepare(
    "UPDATE usuarios SET telefono = '+13055554321', telefono_verificado_en = datetime('now') WHERE id = ?",
  )
    .bind(ana.id)
    .run();
  return { m, admin, luis, ana };
}

describe('C-BONO-FALTA-CELULAR', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('el tablero cuenta a quien no confirmó su celular y su lista trae solo a esos', async () => {
    const e = await escenario();
    const todos = await e.m.llamar(
      'GET',
      '/datos/admin/clientes-nuevos?tz=0',
      undefined,
      e.admin.token,
    );
    expect(todos.estado, JSON.stringify(todos.datos)).toBe(200);
    expect(todos.datos.sinCelular30d).toBe(1);
    const solo = await e.m.llamar(
      'GET',
      '/datos/admin/clientes-nuevos?tz=0&sinCelular=1',
      undefined,
      e.admin.token,
    );
    expect(solo.datos.lista.map((c: { nombre: string }) => c.nombre)).toEqual(['Luis Pendiente']);
    expect(solo.datos.lista[0].bono).toMatchObject({
      estado: 'pendiente',
      motivo: 'falta_celular',
    });
  });

  it('Soporte le reenvía el código: sale el código, no confirma ni regala nada, y queda registrado', async () => {
    const sms = espiarSms();
    const e = await escenario();
    const r = await e.m.llamar(
      'POST',
      `/datos/admin/usuarios/${e.luis.id}/telefono/codigo`,
      undefined,
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).toMatchObject({ ok: true, ultimos: '1234' });
    expect(sms).toHaveLength(1);
    expect(sms[0]?.para).toBe('+13055551234');
    expect(sms[0]?.texto).toMatch(/\d{6}/);
    const u = await e.m.DB.prepare(
      'SELECT telefono_verificado_en AS v, (SELECT COUNT(*) FROM saldo_cliente_lotes WHERE cliente_id = usuarios.id) AS lotes FROM usuarios WHERE id = ?',
    )
      .bind(e.luis.id)
      .first<{ v: string | null; lotes: number }>();
    expect(u).toEqual({ v: null, lotes: 0 });
    const a = await e.m.DB.prepare(
      "SELECT actor_id FROM auditoria_admin WHERE accion = 'reenviar_codigo_celular' AND objeto = ?",
    )
      .bind(`usuario:${e.luis.id}`)
      .first<{ actor_id: string }>();
    expect(a?.actor_id).toBe(e.admin.id);
    // Un segundo enseguida lo frena la espera de siempre, con palabras para el equipo.
    const otra = await e.m.llamar(
      'POST',
      `/datos/admin/usuarios/${e.luis.id}/telefono/codigo`,
      undefined,
      e.admin.token,
    );
    expect(otra.estado).toBe(429);
    expect(otra.datos.error).toMatch(/ya se le mandaron varios códigos|already sent several codes/);
    expect(sms).toHaveLength(1);
  });

  it('a quien ya confirmó no se le manda nada, y sin permiso no se puede', async () => {
    const sms = espiarSms();
    const e = await escenario();
    const r = await e.m.llamar(
      'POST',
      `/datos/admin/usuarios/${e.ana.id}/telefono/codigo`,
      undefined,
      e.admin.token,
    );
    expect(r.estado).toBe(409);
    const cliente = await e.m.llamar(
      'POST',
      `/datos/admin/usuarios/${e.luis.id}/telefono/codigo`,
      undefined,
      e.luis.token,
    );
    expect(cliente.estado).toBe(403);
    expect(sms).toHaveLength(0);
  });

  it('C-LETRERO-BONO-POR-ZONA: con la regla de su ciudad apagada no se promete nada; encendida, se dice el monto de ESA regla', async () => {
    const { bonosDeClientes } = await import('../clientesNuevos');
    const m = mundo(TWILIO);
    // El regalo de todas las cuentas está apagado (como en producción): solo manda la regla de la ciudad.
    const z = await m.DB.prepare('SELECT id FROM zonas LIMIT 1').first<{ id: string }>();
    const zona = z!.id;
    await m.DB.prepare(
      `INSERT OR REPLACE INTO saldo_reglas_regalo (id, tipo, zona_id, monto, moneda, vigencia_dias, encendida,
                                                   presupuesto, tope_diario)
       VALUES (?, 'bienvenida', ?, 200, 'USD', 30, 0, 100000, 100000)`,
    )
      .bind(`bienvenida:${zona}`, zona)
      .run();
    const fila = {
      id: 'c-ejemplo',
      creado: null,
      zona,
      telefono: '+13055551234',
      telefono_canonico: null,
      verificado: 0,
      en_espera: 0,
      regalo_fecha: null,
      regalo_monto: null,
      regalo_moneda: null,
    };
    // Apagada: ningún letrero de «bono pendiente».
    expect((await bonosDeClientes(m.DB, [fila])).get('c-ejemplo')).toEqual({
      estado: 'sin_derecho',
      motivo: 'regalo_apagado',
    });
    // Encendida: pendiente, con los 2 dólares de esa regla (no los 5 del regalo general).
    await m.DB.prepare('UPDATE saldo_reglas_regalo SET encendida = 1 WHERE zona_id = ?')
      .bind(zona)
      .run();
    expect((await bonosDeClientes(m.DB, [fila])).get('c-ejemplo')).toEqual({
      estado: 'pendiente',
      motivo: 'falta_celular',
      monto: 200,
      moneda: 'USD',
    });
    // Un cliente de otra ciudad, sin regla: tampoco se le promete.
    expect(
      (await bonosDeClientes(m.DB, [{ ...fila, id: 'c-otro', zona: null }])).get('c-otro'),
    ).toMatchObject({ estado: 'sin_derecho' });
  });
});
