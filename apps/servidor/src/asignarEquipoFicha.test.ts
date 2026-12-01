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

/**
 * C-ASIGNAR-EQUIPO (30 nov 2026, orden de Richard: conductores que se registraron antes de que existiera
 * la cuenta de su Gerente quedaron sueltos) — todos los países. Sacar de un equipo, asignar en lote con
 * un solo aviso al Gerente, y el filtro «Sin equipo» de la lista. Comprobado en ROJO: sin las rutas
 * nuevas, sacar y el lote dan 404; sin el filtro, la lista trae también a los que ya tienen equipo.
 */
describe('C-ASIGNAR-EQUIPO: sacar, lote y «Sin equipo»', () => {
  it('saca al conductor de su equipo, queda «Sin equipo» y en la auditoría con quién lo hizo', async () => {
    const { m, admin, ana, deMiami } = await escenario();
    await m.llamar(
      'POST',
      `/datos/admin/repartidores/${ana.id}/equipo`,
      { equipoId: deMiami },
      admin.token,
    );
    const r = await m.llamar(
      'DELETE',
      `/datos/admin/repartidores/${ana.id}/equipo`,
      undefined,
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.cambio).toBe(true);
    const ver = await m.llamar(
      'GET',
      `/datos/admin/repartidores/${ana.id}/equipo`,
      undefined,
      admin.token,
    );
    expect(ver.datos.actual).toBeNull();
    const aud = await m.DB.prepare(
      "SELECT actor_id FROM auditoria_admin WHERE accion = 'conductor.equipo_quitado' AND objeto = ?",
    )
      .bind(`usuario:${ana.id}`)
      .first<{ actor_id: string }>();
    expect(aud?.actor_id).toBe(admin.id);
  });

  it('asigna en lote: los de su ciudad entran, el de otra ciudad no, y el Gerente recibe UN aviso', async () => {
    const { m, admin, ana, conductor, deMiami } = await escenario();
    const beto = await conductor('Beto Sinequipo', '+13055550145', MIAMI);
    const lejos = await conductor('Lalo Lejos', '+13055550146', OTRA);
    const avisosAntes = Number(
      (
        await m.DB.prepare(
          "SELECT COUNT(*) AS n FROM avisos_enviados WHERE datos_json LIKE '%equipo_nuevo%'",
        ).first<{ n: number }>()
      )?.n ?? 0,
    );
    const r = await m.llamar(
      'POST',
      '/datos/admin/repartidores/equipo/lote',
      { ids: [ana.id, beto.id, lejos.id], equipoId: deMiami },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const por = new Map(
      (r.datos.resultados as { id: string; resultado: string }[]).map((x) => [x.id, x.resultado]),
    );
    expect(por.get(ana.id)).toBe('asignado');
    expect(por.get(beto.id)).toBe('asignado');
    expect(por.get(lejos.id)).toBe('otra_ciudad');
    const miembros = await m.DB.prepare(
      'SELECT COUNT(*) AS n FROM miembros_equipo WHERE equipo_id = ?',
    )
      .bind(deMiami)
      .first<{ n: number }>();
    expect(miembros?.n).toBe(2);
    const avisosDespues = Number(
      (
        await m.DB.prepare(
          "SELECT COUNT(*) AS n FROM avisos_enviados WHERE datos_json LIKE '%equipo_nuevo%'",
        ).first<{ n: number }>()
      )?.n ?? 0,
    );
    expect(avisosDespues - avisosAntes).toBe(1);
    // Repetir el lote no duplica nada.
    const otra = await m.llamar(
      'POST',
      '/datos/admin/repartidores/equipo/lote',
      { ids: [ana.id], equipoId: deMiami },
      admin.token,
    );
    expect(otra.datos.resultados[0].resultado).toBe('ya_estaba');
  });

  it('el filtro «Sin equipo» trae solo a los sueltos y cada fila dice su equipo', async () => {
    const { m, admin, ana, conductor, deMiami } = await escenario();
    const beto = await conductor('Beto Sinequipo', '+13055550145', MIAMI);
    await m.llamar(
      'POST',
      `/datos/admin/repartidores/${ana.id}/equipo`,
      { equipoId: deMiami },
      admin.token,
    );
    const sueltos = await m.llamar(
      'GET',
      '/datos/admin/repartidores?equipo=sin_equipo&cuentas=todas',
      undefined,
      admin.token,
    );
    expect(sueltos.estado, JSON.stringify(sueltos.datos)).toBe(200);
    const ids = (sueltos.datos.repartidores as { id: string }[]).map((x) => x.id);
    expect(ids).toContain(beto.id);
    expect(ids).not.toContain(ana.id);
    const todos = await m.llamar(
      'GET',
      '/datos/admin/repartidores?cuentas=todas',
      undefined,
      admin.token,
    );
    const filaAna = (todos.datos.repartidores as { id: string; equipo: string | null }[]).find(
      (x) => x.id === ana.id,
    );
    expect(filaAna?.equipo).toMatch(/^Equipo Uno · /);
  });
});

/**
 * C-VARIOS-GERENTES (30 nov 2026, Richard: El Vigía tiene dos Gerentes de Zona) — todos los países. La
 * herramienta ofrece TODOS los equipos de Gerente de la ciudad del conductor, también el de un Gerente
 * nombrado sin «línea». Comprobado en ROJO: con la consulta vieja (solo equipos con «línea») el equipo
 * del segundo Gerente no aparecía.
 */
describe('C-VARIOS-GERENTES: todos los equipos de Gerente de la ciudad', () => {
  it('con dos Gerentes en su ciudad ofrece los dos y asigna al segundo', async () => {
    const { m, admin, ana, conductor, deMiami } = await escenario();
    const segunda = await conductor('Gerente Dos Ejemplo', '+13055550147', MIAMI);
    await m.DB.batch([
      m.DB.prepare(
        "INSERT INTO equipos (id, nombre, zona_id, lider_id, codigo, creado_por) VALUES ('eq-gerente-2', 'Equipo Segunda', ?, ?, 'EQUIPOSEG', ?)",
      ).bind(MIAMI, segunda.id, admin.id),
      m.DB.prepare(
        "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en, nombrado_por) VALUES ('gz-2', ?, ?, 'eq-gerente-2', 'gerente', datetime('now'), ?)",
      ).bind(segunda.id, MIAMI, admin.id),
    ]);
    const r = await m.llamar(
      'GET',
      `/datos/admin/repartidores/${ana.id}/equipo`,
      undefined,
      admin.token,
    );
    expect(r.datos.opciones.map((o: { id: string }) => o.id).sort()).toEqual(
      [deMiami, 'eq-gerente-2'].sort(),
    );
    const p = await m.llamar(
      'POST',
      `/datos/admin/repartidores/${ana.id}/equipo`,
      { equipoId: 'eq-gerente-2' },
      admin.token,
    );
    expect(p.estado, JSON.stringify(p.datos)).toBe(200);
  });
});

describe('C-VARIOS-GERENTES: el aviso llega al Gerente nombrado sin «línea»', () => {
  it('al asignar al equipo del segundo Gerente, él recibe el aviso', async () => {
    const { m, admin, ana, conductor } = await escenario();
    const segunda = await conductor('Gerente Dos Ejemplo', '+13055550147', MIAMI);
    await m.DB.batch([
      m.DB.prepare(
        "INSERT INTO equipos (id, nombre, zona_id, lider_id, codigo, creado_por) VALUES ('eq-gerente-2', 'Equipo Segunda', ?, ?, 'EQUIPOSEG', ?)",
      ).bind(MIAMI, segunda.id, admin.id),
      m.DB.prepare(
        "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en, nombrado_por) VALUES ('gz-2', ?, ?, 'eq-gerente-2', 'gerente', datetime('now'), ?)",
      ).bind(segunda.id, MIAMI, admin.id),
    ]);
    await m.llamar(
      'POST',
      `/datos/admin/repartidores/${ana.id}/equipo`,
      { equipoId: 'eq-gerente-2' },
      admin.token,
    );
    const aviso = await m.DB.prepare(
      "SELECT 1 AS si FROM avisos_enviados WHERE usuario_id = ? AND datos_json LIKE '%equipo_nuevo%'",
    )
      .bind(segunda.id)
      .first();
    expect(aviso).not.toBeNull();
  });
});
