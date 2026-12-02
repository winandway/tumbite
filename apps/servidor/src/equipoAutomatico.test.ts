import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-EQUIPO-UNICO-GERENTE (1 dic 2026, decisión de Richard: en Tucaní nadie le salía a su Gerente) — todos
 * los países. Quien elige (o recibe) una ciudad con UN solo Gerente de Zona, sin código, entra solo a su
 * equipo y el Gerente recibe el aviso; con varios Gerentes queda sin equipo para que lo asigne el equipo
 * de Divoox. Comprobado en ROJO: sin la llamada en `alSaberseLaCiudad`, el conductor quedaba suelto.
 */
const UNA = 'US-ZZ-UNGERENTE';
const DOS = 'US-ZZ-DOSGERENTES';

async function escenario() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' });
  const admin = await m.cuenta('admin', 'Equipo Divoox');
  for (const [id, nombre] of [
    [UNA, 'Ciudad Uno Ejemplo'],
    [DOS, 'Ciudad Dos Ejemplo'],
  ])
    await m.DB.prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, ?, 'US', 'USD', 'America/New_York', 30, -90, 40, 1)`,
    )
      .bind(id, nombre)
      .run();
  async function gerente(nombre: string, zona: string, equipo: string) {
    const g = await m.cuenta('repartidor', nombre);
    await m.DB.batch([
      m.DB.prepare(
        'INSERT INTO equipos (id, nombre, zona_id, lider_id, codigo, creado_por) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(equipo, `Equipo ${nombre}`, zona, g.id, equipo.toUpperCase(), admin.id),
      m.DB.prepare(
        "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en, nombrado_por) VALUES (?, ?, ?, ?, 'gerente', datetime('now'), ?)",
      ).bind(`gz-${equipo}`, g.id, zona, equipo, admin.id),
    ]);
    return g;
  }
  const solo = await gerente('Gerente Solo', UNA, 'eqsolo');
  await gerente('Gerente Norte', DOS, 'eqnorte');
  await gerente('Gerente Sur', DOS, 'eqsur');
  const equipoDe = async (id: string) =>
    (
      await m.DB.prepare('SELECT equipo_id FROM miembros_equipo WHERE usuario_id = ?')
        .bind(id)
        .first<{ equipo_id: string }>()
    )?.equipo_id ?? null;
  const elegir = (token: string, zonaId: string) =>
    m.llamar('PUT', '/datos/conductor/ciudad', { zonaId }, token);
  return { m, admin, solo, equipoDe, elegir };
}

describe('C-EQUIPO-UNICO-GERENTE', () => {
  it('ciudad con UN solo Gerente: entra solo a su equipo, con su auditoría, y el Gerente recibe el aviso', async () => {
    const { m, solo, equipoDe, elegir } = await escenario();
    const ana = await m.cuenta('repartidor', 'Ana Ejemplo');
    const r = await elegir(ana.token, UNA);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await equipoDe(ana.id)).toBe('eqsolo');
    const aud = await m.DB.prepare(
      "SELECT 1 AS si FROM auditoria_admin WHERE accion = 'conductor.equipo_automatico' AND objeto = ?",
    )
      .bind(`usuario:${ana.id}`)
      .first();
    expect(aud).not.toBeNull();
    const aviso = await m.DB.prepare(
      "SELECT 1 AS si FROM avisos_enviados WHERE usuario_id = ? AND datos_json LIKE '%equipo_nuevo%'",
    )
      .bind(solo.id)
      .first();
    expect(aviso).not.toBeNull();
  });

  it('ciudad con VARIOS Gerentes: queda sin equipo para que lo asigne el equipo de Divoox', async () => {
    const { m, equipoDe, elegir } = await escenario();
    const luis = await m.cuenta('repartidor', 'Luis Ejemplo');
    expect((await elegir(luis.token, DOS)).estado).toBe(200);
    expect(await equipoDe(luis.id)).toBeNull();
  });

  it('a quien sacaron a mano de un equipo no lo vuelve a meter', async () => {
    const { m, equipoDe, elegir } = await escenario();
    const rosa = await m.cuenta('repartidor', 'Rosa Ejemplo');
    await m.DB.prepare(
      "INSERT INTO pedidos_linea (usuario_id, equipo_id, estado, resuelto_en) VALUES (?, 'eqsolo', 'retirada', datetime('now'))",
    )
      .bind(rosa.id)
      .run();
    await elegir(rosa.token, UNA);
    expect(await equipoDe(rosa.id)).toBeNull();
  });

  it('una cuenta de prueba o de Soporte nunca entra sola', async () => {
    const { m, equipoDe, elegir } = await escenario();
    const prueba = await m.cuenta('repartidor', 'Carla Ejemplo');
    await m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(prueba.id).run();
    const soporte = await m.cuenta('repartidor', 'Soporte Divoox');
    await elegir(prueba.token, UNA);
    await elegir(soporte.token, UNA);
    expect(await equipoDe(prueba.id)).toBeNull();
    expect(await equipoDe(soporte.id)).toBeNull();
  });
});

describe('C-GERENTE-OFICIAL · con varios Gerentes, lo que entra sin código va al oficial de la ciudad', () => {
  it('al marcar al oficial, los sueltos de la ciudad pasan a su equipo; los nuevos sin código también; el que tiene historia con otro Gerente no se mueve', async () => {
    const { m, admin, equipoDe, elegir } = await escenario();
    // Dos sueltos de antes y uno que entró con el código del otro Gerente (su historia).
    const eidin = await m.cuenta('repartidor', 'Eidin Ejemplo');
    const jean = await m.cuenta('repartidor', 'Jean Ejemplo');
    const conCodigo = await m.cuenta('repartidor', 'Rosa Ejemplo');
    for (const p of [eidin, jean, conCodigo]) await elegir(p.token, DOS);
    await m.DB.prepare(
      "INSERT INTO pedidos_linea (usuario_id, equipo_id, estado, resuelto_en) VALUES (?, 'eqnorte', 'aceptada', datetime('now'))",
    )
      .bind(conCodigo.id)
      .run();
    expect(await equipoDe(eidin.id)).toBeNull();
    const r = await m.llamar(
      'POST',
      '/datos/admin/gerentes-zona/gz-eqsur/oficial',
      {},
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.movidos).toBe(2);
    expect(await equipoDe(eidin.id)).toBe('eqsur');
    expect(await equipoDe(jean.id)).toBe('eqsur');
    expect(await equipoDe(conCodigo.id)).toBeNull();
    // Uno nuevo, sin código: al oficial.
    const nuevo = await m.cuenta('repartidor', 'Pedro Ejemplo');
    await elegir(nuevo.token, DOS);
    expect(await equipoDe(nuevo.id)).toBe('eqsur');
    // Queda en la auditoría quién lo marcó.
    const aud = await m.DB.prepare(
      "SELECT 1 AS si FROM auditoria_admin WHERE accion = 'gerente_oficial' AND objeto = 'gerente:gz-eqsur'",
    ).first();
    expect(aud).not.toBeNull();
  });

  it('un conductor o un cliente no puede marcar al oficial', async () => {
    const { m } = await escenario();
    const x = await m.cuenta('repartidor', 'Otro Ejemplo');
    expect(
      (await m.llamar('POST', '/datos/admin/gerentes-zona/gz-eqsur/oficial', {}, x.token)).estado,
    ).toBe(403);
  });
});
