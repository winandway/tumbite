import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './app';
import { MAX_ENCONTRADOS } from './buscarConductorSaldo';
import { CABECERA_CELDA, TODAS, crearEntrada } from './celdas';
import { ZONA_POR_DEFECTO_TABLA } from './cuentaPais';
import type { Env } from './env';
import { EL_VIGIA, abrirComida, escenarioVe } from './pruebas/comidaVe';
import { crearBasePruebas } from './pruebas/d1';
import { TOPES_SALDO, topesSaldoDe } from './saldoConductores';

/**
 * C-SALDO-BUSCAR-TODAS (1 ene 2027, Richard) — todos los países. Escribió el nombre y el apellido de un
 * conductor que existe en otra ciudad y «Saldo de conductores» dijo que no había nadie. Reglas:
 * - lo escrito encuentra al conductor en cualquier ciudad, por nombre (sin acentos, en cualquier orden),
 *   celular o placa;
 * - cada uno llega con la ciudad, el saldo, la moneda y el tope de SU ciudad, no de la abierta;
 * - solo lo ve el equipo con permiso de ver dinero; mirar no escribe.
 */
const TUCANI = 'VE-MER-TUCANI';
const ICA = 'PE-ICA-PRUEBA';

async function mundo() {
  const e = await escenarioVe();
  expect((await abrirComida(e)).estado).toBe(201);
  await e.m.DB.prepare(
    `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES
       ('${TUCANI}', 'Tucaní', 'VE', 'USD', 'America/Caracas', 8.97, -71.27, 10, 1),
       ('${ICA}', 'Ica', 'PE', 'PEN', 'America/Lima', -14.07, -75.73, 10, 1)`,
  ).run();
  const conductor = async (nombre: string, zona: string | null, telefono = '') => {
    const c = await e.m.cuenta('repartidor', nombre);
    await e.m.DB.prepare(
      'INSERT INTO repartidores (usuario_id, conectado, lat, lng, zona_id) VALUES (?, 0, ?, ?, ?)',
    )
      .bind(c.id, EL_VIGIA.lat, EL_VIGIA.lng, zona ?? ZONA_POR_DEFECTO_TABLA)
      .run();
    await e.m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(zona, c.id).run();
    if (telefono)
      await e.m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
        .bind(telefono, telefono.replace(/\D/g, ''), c.id)
        .run();
    return c;
  };
  const buscar = (
    q: string,
    abierta: string = EL_VIGIA.id,
    token: string | undefined = e.admin.token,
  ) =>
    e.m.llamar(
      'GET',
      `/datos/admin/conductores-ciudad/buscar?q=${encodeURIComponent(q)}&abierta=${abierta}`,
      undefined,
      token,
    );
  const ids = async (q: string, abierta?: string) => {
    const r = await buscar(q, abierta);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    return r.datos.conductores.map((x: { id: string }) => x.id) as string[];
  };
  return { e, conductor, buscar, ids };
}

describe('C-SALDO-BUSCAR-TODAS: el conductor aparece aunque sea de otra ciudad', () => {
  it('por nombre y apellido en cualquier orden, sin acentos, con ñ o n, y por partes del medio', async () => {
    const { conductor, ids } = await mundo();
    const a = await conductor('Ana María Núñez Peña', TUCANI);
    await conductor('Beto Rojas', TUCANI);
    for (const q of [
      'Ana Núñez',
      'nunez ana',
      'PENA NUNEZ',
      'peña',
      'María',
      'ana maria nu',
      'Núñez,  Ana',
    ])
      expect(await ids(q), q).toEqual([a.id]);
    // Todas las palabras tienen que estar: otro apellido no es la misma persona.
    expect(await ids('Ana Rojas')).toEqual([]);
    expect(await ids('a')).toEqual([]);
  });

  it('por celular, con o sin el cero y con su código, y por placa', async () => {
    const { e, conductor, ids } = await mundo();
    const a = await conductor('Ana Ejemplo', TUCANI, '+584145550101');
    await conductor('Beto Ejemplo', TUCANI, '+584145550202');
    await e.m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, placa) VALUES ('veh-1', ?, 'moto', 'AB1C23D')",
    )
      .bind(a.id)
      .run();
    for (const q of [
      '04145550101',
      '4145550101',
      '+58 414-5550101',
      '414555010',
      '0101',
      'ab1c-23d',
      'AB1C',
    ])
      expect(await ids(q), q).toEqual([a.id]);
  });

  it('trae la ciudad, el saldo, la moneda y el tope de SU ciudad, igual que la lista de esa ciudad', async () => {
    const { e, conductor, buscar } = await mundo();
    const a = await conductor('Ana Ejemplo', TUCANI);
    const i = await conductor('Iris Ejemplo', ICA);
    const sin = await conductor('Sara Ejemplo', null);
    for (const [id, monto] of [
      [a.id, 500],
      [i.id, 900],
    ] as const)
      expect(
        (
          await e.m.llamar(
            'POST',
            `/datos/admin/conductores-ciudad/${id}/saldo`,
            { monto, clase: 'fiado' },
            e.admin.token,
          )
        ).estado,
      ).toBe(200);
    const r = await buscar('ejemplo');
    const de = (id: string) => r.datos.conductores.find((x: { id: string }) => x.id === id);
    expect(de(a.id)).toMatchObject({
      zonaId: TUCANI,
      ciudad: 'Tucaní',
      moneda: 'USD',
      saldo: 500,
      debe: 500,
      cargaMaxima: TOPES_SALDO.cargaMaxima,
    });
    expect(de(i.id)).toMatchObject({
      zonaId: ICA,
      ciudad: 'Ica',
      moneda: 'PEN',
      saldo: 900,
      debe: 900,
      cargaMaxima: topesSaldoDe('PEN').cargaMaxima,
    });
    expect(de(i.id).cargaMaxima).not.toBe(TOPES_SALDO.cargaMaxima);
    // Sin ciudad todavía: se ve, pero no se le inventa ciudad ni moneda.
    expect(de(sin.id)).toMatchObject({ zonaId: null, ciudad: null, moneda: null });
    // Las mismas cifras que la lista de su ciudad (las dos consultas no se pueden separar).
    for (const [id, zona] of [
      [a.id, TUCANI],
      [i.id, ICA],
    ] as const) {
      const lista = await e.m.llamar(
        'GET',
        `/datos/admin/conductores-ciudad?zona=${zona}`,
        undefined,
        e.admin.token,
      );
      const suya = lista.datos.ciudad.conductores.find((x: { id: string }) => x.id === id);
      for (const k of [
        'saldo',
        'reservado',
        'ganancias',
        'carreras',
        'carreras7d',
        'debe',
        'regaloArranque',
        'celular',
        'placas',
        'activo',
        'conectado',
      ])
        expect(de(id)[k], k).toEqual(suya[k]);
    }
  });

  it('con muchos del mismo nombre van primero los de otras ciudades y avisa que sobran', async () => {
    const { conductor, buscar } = await mundo();
    for (let i = 0; i < MAX_ENCONTRADOS; i++)
      await conductor(`Juan Aquí ${String.fromCharCode(65 + i)}lvarez`, EL_VIGIA.id);
    const lejos = await conductor('Juan Lejos', TUCANI);
    const r = await buscar('juan');
    expect(r.datos.conductores).toHaveLength(MAX_ENCONTRADOS);
    expect(r.datos.conductores[0].id).toBe(lejos.id);
    expect(r.datos.sobran).toBe(1);
    expect((await buscar('juan lejos')).datos.sobran).toBe(0);
  });

  it('las cuentas suspendidas no salen, y solo entra el equipo', async () => {
    const { e, conductor, ids, buscar } = await mundo();
    const a = await conductor('Ana Suspendida', TUCANI);
    await e.m.DB.prepare('UPDATE usuarios SET activo = 0 WHERE id = ?').bind(a.id).run();
    expect(await ids('suspendida')).toEqual([]);
    const b = await conductor('Beto Ejemplo', TUCANI);
    expect((await buscar('beto', EL_VIGIA.id, b.token)).estado).toBe(403);
  });

  it('entra por los índices: ninguna búsqueda recorre la tabla de cuentas', async () => {
    const { e, conductor } = await mundo();
    await conductor('Ana Ejemplo', TUCANI);
    const sqls: string[] = [];
    const espia = new Proxy(e.m.DB, {
      get(t, k) {
        if (k === 'prepare')
          return (sql: string) => {
            sqls.push(sql);
            return t.prepare(sql);
          };
        const v = Reflect.get(t, k) as unknown;
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
      },
    });
    const { buscarConductoresConSaldo } = await import('./buscarConductorSaldo');
    await buscarConductoresConSaldo(espia, 'ana ejemplo', EL_VIGIA.id);
    await buscarConductoresConSaldo(espia, '04145550101', EL_VIGIA.id);
    const deCuentas = sqls.filter((s) => /FROM usuarios/.test(s));
    expect(deCuentas.length).toBeGreaterThan(8);
    for (const sql of deCuentas) {
      expect(sql).not.toMatch(/^\s*(INSERT|UPDATE|DELETE)/i);
      const plan = await e.m.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`)
        .bind(...Array.from({ length: (sql.match(/\?/g) ?? []).length }, () => 'x'))
        .all<{ detail: string }>();
      for (const paso of plan.results)
        expect(paso.detail, sql.slice(0, 120)).not.toMatch(/SCAN (usuarios|u|r|l|m|o|v|libro)\b/);
    }
  });
});

describe('C-SALDO-BUSCAR-TODAS con estados en su propia base', { timeout: 30_000 }, () => {
  afterEach(() => vi.unstubAllGlobals());
  it('con la ciudad de un estado abierta, encuentra al conductor de otro estado', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const env = {
      DB: crearBasePruebas(),
      DB_VE_CARABOBO: crearBasePruebas(),
      DB_VE_ARAGUA: crearBasePruebas(),
      CELDAS_ENCENDIDAS: 'VE-CAR,VE-ARA',
      RELOJ_SECRETO: 'secreto-del-reloj-de-pruebas-1234',
    } as Env;
    const entrada = crearEntrada(app);
    let ip = 0;
    const llamar = async (metodo: string, ruta: string, cuerpo?: unknown, extra = {}) => {
      const r = await entrada.fetch(
        new Request(`https://staging.tumbite.com${ruta}`, {
          method: metodo,
          headers: {
            'content-type': 'application/json',
            'cf-connecting-ip': `10.78.0.${++ip}`,
            ...extra,
          },
          body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
        }),
        env,
        { waitUntil: () => undefined, passThroughOnException: () => undefined } as never,
      );
      return { estado: r.status, datos: (await r.json()) as any };
    };
    const registrar = async (nombre: string, rol: string, zona?: string) => {
      const r = await llamar(
        'POST',
        '/datos/cuentas/registro',
        { nombre, correo: `p${++ip}@ejemplo.com`, clave: 'clave-segura-1', rol },
        zona ? { 'x-divoox-zona': zona } : {},
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(201);
      return r.datos as { token: string; usuario: { id: string } };
    };
    const jefe = await registrar('Equipo Ejemplo', 'cliente');
    await env
      .DB!.prepare("UPDATE usuarios SET rol = 'admin' WHERE id = ?")
      .bind(jefe.usuario.id)
      .run();
    const a = await registrar('Ana Núñez', 'repartidor', 'VE-CAR-VALENCIA');
    const r = await llamar(
      'GET',
      '/datos/admin/conductores-ciudad/buscar?q=nunez%20ana&abierta=VE-ARA-MARACAY',
      undefined,
      { authorization: `Bearer ${jefe.token}`, [CABECERA_CELDA]: TODAS },
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.conductores.map((x: { id: string }) => x.id)).toEqual([a.usuario.id]);
  });
});
