import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './app';
import { crearEntrada } from './celdas';
import type { Env } from './env';
import { dineroAjeno } from './mudanza';
import { mudarCuenta, porQueNoViaja, puedeViajar } from './mudanzaCuenta';
import { asegurarEsquema } from './esquema';
import { copiarEsquemaDeLaCentral } from './esquemaCelda';
import { crearBasePruebas } from './pruebas/d1';
import { crearAlmacenPruebas } from './pruebas/r2';

/**
 * C-MODO-VISITANTE (18 dic 2026) — Venezuela y todos. La cuenta viaja con la persona: una cuenta se muda
 * sola, con su sesión y su dinero, a la base del estado donde pide; su dinero queda una sola vez y en una
 * sola base (C-DINERO-SIGUE-A-LA-CUENTA), y lo del lugar (sus viajes viejos) se queda donde pasó.
 */
afterEach(() => vi.unstubAllGlobals());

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
  async function llamar(metodo: string, ruta: string, cuerpo?: unknown, token?: string) {
    ip++;
    const res = await entrada.fetch(
      new Request(`https://staging.tumbite.com${ruta}`, {
        method: metodo,
        headers: {
          'content-type': 'application/json',
          'cf-connecting-ip': `10.77.0.${ip}`,
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      }),
      env,
      ejecucion,
    );
    return { estado: res.status, datos: (await res.json().catch(() => ({}))) as any };
  }
  async function cuenta(zona: string, rol: 'cliente' | 'repartidor' = 'cliente') {
    const correo = `v-${Math.random().toString(36).slice(2)}@ejemplo.com`;
    const r = await llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Persona Ejemplo',
      correo,
      clave: 'clave-segura-1',
      rol,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.usuario.id as string;
    for (const db of [DB, DB_VE_CARABOBO])
      await db
        .prepare(
          `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
           VALUES (?, ?, 'VE', 'VES', 'America/Caracas', 10, -68, 20, 1)`,
        )
        .bind(zona, zona)
        .run();
    await DB.prepare('UPDATE usuarios SET zona_id = ?, rol = ? WHERE id = ?')
      .bind(zona, rol, id)
      .run();
    return { id, correo, token: r.datos.token as string };
  }
  const contar = async (db: D1Database, sql: string, ...v: unknown[]) =>
    Number(
      (
        await db
          .prepare(sql)
          .bind(...v)
          .first<{ n: number | null }>()
      )?.n ?? 0,
    );
  /** La base del estado lista, como la deja la mudanza de un estado al encenderse. */
  async function prepararCarabobo() {
    await asegurarEsquema(DB, null, 'DB');
    await copiarEsquemaDeLaCentral(DB, DB_VE_CARABOBO, ['table']);
    await asegurarEsquema(DB_VE_CARABOBO, null, 'VE-CAR');
    await copiarEsquemaDeLaCentral(DB, DB_VE_CARABOBO, ['index', 'trigger']);
  }
  return { env, DB, DB_VE_CARABOBO, llamar, cuenta, contar, prepararCarabobo };
}

describe('la cuenta viaja con la persona (C-MODO-VISITANTE)', { timeout: 60_000 }, () => {
  it('una clienta de Bolívar se muda a Carabobo y vuelve: su dinero una sola vez, sus viajes viejos donde pasaron', async () => {
    const m = mundo();
    await m.prepararCarabobo();
    const rosa = await m.cuenta('VE-BOL-CIUDADGUAYANA');
    const otra = await m.cuenta('VE-BOL-CIUDADGUAYANA');
    // Su dinero: dos asientos del libro, un lote de saldo cargado en Bolívar.
    for (const [id, monto] of [
      ['l-1', 1500],
      ['l-2', -400],
    ] as const)
      await m.DB.prepare(
        `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto) VALUES (?, ?, 'prepago', 'VE', 'USD', ?, 'carga')`,
      )
        .bind(id, rosa.id, monto)
        .run();
    await m.DB.prepare(
      `INSERT INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, zona_id, monto_inicial, restante, movimiento_ref)
       VALUES ('lote-rosa', ?, 'USD', 'prepago', 'prepago', 'VE-BOL-CIUDADGUAYANA', 800, 800, 'ref-lote-rosa')`,
    )
      .bind(rosa.id)
      .run();
    // Un viaje viejo suyo en Bolívar: es del lugar, se queda.
    await m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general)
       VALUES ('op-vieja', 'moto', 'viaje_pasajero', ?, 'VE-BOL-CIUDADGUAYANA', 'terminada')`,
    )
      .bind(rosa.id)
      .run();
    expect(await puedeViajar(m.DB, rosa.id)).toBe(true);

    const ida = await mudarCuenta(
      { central: m.DB, origen: m.DB, destino: m.DB_VE_CARABOBO },
      rosa.id,
      'VE-CAR',
    );
    expect(ida.sesiones).toBeGreaterThan(0);
    // La central anota la mudanza (para medir cuántas hace; nunca la frena).
    expect(
      await m.DB.prepare('SELECT desde, hacia, veces FROM mudanzas_cuenta WHERE usuario_id = ?')
        .bind(rosa.id)
        .first(),
    ).toEqual({ desde: 'CENTRAL', hacia: 'VE-CAR', veces: 1 });
    // El dinero viaja en la copia misma; el barrido final es solo la red para lo que entre a la vez.
    expect(ida.barrido).toBe(0);
    // En Carabobo: la cuenta de verdad (con su clave) y todo su dinero, una vez.
    expect(
      await m.contar(
        m.DB_VE_CARABOBO,
        "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'",
        rosa.id,
      ),
    ).toBe(1);
    expect(
      await m.contar(
        m.DB_VE_CARABOBO,
        'SELECT SUM(monto) AS n FROM libro WHERE cuenta_id = ?',
        rosa.id,
      ),
    ).toBe(1100);
    expect(
      await m.contar(
        m.DB_VE_CARABOBO,
        'SELECT SUM(restante) AS n FROM saldo_cliente_lotes WHERE cliente_id = ?',
        rosa.id,
      ),
    ).toBe(800);
    // En la central: ni un céntimo suyo; la cuenta queda como reflejo para su viaje viejo, que se queda.
    expect(
      await m.contar(m.DB, 'SELECT COUNT(*) AS n FROM libro WHERE cuenta_id = ?', rosa.id),
    ).toBe(0);
    expect(
      await m.contar(
        m.DB,
        'SELECT COUNT(*) AS n FROM saldo_cliente_lotes WHERE cliente_id = ?',
        rosa.id,
      ),
    ).toBe(0);
    expect(
      await m.contar(
        m.DB,
        "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash = '!reflejo'",
        rosa.id,
      ),
    ).toBe(1);
    // C-COLAS-DE-TODOS-LOS-ESTADOS: el reflejo no cuenta como persona de la base vieja (los conteos del
    // equipo la toman de su estado): no está activo y es «de prueba».
    expect(
      await m.contar(
        m.DB,
        'SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND activo = 0 AND es_prueba = 1',
        rosa.id,
      ),
    ).toBe(1);
    expect(
      await m.contar(m.DB, "SELECT COUNT(*) AS n FROM operaciones WHERE id = 'op-vieja'"),
    ).toBe(1);
    expect(
      await m.contar(
        m.DB_VE_CARABOBO,
        "SELECT COUNT(*) AS n FROM operaciones WHERE id = 'op-vieja'",
      ),
    ).toBe(0);
    // Nadie más se mudó, y ningún dinero quedó partido en ninguna de las dos bases.
    expect(
      await m.contar(m.DB_VE_CARABOBO, 'SELECT COUNT(*) AS n FROM usuarios WHERE id = ?', otra.id),
    ).toBe(0);
    expect(await dineroAjeno(m.DB)).toEqual({});
    expect(await dineroAjeno(m.DB_VE_CARABOBO)).toEqual({});
    // C-DINERO-SIN-REFLEJOS: la central ya no acepta dinero nuevo a su nombre (nada puede partirle el
    // saldo); el que sí aceptaba antes quedaba en la base equivocada sin que nadie lo notara.
    await expect(
      m.DB.prepare(
        `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto)
         VALUES ('tarde-central', ?, 'prepago', 'VE', 'USD', 100, 'carga')`,
      )
        .bind(rosa.id)
        .run(),
    ).rejects.toThrow(/cuenta_vive_en_otra_base/);
    // C-REFLEJO-NO-REVIVE: tampoco se le puede devolver una clave aquí (cambiarla en la base equivocada,
    // un guion que rearma sus cuentas): la cuenta viviría en dos bases y su dinero se partiría.
    await expect(
      m.DB.prepare("UPDATE usuarios SET clave_hash = 'otra-clave' WHERE id = ?")
        .bind(rosa.id)
        .run(),
    ).rejects.toThrow(/cuenta_vive_en_otra_base/);
    await expect(
      m.DB.prepare(
        `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, 'x@prueba.invalid', 'X', 'cliente', 'otra')
         ON CONFLICT(id) DO UPDATE SET clave_hash = excluded.clave_hash`,
      )
        .bind(rosa.id)
        .run(),
    ).rejects.toThrow(/cuenta_vive_en_otra_base/);
    // C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA: el reflejo no cambia en la base vieja (suspenderlo, su zona): una
    // vuelta masiva del reloj lo salta sin tumbar a nadie.
    const antes = await m.DB.prepare('SELECT activo, zona_id FROM usuarios WHERE id = ?')
      .bind(rosa.id)
      .first();
    await m.DB.prepare("UPDATE usuarios SET activo = 0, zona_id = 'VE-ARA-MARACAY' WHERE id = ?")
      .bind(rosa.id)
      .run();
    await m.DB.prepare(
      "UPDATE usuarios SET zona_id = 'VE-ARA-MARACAY' WHERE rol = 'cliente'",
    ).run();
    expect(
      await m.DB.prepare('SELECT activo, zona_id FROM usuarios WHERE id = ?').bind(rosa.id).first(),
    ).toEqual(antes);
    // La central sabe dónde vive ahora: el directorio y su sesión.
    expect(
      await m.contar(
        m.DB,
        "SELECT COUNT(*) AS n FROM directorio_cuentas WHERE usuario_id = ? AND celda = 'VE-CAR'",
        rosa.id,
      ),
    ).toBe(1);
    expect(
      await m.contar(m.DB, "SELECT COUNT(*) AS n FROM sesiones_en_celda WHERE celda = 'VE-CAR'"),
    ).toBe(ida.sesiones);

    // Y vuelve a casa: todo regresa, una sola vez.
    const vuelta = await mudarCuenta(
      { central: m.DB, origen: m.DB_VE_CARABOBO, destino: m.DB, celdaOrigen: 'VE-CAR' },
      rosa.id,
      null,
    );
    expect(vuelta.sesiones).toBe(ida.sesiones);
    expect(
      await m.DB.prepare('SELECT desde, hacia, veces FROM mudanzas_cuenta WHERE usuario_id = ?')
        .bind(rosa.id)
        .first(),
    ).toEqual({ desde: 'VE-CAR', hacia: 'CENTRAL', veces: 2 });
    expect(
      await m.contar(
        m.DB,
        "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'",
        rosa.id,
      ),
    ).toBe(1);
    expect(
      await m.contar(m.DB, 'SELECT SUM(monto) AS n FROM libro WHERE cuenta_id = ?', rosa.id),
    ).toBe(1100);
    expect(
      await m.contar(
        m.DB,
        'SELECT SUM(restante) AS n FROM saldo_cliente_lotes WHERE cliente_id = ?',
        rosa.id,
      ),
    ).toBe(800);
    expect(
      await m.contar(
        m.DB_VE_CARABOBO,
        'SELECT COUNT(*) AS n FROM libro WHERE cuenta_id = ?',
        rosa.id,
      ),
    ).toBe(0);
    expect(await dineroAjeno(m.DB)).toEqual({});
    expect(await dineroAjeno(m.DB_VE_CARABOBO)).toEqual({});
    expect(
      await m.contar(
        m.DB,
        'SELECT COUNT(*) AS n FROM directorio_cuentas WHERE usuario_id = ?',
        rosa.id,
      ),
    ).toBe(0);
  });

  it('una cuenta con un viaje en curso, o que maneja algo del lugar, no se muda', async () => {
    const m = mundo();
    const luis = await m.cuenta('VE-BOL-CIUDADGUAYANA');
    await m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general)
       VALUES ('op-activa', 'moto', 'viaje_pasajero', ?, 'VE-BOL-CIUDADGUAYANA', 'buscando')`,
    )
      .bind(luis.id)
      .run();
    expect(await puedeViajar(m.DB, luis.id)).toBe(false);
    const gerente = await m.cuenta('VE-BOL-CIUDADGUAYANA', 'repartidor');
    expect(await puedeViajar(m.DB, gerente.id)).toBe(true);
    // Un Gerente de Zona maneja algo del lugar: su cuenta no viaja.
    await m.DB.prepare('PRAGMA foreign_keys = OFF').run();
    await m.DB.prepare(
      `INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, inicio_en)
       VALUES ('gz-1', ?, 'VE-BOL-CIUDADGUAYANA', 'eq-1', datetime('now'))`,
    )
      .bind(gerente.id)
      .run();
    expect(await puedeViajar(m.DB, gerente.id)).toBe(false);
  });
  it('nada abierto en el origen: con un cobro retenido, una recarga o un retiro por confirmar, una liquidación o una deuda, la cuenta espera', async () => {
    const m = mundo();
    const ana = await m.cuenta('VE-BOL-CIUDADGUAYANA');
    const pepe = await m.cuenta('VE-BOL-CIUDADGUAYANA', 'repartidor');
    await m.DB.prepare('PRAGMA foreign_keys = OFF').run();
    // Un viaje ya terminado, con su cobro todavía retenido en la tarjeta.
    await m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general)
       VALUES ('op-hecha', 'moto', 'viaje_pasajero', ?, ?, 'VE-BOL-CIUDADGUAYANA', 'terminada')`,
    )
      .bind(ana.id, pepe.id)
      .run();
    expect(await porQueNoViaja(m.DB, ana.id)).toBeNull();
    expect(await porQueNoViaja(m.DB, pepe.id)).toBeNull();
    // [tabla, cuenta, alta, cierre, motivo]
    const casos: [string, string, string, string, string][] = [
      [
        'cobro retenido',
        ana.id,
        `INSERT INTO cobros_viaje (operacion_id, stripe_pago, autorizado, estado) VALUES ('op-hecha', 'pi_x', 500, 'autorizado')`,
        `UPDATE cobros_viaje SET estado = 'capturado', capturado = 500 WHERE operacion_id = 'op-hecha'`,
        'pendiente',
      ],
      [
        'deuda del pasajero',
        ana.id,
        `INSERT INTO deudas_pasajero (id, cliente_id, operacion_id, motivo, monto, moneda) VALUES ('d-1', '${ana.id}', 'op-hecha', 'cancelacion', 100, 'USD')`,
        `UPDATE deudas_pasajero SET estado = 'cobrada' WHERE id = 'd-1'`,
        'deuda',
      ],
      [
        'recarga por confirmar',
        ana.id,
        `INSERT INTO recargas (id, usuario_id, pais, moneda, monto, canal) VALUES ('rc-1', '${ana.id}', 'VE', 'USD', 500, 'codigo')`,
        `UPDATE recargas SET estado = 'acreditada' WHERE id = 'rc-1'`,
        'pendiente',
      ],
      [
        'retiro por pagar',
        pepe.id,
        `INSERT INTO retiros_pago_movil (id, conductor_id, zona_id, pais, moneda, monto, banco, cedula, telefono)
         VALUES ('rp-1', '${pepe.id}', 'VE-BOL-CIUDADGUAYANA', 'VE', 'USD', 500, '0102', 'V1', '0414')`,
        `UPDATE retiros_pago_movil SET estado = 'anulado' WHERE id = 'rp-1'`,
        'pendiente',
      ],
      [
        'recarga de saldo por aprobar',
        pepe.id,
        `INSERT INTO recargas_pago_movil (id, conductor_id, zona_id, agente_id, monto, pagado_en, referencia, banco_origen, captura)
         VALUES ('rpm-1', '${pepe.id}', 'VE-BOL-CIUDADGUAYANA', 'ag-1', 500, 'USD', 'ref', '0102', 'cap')`,
        `UPDATE recargas_pago_movil SET estado = 'rechazada' WHERE id = 'rpm-1'`,
        'pendiente',
      ],
    ];
    for (const [nombre, id, alta, cierre, motivo] of casos) {
      await m.DB.prepare(alta).run();
      expect(await porQueNoViaja(m.DB, id), nombre).toBe(motivo);
      await m.DB.prepare(cierre).run();
      expect(await porQueNoViaja(m.DB, id), `${nombre}, ya cerrado`).toBeNull();
    }
    // Un pedido de comida sin entregar (con su liquidación pendiente) también la retiene.
    await m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total,
         comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
       VALUES ('pe-1', ?, 'rest-x', 'en_camino', '[]', 1000, 200, 0, 0, 0, 1200, 100, 900, 200, 0, 100, 'basico', 'Calle 1')`,
    )
      .bind(ana.id)
      .run();
    expect(await porQueNoViaja(m.DB, ana.id)).toBe('en_curso');
    await m.DB.prepare(`UPDATE pedidos SET estado = 'entregado' WHERE id = 'pe-1'`).run();
    await m.DB.prepare(
      `INSERT INTO liquidaciones (pedido_id, estado, monto) VALUES ('pe-1', 'reintentar', 1200)`,
    ).run();
    expect(await porQueNoViaja(m.DB, ana.id)).toBe('pendiente');
    await m.DB.prepare(
      `UPDATE liquidaciones SET estado = 'capturada' WHERE pedido_id = 'pe-1'`,
    ).run();
    expect(await porQueNoViaja(m.DB, ana.id)).toBeNull();
  });
});
