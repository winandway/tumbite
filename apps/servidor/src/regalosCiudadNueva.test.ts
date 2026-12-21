import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { regaloConductorVeAUnDolar, regaloConductorVenezuela } from './regalosCiudadNueva';

/**
 * C-CIUDAD-NACE-CON-REGALOS (30 nov 2026, roadmap 0.46b): toda ciudad nueva en dólares nace con los tres
 * regalos de 5 US$ preparados (cliente, conductor y negocio), con presupuesto y tope del día. Lo que ya
 * existía, o lo que el equipo configuró, no se toca. Desde C-REGALOS-TOPE-ZONA (9 dic 2026) nacen
 * APAGADOS y entre los tres caben en el tope de la zona (100 USD, 25 USD al día): los enciende el dueño.
 */
async function equipo() {
  const m = mundo({ REGALOS_CIUDAD_NUEVA: '1' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  const regalos = async (zona: string) => ({
    cliente: await m.DB.prepare(
      "SELECT monto, encendida, presupuesto, tope_diario FROM saldo_reglas_regalo WHERE tipo = 'bienvenida' AND zona_id = ?",
    )
      .bind(zona)
      .first<{ monto: number; encendida: number; presupuesto: number; tope_diario: number }>(),
    conductor: await m.DB.prepare(
      'SELECT monto, activo, presupuesto, tope_diario, encendido_en FROM regalo_conductor_nuevo WHERE zona_id = ?',
    )
      .bind(zona)
      .first<{
        monto: number;
        activo: number;
        presupuesto: number;
        tope_diario: number;
        encendido_en: string;
      }>(),
    negocio: await m.DB.prepare(
      'SELECT monto, activo, presupuesto, tope_diario FROM regalo_comercio_nuevo WHERE zona_id = ?',
    )
      .bind(zona)
      .first<{ monto: number; activo: number; presupuesto: number; tope_diario: number }>(),
  });
  return { m, admin, cliente, regalos };
}

describe('C-CIUDAD-NACE-CON-REGALOS', () => {
  it('la ciudad que se abre para viajes nace con los tres regalos preparados; en Venezuela, el del conductor y el del negocio encendidos', async () => {
    const e = await equipo();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const r = await e.regalos(CCS.id);
    expect(r.cliente).toMatchObject({
      monto: 500,
      encendida: 0,
      presupuesto: 4000,
      tope_diario: 1000,
    });
    // C-REGALO-VENEZUELA (10 dic 2026): en Venezuela el del conductor nace encendido.
    // C-REGALO-CONDUCTOR-VE-UN-DOLAR (20 dic 2026): y nace en 1 US$, no en 5.
    expect(r.conductor).toMatchObject({
      monto: 100,
      activo: 1,
      presupuesto: 1_000_000,
      tope_diario: 30_000,
      encendido_en: '2026-12-11 04:16:32',
    });
    // C-REGALO-COMERCIO-VENEZUELA (12 dic 2026): en Venezuela el del negocio también nace encendido,
    // y sin vencimiento.
    expect(r.negocio).toMatchObject({
      monto: 500,
      activo: 1,
      presupuesto: 10_000,
      tope_diario: 2_500,
    });
  });

  it('la ciudad creada en el panel también nace con ellos, y editarla después no cambia ninguno', async () => {
    const e = await equipo();
    const ciudad = {
      id: 'VE-BOL-PRUEBAREGALO',
      nombre: 'Ciudad de prueba',
      pais: 'VE',
      lat: 8.3,
      lng: -62.7,
      radioKm: 20,
      activa: false,
      region: 'BOL',
      idioma: 'es',
    };
    expect((await e.m.llamar('PUT', '/datos/admin/zonas', ciudad, e.admin.token)).estado).toBe(200);
    expect((await e.regalos(ciudad.id)).negocio).toMatchObject({ activo: 1, presupuesto: 10_000 });
    expect((await e.regalos(ciudad.id)).cliente).toMatchObject({ encendida: 0 });
    // Editar la ciudad no los enciende.
    expect(
      (
        await e.m.llamar(
          'PUT',
          '/datos/admin/zonas',
          { ...ciudad, nombre: 'Otro nombre' },
          e.admin.token,
        )
      ).estado,
    ).toBe(200);
    expect((await e.regalos(ciudad.id)).negocio?.activo).toBe(1);
    expect((await e.regalos(ciudad.id)).cliente).toMatchObject({ encendida: 0 });
  });

  it('una ciudad en otra moneda no nace con regalos (500 centavos no son 5 dólares ahí)', async () => {
    const e = await equipo();
    const ciudad = {
      id: 'PE-ICA-PRUEBAREGALO',
      nombre: 'Ciudad de prueba',
      pais: 'PE',
      lat: -14.07,
      lng: -75.73,
      radioKm: 20,
      activa: false,
      region: 'ICA',
      idioma: 'es',
    };
    expect((await e.m.llamar('PUT', '/datos/admin/zonas', ciudad, e.admin.token)).estado).toBe(200);
    const r = await e.regalos(ciudad.id);
    expect(r.cliente).toBeNull();
    expect(r.conductor).toBeNull();
    expect(r.negocio).toBeNull();
  });

  it('C-REGALO-VENEZUELA: la ciudad que nace sin pasar por el panel recibe el regalo en la vuelta, una vez, y nunca se reenciende', async () => {
    const e = await equipo();
    await e.m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('VE-ZZ-GUION', 'Ciudad de guion', 'VE', 'USD', 'America/Caracas', 8, -62, 10, 1)",
    ).run();
    const env = { REGALOS_CIUDAD_NUEVA: '1' } as const;
    expect(await regaloConductorVenezuela(env, e.m.DB)).toContain('VE-ZZ-GUION');
    expect((await e.regalos('VE-ZZ-GUION')).conductor).toMatchObject({ activo: 1, monto: 100 });
    await e.m.DB.prepare(
      "UPDATE regalo_conductor_nuevo SET activo = 0 WHERE zona_id = 'VE-ZZ-GUION'",
    ).run();
    expect(await regaloConductorVenezuela(env, e.m.DB)).toEqual([]);
    expect((await e.regalos('VE-ZZ-GUION')).conductor?.activo).toBe(0);
  });

  it('C-REGALO-VENEZUELA: con el «nuevo aviso» (config en 0) ninguna ciudad nace encendida', async () => {
    const e = await equipo();
    await e.m.DB.prepare(
      "INSERT INTO config (clave, valor) VALUES ('regalo_conductor_ve', '0')",
    ).run();
    expect((await abrirCaracas(e)).estado).toBe(201);
    expect((await e.regalos(CCS.id)).conductor?.activo).toBe(0);
    expect(await regaloConductorVenezuela({ REGALOS_CIUDAD_NUEVA: '1' }, e.m.DB)).toEqual([]);
  });

  /**
   * C-REGALO-CONDUCTOR-VE-UN-DOLAR (20 dic 2026, palabras de Richard: «solo deben de tener $1 para probar
   * su aplicación… en Valencia $1, pero en Puerto Ordaz $5… generalmente era $1 en todas las partes de
   * Venezuela. Arregle eso») — Venezuela. Las ciudades que ya tenían el regalo del conductor en más de
   * 1 US$ bajan a 1 US$, una sola vez, con su rastro. Lo de otros países no se toca.
   */
  it('C-REGALO-CONDUCTOR-VE-UN-DOLAR: toda ciudad de Venezuela que regalaba más de 1 US$ al conductor baja a 1 US$, una vez y con auditoría', async () => {
    const e = await equipo();
    const zona = (id: string, pais: string) =>
      e.m.DB.prepare(
        "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'Ciudad de ejemplo', ?, 'USD', 'America/Caracas', 8, -62, 10, 1)",
      )
        .bind(id, pais)
        .run();
    const regalo = (id: string, monto: number, activo: number) =>
      e.m.DB.prepare(
        'INSERT INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, tope_diario, vigencia_dias, encendido_en) VALUES (?, ?, 1000000, ?, 30000, 30, ?)',
      )
        .bind(id, monto, activo, '2026-12-11 04:16:32')
        .run();
    await zona('VE-ZZ-CINCO', 'VE');
    await zona('VE-ZZ-APAGADA', 'VE');
    await zona('VE-ZZ-UNO', 'VE');
    await zona('US-ZZ-CINCO', 'US');
    await regalo('VE-ZZ-CINCO', 500, 1);
    await regalo('VE-ZZ-APAGADA', 500, 0);
    await regalo('VE-ZZ-UNO', 100, 1);
    await regalo('US-ZZ-CINCO', 500, 1);

    expect((await regaloConductorVeAUnDolar(e.m.DB)).sort()).toEqual([
      'VE-ZZ-APAGADA',
      'VE-ZZ-CINCO',
    ]);
    // Baja el monto y nada más: sigue encendida, con su presupuesto y desde la misma fecha.
    expect((await e.regalos('VE-ZZ-CINCO')).conductor).toMatchObject({
      monto: 100,
      activo: 1,
      presupuesto: 1_000_000,
      tope_diario: 30_000,
      encendido_en: '2026-12-11 04:16:32',
    });
    // La apagada también: si alguien la enciende mañana, regala 1 US$.
    expect((await e.regalos('VE-ZZ-APAGADA')).conductor).toMatchObject({ monto: 100, activo: 0 });
    expect((await e.regalos('VE-ZZ-UNO')).conductor).toMatchObject({ monto: 100, activo: 1 });
    // Otro país no se toca.
    expect((await e.regalos('US-ZZ-CINCO')).conductor).toMatchObject({ monto: 500, activo: 1 });
    const aud = await e.m.DB.prepare(
      "SELECT antes_json, despues_json FROM auditoria_admin WHERE accion = 'regalo_conductor_nuevo' AND objeto = 'regalo-conductor-nuevo:VE-ZZ-CINCO'",
    ).first<{ antes_json: string; despues_json: string }>();
    expect(JSON.parse(aud?.antes_json ?? '{}')).toMatchObject({ monto: 500 });
    expect(JSON.parse(aud?.despues_json ?? '{}')).toMatchObject({ monto: 100 });

    // Una sola vez: lo que el dueño suba después en el panel, con su firma, se respeta.
    await e.m.DB.prepare(
      "UPDATE regalo_conductor_nuevo SET monto = 300 WHERE zona_id = 'VE-ZZ-CINCO'",
    ).run();
    expect(await regaloConductorVeAUnDolar(e.m.DB)).toEqual([]);
    expect((await e.regalos('VE-ZZ-CINCO')).conductor?.monto).toBe(300);
  });
});
