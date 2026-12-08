import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { COLUMNAS } from '../esquema';

/**
 * C-CAMIONETA (6 dic 2026, orden de Richard por Gerencia) — todos los países. La carrocería del
 * vehículo de cuatro ruedas (auto, camioneta de pasajeros, van, pick-up y camiones): se registra, el
 * equipo la corrige con auditoría, la camioneta de 6 plazas o más recibe la «Camioneta» (XL) y la
 * carga no recibe viajes de pasajeros.
 */
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const TARIFA = { base: 300, porKm: 120, porMinuto: 25, minimo: 800, porMinutoEspera: 50 };

async function ciudad(extra: object = {}) {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  await m.llamar('PUT', '/datos/admin/servicios/carro', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
    { estado: 'disponible' },
    admin.token,
  );
  const r = await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'carro',
      zona: 'US-FL-MIAMI',
      tarifa: { ...TARIFA, ...extra },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  expect(r.estado).toBeLessThan(300);
  const pedir = async (categoria = 'estandar', quien = cliente) => {
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carro', categoria, origen: ORIGEN, destino: DESTINO },
      quien.token,
    );
    expect(cot.estado).toBeLessThan(300);
    return (
      await m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
        quien.token,
      )
    ).datos.viaje.id as string;
  };
  return { m, admin, cliente, pedir };
}

const poner = (m: ReturnType<typeof mundo>, id: string, carroceria: string, plazas: number) =>
  m.DB.prepare('UPDATE vehiculos SET carroceria = ?, plazas = ? WHERE id = ?')
    .bind(carroceria, plazas, id)
    .run();

describe('Carrocería del vehículo (C-CAMIONETA)', () => {
  it('la columna llega por COLUMNAS (no por el CHECK del tipo) y nace en «auto»', async () => {
    expect(COLUMNAS).toContainEqual(['vehiculos', 'carroceria', "TEXT NOT NULL DEFAULT 'auto'"]);
    const { m } = await ciudad();
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    const v = await m.DB.prepare('SELECT carroceria FROM vehiculos WHERE id = ?')
      .bind(c.vehiculo)
      .first<{ carroceria: string }>();
    expect(v?.carroceria).toBe('auto');
  });

  it('el conductor registra una camioneta (6 plazas para pasajeros si no las dice) y un camión 350', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const rep = await m.cuenta('repartidor', 'Conductor Camioneta');
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      m.llamar(metodo, ruta, cuerpo, rep.token);
    const placa = () => `CM${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`;
    const base = { tipo: 'carro', anio: 2010, color: 'Negro', placaEstado: 'FL' };
    const a = await yo('POST', '/datos/conductor/vehiculos', {
      ...base,
      marca: 'Ford',
      modelo: 'Explorer',
      placa: placa(),
      carroceria: 'camioneta',
    });
    expect(a.estado).toBe(201);
    const b = await yo('POST', '/datos/conductor/vehiculos', {
      ...base,
      marca: 'Ford',
      modelo: 'F-350',
      placa: placa(),
      carroceria: 'camion_350',
      plazas: 3,
    });
    expect(b.estado).toBe(201);
    // Una carrocería que no existe no entra.
    const malo = await yo('POST', '/datos/conductor/vehiculos', {
      ...base,
      placa: placa(),
      carroceria: 'nave',
    });
    expect(malo.estado).toBe(400);
    const lista = (await yo('GET', '/datos/conductor/vehiculos')).datos.vehiculos as {
      id: string;
      carroceria: string;
      plazas: number;
    }[];
    expect(lista.find((v) => v.id === a.datos.id)).toMatchObject({
      carroceria: 'camioneta',
      plazas: 6,
    });
    expect(lista.find((v) => v.id === b.datos.id)).toMatchObject({
      carroceria: 'camion_350',
      plazas: 3,
    });
    // La moto no tiene carrocería de carro: queda en «auto» aunque la app mande otra.
    const moto = await yo('POST', '/datos/conductor/vehiculos', {
      tipo: 'moto',
      marca: 'Yamaha',
      modelo: 'NMAX',
      anio: 2022,
      color: 'Negro',
      placa: placa(),
      placaEstado: 'FL',
      carroceria: 'van',
    });
    expect(moto.estado).toBe(201);
    const fila = await m.DB.prepare('SELECT carroceria FROM vehiculos WHERE id = ?')
      .bind(moto.datos.id)
      .first<{ carroceria: string }>();
    expect(fila?.carroceria).toBe('auto');
    // Al corregirlo (registrado), la carrocería también se cambia.
    const editar = await yo('PUT', `/datos/conductor/vehiculos/${a.datos.id}`, {
      ...base,
      marca: 'Ford',
      modelo: 'Explorer',
      placa: placa(),
      carroceria: 'van',
      plazas: 8,
    });
    expect(editar.estado).toBe(200);
    const despues = (await yo('GET', '/datos/conductor/vehiculos')).datos.vehiculos as {
      id: string;
      carroceria: string;
    }[];
    expect(despues.find((v) => v.id === a.datos.id)?.carroceria).toBe('van');
  });

  it('la Camioneta (XL) va a una camioneta de 7 plazas, no a un camión de 8 ni a un auto de 4', async () => {
    const { m, pedir } = await ciudad({ xlPb: 15_000 });
    const auto = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    const camion = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    const camioneta = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    await poner(m, camion.vehiculo, 'camion_mudanza', 8);
    await poner(m, camioneta.vehiculo, 'camioneta', 7);
    const id = await pedir('xl');
    expect(await auto.paso(id, 'aceptar')).toBe(409);
    expect(await camion.paso(id, 'aceptar')).toBe(409);
    expect(await camioneta.paso(id, 'aceptar')).toBe(200);
  });

  it('una camioneta de 5 plazas no recibe la Camioneta (XL), pero sí el viaje normal', async () => {
    const { m, pedir } = await ciudad({ xlPb: 15_000 });
    const chica = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    await poner(m, chica.vehiculo, 'camioneta', 5);
    const xl = await pedir('xl');
    expect(await chica.paso(xl, 'aceptar')).toBe(409);
    const otro = await m.cuenta('cliente', 'Otro Pasajero');
    const normal = await pedir('estandar', otro);
    expect(await chica.paso(normal, 'aceptar')).toBe(200);
  });

  it('un vehículo de carga (pick-up o camión) no recibe viajes de pasajeros', async () => {
    const { m, pedir } = await ciudad();
    const pickup = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    await poner(m, pickup.vehiculo, 'pickup', 4);
    const id = await pedir();
    expect(await pickup.paso(id, 'aceptar')).toBe(409);
  });

  it('una pick-up doble cabina recibe viajes de pasajeros; la de cabina sencilla no', async () => {
    const { m, pedir } = await ciudad();
    const doble = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    await poner(m, doble.vehiculo, 'pickup_doble', 4);
    const id = await pedir();
    expect(await doble.paso(id, 'aceptar')).toBe(200);
  });

  it('la pick-up doble cabina se registra con 3 plazas o más; con menos el equipo recibe el motivo', async () => {
    const { m, admin } = await ciudad();
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    const corregir = (plazas: number) =>
      m.llamar(
        'PUT',
        `/datos/admin/vehiculos/${c.vehiculo}/carroceria`,
        { carroceria: 'pickup_doble', plazas },
        admin.token,
      );
    const mal = await corregir(2);
    expect(mal.estado).toBe(422);
    expect(JSON.stringify(mal.datos)).toContain('crew-cab pickup');
    expect((await corregir(4)).estado).toBe(200);
  });

  it('con un camión activo, Carro con pasajeros dice que ese vehículo no sirve', async () => {
    const { m } = await ciudad();
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    const carro = async () =>
      (
        (await m.llamar('GET', '/datos/conductor/servicios', undefined, c.token)).datos
          .servicios as { servicioId: string; puedeActivar: boolean; motivo: string }[]
      ).find((x) => x.servicioId === 'carro');
    expect((await carro())?.puedeActivar).toBe(true);
    await poner(m, c.vehiculo, 'camion_cerrado', 3);
    expect(await carro()).toMatchObject({ puedeActivar: false, motivo: 'vehiculo_incompatible' });
  });

  it('el equipo corrige la carrocería con auditoría y la aprobación no se pierde', async () => {
    const { m, admin } = await ciudad();
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    const corregir = (cuerpo: object, token = admin.token) =>
      m.llamar('PUT', `/datos/admin/vehiculos/${c.vehiculo}/carroceria`, cuerpo, token);
    // Un conductor no puede corregirla por la ruta del equipo.
    expect((await corregir({ carroceria: 'camioneta', plazas: 7 }, c.token)).estado).toBe(403);
    expect((await corregir({ carroceria: 'nave', plazas: 7 })).estado).toBe(400);
    const r = await corregir({ carroceria: 'camioneta', plazas: 7, motivo: 'Es una Explorer' });
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ carroceria: 'camioneta', plazas: 7 });
    const v = await m.DB.prepare(
      'SELECT carroceria, plazas, estado, aprobado_en FROM vehiculos WHERE id = ?',
    )
      .bind(c.vehiculo)
      .first<{ carroceria: string; plazas: number; estado: string }>();
    expect(v).toMatchObject({ carroceria: 'camioneta', plazas: 7, estado: 'aprobado' });
    const a = await m.DB.prepare(
      "SELECT actor_id, antes_json, despues_json, creado_en FROM auditoria_admin WHERE accion = 'vehiculo.carroceria' AND objeto = ?",
    )
      .bind(`vehiculo:${c.vehiculo}`)
      .first<{ actor_id: string; antes_json: string; despues_json: string; creado_en: string }>();
    expect(a?.actor_id).toBe(admin.id);
    expect(a?.creado_en).toBeTruthy();
    expect(JSON.parse(a!.antes_json)).toMatchObject({ carroceria: 'auto', plazas: 4 });
    expect(JSON.parse(a!.despues_json)).toMatchObject({
      carroceria: 'camioneta',
      plazas: 7,
      motivo: 'Es una Explorer',
    });
    // La ficha del equipo la muestra.
    const ficha = await m.llamar(
      'GET',
      `/datos/admin/vehiculos?estado=todos&conductor=${c.id}`,
      undefined,
      admin.token,
    );
    expect(ficha.datos.vehiculos[0].carroceria).toBe('camioneta');
    // Una moto no tiene carrocería de carro.
    const moto = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'moto');
    const rm = await m.llamar(
      'PUT',
      `/datos/admin/vehiculos/${moto.vehiculo}/carroceria`,
      { carroceria: 'van', plazas: 8 },
      admin.token,
    );
    expect(rm.estado).toBe(422);
  });
});
