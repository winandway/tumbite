import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { correrRelojUnaVez, TAREAS_RELOJ } from './rutas/operacion';
import {
  type TareaReloj,
  anotarTareas,
  correrTareas,
  relojEnPausa,
  saludReloj,
  leerMarcasPeriodicas,
  MS_TAREA_NUEVA,
  edadInstanciaMs,
  olvidarArranqueInstancia,
  saludRelojHorarias,
  tomarMinuto,
} from './reloj';

/**
 * C-RELOJ-AISLADO (docs/EVALUACION-RELOJ-CLOUDFLARE.md): cada tarea del reloj corre aunque otra
 * falle, el resultado de cada una queda guardado, la salud lo vigila, y nada que mueva dinero se
 * hace dos veces aunque se crucen relojes o se repita una llamada.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

type Mundo = ReturnType<typeof mundo>;

/**
 * C-TASA-PRUEBA-ESTABLE: deja quieto el minuto REAL, en uno en que «estado_publico» sí mide. Esa tarea
 * no mira la ventana sino la hora real: no mide en el 20, 30 ni 40 y sí en el siguiente. Si ese cruce
 * caía entre las vueltas contadas, su medición parecía una escritura del reloj ocioso. Se llama ANTES de
 * las vueltas previas: la medición cae en ellas, como el resto del estado inicial.
 */
function minutoRealQuieto() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Math.floor(Date.now() / 3600_000) * 3600_000 + 41 * 60_000);
}
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Una tarea de prueba que cuenta cuántas veces corrió (en memoria). */
function contadora(nombre: string, cuenta: Map<string, number>, ms = 0): TareaReloj {
  return {
    nombre,
    critica: false,
    correr: async () => {
      if (ms) await espera(ms);
      cuenta.set(nombre, (cuenta.get(nombre) ?? 0) + 1);
      return cuenta.get(nombre);
    },
  };
}
const fallona = (nombre: string, critica = true): TareaReloj => ({
  nombre,
  critica,
  correr: async () => {
    throw new Error(`falla de prueba en ${nombre}`);
  },
});

async function vueltaReal(m: Mundo, ventana: string, tareas: readonly TareaReloj[]) {
  return correrRelojUnaVez(m.extra as never, m.DB, ventana, 'externo', { tareas, tarea: 'reloj' });
}

describe('reloj · cada tarea aislada', () => {
  it('C-RELOJ-FILAS-PRIMERO: con muchas tareas, el resultado cortado a 2.000 caracteres conserva las filas leídas', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    const muchas = Array.from({ length: 120 }, (_, i) =>
      contadora(`tarea_con_nombre_largo_numero_${i}`, cuenta),
    );
    await vueltaReal(m, '2026-10-16T10:00', [...muchas, fallona('manager')]);
    const fila = await m.DB.prepare(
      "SELECT resultado FROM tareas_programadas WHERE clave = 'reloj:2026-10-16T10:00'",
    ).first<{ resultado: string }>();
    expect(fila?.resultado.length).toBe(2000);
    expect(fila?.resultado).toMatch(/"filas":\{"leidas":\d+,"escritas":\d+\}/);
  });

  it('una tarea que falla no frena a las demás y cada resultado queda guardado', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    const r = await vueltaReal(m, '2026-10-16T10:00', [
      contadora('primera', cuenta),
      fallona('manager'),
      contadora('ultima', cuenta),
    ]);
    expect(cuenta.get('primera')).toBe(1);
    expect(cuenta.get('ultima')).toBe(1);
    expect('fallidas' in r && r.fallidas).toEqual(['manager']);
    const { results } = await m.DB.prepare(
      "SELECT tarea, ok, error FROM reloj_tareas WHERE clave = 'reloj:2026-10-16T10:00' ORDER BY tarea",
    ).all<{ tarea: string; ok: number; error: string }>();
    // C-RELOJ-SOLO-FALLAS: solo queda la que falló; las buenas no se guardan.
    expect(results.map((x) => [x.tarea, x.ok])).toEqual([['manager', 0]]);
    expect(results.find((x) => x.tarea === 'manager')?.error).toMatch(/falla de prueba/);
    const fila = await m.DB.prepare(
      "SELECT terminada_en, resultado FROM tareas_programadas WHERE clave = 'reloj:2026-10-16T10:00'",
    ).first<{ terminada_en: string | null; resultado: string }>();
    expect(fila?.terminada_en).not.toBeNull();
    expect(fila?.resultado).toMatch(/^origen:externo parcial /);
  });

  it('C-RELOJ-SOLO-FALLAS: anotarTareas no escribe nada si todas salieron bien, y solo la fallida si una falla', async () => {
    const m = mundo();
    const buena = { nombre: 'a', critica: true, ok: true, ms: 3 };
    await anotarTareas(m.DB, 'reloj:x', {
      estado: 'ok',
      tareas: [buena, { ...buena, nombre: 'b' }],
      fallidas: [],
    });
    let n = await m.DB.prepare('SELECT COUNT(*) AS n FROM reloj_tareas').first<{ n: number }>();
    expect(n?.n).toBe(0);
    await anotarTareas(m.DB, 'reloj:y', {
      estado: 'parcial',
      tareas: [buena, { nombre: 'c', critica: false, ok: false, ms: 1, error: 'x' }],
      fallidas: ['c'],
    });
    n = await m.DB.prepare('SELECT COUNT(*) AS n FROM reloj_tareas').first<{ n: number }>();
    expect(n?.n).toBe(1);
  });

  it('C-RELOJ-SOLO-FALLAS: vueltas buenas no escriben en reloj_tareas y la limpieza quita las filas buenas viejas', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    const tareas = [contadora('a', cuenta), contadora('b', cuenta), contadora('c', cuenta)];
    for (let i = 10; i < 20; i++) await vueltaReal(m, `2026-10-16T12:${i}`, tareas);
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM reloj_tareas').first<{ n: number }>();
    expect(n?.n).toBe(0);
    // Filas buenas que quedaron de antes del arreglo: la vuelta siguiente las borra.
    await m.DB.prepare(
      "INSERT INTO reloj_tareas (clave, tarea, critica, ok) VALUES ('reloj:vieja', 'x', 0, 1), ('reloj:vieja', 'y', 1, 0)",
    ).run();
    // La limpieza corre solo en la vuelta de las 04:00 UTC, una vez al día.
    await vueltaReal(m, '2026-10-16T12:30', tareas);
    let n2 = await m.DB.prepare('SELECT COUNT(*) AS n FROM reloj_tareas').first<{ n: number }>();
    expect(n2?.n).toBe(2);
    await vueltaReal(m, '2026-10-17T04:00', tareas);
    n2 = await m.DB.prepare('SELECT COUNT(*) AS n FROM reloj_tareas').first<{ n: number }>();
    expect(n2?.n).toBe(1);
    const quedan = await m.DB.prepare('SELECT tarea FROM reloj_tareas').all<{ tarea: string }>();
    expect(quedan.results.map((x) => x.tarea)).toEqual(['y']);
  });

  it('C-PRESUPUESTO-FILAS: si una vuelta escribe de más, las tareas que faltan no corren y queda «presupuesto» fallida', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    const derrochona: TareaReloj = {
      nombre: 'derrochona',
      critica: false,
      correr: async (_env, db) => {
        await db.prepare('CREATE TABLE IF NOT EXISTS zz_presupuesto (i INTEGER)').run();
        await db
          .prepare(
            'INSERT INTO zz_presupuesto WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 3000) SELECT i FROM n',
          )
          .run();
      },
    };
    const r = await vueltaReal(m, '2026-10-16T13:00', [derrochona, contadora('despues', cuenta)]);
    expect(cuenta.get('despues')).toBeUndefined();
    expect('fallidas' in r && r.fallidas).toEqual(['despues', 'presupuesto']);
    const { results } = await m.DB.prepare(
      "SELECT tarea, error FROM reloj_tareas WHERE clave = 'reloj:2026-10-16T13:00' ORDER BY tarea",
    ).all<{ tarea: string; error: string }>();
    expect(results.map((x) => x.tarea)).toEqual(['despues', 'presupuesto']);
    expect(results[1]?.error).toMatch(/presupuesto: 300[0-9] filas escritas/);
  });

  it('las tareas reales de producción tienen nombre y las de dinero son críticas', () => {
    const criticas = TAREAS_RELOJ.filter((t) => t.critica).map((t) => t.nombre);
    expect(criticas).toEqual(
      expect.arrayContaining(['ofertas', 'manager', 'conciliacion', 'retiros']),
    );
    expect(new Set(TAREAS_RELOJ.map((t) => t.nombre)).size).toBe(TAREAS_RELOJ.length);
  });

  it('correrTareas nunca lanza, aunque fallen todas', async () => {
    const m = mundo();
    const r = await correrTareas(m.extra as never, m.DB, [fallona('a'), fallona('b', false)]);
    expect(r.estado).toBe('parcial');
    expect(r.fallidas).toEqual(['a', 'b']);
  });
});

describe('reloj · concurrencia y reintentos', () => {
  it('GitHub y Cloudflare en el mismo minuto: corre una sola vez', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    const tareas = [contadora('t', cuenta, 20)];
    const [a, b] = await Promise.all([
      correrRelojUnaVez(m.extra as never, m.DB, '2026-10-16T10:01', 'github', {
        tareas,
        tarea: 'reloj',
      }),
      correrRelojUnaVez(m.extra as never, m.DB, '2026-10-16T10:01', 'externo', {
        tareas,
        tarea: 'reloj',
      }),
    ]);
    expect([a, b].filter((x) => 'yaHecho' in x)).toHaveLength(1);
    expect(cuenta.get('t')).toBe(1);
  });

  it('reintento tras una respuesta perdida (misma ventana): no repite nada', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    const tareas = [contadora('t', cuenta)];
    await vueltaReal(m, '2026-10-16T10:02', tareas);
    const otra = await vueltaReal(m, '2026-10-16T10:02', tareas);
    expect('yaHecho' in otra).toBe(true);
    expect(cuenta.get('t')).toBe(1);
  });

  it('una vuelta que tarda más de un minuto se cruza con la siguiente y el dinero se mueve UNA vez', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    await m.DB.exec(
      'CREATE TABLE zz_cobro (id INTEGER PRIMARY KEY, hecho INTEGER NOT NULL DEFAULT 0)',
    );
    await m.DB.exec('INSERT INTO zz_cobro (id) VALUES (1)');
    let movimientos = 0;
    // Como las tareas de dinero de verdad: una sentencia condicionada decide quién lo hace.
    const dinero = (ms: number): TareaReloj => ({
      nombre: 'dinero',
      critica: true,
      correr: async (_e, db) => {
        await espera(ms);
        const r = await db
          .prepare('UPDATE zz_cobro SET hecho = 1 WHERE id = 1 AND hecho = 0')
          .run();
        if (r.meta.changes) movimientos++;
      },
    });
    const [lenta, siguiente] = await Promise.all([
      vueltaReal(m, '2026-10-16T10:03', [dinero(60)]),
      vueltaReal(m, '2026-10-16T10:04', [dinero(0)]),
    ]);
    expect('yaHecho' in lenta || 'yaHecho' in siguiente).toBe(false); // las dos vueltas corrieron
    expect(movimientos).toBe(1);
  });

  it('dos vueltas cruzadas con el Manager real: un solo pedido cancelado y UNA anulación en Stripe', async () => {
    const llamadas: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      llamadas.push(`${init?.method ?? 'GET'} ${url}`);
      return new Response(JSON.stringify({ id: 'pi_reloj', status: 'canceled' }), { status: 200 });
    });
    const m = mundo({ STRIPE_SECRET_KEY: 'sk_test_reloj' });
    const cliente = await m.cuenta('cliente', 'Cliente Reloj');
    const dueno = await m.cuenta('restaurante', 'Dueño Reloj');
    await m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, estado) VALUES ('r-reloj', ?, 'Restaurante Reloj', 'aprobado')",
    )
      .bind(dueno.id)
      .run();
    await m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, stripe_pago, pagado_en)
       VALUES ('p-reloj', ?, 'r-reloj', 'pagado', '[]', 1000, 0, 0, 0, 0, 1000, 0, 0, 0, 0, 0, 'basico', 'Dirección de prueba', 'pi_reloj', datetime('now', '-30 minutes'))`,
    )
      .bind(cliente.id)
      .run();
    await m.DB.prepare("INSERT INTO cobros (pedido_id) VALUES ('p-reloj')").run();
    const manager = TAREAS_RELOJ.filter((t) => t.nombre === 'manager');
    await Promise.all([
      vueltaReal(m, '2026-10-16T10:05', manager),
      vueltaReal(m, '2026-10-16T10:06', manager),
    ]);
    // Y un reintento más tarde, por si acaso.
    await vueltaReal(m, '2026-10-16T10:07', manager);
    const anulaciones = llamadas.filter((l) => l.includes('/payment_intents/pi_reloj/cancel'));
    expect(anulaciones).toHaveLength(1);
    expect(llamadas.some((l) => l.includes('/refunds'))).toBe(false);
    const p = await m.DB.prepare("SELECT estado FROM pedidos WHERE id = 'p-reloj'").first<{
      estado: string;
    }>();
    expect(p?.estado).toBe('cancelado');
    const h = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM historial_estados WHERE pedido_id = 'p-reloj' AND estado = 'cancelado'",
    ).first<{ n: number }>();
    expect(h?.n).toBe(1);
  });
});

describe('reloj · pieza de la salud', () => {
  const EXTERNO = { INTERNO_LLAVE_ID: 'int-1', INTERNO_SECRETO_ACTUAL: 'x'.repeat(40) };
  const hace = (min: number) =>
    new Date(Date.now() - min * 60_000).toISOString().replace('T', ' ').slice(0, 19);
  async function vuelta(
    m: Mundo,
    clave: string,
    minutos: number,
    falla?: { tarea: string; critica: boolean },
  ) {
    await m.DB.prepare(
      "INSERT INTO tareas_programadas (clave, tarea, empezada_en, terminada_en, resultado) VALUES (?, 'reloj', ?, ?, 'origen:externo ok')",
    )
      .bind(clave, hace(minutos), hace(minutos))
      .run();
    await m.DB.prepare(
      'INSERT INTO reloj_tareas (clave, tarea, critica, ok, creado_en) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(clave, falla?.tarea ?? 'manager', falla?.critica ? 1 : 0, falla ? 0 : 1, hace(minutos))
      .run();
  }

  it('sin vueltas todavía: pendiente', async () => {
    const m = mundo();
    expect(await saludReloj(EXTERNO as never, m.DB)).toBe('pendiente');
  });

  it('con el reloj externo: ok con una vuelta buena reciente; error si pasan más de 5 minutos', async () => {
    const m = mundo();
    await vuelta(m, 'reloj:a', 1);
    expect(await saludReloj(EXTERNO as never, m.DB)).toBe('ok');
    const n = mundo();
    await vuelta(n, 'reloj:b', 7);
    expect(await saludReloj(EXTERNO as never, n.DB)).toBe('error');
  });

  it('error con 3 vueltas fallidas en 15 minutos, aunque la última haya salido bien', async () => {
    const m = mundo();
    for (const [k, min] of [
      ['f1', 10],
      ['f2', 9],
      ['f3', 8],
    ] as const)
      await vuelta(m, `reloj:${k}`, min, { tarea: 'fotos', critica: false });
    await vuelta(m, 'reloj:buena', 1);
    expect(await saludReloj(EXTERNO as never, m.DB)).toBe('error');
  });

  it('error si la última vuelta tuvo una tarea crítica fallida (fallo parcial)', async () => {
    const m = mundo();
    await vuelta(m, 'reloj:vieja', 2);
    await vuelta(m, 'reloj:ultima', 1, { tarea: 'manager', critica: true });
    expect(await saludReloj(EXTERNO as never, m.DB)).toBe('error');
  });

  it('se recupera sola: una vuelta buena después de un fallo crítico vuelve a ok', async () => {
    const m = mundo();
    await vuelta(m, 'reloj:mala', 2, { tarea: 'manager', critica: true });
    await vuelta(m, 'reloj:buena', 1);
    expect(await saludReloj(EXTERNO as never, m.DB)).toBe('ok');
  });

  it('solo con GitHub (impuntual): ok con horas de espera, «atrasado» pasadas 6 horas y ERROR pasado un día sin vuelta buena (F11)', async () => {
    const m = mundo();
    await vuelta(m, 'reloj:a', 180);
    expect(await saludReloj({} as never, m.DB)).toBe('ok');
    const n = mundo();
    await vuelta(n, 'reloj:b', 7 * 60);
    expect(await saludReloj({} as never, n.DB)).toBe('atrasado');
    const o = mundo();
    await vuelta(o, 'reloj:c', 25 * 60);
    expect(await saludReloj({} as never, o.DB)).toBe('error');
  });

  it('C-RELOJ-CANARIO-MINUTOS: con el Worker de cada minuto por la ruta de GitHub, rojo a los 5 minutos de caerse', async () => {
    // El Worker llamaba cada minuto y dejó de hacerlo hace 6 minutos: rojo (antes, 6 horas).
    const m = mundo();
    for (const min of [6, 7, 8, 9, 10]) await vuelta(m, `reloj:w${min}`, min);
    expect(await saludReloj({} as never, m.DB)).toBe('error');
    // Andando: verde.
    const n = mundo();
    for (const min of [1, 2, 3, 4, 5]) await vuelta(n, `reloj:w${min}`, min);
    expect(await saludReloj({} as never, n.DB)).toBe('ok');
    // Caído hace horas y GitHub (el respaldo) hizo una vuelta hace 1 minuto: verde 5 minutos...
    const o = mundo();
    for (const min of [1, 300, 301, 302, 303, 304]) await vuelta(o, `reloj:o${min}`, min);
    expect(await saludReloj({} as never, o.DB)).toBe('ok');
    // ...y otra vez rojo cuando pasan, porque las últimas vueltas siguen con el ritmo del Worker.
    const p = mundo();
    for (const min of [7, 300, 301, 302, 303, 304]) await vuelta(p, `reloj:p${min}`, min);
    expect(await saludReloj({} as never, p.DB)).toBe('error');
    // Solo GitHub, impuntual (vueltas separadas por horas): las reglas de siempre.
    const q = mundo();
    for (const min of [20, 300, 600]) await vuelta(q, `reloj:q${min}`, min);
    expect(await saludReloj({} as never, q.DB)).toBe('ok');
  });

  it('la salud completa muestra la pieza y un fallo crítico la pone en 503', async () => {
    const m = mundo(EXTERNO);
    await m.cuenta('cliente');
    await vuelta(m, 'reloj:mala', 1, { tarea: 'conciliacion', critica: true });
    const r = await m.llamar('GET', '/datos/salud');
    expect(r.datos.piezas.reloj).toBe('error');
    expect(r.estado).toBe(503);
  });
});

describe('reloj · integración con la Fase 3', () => {
  it('la tarea «operaciones» de la Fase 3 está en la lista y es crítica', () => {
    const op = TAREAS_RELOJ.find((t) => t.nombre === 'operaciones');
    expect(op?.critica).toBe(true);
    const nombres = TAREAS_RELOJ.map((t) => t.nombre);
    expect(nombres.indexOf('operaciones')).toBe(nombres.indexOf('ofertas') + 1);
  });

  it('si «operaciones» falla (por ejemplo, faltan sus tablas), las demás corren, queda registrado y la salud marca error', async () => {
    const m = mundo({ INTERNO_LLAVE_ID: 'int-1', INTERNO_SECRETO_ACTUAL: 'x'.repeat(40) });
    await m.cuenta('cliente');
    // Como pasó en el sitio de pruebas el 16 oct: la tabla de ofertas de viajes no está.
    await m.DB.exec('DROP TABLE ofertas_operacion');
    const cuenta = new Map<string, number>();
    const tareas = [
      ...TAREAS_RELOJ.filter((t) => t.nombre === 'operaciones'),
      contadora('despues', cuenta),
    ];
    const r = await vueltaReal(m, '2026-10-16T11:00', tareas);
    expect('fallidas' in r && r.fallidas).toEqual(['operaciones']);
    expect(cuenta.get('despues')).toBe(1);
    expect(await saludReloj(m.extra as never, m.DB)).toBe('error');
  });

  it('la vuelta del reloj ya no traga el error de ninguna tarea con un catch propio', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const fuente = readFileSync(join(__dirname, 'rutas', 'operacion.ts'), 'utf8');
    const lista = fuente.slice(
      fuente.indexOf('export const TAREAS_RELOJ'),
      fuente.indexOf('export async function correrReloj'),
    );
    expect(lista).not.toMatch(/\.catch\(/);
    expect(fuente).not.toMatch(/repartirOperaciones\(env, db\)\.catch/);
  });
});

describe('C-RELOJ-PRUEBAS-PAUSA', () => {
  it('en pausa, el reloj del sitio de pruebas no toca la base; producción sigue igual', async () => {
    const { app } = await import('./app');
    const sec = `reloj-${crypto.randomUUID()}`;
    const m = mundo({ RELOJ_SECRETO: sec });
    const llamar = (host: string) =>
      app.request(
        `https://${host}/datos/reloj`,
        { method: 'POST', headers: { 'x-reloj-secreto': sec } },
        { DB: m.DB, RELOJ_SECRETO: sec },
      );
    const r = await llamar('staging.tumbite.com');
    expect(await r.json()).toEqual({ ok: true, pausado: true });
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM tareas_programadas WHERE tarea = 'reloj'",
    ).first<{ n: number }>();
    expect(n?.n).toBe(0);
    expect(relojEnPausa('https://divoox.com/datos/reloj')).toBe(false);
  });
});

describe('C-RELOJ-OCIOSO-SIN-ESCRITURAS', () => {
  it('una vuelta del reloj real sin nada que hacer no escribe filas en sus tareas, y cuenta lo que lee y escribe', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const env = { ...(m.extra as object), ENTORNO_RELOJ: 'produccion' } as never;
    minutoRealQuieto();
    // La primera vuelta puede dejar el estado inicial (por ejemplo, la primera conciliación).
    // C-RELOJ-HORA-PICO: a las 12 UTC las que pueden esperar corren cada cinco minutos, cada una
    // en su minuto; el estado inicial lo dejan las cinco primeras vueltas.
    for (const v of ['05', '06', '07', '08', '09', '10'])
      await correrRelojUnaVez(env, m.DB, `2026-11-13T12:${v}`, 'externo');
    for (const v of ['2026-11-13T12:11', '2026-11-13T12:12', '2026-11-13T12:13']) {
      const r = await correrRelojUnaVez(env, m.DB, v, 'externo');
      expect('filas' in r && r.filas).toEqual({ leidas: expect.any(Number), escritas: 0 });
    }
  });

  it('la conciliación de billeteras vuelve a escribir si cambia el resultado o pasó una hora', async () => {
    const { conciliarFinanzas, ultimaConciliacion } = await import('./finanzas/reloj');
    const m = mundo();
    const env = m.extra as never;
    await conciliarFinanzas(env, m.DB);
    const primera = await ultimaConciliacion(m.DB);
    await conciliarFinanzas(env, m.DB);
    expect((await ultimaConciliacion(m.DB))?.cuando).toBe(primera?.cuando);
    // Guardada hace más de una hora: se refresca aunque no haya cambiado nada.
    const vieja = { ...primera, cuando: new Date(Date.now() - 2 * 3600_000).toISOString() };
    await m.DB.prepare("UPDATE config SET valor = ? WHERE clave = 'fin_conciliacion'")
      .bind(JSON.stringify(vieja))
      .run();
    await conciliarFinanzas(env, m.DB);
    expect((await ultimaConciliacion(m.DB))?.cuando).not.toBe(vieja.cuando);
    // Un problema nuevo se guarda al momento.
    const conProblema = { ...primera, ok: false, problemas: [{ tipo: 'x', detalle: 'y' }] };
    await m.DB.prepare("UPDATE config SET valor = ? WHERE clave = 'fin_conciliacion'")
      .bind(JSON.stringify(conProblema))
      .run();
    await conciliarFinanzas(env, m.DB);
    expect((await ultimaConciliacion(m.DB))?.ok).toBe(true);
  });
});

describe('LECT-3 · el registro del reloj escribe una fila fija por minuto', () => {
  const totalCambios = async (m: Mundo) =>
    Number((await m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>())?.n ?? 0);
  const filasVuelta = async (m: Mundo) =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COUNT(*) AS n FROM tareas_programadas WHERE tarea = 'reloj'",
        ).first<{ n: number }>()
      )?.n ?? 0,
    );

  it('60 vueltas ociosas seguidas del reloj real escriben como mucho 61 filas (60 de la marca + 1 latido) más la marca de turno de cada tarea periódica, y ninguna fila nueva de detalle', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const env = { ...(m.extra as object), ENTORNO_RELOJ: 'produccion' } as never;
    minutoRealQuieto();
    // La primera vuelta puede dejar el estado inicial (la primera conciliación, la del día).
    // C-RELOJ-HORA-PICO: en hora pico cada tarea que puede esperar tiene su minuto entre cinco; el
    // estado inicial lo dejan las diez vueltas anteriores (dos turnos de cada una: lo que deja una lo
    // limpia otra en su minuto).
    for (const v of ['50', '51', '52', '53', '54', '55', '56', '57', '58', '59'])
      await correrRelojUnaVez(env, m.DB, `2026-11-13T11:${v}`, 'externo');
    const antes = await totalCambios(m);
    const filasAntes = await filasVuelta(m);
    for (let i = 0; i < 60; i++) {
      const r = await correrRelojUnaVez(
        env,
        m.DB,
        `2026-11-13T12:${String(i).padStart(2, '0')}`,
        'externo',
      );
      expect('yaHecho' in r, `vuelta ${i}`).toBe(false);
    }
    const escritas = (await totalCambios(m)) - antes;
    // Antes del arreglo: 2 por vuelta en tareas_programadas (INSERT + UPDATE) = 120, más índices.
    // C-RELOJ-HORARIAS: más la marca de cada tarea periódica en su turno (una por turno): las de
    // cada hora una vez y las de media hora dos veces en esta hora.
    const periodicas =
      TAREAS_RELOJ.filter((t) => t.cada === 'hora').length +
      2 * TAREAS_RELOJ.filter((t) => t.cada === 'media_hora').length +
      // C-RELOJ-FONDO: y la marca de la hora de cada trabajo de fondo (una por hora).
      TAREAS_RELOJ.filter((t) => !t.cada && t.fondo).length;
    // C-RELOJ-HORA-PICO: «esperas_pedidas» (horaria) borra a las 12:00 las dos esperas que la
    // reparación de Valencia y Maracay dejó en su minuto de la vuelta previa (con cada minuto, las
    // dejaba en la primera vuelta y caían antes). Son dos filas del mundo de prueba, una vez.
    const esperasDeLaPrueba = 2;
    // C-GASTOS-CONECTADOS: una vez por hora guarda lo leído de los proveedores: su fila de config y la de
    // esa vuelta, que por haber escrito queda en el registro.
    const lecturaDeGastos = 2;
    expect(escritas, `escribió ${escritas} filas en 60 vueltas`).toBeLessThanOrEqual(
      61 + periodicas + esperasDeLaPrueba + lecturaDeGastos,
    );
    expect((await filasVuelta(m)) - filasAntes).toBe(2); // el latido de las 12 y la vuelta que guardó los gastos
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM reloj_tareas').first<{ n: number }>();
    expect(n?.n).toBe(0);
  });

  it('una vuelta con trabajo o con una falla sí deja su fila de detalle', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    await m.DB.exec('CREATE TABLE zz_trabajo (i INTEGER)');
    const escribe: TareaReloj = {
      nombre: 'escribe',
      critica: false,
      correr: async (_e, db) => db.prepare('INSERT INTO zz_trabajo (i) VALUES (1)').run(),
    };
    await vueltaReal(m, '2026-11-13T12:00', [contadora('nada', new Map())]); // latido
    await vueltaReal(m, '2026-11-13T12:01', [contadora('nada', new Map())]); // ociosa: sin fila
    await vueltaReal(m, '2026-11-13T12:02', [escribe]); // escribió: fila
    await vueltaReal(m, '2026-11-13T12:03', [fallona('manager')]); // falló: fila
    const { results } = await m.DB.prepare(
      "SELECT clave FROM tareas_programadas WHERE tarea = 'reloj' ORDER BY clave",
    ).all<{ clave: string }>();
    expect(results.map((r) => r.clave)).toEqual([
      'reloj:2026-11-13T12:00',
      'reloj:2026-11-13T12:02',
      'reloj:2026-11-13T12:03',
    ]);
  });

  it('C-RELOJ-UNA-VEZ con la marca: el mismo minuto corre una vez aunque lleguen en otro orden', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    const t = [contadora('t', cuenta)];
    await vueltaReal(m, '2026-11-13T12:04', t);
    await vueltaReal(m, '2026-11-13T12:03', t); // la lenta del minuto anterior llegó después
    expect('yaHecho' in (await vueltaReal(m, '2026-11-13T12:03', t))).toBe(true);
    expect('yaHecho' in (await vueltaReal(m, '2026-11-13T12:04', t))).toBe(true);
    expect(cuenta.get('t')).toBe(2);
    // Una ventana que no es de minuto nunca entra en la marca del reloj de verdad.
    await expect(vueltaReal(m, 'diag-abc', t)).rejects.toThrow(/ventana inválida/);
  });

  it('las limpiezas de cada hora corren solo en la primera vuelta de cada hora', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    const horaria: TareaReloj = { ...contadora('horaria', cuenta), cada: 'hora' };
    for (const v of ['12:58', '12:59', '13:00', '13:01', '13:30', '14:05'])
      await vueltaReal(m, `2026-11-13T${v}`, [horaria]);
    expect(cuenta.get('horaria')).toBe(3); // 12:58, 13:00 y 14:05
    const reales = TAREAS_RELOJ.filter((x) => x.cada === 'hora').map((x) => x.nombre);
    expect(reales).toEqual(expect.arrayContaining(['sesiones_vencidas', 'fotos']));
    for (const x of TAREAS_RELOJ.filter((y) => y.cada === 'hora'))
      expect(x.escriturasEsperadas, x.nombre).toBeGreaterThan(0);
  });

  describe('el canario lee la marca fija', () => {
    // La marca y lo esperado se calculan en momentos distintos: con el minuto real cambiando en medio
    // no coincidían (C-TASA-PRUEBA-ESTABLE).
    beforeEach(() => {
      const ahora = Date.now();
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(ahora);
    });
    const minuto = (hace: number) =>
      new Date(Date.now() - hace * 60_000).toISOString().slice(0, 16);
    const marcar = (m: Mundo, haceMin: number[], origen = 'e') =>
      m.DB.prepare("INSERT INTO config (clave, valor) VALUES ('reloj_marca', ?)")
        .bind(haceMin.map((h) => `${minuto(h)}${origen}`).join(' '))
        .run();
    const fallo = async (m: Mundo, haceMin: number, critica: boolean) => {
      const clave = `reloj:${minuto(haceMin)}`;
      await m.DB.prepare(
        "INSERT INTO tareas_programadas (clave, tarea, empezada_en, terminada_en, resultado) VALUES (?, 'reloj', datetime('now', ?), datetime('now', ?), 'origen:externo parcial')",
      )
        .bind(clave, `-${haceMin} minutes`, `-${haceMin} minutes`)
        .run();
      await m.DB.prepare(
        "INSERT INTO reloj_tareas (clave, tarea, critica, ok) VALUES (?, 'manager', ?, 0)",
      )
        .bind(clave, critica ? 1 : 0)
        .run();
    };

    it('Worker andando: verde; caído hace 6 minutos: rojo (C-RELOJ-CANARIO-MINUTOS)', async () => {
      const m = mundo();
      await marcar(m, [1, 2, 3, 4, 5, 6]);
      expect(await saludReloj({} as never, m.DB)).toBe('ok');
      const n = mundo();
      await marcar(n, [6, 7, 8, 9, 10, 11]);
      expect(await saludReloj({} as never, n.DB)).toBe('error');
    });

    it('solo GitHub (vueltas separadas por horas): 6 h atrasado y 24 h error, como siempre', async () => {
      const m = mundo();
      await marcar(m, [60, 300, 600], 'g');
      expect(await saludReloj({} as never, m.DB)).toBe('ok');
      const n = mundo();
      await marcar(n, [7 * 60, 12 * 60], 'g');
      expect(await saludReloj({} as never, n.DB)).toBe('atrasado');
      const o = mundo();
      await marcar(o, [25 * 60, 30 * 60], 'g');
      expect(await saludReloj({} as never, o.DB)).toBe('error');
    });

    it('una crítica fallida en la última vuelta: rojo; una no crítica suelta: verde; tres en 15 minutos: rojo', async () => {
      const m = mundo();
      await marcar(m, [1, 2, 3, 4, 5, 6]);
      await fallo(m, 1, true);
      expect(await saludReloj({} as never, m.DB)).toBe('error');
      const n = mundo();
      await marcar(n, [1, 2, 3, 4, 5, 6]);
      await fallo(n, 1, false);
      expect(await saludReloj({} as never, n.DB)).toBe('ok'); // la anterior (hace 2) fue buena
      const o = mundo();
      await marcar(o, [1, 2, 3, 4, 5, 6]);
      for (const h of [2, 3, 4]) await fallo(o, h, false);
      expect(await saludReloj({} as never, o.DB)).toBe('error');
    });

    it('el canario del tiempo real usa la hora de la marca', async () => {
      const { ultimaVueltaReloj } = await import('./reloj');
      const m = mundo();
      await marcar(m, [2, 3]);
      expect(await ultimaVueltaReloj(m.DB)).toBe(`${minuto(2).replace('T', ' ')}:00`);
    });
  });
});

describe('C-RELOJ-HORARIAS · las tareas de cada hora no se pierden si una vuelta se corta', () => {
  it('la vuelta de la hora se cortó (minuto tomado, sin terminar): la siguiente corre las horarias', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    const horaria: TareaReloj = { ...contadora('horaria', cuenta), cada: 'hora' };
    const media: TareaReloj = { ...contadora('media', cuenta), cada: 'media_hora' };
    await vueltaReal(m, '2026-12-12T02:59', [horaria, media]);
    expect(cuenta.get('horaria')).toBe(1);
    // 03:00: el reloj de Cloudflare toma el minuto y lo corta a los 25 s (el servidor muere ahí).
    expect(await tomarMinuto(m.DB, 'reloj', '2026-12-12T03:00', 'externo')).not.toBeNull();
    // 03:01: la siguiente vuelta ya no es «la primera de la hora», pero las horarias siguen pendientes.
    await vueltaReal(m, '2026-12-12T03:01', [horaria, media]);
    expect(cuenta.get('horaria')).toBe(2);
    expect(cuenta.get('media')).toBe(2);
    // Una sola vez por turno.
    await vueltaReal(m, '2026-12-12T03:02', [horaria, media]);
    expect(cuenta.get('horaria')).toBe(2);
    await vueltaReal(m, '2026-12-12T03:31', [horaria, media]);
    expect(cuenta.get('horaria')).toBe(2);
    expect(cuenta.get('media')).toBe(3);
  });

  it('con poco tiempo, las horarias que no caben pasan a la vuelta siguiente; las de cada minuto corren siempre', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    let reloj = Date.parse('2026-12-12T03:00:05Z');
    vi.spyOn(Date, 'now').mockImplementation(() => reloj);
    const lenta: TareaReloj = {
      nombre: 'lenta',
      critica: false,
      cada: 'hora',
      correr: async () => {
        reloj += 13_000; // más que el tiempo de la vuelta para empezar periódicas
        cuenta.set('lenta', (cuenta.get('lenta') ?? 0) + 1);
      },
    };
    const otra: TareaReloj = { ...contadora('otra', cuenta), cada: 'hora' };
    const minuto = contadora('minuto', cuenta);
    await vueltaReal(m, '2026-12-12T03:00', [minuto, lenta, otra]);
    expect([cuenta.get('minuto'), cuenta.get('lenta'), cuenta.get('otra')]).toEqual([
      1,
      1,
      undefined,
    ]);
    await vueltaReal(m, '2026-12-12T03:01', [minuto, lenta, otra]);
    expect([cuenta.get('minuto'), cuenta.get('lenta'), cuenta.get('otra')]).toEqual([2, 1, 1]);
    vi.restoreAllMocks();
  });

  it('C-RELOJ-SIEMBRA: la primera vuelta tras publicar no deja el canario en rojo por las que aún no tuvieron turno', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    let reloj = Date.parse('2026-12-12T03:00:05Z');
    vi.spyOn(Date, 'now').mockImplementation(() => reloj);
    const lenta: TareaReloj = {
      nombre: 'lenta',
      critica: false,
      cada: 'hora',
      correr: async () => {
        reloj += 13_000;
      },
    };
    const otra: TareaReloj = { ...contadora('otra', cuenta), cada: 'hora' };
    const media: TareaReloj = { ...contadora('media', cuenta), cada: 'media_hora' };
    const lista = [lenta, otra, media];
    await vueltaReal(m, '2026-12-12T03:00', lista);
    // Corrieron la de media hora y la lenta; la otra espera su vuelta, pero ya nació con el turno anterior.
    expect(cuenta.get('otra')).toBeUndefined();
    const marcas = await leerMarcasPeriodicas(m.DB);
    expect(marcas).toEqual({
      lenta: '2026-12-12T03',
      otra: '2026-12-12T02',
      media: '2026-12-12T03a',
    });
    const canario = lista.map((t) => ({ nombre: t.nombre, cada: t.cada as 'hora' | 'media_hora' }));
    expect(await saludRelojHorarias(m.DB, canario, new Date('2026-12-12T03:00:40Z'))).toBe('ok');
    // Les sigue tocando en este turno, y la marca que ya existía no se pisa.
    await vueltaReal(m, '2026-12-12T03:01', lista);
    expect([cuenta.get('otra'), cuenta.get('media')]).toEqual([1, 1]);
    expect((await leerMarcasPeriodicas(m.DB)).lenta).toBe('2026-12-12T03');
    // Si de verdad nunca le llega el turno, el canario lo dice al pasar el turno siguiente.
    expect(
      await saludRelojHorarias(
        m.DB,
        [...canario, { nombre: 'nunca', cada: 'hora' }],
        new Date('2026-12-12T03:10:00Z'),
      ),
    ).toBe('error');
    vi.restoreAllMocks();
  });

  it('C-RELOJ-MEDIA-PRIMERO: con poco tiempo corren antes las de media hora y la más atrasada', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const orden: string[] = [];
    let reloj = Date.parse('2026-12-12T20:00:05Z');
    vi.spyOn(Date, 'now').mockImplementation(() => reloj);
    const pesada = (nombre: string, cada: 'hora' | 'media_hora'): TareaReloj => ({
      nombre,
      critica: false,
      cada,
      correr: async () => {
        reloj += 7_000; // caben dos por vuelta
        orden.push(nombre);
      },
    });
    const lista = [
      pesada('h1', 'hora'),
      pesada('h2', 'hora'),
      pesada('m1', 'media_hora'),
      pesada('m2', 'media_hora'),
    ];
    await m.DB.prepare("INSERT INTO config (clave, valor) VALUES ('reloj_periodicas', ?)")
      .bind(
        JSON.stringify({
          h1: '2026-12-12T19',
          h2: '2026-12-12T18',
          m1: '2026-12-12T19b',
          m2: '2026-12-12T19a',
        }),
      )
      .run();
    await vueltaReal(m, '2026-12-12T20:00', lista);
    expect(orden).toEqual(['m2', 'm1']);
    reloj = Date.parse('2026-12-12T20:01:05Z');
    await vueltaReal(m, '2026-12-12T20:01', lista);
    expect(orden).toEqual(['m2', 'm1', 'h2', 'h1']);
    vi.restoreAllMocks();
  });

  it('C-RELOJ-FONDO: el trabajo de fondo lento nunca deja sin turno a las periódicas (13 dic 2026)', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    let reloj = Date.parse('2026-12-13T08:02:05Z');
    vi.spyOn(Date, 'now').mockImplementation(() => reloj);
    // Como la relectura de fotos del tren 17: cada vez que corre se come más que la vuelta entera.
    const relectura: TareaReloj = {
      nombre: 'relectura',
      critica: false,
      fondo: true,
      correr: async () => {
        reloj += 15_000;
        cuenta.set('relectura', (cuenta.get('relectura') ?? 0) + 1);
      },
    };
    const minuto = contadora('minuto', cuenta);
    const horarias = Array.from({ length: 6 }, (_, i): TareaReloj => ({
      ...contadora(`h${i}`, cuenta),
      cada: 'hora',
    }));
    const media: TareaReloj = { ...contadora('media', cuenta), cada: 'media_hora' };
    const lista = [minuto, relectura, ...horarias, media];
    await m.DB.prepare("INSERT INTO config (clave, valor) VALUES ('reloj_periodicas', ?)")
      .bind(
        JSON.stringify({
          ...Object.fromEntries(horarias.map((t) => [t.nombre, '2026-12-13T07'])),
          media: '2026-12-13T07b',
        }),
      )
      .run();
    // La primera vuelta de su turno: corren TODAS las periódicas; la relectura va al final.
    await vueltaReal(m, '2026-12-13T08:02', lista);
    expect(horarias.map((t) => cuenta.get(t.nombre))).toEqual([1, 1, 1, 1, 1, 1]);
    expect([cuenta.get('minuto'), cuenta.get('media'), cuenta.get('relectura')]).toEqual([1, 1, 1]);
    expect(Object.values(await leerMarcasPeriodicas(m.DB))).not.toContain('2026-12-13T07');
    // Las vueltas siguientes la relectura sigue (no hay periódicas pendientes) y las de cada minuto también.
    reloj = Date.parse('2026-12-13T08:03:05Z');
    await vueltaReal(m, '2026-12-13T08:03', lista);
    expect([cuenta.get('minuto'), cuenta.get('relectura')]).toEqual([2, 2]);
    // Lleva su marca de la hora (para el canario) y no la vuelve a escribir en la misma hora.
    expect((await leerMarcasPeriodicas(m.DB)).relectura).toBe('2026-12-13T08');
    vi.restoreAllMocks();
  });

  it('C-RELOJ-FONDO: si una periódica se quedó sin turno en la vuelta, el fondo espera', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    let reloj = Date.parse('2026-12-13T09:00:05Z');
    vi.spyOn(Date, 'now').mockImplementation(() => reloj);
    const lenta: TareaReloj = {
      nombre: 'lenta',
      critica: false,
      cada: 'hora',
      correr: async () => {
        reloj += 13_000;
      },
    };
    const otra: TareaReloj = { ...contadora('otra', cuenta), cada: 'hora' };
    const fondo: TareaReloj = { ...contadora('fondo', cuenta), fondo: true };
    await vueltaReal(m, '2026-12-13T09:00', [fondo, lenta, otra]);
    expect([cuenta.get('otra'), cuenta.get('fondo')]).toEqual([undefined, undefined]);
    // Nace con la hora anterior: el canario no lo da por atrasado mientras espera.
    expect((await leerMarcasPeriodicas(m.DB)).fondo).toBe('2026-12-13T08');
    // Si pasara más de una hora sin turno, el canario se pone en rojo.
    expect(
      await saludRelojHorarias(
        m.DB,
        [{ nombre: 'fondo', cada: 'hora' }],
        new Date('2026-12-13T10:05:00Z'),
      ),
    ).toBe('error');
    reloj = Date.parse('2026-12-13T09:01:05Z');
    await vueltaReal(m, '2026-12-13T09:01', [fondo, lenta, otra]);
    expect([cuenta.get('otra'), cuenta.get('fondo')]).toEqual([1, 1]);
    vi.restoreAllMocks();
  });

  it('C-RELOJ-FONDO-TURNO: con vueltas de más de 8 segundos el fondo igual tiene un turno por hora (13 dic 2026)', async () => {
    // En producción, desde las 18 UTC del 13 dic, las tareas de cada minuto tardaban más de 8 s: la
    // relectura se aplazaba en TODAS las vueltas, no tuvo turno en dos horas y el canario se puso en rojo.
    const m = mundo();
    await m.cuenta('cliente');
    const cuenta = new Map<string, number>();
    let reloj = Date.parse('2026-12-13T18:05:05Z');
    vi.spyOn(Date, 'now').mockImplementation(() => reloj);
    const minutoLento: TareaReloj = {
      nombre: 'minuto_lento',
      critica: false,
      correr: async () => {
        reloj += 9_000;
      },
    };
    const fondo: TareaReloj = { ...contadora('fondo', cuenta), fondo: true };
    await m.DB.prepare("INSERT INTO config (clave, valor) VALUES ('reloj_periodicas', ?)")
      .bind(JSON.stringify({ fondo: '2026-12-13T17' }))
      .run();
    await vueltaReal(m, '2026-12-13T18:05', [minutoLento, fondo]);
    expect(cuenta.get('fondo')).toBe(1);
    expect((await leerMarcasPeriodicas(m.DB)).fondo).toBe('2026-12-13T18');
    // Ya tuvo su turno de la hora: con la vuelta lenta, el resto de la hora vuelve a esperar.
    reloj = Date.parse('2026-12-13T18:06:05Z');
    await vueltaReal(m, '2026-12-13T18:06', [minutoLento, fondo]);
    expect(cuenta.get('fondo')).toBe(1);
    // Pasados los 12 s de las periódicas no empieza nunca (tiene que alcanzar a terminar).
    const muyLento: TareaReloj = { ...minutoLento, correr: async () => void (reloj += 13_000) };
    reloj = Date.parse('2026-12-13T19:01:05Z');
    await vueltaReal(m, '2026-12-13T19:01', [muyLento, fondo]);
    expect(cuenta.get('fondo')).toBe(1);
    vi.restoreAllMocks();
  });

  it('C-ESTADO-MEDICION-10-MIN: el reloj le da turno cada vuelta aunque la vuelta pase de 8 s (no una vez por hora)', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    let reloj = Date.parse('2026-12-16T10:05:05Z');
    vi.spyOn(Date, 'now').mockImplementation(() => reloj);
    const lento: TareaReloj = {
      nombre: 'minuto_lento',
      critica: false,
      correr: async () => {
        reloj += 9_000;
      },
    };
    let corridas = 0;
    const medicion: TareaReloj = {
      nombre: 'medicion',
      critica: false,
      fondo: true,
      turnoPropio: true,
      correr: async () => {
        corridas++;
      },
    };
    await m.DB.prepare("INSERT INTO config (clave, valor) VALUES ('reloj_periodicas', ?)")
      .bind(JSON.stringify({ medicion: '2026-12-16T10' }))
      .run();
    // Ya tuvo su turno de la hora y la vuelta tarda 9 s: un fondo común espera a las 11.
    for (const minuto of ['10:06', '10:07']) {
      reloj = Date.parse(`2026-12-16T${minuto}:05Z`);
      await vueltaReal(m, `2026-12-16T${minuto}`, [lento, medicion]);
    }
    expect(corridas).toBe(2);
    vi.restoreAllMocks();
  });

  it('C-RELOJ-PESADAS: la vuelta anota primero las tareas lentas o que leen mucho (14 dic 2026)', async () => {
    const { correrReloj, pesadasDeLaVuelta } = await import('./rutas/operacion');
    expect(
      pesadasDeLaVuelta(
        [
          { nombre: 'rapida', ms: 40 },
          { nombre: 'lenta', ms: 15_000 },
          { nombre: 'golosa', ms: 300 },
        ],
        new Map([
          ['rapida', 12],
          ['golosa', 311_598],
        ]),
      ),
    ).toEqual({ lenta: [15_000, 0], golosa: [300, 311_598] });
    const m = mundo();
    await m.cuenta('cliente');
    let reloj = Date.parse('2026-12-14T06:09:05Z');
    vi.spyOn(Date, 'now').mockImplementation(() => reloj);
    const lenta: TareaReloj = {
      nombre: 'lenta',
      critica: false,
      correr: async () => {
        reloj += 15_000;
      },
    };
    const { resumen } = await correrReloj({} as never, m.DB, [
      lenta,
      contadora('rapida', new Map()),
    ]);
    expect(resumen.pesadas).toEqual({ lenta: [15_000, 0] });
    // Primero en el JSON: la fila se corta a 2.000 caracteres y esto no se puede perder.
    expect(Object.keys(resumen)[0]).toBe('pesadas');
    vi.restoreAllMocks();
  });

  it('C-RELOJ-FONDO candado: la lista de tareas de CADA MINUTO es cerrada (una nueva se decide a conciencia)', async () => {
    const { TAREAS_RELOJ } = await import('./rutas/operacion');
    // Una tarea nueva de cada minuto corre ANTES de las periódicas: si tarda (IA, internet, muchas
    // filas) les come el turno. Si es lenta y sin apuro, va con «fondo: true»; si es de cada hora,
    // con «cada». Solo si es rápida y de verdad urgente se agrega aquí.
    expect(TAREAS_RELOJ.filter((t) => !t.cada && !t.fondo).map((t) => t.nombre)).toEqual([
      'ofertas',
      'operaciones',
      'pago_movil_tercero',
      'reparacion_ciudad_miami',
      'regalo_todas',
      'regalos_campana',
      'zonas_activar',
      'valencia_maracay_al_dia',
      'datos_documento',
      'codigos_respaldo',
      'codigos_cola',
      'verificar_celular',
      'dinamica',
      // C-MEDIDOR-BASES: un lote por base, todo por índice (las cuentas van aparte, de fondo, por hora).
      // Tiene que medir justo cuando la base está ocupada: en el fondo se aplazaría en ese momento.
      'medidor_bases',
      // C-AVISOS-GENERALES: sin aviso vivo es una lectura; un aviso programado sale a su hora.
      'avisos_generales',
      'recibos_avisos',
      'desconectar_sin_ubicacion',
      // C-DESPERTAR-SIN-SENAL: una lectura por índice que casi siempre vuelve vacía; solo llama a
      // Expo (con tope de 10 s) si hay conductores callados. Sus ventanas son de un minuto: en el
      // fondo se aplazaría y el teléfono no se despertaría a tiempo.
      'despertar_sin_senal',
      'metas_bono',
      'llamado_conectarse',
      // C-AGENTE-OFERTA: sin viajes buscando es UNA lectura por índice; sus ventanas son de 45 y 90
      // segundos: en el fondo se aplazaría y el aviso a los desconectados llegaría tarde.
      'agente_oferta',
      'avisame_conductor',
      'manager',
      'panico',
      'pagos_comida',
      'rewards_sombra',
      'platos_vuelven',
      'liquidaciones',
      'cobros_viaje',
      'sin_repartidor',
      'conciliacion',
      'retiros',
      'conciliacion_retiros',
      'conciliacion_directa',
      'pausa_sin_senal',
      'viajes_programados',
      'viajes_fijos',
      'regalos_divoox',
      'saldo_clientes',
      'flex_ofertas',
      'flex_ofertas_por_vencer',
      'flex_integraciones',
      'flex_limpieza',
      'fin_conciliacion',
      'fin_recarga_automatica',
      'fin_alertas_saldo',
    ]);
    expect(TAREAS_RELOJ.find((t) => t.nombre === 'relectura_atrasadas')?.fondo).toBe(true);
  });

  it('el canario: rojo si una horaria lleva más de un turno sin correr', async () => {
    const m = mundo();
    const tareas = [{ nombre: 'horaria', cada: 'hora' as const }];
    const ahora = new Date('2026-12-12T03:20:00Z');
    expect(await saludRelojHorarias(m.DB, tareas, ahora)).toBe('pendiente');
    const poner = (valor: string) =>
      m.DB.prepare(
        "INSERT INTO config (clave, valor) VALUES ('reloj_periodicas', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor",
      )
        .bind(JSON.stringify({ horaria: valor }))
        .run();
    await poner('2026-12-12T03');
    expect(await saludRelojHorarias(m.DB, tareas, ahora)).toBe('ok');
    await poner('2026-12-12T02');
    expect(await saludRelojHorarias(m.DB, tareas, ahora)).toBe('ok');
    await poner('2026-12-12T01');
    expect(await saludRelojHorarias(m.DB, tareas, ahora)).toBe('error');
  });

  // C-SEMAFORO-TAREA-NUEVA (17 dic 2026): la publicación del tren a57971b quedó marcada como fallida
  // aunque estaba sana. La copia de la base nació en esa versión, no tenía marca a las 00:57 (la primera
  // vuelta en la versión nueva llegó después) y el semáforo la leyó como «error».
  it('C-SEMAFORO-TAREA-NUEVA: una tarea nueva sin marca es «pendiente» en los primeros minutos de la versión, no «error»', async () => {
    const m = mundo();
    const tareas = [
      { nombre: 'vieja', cada: 'hora' as const },
      { nombre: 'copia_base', cada: 'hora' as const },
    ];
    const ahora = new Date('2026-12-17T00:57:00Z');
    await m.DB.prepare(
      "INSERT INTO config (clave, valor) VALUES ('reloj_periodicas', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor",
    )
      .bind(JSON.stringify({ vieja: '2026-12-17T00' }))
      .run();
    // C-SEMAFORO-TAREA-NUEVA (21 dic 2026): la edad cuenta desde la primera petición de la instancia,
    // no desde que se cargó el código (en los Workers la hora del arranque vale 0 o queda congelada,
    // y con eso toda instancia parecía vieja: la tarea nueva salía en rojo al publicar).
    olvidarArranqueInstancia();
    const primera = ahora.getTime();
    expect(edadInstanciaMs(primera)).toBe(0);
    expect(edadInstanciaMs(primera + 4 * 60_000)).toBe(4 * 60_000);
    expect(
      await saludRelojHorarias(m.DB, tareas, ahora, edadInstanciaMs(primera + 4 * 60_000)),
    ).toBe('pendiente');
    // Instancia de la versión recién publicada (4 minutos): la tarea nueva espera su primera vuelta.
    expect(await saludRelojHorarias(m.DB, tareas, ahora, 4 * 60_000)).toBe('pendiente');
    // Pasados los primeros minutos, una tarea que nunca corrió vuelve a ser «error».
    expect(await saludRelojHorarias(m.DB, tareas, ahora, MS_TAREA_NUEVA + 1)).toBe('error');
    // Sin la edad (la regla de antes), también «error»: no se esconde nada por defecto.
    expect(await saludRelojHorarias(m.DB, tareas, ahora)).toBe('error');
    // Una tarea CON marca vieja es «error» aunque la instancia sea nueva: eso no es «nueva».
    await m.DB.prepare("UPDATE config SET valor = ? WHERE clave = 'reloj_periodicas'")
      .bind(JSON.stringify({ vieja: '2026-12-16T20', copia_base: '2026-12-17T00' }))
      .run();
    expect(await saludRelojHorarias(m.DB, tareas, ahora, 60_000)).toBe('error');
    // Con su marca al día, todo en verde.
    await m.DB.prepare("UPDATE config SET valor = ? WHERE clave = 'reloj_periodicas'")
      .bind(JSON.stringify({ vieja: '2026-12-17T00', copia_base: '2026-12-17T00' }))
      .run();
    expect(await saludRelojHorarias(m.DB, tareas, ahora, 60_000)).toBe('ok');
  });
});
