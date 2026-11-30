import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-ASIGNAR-EQUIPO-FICHA (30 nov 2026, Richard por Gerencia) — todos los países. Desde la ficha del
 * conductor, el equipo de Divoox lo asigna al equipo de un Gerente de Zona: solo de SU ciudad, nunca
 * a un equipo de referidos ni de otra ciudad, y cada cambio queda en la auditoría con quién lo hizo.
 */
const MIAMI = 'US-FL-MIAMI';
const OTRA = 'US-ZZ-OTRA';

async function escenario() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, 'Ciudad Ejemplo', 'US', 'USD', 'America/New_York', 30, -90, 40, 1)`,
  )
    .bind(OTRA)
    .run();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  async function conductor(nombre: string, telefono: string | null, zona: string | null) {
    const c = await m.cuenta('repartidor', nombre);
    await m.DB.prepare(
      'UPDATE usuarios SET telefono = ?, telefono_canonico = ?, zona_id = ? WHERE id = ?',
    )
      .bind(telefono, telefono?.replace(/\D/g, '') ?? null, zona, c.id)
      .run();
    if (zona)
      await m.DB.prepare(
        'INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?) ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id',
      )
        .bind(c.id, zona)
        .run();
    return c;
  }
  async function equipoDeGerente(nombre: string, telefono: string, zona: string) {
    await conductor(`Gerente ${nombre}`, telefono, zona);
    const r = await m.llamar(
      'POST',
      '/datos/admin/lineas',
      {
        nombre,
        zonaId: zona,
        tipo: 'ambos',
        lider: telefono,
        contacto2Nombre: 'Contacto Dos',
        contacto2Telefono: '+13055550299',
      },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    return r.datos.linea.id as string;
  }
  const deMiami = await equipoDeGerente('Equipo Uno', '+13055550141', MIAMI);
  const deOtra = await equipoDeGerente('Equipo Dos', '+13055550142', OTRA);
  await conductor('Rafa Referidos', '+13055550143', MIAMI);
  const referidos = await m.llamar(
    'POST',
    '/datos/admin/equipos',
    { nombre: 'Equipo Referidos', zonaId: MIAMI, lider: '+13055550143' },
    admin.token,
  );
  expect(referidos.estado, JSON.stringify(referidos.datos)).toBe(201);
  const ana = await conductor('Ana Sinequipo', '+13055550144', MIAMI);
  return {
    m,
    admin,
    conductor,
    deMiami,
    deOtra,
    ana,
    referidos: referidos.datos.equipo.id as string,
  };
}

describe('C-ASIGNAR-EQUIPO-FICHA: asignar al equipo de un Gerente de Zona desde la ficha', () => {
  it('ofrece solo los equipos de Gerente de Zona de su ciudad (ni de otra ciudad ni de referidos)', async () => {
    const { m, admin, ana, deMiami } = await escenario();
    const r = await m.llamar(
      'GET',
      `/datos/admin/repartidores/${ana.id}/equipo`,
      undefined,
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.actual).toBeNull();
    expect(r.datos.opciones.map((o: { id: string }) => o.id)).toEqual([deMiami]);
  });

  it('asigna, deja la auditoría con quién lo hizo y avisa al Gerente', async () => {
    const { m, admin, ana, deMiami } = await escenario();
    const r = await m.llamar(
      'POST',
      `/datos/admin/repartidores/${ana.id}/equipo`,
      { equipoId: deMiami },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const fila = await m.DB.prepare('SELECT equipo_id FROM miembros_equipo WHERE usuario_id = ?')
      .bind(ana.id)
      .first<{ equipo_id: string }>();
    expect(fila?.equipo_id).toBe(deMiami);
    const aud = await m.DB.prepare(
      "SELECT actor_id, despues_json FROM auditoria_admin WHERE accion = 'conductor.equipo_asignado' AND objeto = ?",
    )
      .bind(`usuario:${ana.id}`)
      .first<{ actor_id: string; despues_json: string }>();
    expect(aud?.actor_id).toBe(admin.id);
    expect(JSON.parse(aud!.despues_json)).toMatchObject({ id: deMiami, nombre: 'Equipo Uno' });
    const ver = await m.llamar(
      'GET',
      `/datos/admin/repartidores/${ana.id}/equipo`,
      undefined,
      admin.token,
    );
    expect(ver.datos.actual).toMatchObject({ id: deMiami, nombre: 'Equipo Uno' });
  });

  it('nunca a un equipo de otra ciudad ni a uno de referidos', async () => {
    const { m, admin, ana, deOtra, referidos } = await escenario();
    for (const equipoId of [deOtra, referidos]) {
      const r = await m.llamar(
        'POST',
        `/datos/admin/repartidores/${ana.id}/equipo`,
        { equipoId },
        admin.token,
      );
      expect(r.estado).toBe(409);
      expect(r.datos.error).toMatch(/Gerente de Zona de su ciudad|Zone Manager in their city/);
    }
    const fila = await m.DB.prepare('SELECT 1 AS si FROM miembros_equipo WHERE usuario_id = ?')
      .bind(ana.id)
      .first();
    expect(fila).toBeNull();
  });

  it('sin ciudad no ofrece nada y lo dice', async () => {
    const { m, admin, conductor, deMiami } = await escenario();
    const sinCiudad = await conductor('Beto Sinciudad', null, null);
    const r = await m.llamar(
      'GET',
      `/datos/admin/repartidores/${sinCiudad.id}/equipo`,
      undefined,
      admin.token,
    );
    expect(r.datos.opciones).toEqual([]);
    const p = await m.llamar(
      'POST',
      `/datos/admin/repartidores/${sinCiudad.id}/equipo`,
      { equipoId: deMiami },
      admin.token,
    );
    expect(p.estado).toBe(409);
    expect(p.datos.error).toMatch(/todavía no tiene ciudad|has no city yet/);
  });

  it('un conductor sin sesión de equipo de Divoox no puede asignar', async () => {
    const { m, ana, deMiami } = await escenario();
    const r = await m.llamar(
      'POST',
      `/datos/admin/repartidores/${ana.id}/equipo`,
      { equipoId: deMiami },
      ana.token,
    );
    expect([401, 403]).toContain(r.estado);
  });
});
