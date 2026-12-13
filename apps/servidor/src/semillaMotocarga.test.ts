import { describe, expect, it } from 'vitest';
import {
  CIUDAD_PRUEBAS_VENEZUELA as CCS,
  motocargaEntreMotoYCarro,
  type MontosTarifa,
} from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import {
  CLAVE_SEMILLA_MOTOCARGA,
  TOPE_ESCRITURAS_SEMILLA_MOTOCARGA,
  planCiudadMotocarga,
  CLAVE_RETIRO_MOTORRATON,
  CLAVE_SEMILLA_MOTOCARRO,
  retirarMotorraton,
  saludSemillaMotocarga,
  sembrarMotocarga,
  sembrarMotocarro,
} from './semillaMotocarga';

/**
 * C-MOTOCARGA (13 dic 2026, orden de Richard por Gerencia) — Venezuela. La semilla que abre Motocarga
 * y le pone su precio en cada ciudad de Venezuela con Moto abierto: punto medio entre Moto y Carro,
 * nunca igual o fuera de los dos, una sola vez y sin pisar lo del equipo.
 */
const MOTO = { base: 100, porKm: 40, porMinuto: 5, minimo: 150, porMinutoEspera: 30 };
const CARRO = { base: 200, porKm: 80, porMinuto: 10, minimo: 300, porMinutoEspera: 30 };

const fila = (servicio: string, t: MontosTarifa, moneda = 'USD') => ({
  id: `t-${servicio}`,
  servicio_id: servicio,
  zona_id: 'Z',
  moneda,
  base: t.base,
  por_km: t.porKm,
  por_minuto: t.porMinuto,
  minimo: t.minimo,
  redondeo: 1,
});
const ruta = (servicio: string, hasta: string, precio: number) => ({
  servicio_id: servicio,
  zona_id: 'Z',
  moneda: 'USD',
  desde_lat: null,
  desde_lng: null,
  desde_radio_km: null,
  desde_nombre: null,
  hasta_lat: 10.5,
  hasta_lng: -66.9,
  hasta_radio_km: 1,
  hasta_nombre: hasta,
  precio,
  precio_ida_vuelta: null,
  grupo: null,
  revisar: 0,
});

describe('C-MOTOCARGA: el plan de cada ciudad', () => {
  it('tarifa y precios fijos en el punto medio; solo los trayectos que tienen Moto y Carro', () => {
    const p = planCiudadMotocarga(
      fila('moto', MOTO),
      fila('carro', CARRO),
      [ruta('moto', 'Centro', 200), ruta('moto', 'Aeropuerto', 600)],
      [ruta('carro', 'Centro', 400)],
      [],
    );
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.tarifa).toEqual({ base: 150, porKm: 60, porMinuto: 8, minimo: 225 });
    expect(p.rutas.map((r) => [r.hasta_nombre, r.precio, r.servicio_id])).toEqual([
      ['Centro', 300, 'motocarga'],
    ]);
  });

  it('no siembra donde Moto no es más barata que Carro, ni sin una de las dos', () => {
    expect(planCiudadMotocarga(fila('moto', CARRO), fila('carro', MOTO), [], [], []).ok).toBe(
      false,
    );
    expect(planCiudadMotocarga(fila('moto', MOTO), fila('carro', MOTO), [], [], []).ok).toBe(false);
    expect(planCiudadMotocarga(undefined, fila('carro', CARRO), [], [], []).ok).toBe(false);
    expect(planCiudadMotocarga(fila('moto', MOTO), undefined, [], [], []).ok).toBe(false);
    expect(
      planCiudadMotocarga(fila('moto', MOTO), fila('carro', CARRO, 'VES'), [], [], []).ok,
    ).toBe(false);
  });

  it('un trayecto que ya tiene precio de Motocarga no se repite', () => {
    const p = planCiudadMotocarga(
      fila('moto', MOTO),
      fila('carro', CARRO),
      [ruta('moto', 'Centro', 200)],
      [ruta('carro', 'Centro', 400)],
      [ruta('motocarga', 'centro', 280)],
    );
    expect(p.ok && p.rutas.length).toBe(0);
  });
});

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const r = await m.llamar(
    'POST',
    '/datos/admin/viajes/ciudades',
    {
      servicio: 'moto',
      zona: {
        id: CCS.id,
        nombre: CCS.nombre,
        lat: CCS.lat,
        lng: CCS.lng,
        radioKm: CCS.radioKm,
        zonaHoraria: CCS.zonaHoraria,
      },
      motivo: 'Ciudad de pruebas de Moto en Venezuela',
    },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  for (const [servicio, tarifa] of [
    ['moto', MOTO],
    ['carro', CARRO],
  ] as const) {
    const t = await m.llamar(
      'POST',
      '/datos/admin/viajes/tarifas',
      { servicio, zona: CCS.id, tarifa, motivo: 'Tarifa de prueba' },
      admin.token,
    );
    expect(t.estado, JSON.stringify(t.datos)).toBeLessThan(300);
  }
  await m.DB.prepare(
    "UPDATE servicios_zona SET estado = 'disponible' WHERE servicio_id = 'moto' AND zona_id = ?",
  )
    .bind(CCS.id)
    .run();
  for (const [servicio, precio] of [
    ['moto', 200],
    ['carro', 400],
  ] as const)
    await m.DB.prepare(
      `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, hasta_lat, hasta_lng, hasta_radio_km,
         hasta_nombre, precio, creada_por, actualizada_por)
       VALUES (?, ?, ?, 'USD', 10.49, -66.88, 1, 'Plaza Venezuela', ?, 'prueba', 'prueba')`,
    )
      .bind(`r-${servicio}`, CCS.id, servicio, precio)
      .run();
  const tarifaDe = (servicio: string) =>
    m.DB.prepare('SELECT * FROM tarifas_viaje WHERE zona_id = ? AND servicio_id = ? AND activa = 1')
      .bind(CCS.id, servicio)
      .first<{
        base: number;
        por_km: number;
        por_minuto: number;
        minimo: number;
        moneda: string;
      }>();
  return { m, admin, tarifaDe };
}

const montos = (t: { base: number; por_km: number; por_minuto: number; minimo: number }) => ({
  base: t.base,
  porKm: t.por_km,
  porMinuto: t.por_minuto,
  minimo: t.minimo,
});

describe('C-MOTOCARGA: la semilla en la base', () => {
  it('pone la tarifa de Motocarga entre Moto y Carro, sus precios fijos, y la abre en la ciudad', async () => {
    const e = await escenario();
    // La base recién creada la soltó (no había ciudades): corre ahora.
    const r = await sembrarMotocarga(e.m.DB);
    expect(r).not.toBeNull();
    expect(r?.ciudades.map((c) => c.zona)).toContain(CCS.id);
    expect(r?.escrituras).toBeLessThanOrEqual(TOPE_ESCRITURAS_SEMILLA_MOTOCARGA);
    const moto = await e.tarifaDe('moto');
    const carro = await e.tarifaDe('carro');
    const mc = await e.tarifaDe('motocarga');
    expect(mc).not.toBeNull();
    expect(mc?.moneda).toBe(moto?.moneda);
    // El candado: Motocarga nunca igual o más barata que Moto, nunca igual o más cara que Carro.
    expect(motocargaEntreMotoYCarro(montos(moto!), montos(mc!), montos(carro!))).toBe(true);
    expect(mc!.minimo).toBeGreaterThan(moto!.minimo);
    expect(mc!.minimo).toBeLessThan(carro!.minimo);
    const precio = await e.m.DB.prepare(
      "SELECT precio, creada_por FROM rutas_precio_zona WHERE servicio_id = 'motocarga' AND zona_id = ?",
    )
      .bind(CCS.id)
      .all<{ precio: number; creada_por: string }>();
    expect(precio.results).toEqual([{ precio: 300, creada_por: 'C-MOTOCARGA' }]);
    const abierta = await e.m.DB.prepare(
      "SELECT estado FROM servicios_zona WHERE servicio_id = 'motocarga' AND zona_id = ?",
    )
      .bind(CCS.id)
      .first<{ estado: string }>();
    expect(abierta?.estado).toBe('disponible');
    expect(await saludSemillaMotocarga(e.m.DB)).toBe('ok');
  });

  it('correrla otra vez no duplica nada ni pisa lo que el equipo cambió', async () => {
    const e = await escenario();
    await sembrarMotocarga(e.m.DB);
    await e.m.DB.prepare(
      "UPDATE tarifas_viaje SET minimo = 260 WHERE servicio_id = 'motocarga' AND zona_id = ?",
    )
      .bind(CCS.id)
      .run();
    expect(await sembrarMotocarga(e.m.DB)).toBeNull();
    // Aunque la marca se borre, no crea otra tarifa ni otra ruta.
    await e.m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVE_SEMILLA_MOTOCARGA).run();
    await sembrarMotocarga(e.m.DB);
    const n = await e.m.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM tarifas_viaje WHERE servicio_id = 'motocarga' AND activa = 1) AS t,
              (SELECT COUNT(*) FROM rutas_precio_zona WHERE servicio_id = 'motocarga') AS r,
              (SELECT minimo FROM tarifas_viaje WHERE servicio_id = 'motocarga' AND activa = 1) AS minimo`,
    ).first<{ t: number; r: number; minimo: number }>();
    expect(n).toEqual({ t: 1, r: 1, minimo: 260 });
  });

  it('suma Motocarga a la apertura de Venezuela si Moto ya está abierto', async () => {
    const e = await escenario();
    const apertura = {
      servicios: ['moto', 'carro'],
      solicitudMarca: 'VE-2026-PRUEBA',
      abiertoPor: 'prueba',
      abiertoEn: '2026-12-13',
      nota: '',
    };
    await e.m.DB.prepare(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('pasajeros_pais:VE', ?)",
    )
      .bind(JSON.stringify(apertura))
      .run();
    const r = await sembrarMotocarga(e.m.DB);
    expect(r?.aperturas).toEqual(['VE']);
    const v = await e.m.DB.prepare(
      "SELECT valor FROM config WHERE clave = 'pasajeros_pais:VE'",
    ).first<{
      valor: string;
    }>();
    expect(JSON.parse(String(v?.valor)).servicios).toEqual(['moto', 'carro', 'motocarga']);
  });
});

/**
 * C-MOTOCARRO (13 dic 2026, orden de Richard por Gerencia) — Venezuela. La misma semilla para el
 * Motocarro (tres ruedas cerrada, con pasajeros): su tarifa de punto medio, sus precios fijos y su
 * apertura en la ciudad, con su propia marca; y el retiro del motorratón (pasa a moto normal).
 */
describe('C-MOTOCARRO: la semilla del Motocarro y el retiro del motorratón', () => {
  it('pone la tarifa del Motocarro entre Moto y Carro, sus precios fijos, y lo abre en la ciudad', async () => {
    const e = await escenario();
    const r = await sembrarMotocarro(e.m.DB);
    expect(r?.ciudades.map((c) => c.zona)).toContain(CCS.id);
    const moto = await e.tarifaDe('moto');
    const carro = await e.tarifaDe('carro');
    const mr = await e.tarifaDe('motocarro');
    expect(mr).not.toBeNull();
    expect(motocargaEntreMotoYCarro(montos(moto!), montos(mr!), montos(carro!))).toBe(true);
    const precio = await e.m.DB.prepare(
      "SELECT precio, creada_por FROM rutas_precio_zona WHERE servicio_id = 'motocarro' AND zona_id = ?",
    )
      .bind(CCS.id)
      .all<{ precio: number; creada_por: string }>();
    expect(precio.results).toEqual([{ precio: 300, creada_por: 'C-MOTOCARRO' }]);
    // Lleva pasajeros: se abre porque tiene el piso de requisitos de pasajeros.
    const abierta = await e.m.DB.prepare(
      "SELECT estado FROM servicios_zona WHERE servicio_id = 'motocarro' AND zona_id = ?",
    )
      .bind(CCS.id)
      .first<{ estado: string }>();
    expect(abierta?.estado).toBe('disponible');
    expect(await saludSemillaMotocarga(e.m.DB, CLAVE_SEMILLA_MOTOCARRO)).toBe('ok');
    // La Motocarga sigue con su propia marca: una no tapa a la otra.
    expect(await sembrarMotocarga(e.m.DB)).not.toBeNull();
    expect(await sembrarMotocarro(e.m.DB)).toBeNull();
  });

  it('el motorratón pasa a moto normal una sola vez', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const rep = await m.cuenta('repartidor', 'Conductor Moto');
    await m.DB.prepare(
      `INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, carroceria)
       VALUES ('v-mr', ?, 'moto', 'Empire', 'Arsen', 'Rojo', 'MR123', 'motorraton')`,
    )
      .bind(rep.id)
      .run();
    await m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVE_RETIRO_MOTORRATON).run();
    expect(await retirarMotorraton(m.DB)).toBe(1);
    const v = await m.DB.prepare(
      "SELECT tipo, carroceria FROM vehiculos WHERE id = 'v-mr'",
    ).first();
    expect(v).toEqual({ tipo: 'moto', carroceria: 'auto' });
    expect(await retirarMotorraton(m.DB)).toBeNull();
  });
});
