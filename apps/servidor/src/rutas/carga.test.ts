import { olvidarQuienLoTome } from '../servicioSinOferta';
import { describe, expect, it } from 'vitest';
import { COLUMNAS } from '../esquema';
import { abrible } from '../pasajerosPais';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { repartirOperaciones } from '../operaciones';

/**
 * C-CARGA (8 dic 2026, orden de Richard: «que quede funcional… todo lo de los camiones») — todos
 * los países. Fletes y mudanzas con precio fijo por vehículo y ayudantes, sobre el circuito de envíos.
 * Ficha: docs/investigaciones-rea/2026-12-08-carga-y-mudanzas.md.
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
  descripcion: 'Una nevera y un sofá',
  tamano: 'grande',
  valorDeclarado: 50_000,
  destinatario: { nombre: 'Lucía Destino', telefono: '3055550177' },
  sinProhibidos: true,
};
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42,
  0x60, 0x82,
]);

async function encender(host = 'staging.tumbite.com', tarifa: object = TARIFA) {
  const m = mundo({}, { host });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Mudanza');
  const s = await m.llamar(
    'PUT',
    '/datos/admin/servicios/carga',
    { estado: 'disponible' },
    admin.token,
  );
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
  const cotizar = (cuerpo: object = {}, quien = cliente) =>
    m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carga', origen: ORIGEN, destino: DESTINO, ...cuerpo },
      quien.token,
    );
  const pedir = async (cuerpo: object = {}, quien = cliente) => {
    const cot = await cotizar(cuerpo, quien);
    expect(cot.estado).toBeLessThan(300);
    const r = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo', paquete: CARGA },
      quien.token,
    );
    expect(r.estado).toBe(201);
    return r.datos.viaje.id as string;
  };
  return { m, admin, cliente, estado: s.estado, tarifa: t, cotizar, pedir };
}

const poner = (m: ReturnType<typeof mundo>, id: string, carroceria: string, aceptaMenores = 1) =>
  m.DB.prepare('UPDATE vehiculos SET carroceria = ?, plazas = 2, acepta_menores = ? WHERE id = ?')
    .bind(carroceria, aceptaMenores, id)
    .run();

const ofertasDe = async (m: ReturnType<typeof mundo>, token: string) =>
  (await m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, token)).datos
    .ofertas as { operacionId: string; categoria: string; ayudantes: number }[];

describe('Divoox Carga (C-CARGA)', () => {
  it('las columnas nuevas llegan por COLUMNAS y Venezuela puede abrirse; Estados Unidos no', () => {
    expect(COLUMNAS).toContainEqual(['tarifas_viaje', 'cargo_ayudante', 'INTEGER']);
    expect(COLUMNAS).toContainEqual(['viajes', 'ayudantes', 'INTEGER NOT NULL DEFAULT 0']);
    expect(abrible('carga', 'VE')).toBe(true);
    expect(abrible('carga', 'US')).toBe(false);
  });

  it('en producción no se enciende sin abrir el país', async () => {
    expect((await encender('divoox.com')).estado).not.toBe(200);
  });

  it('cada vehículo cotiza con su factor y los ayudantes suman su monto', async () => {
    const e = await encender();
    expect(e.tarifa.estado).toBeLessThan(300);
    const pick = (await e.cotizar()).datos;
    expect(pick.cotizacion.vehiculoCarga).toBe('pickup');
    expect(pick.cotizacion.ayudantes).toBe(0);
    // La lista de vehículos con su precio, del más chico al más grande.
    const lista = pick.cotizacion.opcionesCarga as { vehiculo: string; total: number }[];
    expect(lista.map((o) => o.vehiculo)).toEqual([
      'pickup',
      'van',
      'camion_350',
      'camion_cerrado',
      'camion_mudanza',
    ]);
    for (let i = 1; i < lista.length; i++)
      expect(lista[i]!.total).toBeGreaterThan(lista[i - 1]!.total);
    expect(lista[0]!.total).toBe(pick.cotizacion.total);
    // Dos ayudantes en el camión 350: su precio más 2 × 5 dólares.
    const camion = (await e.cotizar({ vehiculo: 'camion_350', ayudantes: 2 })).datos.cotizacion;
    const sinAyuda = lista.find((o) => o.vehiculo === 'camion_350')!.total;
    expect(camion.total).toBe(sinAyuda + 1000);
    expect(camion.desglose).toMatchObject({
      ayudantes: 1000,
      ayudantesN: 2,
      vehiculoCarga: 'camion_350',
    });
    // Más de 3 ayudantes no se aceptan.
    expect((await e.cotizar({ ayudantes: 4 })).estado).toBe(400);
  });

  it('sumar ayudantes no se avisa como «el precio cambió»', async () => {
    const e = await encender();
    const sin = (await e.cotizar({ vehiculo: 'camion_350', ayudantes: 0 })).datos.cotizacion;
    const con = (await e.cotizar({ vehiculo: 'camion_350', ayudantes: 2 })).datos.cotizacion;
    expect(con.total).toBeGreaterThan(sin.total);
    expect(con.precioCambio).toBe(false);
    expect(con.totalAnterior).toBeUndefined();
  });

  it('una tarifa de Carga guardada sin «valor máximo» no deja la ciudad con el tope de un paquete', async () => {
    const sinTope = { ...TARIFA, valorMaximo: undefined };
    const e = await encender('staging.tumbite.com', sinTope);
    // La carga de ejemplo vale 500 dólares: con el tope de paquete (100) no se podía pedir.
    await e.pedir();
  });

  it('un vehículo sin factor en la ciudad no se ofrece ni se cotiza', async () => {
    const sinMudanza: Partial<typeof TARIFA> = { ...TARIFA };
    delete sinMudanza.cargaMudanzaPb;
    const e = await encender('staging.tumbite.com', sinMudanza);
    const r = await e.cotizar({ vehiculo: 'camion_mudanza' });
    expect(r.estado).toBe(409);
    const lista = (await e.cotizar()).datos.cotizacion.opcionesCarga as { vehiculo: string }[];
    expect(lista.map((o) => o.vehiculo)).not.toContain('camion_mudanza');
  });

  it('el pedido llega al vehículo pedido o a uno más grande; nunca a uno más chico ni a un auto', async () => {
    const e = await encender();
    const auto = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    const pickup = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    const camion = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    await poner(e.m, pickup.vehiculo, 'pickup');
    await poner(e.m, camion.vehiculo, 'camion_350');
    const id = await e.pedir({ vehiculo: 'camion_350', ayudantes: 1 });
    expect(await auto.paso(id, 'aceptar')).toBe(409);
    expect(await pickup.paso(id, 'aceptar')).toBe(409);
    const oferta = (await ofertasDe(e.m, camion.token)).find((o) => o.operacionId === id);
    expect(oferta).toMatchObject({ categoria: 'camion_350', ayudantes: 1 });
    expect(await camion.paso(id, 'aceptar')).toBe(200);
  });

  it('un camión más grande recibe una pick-up, salvo que su conductor lo haya apagado', async () => {
    const e = await encender();
    const grande = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    await poner(e.m, grande.vehiculo, 'camion_mudanza', 0);
    const id = await e.pedir();
    expect(await grande.paso(id, 'aceptar')).toBe(409);
    await poner(e.m, grande.vehiculo, 'camion_mudanza', 1);
    await e.m.DB.prepare(
      "UPDATE ofertas_operacion SET expira_en = datetime('now', '-1 minute')",
    ).run();
    await repartirOperaciones(undefined, e.m.DB);
    expect(await grande.paso(id, 'aceptar')).toBe(200);
  });

  it('de punta a punta: foto de la carga al recoger y PIN de quien recibe para entregar', async () => {
    const e = await encender();
    const cond = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    await poner(e.m, cond.vehiculo, 'van');
    const id = await e.pedir({ vehiculo: 'van', ayudantes: 2 });
    const actual = (
      await e.m.llamar('GET', '/datos/viajes/actual?servicio=carga', undefined, e.cliente.token)
    ).datos;
    expect(actual.viaje.id).toBe(id);
    const pin = actual.paquete.pinEntrega as string;
    expect(await cond.paso(id, 'aceptar')).toBe(200);
    const enCurso = (
      await e.m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, cond.token)
    ).datos.operacion;
    expect(enCurso).toMatchObject({ servicio_id: 'carga', categoria: 'van', ayudantes: 2 });
    expect(await cond.paso(id, 'llegue')).toBe(200);
    expect(await cond.paso(id, 'iniciar', {})).toBe(409);
    const foto = await e.m.crudo(`/datos/conductor/operaciones/${id}/foto-paquete`, {
      method: 'POST',
      headers: { authorization: `Bearer ${cond.token}`, 'content-type': 'image/png' },
      body: PNG as BodyInit,
    });
    expect(foto.status).toBe(201);
    expect(await cond.paso(id, 'iniciar', {})).toBe(200);
    expect(await cond.paso(id, 'terminar', { pinEntrega: pin })).toBe(200);
    const fin = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token)).datos;
    expect(fin.viaje.estado).toBe('terminado');
  });

  it('un conductor con pick-up puede activar Carga; con un auto, no', async () => {
    const e = await encender();
    const c = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    // Los papeles del vehículo no son lo que se prueba aquí.
    await e.m.DB.prepare(
      "DELETE FROM servicio_vehiculo_requisitos WHERE servicio_id = 'carga'",
    ).run();
    const carga = async () =>
      (
        (await e.m.llamar('GET', '/datos/conductor/servicios', undefined, c.token)).datos
          .servicios as { servicioId: string; puedeActivar: boolean; motivo: string }[]
      ).find((x) => x.servicioId === 'carga');
    expect(await carga()).toMatchObject({ puedeActivar: false, motivo: 'vehiculo_incompatible' });
    await poner(e.m, c.vehiculo, 'pickup');
    expect((await carga())?.puedeActivar).toBe(true);
  });

  it('sin ningún camión en la ciudad, un auto no hace que se ofrezca Carga (C-CARGA-PILOTO)', async () => {
    const e = await encender();
    const c = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    const carga = async () =>
      (
        (await e.m.llamar('GET', `/datos/servicios?lat=${ORIGEN.lat}&lng=${ORIGEN.lng}`)).datos
          .servicios as { id: string; estado: string }[]
      ).find((x) => x.id === 'carga')?.estado;
    // El conductor del ayudante tiene un auto: nadie puede llevar un flete.
    expect(await carga()).toBe('no_disponible_zona');
    await poner(e.m, c.vehiculo, 'camion_350');
    // C-QUIEN-LO-TOME-CACHE: el cliente lo ve al pasar el minuto que se recuerda la respuesta.
    olvidarQuienLoTome(e.m.DB);
    expect(await carga()).toBe('disponible');
  });

  it('el equipo ve Carga en la ficha de quien tiene camión y lo habilita (C-CARGA-PILOTO)', async () => {
    const e = await encender();
    const camion = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    const auto = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carga');
    await poner(e.m, camion.vehiculo, 'camion_350');
    await e.m.DB.prepare('DELETE FROM habilitaciones').run();
    const ficha = async (id: string) =>
      (
        await e.m.llamar(
          'GET',
          `/datos/admin/conductores/${id}/pasajeros`,
          undefined,
          e.admin.token,
        )
      ).datos.servicios as { servicioId: string; tieneVehiculo: boolean }[];
    const delCamion = (await ficha(camion.id)).find((x) => x.servicioId === 'carga');
    expect(delCamion).toMatchObject({ tieneVehiculo: true, habilitacionGuardada: null });
    expect((await ficha(auto.id)).map((x) => x.servicioId)).not.toContain('carga');
  });
});
