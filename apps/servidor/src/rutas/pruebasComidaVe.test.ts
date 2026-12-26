import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { COMIDA_VE, CUPON_GERENTE } from './pruebasComidaVe';
import { encenderRegalosDeFabrica } from '../regalosCiudadNueva';
import { darRegaloConductorNuevo } from '../saldoConductores';
import { CIUDAD_PRUEBAS_EL_VIGIA } from '@tumbite/compartido';

/**
 * C-COMIDA-VE-PUNTA-A-PUNTA (13 nov 2026) — Venezuela. La herramienta del guion
 * scripts/staging/probar-comida-venezuela.mjs: solo en pruebas o local y con el secreto del reloj;
 * cuentas fijas reutilizables cuyo saldo no se toca; la limpieza deja a todos desconectados.
 */
const SEC = `reloj-${crypto.randomUUID()}`;

function escenario(host = 'staging.tumbite.com', familia = 'comida-ve') {
  const m = mundo({ RELOJ_SECRETO: SEC }, { host });
  const interno = async (ruta: string, conSecreto = true, cuerpo: unknown = {}) => {
    const r = await m.crudo(`/datos/interno/pruebas/${familia}/${ruta}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(conSecreto ? { 'x-reloj-secreto': SEC } : {}),
      },
      body: JSON.stringify(cuerpo),
    });
    return { estado: r.status, datos: (await r.json()) as any };
  };
  return { m, interno };
}

describe('C-COMIDA-VE-PUNTA-A-PUNTA: la herramienta del guion de comida en Venezuela', () => {
  it('sin el secreto, o en producción, no existe', async () => {
    expect((await escenario().interno('armar', false)).estado).toBe(404);
    expect((await escenario('divoox.com').interno('armar')).estado).toBe(404);
  });

  it('arma cuentas fijas con pases que sirven, sin tocar el saldo, y la limpieza las desconecta', async () => {
    const { m, interno } = escenario();
    const a = await interno('armar');
    expect(a.estado).toBe(200);
    expect(a.datos.ids).toEqual(COMIDA_VE);
    const yo = await m.llamar('GET', '/datos/cuentas/yo', undefined, a.datos.tokens.repartidor);
    expect(yo.estado).toBe(200);
    // Un saldo anterior sobrevive a la siguiente vuelta.
    await m.DB.prepare(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
       VALUES ('l-prueba', ?, 'prepago', 'VE', 'USD', 300, 'recarga_codigo', 'ref-prueba')`,
    )
      .bind(COMIDA_VE.repartidor)
      .run();
    const b = await interno('armar');
    expect(b.estado).toBe(200);
    const saldo = await m.DB.prepare(
      "SELECT SUM(monto) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'",
    )
      .bind(COMIDA_VE.repartidor)
      .first<{ s: number }>();
    expect(saldo?.s).toBe(300);
    await m.DB.prepare('UPDATE repartidores SET conectado = 1 WHERE usuario_id = ?')
      .bind(COMIDA_VE.repartidor)
      .run();
    expect((await interno('limpiar')).datos).toEqual({ ok: true });
    const f = await m.DB.prepare(
      'SELECT conectado, (SELECT COUNT(*) FROM sesiones WHERE usuario_id = ?1) AS n FROM repartidores WHERE usuario_id = ?1',
    )
      .bind(COMIDA_VE.repartidor)
      .first<{ conectado: number; n: number }>();
    expect(f).toEqual({ conectado: 0, n: 0 });
  });

  it('C-COMIDA-VE-SIN-REGALO: en una base nueva, El Vigía no le regala saldo al conductor «sin saldo»', async () => {
    // La ciudad nace al abrir Comida (C-CIUDAD-NACE-CON-REGALOS): el armado deja su regalo de conductor
    // creado y APAGADO, así la fábrica (INSERT OR IGNORE) no lo enciende y el conductor sigue en 0.
    const { m, interno } = escenario();
    expect((await interno('armar')).estado).toBe(200);
    const z = CIUDAD_PRUEBAS_EL_VIGIA;
    await m.DB.prepare(
      'INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, radio_km, activa) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
    )
      .bind(z.id, z.nombre, z.pais, z.moneda, z.lat, z.lng, z.radioKm)
      .run();
    await encenderRegalosDeFabrica(
      { REGALOS_CIUDAD_NUEVA: '1' },
      m.DB,
      CIUDAD_PRUEBAS_EL_VIGIA.id,
      null,
    );
    const g = await m.DB.prepare('SELECT activo FROM regalo_conductor_nuevo WHERE zona_id = ?')
      .bind(CIUDAD_PRUEBAS_EL_VIGIA.id)
      .first<{ activo: number }>();
    expect(g?.activo).toBe(0);
    expect(await darRegaloConductorNuevo(m.DB, COMIDA_VE.sinSaldo)).toBe(0);
  });

  it('C-COMIDA-VE-SIN-REGALO: si otra vuelta ya abrió El Vigía con el regalo encendido, el armado lo apaga', async () => {
    const { m, interno } = escenario();
    const z = CIUDAD_PRUEBAS_EL_VIGIA;
    await m.DB.prepare(
      'INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, radio_km, activa) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
    )
      .bind(z.id, z.nombre, z.pais, z.moneda, z.lat, z.lng, z.radioKm)
      .run();
    await encenderRegalosDeFabrica({ REGALOS_CIUDAD_NUEVA: '1' }, m.DB, z.id, null);
    expect((await interno('armar')).estado).toBe(200);
    const g = await m.DB.prepare('SELECT activo FROM regalo_conductor_nuevo WHERE zona_id = ?')
      .bind(z.id)
      .first<{ activo: number }>();
    expect(g?.activo).toBe(0);
    expect(await darRegaloConductorNuevo(m.DB, COMIDA_VE.sinSaldo)).toBe(0);
  });
});

/**
 * C-CUPON-COMIDA-GERENTE (26 dic 2026) — todos los países. La herramienta del guion
 * scripts/staging/probar-cupon-gerente.mjs: la misma puerta que la de Comida, un Gerente de prueba que
 * entra como en la pantalla y sin ningún permiso regalado, y una limpieza que lo deja suspendido.
 */
describe('C-CUPON-COMIDA-GERENTE: la herramienta del guion del cupón del Gerente', () => {
  const deCupon = (host?: string) => escenario(host, 'cupon-gerente');

  it('sin el secreto, o en producción, ninguna de sus rutas existe ni escribe nada', async () => {
    for (const ruta of ['armar', 'pago', 'limpiar']) {
      const cuerpo = { pedidoId: 'cualquiera' };
      expect((await deCupon().interno(ruta, false, cuerpo)).estado, ruta).toBe(404);
      const { m, interno } = deCupon('divoox.com');
      const r = await interno(ruta, true, cuerpo);
      expect(r.estado, ruta).toBe(404);
      expect(r.datos.error).not.toBe('Ese pedido no existe.');
      const n = await m.DB.prepare(
        "SELECT (SELECT COUNT(*) FROM usuarios WHERE id LIKE 'zz-cupg-%') + (SELECT COUNT(*) FROM agentes) AS n",
      ).first<{ n: number }>();
      expect(n?.n).toBe(0);
    }
  });

  it('arma un Gerente que entra con su correo y su código, sin permiso y sin quitarle el cargo a nadie', async () => {
    const { m, interno } = deCupon();
    // La ciudad la abre el equipo antes (paso 1 del guion).
    const z = CIUDAD_PRUEBAS_EL_VIGIA;
    await m.DB.prepare(
      'INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, radio_km, activa) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
    )
      .bind(z.id, z.nombre, z.pais, z.moneda, z.lat, z.lng, z.radioKm)
      .run();
    const a = await interno('armar');
    expect(a.estado).toBe(200);
    expect(a.datos.ids).toEqual(CUPON_GERENTE);
    expect(
      (await m.llamar('GET', '/datos/cuentas/yo', undefined, a.datos.tokens.comercio)).estado,
    ).toBe(200);
    const galleta = (r: { res: Response }) =>
      (r.res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const e = await m.llamar('POST', '/datos/agent/login', a.datos.gerente);
    expect(e.estado, JSON.stringify(e.datos)).toBe(200);
    const v = await m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: e.datos.codigoPrueba },
      undefined,
      { cookie: galleta(e) },
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    const cookie = galleta(v);
    const mirar = () =>
      m.llamar('GET', '/datos/agent/food-coupons', undefined, undefined, { cookie });
    expect((await mirar()).estado).toBe(403);
    const cargos = await m.DB.prepare('SELECT COUNT(*) AS n FROM gerentes_zona').first<{
      n: number;
    }>();
    expect(cargos?.n).toBe(0);
    // Un pedido que no es del cliente del guion no se mira por aquí.
    expect((await interno('pago', true, { pedidoId: 'ajeno' })).estado).toBe(404);
    // La limpieza cierra su sesión y lo suspende.
    expect((await interno('limpiar')).datos).toEqual({ ok: true });
    expect((await mirar()).estado).toBe(401);
    expect((await m.llamar('POST', '/datos/agent/login', a.datos.gerente)).estado).toBe(403);
  });

  it('los cupones de vueltas anteriores no gastan el tope del día del Gerente de prueba, y solo los suyos', async () => {
    const { m, interno } = deCupon();
    expect((await interno('armar')).estado).toBe(200);
    await m.DB.prepare('PRAGMA foreign_keys = OFF').run();
    for (const [lote, agente] of [
      ['l-guion', CUPON_GERENTE.gerente],
      ['l-otro', 'otro-gerente'],
    ])
      await m.DB.prepare(
        `INSERT INTO lotes_cupon_comida (lote, restaurante_id, zona_id, combo, valor, moneda, cantidad, origen, agente_id)
         VALUES (?, 'r', 'z', 'Combo de ejemplo', 450, 'USD', 4, 'gerente', ?)`,
      )
        .bind(lote, agente)
        .run();
    expect((await interno('armar')).estado).toBe(200);
    const { results } = await m.DB.prepare(
      "SELECT lote FROM lotes_cupon_comida WHERE creado_en >= datetime('now', 'start of day')",
    ).all<{ lote: string }>();
    expect(results.map((r) => r.lote)).toEqual(['l-otro']);
  });
});
