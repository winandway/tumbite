import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './app';
import {
  almacenDeCopias,
  anotarErrorCopia,
  CLAVE_COPIA,
  CLAVE_VUELTA,
  HORAS_MAXIMAS_ENTRE_COPIAS,
  avanzarCopia,
  copiaDelReloj,
  copiaPendiente,
  estadoCopia,
  ultimaCopiaCompleta,
} from './copiaBase';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { crearAlmacenPruebas } from './pruebas/r2';
import { esHoraPico } from './reloj';
import { restaurarDesdeRespaldo } from './respaldo';
import { TAREAS_RELOJ } from './rutas/operacion';

/**
 * C-COPIA-A-SU-HORA (16 dic 2026, fase cero F0-9) — todos los países · servidor.
 * La copia de la base a las 08:00 UTC en punto, por partes, con su marca de copia completa; la salud
 * en rojo con una copia de más de 25 horas.
 */
/**
 * La hora pico con que corre cada prueba (C-RELOJ-HORA-PICO). Si una prueba no la fija, es la del reloj
 * tal cual. Las de la copia «a su hora» fijan la suya: la ventana del reloj se mueve (el 16 dic pasó a
 * todo el día por la emergencia de la base, hasta medir la app nueva de Driver) y la copia tiene que
 * portarse bien con cualquiera.
 */
const pico = vi.hoisted(() => ({
  ventanas: null as null | readonly (readonly [number, number])[],
}));
vi.mock('./reloj', async (original) => {
  const reloj = await original<typeof import('./reloj')>();
  return {
    ...reloj,
    esHoraPico: (minuto: string) => {
      if (!pico.ventanas) return reloj.esHoraPico(minuto);
      const h = Number(minuto.slice(11, 13));
      return pico.ventanas.some(([a, b]) => (h >= a && h < b) || (h + 24 >= a && h + 24 < b));
    },
  };
});
afterEach(() => {
  pico.ventanas = null;
});
/** La hora pico de siempre (11:00–18:00 y 21:00–01:00 UTC): las 08:00 quedan fuera. */
const PICO_DE_SIEMPRE = [
  [11, 18],
  [21, 25],
] as const;
/** La de la emergencia del 16 dic: todo el día. */
const PICO_TODO_EL_DIA = [[0, 24]] as const;

const SEC = 'secreto-del-reloj-de-prueba-123456';
const HORA = 3_600_000;
const en = (iso: string) => () => new Date(iso);
/** La hora de las pruebas que no miden la hora: lejos de la copia de las 08:00 UTC. */
const HORA_FIJA_PRUEBA = '2026-12-17T15:00:00Z';

type Salud = { piezas: { respaldo: string }; ok: boolean; ultimoRespaldo: string | null };
const salud = async (DB: D1Database, BUCKET: R2Bucket) =>
  (await (await app.request('/datos/salud', {}, { DB, BUCKET })).json()) as Salud;

/** Una copia completa de mentira (solo su marca y una tabla), terminada `horas` antes de `desde`. */
async function copiaHecha(almacen: R2Bucket, horas: number, desde = Date.now()) {
  const terminada = new Date(desde - horas * HORA);
  const dia = terminada.toISOString().slice(0, 10);
  await almacen.put(`respaldos/${dia}/usuarios.json`, '[]');
  await almacen.put(
    `respaldos/${dia}/_copia.json`,
    JSON.stringify({
      estado: 'completa',
      empezada: new Date(terminada.getTime() - 60_000).toISOString(),
      terminada: terminada.toISOString(),
      tablas: 1,
      filas: 0,
      origen: 'reloj',
    }),
  );
  return dia;
}

const escrituras = async (DB: D1Database) =>
  Number((await DB.prepare('SELECT total_changes() AS n').first<{ n: number }>())?.n ?? 0);

describe('la salud mira la última copia COMPLETA por horas, no por día (F0-9)', () => {
  it('una copia de 26 horas pone la pieza en rojo; una de 24, en verde', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await copiaHecha(r2.bucket, 26);
    const roja = await salud(m.DB, r2.bucket);
    expect(roja.piezas.respaldo).toBe('error');
    // Pieza de operación: avisa al equipo, pero el sitio no se cae por una copia atrasada.
    expect(roja.ok).toBe(true);
    await copiaHecha(r2.bucket, 24);
    expect((await salud(m.DB, r2.bucket)).piezas.respaldo).toBe('ok');
  });

  it('hoy una copia de casi dos días salía en verde (contaba «de ayer»); ahora sale en rojo', () => {
    // Terminó el 15 a las 00:05 y se mira el 16 a las 23:50: casi 48 horas.
    const ultima = { terminada: '2026-12-15T00:05:00.000Z' };
    expect(estadoCopia(ultima, new Date('2026-12-16T23:50:00Z'))).toBe('error');
    expect(estadoCopia(ultima, new Date('2026-12-15T23:50:00Z'))).toBe('ok');
    expect(HORAS_MAXIMAS_ENTRE_COPIAS).toBe(25);
    // Sin ninguna copia en el almacén (un sitio nuevo): ámbar, como siempre.
    expect(estadoCopia(null)).toBe('atrasado');
  });

  it('una copia en curso o cortada no cuenta: la salud mira la anterior completa', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await copiaHecha(r2.bucket, 30);
    const hoy = new Date().toISOString().slice(0, 10);
    await r2.bucket.put(`respaldos/${hoy}/usuarios.json`, '[]');
    await r2.bucket.put(
      `respaldos/${hoy}/_copia.json`,
      JSON.stringify({ estado: 'en_curso', empezada: new Date().toISOString() }),
    );
    expect((await ultimaCopiaCompleta(r2.bucket))?.dia).not.toBe(hoy);
    expect((await salud(m.DB, r2.bucket)).piezas.respaldo).toBe('error');
  });

  it('una carpeta de antes (sin marca) cuenta con la hora de sus archivos, nunca después de su día', async () => {
    const r2 = crearAlmacenPruebas();
    await r2.bucket.put('respaldos/2020-01-01/usuarios.json', '[]');
    const vieja = await ultimaCopiaCompleta(r2.bucket);
    expect(vieja?.terminada).toBe('2020-01-01T23:59:59.999Z');
    expect(estadoCopia(vieja)).toBe('error');
  });
});

describe('a su hora: 08:00 UTC en punto (F0-9)', () => {
  it('hace falta una copia si ninguna completa empezó desde las 08:00 UTC que ya pasaron', () => {
    const ayer = { empezada: '2026-12-16T08:00:20.000Z' };
    expect(copiaPendiente(ayer, new Date('2026-12-17T07:59:59Z'))).toBe(false);
    expect(copiaPendiente(ayer, new Date('2026-12-17T08:00:00Z'))).toBe(true);
    // La de antes de las 08:00 de hoy (la de GitHub de la madrugada) no quita la de las 08:00.
    expect(
      copiaPendiente({ empezada: '2026-12-17T03:10:00Z' }, new Date('2026-12-17T08:00:00Z')),
    ).toBe(true);
    expect(copiaPendiente(null, new Date())).toBe(true);
  });

  it('el reloj la empieza a las 08:00, la sigue por partes vuelta a vuelta y deja la marca «completa»', async () => {
    pico.ventanas = PICO_DE_SIEMPRE;
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await m.cuenta('cliente', 'Ana Copia');
    await r2.bucket.put('respaldos/2026-12-16/usuarios.json', '[]'); // la copia de ayer
    const env = { BUCKET: r2.bucket, ENTORNO_RELOJ: 'produccion' } as Env;
    const chico = { tablasPorTanda: 40, presupuesto: { ms: 60_000, filas: 1 } };

    // 07:59: la de ayer sirve; una lectura y cero escrituras.
    const antes = await escrituras(m.DB);
    expect(await copiaDelReloj(env, m.DB, { ...chico, ahora: en('2026-12-17T07:59:00Z') })).toEqual(
      {
        saltada: 'hecha',
      },
    );
    expect(await escrituras(m.DB)).toBe(antes);

    // 08:00: empieza y avanza un paso por vuelta (presupuesto de una fila) hasta terminar.
    const vueltas: unknown[] = [];
    for (let i = 0; i < 40; i++) {
      const r = await copiaDelReloj(env, m.DB, { ...chico, ahora: en('2026-12-17T08:00:30Z') });
      vueltas.push(r);
      if ('terminada' in r) break;
    }
    expect(vueltas.length).toBeGreaterThan(3);
    expect(vueltas.at(-1)).toMatchObject({ terminada: { dia: '2026-12-17', origen: 'reloj' } });
    const marca = JSON.parse(
      new TextDecoder().decode(r2.datos.get('respaldos/2026-12-17/_copia.json')?.bytes),
    ) as { estado: string; empezada: string; terminada: string; tablas: number };
    expect(marca).toMatchObject({ estado: 'completa', empezada: '2026-12-17T08:00:30.000Z' });
    expect(marca.tablas).toBeGreaterThan(10);
    expect([...r2.datos.keys()]).toContain('respaldos/2026-12-17/usuarios.json');
    expect([...r2.datos.keys()]).not.toContain('respaldos/2026-12-17/sesiones.json');

    // Hecha la de hoy, el resto del día no vuelve a copiar.
    expect(await copiaDelReloj(env, m.DB, { ahora: en('2026-12-17T15:00:00Z') })).toEqual({
      saltada: 'hecha',
    });
  });

  it('atrasada, el reloj no la empieza en hora pico de Venezuela; GitHub sí, como antes', async () => {
    pico.ventanas = PICO_DE_SIEMPRE;
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await r2.bucket.put('respaldos/2026-12-16/usuarios.json', '[]'); // la de ayer
    const antes = await escrituras(m.DB);
    // 12:00 UTC = hora pico (C-RELOJ-HORA-PICO): una lectura, cero escrituras, nada en el almacén.
    expect(
      await copiaDelReloj({ BUCKET: r2.bucket, ENTORNO_RELOJ: 'produccion' } as Env, m.DB, {
        ahora: en('2026-12-17T12:00:00Z'),
      }),
    ).toEqual({ saltada: 'hora_pico' });
    expect(await escrituras(m.DB)).toBe(antes);
    expect([...r2.datos.keys()].some((k) => k.startsWith('respaldos/2026-12-17/'))).toBe(false);
    // Al terminar la primera ventana de hora pico (las 18:00 UTC) ya no lo es: la empieza.
    const finPico = '2026-12-17T18:00:00Z';
    expect(esHoraPico(finPico)).toBe(false);
    const r = await copiaDelReloj({ BUCKET: r2.bucket, ENTORNO_RELOJ: 'produccion' } as Env, m.DB, {
      ahora: en(finPico),
      presupuesto: { ms: 60_000, filas: Number.POSITIVE_INFINITY },
    });
    expect(r).toMatchObject({ terminada: { dia: '2026-12-17', origen: 'reloj' } });
    // GitHub (si hace falta) no mira la hora pico: es el respaldo de siempre (otro sitio, otra base).
    const r3 = crearAlmacenPruebas();
    const m3 = mundo({ BUCKET: r3.bucket });
    await r3.bucket.put('respaldos/2026-12-16/usuarios.json', '[]');
    expect(
      await avanzarCopia(
        m3.DB,
        r3.bucket,
        'si_hace_falta',
        { ms: 60_000, filas: Number.POSITIVE_INFINITY },
        { ahora: en('2026-12-17T12:00:00Z') },
      ),
    ).toMatchObject({ terminada: { origen: 'github' } });
  });

  it('con la hora pico de todo el día (emergencia del 16 dic), el reloj no la empieza ni a las 08:00; GitHub sí, como antes', async () => {
    pico.ventanas = PICO_TODO_EL_DIA;
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await r2.bucket.put('respaldos/2026-12-16/usuarios.json', '[]'); // la de ayer
    const env = { BUCKET: r2.bucket, ENTORNO_RELOJ: 'produccion' } as Env;
    const antes = await escrituras(m.DB);
    for (const hora of ['08:00:30', '08:30:00', '15:00:00', '23:59:00'])
      expect(
        await copiaDelReloj(env, m.DB, {
          ahora: en(`2026-12-17T${hora}Z`),
          presupuesto: { ms: 60_000, filas: Number.POSITIVE_INFINITY },
        }),
      ).toEqual({ saltada: 'hora_pico' });
    // Ni una escritura en la base ni un archivo en el almacén: la base saturada no carga la copia.
    expect(await escrituras(m.DB)).toBe(antes);
    expect([...r2.datos.keys()].some((k) => k.startsWith('respaldos/2026-12-17'))).toBe(false);
    // La copia del día no se pierde: la hace GitHub, que no mira la hora pico (es el respaldo de siempre).
    expect(
      await avanzarCopia(
        m.DB,
        r2.bucket,
        'si_hace_falta',
        { ms: 60_000, filas: Number.POSITIVE_INFINITY },
        { ahora: en('2026-12-17T08:00:30Z') },
      ),
    ).toMatchObject({ terminada: { dia: '2026-12-17', origen: 'github' } });
  });

  it('el reloj nunca empieza la primera copia de un almacén vacío (esa la pide GitHub o el equipo)', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    const antes = await escrituras(m.DB);
    expect(
      await copiaDelReloj({ BUCKET: r2.bucket, ENTORNO_RELOJ: 'produccion' } as Env, m.DB),
    ).toEqual({
      saltada: 'sin_primera_copia',
    });
    expect(await escrituras(m.DB)).toBe(antes);
    expect(r2.datos.size).toBe(0);
  });

  it('con el interruptor apagado el reloj no copia: queda GitHub, como antes', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    const admin = await m.cuenta('admin');
    const apagar = await m.llamar(
      'PUT',
      '/datos/admin/copia-base',
      { porReloj: false },
      admin.token,
    );
    expect(apagar.estado).toBe(200);
    expect(apagar.datos).toMatchObject({ porReloj: false, horaUtc: 8, horasMaximas: 25 });
    await r2.bucket.put('respaldos/2026-12-16/usuarios.json', '[]');
    expect(
      await copiaDelReloj({ BUCKET: r2.bucket, ENTORNO_RELOJ: 'produccion' } as Env, m.DB, {
        ahora: en('2026-12-17T08:01:00Z'),
      }),
    ).toEqual({ saltada: 'apagada' });
    const auditoria = await m.DB.prepare(
      "SELECT antes_json, despues_json FROM auditoria_admin WHERE accion = 'copia_base.cambiar'",
    ).first<{ antes_json: string; despues_json: string }>();
    expect(auditoria).toEqual({
      antes_json: JSON.stringify({ porReloj: true }),
      despues_json: JSON.stringify({ porReloj: false }),
    });
    // Solo el equipo administrador.
    const cliente = await m.cuenta('cliente');
    expect(
      (await m.llamar('GET', '/datos/admin/copia-base', undefined, cliente.token)).estado,
    ).toBe(403);
    const ver = await m.llamar('GET', '/datos/admin/copia-base', undefined, admin.token);
    expect(ver.datos).toMatchObject({ porReloj: false, ultima: { dia: '2026-12-16' } });
  });

  it('fuera de producción (vistas previas y sitio de pruebas) el reloj nunca copia', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await r2.bucket.put('respaldos/2026-12-16/usuarios.json', '[]');
    const antes = await escrituras(m.DB);
    for (const entorno of ['pruebas', 'local', null])
      expect(
        await copiaDelReloj({ BUCKET: r2.bucket, ENTORNO_RELOJ: entorno } as unknown as Env, m.DB, {
          ahora: en('2026-12-17T08:00:30Z'),
        }),
      ).toEqual({ saltada: 'fuera_de_produccion' });
    expect(await escrituras(m.DB)).toBe(antes);
    expect(r2.datos.size).toBe(1);
  });

  it('la tarea va en el reloj, de fondo y al final de la lista', () => {
    const t = TAREAS_RELOJ.find((x) => x.nombre === 'copia_base');
    expect(t).toMatchObject({ critica: false, fondo: true, turnoPropio: true });
    expect(TAREAS_RELOJ.at(-1)?.nombre).toBe('copia_base');
  });
});

describe('por partes, con un solo copiador a la vez (F0-9)', () => {
  it('una tabla grande va en partes y la restauración las junta en orden, sin perder ni repetir filas', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket, RELOJ_SECRETO: SEC });
    await m.DB.exec('CREATE TABLE zz_grande (id INTEGER PRIMARY KEY, n TEXT)');
    for (let i = 1; i <= 23; i++)
      await m.DB.prepare('INSERT INTO zz_grande (id, n) VALUES (?, ?)').bind(i, `fila ${i}`).run();
    const r = await avanzarCopia(
      m.DB,
      r2.bucket,
      'nueva',
      { ms: 60_000, filas: Number.POSITIVE_INFINITY },
      { filasTablaChica: 5, filasPorParte: 10 },
    );
    expect('terminada' in r).toBe(true);
    const dia = new Date().toISOString().slice(0, 10);
    const claves = [...r2.datos.keys()].filter((k) => k.includes('/zz_grande'));
    expect(claves.sort()).toEqual([
      `respaldos/${dia}/zz_grande.json`,
      `respaldos/${dia}/zz_grande.p2.json`,
      `respaldos/${dia}/zz_grande.p3.json`,
    ]);
    // Ninguna parte trae la columna con la que se pagina.
    const p1 = JSON.parse(
      new TextDecoder().decode(r2.datos.get(`respaldos/${dia}/zz_grande.json`)?.bytes),
    ) as Record<string, unknown>[];
    expect(Object.keys(p1[0] ?? {})).toEqual(['id', 'n']);

    await m.DB.exec("DELETE FROM zz_grande WHERE id > 3; UPDATE zz_grande SET n = 'cambiada'");
    await restaurarDesdeRespaldo(m.DB, r2.bucket, dia);
    const { results } = await m.DB.prepare('SELECT id, n FROM zz_grande ORDER BY id').all<{
      id: number;
      n: string;
    }>();
    expect(results.map((f) => f.id)).toEqual(Array.from({ length: 23 }, (_, i) => i + 1));
    expect(results.every((f) => f.n === `fila ${f.id}`)).toBe(true);
  });

  it('las partes que sobran de un intento cortado se borran al terminar', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await m.DB.exec('CREATE TABLE zz_grande (id INTEGER PRIMARY KEY)');
    for (let i = 1; i <= 12; i++)
      await m.DB.prepare('INSERT INTO zz_grande (id) VALUES (?)').bind(i).run();
    const dia = new Date().toISOString().slice(0, 10);
    // La copia empieza (vacía la carpeta) y se corta después de copiar las dos partes de zz_grande.
    const o = { filasTablaChica: 5, filasPorParte: 10 };
    const corta = await avanzarCopia(m.DB, r2.bucket, 'nueva', { ms: 60_000, filas: 1 }, o);
    expect('avanza' in corta).toBe(true);
    // Un intento anterior dejó una parte de más (la tabla tenía más filas en ese momento).
    await r2.bucket.put(`respaldos/${dia}/zz_grande.p7.json`, '[{"id":99}]');
    for (let i = 0; i < 60; i++) {
      const r = await avanzarCopia(m.DB, r2.bucket, 'si_hace_falta', { ms: 60_000, filas: 1 }, o);
      if ('terminada' in r) break;
    }
    expect([...r2.datos.keys()]).not.toContain(`respaldos/${dia}/zz_grande.p7.json`);
    expect([...r2.datos.keys()]).toContain(`respaldos/${dia}/zz_grande.p2.json`);
  });

  it('con el turno tomado por otro copiador, no se pisa: «ocupada»', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(
        CLAVE_COPIA,
        JSON.stringify({ dueno: 'otro', hasta: new Date(Date.now() + 60_000).toISOString() }),
      )
      .run();
    expect(
      await avanzarCopia(m.DB, r2.bucket, 'nueva', { ms: 60_000, filas: Number.POSITIVE_INFINITY }),
    ).toEqual({ ocupada: true });
    expect(r2.datos.size).toBe(0);
    // Vencido el turno del otro, se puede.
    await m.DB.prepare('UPDATE config SET valor = ? WHERE clave = ?')
      .bind(
        JSON.stringify({ dueno: 'otro', hasta: new Date(Date.now() - 1).toISOString() }),
        CLAVE_COPIA,
      )
      .run();
    expect(
      'terminada' in
        (await avanzarCopia(m.DB, r2.bucket, 'nueva', {
          ms: 60_000,
          filas: Number.POSITIVE_INFINITY,
        })),
    ).toBe(true);
  });

  it('una base restaurada trae un avance viejo: nunca se sigue sobre una copia completa', async () => {
    // Hora fija (C-COPIA-A-SU-HORA): con la hora real, entre las 08:00 y las 09:01 UTC la copia «de
    // hace una hora» quedaba antes de la de hoy y la prueba salía «hora_pico» en todas las ramas.
    const AHORA = Date.parse(HORA_FIJA_PRUEBA);
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    const dia = await copiaHecha(r2.bucket, 1, AHORA);
    const marcaAntes = r2.datos.get(`respaldos/${dia}/_copia.json`)?.bytes;
    await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(
        CLAVE_COPIA,
        JSON.stringify({
          avance: {
            dia,
            empezada: new Date(AHORA - 2 * HORA).toISOString(),
            origen: 'reloj',
            siguiente: 'usuarios',
            enPartes: false,
            desde: 0,
            parte: 1,
            partes: {},
            tablas: 3,
            filas: 9,
          },
        }),
      )
      .run();
    expect(
      await copiaDelReloj({ BUCKET: r2.bucket, ENTORNO_RELOJ: 'produccion' } as Env, m.DB, {
        ahora: () => new Date(AHORA),
      }),
    ).toEqual({ saltada: 'hecha' });
    expect(r2.datos.get(`respaldos/${dia}/_copia.json`)?.bytes).toEqual(marcaAntes);
    const estado = await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_COPIA)
      .first<{ valor: string }>();
    expect(JSON.parse(estado?.valor ?? '{}')).not.toHaveProperty('avance');
  });

  it('dos vistas previas comparten almacén: cada una copia y restaura lo suyo, sin borrar la otra', async () => {
    const r2 = crearAlmacenPruebas();
    const a = mundo({ BUCKET: r2.bucket });
    const b = mundo({ BUCKET: r2.bucket });
    const vistaA = almacenDeCopias({ BUCKET: r2.bucket, VISTA_PREVIA_BASE: 'divoox-preview-a' });
    const vistaB = almacenDeCopias({ BUCKET: r2.bucket, VISTA_PREVIA_BASE: 'divoox-preview-b' });
    if (!vistaA || !vistaB) throw new Error('sin almacén');
    const todo = { ms: 60_000, filas: Number.POSITIVE_INFINITY };
    expect('terminada' in (await avanzarCopia(a.DB, vistaA, 'nueva', todo))).toBe(true);
    const deA = [...r2.datos.keys()].filter((k) =>
      k.startsWith('vistas-previas/divoox-preview-a/'),
    );
    expect(deA.length).toBeGreaterThan(10);
    // La copia de B (mismo día) vacía SU carpeta del día, nunca la de A.
    expect('terminada' in (await avanzarCopia(b.DB, vistaB, 'nueva', todo))).toBe(true);
    for (const k of deA) expect(r2.datos.has(k)).toBe(true);
    expect([...r2.datos.keys()].some((k) => k.startsWith('respaldos/'))).toBe(false);
    // Cada una ve y restaura la suya.
    const dia = new Date().toISOString().slice(0, 10);
    expect((await ultimaCopiaCompleta(vistaA))?.dia).toBe(dia);
    expect((await restaurarDesdeRespaldo(a.DB, vistaA, dia)).tablas).toBeGreaterThan(10);
    // Producción y el sitio de pruebas usan su almacén tal cual.
    expect(almacenDeCopias({ BUCKET: r2.bucket })).toBe(r2.bucket);
  });

  it('C-BASE-POR-PAIS: la copia de un estado vive en su carpeta y la central no la cuenta como suya', async () => {
    const r2 = crearAlmacenPruebas();
    const central = mundo({ BUCKET: r2.bucket });
    const carabobo = mundo({ BUCKET: r2.bucket });
    const deCarabobo = almacenDeCopias({ BUCKET: r2.bucket, CELDA: 'VE-CAR' });
    if (!deCarabobo) throw new Error('sin almacén');
    const todo = { ms: 60_000, filas: Number.POSITIVE_INFINITY };
    expect('terminada' in (await avanzarCopia(carabobo.DB, deCarabobo, 'nueva', todo))).toBe(true);
    // Nada en `respaldos/` de la central: todo bajo `respaldos-celdas/VE-CAR/`.
    const claves = [...r2.datos.keys()];
    expect(claves.length).toBeGreaterThan(10);
    expect(claves.every((k) => k.startsWith('respaldos-celdas/VE-CAR/respaldos/'))).toBe(true);
    // La salud de la central no ve una copia del estado como suya (sigue sin copia).
    expect(await ultimaCopiaCompleta(almacenDeCopias({ BUCKET: r2.bucket })!)).toBeNull();
    // El estado sí ve la suya y la restaura.
    const dia = new Date().toISOString().slice(0, 10);
    expect((await ultimaCopiaCompleta(deCarabobo))?.dia).toBe(dia);
    // Y la copia de la central, el mismo día, no pisa la del estado.
    expect('terminada' in (await avanzarCopia(central.DB, r2.bucket, 'nueva', todo))).toBe(true);
    for (const k of claves) expect(r2.datos.has(k)).toBe(true);
    // Una celda con forma rara no abre otra carpeta.
    expect(almacenDeCopias({ BUCKET: r2.bucket, CELDA: '../x' })).toBe(r2.bucket);
  });

  it('una copia a medias no se restaura', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await r2.bucket.put('respaldos/2026-12-17/usuarios.json', '[]');
    await r2.bucket.put(
      'respaldos/2026-12-17/_copia.json',
      JSON.stringify({ estado: 'en_curso', empezada: '2026-12-17T08:00:00.000Z' }),
    );
    await expect(restaurarDesdeRespaldo(m.DB, r2.bucket, '2026-12-17')).rejects.toThrow(
      'Esa copia no está completa.',
    );
  });

  it('GitHub pide en cada vuelta: sigue la que va en curso o la hace si falta; si no, nada', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket, RELOJ_SECRETO: SEC });
    const pedir = async () =>
      (await (
        await app.request(
          '/datos/respaldo?siHaceFalta=1',
          { method: 'POST', headers: { 'x-reloj-secreto': SEC } },
          { DB: m.DB, BUCKET: r2.bucket, RELOJ_SECRETO: SEC },
        )
      ).json()) as { ok: boolean; omitido?: boolean; tablas?: number };
    // Una copia cortada a la mitad (por el reloj): GitHub la termina.
    const corta = await avanzarCopia(m.DB, r2.bucket, 'nueva', { ms: 60_000, filas: 1 });
    expect('avanza' in corta).toBe(true);
    const sigue = await pedir();
    expect(sigue.ok).toBe(true);
    expect(sigue.tablas).toBeGreaterThan(10);
    expect((await pedir()).omitido).toBe(true);
  });
});

/**
 * Lo que encontró la revisión independiente de F0-9 (16 dic 2026), cada punto con su prueba en rojo
 * contra el código de antes: una copia nueva borraba la del día antes de tener la suya; las tablas
 * sin rowid se copiaban enteras; el fallo vivía en la memoria de una instancia; y la copia podía
 * correr encima de una restauración a medias.
 */
describe('nunca se borra una copia buena antes de tener otra (F0-9, revisión)', () => {
  const TODO = { ms: 60_000, filas: Number.POSITIVE_INFINITY };
  type Almacen = ReturnType<typeof crearAlmacenPruebas>;
  const texto = (r2: Almacen, clave: string) =>
    new TextDecoder().decode(r2.datos.get(clave)?.bytes);
  const deLaCarpeta = (r2: Almacen, carpeta: string) =>
    new Map(
      [...r2.datos.keys()]
        .filter((k) => k.startsWith(`respaldos/${carpeta}/`))
        .map((k) => [k, texto(r2, k)]),
    );
  const contar = async (db: D1Database, tabla: string) =>
    Number(
      (await db.prepare(`SELECT COUNT(*) AS n FROM "${tabla}"`).first<{ n: number }>())?.n ?? 0,
    );

  it('una copia a pedido el mismo día va a su propia carpeta: la del día queda intacta', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket, RELOJ_SECRETO: SEC });
    await m.cuenta('cliente', 'Ana Copia');
    const primera = await avanzarCopia(m.DB, r2.bucket, 'nueva', TODO, {
      ahora: en('2026-12-17T08:00:30Z'),
    });
    expect(primera).toMatchObject({ terminada: { dia: '2026-12-17' } });
    const laDelDia = deLaCarpeta(r2, '2026-12-17');
    expect(laDelDia.size).toBeGreaterThan(10);

    const beto = await m.cuenta('cliente', 'Beto Después');
    const segunda = await avanzarCopia(m.DB, r2.bucket, 'nueva', TODO, {
      ahora: en('2026-12-17T10:15:42Z'),
    });
    expect(segunda).toMatchObject({ terminada: { dia: '2026-12-17-101542' } });
    // La del día, archivo por archivo, como estaba.
    expect(deLaCarpeta(r2, '2026-12-17')).toEqual(laDelDia);
    expect(await ultimaCopiaCompleta(r2.bucket)).toMatchObject({ dia: '2026-12-17-101542' });

    // La de la hora se restaura como cualquier otra, también por la ruta.
    await m.DB.prepare("UPDATE usuarios SET nombre = 'Beto Cambiado' WHERE id = ?")
      .bind(beto.id)
      .run();
    const pedir = async (extra = '') =>
      (await (
        await m.crudo(`/datos/respaldo/restaurar?dia=2026-12-17-101542${extra}`, {
          method: 'POST',
          headers: { 'x-reloj-secreto': SEC },
        })
      ).json()) as { ok: boolean; enCurso?: boolean; terminada?: boolean };
    let r = await pedir('&desdeCero=1');
    for (let i = 0; r.enCurso && i < 50; i++) r = await pedir();
    expect(r).toMatchObject({ ok: true, terminada: true });
    expect(
      (
        await m.DB.prepare('SELECT nombre FROM usuarios WHERE id = ?')
          .bind(beto.id)
          .first<{ nombre: string }>()
      )?.nombre,
    ).toBe('Beto Después');

    // La ruta dice en qué carpeta quedó cada copia: el ensayo restaura esa, no la del día.
    const pedida = (await (
      await m.crudo('/datos/respaldo', { method: 'POST', headers: { 'x-reloj-secreto': SEC } })
    ).json()) as { ok: boolean; dia?: string };
    expect(pedida.ok).toBe(true);
    expect(texto(r2, `respaldos/${pedida.dia}/_copia.json`)).toContain('"completa"');
  });

  it('el día del cambio, el reloj no borra la copia de esta madrugada (de antes, sin marca)', async () => {
    pico.ventanas = PICO_DE_SIEMPRE;
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    // La copia de las 03:07, hecha por GitHub antes del cambio: sin marca.
    const subido = new Date('2026-12-17T03:07:00Z');
    for (const t of ['usuarios', 'pedidos'])
      r2.datos.set(`respaldos/2026-12-17/${t}.json`, {
        bytes: new TextEncoder().encode('[]'),
        subido,
      });
    const laDeAntes = deLaCarpeta(r2, '2026-12-17');
    const env = { BUCKET: r2.bucket, ENTORNO_RELOJ: 'produccion' } as Env;
    const r = await copiaDelReloj(env, m.DB, {
      ahora: en('2026-12-17T08:00:30Z'),
      presupuesto: TODO,
    });
    expect(r).toMatchObject({ terminada: { dia: '2026-12-17-080030', origen: 'reloj' } });
    expect(deLaCarpeta(r2, '2026-12-17')).toEqual(laDeAntes);
  });

  it('una tabla sin rowid grande también va por partes, por su llave, y vuelve entera', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await m.DB.exec(
      'CREATE TABLE zz_sin_fila (a TEXT NOT NULL, b INTEGER NOT NULL, n TEXT, PRIMARY KEY (a, b)) WITHOUT ROWID',
    );
    await m.DB.exec(
      "WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 45) INSERT INTO zz_sin_fila (a, b, n) SELECT char(97 + i % 3), i, 'fila ' || i FROM s",
    );
    const r = await avanzarCopia(m.DB, r2.bucket, 'nueva', TODO, {
      filasTablaChica: 5,
      filasPorParte: 10,
    });
    expect('terminada' in r).toBe(true);
    const dia = 'terminada' in r ? r.terminada.dia : '';
    const partes = [...r2.datos.keys()].filter((k) =>
      (k.split('/').at(-1) ?? '').startsWith('zz_sin_fila.'),
    );
    expect(partes.length).toBe(5);
    const filas = partes.flatMap((k) => JSON.parse(texto(r2, k)) as { a: string; b: number }[]);
    expect(partes.every((k) => (JSON.parse(texto(r2, k)) as unknown[]).length <= 10)).toBe(true);
    expect(new Set(filas.map((f) => `${f.a}:${f.b}`)).size).toBe(45);
    expect(filas.length).toBe(45);

    await m.DB.exec('DELETE FROM zz_sin_fila WHERE b > 9');
    await restaurarDesdeRespaldo(m.DB, r2.bucket, dia);
    expect(await contar(m.DB, 'zz_sin_fila')).toBe(45);
  });

  it('un fallo de la copia se anota en la base: la salud lo ve y el siguiente paso bueno lo borra', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await copiaHecha(r2.bucket, 2);
    expect((await salud(m.DB, r2.bucket)).piezas.respaldo).toBe('ok');
    await anotarErrorCopia(m.DB, new Error('el almacén no contestó'));
    expect((await salud(m.DB, r2.bucket)).piezas.respaldo).toBe('error');
    // Un paso bueno, aunque la copia no termine, ya lo borra.
    const paso = await avanzarCopia(m.DB, r2.bucket, 'nueva', { ms: 60_000, filas: 1 });
    expect('avanza' in paso).toBe(true);
    expect((await salud(m.DB, r2.bucket)).piezas.respaldo).toBe('ok');
    // Un fallo de hace más de una hora ya no pinta la salud (la regla de las 25 horas sigue).
    await anotarErrorCopia(m.DB, new Error('viejo'), new Date(Date.now() - 2 * HORA));
    expect((await salud(m.DB, r2.bucket)).piezas.respaldo).toBe('ok');
  });

  it('mientras se restaura la base nadie copia, y la vuelta no empieza con un copiador en su turno', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket, RELOJ_SECRETO: SEC });
    await m.cuenta('cliente', 'Ana Copia');
    const hecha = await avanzarCopia(m.DB, r2.bucket, 'nueva', TODO);
    const dia = 'terminada' in hecha ? hecha.terminada.dia : '';

    // Una vuelta a medias (su marca en la base): ni el reloj ni una copia a pedido copian.
    await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(
        CLAVE_VUELTA,
        JSON.stringify({ plan: new Date().toISOString(), dia, hechos: 3, filas: 10 }),
      )
      .run();
    const antes = await escrituras(m.DB);
    expect(await avanzarCopia(m.DB, r2.bucket, 'reloj', TODO)).toEqual({
      saltada: 'restaurando',
    });
    expect(await escrituras(m.DB)).toBe(antes);
    const pedida = await app.request(
      '/datos/respaldo',
      { method: 'POST', headers: { 'x-reloj-secreto': SEC } },
      { DB: m.DB, BUCKET: r2.bucket, RELOJ_SECRETO: SEC },
    );
    expect(pedida.status).toBe(409);
    await m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVE_VUELTA).run();

    // Un copiador con su turno: la vuelta no vacía nada.
    await m.DB.prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)')
      .bind(
        CLAVE_COPIA,
        JSON.stringify({ dueno: 'otro', hasta: new Date(Date.now() + 60_000).toISOString() }),
      )
      .run();
    const usuarios = await contar(m.DB, 'usuarios');
    await expect(restaurarDesdeRespaldo(m.DB, r2.bucket, dia)).rejects.toThrow(
      'Hay una copia de la base en curso',
    );
    expect(await contar(m.DB, 'usuarios')).toBe(usuarios);
  });
});
