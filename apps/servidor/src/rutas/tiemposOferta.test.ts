import { describe, expect, it } from 'vitest';
import type { Env } from '../env';
import { COLUMNAS, reiniciarEsquema } from '../esquema';
import { repartirOperaciones } from '../operaciones';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { TIEMPOS_POR_PETICION } from './tiemposOferta';

/**
 * C-TIEMPO-RESPUESTA-OFERTA (28 dic 2026, Gerencia) — todos los países. La hora del toque en Aceptar o
 * Rechazar, lo que tardó la respuesta y cuándo lo recibió el servidor, en la fila de la oferta.
 */
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const RUTA = '/datos/conductor/ofertas/tiempos';
const TOCO = Date.UTC(2026, 11, 28, 15, 0, 1, 250);

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  for (const r of ['/datos/admin/servicios/moto', '/datos/admin/servicios/moto/zonas/US-FL-MIAMI'])
    await m.llamar('PUT', r, { estado: 'disponible' }, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'moto',
      zona: 'US-FL-MIAMI',
      tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const conductor = await conductorDeMoto(m, ORIGEN);
  const { cotizacion } = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    )
  ).datos;
  const id = (
    await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cotizacion.id, metodoPago: 'efectivo' },
      cliente.token,
    )
  ).datos.viaje.id as string;
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  await repartirOperaciones(env, m.DB);
  const oferta = () =>
    m.DB.prepare('SELECT * FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ?')
      .bind(id, conductor.id)
      .first<Record<string, unknown>>();
  // Un pedido de comida listo, ofrecido al mismo conductor.
  await m.DB.prepare(
    "INSERT INTO restaurantes (id, dueno_id, nombre, direccion) VALUES ('r-t', ?, 'Pizzería', 'Calle 1')",
  )
    .bind(admin.id)
    .run();
  await m.DB.prepare(
    `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio,
       cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
     VALUES ('pe-t', ?, 'r-t', 'listo', '[]', 100, 0, 0, 0, 0, 100, 0, 0, 0, 0, 0, 'inicial', 'Calle 1')`,
  )
    .bind(cliente.id)
    .run();
  await m.DB.prepare(
    "INSERT INTO ofertas (pedido_id, repartidor_id, estado) VALUES ('pe-t', ?, 'ofrecida')",
  )
    .bind(conductor.id)
    .run();
  const comida = () =>
    m.DB.prepare("SELECT * FROM ofertas WHERE pedido_id = 'pe-t'").first<Record<string, unknown>>();
  const mandar = (tiempos: unknown[], token = conductor.token) =>
    m.llamar('POST', RUTA, { tiempos }, token);
  return { m, env, id, conductor, oferta, comida, mandar };
}

describe('C-TIEMPO-RESPUESTA-OFERTA', () => {
  it('viaje y comida: guarda la hora del toque, la demora y cuándo llegó', async () => {
    const e = await escenario();
    const o = await e.oferta();
    const f = await e.comida();
    const r = await e.mandar([
      {
        de: 'viaje',
        id: e.id,
        vuelta: o?.expira_en,
        tocoEn: TOCO,
        tardoMs: 4200,
        resultado: 'aceptada',
      },
      {
        de: 'pedido',
        id: 'pe-t',
        vuelta: f?.creada_en,
        tocoEn: TOCO,
        tardoMs: 900,
        resultado: 'sin_respuesta',
      },
    ]);
    expect(r.datos).toEqual({ ok: true, guardados: 2 });
    expect(await e.oferta()).toMatchObject({
      toco_en: '2026-12-28 15:00:01.250',
      respuesta_tardo_ms: 4200,
      toque_resultado: 'aceptada',
      toque_recibido_en: expect.stringMatching(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/),
    });
    expect(await e.comida()).toMatchObject({
      respuesta_tardo_ms: 900,
      toque_resultado: 'sin_respuesta',
    });
    // Anotar el tiempo no contesta la oferta.
    expect((await e.oferta())?.estado).toBe('ofrecida');
  });

  it('mandar lo mismo otra vez no escribe', async () => {
    const e = await escenario();
    const t = { de: 'viaje', id: e.id, vuelta: (await e.oferta())?.expira_en, tocoEn: TOCO };
    // Dos en el mismo lote (tocó otra vez sin señal): queda el primero.
    const lote = [
      { ...t, tardoMs: 30_000 },
      { ...t, tocoEn: TOCO + 31_000, tardoMs: 800 },
    ];
    expect((await e.mandar(lote)).datos.guardados).toBe(1);
    const antes = await e.oferta();
    expect((await e.mandar(lote)).datos.guardados).toBe(0);
    expect(await e.oferta()).toEqual(antes);
    expect(antes?.respuesta_tardo_ms).toBe(30_000);
  });

  it('la oferta de otro conductor no se toca', async () => {
    const e = await escenario();
    const otro = await e.m.cuenta('repartidor', 'Otro Conductor');
    const f = await e.comida();
    const r = await e.mandar(
      [
        { de: 'viaje', id: e.id, vuelta: (await e.oferta())?.expira_en, tocoEn: TOCO, tardoMs: 1 },
        { de: 'pedido', id: 'pe-t', vuelta: f?.creada_en, tocoEn: TOCO, tardoMs: 1 },
      ],
      otro.token,
    );
    expect(r.datos.guardados).toBe(0);
    expect((await e.oferta())?.toque_recibido_en).toBeNull();
    expect((await e.comida())?.toque_recibido_en).toBeNull();
    const cliente = await e.m.cuenta('cliente', 'Carla Cliente');
    expect((await e.mandar([], cliente.token)).estado).toBe(403);
    expect((await e.m.llamar('POST', RUTA, { tiempos: [] })).estado).toBe(401);
  });

  it('la reoferta empieza de cero y un tiempo de la vuelta anterior no se le pega', async () => {
    const e = await escenario();
    const primera = String((await e.oferta())?.expira_en);
    const t = { de: 'viaje', id: e.id, tocoEn: TOCO, tardoMs: 10, resultado: 'error_red' };
    await e.mandar([{ ...t, vuelta: primera }]);
    await e.m.DB.prepare(
      "UPDATE ofertas_operacion SET estado = 'vencida', respondida_en = datetime('now', '-5 minutes'), expira_en = datetime('now', '-5 minutes') WHERE operacion_id = ?",
    )
      .bind(e.id)
      .run();
    // Con una comida delante no se le ofrece un viaje.
    await e.m.DB.prepare('DELETE FROM ofertas').run();
    await repartirOperaciones(e.env, e.m.DB);
    const nueva = await e.oferta();
    expect(nueva).toMatchObject({
      estado: 'ofrecida',
      toco_en: null,
      respuesta_tardo_ms: null,
      toque_recibido_en: null,
      toque_resultado: null,
    });
    expect((await e.mandar([{ ...t, vuelta: '2020-01-01 00:00:00' }])).datos.guardados).toBe(0);
  });

  it('sin nada que guardar no toca la base; con más del tope, no entra; uno malo se aparta solo', async () => {
    const e = await escenario();
    const bueno = { de: 'viaje', id: e.id, vuelta: (await e.oferta())?.expira_en, tocoEn: TOCO };
    let conTiempos = 0;
    const prepare = e.m.DB.prepare.bind(e.m.DB);
    e.m.DB.prepare = (sql: string) => {
      if (sql.includes('toque_recibido_en')) conTiempos += 1;
      return prepare(sql);
    };
    expect((await e.mandar([])).datos).toEqual({ ok: true, guardados: 0 });
    expect((await e.mandar([{ ...bueno, tocoEn: 5, tardoMs: 1 }, 'x', null])).datos.guardados).toBe(
      0,
    );
    const muchos = Array.from({ length: TIEMPOS_POR_PETICION + 1 }, () => ({
      ...bueno,
      tardoMs: 1,
    }));
    expect((await e.mandar(muchos)).estado).toBeGreaterThanOrEqual(400);
    expect(conTiempos).toBe(0);
    expect((await e.mandar([{ basura: 1 }, { ...bueno, tardoMs: 7 }])).datos.guardados).toBe(1);
  });

  it('un resultado fuera de la lista no se guarda, pero el tiempo sí', async () => {
    const e = await escenario();
    const vuelta = (await e.oferta())?.expira_en;
    const r = await e.mandar([
      { de: 'viaje', id: e.id, vuelta, tocoEn: TOCO, tardoMs: 5, resultado: 'texto libre' },
    ]);
    expect(r.datos.guardados).toBe(1);
    expect(await e.oferta()).toMatchObject({ respuesta_tardo_ms: 5, toque_resultado: null });
  });

  it('el servidor dice con un código por qué no se quedó la oferta (viaje y comida)', async () => {
    const e = await escenario();
    const aceptar = async (ruta: string) =>
      (
        await e.m.llamar('POST', ruta, {}, e.conductor.token, {
          'idempotency-key': 'toque-de-prueba',
        })
      ).datos.codigo;
    await e.m.DB.prepare("UPDATE ofertas_operacion SET estado = 'vencida'").run();
    expect(await aceptar(`/datos/conductor/operaciones/${e.id}/aceptar`)).toBe('oferta_cerrada');
    const otro = await e.m.cuenta('repartidor', 'Otro Conductor');
    await e.m.DB.prepare("UPDATE pedidos SET repartidor_id = ? WHERE id = 'pe-t'")
      .bind(otro.id)
      .run();
    expect(await aceptar('/datos/repartidor/ofertas/pe-t/aceptar')).toBe('oferta_de_otro');
  });

  it('rechazar una comida guarda la hora', async () => {
    const e = await escenario();
    await e.m.llamar('POST', '/datos/repartidor/ofertas/pe-t/rechazar', {}, e.conductor.token);
    expect(await e.comida()).toMatchObject({
      estado: 'rechazada',
      respondida_en: expect.any(String),
    });
  });

  it('las ocho columnas llegan a una base que ya existe', async () => {
    const m = mundo();
    const nuevas = COLUMNAS.filter(([, c]) =>
      ['toco_en', 'respuesta_tardo_ms', 'toque_recibido_en', 'toque_resultado'].includes(c),
    );
    expect(nuevas).toHaveLength(8);
    for (const [t, c] of nuevas) await m.DB.prepare(`ALTER TABLE ${t} DROP COLUMN ${c}`).run();
    reiniciarEsquema();
    expect((await m.llamar('GET', '/datos/salud')).datos.piezas.esquema).toBe('ok');
    for (const [t, c] of nuevas) await m.DB.prepare(`SELECT ${c} FROM ${t} LIMIT 1`).all();
  });
});
