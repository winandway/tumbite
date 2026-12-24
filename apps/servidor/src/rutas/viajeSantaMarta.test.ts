import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TarifaViaje } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { conductorListoEn } from '../pruebas/motoVe';

/**
 * C-COLOMBIA-APAGADA-HASTA-LA-ORDEN (24 dic 2026) — Colombia. Ensayo LOCAL del primer viaje completo
 * de Santa Marta con el motor real del servidor: base de prueba en memoria, datos ficticios, sin
 * proveedor de pago ni mapa externo. No abre nada en producción ni en el sitio de pruebas.
 *
 * La tarifa es de ENSAYO (pesos enteros): la tarifa real sale del estudio del mercado de Santa Marta
 * y la aprueba Richard antes de abrir.
 */
afterEach(() => vi.unstubAllGlobals());

const TARIFA_ENSAYO: TarifaViaje = {
  base: 2500,
  porKm: 900,
  porMinuto: 150,
  minimo: 5000,
  esperaGratisS: 180,
  porMinutoEspera: 200,
  cancelacionGratisS: 120,
  cargoCancelacion: 2000,
  cargoNoSePresento: 2000,
  topeDinamicoPb: 10_000,
  redondeo: 100,
  cargoFijo: 0,
  esperaParadaGratisS: 120,
  factorCallePb: 13_000,
  velocidadKmh: 22,
};
// Los mismos datos del piloto (packages/compartido/src/pilotoSantaMarta.ts), que no se exporta al público.
const santaMarta = {
  id: 'CO-MAG-SANTA-MARTA',
  nombre: 'Santa Marta',
  lat: 11.24348,
  lng: -74.20835,
};
const CENTRO = { lat: santaMarta.lat, lng: santaMarta.lng, direccion: 'Centro de Santa Marta' };
const DESTINO = { lat: 11.232, lng: -74.2, direccion: 'Destino de ensayo' };

async function escenario() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.hacerDueno(admin.id);
  const cliente = await m.cuenta('cliente', 'Pasajero Ejemplo');
  return { m, admin, cliente, aStripe: [] as { url: string; cuerpo: string }[] };
}
const abrir = (e: Awaited<ReturnType<typeof escenario>>, tarifa?: TarifaViaje) =>
  e.m.llamar(
    'POST',
    '/datos/admin/viajes/ciudades',
    {
      servicio: 'moto',
      zona: {
        id: santaMarta.id,
        nombre: santaMarta.nombre,
        lat: santaMarta.lat,
        lng: santaMarta.lng,
        radioKm: 3,
        zonaHoraria: 'America/Bogota',
      },
      ...(tarifa ? { tarifa } : {}),
      motivo: 'Ensayo local del piloto privado',
    },
    e.admin.token,
  );

describe('C-PAIS-SIN-PERFIL-NO-ABRE-VIAJES', { timeout: 120_000 }, () => {
  it('un país sin perfil propio no abre una ciudad de viajes aunque llegue con tarifa', async () => {
    const e = await escenario();
    const r = await e.m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      {
        servicio: 'moto',
        zona: {
          id: 'CL-RM-ENSAYO',
          nombre: 'Ciudad de ensayo',
          lat: -33.45,
          lng: -70.66,
          radioKm: 3,
          zonaHoraria: 'America/Santiago',
        },
        tarifa: TARIFA_ENSAYO,
        motivo: 'Ensayo local',
      },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(422);
    expect(r.datos.campo).toBe('zona');
    expect(
      await e.m.DB.prepare("SELECT count(*) AS n FROM zonas WHERE pais = 'CL'").first('n'),
    ).toBe(0);
  });

  it('el conductor colombiano registra su vehículo con placa nacional, sin pedirle un estado', async () => {
    const e = await escenario();
    expect((await abrir(e, TARIFA_ENSAYO)).estado).toBe(201);
    const rep = await e.m.cuenta('repartidor', 'Conductor Ejemplo');
    expect(
      (await e.m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: santaMarta.id }, rep.token))
        .estado,
    ).toBe(200);
    const v = await e.m.llamar(
      'POST',
      '/datos/conductor/vehiculos',
      {
        tipo: 'moto',
        marca: 'Motos Divoox',
        modelo: 'M150',
        anio: 2023,
        color: 'Negro',
        placa: 'ABC12D',
      },
      rep.token,
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(201);
  });
});

describe('Santa Marta: primer viaje completo de ensayo', { timeout: 120_000 }, () => {
  it('sin tarifa escrita, Santa Marta no abre: no hereda la tarifa de otro país', async () => {
    const e = await escenario();
    const r = await abrir(e);
    expect(r.estado).toBe(422);
    expect(r.datos.campo).toBe('tarifa');
    expect(
      await e.m.DB.prepare('SELECT count(*) AS n FROM zonas WHERE id = ?')
        .bind(santaMarta.id)
        .first('n'),
    ).toBe(0);
  });

  it('abre en pesos y hora de Bogotá, cotiza, despacha, el conductor completa y la comisión queda en pesos', async () => {
    const e = await escenario();
    const r = await abrir(e, TARIFA_ENSAYO);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(
      await e.m.DB.prepare('SELECT pais, moneda, zona_horaria FROM zonas WHERE id = ?')
        .bind(santaMarta.id)
        .first(),
    ).toEqual({ pais: 'CO', moneda: 'COP', zona_horaria: 'America/Bogota' });

    const cot = await e.m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: CENTRO, destino: DESTINO },
      e.cliente.token,
    );
    expect(cot.estado, JSON.stringify(cot.datos)).toBe(201);
    const c = cot.datos.cotizacion;
    expect(c.moneda).toBe('COP');
    expect(c.total).toBeGreaterThanOrEqual(TARIFA_ENSAYO.minimo);
    expect(c.total % 100).toBe(0);
    // Piloto privado: solo efectivo. Nada de Venezuela ni de Estados Unidos se cuela en Colombia.
    expect(c.metodosPago).toEqual(['efectivo']);
    expect(c.tasaLocal ?? null).toBeNull();

    const conductor = await conductorListoEn(e, {
      zonaId: santaMarta.id,
      origen: CENTRO,
      saldo: 0,
      nombre: 'Conductor Ejemplo',
    });
    // El conductor recarga su saldo en pesos en un punto de venta (el camino en efectivo del piloto).
    const SALDO = 20_000;
    const equipo = conductor.equipo;
    const encender = await equipo('PUT', '/datos/admin/paises/CO', {
      recargasPuntoVentaActivas: true,
    });
    expect(encender.estado, JSON.stringify(encender.datos)).toBe(200);
    const punto = await equipo('POST', '/datos/admin/puntos-venta', {
      nombre: 'Punto de ensayo Santa Marta',
      pais: 'CO',
      moneda: 'COP',
      usuarioId: e.admin.id,
    });
    expect(punto.estado, JSON.stringify(punto.datos)).toBe(201);
    const fondo = await equipo('POST', `/datos/admin/puntos-venta/${punto.datos.punto.id}/fondo`, {
      monto: SALDO,
      comprobante: 'ensayo-santa-marta-1',
    });
    expect(fondo.estado, JSON.stringify(fondo.datos)).toBeLessThan(300);
    const codigo = await equipo('POST', '/datos/punto-venta/codigos', { monto: SALDO });
    expect(codigo.estado, JSON.stringify(codigo.datos)).toBeLessThan(300);
    const recarga = await conductor.yo('POST', '/datos/repartidor/recargar', {
      codigo: codigo.datos.codigo,
    });
    expect(recarga.estado, JSON.stringify(recarga.datos)).toBe(200);

    const v = await e.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: c.id, metodoPago: 'efectivo' },
      e.cliente.token,
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(201);
    const id = v.datos.viaje.id as string;
    const aceptar = await conductor.paso(id, 'aceptar');
    expect(aceptar.estado, JSON.stringify(aceptar.datos)).toBe(200);
    const vista = await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token);
    expect((await conductor.paso(id, 'llegue')).estado).toBe(200);
    expect((await conductor.paso(id, 'iniciar', { pin: vista.datos.viaje.pin })).estado).toBe(200);
    const fin = await conductor.paso(id, 'terminar');
    expect(fin.estado, JSON.stringify(fin.datos)).toBe(200);
    const libro = await e.m.DB.prepare(
      "SELECT pais, moneda, COALESCE(SUM(monto), 0) AS s FROM libro WHERE bolsillo = 'comisiones' GROUP BY pais, moneda",
    ).all<{ pais: string; moneda: string; s: number }>();
    expect(libro.results).toEqual([{ pais: 'CO', moneda: 'COP', s: Math.round(c.total / 10) }]);
  });
});
