import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { rutaPrecioPara } from './precioZona';
import {
  CLAVE_SEMILLA_CARRO_VIGIA,
  PRECIOS_CARRO_VIGIA,
  ZONA_CARRO_VIGIA,
  sembrarCarroVigia,
} from './semillaCarroVigia';

/**
 * C-TABULADOR-EXACTO-SERVICIO y C-PRECIOS-CARRO-VIGIA (14 dic 2026, Richard por Gerencia: «Esa lista de
 * precios… queda aprobada para que la cargue de emergencia en El Vigía») — Venezuela, El Vigía, Carro.
 *
 * 1. Una ciudad puede cobrar el tabulador EXACTO en un solo servicio: el carro de El Vigía cobra la ruta
 *    tal cual (lo que escribió el conductor), y la moto de la misma ciudad sigue con el menor entre la
 *    ruta y el calculado.
 * 2. La semilla carga UNA vez los 81 precios de carro sobre los puntos de la moto, sin tocar la moto.
 */
const SALIDA = { lat: 8.6219, lng: -71.6506 };
const LUGARES: [string, string, number, number, number][] = [
  ['Caracolí', 'Vía El Zulia', 8.7, -71.75, 1000],
  ['Mérida', 'Vía Mérida', 8.59, -71.14, 3000],
  ['Centro', 'Carreras cortas', 8.626, -71.647, 100],
];

async function conVigia() {
  const m = mundo();
  await m.llamar('GET', '/datos/salud');
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, 'El Vigía', 'VE', 'USD', 'America/Caracas', 8.6219, -71.6506, 15, 1)`,
  )
    .bind(ZONA_CARRO_VIGIA)
    .run();
  await m.DB.prepare('DELETE FROM rutas_precio_zona WHERE zona_id = ?')
    .bind(ZONA_CARRO_VIGIA)
    .run();
  await m.DB.prepare('DELETE FROM tabulador_exacto_servicio').run();
  await m.DB.prepare('DELETE FROM tabulador_ciudades').run();
  await m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVE_SEMILLA_CARRO_VIGIA).run();
  await m.DB.prepare("DELETE FROM tarifas_viaje WHERE zona_id = ? AND servicio_id = 'carro'")
    .bind(ZONA_CARRO_VIGIA)
    .run();
  await m.DB.prepare(
    `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo,
       espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
       tope_dinamico_pb, redondeo, de_prueba, motivo)
     VALUES ('t-carro-vigia', 'carro', ?, 'USD', 80, 45, 5, 217, 180, 10, 120, 100, 100, 10000, 1, 1, 'Carro')`,
  )
    .bind(ZONA_CARRO_VIGIA)
    .run();
  for (const [nombre, grupo, lat, lng, precio] of LUGARES)
    await m.DB.prepare(
      `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
         desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, grupo, revisar)
       VALUES (?, ?, 'moto', 'USD', ?, ?, 4, 'El Vigía (casco urbano)', ?, ?, 0.45, ?, ?, ?, 0)`,
    )
      .bind(
        `moto-${nombre}`,
        ZONA_CARRO_VIGIA,
        SALIDA.lat,
        SALIDA.lng,
        lat,
        lng,
        nombre,
        precio,
        grupo,
      )
      .run();
  const zona = { id: ZONA_CARRO_VIGIA };
  const ruta = (servicio: string, nombre: string) => {
    const l = LUGARES.find((x) => x[0] === nombre);
    if (!l) throw new Error(nombre);
    return rutaPrecioPara(m.DB, servicio, zona, 'USD', SALIDA, { lat: l[2], lng: l[3] });
  };
  return { m, ruta };
}

describe('C-TABULADOR-EXACTO-SERVICIO: el exacto de un solo servicio', () => {
  it('el carro cobra la ruta tal cual y la moto de la misma ciudad sigue con el menor', async () => {
    const { m, ruta } = await conVigia();
    await m.DB.prepare(
      `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
         desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, grupo, revisar)
       VALUES ('carro-caracoli', ?, 'carro', 'USD', ?, ?, 4, 'El Vigía (casco urbano)', 8.7, -71.75, 0.45,
         'Caracolí', 1600, 'Vía El Zulia', 0)`,
    )
      .bind(ZONA_CARRO_VIGIA, SALIDA.lat, SALIDA.lng)
      .run();
    // Sin la marca, ningún servicio es exacto.
    expect((await ruta('carro', 'Caracolí'))?.exacto).toBeFalsy();
    await m.DB.prepare(
      "INSERT INTO tabulador_exacto_servicio (zona_id, servicio_id, exacto) VALUES (?, 'carro', 1)",
    )
      .bind(ZONA_CARRO_VIGIA)
      .run();
    const carro = await ruta('carro', 'Caracolí');
    expect(carro?.exacto).toBe(true);
    expect(carro?.precio).toBe(1600);
    // La moto de la misma ciudad NO pasa a exacto.
    const moto = await ruta('moto', 'Caracolí');
    expect(moto?.precio).toBe(1000);
    expect(moto?.exacto).toBeFalsy();
  });
});

describe('C-PRECIOS-CARRO-VIGIA: la lista de carro aprobada el 14 dic', () => {
  it('trae los 81 lugares, sin Centro ni Av. 15 (van por la regla del kilómetro)', () => {
    expect(PRECIOS_CARRO_VIGIA.size).toBe(81);
    expect(PRECIOS_CARRO_VIGIA.has('Centro')).toBe(false);
    expect(PRECIOS_CARRO_VIGIA.has('Av. 15')).toBe(false);
    expect(PRECIOS_CARRO_VIGIA.get('Caracolí')).toBe(1600);
    expect(PRECIOS_CARRO_VIGIA.get('Mérida')).toBe(4100);
    // Ningún precio por debajo del mínimo de la ciudad (2,17).
    expect(Math.min(...PRECIOS_CARRO_VIGIA.values())).toBeGreaterThanOrEqual(217);
  });

  it('siembra una vez los precios de carro sobre los puntos de la moto, exacto solo para carro', async () => {
    const { m, ruta } = await conVigia();
    const motoAntes = await m.DB.prepare(
      "SELECT id, precio, grupo, desde_radio_km FROM rutas_precio_zona WHERE servicio_id = 'moto' ORDER BY id",
    ).all();
    const r = await sembrarCarroVigia(m.DB);
    expect(r).toMatchObject({ hecho: true, rutas: 2 });
    const carro = await m.DB.prepare(
      "SELECT hasta_nombre, precio, grupo, hasta_lat FROM rutas_precio_zona WHERE servicio_id = 'carro' ORDER BY hasta_nombre",
    ).all<{ hasta_nombre: string; precio: number; grupo: string; hasta_lat: number }>();
    expect(carro.results.map((x) => [x.hasta_nombre, x.precio, x.grupo])).toEqual([
      ['Caracolí', 1600, 'Vía El Zulia'],
      ['Mérida', 4100, 'Vía Mérida'],
    ]);
    // Exacto encendido solo para carro; la moto queda igual, fila por fila.
    expect((await ruta('carro', 'Mérida'))?.exacto).toBe(true);
    expect((await ruta('moto', 'Mérida'))?.exacto).toBeFalsy();
    const motoDespues = await m.DB.prepare(
      "SELECT id, precio, grupo, desde_radio_km FROM rutas_precio_zona WHERE servicio_id = 'moto' ORDER BY id",
    ).all();
    expect(motoDespues.results).toEqual(motoAntes.results);
    // Una segunda publicación no vuelve a sembrar.
    expect(await sembrarCarroVigia(m.DB)).toMatchObject({ hecho: false, motivo: 'ya_sembrado' });
  });

  it('lo que el equipo ya cambió en el panel no se pisa', async () => {
    const { m } = await conVigia();
    await m.DB.prepare(
      `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
         desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, grupo, revisar)
       VALUES ('carro-merida', ?, 'carro', 'USD', ?, ?, 4, 'El Vigía (casco urbano)', 8.59, -71.14, 0.45,
         'Mérida', 3900, 'Vía Mérida', 0)`,
    )
      .bind(ZONA_CARRO_VIGIA, SALIDA.lat, SALIDA.lng)
      .run();
    await m.DB.prepare(
      "INSERT INTO tabulador_exacto_servicio (zona_id, servicio_id, exacto) VALUES (?, 'carro', 0)",
    )
      .bind(ZONA_CARRO_VIGIA)
      .run();
    expect(await sembrarCarroVigia(m.DB)).toMatchObject({ hecho: true, rutas: 1 });
    const merida = await m.DB.prepare(
      "SELECT precio FROM rutas_precio_zona WHERE servicio_id = 'carro' AND hasta_nombre = 'Mérida'",
    ).all<{ precio: number }>();
    expect(merida.results).toEqual([{ precio: 3900 }]);
    const exacto = await m.DB.prepare(
      "SELECT exacto FROM tabulador_exacto_servicio WHERE servicio_id = 'carro'",
    ).first<{ exacto: number }>();
    expect(exacto?.exacto).toBe(0);
  });

  it('sin la tarifa de carro de la ciudad no escribe nada ni pone la marca', async () => {
    const { m } = await conVigia();
    await m.DB.prepare("DELETE FROM tarifas_viaje WHERE id = 't-carro-vigia'").run();
    expect(await sembrarCarroVigia(m.DB)).toMatchObject({ hecho: false, motivo: 'sin_tarifa' });
    const marca = await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_SEMILLA_CARRO_VIGIA)
      .first();
    expect(marca).toBeNull();
  });
});
