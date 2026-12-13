import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { leerHistorialConexion } from './historialConexion';
import { desconectarSinRespuesta } from './ofertasSinRespuesta';

/**
 * C-HISTORIAL-DESCONEXIONES (9 dic 2026, emergencia de Guayana: los conductores se desconectaban
 * solos y no había ningún registro del motivo) — todos los países. Cada camino que desconecta deja su
 * fila con motivo, origen y versión de la app; el superadmin la ve en su alcance y el Gerente de Zona
 * solo la de su ciudad. Mirar no escribe.
 */
type M = ReturnType<typeof mundo>;

async function conductor(m: M, zona: string) {
  const c = await m.cuenta('repartidor', 'Conductor Prueba');
  await m.DB.batch([
    m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES (?, 1, 8.3, -62.7, datetime('now'), ?)
       ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, ubicacion_en = excluded.ubicacion_en, zona_id = excluded.zona_id`,
    ).bind(c.id, zona),
    m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, activo, app, version) VALUES (?, ?, 'android', 1, 'repartidor', '0.1.96')",
    ).bind(`ExponentPushToken[${c.id}]`, c.id),
  ]);
  return c;
}

const filas = async (m: M, id: string) =>
  (
    await m.DB.prepare(
      'SELECT evento, motivo, origen, version FROM historial_conexion WHERE conductor_id = ? ORDER BY id',
    )
      .bind(id)
      .all()
  ).results;

describe('C-HISTORIAL-DESCONEXIONES', () => {
  it('cada camino deja su motivo y su origen', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');

    // El conductor se desconecta él mismo (el botón de Driver).
    const yo = await conductor(m, 'US-FL-MIAMI');
    const r = await m.llamar('POST', '/datos/repartidor/conectar', { conectado: false }, yo.token);
    expect(r.estado).toBe(200);
    expect(await filas(m, yo.id)).toEqual([
      { evento: 'desconectado', motivo: 'conductor', origen: 'conductor', version: '0.1.96' },
    ]);

    // El equipo lo desconecta desde «Cuentas trabadas».
    const trabado = await conductor(m, 'US-FL-MIAMI');
    const e = await m.llamar(
      'POST',
      `/datos/admin/repartidores/${trabado.id}/trabada/desconectar`,
      undefined,
      admin.token,
    );
    expect(e.estado).toBe(200);
    expect(await filas(m, trabado.id)).toEqual([
      { evento: 'desconectado', motivo: 'equipo', origen: 'equipo', version: '0.1.96' },
    ]);

    // Tres ofertas seguidas sin respuesta (C-OFERTAS-SIN-RESPUESTA).
    const ciego = await conductor(m, 'US-FL-MIAMI');
    const cliente = await m.cuenta('cliente', 'Pasajero Prueba');
    const vehiculo = `veh-${ciego.id}`;
    await m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado, anio, estado) VALUES (?, ?, 'carro', ?, 'FL', 2022, 'aprobado')",
    )
      .bind(vehiculo, ciego.id, `P${Date.now() % 1e6}`)
      .run();
    for (const min of [30, 20, 10]) {
      const op = `op-${min}-${ciego.id}`;
      await m.DB.batch([
        m.DB.prepare(
          "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES (?, 'carro', 'viaje_pasajero', ?, 'US-FL-MIAMI', 'buscando')",
        ).bind(op, cliente.id),
        m.DB.prepare(
          `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, creada_en, expira_en)
           VALUES (?, ?, ?, 'vencida', datetime('now', '-${min} minutes'), datetime('now', '-${min} minutes'))`,
        ).bind(op, ciego.id, vehiculo),
      ]);
    }
    expect(await desconectarSinRespuesta(undefined, m.DB, [ciego.id])).toEqual([ciego.id]);
    expect(await filas(m, ciego.id)).toEqual([
      {
        evento: 'desconectado',
        motivo: 'ofertas_sin_respuesta',
        origen: 'servidor',
        version: '0.1.96',
      },
    ]);

    // El superadmin lo ve; quien no es del equipo, no.
    const lista = await m.llamar('GET', '/datos/admin/historial-conexion', undefined, admin.token);
    expect(lista.estado).toBe(200);
    expect(
      (lista.datos.eventos as { conductor_id: string }[]).map((x) => x.conductor_id).sort(),
    ).toEqual([yo.id, trabado.id, ciego.id].sort());
    const nada = await m.llamar('GET', '/datos/admin/historial-conexion', undefined, yo.token);
    expect(nada.estado).toBe(403);
  });

  it('el Gerente de Zona ve solo su ciudad, y mirar no escribe', async () => {
    const m = mundo();
    const aqui = await conductor(m, 'VE-BOL-GUAYANA');
    const alla = await conductor(m, 'US-FL-MIAMI');
    for (const c of [aqui, alla])
      await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
        .bind(c.id)
        .run();
    const antes = (await m.DB.prepare('SELECT COUNT(*) AS n FROM historial_conexion').first<{
      n: number;
    }>())!.n;
    const deSuCiudad = await leerHistorialConexion(m.DB, { zonas: ['VE-BOL-GUAYANA'] });
    expect(deSuCiudad.map((x) => x.conductor_id)).toEqual([aqui.id]);
    expect(deSuCiudad[0]).toMatchObject({ evento: 'desconectado', motivo: 'sin_motivo' });
    expect(await leerHistorialConexion(m.DB, { zonas: [] })).toEqual([]);
    expect(
      (await m.DB.prepare('SELECT COUNT(*) AS n FROM historial_conexion').first<{ n: number }>())!
        .n,
    ).toBe(antes);
  });
});

/**
 * C-SENAL-NO-DESCONECTA (12 dic 2026): ninguna desconexión silenciosa (el estado del conductor trae
 * el motivo cuando lo desconectó el sistema) y el contador del canario de las no voluntarias.
 */
describe('C-SENAL-NO-DESCONECTA: el motivo a la vista y el contador del canario', () => {
  async function conductorConectado(m: ReturnType<typeof mundo>) {
    const c = await m.cuenta('repartidor');
    await m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en) VALUES (?, 1, 8.3, -62.7, datetime('now'))
       ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, ubicacion_en = excluded.ubicacion_en`,
    )
      .bind(c.id)
      .run();
    return c;
  }
  const apagar = (m: ReturnType<typeof mundo>, id: string) =>
    m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?').bind(id).run();

  it('desconectado por el sistema: el estado dice el motivo; conectado o si se desconectó él, no', async () => {
    const { desconexionAjena, etiquetarDesconexion } = await import('./historialConexion');
    const m = mundo();
    const c = await conductorConectado(m);
    expect(await desconexionAjena(m.DB, c.id)).toBeNull();
    await apagar(m, c.id);
    await etiquetarDesconexion(m.DB, c.id, 'sin_senal', 'servidor').run();
    expect(await desconexionAjena(m.DB, c.id)).toMatchObject({ motivo: 'sin_senal' });
    const estado = (await m.llamar('GET', '/datos/repartidor/estado', undefined, c.token))
      .datos as { conectado: boolean; desconexion: { motivo: string; en: string } | null };
    expect(estado.conectado).toBe(false);
    expect(estado.desconexion?.motivo).toBe('sin_senal');
    expect(Number.isFinite(Date.parse(estado.desconexion?.en ?? ''))).toBe(true);

    // Vuelve a conectarse y se desconecta él mismo: ya no hay nada que avisar.
    await m.DB.prepare('UPDATE repartidores SET conectado = 1 WHERE usuario_id = ?')
      .bind(c.id)
      .run();
    await m.DB.prepare("UPDATE historial_conexion SET en = datetime('now', '-1 minute')").run();
    await apagar(m, c.id);
    await etiquetarDesconexion(m.DB, c.id, 'conductor', 'conductor').run();
    expect(await desconexionAjena(m.DB, c.id)).toBeNull();
  });

  it('una desconexión del sistema de hace más de 12 horas ya no se muestra', async () => {
    const { desconexionAjena, etiquetarDesconexion } = await import('./historialConexion');
    const m = mundo();
    const c = await conductorConectado(m);
    await apagar(m, c.id);
    await etiquetarDesconexion(m.DB, c.id, 'sin_senal', 'servidor').run();
    await m.DB.prepare("UPDATE historial_conexion SET en = datetime('now', '-13 hours')").run();
    expect(await desconexionAjena(m.DB, c.id)).toBeNull();
  });

  it('el canario cuenta las no voluntarias de 24 horas (y no las del propio conductor)', async () => {
    const { contadorDesconexiones, etiquetarDesconexion } = await import('./historialConexion');
    const m = mundo();
    const a = await conductorConectado(m);
    const b = await conductorConectado(m);
    await apagar(m, a.id);
    await etiquetarDesconexion(m.DB, a.id, 'sin_senal', 'servidor').run();
    await apagar(m, b.id);
    await etiquetarDesconexion(m.DB, b.id, 'conductor', 'conductor').run();
    expect(await contadorDesconexiones(m.DB)).toMatchObject({
      noVoluntarias24h: 1,
      sinSenal24h: 1,
      voluntarias24h: 1,
    });
    const salud = (await m.llamar('GET', '/datos/salud')).datos as {
      desconexiones: { noVoluntarias24h: number } | null;
    };
    expect(salud.desconexiones?.noVoluntarias24h).toBe(1);
  });
});
