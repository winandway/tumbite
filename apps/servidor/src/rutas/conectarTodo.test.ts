import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';

/**
 * C-CONECTAR-TODO (Richard, 17 dic 2026) — todos los países, solo servidor.
 *
 * «Si yo me conecto para trabajar, que me conecte a todos los servicios que tenga la empresa, de un
 * solo golpe… Pero luego puede desconectar los servicios que no quiera… para desconectarse, uno por
 * uno; para conectarse, un solo golpe». Lo que apaga a mano vale solo para esa conexión.
 *
 * El caso que lo pidió: Envíos se encendió en las 11 zonas de Guayana, pero la preferencia de cada
 * conductor se guardaba servicio por servicio y solo UNO lo tenía activado contra 16 en Moto.
 * Funciona con las Driver ya instaladas porque lo hace el servidor al recibir «conectar».
 */
const GUAYANA = 'VE-BOL-GUAYANA';
const AQUI = { lat: 8.3, lng: -62.7 };

async function guayana(opciones: { enviosHabilitado?: boolean; conductorViejo?: boolean } = {}) {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, 'Ciudad Guayana', 'VE', 'USD', 'America/Caracas', ?, ?, 30, 1)`,
  )
    .bind(GUAYANA, AQUI.lat, AQUI.lng)
    .run();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  for (const id of ['moto', 'envios', 'carro'])
    for (const ruta of [
      `/datos/admin/servicios/${id}`,
      `/datos/admin/servicios/${id}/zonas/${GUAYANA}`,
    ])
      await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
  // Un conductor de Moto: Moto aprobada y con preferencia (como los 16 de Guayana), Envíos aprobado
  // pero SIN preferencia de Envíos (la que nunca se encendió). Carro nunca lo pidió.
  const cond = await conductorDeMoto(m, AQUI, GUAYANA, 'moto');
  await m.DB.prepare("DELETE FROM servicio_requisitos WHERE servicio_id = 'envios'").run();
  if (opciones.enviosHabilitado !== false)
    await m.DB.prepare(
      "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en) VALUES (?, 'envios', 'aprobada', ?, datetime('now'))",
    )
      .bind(cond.id, admin.id)
      .run();
  // Venezuela pide su cara y su documento para conectarse: ya los tiene.
  await m.DB.prepare(
    "INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en, revisado_en) VALUES (?, 'aprobado', 'kyc/doc', 'kyc/cara', datetime('now', '-2 hours'), datetime('now'))",
  )
    .bind(cond.id)
    .run();
  await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
    .bind(cond.id)
    .run();
  if (opciones.conductorViejo) {
    // Un conductor de antes: sin plazo de papeles (ya venció) y con los papeles de Envíos al día.
    await m.DB.prepare(
      "INSERT INTO plazo_papeles (conductor_id, pais, empieza_en, vence_en, estado, origen) VALUES (?, 'VE', datetime('now', '-60 days'), datetime('now', '-30 days'), 'vencido', 'registro')",
    )
      .bind(cond.id)
      .run();
    for (const [veh, req] of [
      ['', 'licencia_moto'],
      [cond.vehiculo, 'seguro_vehiculo'],
    ])
      await m.DB.prepare(
        "INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente, aprobado_por) VALUES (?, ?, ?, 'aprobado', 'revision_manual', ?)",
      )
        .bind(cond.id, veh, req, admin.id)
        .run();
  }
  const cuerpo = (conectado: boolean) => ({ conectado, lat: AQUI.lat, lng: AQUI.lng });
  /** Lo que hace Driver al deslizar «Desliza para conectarte» / «Desliza para desconectarte». */
  const conectar = (conectado = true, cabeceras: Record<string, string> = {}) =>
    m.llamar('POST', '/datos/repartidor/conectar', cuerpo(conectado), cond.token, cabeceras);
  const servicio = (id: string, conectado: boolean) =>
    m.llamar('POST', `/datos/conductor/servicios/${id}/conexion`, cuerpo(conectado), cond.token);
  const panel = async () =>
    (await m.llamar('GET', '/datos/conductor/panel-servicios', undefined, cond.token)).datos as {
      conectados: number;
      servicios: { servicioId: string; estado: string }[];
    };
  const estadoDe = async (id: string) =>
    (await panel()).servicios.find((s) => s.servicioId === id)?.estado;
  /** ¿Le puede llegar una oferta de este servicio? (la vista del despacho, sin tocar el despacho). */
  const elegibleEn = async (id: string) =>
    Number(
      (
        await m.DB.prepare(
          'SELECT COUNT(*) AS n FROM conductores_elegibles WHERE conductor_id = ? AND servicio_id = ?',
        )
          .bind(cond.id, id)
          .first<{ n: number }>()
      )?.n,
    ) === 1;
  const preferencia = async (id: string) =>
    (
      await m.DB.prepare(
        'SELECT activa FROM preferencias_servicio WHERE conductor_id = ? AND servicio_id = ?',
      )
        .bind(cond.id, id)
        .first<{ activa: number }>()
    )?.activa;
  const habilitacion = async (id: string) =>
    (
      await m.DB.prepare(
        'SELECT estado FROM habilitaciones WHERE conductor_id = ? AND servicio_id = ?',
      )
        .bind(cond.id, id)
        .first<{ estado: string }>()
    )?.estado;
  return {
    m,
    cond,
    admin,
    habilitacion,
    conectar,
    servicio,
    panel,
    estadoDe,
    elegibleEn,
    preferencia,
  };
}

describe('C-CONECTAR-TODO · conectarse es un solo golpe', () => {
  it('un conductor de Moto en Guayana, al conectarse, queda en Moto y en Envíos', async () => {
    const { conectar, estadoDe, elegibleEn, preferencia } = await guayana();
    // Antes: solo Moto tenía preferencia; Envíos nunca se encendió.
    expect(await preferencia('envios')).toBeUndefined();
    expect((await conectar()).estado).toBe(200);
    expect(await estadoDe('moto')).toBe('conectado');
    expect(await estadoDe('envios')).toBe('conectado');
    expect(await elegibleEn('moto')).toBe(true);
    expect(await elegibleEn('envios')).toBe(true);
  });

  it('sirve igual con una Driver vieja (el «Conectarme» general) y con una nueva', async () => {
    const { conectar, estadoDe } = await guayana();
    expect((await conectar(true, { 'x-tumbite-app': 'driver@0.1.40' })).estado).toBe(200);
    expect(await estadoDe('envios')).toBe('conectado');
  });

  it('si apaga Envíos, no recibe Envíos durante esa conexión (Moto sigue)', async () => {
    const { conectar, servicio, estadoDe, elegibleEn, preferencia } = await guayana();
    await conectar();
    expect((await servicio('envios', false)).estado).toBe(200);
    expect(await estadoDe('envios')).toBe('desconectado');
    expect(await preferencia('envios')).toBe(0);
    expect(await elegibleEn('envios')).toBe(false);
    expect(await elegibleEn('moto')).toBe(true);
    // Un reintento de «conectar» mientras sigue conectado respeta lo que apagó a mano.
    expect((await conectar()).estado).toBe(200);
    expect(await estadoDe('envios')).toBe('desconectado');
    expect(await elegibleEn('envios')).toBe(false);
  });

  it('al reconectarse, vuelve a quedar en todo (el apagado valía solo para esa conexión)', async () => {
    const { conectar, servicio, estadoDe, elegibleEn } = await guayana();
    await conectar();
    await servicio('envios', false);
    expect((await conectar(false)).estado).toBe(200);
    expect(await estadoDe('envios')).toBe('desconectado');
    expect((await conectar()).estado).toBe(200);
    expect(await estadoDe('moto')).toBe('conectado');
    expect(await estadoDe('envios')).toBe('conectado');
    expect(await elegibleEn('envios')).toBe(true);
  });

  it('apagar el último servicio lo desconecta; deslizar una tarjeta estando desconectado conecta todo', async () => {
    const { conectar, servicio, estadoDe } = await guayana();
    await conectar();
    await servicio('envios', false);
    await servicio('moto', false);
    // Con todo apagado quedó desconectado: conectar un solo servicio es una conexión nueva.
    const r = await servicio('moto', true);
    expect(r.estado).toBe(200);
    expect(await estadoDe('moto')).toBe('conectado');
    expect(await estadoDe('envios')).toBe('conectado');
  });

  it('nunca conecta a un servicio sin habilitación: sin papeles de Carro no recibe Carro', async () => {
    const { conectar, estadoDe, elegibleEn, preferencia } = await guayana();
    await conectar();
    expect(await estadoDe('carro')).not.toBe('conectado');
    expect(await preferencia('carro')).toBeUndefined();
    expect(await elegibleEn('carro')).toBe(false);
  });

  it('un servicio que el equipo rechazó tampoco queda encendido', async () => {
    const { m, cond, conectar, estadoDe, preferencia } = await guayana();
    await m.DB.prepare(
      "UPDATE habilitaciones SET estado = 'rechazada' WHERE conductor_id = ? AND servicio_id = 'envios'",
    )
      .bind(cond.id)
      .run();
    await conectar();
    expect(await estadoDe('moto')).toBe('conectado');
    expect(await estadoDe('envios')).not.toBe('conectado');
    expect(await preferencia('envios')).toBeUndefined();
  });

  it('no escribe de más: si ya estaba todo encendido, conectarse no toca las preferencias', async () => {
    const { m, cond, conectar } = await guayana();
    await conectar();
    await m.DB.prepare(
      "UPDATE preferencias_servicio SET actualizado_en = '2020-01-01 00:00:00' WHERE conductor_id = ?",
    )
      .bind(cond.id)
      .run();
    await conectar(false);
    await conectar();
    const marcas = await m.DB.prepare(
      'SELECT actualizado_en FROM preferencias_servicio WHERE conductor_id = ?',
    )
      .bind(cond.id)
      .all<{ actualizado_en: string }>();
    expect(marcas.results.every((f) => f.actualizado_en === '2020-01-01 00:00:00')).toBe(true);
  });
});

describe('C-CONECTAR-TODO · Envíos no pide otra aprobación (Richard por Gerencia, 17 dic 2026)', () => {
  it('Moto aprobada y papeles del vehículo en regla: al conectarse queda habilitado y elegible en Envíos, sin que nadie lo apruebe', async () => {
    const { conectar, estadoDe, elegibleEn, habilitacion } = await guayana({
      enviosHabilitado: false,
      conductorViejo: true,
    });
    expect(await habilitacion('envios')).toBeUndefined();
    expect((await conectar()).estado).toBe(200);
    expect(await habilitacion('envios')).toBe('aprobada');
    expect(await estadoDe('moto')).toBe('conectado');
    expect(await estadoDe('envios')).toBe('conectado');
    expect(await elegibleEn('envios')).toBe(true);
  });

  it('una solicitud pendiente de Envíos también se aprueba sola con el vehículo en regla', async () => {
    const { m, cond, conectar, elegibleEn, habilitacion } = await guayana({
      enviosHabilitado: false,
      conductorViejo: true,
    });
    await m.DB.prepare(
      "INSERT INTO habilitaciones (conductor_id, servicio_id, estado) VALUES (?, 'envios', 'pendiente')",
    )
      .bind(cond.id)
      .run();
    await conectar();
    expect(await habilitacion('envios')).toBe('aprobada');
    expect(await elegibleEn('envios')).toBe(true);
  });

  it('lo que el equipo rechazó o suspendió no se pasa por encima', async () => {
    for (const negado of ['rechazada', 'suspendida'] as const) {
      const { m, cond, conectar, elegibleEn, habilitacion } = await guayana({
        enviosHabilitado: false,
        conductorViejo: true,
      });
      await m.DB.prepare(
        "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, motivo) VALUES (?, 'envios', ?, 'Decisión del equipo')",
      )
        .bind(cond.id, negado)
        .run();
      await conectar();
      expect(await habilitacion('envios')).toBe(negado);
      expect(await elegibleEn('envios')).toBe(false);
    }
  });

  it('sin el vehículo aprobado, o con un papel del vehículo sin aprobar, no se habilita', async () => {
    const sinVehiculo = await guayana({ enviosHabilitado: false, conductorViejo: true });
    await sinVehiculo.m.DB.prepare(
      "UPDATE vehiculos SET estado = 'suspendido' WHERE conductor_id = ?",
    )
      .bind(sinVehiculo.cond.id)
      .run();
    await sinVehiculo.conectar();
    expect(await sinVehiculo.habilitacion('envios')).toBeUndefined();

    const sinPapel = await guayana({ enviosHabilitado: false, conductorViejo: true });
    await sinPapel.m.DB.prepare(
      "DELETE FROM cumplimientos WHERE vehiculo_id = ? AND requisito = 'seguro_vehiculo'",
    )
      .bind(sinPapel.cond.vehiculo)
      .run();
    await sinPapel.conectar();
    expect(await sinPapel.habilitacion('envios')).toBeUndefined();
    expect(await sinPapel.elegibleEn('envios')).toBe(false);
  });

  it('si Envíos pide un papel del conductor que no tiene, no se habilita', async () => {
    const { m, cond, conectar, habilitacion, elegibleEn } = await guayana({
      enviosHabilitado: false,
      conductorViejo: true,
    });
    await m.DB.prepare(
      "DELETE FROM cumplimientos WHERE conductor_id = ? AND requisito = 'licencia_moto'",
    )
      .bind(cond.id)
      .run();
    await conectar();
    expect(await habilitacion('envios')).toBeUndefined();
    expect(await elegibleEn('envios')).toBe(false);
  });

  it('un conductor de Carro tampoco necesita otra aprobación para Envíos con su carro', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    await m.DB.prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, 'Ciudad Guayana', 'VE', 'USD', 'America/Caracas', ?, ?, 30, 1)`,
    )
      .bind(GUAYANA, AQUI.lat, AQUI.lng)
      .run();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    for (const id of ['envios', 'carro'])
      for (const ruta of [
        `/datos/admin/servicios/${id}`,
        `/datos/admin/servicios/${id}/zonas/${GUAYANA}`,
      ])
        await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
    const cond = await conductorDeMoto(m, AQUI, GUAYANA, 'carro');
    await m.DB.prepare("DELETE FROM servicio_requisitos WHERE servicio_id = 'envios'").run();
    await m.DB.prepare(
      "INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en, revisado_en) VALUES (?, 'aprobado', 'kyc/doc', 'kyc/cara', datetime('now', '-2 hours'), datetime('now'))",
    )
      .bind(cond.id)
      .run();
    await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(cond.id)
      .run();
    // Conductor de antes: sin plazo de papeles y con su licencia y el seguro de su carro al día.
    await m.DB.prepare(
      "INSERT INTO plazo_papeles (conductor_id, pais, empieza_en, vence_en, estado, origen) VALUES (?, 'VE', datetime('now', '-60 days'), datetime('now', '-30 days'), 'vencido', 'registro')",
    )
      .bind(cond.id)
      .run();
    for (const [veh, req] of [
      ['', 'licencia'],
      [cond.vehiculo, 'seguro_vehiculo'],
    ])
      await m.DB.prepare(
        "INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente, aprobado_por) VALUES (?, ?, ?, 'aprobado', 'revision_manual', ?)",
      )
        .bind(cond.id, veh, req, admin.id)
        .run();
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/conectar',
      { conectado: true, lat: AQUI.lat, lng: AQUI.lng },
      cond.token,
    );
    expect(r.estado).toBe(200);
    const elegible = await m.DB.prepare(
      'SELECT servicio_id FROM conductores_elegibles WHERE conductor_id = ? ORDER BY servicio_id',
    )
      .bind(cond.id)
      .all<{ servicio_id: string }>();
    expect(elegible.results.map((f) => f.servicio_id)).toEqual(['carro', 'envios']);
  });
});

it('GPS: desconectar no renueva la posición ni reemplaza las coordenadas', async () => {
  const { m, cond } = await guayana();
  await m.DB.prepare(
    "UPDATE repartidores SET ubicacion_en = datetime('now','-12 minutes') WHERE usuario_id=?",
  )
    .bind(cond.id)
    .run();
  const leer = () =>
    m.DB.prepare('SELECT lat,lng,ubicacion_en FROM repartidores WHERE usuario_id=?')
      .bind(cond.id)
      .first();
  const antes = await leer();
  expect(
    (await m.llamar('POST', '/datos/repartidor/conectar', { conectado: false }, cond.token)).estado,
  ).toBe(200);
  expect(await leer()).toEqual(antes);
});
it('GPS: una lectura retrasada no desplaza la posición más nueva', async () => {
  const { m, cond } = await guayana();
  await m.DB.prepare(
    "UPDATE repartidores SET ubicacion_en=datetime('now','-10 seconds') WHERE usuario_id=?",
  )
    .bind(cond.id)
    .run();
  const r = await m.llamar(
    'POST',
    '/datos/repartidor/ubicacion',
    { ...AQUI, lat: AQUI.lat + 0.001, edadMs: 45000 },
    cond.token,
  );
  expect(r.datos.lecturaVieja).toBe(true);
});
