import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CANDIDATOS_POR_TANDA,
  MOTIVOS_DE_LOS_CERCANOS_SQL,
  OFERTA_POR_VENCER_SQL,
  repartirAlVencer,
  repartirConElReloj,
  repartirOperaciones,
} from './operaciones';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { olvidarRadioOferta } from './radioOferta';

/**
 * C-REPARTO-SIN-ESPERAS (28 dic 2026, emergencia del reparto) — todos los países · servidor.
 *
 * Había conductores conectados y el viaje esperaba igual: la oferta vencida pasaba al siguiente recién con el reloj si nadie que la pudiera recibir
 * preguntaba, un viaje que fallaba dejaba sin turno a los de atrás, y el cierre a los diez minutos se
 * llevaba el viaje con una oferta en la pantalla de un conductor.
 */
afterEach(() => vi.unstubAllGlobals());

const MIAMI = 'US-FL-MIAMI';
const OTRA_ZONA = 'US-FL-ORLANDO';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
/** Viaje corto: su radio y su tope son 3 km en Moto. */
const CORTO = { lat: ORIGEN.lat + 2 / 111, lng: ORIGEN.lng, direccion: 'Cerca' };
const alNorte = (km: number) => ({ lat: ORIGEN.lat + km / 111, lng: ORIGEN.lng });

async function escenario() {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (!String(url).includes('exp.host')) return new Response('{}', { status: 200 });
    const n = (JSON.parse(String(init?.body)) as unknown[]).length;
    return Response.json({ data: Array.from({ length: n }, () => ({ status: 'ok' })) });
  });
  const m = mundo({}, { host: 'staging.tumbite.com' });
  olvidarRadioOferta(m.DB);
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  for (const ruta of ['', `/zonas/${MIAMI}`])
    await m.llamar(
      'PUT',
      `/datos/admin/servicios/moto${ruta}`,
      { estado: 'disponible' },
      admin.token,
    );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'moto',
      zona: MIAMI,
      tarifa: { base: 100, porKm: 50, porMinuto: 5, minimo: 150 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const correr = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  const conductorA = (km: number) => conductorDeMoto(m, alNorte(km), MIAMI);
  const pedir = async () => {
    const p = await m.cuenta('cliente', 'Paula Pasajera');
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: CORTO },
      p.token,
    );
    expect(cot.estado, JSON.stringify(cot.datos)).toBe(201);
    const v = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      p.token,
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(201);
    return v.datos.viaje.id as string;
  };
  const vivas = async (id: string) =>
    (
      await m.DB.prepare(
        "SELECT conductor_id FROM ofertas_operacion WHERE operacion_id = ? AND estado = 'ofrecida'",
      )
        .bind(id)
        .all<{ conductor_id: string }>()
    ).results.map((o) => o.conductor_id);
  const motivo = async (id: string) =>
    JSON.parse(
      (
        await m.DB.prepare(
          "SELECT datos_json FROM eventos_operacion WHERE operacion_id = ? AND tipo = 'sin_oferta' ORDER BY id DESC LIMIT 1",
        )
          .bind(id)
          .first<{ datos_json: string }>()
      )?.datos_json ?? 'null',
    ) as { motivo: string; descartes: Record<string, number>; error?: string } | null;
  const estado = async (id: string) =>
    (
      await m.DB.prepare('SELECT estado_general AS e FROM operaciones WHERE id = ?')
        .bind(id)
        .first<{ e: string }>()
    )?.e;
  const buscandoHace = async (id: string, min: number) => {
    await correr(
      'UPDATE operaciones SET creado_en = datetime(creado_en, ?) WHERE id = ?',
      `-${min} minutes`,
      id,
    );
    await correr(
      "UPDATE eventos_operacion SET creado_en = datetime(creado_en, ?) WHERE operacion_id = ? AND estado_nuevo = 'buscando'",
      `-${min} minutes`,
      id,
    );
  };
  const vencer = (id: string) =>
    correr(
      "UPDATE ofertas_operacion SET expira_en = datetime('now', '-1 seconds') WHERE operacion_id = ? AND estado = 'ofrecida'",
      id,
    );
  const env = { DB: m.DB, ...m.extra } as never;
  const repartir = () => repartirOperaciones(env, m.DB);
  return {
    m,
    admin,
    env,
    correr,
    conductorA,
    pedir,
    vivas,
    motivo,
    estado,
    buscandoHace,
    vencer,
    repartir,
  };
}

describe('C-REPARTO-SIN-ESPERAS · muchos conductores libres no rompen el reparto', () => {
  it('los filtros van por tandas: ninguna consulta lleva un valor por cada conductor de la ciudad', async () => {
    const e = await escenario();
    const total = CANDIDATOS_POR_TANDA + 12;
    for (let i = 0; i < total; i++) await e.conductorA(0.5 + i / 100);
    // El viaje de un menor mira el vehículo de cada candidato: una de las consultas que llevan lista.
    const id = await e.pedir();
    await e.correr("UPDATE ofertas_operacion SET estado = 'rechazada' WHERE operacion_id = ?", id);
    await e.correr("UPDATE viajes SET menor_nombre = 'Menor de prueba' WHERE operacion_id = ?", id);
    let masValores = 0;
    const preparar = e.m.DB.prepare.bind(e.m.DB);
    vi.spyOn(e.m.DB, 'prepare').mockImplementation((sql: string) => {
      const s = preparar(sql);
      const atar = s.bind.bind(s);
      s.bind = (...v: unknown[]) => {
        if (sql.includes('lleva_menores')) masValores = Math.max(masValores, v.length);
        return atar(...v);
      };
      return s;
    });
    await e.repartir();
    vi.restoreAllMocks();
    // Se miraron todos (ninguno lleva menores), de a una tanda por consulta.
    expect((await e.motivo(id))?.descartes.vehiculo).toBe(total - 1);
    expect(masValores).toBe(CANDIDATOS_POR_TANDA);
  });

  it('a más de cinco no se les pudo guardar la oferta: la vuelta siguiente sigue con los que faltan', async () => {
    const e = await escenario();
    const frenados: string[] = [];
    for (let i = 0; i < 6; i++) frenados.push((await e.conductorA(0.5 + i / 10)).id);
    const ultimo = await e.conductorA(2);
    await e.m.DB.prepare(
      `CREATE TRIGGER prueba_ignora BEFORE INSERT ON ofertas_operacion
         WHEN NEW.conductor_id IN (${frenados.map((i) => `'${i}'`).join(', ')})
       BEGIN SELECT RAISE(IGNORE); END`,
    ).run();
    const id = await e.pedir();
    // Cinco intentos por vuelta: la primera se queda sin oferta y lo deja escrito.
    expect(await e.vivas(id)).toEqual([]);
    expect((await e.motivo(id))?.descartes.oferta_no_creada).toBe(5);
    await e.repartir();
    expect(await e.vivas(id)).toEqual([ultimo.id]);
  });
});

describe('C-REPARTO-SIN-ESPERAS · quien no falló no se manda al final de la fila', () => {
  it('si otra vuelta a la vez ya ofreció el viaje, el más cercano no queda anotado: la próxima le toca a él', async () => {
    const e = await escenario();
    const cerca = await e.conductorA(0.5);
    const otro = await e.conductorA(1);
    await e.conductorA(2);
    // Como si otra vuelta, en el mismo instante, ya hubiera ofrecido el viaje: la oferta al más cercano
    // no entra y el viaje queda ofrecido a otro.
    await e.m.DB.prepare(
      `CREATE TRIGGER prueba_otra_vuelta BEFORE INSERT ON ofertas_operacion
         WHEN NEW.conductor_id = '${cerca.id}'
       BEGIN
         INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en, ganancia_centavos, km, fuente)
         VALUES (NEW.operacion_id, '${otro.id}', NEW.vehiculo_id, 'ofrecida', NEW.expira_en, NEW.ganancia_centavos, 1, NEW.fuente);
         SELECT RAISE(IGNORE);
       END`,
    ).run();
    const id = await e.pedir();
    expect(await e.vivas(id)).toEqual([otro.id]);
    // No fue un fallo de nadie: no queda escrito ningún «oferta_no_creada».
    expect(await e.motivo(id)).toBeNull();
    await e.correr('DROP TRIGGER prueba_otra_vuelta');
    await e.correr('DELETE FROM ofertas_operacion WHERE operacion_id = ?', id);
    await e.repartir();
    expect(await e.vivas(id)).toEqual([cerca.id]);
  });
});

describe('C-REPARTO-SIN-ESPERAS · la oferta vencida pasa al siguiente sin esperar al reloj', () => {
  async function conUnaVencida() {
    const e = await escenario();
    const r = await e.m.llamar(
      'PUT',
      '/datos/admin/pregunta-corta',
      { app: 'driver', modo: 'todas', ciudades: [] },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const primero = await e.conductorA(1);
    const segundo = await e.conductorA(2);
    const ocupado = await e.conductorA(1.5);
    await e.correr(
      "UPDATE preferencias_servicio SET activa = 0 WHERE conductor_id = ? AND servicio_id = 'moto'",
      ocupado.id,
    );
    const id = await e.pedir();
    expect(await e.vivas(id)).toEqual([primero.id]);
    return { ...e, id, primero, segundo, ocupado };
  }

  it('la mueve cualquier conductor de la ciudad que pregunta, aunque el viaje no sea para él; una sola vez', async () => {
    const e = await conUnaVencida();
    const preguntar = () =>
      e.m.llamar('GET', '/datos/pregunta-corta?app=driver', undefined, e.ocupado.token);
    // Con la oferta viva, preguntar no mueve nada.
    expect((await preguntar()).estado).toBe(200);
    expect(await e.vivas(e.id)).toEqual([e.primero.id]);
    await e.vencer(e.id);
    expect((await preguntar()).estado).toBe(200);
    expect(await e.vivas(e.id)).toEqual([e.segundo.id]);
    await preguntar();
    expect(await e.vivas(e.id)).toEqual([e.segundo.id]);
  });

  it('con todas las apps cerradas, el reloj espera a que venza dentro de su minuto y la pasa', async () => {
    const e = await conUnaVencida();
    await e.correr(
      "UPDATE ofertas_operacion SET expira_en = datetime('now', '+10 seconds') WHERE operacion_id = ?",
      e.id,
    );
    const esperas: number[] = [];
    const vueltas = await repartirAlVencer(e.env, e.m.DB, Date.now() + 28_000, async (ms) => {
      esperas.push(ms);
      await e.vencer(e.id);
    });
    expect(esperas).toHaveLength(1);
    expect(esperas[0]).toBeGreaterThan(5_000);
    expect(esperas[0]).toBeLessThanOrEqual(10_000);
    expect(vueltas).toBe(1);
    expect(await e.vivas(e.id)).toEqual([e.segundo.id]);
  });

  it('la tarea del reloj deja esa pasada andando después de contestar (el cableado de verdad)', async () => {
    const e = await conUnaVencida();
    await e.correr(
      "UPDATE ofertas_operacion SET expira_en = datetime('now', '+2 seconds') WHERE operacion_id = ?",
      e.id,
    );
    const despues: Promise<unknown>[] = [];
    const env = {
      ...(e.env as object),
      ESPERAR_DESPUES: (p: Promise<unknown>) => void despues.push(p),
    } as never;
    await repartirConElReloj(env, e.m.DB);
    // La vuelta del minuto no la movió (seguía viva); lo que sigue queda encargado para después.
    expect(await e.vivas(e.id)).toEqual([e.primero.id]);
    expect(despues).toHaveLength(1);
    await Promise.all(despues);
    expect(await e.vivas(e.id)).toEqual([e.segundo.id]);
  }, 15_000);

  it('la que vence más allá de su margen queda para la vuelta siguiente, y sin ofertas no espera nada', async () => {
    const e = await conUnaVencida();
    const dormir = vi.fn(async () => undefined);
    expect(await repartirAlVencer(e.env, e.m.DB, Date.now() + 5_000, dormir)).toBe(0);
    await e.correr('DELETE FROM ofertas_operacion');
    expect(await repartirAlVencer(e.env, e.m.DB, Date.now() + 28_000, dormir)).toBe(0);
    expect(dormir).not.toHaveBeenCalled();
  });
});

describe('C-REPARTO-SIN-ESPERAS · cada intento queda guardado', () => {
  it('la oferta que vuelve al mismo conductor no borra la anterior: queda en el rastro con su hora', async () => {
    const e = await escenario();
    const c = await e.conductorA(1);
    const id = await e.pedir();
    const primera = await e.m.DB.prepare(
      'SELECT creada_en, intentos FROM ofertas_operacion WHERE operacion_id = ?',
    )
      .bind(id)
      .first<{ creada_en: string; intentos: number }>();
    await e.correr(
      "UPDATE ofertas_operacion SET creada_en = datetime('now', '-5 minutes'), expira_en = datetime('now', '-4 minutes') WHERE operacion_id = ?",
      id,
    );
    const salio = (
      await e.m.DB.prepare('SELECT creada_en FROM ofertas_operacion WHERE operacion_id = ?')
        .bind(id)
        .first<{ creada_en: string }>()
    )?.creada_en;
    await e.repartir();
    await e.repartir();
    // La misma fila, pisada con el intento nuevo…
    expect(await e.vivas(id)).toEqual([c.id]);
    const ahora = await e.m.DB.prepare(
      'SELECT intentos FROM ofertas_operacion WHERE operacion_id = ?',
    )
      .bind(id)
      .first<{ intentos: number }>();
    expect(ahora?.intentos).toBe((primera?.intentos ?? 0) + 1);
    // …y el anterior, en el rastro del viaje, una sola vez.
    const { results } = await e.m.DB.prepare(
      "SELECT actor_id, datos_json FROM eventos_operacion WHERE operacion_id = ? AND tipo = 'oferta_anterior'",
    )
      .bind(id)
      .all<{ actor_id: string; datos_json: string }>();
    expect(results).toHaveLength(1);
    expect(results[0]?.actor_id).toBe(c.id);
    expect(JSON.parse(results[0]?.datos_json ?? '{}')).toMatchObject({
      intento: primera?.intentos,
      creadaEn: salio,
    });
  });
});

describe('C-REPARTO-SIN-ESPERAS · un viaje que falla no corta la vuelta de los demás', () => {
  it('el de atrás recibe su oferta, el fallo queda escrito y el reloj sigue en rojo', async () => {
    const e = await escenario();
    const malo = await e.pedir();
    const bueno = await e.pedir();
    await e.buscandoHace(malo, 1);
    const c = await e.conductorA(1);
    await e.m.DB.prepare(
      `CREATE TRIGGER prueba_falla BEFORE INSERT ON ofertas_operacion WHEN NEW.operacion_id = '${malo}'
       BEGIN SELECT RAISE(ABORT, 'fallo de prueba'); END`,
    ).run();
    await expect(repartirConElReloj(e.env, e.m.DB)).rejects.toThrow('1 viaje');
    expect(await e.vivas(bueno)).toEqual([c.id]);
    expect(await e.motivo(malo)).toMatchObject({ motivo: 'fallo_del_reparto' });
    expect((await e.motivo(malo))?.error).toContain('fallo de prueba');
  });
});

describe('C-REPARTO-SIN-ESPERAS · el cierre a los diez minutos respeta la oferta viva', () => {
  it('con la oferta en la pantalla de un conductor no se cierra; al vencer sí, sin ofrecerlo otra vez', async () => {
    const e = await escenario();
    const c = await e.conductorA(1);
    await e.conductorA(2);
    const id = await e.pedir();
    await e.buscandoHace(id, 11);
    await e.repartir();
    expect(await e.estado(id)).toBe('buscando');
    expect(await e.vivas(id)).toEqual([c.id]);
    await e.vencer(id);
    await e.repartir();
    expect(await e.estado(id)).toBe('sin_conductor');
    expect(await e.vivas(id)).toEqual([]);
  });
});

describe('C-REPARTO-SIN-ESPERAS · el motivo dice por qué no sirvió el que estaba cerca', () => {
  const CASOS: [
    string,
    (e: Awaited<ReturnType<typeof escenario>>, c: string) => Promise<unknown>,
  ][] = [
    [
      'otra_zona',
      (e, c) => e.correr('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?', OTRA_ZONA, c),
    ],
    [
      'sin_papeles',
      (e, c) =>
        e.correr("UPDATE habilitaciones SET estado = 'pendiente' WHERE conductor_id = ?", c),
    ],
    [
      'ubicacion_vieja',
      (e, c) =>
        e.correr(
          "UPDATE repartidores SET ubicacion_en = datetime('now', '-40 minutes') WHERE usuario_id = ?",
          c,
        ),
    ],
  ];
  it.each(CASOS)('%s', async (motivo, preparar) => {
    const e = await escenario();
    const c = await e.conductorA(1);
    await preparar(e, c.id);
    expect(await e.motivo(await e.pedir())).toMatchObject({ motivo, descartes: { [motivo]: 1 } });
  });

  it('si había candidatos y todos se descartaron, al lado del motivo queda qué pasaba con los demás del radio', async () => {
    const e = await escenario();
    // Uno es candidato y se descarta (el viaje de un menor mira su vehículo); otro está cerca con la
    // ubicación vieja y ni siquiera entra a la lista. El más cercano recibe la primera oferta y la rechaza.
    await e.conductorA(0.5);
    const candidato = await e.conductorA(1);
    const viejo = await e.conductorA(1.5);
    await e.correr(
      "UPDATE repartidores SET ubicacion_en = datetime('now', '-40 minutes') WHERE usuario_id = ?",
      viejo.id,
    );
    const id = await e.pedir();
    await e.correr("UPDATE ofertas_operacion SET estado = 'rechazada' WHERE operacion_id = ?", id);
    await e.correr("UPDATE viajes SET menor_nombre = 'Menor de prueba' WHERE operacion_id = ?", id);
    await e.repartir();
    expect(await e.motivo(id)).toMatchObject({
      motivo: 'vehiculo',
      candidatos: 1,
      descartes: { vehiculo: 1 },
      cercanos: { ubicacion_vieja: 1, ya_la_tuvo: 1, otro_motivo: 1 },
    });
    // Una cuenta no le quita el turno a la otra: si enseguida se queda sin candidatos, el motivo nuevo
    // se escribe en el acto, no un minuto después.
    await e.correr('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?', candidato.id);
    await e.repartir();
    const sinNadie = await e.motivo(id);
    expect(sinNadie?.motivo).not.toBe('vehiculo');
    expect(sinNadie).toMatchObject({ candidatos: 0 });
  });

  it('y al revés: primero sin candidatos y, en el mismo minuto, uno descartado: «cercanos» no se pierde', async () => {
    const e = await escenario();
    const viejo = await e.conductorA(1.5);
    await e.correr(
      "UPDATE repartidores SET ubicacion_en = datetime('now', '-40 minutes') WHERE usuario_id = ?",
      viejo.id,
    );
    const id = await e.pedir();
    expect(await e.motivo(id)).toMatchObject({ motivo: 'ubicacion_vieja', candidatos: 0 });
    await e.correr("UPDATE viajes SET menor_nombre = 'Menor de prueba' WHERE operacion_id = ?", id);
    await e.conductorA(1);
    await e.repartir();
    expect(await e.motivo(id)).toMatchObject({
      motivo: 'vehiculo',
      candidatos: 1,
      cercanos: { ubicacion_vieja: 1, otro_motivo: 1 },
    });
  });

  it('con_otra_oferta y ocupado', async () => {
    const e = await escenario();
    await e.conductorA(1);
    const primero = await e.pedir();
    expect(await e.vivas(primero)).toHaveLength(1);
    expect((await e.motivo(await e.pedir()))?.motivo).toBe('con_otra_oferta');
    const f = await escenario();
    const c = await f.conductorA(1);
    const suyo = await f.pedir();
    expect(await c.paso(suyo, 'aceptar')).toBe(200);
    expect((await f.motivo(await f.pedir()))?.motivo).toBe('ocupado');
  });

  it('la cuenta va por el índice de los conectados: no recorre la tabla de conductores', async () => {
    const e = await escenario();
    const { results } = await e.m.DB.prepare(`EXPLAIN QUERY PLAN ${MOTIVOS_DE_LOS_CERCANOS_SQL}`)
      .bind('moto', MIAMI, 0, 1, 0, 1, null, '-10 minutes', 'viaje')
      .all<{ detail: string }>();
    const plan = results.map((r) => r.detail);
    expect(plan.join(' | ')).toContain('repartidores_conectados_ubicacion');
    expect(plan.filter((d) => /^SCAN d\b/.test(d))).toEqual([]);
    // La pasada del reloj solo mira las ofertas abiertas, por su índice.
    const alVencer = await e.m.DB.prepare(`EXPLAIN QUERY PLAN ${OFERTA_POR_VENCER_SQL}`).all<{
      detail: string;
    }>();
    expect(alVencer.results.map((r) => r.detail).join(' | ')).toContain('ofertas_operacion_vencer');
  });

  it('sin nadie conectado cerca sigue siendo «nadie_en_el_radio»', async () => {
    const e = await escenario();
    await e.conductorA(20);
    expect((await e.motivo(await e.pedir()))?.motivo).toBe('nadie_en_el_radio');
  });
});
