import { afterEach, describe, expect, it } from 'vitest';
import { usarTransporteCorreo } from './correo';
import type { Env } from './env';
import {
  CLAVE_TOPES_MEDIDOR,
  PIEZA_CAPACIDAD,
  TOPES_POR_DEFECTO,
  cuentasMedidor,
  leerTopes,
  vueltaMedidor,
} from './medidorBases';
import { mundo } from './pruebas/ayuda';
import { TAREAS_RELOJ } from './rutas/operacion';

/**
 * C-MEDIDOR-BASES (16 dic 2026, fase cero F0-4) — todos los países. Cada minuto el reloj mide cada
 * base y avisa al equipo UNA vez cuando una cifra llega al 70 % de su tope, y otra cuando baja del
 * 60 %. Un número forzado sobre el tope enciende el aviso; sin tope, se cuenta pero no se avisa. Las
 * cuentas se cuentan aparte, una vez por hora y de fondo.
 */
afterEach(() => usarTransporteCorreo(null));

function captura() {
  const enviados: { asunto: string; texto: string }[] = [];
  usarTransporteCorreo(async (_e, init) => {
    const c = JSON.parse(String(init.body)) as { subject: string; text?: string };
    enviados.push({ asunto: c.subject, texto: c.text ?? '' });
    return new Response('{"ok":true}', { status: 200 });
  });
  return enviados;
}

/** `n` conductores con el interruptor encendido; los primeros `frescos`, con ubicación de ahora. */
async function conductores(db: D1Database, n: number, frescos = n) {
  await db.prepare("DELETE FROM repartidores WHERE usuario_id LIKE 'medido-%'").run();
  for (let i = 0; i < n; i++) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash)
         VALUES (?1, ?1 || '@ejemplo.com', 'Conductor medido', 'repartidor', 'x')`,
      )
      .bind(`medido-${i}`)
      .run();
    await db
      .prepare(
        `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en)
         VALUES (?, 1, 25.76, -80.19, datetime('now', ?))`,
      )
      .bind(`medido-${i}`, i < frescos ? '-30 seconds' : '-30 minutes')
      .run();
  }
}

/** Como D1 en la nube: cada resultado de un lote dice cuánto pesa la base (`meta.size_after`). */
function conTamano(db: D1Database, bytes: number): D1Database {
  return new Proxy(db, {
    get(t, k) {
      if (k === 'batch')
        return async (lista: D1PreparedStatement[]) =>
          (await t.batch(lista)).map((r) => ({ ...r, meta: { ...r.meta, size_after: bytes } }));
      const v: unknown = Reflect.get(t, k);
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    },
  });
}

const mundoMedido = () => mundo({ YAD_TOKEN: 'x'.repeat(40), ADMIN_CORREOS: 'equipo@ejemplo.com' });

describe('C-MEDIDOR-BASES · el medidor de cada base avisa al 70 % de un tope', () => {
  it('un número forzado sobre el tope avisa una vez, aguanta entre 60 y 70 % y se calma debajo', async () => {
    const enviados = captura();
    const m = mundoMedido();
    const admin = await m.cuenta('admin', 'Soporte Medidor');
    enviados.length = 0;
    const env = m.extra as unknown as Env;
    expect(
      (
        await m.llamar(
          'PUT',
          '/datos/admin/medidor/topes',
          { conductores: 10, viajesHora: null, cuentas: null, tamanoGb: 7 },
          admin.token,
        )
      ).estado,
    ).toBe(200);

    // Ocho de diez en línea (80 %); dos más conectados pero sin señal reciente no cuentan.
    await conductores(m.DB, 10, 8);
    const r1 = await vueltaMedidor(env, m.DB);
    expect(r1.estado).toBe('error');
    expect(enviados).toHaveLength(1);
    expect(enviados[0]?.asunto).toContain(PIEZA_CAPACIDAD);
    expect(enviados[0]?.texto).toContain('Base central: conductores en línea 8 de 10 (80 %)');
    // La fila de la hora: lo más alto que se vio. Las cuentas no se cuentan cada minuto.
    const hora = await m.DB.prepare(
      "SELECT conductores, cuentas FROM medidor_bases WHERE base = 'central'",
    ).first<{ conductores: number; cuentas: number | null }>();
    expect(hora?.conductores).toBe(8);
    expect(hora?.cuentas).toBeNull();

    // Otra vuelta con lo mismo: ni otro correo ni otra escritura en la historia.
    const r2 = await vueltaMedidor(env, m.DB);
    expect(enviados).toHaveLength(1);
    expect(r2.escrituras).toBe(0);

    // Seis de diez (60 %): entre el 60 y el 70 % se queda como estaba.
    await conductores(m.DB, 6);
    expect((await vueltaMedidor(env, m.DB)).estado).toBe('igual');
    expect(enviados).toHaveLength(1);

    // Cinco de diez (50 %): se calma, con su correo; lo más alto de la hora sigue en 8.
    await conductores(m.DB, 5);
    expect((await vueltaMedidor(env, m.DB)).estado).toBe('ok');
    expect(enviados).toHaveLength(2);
    expect(enviados[1]?.asunto).toMatch(/recuper/i);
    const pico = await m.DB.prepare(
      "SELECT conductores FROM medidor_bases WHERE base = 'central'",
    ).first<{ conductores: number }>();
    expect(pico?.conductores).toBe(8);
  });

  it('sin tope se cuenta y no se avisa; el tamaño también avisa', async () => {
    const enviados = captura();
    const m = mundoMedido();
    await m.cuenta('cliente');
    enviados.length = 0;
    const env = m.extra as unknown as Env;
    await conductores(m.DB, 50);
    // Los topes de siempre: sin tope de conductores, solo el tamaño (7 GB).
    expect((await vueltaMedidor(env, m.DB)).estado).toBe('ok');
    expect(enviados).toHaveLength(0);
    // Una base que ya pesa 0,8 GB con un tope de 1 GB (80 %) enciende el aviso.
    await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(CLAVE_TOPES_MEDIDOR, JSON.stringify({ tamanoGb: 1 }))
      .run();
    expect((await vueltaMedidor(env, conTamano(m.DB, 0.8 * 1024 ** 3))).estado).toBe('error');
    expect(enviados).toHaveLength(1);
    expect(enviados[0]?.texto).toContain('Base central: tamaño (GB) 0,8 de 1 (80 %)');
  });

  it('las cuentas se cuentan una vez por hora, sin escribir de más, y su tope también avisa', async () => {
    const enviados = captura();
    const m = mundoMedido();
    await m.cuenta('cliente');
    enviados.length = 0;
    const env = m.extra as unknown as Env;
    await conductores(m.DB, 3);
    await vueltaMedidor(env, m.DB);
    const total =
      (await m.DB.prepare('SELECT COUNT(*) AS n FROM usuarios').first<{ n: number }>())?.n ?? 0;
    expect(total).toBeGreaterThan(3);
    expect(await cuentasMedidor(env, m.DB)).toEqual({ bases: 1, contadas: 1, escrituras: 1 });
    const fila = await m.DB.prepare(
      "SELECT conductores, cuentas FROM medidor_bases WHERE base = 'central'",
    ).first<{ conductores: number; cuentas: number }>();
    // Las cuentas entran en la misma fila de la hora, sin borrar lo que midió la vuelta del minuto.
    expect(fila).toEqual({ conductores: 3, cuentas: total });
    // Contarlas otra vez con lo mismo no escribe nada.
    expect((await cuentasMedidor(env, m.DB)).escrituras).toBe(0);

    // Con un tope de cuentas que ya va por encima del 70 %, la vuelta del minuto avisa con las contadas.
    const tope = Math.round(total * 1.25);
    await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(CLAVE_TOPES_MEDIDOR, JSON.stringify({ cuentas: tope }))
      .run();
    expect((await vueltaMedidor(env, m.DB)).estado).toBe('error');
    expect(enviados).toHaveLength(1);
    expect(enviados[0]?.texto).toContain(`Base central: cuentas ${total} de ${tope}`);
  });

  it('la historia de más de 90 días se borra una vez al día, en la hora de las 03 UTC', async () => {
    captura();
    const m = mundoMedido();
    await m.cuenta('cliente');
    const env = m.extra as unknown as Env;
    for (const hora of ['2026-09-01T05', '2026-11-30T05'])
      await m.DB.prepare(
        "INSERT INTO medidor_bases (hora, base, conductores) VALUES (?, 'central', 1)",
      )
        .bind(hora)
        .run();
    const horas = async () =>
      (
        await m.DB.prepare('SELECT hora FROM medidor_bases ORDER BY hora').all<{ hora: string }>()
      ).results.map((f) => f.hora);
    // A otra hora no borra nada.
    await cuentasMedidor(env, m.DB, Date.parse('2026-12-16T04:10:00Z'));
    expect(await horas()).toEqual(['2026-09-01T05', '2026-11-30T05', '2026-12-16T04']);
    // A las 03 UTC: lo de más de 90 días se va; lo de hace 16 días se queda.
    await cuentasMedidor(env, m.DB, Date.parse('2026-12-17T03:10:00Z'));
    expect(await horas()).toEqual(['2026-11-30T05', '2026-12-16T04', '2026-12-17T03']);
  });

  it('los topes ilegibles o fuera de rango vuelven a los de siempre', () => {
    expect(leerTopes(null)).toEqual(TOPES_POR_DEFECTO);
    expect(leerTopes('{roto')).toEqual(TOPES_POR_DEFECTO);
    expect(leerTopes(JSON.stringify({ conductores: -3, tamanoGb: 50, cuentas: null }))).toEqual({
      ...TOPES_POR_DEFECTO,
      cuentas: null,
    });
    expect(leerTopes(JSON.stringify({ conductores: 120, tamanoGb: null }))).toEqual({
      ...TOPES_POR_DEFECTO,
      conductores: 120,
      tamanoGb: null,
    });
  });

  it('el equipo ve cada base en el Resumen; los topes, solo con permiso, validados y auditados', async () => {
    captura();
    const m = mundoMedido();
    const admin = await m.cuenta('admin', 'Soporte Medidor');
    const cliente = await m.cuenta('cliente');
    await conductores(m.DB, 3);
    await vueltaMedidor(m.extra as unknown as Env, m.DB);
    await cuentasMedidor(m.extra as unknown as Env, m.DB);

    const r = await m.llamar('GET', '/datos/admin/medidor', undefined, admin.token);
    expect(r.estado).toBe(200);
    expect(r.datos.estado).toBe('ok');
    expect(r.datos.avisoDesde).toBe(0.7);
    const central = r.datos.bases.find((b: { base: string }) => b.base === 'central');
    expect(central).toMatchObject({ responde: true, conductores: 3, conectados: 3 });
    expect(central.picos24h.conductores).toBe(3);
    expect(central.cuentas).toBeGreaterThan(3);

    expect((await m.llamar('GET', '/datos/admin/medidor', undefined, cliente.token)).estado).toBe(
      403,
    );
    const bueno = { conductores: 120, viajesHora: 800, cuentas: 40000, tamanoGb: 5 };
    expect((await m.llamar('PUT', '/datos/admin/medidor/topes', bueno, cliente.token)).estado).toBe(
      403,
    );
    expect(
      (
        await m.llamar(
          'PUT',
          '/datos/admin/medidor/topes',
          { ...bueno, conductores: -1 },
          admin.token,
        )
      ).estado,
    ).toBe(400);
    expect(
      (await m.llamar('PUT', '/datos/admin/medidor/topes', { ...bueno, tamanoGb: 11 }, admin.token))
        .estado,
    ).toBe(400);
    const g = await m.llamar('PUT', '/datos/admin/medidor/topes', bueno, admin.token);
    expect(g.estado).toBe(200);
    expect(g.datos.topes).toEqual(bueno);
    expect(
      (await m.llamar('GET', '/datos/admin/medidor/topes', undefined, admin.token)).datos.topes,
    ).toEqual(bueno);
    const huella = await m.DB.prepare(
      "SELECT actor_id, antes_json, despues_json FROM auditoria_admin WHERE accion = 'medidor.topes'",
    ).first<{ actor_id: string; antes_json: string; despues_json: string }>();
    expect(huella?.actor_id).toBe(admin.id);
    expect(JSON.parse(huella?.antes_json ?? '{}')).toEqual(TOPES_POR_DEFECTO);
    expect(JSON.parse(huella?.despues_json ?? '{}')).toEqual(bueno);
  });

  it('la salud muestra la pieza sin tumbar el sitio, y el reloj la corre cada minuto', async () => {
    captura();
    const m = mundoMedido();
    await m.cuenta('cliente');
    const env = m.extra as unknown as Env;
    expect((await m.llamar('GET', '/datos/salud')).datos.piezas[PIEZA_CAPACIDAD]).toBe('pendiente');
    // Mirar la salud no escribe la pieza: la decide y la avisa solo el medidor, en su vuelta.
    const escrita = await m.DB.prepare('SELECT COUNT(*) AS n FROM alertas_canario WHERE pieza = ?')
      .bind(PIEZA_CAPACIDAD)
      .first<{ n: number }>();
    expect(escrita?.n).toBe(0);
    await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(CLAVE_TOPES_MEDIDOR, JSON.stringify({ conductores: 2 }))
      .run();
    await conductores(m.DB, 2);
    await vueltaMedidor(env, m.DB);
    const salud = (await m.llamar('GET', '/datos/salud')).datos;
    expect(salud.piezas[PIEZA_CAPACIDAD]).toBe('error');
    // Al 70 % de un tope se avisa, pero el sitio no está caído: la pieza no cuenta para `ok`.
    const otrasEnRojo = Object.entries(salud.piezas as Record<string, string>).filter(
      ([k, v]) => v === 'error' && k !== PIEZA_CAPACIDAD,
    );
    if (!otrasEnRojo.length) expect(salud.ok).toBe(true);

    // Cada minuto y no de fondo: tiene que medir justo cuando la base está ocupada.
    const tarea = TAREAS_RELOJ.find((t) => t.nombre === 'medidor_bases');
    expect(tarea).toBeDefined();
    expect(tarea?.cada).toBeUndefined();
    expect(tarea?.fondo).toBeUndefined();
    // Las cuentas leen la tabla entera: una vez por hora, de fondo y en su propio minuto.
    expect(TAREAS_RELOJ.find((t) => t.nombre === 'medidor_cuentas')).toMatchObject({
      cada: 'hora',
      fondo: true,
      minuto: 10,
    });
  });

  it('las lecturas de cada minuto van por índice: ninguna recorre una tabla entera', async () => {
    const m = mundoMedido();
    await m.cuenta('cliente');
    const consultas = [
      `SELECT COALESCE(SUM(ubicacion_en > datetime('now', '-5 minutes')), 0), COUNT(*) FROM repartidores
        WHERE conectado = 1 AND ubicacion_en IS NOT NULL AND ubicacion_en > datetime('now', '-120 minutes')`,
      `SELECT COUNT(*) FROM operaciones WHERE tipo_operacion IN ('viaje_pasajero', 'envio_paquete', 'compra_encargo', 'pedido_comercio') AND creado_en > datetime('now', '-60 minutes')`,
      "SELECT COUNT(*) FROM pedidos WHERE creado_en > datetime('now', '-60 minutes')",
      "SELECT mensaje FROM errores_servidor WHERE creado_en > datetime('now', '-1 minutes') ORDER BY creado_en DESC LIMIT 200",
      "SELECT base, cuentas FROM medidor_bases WHERE hora >= '2026-12-16T08' AND cuentas IS NOT NULL ORDER BY hora",
      "SELECT hora, base, conductores, viajes_hora, cuentas, tamano_mb, rechazos FROM medidor_bases WHERE hora >= '2026-12-15T11' ORDER BY hora",
      "SELECT estado FROM alertas_canario WHERE pieza = 'capacidad'",
    ];
    for (const sql of consultas) {
      const { results } = await m.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`).all<{
        detail: string;
      }>();
      const recorridos = results.filter(
        (f) => /^SCAN /.test(f.detail) && !/USING (COVERING )?INDEX/.test(f.detail),
      );
      expect(recorridos, sql).toEqual([]);
    }
  });
});
