import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './app';
import { crearEntrada, olvidarSesionesMudadas } from './celdas';
import type { Env } from './env';
import { type Paso, type Sentido, pasoDeMudanza } from './mudanza';
import { crearBasePruebas } from './pruebas/d1';
import { crearAlmacenPruebas } from './pruebas/r2';

/**
 * C-BASE-POR-PAIS, fase 3 (15 dic 2026) — Venezuela. La mudanza de un estado de la central a su base:
 * todo lo suyo pasa entero, el dinero queda igual céntimo a céntimo, el equipo se queda en la
 * central, y la vuelta atrás devuelve todo. Ficha: docs/investigaciones-rea/2026-12-09-base-por-pais.md §8.
 */
afterEach(() => vi.unstubAllGlobals());

const PRUEBAS = 'https://staging.tumbite.com';
const ejecucion = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
  props: {},
} as unknown as ExecutionContext;

function mundo() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  const DB = crearBasePruebas();
  const DB_VE_CARABOBO = crearBasePruebas();
  const { bucket } = crearAlmacenPruebas();
  const env = { DB, DB_VE_CARABOBO, BUCKET: bucket, CELDAS_ENCENDIDAS: '' } as Env;
  const entrada = crearEntrada(app);
  let ip = 0;
  async function llamar(metodo: string, ruta: string, cuerpo?: unknown) {
    ip++;
    const res = await entrada.fetch(
      new Request(`${PRUEBAS}${ruta}`, {
        method: metodo,
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': `10.88.0.${ip}` },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      }),
      env,
      ejecucion,
    );
    return { estado: res.status, datos: (await res.json().catch(() => ({}))) as any };
  }
  async function cuenta(zona: string, rol: 'cliente' | 'repartidor' | 'admin' = 'cliente') {
    const correo = `m-${Math.random().toString(36).slice(2)}@ejemplo.com`;
    const r = await llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Persona Ejemplo',
      correo,
      clave: 'clave-segura-1',
      rol: rol === 'admin' ? 'cliente' : rol,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.usuario.id as string;
    await DB.prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
                      VALUES (?, ?, 'VE', 'VES', 'America/Caracas', 10, -68, 20, 1)`,
    )
      .bind(zona, zona)
      .run();
    await DB.prepare('UPDATE usuarios SET zona_id = ?, rol = ? WHERE id = ?')
      .bind(zona, rol, id)
      .run();
    return { id, correo };
  }
  async function asiento(cuentaId: string, monto: number) {
    await DB.prepare(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto) VALUES (?, ?, 'prepago', 'VE', 'USD', ?, 'carga')`,
    )
      .bind(crypto.randomUUID(), cuentaId, monto)
      .run();
  }
  async function correr(sentido: Sentido, paso: Paso) {
    for (let i = 0; i < 50; i++) {
      const a = await pasoDeMudanza(
        { central: DB, celda: DB_VE_CARABOBO },
        bucket,
        'VE-CAR',
        sentido,
        paso,
      );
      if (a.hecho) return a;
    }
    throw new Error(`el paso ${paso} no terminó`);
  }
  const contar = async (db: D1Database, sql: string, ...v: unknown[]) =>
    (await db
      .prepare(sql)
      .bind(...v)
      .first<{ n: number }>())!.n;
  return { bucket, env, DB, DB_VE_CARABOBO, llamar, cuenta, asiento, correr, contar };
}

describe('la mudanza de un estado (C-BASE-POR-PAIS fase 3)', { timeout: 60_000 }, () => {
  it('pasa todo lo de Carabobo, deja lo demás y el equipo en la central, y el dinero queda igual', async () => {
    const m = mundo();
    const ana = await m.cuenta('VE-CAR-VALENCIA');
    const jose = await m.cuenta('VE-CAR-VALENCIA', 'repartidor');
    const maria = await m.cuenta('VE-MER-ELVIGIA');
    const equipo = await m.cuenta('VE-CAR-VALENCIA', 'admin');
    await m.asiento(jose.id, 2500);
    await m.asiento(jose.id, -700);
    await m.asiento(maria.id, 900);
    const plan = await m.correr('ida', 'plan');
    // El plan deja las dos bases con su esquema al día: estos son los disparadores de la celda.
    const triggersAntes = await m.contar(
      m.DB_VE_CARABOBO,
      "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'trigger'",
    );
    expect(triggersAntes).toBeGreaterThan(20);
    // Un disparador de saldo en la celda: si la copia lo dejara activo, el dinero de José se doblaría.
    await m.DB_VE_CARABOBO.prepare(
      `CREATE TRIGGER prueba_acredita AFTER INSERT ON libro WHEN NEW.concepto = 'carga' BEGIN
         INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto)
         VALUES (NEW.id || '-eco', NEW.cuenta_id, NEW.bolsillo, NEW.pais, NEW.moneda, NEW.monto, 'eco'); END`,
    ).run();
    expect(plan.plan!.mudar.usuarios).toEqual(expect.arrayContaining([ana.id, jose.id]));
    expect(plan.plan!.mudar.usuarios).not.toContain(maria.id);
    expect(plan.plan!.mudar.usuarios).not.toContain(equipo.id);
    await m.correr('ida', 'copiar');
    const v = await m.correr('ida', 'verificar');
    expect(v.diferencias).toEqual({});
    expect(v.saldosIguales).toBe(true);
    await m.correr('ida', 'directorio');
    await m.correr('ida', 'sesiones');
    await m.correr('ida', 'quitar');

    // En la celda: las dos cuentas con su clave y el libro de José entero, con los disparadores en su sitio.
    expect(
      await m.contar(
        m.DB_VE_CARABOBO,
        "SELECT COUNT(*) AS n FROM usuarios WHERE id IN (?, ?) AND clave_hash <> '!reflejo'",
        ana.id,
        jose.id,
      ),
    ).toBe(2);
    expect(
      await m.contar(
        m.DB_VE_CARABOBO,
        'SELECT SUM(monto) AS n FROM libro WHERE cuenta_id = ?',
        jose.id,
      ),
    ).toBe(1800);
    expect(
      await m.contar(
        m.DB_VE_CARABOBO,
        "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'trigger'",
      ),
    ).toBe(triggersAntes + 1);
    // Nada de otro estado ni del equipo en la celda.
    expect(
      await m.contar(
        m.DB_VE_CARABOBO,
        'SELECT COUNT(*) AS n FROM usuarios WHERE id IN (?, ?)',
        maria.id,
        equipo.id,
      ),
    ).toBe(0);
    expect(
      await m.contar(
        m.DB_VE_CARABOBO,
        'SELECT COUNT(*) AS n FROM libro WHERE cuenta_id = ?',
        maria.id,
      ),
    ).toBe(0);
    // En la central ya no quedan (ni sus asientos), y María y el equipo siguen ahí.
    expect(
      await m.contar(
        m.DB,
        "SELECT COUNT(*) AS n FROM usuarios WHERE id IN (?, ?) AND clave_hash <> '!reflejo'",
        ana.id,
        jose.id,
      ),
    ).toBe(0);
    expect(
      await m.contar(m.DB, 'SELECT COUNT(*) AS n FROM libro WHERE cuenta_id = ?', jose.id),
    ).toBe(0);
    expect(
      await m.contar(
        m.DB,
        'SELECT COUNT(*) AS n FROM usuarios WHERE id IN (?, ?)',
        maria.id,
        equipo.id,
      ),
    ).toBe(2);
    expect(
      await m.contar(m.DB, "SELECT COUNT(*) AS n FROM directorio_cuentas WHERE celda = 'VE-CAR'"),
    ).toBe(2);

    // Encendido Carabobo, Ana entra con su clave de siempre y queda en su estado.
    m.env.CELDAS_ENCENDIDAS = 'VE-CAR';
    const r = await m.llamar('POST', '/datos/cuentas/entrar', {
      correo: ana.correo,
      clave: 'clave-segura-1',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(String(r.datos.token)).toMatch(/^vecar\./);
  });

  it('C-DINERO-SIGUE-A-LA-CUENTA: el saldo de una cuenta de otro estado no se muda con la zona donde se movió', async () => {
    const m = mundo();
    const ana = await m.cuenta('VE-CAR-VALENCIA');
    const maria = await m.cuenta('VE-MER-ELVIGIA');
    const pedro = await m.cuenta('VE-MER-ELVIGIA', 'repartidor');
    await m.cuenta('VE-CAR-VALENCIA', 'repartidor');
    // María (de Mérida) recibió un saldo en Valencia; Pedro (de Mérida) cargó saldo trabajando en Valencia.
    await m.DB.prepare(
      `INSERT INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, zona_id, monto_inicial, restante, movimiento_ref)
       VALUES ('lote-maria', ?, 'USD', 'prepago', 'prepago', 'VE-CAR-VALENCIA', 500, 500, 'ref-lote-maria')`,
    )
      .bind(maria.id)
      .run();
    await m.DB.prepare(
      `INSERT INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo)
       VALUES ('carga-pedro', ?, 'VE-CAR-VALENCIA', 'VE', 'USD', 300, 'manual')`,
    )
      .bind(pedro.id)
      .run();
    // Y Ana (de Carabobo) recibió el suyo en El Vigía: se va con ella.
    await m.DB.prepare(
      `INSERT INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, zona_id, monto_inicial, restante, movimiento_ref)
       VALUES ('lote-ana', ?, 'USD', 'prepago', 'prepago', 'VE-MER-ELVIGIA', 200, 200, 'ref-lote-ana')`,
    )
      .bind(ana.id)
      .run();
    for (const paso of ['plan', 'copiar'] as const) await m.correr('ida', paso);
    const v = await m.correr('ida', 'verificar');
    expect(v.diferencias).toEqual({});
    expect(v.saldosIguales).toBe(true);
    expect(v.dineroAjeno).toEqual({});
    for (const paso of ['directorio', 'sesiones', 'quitar'] as const) await m.correr('ida', paso);
    // El dinero de María y de Pedro sigue en la central, donde viven sus cuentas.
    expect(
      await m.contar(m.DB, "SELECT COUNT(*) AS n FROM saldo_cliente_lotes WHERE id = 'lote-maria'"),
    ).toBe(1);
    expect(
      await m.contar(
        m.DB,
        "SELECT COUNT(*) AS n FROM cargas_saldo_conductor WHERE id = 'carga-pedro'",
      ),
    ).toBe(1);
    expect(
      await m.contar(
        m.DB_VE_CARABOBO,
        "SELECT COUNT(*) AS n FROM saldo_cliente_lotes WHERE id = 'lote-maria'",
      ),
    ).toBe(0);
    // El de Ana se fue con ella a Carabobo.
    expect(
      await m.contar(
        m.DB_VE_CARABOBO,
        "SELECT COUNT(*) AS n FROM saldo_cliente_lotes WHERE id = 'lote-ana'",
      ),
    ).toBe(1);
    expect(
      await m.contar(m.DB, "SELECT COUNT(*) AS n FROM saldo_cliente_lotes WHERE id = 'lote-ana'"),
    ).toBe(0);
  });

  it('la vuelta atrás devuelve todo a la central y las cuentas vuelven a entrar allí', async () => {
    const m = mundo();
    const ana = await m.cuenta('VE-CAR-VALENCIA');
    await m.asiento(ana.id, 1200);
    for (const p of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'] as Paso[])
      await m.correr('ida', p);
    m.env.CELDAS_ENCENDIDAS = 'VE-CAR';
    // Lo que pasó ya en su estado también vuelve.
    await m.DB_VE_CARABOBO.prepare(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto) VALUES ('nuevo-1', ?, 'prepago', 'VE', 'USD', 300, 'carga')`,
    )
      .bind(ana.id)
      .run();

    for (const p of ['plan', 'copiar'] as Paso[]) await m.correr('vuelta', p);
    const v = await m.correr('vuelta', 'verificar');
    expect(v.diferencias).toEqual({});
    expect(v.saldosIguales).toBe(true);
    await m.correr('vuelta', 'directorio');
    m.env.CELDAS_ENCENDIDAS = '';

    expect(
      await m.contar(m.DB, 'SELECT SUM(monto) AS n FROM libro WHERE cuenta_id = ?', ana.id),
    ).toBe(1500);
    expect(
      await m.contar(m.DB, "SELECT COUNT(*) AS n FROM directorio_cuentas WHERE celda = 'VE-CAR'"),
    ).toBe(0);
    const r = await m.llamar('POST', '/datos/cuentas/entrar', {
      correo: ana.correo,
      clave: 'clave-segura-1',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(String(r.datos.token)).not.toMatch(/^vecar\./);
  });

  it('C-SESION-VIAJA-CON-LA-CUENTA: el token viejo sigue entrando después de mudar y de volver', async () => {
    olvidarSesionesMudadas();
    const m = mundo();
    const ana = await m.cuenta('VE-CAR-VALENCIA');
    await m.asiento(ana.id, 1200);
    const entrada = crearEntrada(app);
    const entrar = await m.llamar('POST', '/datos/cuentas/entrar', {
      correo: ana.correo,
      clave: 'clave-segura-1',
    });
    const token = String(entrar.datos.token);
    expect(token).not.toMatch(/\./);
    const yo = async () => {
      const r = await entrada.fetch(
        new Request(`${PRUEBAS}/datos/cuentas/yo`, {
          headers: { authorization: `Bearer ${token}`, 'cf-connecting-ip': '10.88.1.1' },
        }),
        m.env,
        ejecucion,
      );
      return r.status;
    };
    expect(await yo()).toBe(200);
    for (const p of ['plan', 'copiar', 'verificar', 'directorio'] as Paso[])
      await m.correr('ida', p);
    m.env.CELDAS_ENCENDIDAS = 'VE-CAR';
    const s = await m.correr('ida', 'sesiones');
    expect(s.cuentas.sesionesQueViajan).toBeGreaterThanOrEqual(1);
    await m.correr('ida', 'quitar');
    // La sesión ya no está en la central, pero el token viejo entra: va a la base de Carabobo.
    expect(
      await m.contar(m.DB, 'SELECT COUNT(*) AS n FROM sesiones WHERE usuario_id = ?', ana.id),
    ).toBe(0);
    olvidarSesionesMudadas();
    expect(await yo()).toBe(200);
    // Y en la vuelta atrás, la sesión regresa a la central.
    for (const p of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones'] as Paso[])
      await m.correr('vuelta', p);
    m.env.CELDAS_ENCENDIDAS = '';
    expect(
      await m.contar(m.DB, "SELECT COUNT(*) AS n FROM sesiones_en_celda WHERE celda = 'VE-CAR'"),
    ).toBe(0);
    olvidarSesionesMudadas();
    expect(await yo()).toBe(200);
  });

  it('la ruta de la mudanza no existe sin su secreto y con él corre paso a paso', async () => {
    const m = mundo();
    await m.cuenta('VE-CAR-VALENCIA');
    // Un secreto de mentira armado aquí (nunca una cadena que parezca una llave real).
    const secreto = 'm'.repeat(40);
    const pedir = (paso: string, clave?: string) =>
      app.fetch(
        new Request(`${PRUEBAS}/datos/interno/mudanza`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(clave ? { 'x-mudanza-secreto': clave } : {}),
          },
          body: JSON.stringify({ celda: 'VE-CAR', sentido: 'ida', paso }),
        }),
        m.env,
        ejecucion,
      );
    expect((await pedir('plan', secreto)).status).toBe(404);
    m.env.MUDANZA_SECRETO = secreto;
    expect((await pedir('plan')).status).toBe(404);
    expect((await pedir('plan', 'n'.repeat(secreto.length))).status).toBe(404);
    const r = await pedir('plan', secreto);
    expect(r.status).toBe(200);
    const cuerpo = (await r.json()) as { plan: { cuentas: number } };
    expect(cuerpo.plan.cuentas).toBe(1);
    const resp = await pedir('respaldo', secreto);
    expect(resp.status).toBe(200);
  });
});

it('Carabobo bloquea el cambio si entra un movimiento durante la copia y permite reconciliar', async () => {
  const m = mundo();
  const ana = await m.cuenta('VE-CAR-VALENCIA');
  await m.asiento(ana.id, 1200);
  await m.correr('ida', 'plan');
  await m.correr('ida', 'copiar');
  await expect(m.correr('ida', 'directorio')).rejects.toThrow('verificación');
  await m.asiento(ana.id, 300);
  expect((await m.correr('ida', 'verificar')).saldosIguales).toBe(false);
  for (const p of ['directorio', 'sesiones', 'quitar'] as const)
    await expect(m.correr('ida', p)).rejects.toThrow('verificación');
  expect(await m.contar(m.DB, 'SELECT COUNT(*) AS n FROM directorio_cuentas')).toBe(0);
  expect(await m.contar(m.DB, 'SELECT SUM(monto) AS n FROM libro WHERE cuenta_id=?', ana.id)).toBe(
    1500,
  );
  for (const p of ['plan', 'copiar', 'verificar'] as const) await m.correr('ida', p);
  await m.correr('ida', 'copiar');
  await expect(m.correr('ida', 'quitar')).rejects.toThrow('verificación');
  expect((await m.correr('ida', 'verificar')).saldosIguales).toBe(true);
  await m.correr('ida', 'directorio');
  expect(
    await m.contar(m.DB_VE_CARABOBO, 'SELECT SUM(monto) AS n FROM libro WHERE cuenta_id=?', ana.id),
  ).toBe(1500);
}, 60000);

it('no cambia el directorio si hay nuevos movimientos aunque el saldo neto sea idéntico', async () => {
  const m = mundo();
  const ana = await m.cuenta('VE-CAR-VALENCIA');
  await m.asiento(ana.id, 1200);
  for (const p of ['plan', 'copiar', 'verificar'] as const) await m.correr('ida', p);
  await m.asiento(ana.id, 300);
  await m.asiento(ana.id, -300);
  await expect(m.correr('ida', 'directorio')).rejects.toThrow('Cambios en los libros');
  expect(await m.contar(m.DB, 'SELECT COUNT(*) AS n FROM directorio_cuentas')).toBe(0);
}, 60000);

it('no retira la cuenta si falla la lectura de un libro tras verificar', async () => {
  const m = mundo();
  const ana = await m.cuenta('VE-CAR-VALENCIA');
  await m.asiento(ana.id, 1200);
  for (const p of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones'] as const)
    await m.correr('ida', p);
  const preparar = m.DB.prepare.bind(m.DB);
  const espia = vi.spyOn(m.DB, 'prepare').mockImplementation((sql: string) => {
    if (sql.includes('SUM(monto) AS s')) throw new Error('lectura interrumpida');
    return preparar(sql);
  });
  try {
    await expect(m.correr('ida', 'quitar')).rejects.toThrow('lectura interrumpida');
  } finally {
    espia.mockRestore();
  }
  expect(await m.contar(m.DB, 'SELECT SUM(monto) AS n FROM libro WHERE cuenta_id=?', ana.id)).toBe(
    1200,
  );
}, 60000);

it('rechaza asientos compensados aun con igual suma y cantidad en una segunda página', async () => {
  const m = mundo();
  const ana = await m.cuenta('VE-CAR-VALENCIA');
  for (let i = 0; i < 100; i++) await m.asiento(ana.id, 100);
  for (const p of ['plan', 'copiar', 'verificar'] as const) await m.correr('ida', p);
  for (const db of [m.DB, m.DB_VE_CARABOBO]) {
    const primero = db === m.DB ? 99 : 100;
    for (const [i, monto] of [primero, 200 - primero].entries())
      await db
        .prepare(
          "INSERT INTO libro (id,cuenta_id,bolsillo,pais,moneda,monto,concepto) VALUES (?,?,'prepago','VE','USD',?,'carga')",
        )
        .bind('zz-' + i, ana.id, monto)
        .run();
  }
  expect(await m.contar(m.DB, 'SELECT SUM(monto) AS n FROM libro WHERE cuenta_id=?', ana.id)).toBe(
    10200,
  );
  await expect(m.correr('ida', 'directorio')).rejects.toThrow('Cambios en los libros');
  expect(await m.contar(m.DB, 'SELECT COUNT(*) AS n FROM directorio_cuentas')).toBe(0);
}, 60000);

it('exige directorio y sesiones aunque se repita verificar y no repite una retirada completa', async () => {
  const m = mundo();
  const ana = await m.cuenta('VE-CAR-VALENCIA');
  await m.asiento(ana.id, 1200);
  for (const p of ['plan', 'copiar', 'verificar'] as const) await m.correr('ida', p);
  for (const p of ['sesiones', 'quitar'] as const)
    await expect(m.correr('ida', p)).rejects.toThrow('directorio');
  await m.correr('ida', 'directorio');
  await m.correr('ida', 'verificar');
  await expect(m.correr('ida', 'quitar')).rejects.toThrow('sesiones');
  expect(await m.contar(m.DB, 'SELECT SUM(monto) AS n FROM libro WHERE cuenta_id=?', ana.id)).toBe(
    1200,
  );
  await m.correr('ida', 'sesiones');
  await m.correr('ida', 'verificar');
  const fin = await m.correr('ida', 'quitar');
  expect(await m.correr('ida', 'quitar')).toEqual(fin);
  expect(
    await m.contar(m.DB_VE_CARABOBO, 'SELECT SUM(monto) AS n FROM libro WHERE cuenta_id=?', ana.id),
  ).toBe(1200);
}, 60000);

it.each([true, false])(
  'cambio simultáneo %s, antes de reanudar una retirada parcial concilia el destino y las claves aún presentes',
  async (cambio) => {
    const m = mundo();
    const ana = await m.cuenta('VE-CAR-VALENCIA');
    for (let i = 0; i < 2001; i++) await m.asiento(ana.id, 100);
    for (const p of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones'] as const)
      await m.correr('ida', p);
    const a = await pasoDeMudanza(
      { central: m.DB, celda: m.DB_VE_CARABOBO },
      m.bucket,
      'VE-CAR',
      'ida',
      'quitar',
    );
    expect(a.hecho).toBe(false);
    const quedan = await m.contar(m.DB, 'SELECT COUNT(*) n FROM libro WHERE cuenta_id=?', ana.id);
    expect(quedan).toBeGreaterThan(0);
    expect(quedan).toBeLessThan(2001);
    if (!cambio) {
      expect((await m.correr('ida', 'quitar')).hecho).toBe(true);
      expect(await m.contar(m.DB, 'SELECT COUNT(*) n FROM libro WHERE cuenta_id=?', ana.id)).toBe(
        0,
      );
      expect(
        await m.contar(
          m.DB_VE_CARABOBO,
          'SELECT SUM(monto) n FROM libro WHERE cuenta_id=?',
          ana.id,
        ),
      ).toBe(200100);
      return;
    }
    await m.asiento(ana.id, 300);
    await m.asiento(ana.id, -300);
    await expect(m.correr('ida', 'quitar')).rejects.toThrow('Conciliar');
    expect(await m.contar(m.DB, 'SELECT COUNT(*) n FROM libro WHERE cuenta_id=?', ana.id)).toBe(
      quedan + 2,
    );
    expect(
      await m.contar(m.DB_VE_CARABOBO, 'SELECT COUNT(*) n FROM libro WHERE cuenta_id=?', ana.id),
    ).toBe(2001);
  },
  60000,
);
