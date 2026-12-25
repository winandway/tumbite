import { describe, expect, it } from 'vitest';
import { hashClave } from './cripto';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { type Mundo, PIN_PRUEBA, mundo } from './pruebas/agentesMundo';
import { saldoRetirable } from './retiros';
import { saludRetirosPagoMovil } from './retirosPagoMovil';

/**
 * C-RETIRO-CORREGIR-DATOS (25 dic 2026, Gerencia; caso real de Valencia: la cédula con una cifra de
 * más dejó el retiro trabado). El Gerente de la zona y su Gerente de Operaciones corrigen o devuelven
 * un retiro por pagar; el conductor corrige el suyo. Queda quién, cuándo, lo de antes y lo nuevo.
 */
const MAL = { banco: '0102', cedula: 'V-123456789', telefono: '0414-0000001' };
const BIEN = { banco: '0105', cedula: '12345678', telefono: '04140000002' };
const GUARDADO = { banco: '0105', cedula: 'V-12345678', telefono: '0414-0000002' };
const PIN_OP = '3691';
const OP_TEL = '0414-9990011';

const mio = async (m: Mundo, token: string) =>
  (await m.e.m.llamar('GET', '/datos/repartidor/retiro-pago-movil', undefined, token)).datos;
const pedir = async (m: Mundo, token: string, datos = MAL) => {
  const r = await m.e.m.llamar(
    'POST',
    '/datos/repartidor/retiro-pago-movil',
    { monto: 2_000, ...datos },
    token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return r.datos.retiro.id as string;
};
const corregirYo = (m: Mundo, token: string, id: string, datos: Record<string, unknown> = BIEN) =>
  m.e.m.llamar('PATCH', `/datos/repartidor/retiro-pago-movil/${id}`, datos, token);
const fila = (m: Mundo, id: string) =>
  m.DB.prepare(
    'SELECT banco, cedula, telefono, monto, conductor_id, zona_id, estado, motivo FROM retiros_pago_movil WHERE id = ?',
  )
    .bind(id)
    .first<Record<string, unknown>>();
const cambios = async (m: Mundo) =>
  (await m.DB.prepare('SELECT * FROM retiros_pago_movil_cambios').all<Record<string, unknown>>())
    .results;
const pagar = async (m: Mundo, cookie: string, id: string) => {
  const res = await m.e.m.crudo(`/datos/agent/withdrawals/${id}/proof`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'image/webp', 'cf-connecting-ip': '10.9.9.9' },
    body: FOTO_PRUEBA as BodyInit,
  });
  const { captura } = (await res.json()) as { captura: string };
  return () =>
    m.como(cookie, 'POST', `withdrawals/${id}/pay`, {
      montoCaptura: 2_000,
      captura,
      referencia: '00123456',
    });
};

async function listo() {
  const m = await mundo();
  const a = await m.agente('Gerente de Ejemplo');
  const c = await m.conductor('Carlos Rojas', 3_000);
  const id = await pedir(m, c.token);
  const fix = (cookie: string, datos: Record<string, unknown> = { ...BIEN, pin: PIN_PRUEBA }) =>
    m.como(cookie, 'POST', `withdrawals/${id}/fix`, datos);
  const devolver = (
    cookie: string,
    datos: Record<string, unknown> = {
      motivo: 'La cédula tiene una cifra de más',
      pin: PIN_PRUEBA,
    },
  ) => m.como(cookie, 'POST', `withdrawals/${id}/return`, datos);
  return { m, a, c, id, fix, devolver };
}

async function conOperador(m: Mundo, cookie: string) {
  const lista = await m.como(cookie, 'GET', 'operations');
  const ag = await m.como(cookie, 'POST', 'operations', {
    nombre: 'Luis Ramírez',
    telefono: OP_TEL,
    zonaId: lista.datos.ciudades[0].id,
    parteBp: 0,
    pin: PIN_PRUEBA,
  });
  expect(ag.estado, JSON.stringify(ag.datos)).toBe(201);
  const opId = ag.datos.id as string;
  await m.DB.prepare('UPDATE gerentes_operaciones SET pin_hash = ? WHERE id = ?')
    .bind(await hashClave(`pin-op:${opId}:${PIN_OP}`), opId)
    .run();
  const r = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: OP_TEL });
  const v = await m.e.m.llamar(
    'POST',
    '/datos/agent/verify',
    { codigo: r.datos.codigoPrueba, pin: PIN_OP },
    undefined,
    { cookie: m.galleta(r.res) },
  );
  expect(v.estado, JSON.stringify(v.datos)).toBe(200);
  return { op: m.galleta(v.res), opId };
}

describe('C-RETIRO-CORREGIR-DATOS: el Gerente corrige', () => {
  it('cambia solo banco, cédula y celular, y queda quién, cuándo, lo de antes y lo nuevo', async () => {
    const { m, a, c, id, fix } = await listo();
    const antes = await fila(m, id);
    // El monto, el conductor y la zona que alguien mande de más no cuentan.
    const r = await fix(a.cookie, {
      ...BIEN,
      pin: PIN_PRUEBA,
      monto: 1,
      conductorId: 'otro',
      zonaId: 'otra',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await fila(m, id)).toEqual({ ...antes, ...GUARDADO });
    expect(await saldoRetirable(m.DB, c.id)).toBe(1_000);
    const [k, ...resto] = await cambios(m);
    expect(resto).toHaveLength(0);
    expect(k).toMatchObject({
      retiro_id: id,
      conductor_id: c.id,
      accion: 'corregido',
      hecho_por: 'gerente',
      agente_id: a.id,
      operador_id: null,
      banco_antes: '0102',
      cedula_antes: 'V-123456789',
      telefono_antes: '0414-0000001',
      ...GUARDADO,
    });
    expect(k?.creado_en).toBeTruthy();
    // El conductor se entera y lo ve corregido.
    const aviso = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM avisos_enviados WHERE usuario_id = ? AND (titulo_es LIKE '%Corregimos%' OR titulo_en LIKE '%corrected%')",
    )
      .bind(c.id)
      .first<{ n: number }>();
    expect(Number(aviso?.n)).toBe(1);
    expect((await mio(m, c.token)).pendiente).toMatchObject(GUARDADO);
    // El toque repetido no deja otra fila.
    expect((await fix(a.cookie)).estado).toBe(200);
    expect(await cambios(m)).toHaveLength(1);
  });

  it('valida el banco, la cédula y el celular como al pedirlo', async () => {
    const { m, a, id, fix } = await listo();
    const antes = await fila(m, id);
    for (const [campo, valor] of [
      ['banco', '9999'],
      ['cedula', '12'],
      ['telefono', '0212123'],
    ] as const) {
      const r = await fix(a.cookie, { ...BIEN, pin: PIN_PRUEBA, [campo]: valor });
      expect(r.estado).toBe(422);
      expect(r.datos.campo).toBe(campo);
    }
    expect(await fila(m, id)).toEqual(antes);
    expect(await cambios(m)).toHaveLength(0);
  });

  it('pide el PIN: sin él o equivocado no cambia ni devuelve nada', async () => {
    const { m, a, id, fix, devolver } = await listo();
    const antes = await fila(m, id);
    expect((await fix(a.cookie, BIEN)).estado).toBe(401);
    expect((await fix(a.cookie, { ...BIEN, pin: '0000' })).estado).toBe(401);
    expect((await devolver(a.cookie, { motivo: 'Datos equivocados' })).estado).toBe(401);
    expect(await fila(m, id)).toEqual(antes);
    expect(await cambios(m)).toHaveLength(0);
  });

  it('un Gerente de otra zona no corrige ni devuelve', async () => {
    const { m, id, fix, devolver } = await listo();
    await m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km) VALUES ('VE-CAR-VALENCIA-RPM', 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 20)",
    ).run();
    const otro = await m.agente('Gerente de Valencia', 'VE-CAR-VALENCIA-RPM');
    const antes = await fila(m, id);
    expect((await fix(otro.cookie)).estado).toBe(404);
    expect((await devolver(otro.cookie)).estado).toBe(404);
    expect(await fila(m, id)).toEqual(antes);
    expect(await cambios(m)).toHaveLength(0);
  });

  it('su Gerente de Operaciones puede, con SU PIN y su firma; pausado, no', async () => {
    const { m, a, id, fix, devolver } = await listo();
    const { op, opId } = await conOperador(m, a.cookie);
    // El PIN del Gerente no le sirve.
    expect((await fix(op)).estado).toBe(401);
    expect((await fix(op, { ...BIEN, pin: PIN_OP })).estado).toBe(200);
    expect(await cambios(m)).toMatchObject([
      { hecho_por: 'operaciones', agente_id: a.id, operador_id: opId },
    ]);
    const lista = await m.como(a.cookie, 'GET', 'withdrawals');
    expect(lista.datos.retiros[0].cambios).toMatchObject([
      { accion: 'corregido', por: 'operaciones', nombre: 'Luis Ramírez' },
    ]);
    await m.DB.prepare("UPDATE gerentes_operaciones SET estado = 'pausado' WHERE id = ?")
      .bind(opId)
      .run();
    expect((await fix(op, { ...MAL, pin: PIN_OP })).estado).toBe(401);
    expect((await devolver(op, { motivo: 'Datos equivocados', pin: PIN_OP })).estado).toBe(401);
    expect(await fila(m, id)).toMatchObject({ ...GUARDADO, estado: 'pendiente' });
  });
});

describe('C-RETIRO-CORREGIR-DATOS: el Gerente devuelve', () => {
  it('exige el motivo; el monto vuelve una sola vez y el conductor ve por qué', async () => {
    const { m, a, c, id, devolver } = await listo();
    expect((await devolver(a.cookie, { motivo: '   ', pin: PIN_PRUEBA })).estado).toBe(400);
    expect(await saldoRetirable(m.DB, c.id)).toBe(1_000);
    const [x, y] = await Promise.all([devolver(a.cookie), devolver(a.cookie)]);
    expect([x.estado, y.estado].sort()).toEqual([200, 409]);
    expect(await saldoRetirable(m.DB, c.id)).toBe(3_000);
    expect(await cambios(m)).toMatchObject([
      {
        accion: 'devuelto',
        hecho_por: 'gerente',
        agente_id: a.id,
        motivo: 'La cédula tiene una cifra de más',
        cedula_antes: 'V-123456789',
      },
    ]);
    const e = await mio(m, c.token);
    expect(e.pendiente).toBeNull();
    expect(e.historial[0]).toMatchObject({
      id,
      estado: 'anulado',
      devuelto: true,
      motivo: 'La cédula tiene una cifra de más',
    });
    // Ya puede pedir otro.
    await pedir(m, c.token, GUARDADO);
    expect(await saludRetirosPagoMovil(m.DB)).toBe('ok');
  });

  it('la nota interna del equipo al anular nunca le llega al conductor', async () => {
    const { m, c, id } = await listo();
    await m.admin('POST', `retiros-pago-movil/${id}/anular`, { motivo: 'Nota interna del equipo' });
    const e = await mio(m, c.token);
    expect(e.historial[0]).toMatchObject({ estado: 'anulado', devuelto: false, motivo: '' });
  });

  it('el equipo ve la corrección y la devolución, con quién y lo de antes', async () => {
    const { m, a, c, id, fix, devolver } = await listo();
    await corregirYo(m, c.token, id, { ...BIEN, telefono: '04140000009' });
    await fix(a.cookie);
    await devolver(a.cookie);
    const l = await m.admin('GET', 'retiros-pago-movil');
    expect(l.datos.retiros[0].cambios).toMatchObject([
      { accion: 'devuelto', por: 'gerente', motivo: 'La cédula tiene una cifra de más' },
      { accion: 'corregido', por: 'gerente', antes: { telefono: '0414-0000009' } },
      {
        accion: 'corregido',
        por: 'conductor',
        nombre: 'Carlos Rojas',
        antes: { cedula: 'V-123456789', banco: 'Banco de Venezuela' },
      },
    ]);
  });
});

describe('C-RETIRO-CORREGIR-DATOS: el conductor corrige el suyo', () => {
  it('cambia sus datos y queda anotado que fue él', async () => {
    const { m, c, id } = await listo();
    const antes = await fila(m, id);
    const r = await corregirYo(m, c.token, id, { ...BIEN, monto: 1 });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.pendiente).toMatchObject({ id, monto: 2_000, ...GUARDADO });
    expect(await fila(m, id)).toEqual({ ...antes, ...GUARDADO });
    expect(await cambios(m)).toMatchObject([
      { hecho_por: 'conductor', agente_id: null, cedula_antes: 'V-123456789', ...GUARDADO },
    ]);
  });

  it('otro conductor no puede tocarlo, y los datos malos no entran', async () => {
    const { m, c, id } = await listo();
    const otro = await m.conductor('Otra Persona', 0);
    const antes = await fila(m, id);
    expect((await corregirYo(m, otro.token, id)).estado).toBe(404);
    for (const [campo, valor] of [
      ['banco', '9999'],
      ['cedula', 'abc'],
      ['telefono', '0212123'],
    ] as const) {
      const r = await corregirYo(m, c.token, id, { ...BIEN, [campo]: valor });
      expect([r.estado, r.datos.campo]).toEqual([422, campo]);
    }
    expect(await fila(m, id)).toEqual(antes);
    expect(await cambios(m)).toHaveLength(0);
  });
});

describe('C-RETIRO-CORREGIR-DATOS: solo mientras siga por pagar', () => {
  it('uno pagado o anulado no lo cambia nadie', async () => {
    for (const cierre of ['pagado', 'anulado'] as const) {
      const { m, a, c, id, fix, devolver } = await listo();
      if (cierre === 'pagado') expect((await (await pagar(m, a.cookie, id))()).estado).toBe(200);
      else
        await m.admin('POST', `retiros-pago-movil/${id}/anular`, { motivo: 'Datos equivocados' });
      const antes = await fila(m, id);
      const saldo = await saldoRetirable(m.DB, c.id);
      expect((await fix(a.cookie)).estado).toBe(409);
      expect((await devolver(a.cookie)).estado).toBe(409);
      expect((await corregirYo(m, c.token, id)).estado).toBe(409);
      expect(await fila(m, id)).toEqual(antes);
      expect(await saldoRetirable(m.DB, c.id)).toBe(saldo);
      expect(await cambios(m)).toHaveLength(0);
    }
  });

  // La carrera de verdad: el pago entra DESPUÉS de leer el retiro por pagar y ANTES de escribir.
  it.each(['gerente', 'devolver', 'conductor'] as const)(
    'si se paga entre la lectura y la escritura (%s), gana el pago y no cambia nada',
    async (quien) => {
      const { m, a, c, id, fix, devolver } = await listo();
      const ya = await pagar(m, a.cookie, id);
      const db = m.DB as unknown as {
        prepare: (sql: string) => unknown;
        batch: (x: unknown[]) => Promise<unknown>;
      };
      const { prepare, batch } = db;
      let preparado = false;
      let armado = true;
      db.prepare = (sql) => {
        if (sql.includes('INSERT INTO retiros_pago_movil_cambios')) preparado = true;
        return prepare(sql);
      };
      db.batch = async (x) => {
        if (preparado && armado) {
          armado = false;
          expect((await ya()).estado).toBe(200);
        }
        return batch(x);
      };
      const r =
        quien === 'gerente'
          ? await fix(a.cookie)
          : quien === 'devolver'
            ? await devolver(a.cookie)
            : await corregirYo(m, c.token, id);
      Object.assign(db, { prepare, batch });
      expect(armado, 'la prueba no llegó a la tanda').toBe(false);
      expect(r.estado).toBe(409);
      expect(await fila(m, id)).toMatchObject({ ...MAL, estado: 'pagado' });
      expect(await cambios(m)).toHaveLength(0);
      expect(await saldoRetirable(m.DB, c.id)).toBe(1_000);
    },
  );
});

describe('C-RETIRO-CORREGIR-DATOS: lo que sale ya escrito al pedir otro', () => {
  const cuenta = (m: Mundo, id: string) =>
    m.DB.prepare(
      `INSERT INTO cuentas_cobro (id, usuario_id, pais, moneda, tipo, banco, titular, identificador)
       VALUES ('c-1', ?, 'VE', 'USD', 'pago_movil', '0105', 'Carlos Rojas', '0414-0000002 · V-12345678')`,
    )
      .bind(id)
      .run();

  it('primero su cuenta de pago móvil vigente, no el último retiro', async () => {
    const { m, c } = await listo();
    await cuenta(m, c.id);
    expect((await mio(m, c.token)).guardado).toEqual(GUARDADO);
  });

  it('sin cuenta, el último retiro que no se anuló; el devuelto no se propone otra vez', async () => {
    const { m, a, c, devolver } = await listo();
    expect((await mio(m, c.token)).guardado).toMatchObject({ cedula: 'V-123456789' });
    await devolver(a.cookie);
    expect((await mio(m, c.token)).guardado).toBeNull();
  });
});

it('C-RETIRO-CORREGIR-DATOS: al borrar la cuenta se van los datos de antes, los nuevos y el motivo', async () => {
  const { m, a, c, id, fix, devolver } = await listo();
  await fix(a.cookie);
  await devolver(a.cookie);
  const r = await m.e.m.llamar('DELETE', '/datos/cuentas/yo', undefined, c.token);
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  for (const k of await cambios(m))
    expect(k).toMatchObject({
      banco_antes: '',
      cedula_antes: '',
      telefono_antes: '',
      banco: '',
      cedula: '',
      telefono: '',
      motivo: '',
    });
  expect(await fila(m, id)).toMatchObject({ cedula: '', motivo: '', monto: 2_000 });
});
