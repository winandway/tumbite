import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { fijarZonaPorUbicacion } from './ciudadConductor';
import { zonaDeLugar, zonaDelCliente } from './lugarEspera';
import { RESTAURANTE_BASE } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { zonaPara, zonaParaCuenta } from './rutas/zonas';
import { cobertura, coberturaParaCuenta } from './territorio';

/**
 * C-ZONA-REAL-Y-PRUEBAS (26 dic 2026, Richard por Gerencia: «Novi se abre para Carro y para Comida»
 * sin romper las cuentas de prueba ni la de revisión de Apple) — todos los países, solo servidor.
 * Una ciudad real y su zona interna de pruebas («Novi (pruebas)») conviven en la misma área: el
 * público cae en la real; las cuentas marcadas como de prueba, en la de pruebas. Antes, con el mismo
 * centro, ganaba la que la base trajera primero. Cada prueba se vio en ROJO (ver el candado).
 */
const NOVI = { lat: 42.4806, lng: -83.4755 };
const PRUEBAS = 'US-MI-NOVI';

async function escenario(realId: string | null = 'US-MI-NOVI-CITY') {
  const m = mundo({}, { host: 'divoox.com' });
  const zona = (id: string, nombre: string) =>
    m.DB.prepare(
      `INSERT OR REPLACE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, ?, 'US', 'USD', 'America/Detroit', ?, ?, 40, 1)`,
    )
      .bind(id, nombre, NOVI.lat, NOVI.lng)
      .run();
  await zona(PRUEBAS, 'Novi (pruebas)');
  if (realId) await zona(realId, 'Novi');
  const cuenta = async (rol: 'cliente' | 'repartidor', nombre: string, esPrueba: boolean) => {
    const c = await m.cuenta(rol, nombre);
    await m.DB.prepare('UPDATE usuarios SET es_prueba = ? WHERE id = ?')
      .bind(esPrueba ? 1 : 0, c.id)
      .run();
    return c;
  };
  return { m, cuenta };
}

describe('C-ZONA-REAL-Y-PRUEBAS · la ciudad real y su zona de pruebas en la misma área', () => {
  // El id de la real ordena antes y después del de pruebas: el resultado no depende del orden.
  for (const realId of ['US-MI-NOVI-CITY', 'US-MI-A-NOVI'])
    it(`el público cae en la ciudad real (${realId}), nunca en la de pruebas`, async () => {
      const { m, cuenta } = await escenario(realId);
      expect((await cobertura(m.DB, NOVI.lat, NOVI.lng)).zona?.id).toBe(realId);
      expect((await zonaPara(m.DB, NOVI.lat, NOVI.lng))?.id).toBe(realId);
      // Sin sesión y con una cuenta real: la ciudad real.
      expect((await zonaParaCuenta(m.DB, null, NOVI.lat, NOVI.lng))?.id).toBe(realId);
      const real = await cuenta('cliente', 'Clara Cliente', false);
      expect((await zonaParaCuenta(m.DB, real.id, NOVI.lat, NOVI.lng))?.id).toBe(realId);
    });

  it('una cuenta marcada como de prueba cae en la zona de pruebas', async () => {
    const { m, cuenta } = await escenario();
    const prueba = await cuenta('cliente', 'Cuenta de Prueba', true);
    expect((await zonaParaCuenta(m.DB, prueba.id, NOVI.lat, NOVI.lng))?.id).toBe(PRUEBAS);
    expect((await coberturaParaCuenta(m.DB, prueba.id, NOVI.lat, NOVI.lng)).zona?.id).toBe(PRUEBAS);
  });

  it('sin ciudad real, la zona de pruebas sigue atendiendo a todos como hasta hoy', async () => {
    const { m, cuenta } = await escenario(null);
    const real = await cuenta('cliente', 'Clara Cliente', false);
    expect((await zonaPara(m.DB, NOVI.lat, NOVI.lng))?.id).toBe(PRUEBAS);
    expect((await zonaParaCuenta(m.DB, real.id, NOVI.lat, NOVI.lng))?.id).toBe(PRUEBAS);
    // Y no hay «otra» zona de pruebas que mirar: la que ganó es ella misma.
    expect((await cobertura(m.DB, NOVI.lat, NOVI.lng)).dePruebaAqui ?? null).toBeNull();
  });

  it('una ciudad real más cerca no pierde contra la de pruebas, ni una apagada le gana a la de pruebas', async () => {
    const { m } = await escenario(null);
    // Apagada (todavía no abierta): la de pruebas, que está activa, sigue ganando.
    await m.DB.prepare(
      `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('US-MI-NOVI-CITY', 'Novi', 'US', 'USD', 'America/Detroit', ?, ?, 40, 0)`,
    )
      .bind(NOVI.lat, NOVI.lng)
      .run();
    expect((await zonaPara(m.DB, NOVI.lat, NOVI.lng))?.id).toBe(PRUEBAS);
    await m.DB.prepare("UPDATE zonas SET activa = 1 WHERE id = 'US-MI-NOVI-CITY'").run();
    expect((await zonaPara(m.DB, NOVI.lat, NOVI.lng))?.id).toBe('US-MI-NOVI-CITY');
  });

  it('al mandar su ubicación, el conductor de prueba se queda en la zona de pruebas y el real pasa a la ciudad real', async () => {
    const { m } = await escenario();
    const ubicar = async (esPrueba: boolean) => {
      const c = await conductorDeMoto(m, NOVI, PRUEBAS, 'carro');
      await m.DB.batch([
        m.DB.prepare('UPDATE usuarios SET es_prueba = ? WHERE id = ?').bind(esPrueba ? 1 : 0, c.id),
        m.DB.prepare(
          "UPDATE repartidores SET ubicacion_en = datetime('now', '-10 minutes'), lat = ?, lng = ? WHERE usuario_id = ?",
        ).bind(NOVI.lat - 0.02, NOVI.lng, c.id),
      ]);
      const r = await m.llamar(
        'POST',
        '/datos/repartidor/ubicacion',
        { lat: NOVI.lat, lng: NOVI.lng },
        c.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      const f = await m.DB.prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
        .bind(c.id)
        .first<{ zona_id: string }>();
      return f?.zona_id;
    };
    expect(await ubicar(true)).toBe(PRUEBAS);
    expect(await ubicar(false)).toBe('US-MI-NOVI-CITY');
  });

  it('al conectarse, el conductor de prueba se queda en la zona de pruebas y el real pasa a la ciudad real', async () => {
    const { m } = await escenario();
    const conectar = async (esPrueba: boolean) => {
      const c = await conductorDeMoto(m, NOVI, PRUEBAS, 'carro');
      await m.DB.batch([
        m.DB.prepare('UPDATE usuarios SET es_prueba = ? WHERE id = ?').bind(esPrueba ? 1 : 0, c.id),
        m.DB.prepare(
          "UPDATE repartidores SET conectado = 0, ubicacion_en = datetime('now', '-10 minutes') WHERE usuario_id = ?",
        ).bind(c.id),
      ]);
      const r = await m.llamar(
        'POST',
        '/datos/repartidor/conectar',
        { conectado: true, lat: NOVI.lat, lng: NOVI.lng },
        c.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      const f = await m.DB.prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
        .bind(c.id)
        .first<{ zona_id: string }>();
      return f?.zona_id;
    };
    expect(await conectar(true)).toBe(PRUEBAS);
    expect(await conectar(false)).toBe('US-MI-NOVI-CITY');
  });

  it('la primera ubicación de un conductor nuevo de prueba nunca lo pone en la ciudad real', async () => {
    const { m, cuenta } = await escenario();
    const nuevo = async (esPrueba: boolean) => {
      const c = await cuenta('repartidor', 'Conductor Nuevo', esPrueba);
      await m.DB.prepare('UPDATE usuarios SET zona_id = NULL WHERE id = ?').bind(c.id).run();
      return fijarZonaPorUbicacion(m.DB, c.id, NOVI.lat, NOVI.lng);
    };
    expect(await nuevo(true)).not.toBe('US-MI-NOVI-CITY');
    expect(await nuevo(false)).toBe('US-MI-NOVI-CITY');
  });

  it('«dónde vivo»: la cuenta de prueba no sale de su zona de pruebas; la real recibe la ciudad real', async () => {
    const { m, cuenta } = await escenario();
    const lugar = { pais: 'US' as const, lat: NOVI.lat, lng: NOVI.lng };
    const prueba = await cuenta('cliente', 'Cuenta de Prueba', true);
    const real = await cuenta('cliente', 'Clara Cliente', false);
    expect((await zonaDelCliente(m.DB, lugar, prueba.id))?.id).toBe(PRUEBAS);
    expect((await zonaDelCliente(m.DB, lugar, real.id))?.id).toBe('US-MI-NOVI-CITY');
    // Conductor o negocio, en producción: a la cuenta de prueba no se le asigna nada (se queda donde
    // está); a la real, la ciudad real.
    const o = { usuarioId: prueba.id };
    expect(await zonaDeLugar(m.DB, lugar, true, o)).toBeNull();
    expect((await zonaDeLugar(m.DB, lugar, true, { usuarioId: real.id }))?.id).toBe(
      'US-MI-NOVI-CITY',
    );
  });

  it('servicios y restaurantes del inicio: cada cuenta ve los de SU zona', async () => {
    const { m, cuenta } = await escenario();
    const prueba = await cuenta('cliente', 'Cuenta de Prueba', true);
    const real = await cuenta('cliente', 'Clara Cliente', false);
    const q = `lat=${NOVI.lat}&lng=${NOVI.lng}`;
    const zonaDe = async (ruta: string, token?: string) =>
      (await m.llamar('GET', `/datos/${ruta}?${q}`, undefined, token)).datos.zona?.id;
    for (const ruta of ['servicios', 'restaurantes']) {
      expect(await zonaDe(ruta, prueba.token), ruta).toBe(PRUEBAS);
      expect(await zonaDe(ruta, real.token), ruta).toBe('US-MI-NOVI-CITY');
      expect(await zonaDe(ruta), `${ruta} sin sesión`).toBe('US-MI-NOVI-CITY');
    }
  });

  it('guardar el comercio: el de una cuenta de prueba queda en la zona de pruebas; el real, en la ciudad real', async () => {
    const { m } = await escenario();
    const guardar = async (esPrueba: boolean) => {
      const d = await m.cuenta('restaurante', esPrueba ? 'Comercio de Prueba' : 'Comercio Real');
      await m.DB.prepare('UPDATE usuarios SET es_prueba = ? WHERE id = ?')
        .bind(esPrueba ? 1 : 0, d.id)
        .run();
      const r = await m.llamar(
        'PUT',
        '/datos/mi-restaurante',
        { ...RESTAURANTE_BASE, lat: NOVI.lat, lng: NOVI.lng },
        d.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
      const f = await m.DB.prepare('SELECT zona_id FROM restaurantes WHERE dueno_id = ?')
        .bind(d.id)
        .first<{ zona_id: string }>();
      return f?.zona_id;
    };
    expect(await guardar(true)).toBe(PRUEBAS);
    expect(await guardar(false)).toBe('US-MI-NOVI-CITY');
  });

  it('con áreas dibujadas en la ciudad real, la cuenta de prueba sigue en la zona de pruebas, sin una lectura por punto', async () => {
    const { m, cuenta } = await escenario();
    const d = 0.05;
    // Los vértices van como [longitud, latitud].
    const poligono = [
      [NOVI.lng - d, NOVI.lat - d],
      [NOVI.lng + d, NOVI.lat - d],
      [NOVI.lng + d, NOVI.lat + d],
      [NOVI.lng - d, NOVI.lat + d],
    ];
    await m.DB.prepare(
      `INSERT INTO areas (id, zona_id, nombre, estado, poligono, min_lat, max_lat, min_lng, max_lng)
       VALUES ('area-novi', 'US-MI-NOVI-CITY', 'Novi centro', 'activa', ?, ?, ?, ?, ?)`,
    )
      .bind(JSON.stringify(poligono), NOVI.lat - d, NOVI.lat + d, NOVI.lng - d, NOVI.lng + d)
      .run();
    const prueba = await cuenta('cliente', 'Cuenta de Prueba', true);
    const real = await cuenta('cliente', 'Clara Cliente', false);
    const c = await cobertura(m.DB, NOVI.lat, NOVI.lng);
    expect(c.area?.id).toBe('area-novi');
    expect(c.zona?.id).toBe('US-MI-NOVI-CITY');
    expect((await zonaParaCuenta(m.DB, prueba.id, NOVI.lat, NOVI.lng))?.id).toBe(PRUEBAS);
    expect((await zonaParaCuenta(m.DB, real.id, NOVI.lat, NOVI.lng))?.id).toBe('US-MI-NOVI-CITY');
    // Las zonas de pruebas se leen una vez y quedan en memoria: diez puntos más, ninguna lectura más.
    const preparar = m.DB.prepare.bind(m.DB);
    let lecturas = 0;
    m.DB.prepare = ((sql: string) => {
      if (sql.includes('(pruebas)')) lecturas++;
      return preparar(sql);
    }) as typeof m.DB.prepare;
    for (let i = 0; i < 10; i++) {
      const c = await cobertura(m.DB, NOVI.lat, NOVI.lng + i * 0.001);
      expect(c.area?.id).toBe('area-novi');
      expect(c.dePruebaAqui?.id).toBe(PRUEBAS);
    }
    m.DB.prepare = preparar;
    expect(lecturas).toBe(0);
  });

  it('dos ciudades reales a la misma distancia: decide el id, nunca el orden de la base', async () => {
    for (const orden of [
      ['US-MI-B', 'US-MI-A'],
      ['US-MI-A', 'US-MI-B'],
    ]) {
      const m = mundo({}, { host: 'divoox.com' });
      for (const id of orden)
        await m.DB.prepare(
          `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
           VALUES (?, ?, 'US', 'USD', 'America/Detroit', ?, ?, 40, 1)`,
        )
          .bind(id, `Ciudad ${id}`, NOVI.lat, NOVI.lng)
          .run();
      expect((await cobertura(m.DB, NOVI.lat, NOVI.lng)).zona?.id, orden.join()).toBe('US-MI-A');
    }
  });
});
