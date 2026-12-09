import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  cotizarViaje,
  estimarRuta,
  leerTabulador,
  llanoLugar,
  type TarifaViaje,
} from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import {
  MARCA_SEMILLA_SECTORES,
  calibrarTarifa,
  sembrarTabuladorSectores,
} from './tabuladorSectores';
import {
  NUCLEO_ALTA_VISTA,
  TABULADOR_GUAYANA_8DIC,
  ZONA_GUAYANA_SECTORES as GUAYANA,
  ZONA_UPATA as UPATA,
} from './tabuladorSectoresGuayana';

/**
 * C-TABULADOR-SECTORES (8 dic 2026, orden de Richard: «que los precios sean exactos y serios») —
 * Venezuela, Ciudad Guayana (VE-BOL-GUAYANA) y Upata (VE-BOL-UPATA). Un viaje desde el núcleo de Alta
 * Vista hasta un sector cobra EXACTAMENTE el precio del tabulador (también de vuelta), uno por zona y
 * Upata; lo que no está en la tabla cobra la tarifa por km calibrada con el tabulador; un punto por
 * revisar no cobra fijo; y la tabla se edita desde el superadmin.
 */
const TARIFAS_PRODUCCION: Record<'moto' | 'carro', Partial<TarifaViaje>> = {
  // Las de producción el 8 dic 2026, antes de calibrar.
  moto: { base: 50, porKm: 22, porMinuto: 3, minimo: 100 },
  carro: { base: 150, porKm: 45, porMinuto: 6, minimo: 250 },
};
const ALTA_VISTA = { lat: 8.2952, lng: -62.7351, direccion: 'Alta Vista' };
const punto = (nombre: string) => {
  const s = TABULADOR_GUAYANA_8DIC.find((x) => x.nombre === nombre);
  if (!s) throw new Error(`no está ${nombre}`);
  // Un poco corrido del punto del sector (una casa del sector, no su centro).
  return { lat: s.lat + 0.0012, lng: s.lng - 0.0009, direccion: nombre };
};

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajera Guayana');
  for (const [id, nombre, lat, lng, radio] of [
    [GUAYANA, 'Puerto Ordaz y San Félix (Ciudad Guayana)', 8.296, -62.711, 30],
    [UPATA, 'Upata', 8.0086, -62.3989, 15],
  ] as const)
    await m.DB.prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, ?, 'VE', 'USD', 'America/Caracas', ?, ?, ?, 1)`,
    )
      .bind(id, nombre, lat, lng, radio)
      .run();
  for (const servicio of ['moto', 'carro'] as const) {
    await m.llamar(
      'PUT',
      `/datos/admin/servicios/${servicio}`,
      { estado: 'disponible' },
      admin.token,
    );
    for (const zona of [GUAYANA, UPATA]) {
      await m.llamar(
        'PUT',
        `/datos/admin/servicios/${servicio}/zonas/${zona}`,
        { estado: 'disponible' },
        admin.token,
      );
      const r = await m.llamar(
        'POST',
        '/datos/admin/viajes/tarifas',
        { servicio, zona, tarifa: TARIFAS_PRODUCCION[servicio], motivo: 'Tarifa de prueba' },
        admin.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    }
  }
  // La migración de arranque de las pruebas pudo correrla antes de que las ciudades tuvieran tarifa.
  await m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(MARCA_SEMILLA_SECTORES).run();
  await m.DB.prepare('DELETE FROM tabulador_ciudades').run();
  await m.DB.prepare('DELETE FROM lugares_propios').run();
  await m.DB.prepare('DELETE FROM rutas_precio_zona WHERE zona_id IN (?, ?)')
    .bind(GUAYANA, UPATA)
    .run();
  const cotizar = async (
    servicio: 'moto' | 'carro',
    origen: { lat: number; lng: number; direccion: string },
    destino: { lat: number; lng: number; direccion: string },
  ) => {
    const r = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio, origen, destino },
      cliente.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    return r.datos.cotizacion as { total: number; precioZona?: boolean };
  };
  return { m, admin, cliente, cotizar };
}

describe('C-TABULADOR-SECTORES · el tabulador de Ciudad Guayana cobra exacto', () => {
  it('el tabulador cargado es el mismo que trajo el equipo (33 recorridos, mismos precios y zonas)', () => {
    const texto = readFileSync(
      join(import.meta.dirname, '..', '..', '..', 'docs', 'tabuladores', 'guayana-2026-12-08.txt'),
      'utf8',
    );
    const { sectores, errores } = leerTabulador(texto);
    expect(errores).toEqual([]);
    expect(sectores).toHaveLength(33);
    expect(TABULADOR_GUAYANA_8DIC).toHaveLength(33);
    for (const s of sectores) {
      const cargado = TABULADOR_GUAYANA_8DIC.find(
        (x) =>
          llanoLugar(x.nombre) === llanoLugar(s.nombre) ||
          (x.otros ?? []).some((o) => llanoLugar(o) === llanoLugar(s.nombre)),
      );
      expect(cargado, s.nombre).toBeDefined();
      expect([cargado?.zona, cargado?.moto, cargado?.carro], s.nombre).toEqual([
        s.zona,
        s.moto,
        s.carro,
      ]);
    }
  });

  it('un viaje desde Alta Vista cobra el precio del tabulador, uno por zona y Upata, de ida y de vuelta', async () => {
    const e = await escenario();
    expect(await sembrarTabuladorSectores(e.m.DB)).not.toBeNull();
    const casos: [string, number, number][] = [
      ['Villa Asia', 140, 250], // Zona 1
      ['Unare II', 200, 350], // Zona 2
      ['Core 8', 500, 750], // Zona 3
      ['Las casitas Core 8', 400, 600], // Zona 3, a 1,4 km de Core 8: gana el sector más cercano
      ['UD-145', 450, 650], // Zona 4
      ['Moscú', 570, 830], // Zona 4
      ['Upata', 2000, 2500], // Zona 5 (otra ciudad)
    ];
    for (const [sector, moto, carro] of casos) {
      const ida = await e.cotizar('moto', ALTA_VISTA, punto(sector));
      expect([sector, ida.total, ida.precioZona]).toEqual([sector, moto, true]);
      expect([sector, (await e.cotizar('carro', ALTA_VISTA, punto(sector))).total]).toEqual([
        sector,
        carro,
      ]);
      // De vuelta, el mismo precio (en Upata lo cobra la ruta de Upata).
      expect([sector, (await e.cotizar('moto', punto(sector), ALTA_VISTA)).total]).toEqual([
        sector,
        moto,
      ]);
    }
    // Más caro que la tarifa por km: igual se cobra el del tabulador (ya no «el menor»).
    const villaBahia = await e.cotizar('moto', ALTA_VISTA, punto('Villa Bahía'));
    expect(villaBahia.total).toBe(400);
    // A Upata desde cualquier punto de Guayana (San Félix), y de Upata a San Félix: el del tabulador.
    expect((await e.cotizar('carro', punto('San Félix centro'), punto('Upata'))).total).toBe(2500);
    expect(
      (
        await e.cotizar(
          'moto',
          { lat: 8.0101, lng: -62.4003, direccion: 'Upata' },
          punto('San Félix centro'),
        )
      ).total,
    ).toBe(2000);
  });

  it('un punto por revisar no cobra fijo y lo que no está en la tabla cobra la tarifa calibrada', async () => {
    const e = await escenario();
    await sembrarTabuladorSectores(e.m.DB);
    const cuchivero = await e.cotizar('moto', ALTA_VISTA, punto('Puerto Ordaz centro (Cuchivero)'));
    // Su punto (a 1,2 km de Alta Vista) cae en el núcleo: cobra lo de Alta Vista, nunca los 6,00 $.
    expect(cuchivero.total).toBe(130);
    // Unare II → Core 8 no está en la tabla: la tarifa nueva de la ciudad, calibrada.
    const fila = await e.m.DB.prepare(
      "SELECT base, por_km, por_minuto, minimo, factor_calle_pb, velocidad_kmh, redondeo, cargo_fijo, tope_dinamico_pb FROM tarifas_viaje WHERE zona_id = ? AND servicio_id = 'moto' AND activa = 1",
    )
      .bind(GUAYANA)
      .first<Record<string, number>>();
    expect(fila?.base).not.toBe(TARIFAS_PRODUCCION.moto.base);
    expect(fila?.minimo).toBe(130);
    const t = {
      base: Number(fila?.base),
      porKm: Number(fila?.por_km),
      porMinuto: Number(fila?.por_minuto),
      minimo: Number(fila?.minimo),
      factorCallePb: Number(fila?.factor_calle_pb),
      velocidadKmh: Number(fila?.velocidad_kmh),
      redondeo: Number(fila?.redondeo),
      cargoFijo: Number(fila?.cargo_fijo),
      topeDinamicoPb: Number(fila?.tope_dinamico_pb),
    } as TarifaViaje;
    const o = punto('Unare II');
    const d = punto('Core 8');
    const libre = await e.cotizar('moto', o, d);
    expect(libre.precioZona).toBeFalsy();
    expect(libre.total).toBe(cotizarViaje(t, estimarRuta(t, o, d)).total);
  });

  it('la tarifa calibrada se parece al tabulador más que la de antes (sobre todo el carro)', () => {
    const base = {
      factorCallePb: 13_000,
      velocidadKmh: 24,
      redondeo: 1,
      cargoFijo: 0,
      topeDinamicoPb: 10_000,
    };
    const puntos = (v: 'moto' | 'carro') =>
      TABULADOR_GUAYANA_8DIC.filter((s) => !s.revisar && !s.desdeTodaLaCiudad).map((s) => ({
        punto: s,
        precio: s[v],
      }));
    for (const v of ['moto', 'carro'] as const) {
      const c = calibrarTarifa(
        { ...base, ...TARIFAS_PRODUCCION[v] } as TarifaViaje,
        NUCLEO_ALTA_VISTA,
        puntos(v),
      );
      expect(c).not.toBeNull();
      expect(c!.despues.errorMedio).toBeLessThanOrEqual(c!.antes.errorMedio);
      if (v === 'carro') expect(c!.despues.errorMedio * 2).toBeLessThan(c!.antes.errorMedio);
    }
  });

  it('el buscador de destino sugiere los sectores por su nombre (también con otro nombre)', async () => {
    const e = await escenario();
    await sembrarTabuladorSectores(e.m.DB);
    for (const [escrito, sale] of [
      ['Core 8', 'Core 8'],
      ['UD-145', 'UD-145'],
      ['Las casita core 8', 'Las casitas Core 8'],
      ['Villa Aponwao', 'Villa Aponguao'],
    ] as const) {
      const r = await e.m.llamar(
        'GET',
        `/datos/lugares/sugerencias?q=${encodeURIComponent(escrito)}&lat=${ALTA_VISTA.lat}&lng=${ALTA_VISTA.lng}`,
        undefined,
        e.cliente.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      const nombres = (r.datos.sugerencias as { principal: string }[]).map((x) => x.principal);
      expect(nombres, escrito).toContain(sale);
    }
  });

  it('el superadmin ve la tabla, cambia un precio, importa un sector nuevo y la otra ciudad no se toca', async () => {
    const e = await escenario();
    await sembrarTabuladorSectores(e.m.DB);
    const v = await e.m.llamar(
      'GET',
      `/datos/admin/tabulador/sectores?zona=${GUAYANA}`,
      undefined,
      e.admin.token,
    );
    expect(v.estado).toBe(200);
    expect(v.datos.exacto).toBe(true);
    expect(v.datos.sectores).toHaveLength(33);
    const core = (
      v.datos.sectores as { nombre: string; zona: number; moto: { precio: number } }[]
    ).find((s) => s.nombre === 'Core 8');
    expect([core?.zona, core?.moto.precio]).toEqual([3, 500]);
    // Cambiar un precio desde la tabla.
    const put = await e.m.llamar(
      'PUT',
      '/datos/admin/tabulador/sectores',
      { zona: GUAYANA, sectores: [{ nombre: 'Core 8', zona: 3, moto: 520, carro: 750 }] },
      e.admin.token,
    );
    expect(put.estado, JSON.stringify(put.datos)).toBe(200);
    expect(put.datos.resumen).toMatchObject({ cambiados: 1, nuevos: 0 });
    expect((await e.cotizar('moto', ALTA_VISTA, punto('Core 8'))).total).toBe(520);
    // Importar: la vista dice qué cambia sin guardar; un sector sin punto queda por revisar.
    const vista = await e.m.llamar(
      'POST',
      '/datos/admin/tabulador/sectores/vista',
      {
        zona: GUAYANA,
        texto: 'Core 8 · Zona 3 · 8 a 14 km · moto $5,00 · carro $7,50\nSector Nuevo;2;1,80;3,10',
      },
      e.admin.token,
    );
    expect(vista.estado).toBe(200);
    expect(
      (vista.datos.filas as { nombre: string; estado: string; sinPunto: boolean }[]).map((f) => [
        f.nombre,
        f.estado,
        f.sinPunto,
      ]),
    ).toEqual([
      ['Core 8', 'cambia', false],
      ['Sector Nuevo', 'nuevo', true],
    ]);
    expect((await e.cotizar('moto', ALTA_VISTA, punto('Core 8'))).total).toBe(520);
    // Una ciudad sin tabulador exacto sigue igual (Upata solo tiene su viaje a Guayana).
    const otra = await e.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM tabulador_ciudades WHERE zona_id NOT IN (?, ?)',
    )
      .bind(GUAYANA, UPATA)
      .first<{ n: number }>();
    expect(otra?.n).toBe(0);
  });

  it('la semilla corre una sola vez y apaga las rutas de vuelta escritas aparte', async () => {
    const e = await escenario();
    await e.m.DB.prepare(
      `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
         desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, grupo)
       VALUES ('vieja', ?, 'moto', 'USD', 8.22756, -62.82941, 0.8, 'Core 8', 8.29503, -62.73533, 2,
         'Alta Vista · desde Core 8', 260, 'Zona 3 · 8 a 14 km')`,
    )
      .bind(GUAYANA)
      .run();
    expect(await sembrarTabuladorSectores(e.m.DB)).not.toBeNull();
    expect(await sembrarTabuladorSectores(e.m.DB)).toBeNull();
    const vieja = await e.m.DB.prepare(
      "SELECT activa FROM rutas_precio_zona WHERE id = 'vieja'",
    ).first<{
      activa: number;
    }>();
    expect(vieja?.activa).toBe(0);
    expect((await e.cotizar('moto', punto('Core 8'), ALTA_VISTA)).total).toBe(500);
  });
});
