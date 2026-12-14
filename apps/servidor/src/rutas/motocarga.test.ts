import { olvidarQuienLoTome } from '../servicioSinOferta';
import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrible } from '../pasajerosPais';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { esperadoDeFoto } from '../verificacionIa';

/**
 * C-MOTOCARGA (13 dic 2026, orden de Richard por Gerencia) — Venezuela. La moto de tres ruedas con
 * cajón de carga se registra como una moto con la marca `carroceria = 'motocarga'`; su servicio
 * «motocarga» tiene su propia tarifa y solo le llega a una motocarga. Una motocarga no lleva pasajeros
 * de Moto.
 */
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de carga' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Punto de entrega' };
const placa = () => `MC${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`;
const CARGA = {
  descripcion: 'Diez cajas y una silla',
  tamano: 'grande',
  valorDeclarado: 20_000,
  destinatario: { nombre: 'Lucía Destino', telefono: '3055550177' },
  sinProhibidos: true,
};
const TARIFA = { base: 150, porKm: 60, porMinuto: 8, minimo: 225, porMinutoEspera: 30 };

const ponerMotocarga = (m: ReturnType<typeof mundo>, vehiculo: string) =>
  m.DB.prepare("UPDATE vehiculos SET carroceria = 'motocarga' WHERE id = ?").bind(vehiculo).run();

async function encender() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Envío');
  for (const s of ['motocarga', 'moto']) {
    await m.llamar('PUT', `/datos/admin/servicios/${s}`, { estado: 'disponible' }, admin.token);
    await m.llamar(
      'PUT',
      `/datos/admin/servicios/${s}/zonas/US-FL-MIAMI`,
      { estado: 'disponible' },
      admin.token,
    );
    const t = await m.llamar(
      'POST',
      '/datos/admin/viajes/tarifas',
      { servicio: s, zona: 'US-FL-MIAMI', tarifa: TARIFA, motivo: 'Tarifa de prueba' },
      admin.token,
    );
    expect(t.estado, JSON.stringify(t.datos)).toBeLessThan(300);
  }
  const pedir = async (servicio: 'motocarga' | 'moto') => {
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio, origen: ORIGEN, destino: DESTINO },
      cliente.token,
    );
    expect(cot.estado, JSON.stringify(cot.datos)).toBeLessThan(300);
    const r = await m.llamar(
      'POST',
      '/datos/viajes',
      {
        cotizacionId: cot.datos.cotizacion.id,
        metodoPago: 'efectivo',
        ...(servicio === 'motocarga' ? { paquete: CARGA } : {}),
      },
      cliente.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    return r.datos.viaje.id as string;
  };
  return { m, admin, cliente, pedir };
}

describe('Motocarga (C-MOTOCARGA)', () => {
  it('solo Venezuela puede abrir Motocarga', () => {
    expect(abrible('motocarga', 'VE')).toBe(true);
    expect(abrible('motocarga', 'US')).toBe(false);
  });

  it('el conductor registra su motocarga: queda como moto con su marca; un carro no puede serlo', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const rep = await m.cuenta('repartidor', 'Conductor Motocarga');
    const base = {
      marca: 'Empire Keeway',
      modelo: 'Motocarga 200',
      anio: 2020,
      color: 'Rojo',
      placaEstado: 'FL',
    };
    const r = await m.llamar(
      'POST',
      '/datos/conductor/vehiculos',
      { ...base, tipo: 'moto', placa: placa(), carroceria: 'motocarga' },
      rep.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const fila = await m.DB.prepare('SELECT tipo, carroceria FROM vehiculos WHERE id = ?')
      .bind(r.datos.id)
      .first<{ tipo: string; carroceria: string }>();
    expect(fila).toEqual({ tipo: 'moto', carroceria: 'motocarga' });
    const carro = await m.llamar(
      'POST',
      '/datos/conductor/vehiculos',
      { ...base, tipo: 'carro', placa: placa(), carroceria: 'motocarga' },
      rep.token,
    );
    expect(carro.estado).toBe(422);
  });

  it('un pedido de Motocarga solo le llega a una motocarga, no a una moto', async () => {
    const e = await encender();
    const moto = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'motocarga');
    const mc = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'motocarga');
    await ponerMotocarga(e.m, mc.vehiculo);
    const id = await e.pedir('motocarga');
    expect(await moto.paso(id, 'aceptar')).toBe(409);
    expect(await mc.paso(id, 'aceptar')).toBe(200);
  });

  it('una motocarga no recibe viajes de pasajeros de Moto', async () => {
    const e = await encender();
    const mc = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'moto');
    await ponerMotocarga(e.m, mc.vehiculo);
    const moto = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'moto');
    const id = await e.pedir('moto');
    expect(await mc.paso(id, 'aceptar')).toBe(409);
    expect(await moto.paso(id, 'aceptar')).toBe(200);
  });

  it('sin ninguna motocarga en la ciudad, Motocarga no se le ofrece al cliente (C-SERVICIO-SIN-OFERTA)', async () => {
    const e = await encender();
    const c = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'motocarga');
    const estado = async () =>
      (
        (await e.m.llamar('GET', `/datos/servicios?lat=${ORIGEN.lat}&lng=${ORIGEN.lng}`)).datos
          .servicios as { id: string; estado: string }[]
      ).find((x) => x.id === 'motocarga')?.estado;
    expect(await estado()).not.toBe('disponible');
    await ponerMotocarga(e.m, c.vehiculo);
    // C-QUIEN-LO-TOME-CACHE: el cliente lo ve al pasar el minuto que se recuerda la respuesta.
    olvidarQuienLoTome(e.m.DB);
    expect(await estado()).toBe('disponible');
  });

  it('la lectura de la foto acepta una motocarga vista como moto o como carro', () => {
    expect(esperadoDeFoto('foto_frente', 'moto', 'motocarga')).toEqual(['moto', 'carro']);
    expect(esperadoDeFoto('foto_lado', 'moto', 'motocarga')).toEqual(['moto', 'carro']);
    expect(esperadoDeFoto('foto_frente', 'moto', 'auto')).toEqual(['moto']);
  });

  it('Venezuela ofrece «Motocarga» al registrar el vehículo; Estados Unidos no', async () => {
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
    const pVe = await m.llamar('GET', '/datos/conductor/papeles', undefined, ve.token);
    const pUs = await m.llamar('GET', '/datos/conductor/papeles', undefined, us.token);
    expect(pVe.datos.perfil.motocarga).toBe(true);
    expect(pUs.datos.perfil.motocarga).toBe(false);
  });
});
