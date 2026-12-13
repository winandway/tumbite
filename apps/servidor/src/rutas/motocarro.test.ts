import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { edadMinimaDe } from '../edadYDocumento';

/**
 * C-MOTOCARRO (13 dic 2026, orden de Richard por Gerencia) — Venezuela. El «motorratón» se retiró
 * (una moto pequeña es una «Moto»): lo que todavía manden las apps instaladas se guarda como moto
 * normal. En su lugar está el Motocarro, la moto de tres ruedas cerrada, con techo: se registra como
 * una moto con `carroceria = 'motocarro'` y sus puestos, hace viajes de Motocarro y pedidos de
 * Motocarga (nunca Moto con pasajero), el equipo lo ve con su nombre, y solo Venezuela lo ofrece.
 */
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const placa = () => `MR${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`;

describe('Motocarro y el motorratón retirado (C-MOTOCARRO)', () => {
  it('un motorratón que manda una app instalada se guarda como moto normal', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const rep = await m.cuenta('repartidor', 'Conductor Moto');
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      m.llamar(metodo, ruta, cuerpo, rep.token);
    const base = {
      tipo: 'moto',
      marca: 'Empire Keeway',
      modelo: 'Arsen II 150 modelo escrito',
      anio: 2015,
      color: 'Rojo',
      placaEstado: 'FL',
    };
    const r = await yo('POST', '/datos/conductor/vehiculos', {
      ...base,
      placa: placa(),
      carroceria: 'motorraton',
    });
    expect(r.estado).toBe(201);
    const fila = await m.DB.prepare('SELECT tipo, carroceria FROM vehiculos WHERE id = ?')
      .bind(r.datos.id)
      .first<{ tipo: string; carroceria: string }>();
    expect(fila).toEqual({ tipo: 'moto', carroceria: 'auto' });
    // Y al editarlo igual.
    await yo('PUT', `/datos/conductor/vehiculos/${r.datos.id}`, {
      ...base,
      placa: placa(),
      carroceria: 'motorraton',
    });
    const luego = await m.DB.prepare('SELECT carroceria FROM vehiculos WHERE id = ?')
      .bind(r.datos.id)
      .first<{ carroceria: string }>();
    expect(luego?.carroceria).toBe('auto');
  });

  it('el conductor registra su motocarro con sus puestos; sin puestos nace con tres', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const rep = await m.cuenta('repartidor', 'Conductor Motocarro');
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      m.llamar(metodo, ruta, cuerpo, rep.token);
    const base = {
      tipo: 'moto',
      marca: 'Marca escrita',
      modelo: 'Tres ruedas cerrado',
      anio: 2020,
      color: 'Blanco',
      placaEstado: 'FL',
    };
    const r = await yo('POST', '/datos/conductor/vehiculos', {
      ...base,
      placa: placa(),
      carroceria: 'motocarro',
      plazas: 4,
    });
    expect(r.estado).toBe(201);
    const fila = await m.DB.prepare('SELECT tipo, carroceria, plazas FROM vehiculos WHERE id = ?')
      .bind(r.datos.id)
      .first<{ tipo: string; carroceria: string; plazas: number }>();
    expect(fila).toEqual({ tipo: 'moto', carroceria: 'motocarro', plazas: 4 });
    const r2 = await yo('POST', '/datos/conductor/vehiculos', {
      ...base,
      placa: placa(),
      carroceria: 'motocarro',
    });
    const fila2 = await m.DB.prepare('SELECT plazas FROM vehiculos WHERE id = ?')
      .bind(r2.datos.id)
      .first<{ plazas: number }>();
    expect(fila2?.plazas).toBe(3);
  });

  it('un carro no puede ser motocarro', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const rep = await m.cuenta('repartidor', 'Conductor Carro');
    const r = await m.llamar(
      'POST',
      '/datos/conductor/vehiculos',
      {
        tipo: 'carro',
        marca: 'Toyota',
        modelo: 'Corolla',
        anio: 2018,
        color: 'Gris',
        placa: placa(),
        placaEstado: 'FL',
        carroceria: 'motocarro',
      },
      rep.token,
    );
    expect(r.estado).toBe(422);
  });

  it('un motocarro no recibe viajes de Moto con pasajero', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const cliente = await m.cuenta('cliente', 'Paula Pasajera');
    await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
    await m.llamar(
      'PUT',
      '/datos/admin/servicios/moto/zonas/US-FL-MIAMI',
      { estado: 'disponible' },
      admin.token,
    );
    await m.llamar(
      'POST',
      '/datos/admin/viajes/tarifas',
      {
        servicio: 'moto',
        zona: 'US-FL-MIAMI',
        tarifa: { base: 200, porKm: 80, porMinuto: 15, minimo: 500, porMinutoEspera: 30 },
        motivo: 'Tarifa de prueba',
      },
      admin.token,
    );
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'moto');
    await m.DB.prepare("UPDATE vehiculos SET carroceria = 'motocarro', plazas = 3 WHERE id = ?")
      .bind(c.vehiculo)
      .run();
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    );
    expect(cot.estado).toBeLessThan(300);
    const viaje = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      cliente.token,
    );
    expect(viaje.estado).toBeLessThan(300);
    expect(await c.paso(viaje.datos.viaje.id as string, 'aceptar')).not.toBe(200);
  });

  it('en Verificaciones el equipo ve el motocarro como una moto, con su marca y sus puestos', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'moto');
    await m.DB.prepare("UPDATE vehiculos SET carroceria = 'motocarro', plazas = 3 WHERE id = ?")
      .bind(c.vehiculo)
      .run();
    const r = await m.llamar(
      'GET',
      `/datos/admin/vehiculos?estado=todos&conductor=${c.id}`,
      undefined,
      admin.token,
    );
    expect(r.estado).toBe(200);
    const v = (
      r.datos.vehiculos as { id: string; tipo: string; carroceria: string; plazas: number }[]
    ).find((x) => x.id === c.vehiculo);
    expect(v).toMatchObject({ tipo: 'moto', carroceria: 'motocarro', plazas: 3 });
  });

  it('Venezuela ofrece «Motocarro» al registrar el vehículo; Estados Unidos no', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await m.llamar(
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
    const ve = await m.cuenta('repartidor', 'Conductor Caracas');
    await m.DB.prepare(
      'INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?) ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id',
    )
      .bind(ve.id, CCS.id)
      .run();
    const us = await m.cuenta('repartidor', 'Conductor Miami');
    await m.DB.prepare(
      "INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, 'US-FL-MIAMI') ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id",
    )
      .bind(us.id)
      .run();
    const pVe = await m.llamar('GET', '/datos/conductor/papeles', undefined, ve.token);
    const pUs = await m.llamar('GET', '/datos/conductor/papeles', undefined, us.token);
    expect(pVe.datos.ciudad.pais).toBe('VE');
    expect(pVe.datos.perfil.motocarro).toBe(true);
    expect(pVe.datos.perfil.motorraton).toBeUndefined();
    expect(pUs.datos.perfil.motocarro).toBe(false);
  });
});

describe('C-MOTOCARRO: la edad mínima', () => {
  it('el Motocarro pide la edad de pasajeros y sigue la que el equipo fijó para Moto', () => {
    expect(edadMinimaDe({}, { pais: 'VE', servicio: 'motocarro' })).toBe(
      edadMinimaDe({}, { pais: 'VE', servicio: 'moto' }),
    );
    // Donde los pasajeros piden más edad que los repartidores (EE. UU.: 21), el Motocarro también.
    expect(edadMinimaDe({}, { pais: 'US', servicio: 'motocarro' })).toBe(21);
    expect(edadMinimaDe({ VE: { moto: 23 } }, { pais: 'VE', servicio: 'motocarro' })).toBe(23);
    expect(
      edadMinimaDe({ VE: { moto: 23, motocarro: 22 } }, { pais: 'VE', servicio: 'motocarro' }),
    ).toBe(22);
  });
});
