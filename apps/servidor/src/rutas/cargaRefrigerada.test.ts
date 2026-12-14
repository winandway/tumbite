import { describe, expect, it } from 'vitest';
import { factorRefrigeradoDesdeCava, PROPUESTAS_REFRIGERADO_SOBRE_CAVA } from '@tumbite/compartido';
import { COLUMNAS } from '../esquema';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';

/**
 * C-CARGA-REFRIGERADA (13 dic 2026, orden de Richard por la gerente de operaciones de Valencia) —
 * todos los países. El camión refrigerado es un vehículo de Carga: la ciudad lo ofrece solo con su
 * factor en la tarifa, el cliente dice a qué temperatura va y qué mercancía es, y el pedido SOLO lo
 * recibe un camión refrigerado aprobado (nunca la cava seca del mismo tamaño ni uno más grande).
 */
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de carga' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Punto de descarga' };
const TARIFA = {
  base: 400,
  porKm: 70,
  porMinuto: 8,
  minimo: 800,
  valorMaximo: 200_000,
  cargaVanPb: 12_500,
  carga350Pb: 19_000,
  cargaCerradoPb: 23_000,
  cargaMudanzaPb: 31_000,
  cargoAyudante: 500,
};
const CARGA = {
  descripcion: 'Cajas de pollo y queso',
  tamano: 'grande',
  valorDeclarado: 50_000,
  destinatario: { nombre: 'Lucía Destino', telefono: '3055550177' },
  sinProhibidos: true,
};
const FRIO = { rango: 'congelado', mercancia: 'pollo_pescado' };

async function encender(tarifa: object) {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Frío');
  await m.llamar('PUT', '/datos/admin/servicios/carga', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    '/datos/admin/servicios/carga/zonas/US-FL-MIAMI',
    { estado: 'disponible' },
    admin.token,
  );
  const t = await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'carga', zona: 'US-FL-MIAMI', tarifa, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  expect(t.estado).toBeLessThan(300);
  const cotizar = (cuerpo: object = {}) =>
    m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carga', origen: ORIGEN, destino: DESTINO, ...cuerpo },
      cliente.token,
    );
  const pedir = async (cuerpo: object, paquete: object) => {
    const cot = await cotizar(cuerpo);
    expect(cot.estado).toBeLessThan(300);
    return m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo', paquete },
      cliente.token,
    );
  };
  return { m, admin, cliente, cotizar, pedir };
}

const poner = (m: ReturnType<typeof mundo>, id: string, carroceria: string, aceptaMenores = 1) =>
  m.DB.prepare('UPDATE vehiculos SET carroceria = ?, plazas = 2, acepta_menores = ? WHERE id = ?')
    .bind(carroceria, aceptaMenores, id)
    .run();

const REFRIGERADO = factorRefrigeradoDesdeCava(TARIFA.cargaCerradoPb, 13_000);

describe('C-CARGA-REFRIGERADA', () => {
  it('las columnas nuevas llegan por COLUMNAS', () => {
    expect(COLUMNAS).toContainEqual(['tarifas_viaje', 'carga_refrigerado_pb', 'INTEGER']);
    expect(COLUMNAS).toContainEqual(['envios_persona', 'frio_rango', 'TEXT']);
    expect(COLUMNAS).toContainEqual(['envios_persona', 'frio_mercancia', 'TEXT']);
  });

  it('las tres propuestas de precio salen de la cava de la ciudad (más caras que ella)', () => {
    expect(PROPUESTAS_REFRIGERADO_SOBRE_CAVA).toEqual([11_500, 13_000, 14_500]);
    expect(factorRefrigeradoDesdeCava(23_000, 13_000)).toBe(29_900);
    for (const p of PROPUESTAS_REFRIGERADO_SOBRE_CAVA)
      expect(factorRefrigeradoDesdeCava(23_000, p)).toBeGreaterThan(23_000);
  });

  it('sin su factor la ciudad no ofrece el refrigerado; con él, cotiza entre la cava y la mudanza', async () => {
    const sin = await encender(TARIFA);
    expect((await sin.cotizar({ vehiculo: 'camion_refrigerado' })).estado).toBe(409);
    const lista0 = (await sin.cotizar()).datos.cotizacion.opcionesCarga as { vehiculo: string }[];
    expect(lista0.map((o) => o.vehiculo)).not.toContain('camion_refrigerado');

    const con = await encender({ ...TARIFA, cargaRefrigeradoPb: REFRIGERADO });
    const lista = (await con.cotizar()).datos.cotizacion.opcionesCarga as {
      vehiculo: string;
      total: number;
    }[];
    const precio = (v: string) => lista.find((o) => o.vehiculo === v)!.total;
    expect(precio('camion_refrigerado')).toBeGreaterThan(precio('camion_cerrado'));
    // La tarifa guardada devuelve el factor (el panel lo muestra y lo puede cambiar).
    const t = await con.m.DB.prepare(
      "SELECT carga_refrigerado_pb FROM tarifas_viaje WHERE servicio_id = 'carga' AND activa = 1",
    ).first<{ carga_refrigerado_pb: number }>();
    expect(t?.carga_refrigerado_pb).toBe(REFRIGERADO);
  });

  it('pedir carga refrigerada exige la temperatura y la mercancía, y se guardan', async () => {
    const e = await encender({ ...TARIFA, cargaRefrigeradoPb: REFRIGERADO });
    const sinFrio = await e.pedir({ vehiculo: 'camion_refrigerado' }, CARGA);
    expect(sinFrio.estado).toBe(422);
    expect(JSON.stringify(sinFrio.datos)).toMatch(/temperatura|temperature/);
    // Un valor fuera de la lista no pasa.
    const malo = await e.pedir(
      { vehiculo: 'camion_refrigerado' },
      { ...CARGA, frio: { rango: 'tibio', mercancia: 'carnes' } },
    );
    expect(malo.estado).toBe(400);
    const r = await e.pedir({ vehiculo: 'camion_refrigerado' }, { ...CARGA, frio: FRIO });
    expect(r.estado).toBe(201);
    const fila = await e.m.DB.prepare(
      'SELECT frio_rango, frio_mercancia FROM envios_persona WHERE operacion_id = ?',
    )
      .bind(r.datos.viaje.id)
      .first();
    expect(fila).toEqual({ frio_rango: 'congelado', frio_mercancia: 'pollo_pescado' });
    // El cliente lo ve en su envío.
    const actual = (
      await e.m.llamar('GET', '/datos/viajes/actual?servicio=carga', undefined, e.cliente.token)
    ).datos;
    expect(actual.paquete.frio).toEqual(FRIO);
  });

  it('en una carga seca, el frío que llegue no se guarda', async () => {
    const e = await encender({ ...TARIFA, cargaRefrigeradoPb: REFRIGERADO });
    const r = await e.pedir({ vehiculo: 'camion_cerrado' }, { ...CARGA, frio: FRIO });
    expect(r.estado).toBe(201);
    const fila = await e.m.DB.prepare(
      'SELECT frio_rango FROM envios_persona WHERE operacion_id = ?',
    )
      .bind(r.datos.viaje.id)
      .first();
    expect(fila).toEqual({ frio_rango: null });
  });

  it('solo un camión refrigerado recibe la carga en frío; la cava y la mudanza, nunca', async () => {
    const e = await encender({ ...TARIFA, cargaRefrigeradoPb: REFRIGERADO });
    const cava = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    const mudanza = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    const frio = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    await poner(e.m, cava.vehiculo, 'camion_cerrado');
    await poner(e.m, mudanza.vehiculo, 'camion_mudanza');
    await poner(e.m, frio.vehiculo, 'camion_refrigerado');
    const r = await e.pedir({ vehiculo: 'camion_refrigerado' }, { ...CARGA, frio: FRIO });
    const id = r.datos.viaje.id as string;
    expect(await cava.paso(id, 'aceptar')).toBe(409);
    expect(await mudanza.paso(id, 'aceptar')).toBe(409);
    const ofertas = (
      await e.m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, frio.token)
    ).datos.ofertas as { operacionId: string; categoria: string; frio: unknown }[];
    expect(ofertas.find((o) => o.operacionId === id)).toMatchObject({
      categoria: 'camion_refrigerado',
      frio: FRIO,
    });
    expect(await frio.paso(id, 'aceptar')).toBe(200);
    const enCurso = (
      await e.m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, frio.token)
    ).datos.operacion;
    expect(enCurso).toMatchObject({
      categoria: 'camion_refrigerado',
      frio_rango: 'congelado',
      frio_mercancia: 'pollo_pescado',
    });
  });

  it('un camión refrigerado sin aprobar no recibe la carga en frío', async () => {
    const e = await encender({ ...TARIFA, cargaRefrigeradoPb: REFRIGERADO });
    const frio = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    await poner(e.m, frio.vehiculo, 'camion_refrigerado');
    // Vencido (sus papeles se vencieron): ya no está aprobado.
    await e.m.DB.prepare("UPDATE vehiculos SET estado = 'vencido' WHERE id = ?")
      .bind(frio.vehiculo)
      .run();
    const r = await e.pedir({ vehiculo: 'camion_refrigerado' }, { ...CARGA, frio: FRIO });
    expect(await frio.paso(r.datos.viaje.id, 'aceptar')).toBe(409);
  });

  it('el refrigerado sí lleva carga seca de su tamaño (como la cava)', async () => {
    const e = await encender({ ...TARIFA, cargaRefrigeradoPb: REFRIGERADO });
    const frio = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    await poner(e.m, frio.vehiculo, 'camion_refrigerado');
    const r = await e.pedir({ vehiculo: 'camion_cerrado' }, CARGA);
    expect(await frio.paso(r.datos.viaje.id, 'aceptar')).toBe(200);
  });
});

describe('C-CARGA-REFRIGERADA: sus papeles', () => {
  it('el camión refrigerado no se aprueba sin la foto del equipo de frío y el permiso sanitario', async () => {
    const e = await encender({ ...TARIFA, cargaRefrigeradoPb: REFRIGERADO });
    const frio = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    // Un vehículo nuevo de este conductor, en revisión, con sus papeles de carro aprobados.
    const vid = 'v-frio-nuevo';
    await e.m.DB.prepare(
      `INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, carroceria, plazas, estado)
       SELECT ?, conductor_id, 'carro', 'Marca', 'Cava', 'Blanco', 'FRIO02', 'FL', 'camion_refrigerado', 2, 'registrado'
         FROM vehiculos WHERE id = ?`,
    )
      .bind(vid, frio.vehiculo)
      .run();
    for (const tipo of ['registro', 'seguro', 'foto_frente', 'foto_placa', 'foto_interior'])
      await e.m.DB.prepare(
        "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES (?, ?, ?, 'k', 'aprobado')",
      )
        .bind(`${vid}-${tipo}`, vid, tipo)
        .run();
    const aprobar = () =>
      e.m.llamar(
        'PUT',
        `/datos/admin/vehiculos/${vid}`,
        { estado: 'aprobado', motivo: 'Todo en orden' },
        e.admin.token,
      );
    const sin = await aprobar();
    expect(sin.estado).toBe(422);
    expect(sin.datos.faltaParaAprobar).toEqual(['foto_equipo_frio', 'permiso_sanitario']);
    for (const tipo of ['foto_equipo_frio', 'permiso_sanitario'])
      await e.m.DB.prepare(
        "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES (?, ?, ?, 'k', 'aprobado')",
      )
        .bind(`${vid}-${tipo}`, vid, tipo)
        .run();
    expect((await aprobar()).estado).toBe(200);
  });

  it('el equipo no cambia a refrigerado un camión aprobado sin sus papeles de frío', async () => {
    const e = await encender({ ...TARIFA, cargaRefrigeradoPb: REFRIGERADO });
    const cava = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    await poner(e.m, cava.vehiculo, 'camion_cerrado');
    const r = await e.m.llamar(
      'PUT',
      `/datos/admin/vehiculos/${cava.vehiculo}/carroceria`,
      { carroceria: 'camion_refrigerado', plazas: 2 },
      e.admin.token,
    );
    expect(r.estado).toBe(409);
  });

  it('la ficha de Verificaciones muestra sus dos papeles y el equipo los puede pedir de nuevo', async () => {
    const e = await encender({ ...TARIFA, cargaRefrigeradoPb: REFRIGERADO });
    const frio = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    await poner(e.m, frio.vehiculo, 'camion_refrigerado');
    await e.m.DB.prepare(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES ('d-frio', ?, 'foto_equipo_frio', 'k', 'pendiente')",
    )
      .bind(frio.vehiculo)
      .run();
    const ficha = await e.m.llamar(
      'GET',
      `/datos/admin/conductores/${frio.id}/kyc`,
      undefined,
      e.admin.token,
    );
    expect(ficha.estado).toBe(200);
    const docs = new Map(
      (ficha.datos.documentos as { clave: string; estado: string }[]).map((d) => [
        d.clave,
        d.estado,
      ]),
    );
    expect(docs.get('foto_equipo_frio')).toBe('revision');
    expect(docs.get('permiso_sanitario')).toBe('falta');
    const pedido = await e.m.llamar(
      'POST',
      `/datos/admin/conductores/${frio.id}/kyc/pedido`,
      { clave: 'permiso_sanitario', motivo: 'El permiso está vencido' },
      e.admin.token,
    );
    expect(pedido.estado).toBe(200);
  });

  it('una cava seca no muestra papeles de frío en su ficha', async () => {
    const e = await encender({ ...TARIFA, cargaRefrigeradoPb: REFRIGERADO });
    const cava = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    await poner(e.m, cava.vehiculo, 'camion_cerrado');
    const ficha = await e.m.llamar(
      'GET',
      `/datos/admin/conductores/${cava.id}/kyc`,
      undefined,
      e.admin.token,
    );
    const claves = (ficha.datos.documentos as { clave: string }[]).map((d) => d.clave);
    expect(claves).not.toContain('foto_equipo_frio');
    expect(claves).not.toContain('permiso_sanitario');
  });

  it('Driver sube los dos papeles nuevos', async () => {
    const e = await encender({ ...TARIFA, cargaRefrigeradoPb: REFRIGERADO });
    const frio = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    for (const tipo of ['foto_equipo_frio', 'permiso_sanitario']) {
      const r = await e.m.crudo(
        `/datos/conductor/vehiculos/${frio.vehiculo}/documentos?tipo=${tipo}`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${frio.token}`, 'content-type': 'image/png' },
          body: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
        },
      );
      expect(r.status).toBe(201);
    }
  });
});
