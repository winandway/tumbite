import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';

/**
 * C-MOTORRATON (9 dic 2026, orden de Richard por Gerencia) — Venezuela. La moto pequeña tipo scooter
 * («motorratón») se registra como una moto con la marca `carroceria = 'motorraton'`: recibe viajes
 * de Moto, el equipo la ve y la verifica como una moto, y solo Venezuela la ofrece al registrarse.
 */
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const placa = () => `MR${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`;

describe('Motorratón (C-MOTORRATON)', () => {
  it('el conductor registra su motorratón: queda como moto con su marca, y se puede volver a moto', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const rep = await m.cuenta('repartidor', 'Conductor Motorratón');
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      m.llamar(metodo, ruta, cuerpo, rep.token);
    const base = {
      tipo: 'moto',
      // Un modelo que ninguna lista conoce: siempre se puede escribir a mano.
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
    const fila = await m.DB.prepare('SELECT tipo, carroceria, modelo FROM vehiculos WHERE id = ?')
      .bind(r.datos.id)
      .first<{ tipo: string; carroceria: string; modelo: string }>();
    expect(fila).toEqual({
      tipo: 'moto',
      carroceria: 'motorraton',
      modelo: 'Arsen II 150 modelo escrito',
    });
    const lista = (await yo('GET', '/datos/conductor/vehiculos')).datos.vehiculos as {
      id: string;
      tipo: string;
      carroceria: string;
    }[];
    expect(lista.find((v) => v.id === r.datos.id)).toMatchObject({
      tipo: 'moto',
      carroceria: 'motorraton',
    });
    // Al corregirlo como moto normal (sin la marca) deja de ser motorratón.
    const editar = await yo('PUT', `/datos/conductor/vehiculos/${r.datos.id}`, {
      ...base,
      placa: placa(),
    });
    expect(editar.estado).toBe(200);
    const luego = await m.DB.prepare('SELECT carroceria FROM vehiculos WHERE id = ?')
      .bind(r.datos.id)
      .first<{ carroceria: string }>();
    expect(luego?.carroceria).toBe('auto');
    // Y otra vez motorratón.
    await yo('PUT', `/datos/conductor/vehiculos/${r.datos.id}`, {
      ...base,
      placa: placa(),
      carroceria: 'motorraton',
    });
    const otraVez = await m.DB.prepare('SELECT carroceria FROM vehiculos WHERE id = ?')
      .bind(r.datos.id)
      .first<{ carroceria: string }>();
    expect(otraVez?.carroceria).toBe('motorraton');
  });

  it('un carro no puede ser motorratón', async () => {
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
        carroceria: 'motorraton',
      },
      rep.token,
    );
    expect(r.estado).toBe(422);
  });

  it('el motorratón recibe viajes de Moto como cualquier moto', async () => {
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
    await m.DB.prepare("UPDATE vehiculos SET carroceria = 'motorraton' WHERE id = ?")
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
    expect(await c.paso(viaje.datos.viaje.id as string, 'aceptar')).toBe(200);
  });

  it('en Verificaciones el equipo ve el motorratón como una moto, con su marca', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'moto');
    await m.DB.prepare("UPDATE vehiculos SET carroceria = 'motorraton' WHERE id = ?")
      .bind(c.vehiculo)
      .run();
    const r = await m.llamar(
      'GET',
      `/datos/admin/vehiculos?estado=todos&conductor=${c.id}`,
      undefined,
      admin.token,
    );
    expect(r.estado).toBe(200);
    const v = (r.datos.vehiculos as { id: string; tipo: string; carroceria: string }[]).find(
      (x) => x.id === c.vehiculo,
    );
    expect(v).toMatchObject({ tipo: 'moto', carroceria: 'motorraton' });
  });

  it('Venezuela ofrece «Motorratón» al registrar el vehículo; Estados Unidos no', async () => {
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
    expect(pVe.datos.perfil.motorraton).toBe(true);
    expect(pUs.datos.perfil.motorraton).toBe(false);
  });
});
