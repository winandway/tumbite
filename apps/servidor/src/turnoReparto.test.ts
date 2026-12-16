import { afterEach, describe, expect, it, vi } from 'vitest';
import { repartirOperaciones } from './operaciones';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { mundoPago } from './pruebas/pagoComidaVe';
import { type EnEspera, POR_VUELTA, SEGUNDOS_POR_TURNO, elegirTurno } from './turnoReparto';
import { CLAVE_REPARTO_TURNOS } from './turnoReparto';

/**
 * C-TURNO-REPARTO (16 dic 2026, orden de Gerencia) — todos los países. Viajes y comida: cada espera
 * tiene su turno, la que dispara la vuelta va primero y el conductor libre recibe lo que tiene al lado.
 */
afterEach(() => vi.unstubAllGlobals());

const MINUTO = SEGUNDOS_POR_TURNO * 1000;
const fila = (zona: string, n: number, desde = 0, donde?: { lat: number; lng: number }) =>
  Array.from({ length: n }, (_, i): EnEspera => ({
    id: `${zona}-${i}`,
    zona,
    desde: `2026-12-16 10:${String(desde + i).padStart(2, '0')}:00`,
    ...donde,
  }));

describe('C-TURNO-REPARTO · el orden de una vuelta', () => {
  it('si caben todas, las mira todas y las reparte por orden de llegada, como antes', () => {
    const espera = [...fila('b', 2, 30), ...fila('a', 3)];
    const antes = ['a-0', 'a-1', 'a-2', 'b-0', 'b-1'];
    expect(elegirTurno(espera, { ahora: 0 })).toEqual(antes);
    // Aunque una la haya disparado: entra, pero quien espera desde antes elige conductor primero.
    expect(elegirTurno(espera, { primero: ['b-1'], ahora: 0 })).toEqual(antes);
  });

  it('una ciudad con muchas esperas no le quita el turno a otra', () => {
    const r = elegirTurno([...fila('a', POR_VUELTA + 10), ...fila('b', 1, 59)], { ahora: 0 });
    expect(r).toHaveLength(POR_VUELTA);
    expect(r).toContain('b-0');
  });

  it('lo que dispara la vuelta siempre entra, y lo que ya no espera no cuenta', () => {
    const r = elegirTurno(fila('a', POR_VUELTA + 5), {
      primero: ['a-24', 'otra', 'a-24'],
      ahora: 0,
    });
    expect(r).toContain('a-24');
    expect(r).not.toContain('otra');
    expect(r).toHaveLength(POR_VUELTA);
    expect(r.at(-1)).toBe('a-24'); // la más nueva de las elegidas: elige conductor la última
  });

  it('el conductor libre ve primero las de su ciudad más cercanas a él (hasta 15 km)', () => {
    const aqui = { lat: 25.76, lng: -80.19 };
    const espera = [
      ...fila('a', POR_VUELTA + 5, 0, { lat: 25.5, lng: -80.19 }),
      { id: 'cerca-2', zona: 'a', desde: '2026-12-16 11:00:00', lat: 25.78, lng: -80.19 },
      { id: 'cerca-1', zona: 'a', desde: '2026-12-16 11:01:00', lat: 25.761, lng: -80.19 },
      { id: 'otra-ciudad', zona: 'b', desde: '2026-12-16 11:02:00', lat: 25.76, lng: -80.19 },
    ];
    const r = elegirTurno(espera, { cerca: { zona: 'a', ...aqui }, ahora: 0 });
    expect(r).toEqual(expect.arrayContaining(['cerca-1', 'cerca-2']));
    expect(r.indexOf('cerca-2')).toBeLessThan(r.indexOf('cerca-1')); // por llegada
    expect(r).toHaveLength(POR_VUELTA);
  });

  it('la cercanía solo suma las del servicio del conductor', () => {
    const aqui = { lat: 25.76, lng: -80.19 };
    const espera = [
      ...fila('a', 5, 0, { lat: 25.5, lng: -80.19 }),
      { id: 'carro-cerca', zona: 'a', servicio: 'carro', desde: '2026-12-16 11:00:00', ...aqui },
      { id: 'moto-cerca', zona: 'a', servicio: 'moto', desde: '2026-12-16 11:01:00', ...aqui },
    ];
    const r = elegirTurno(espera, { cerca: { zona: 'a', servicio: 'moto', ...aqui }, ahora: 0 }, 2);
    expect(r).toEqual(['a-0', 'moto-cerca']);
  });

  it('con el interruptor apagado, las más viejas, como antes (ni las que disparan ni las cercanas)', () => {
    const aqui = { lat: 25.76, lng: -80.19 };
    const espera = [...fila('b', 3, 50), ...fila('a', POR_VUELTA + 5, 0, aqui)];
    const r = elegirTurno(espera, {
      primero: ['b-2'],
      cerca: { zona: 'b', ...aqui },
      ahora: 7 * MINUTO,
      modo: 'llegada',
    });
    expect(r).toEqual(fila('a', POR_VUELTA).map((e) => e.id));
  });

  it('con más esperas de las que caben, en pocas vueltas del reloj todas tienen su turno', () => {
    const espera = fila('a', 47);
    const vistas = new Set<string>();
    for (let k = 0; k < 3; k++)
      for (const id of elegirTurno(espera, { ahora: k * MINUTO })) vistas.add(id);
    expect(vistas.size).toBe(47);
    // Dentro del mismo minuto, la misma ventana (no depende de quién llamó).
    expect(elegirTurno(espera, { ahora: 1000 })).toEqual(elegirTurno(espera, { ahora: 2000 }));
  });
});

const CENTRO = { lat: 25.7617, lng: -80.1918, direccion: 'Centro' };
/** A unos 20 km del conductor: dentro de la ciudad, fuera del alcance de una oferta (15 km). */
const LEJOS = { lat: 25.58, lng: -80.1918, direccion: 'Lejos' };

async function viajes() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  const m = mundo({}, { host: 'staging.tumbite.com' });
  await m.llamar('GET', '/datos/version');
  const admin = await m.cuenta('admin', 'Soporte Escala');
  for (const ruta of [
    '/datos/admin/servicios/carro',
    '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
  ])
    await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'carro',
      zona: 'US-FL-MIAMI',
      tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const cond = await conductorDeMoto(m, CENTRO, 'US-FL-MIAMI', 'carro');
  const sinSenal = (si: boolean) =>
    m.DB.prepare(`UPDATE repartidores SET ubicacion_en = datetime('now', ?) WHERE usuario_id = ?`)
      .bind(si ? '-10 minutes' : '-1 seconds', cond.id)
      .run();
  let n = 0;
  const pedir = async (origen: typeof CENTRO) => {
    const c = await m.cuenta('cliente', 'Pasajera Escala');
    const destino = { ...origen, lat: origen.lat + 0.03, direccion: 'Destino' };
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carro', origen, destino },
      c.token,
    );
    const r = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      c.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
    const id = r.datos.viaje.id as string;
    // Por orden de llegada, un segundo entre una y otra (todas dentro de los 10 minutos de búsqueda).
    await m.DB.prepare("UPDATE operaciones SET creado_en = datetime('now', ?) WHERE id = ?")
      .bind(`-${300 - n++} seconds`, id)
      .run();
    return id;
  };
  const ofertas = async (id: string) =>
    Number(
      (
        await m.DB.prepare('SELECT COUNT(*) AS n FROM ofertas_operacion WHERE operacion_id = ?')
          .bind(id)
          .first<{ n: number }>()
      )?.n,
    );
  return { m, cond, pedir, ofertas, sinSenal };
}

describe('C-TURNO-REPARTO · viajes', () => {
  it('con muchos esperando lejos, el viaje que se acaba de pedir recibe al conductor de al lado', async () => {
    const { pedir, ofertas } = await viajes();
    for (let k = 0; k < POR_VUELTA; k++) await pedir(LEJOS);
    expect(await ofertas(await pedir(CENTRO))).toBe(1);
  }, 120_000);

  it('el conductor libre que pregunta por sus ofertas recibe el viaje que tiene al lado', async () => {
    const { m, cond, pedir, ofertas, sinSenal } = await viajes();
    await sinSenal(true);
    for (let k = 0; k < POR_VUELTA; k++) await pedir(LEJOS);
    const viaje = await pedir(CENTRO);
    expect(await ofertas(viaje)).toBe(0);
    await sinSenal(false);
    expect(
      (await m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, cond.token)).estado,
    ).toBe(200);
    expect(await ofertas(viaje)).toBe(1);
  }, 120_000);

  it('sin nadie que dispare la vuelta, el reloj también le da su turno', async () => {
    const { m, pedir, ofertas, sinSenal } = await viajes();
    await sinSenal(true);
    for (let k = 0; k < POR_VUELTA; k++) await pedir(LEJOS);
    const viaje = await pedir(CENTRO);
    await sinSenal(false);
    await repartirOperaciones(undefined, m.DB, fetch, { ahora: 0 });
    expect(await ofertas(viaje)).toBe(0); // esta vuelta mira a los primeros de la fila
    await repartirOperaciones(undefined, m.DB, fetch, { ahora: MINUTO });
    expect(await ofertas(viaje)).toBe(1); // la siguiente, a los que siguen
  }, 120_000);
});

describe('C-TURNO-REPARTO · el interruptor', () => {
  it('apagado, el viaje que se acaba de pedir espera su turno como antes; encendido, vuelve a entrar', async () => {
    const { m, pedir, ofertas } = await viajes();
    const admin = await m.cuenta('admin', 'Soporte Interruptor');
    const poner = (encendido: boolean) =>
      m.llamar('PUT', '/datos/admin/reparto-turnos', { encendido }, admin.token);
    expect((await poner(false)).estado).toBe(200);
    for (let k = 0; k < POR_VUELTA; k++) await pedir(LEJOS);
    const viaje = await pedir(CENTRO);
    expect(await ofertas(viaje)).toBe(0); // las más viejas, todas lejos: como antes
    expect((await poner(true)).estado).toBe(200);
    await repartirOperaciones(undefined, m.DB, fetch, { primero: [viaje], ahora: 0 });
    expect(await ofertas(viaje)).toBe(1);
  }, 120_000);

  it('el equipo lo ve y lo cambia, con su auditoría; un cliente no', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Interruptor');
    const cliente = await m.cuenta('cliente', 'Cliente de ejemplo');
    const ver = async () =>
      (await m.llamar('GET', '/datos/admin/reparto-turnos', undefined, admin.token)).datos;
    expect(await ver()).toMatchObject({ encendido: true }); // nace encendido
    const r = await m.llamar(
      'PUT',
      '/datos/admin/reparto-turnos',
      { encendido: false },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await ver()).toMatchObject({ encendido: false });
    const guardado = await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_REPARTO_TURNOS)
      .first<{ valor: string }>();
    expect(guardado?.valor).toBe('0');
    const auditoria = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'reparto_turnos.cambiar'",
    ).first<{ n: number }>();
    expect(Number(auditoria?.n)).toBe(1);
    const ajeno = await m.llamar(
      'PUT',
      '/datos/admin/reparto-turnos',
      { encendido: true },
      cliente.token,
    );
    expect(ajeno.estado).toBeGreaterThanOrEqual(401);
    expect(await ver()).toMatchObject({ encendido: false });
  });
});

describe('C-TURNO-REPARTO · comida', () => {
  it('con muchos pedidos esperando lejos, el repartidor libre recibe el que tiene al lado', async () => {
    const p = await mundoPago(true);
    const rep = await p.conductor();
    const db = p.e.m.DB;
    // Otro local de la misma ciudad, a unos 30 km: sus pedidos esperan y nadie los alcanza.
    const dueno = await p.e.m.cuenta('restaurante', 'Dueño de ejemplo');
    await db
      .prepare(
        `INSERT INTO restaurantes (id, dueno_id, nombre, lat, lng, estado, abierto, zona_id)
         SELECT 'rest-lejos', ?2, 'Local de ejemplo', lat + 0.27, lng, 'aprobado', 1, zona_id
           FROM restaurantes WHERE id = ?1`,
      )
      .bind(p.r.rid, dueno.id)
      .run();
    await db
      .prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?2)
         INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio,
                cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia,
                plan, direccion, lat, lng, zona_id, aceptado_en, pagado_en)
         SELECT 'lejos-' || i, ?1, 'rest-lejos', 'aceptado', '[]', 1000, 200, 100, 0, 100, 1400, 150, 850, 400,
                0, 0, 'basico', 'Calle de ejemplo', r.lat, r.lng, r.zona_id, datetime('now', '-20 minutes'),
                datetime('now', '-' || (30 - i) || ' minutes')
           FROM n, restaurantes r WHERE r.id = 'rest-lejos'`,
      )
      .bind(p.e.cliente.id, POR_VUELTA)
      .run();
    const id = (await p.pedir()).datos.pedidoId as string;
    expect((await p.aceptarRest(id)).estado).toBe(200);
    // C-TURNO-REPARTO · el interruptor: apagado, el pedido nuevo espera su turno como antes.
    await db
      .prepare("INSERT OR REPLACE INTO config (clave, valor) VALUES (?, '0')")
      .bind(CLAVE_REPARTO_TURNOS)
      .run();
    expect((await p.ofertas(rep)).map((o) => o.id)).not.toContain(id);
    await db.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVE_REPARTO_TURNOS).run();
    expect((await p.ofertas(rep)).map((o) => o.id)).toContain(id);
  }, 120_000);
});
