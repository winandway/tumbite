import { describe, expect, it } from 'vitest';
import { EL_VIGIA } from './pruebas/comidaVe';
import { mundo } from './pruebas/agentesMundo';

/**
 * C-OPERACIONES-DESDE-SUPERADMIN (10 dic 2026, orden de Richard) — todos los países. El equipo de
 * Divoox da de alta a un Gerente de Operaciones desde la ficha del Gerente de Zona en el superadmin,
 * sin depender de que el Gerente entre a su panel. Queda en `auditoria_admin`; nadie fuera del
 * equipo puede hacerlo; y el Gerente de Operaciones entra con su celular, su código y su PIN aunque
 * su Gerente nunca haya entrado ni aceptado su acuerdo.
 */

const OP_TEL = '0414-9990077';

async function gerenteQueNuncaEntro() {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  // Nombrado y con panel, pero sin entrar nunca: sin PIN, sin contraseña, sin sesiones y sin acuerdo.
  const a = await m.agente('Pedro Salas', EL_VIGIA.id, false);
  await m.DB.prepare('UPDATE agentes SET pin_hash = NULL, clave_hash = NULL WHERE id = ?')
    .bind(a.id)
    .run();
  await m.DB.prepare('DELETE FROM agentes_sesiones WHERE agente_id = ?').bind(a.id).run();
  await m.DB.prepare(
    'UPDATE gerentes_zona SET acuerdo_version = NULL, acuerdo_aceptado_en = NULL WHERE usuario_id = ?',
  )
    .bind(a.usuarioId)
    .run();
  return { m, a };
}

describe('C-OPERACIONES-DESDE-SUPERADMIN: el superadmin agrega Gerentes de Operaciones', () => {
  it('crea al Gerente de Operaciones con parte 0 y sin topes, lo muestra en la ficha y queda en la auditoría', async () => {
    const { m, a } = await gerenteQueNuncaEntro();
    const r = await m.admin('POST', `agentes/${a.id}/operaciones`, {
      nombre: 'carla mendoza',
      telefono: OP_TEL,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.id).toBeTruthy();
    expect(r.datos.operaciones).toEqual([
      expect.objectContaining({
        id: r.datos.id,
        nombre: 'Carla Mendoza',
        estado: 'activo',
        parteBp: 0,
        topeVentaDia: null,
        topePagoDia: null,
      }),
    ]);
    // La ficha del superadmin lo muestra.
    const ficha = await m.admin('GET', `agentes/${a.id}`);
    expect(ficha.datos.operaciones.map((o: { id: string }) => o.id)).toEqual([r.datos.id]);
    // Queda en la auditoría con quién lo hizo.
    const aud = await m.DB.prepare(
      "SELECT actor_id, objeto, despues_json FROM auditoria_admin WHERE accion = 'agente.operaciones.agregar'",
    ).first<{ actor_id: string; objeto: string; despues_json: string }>();
    expect(aud).toMatchObject({ actor_id: m.e.admin.id, objeto: `agente:${a.id}` });
    expect(JSON.parse(aud!.despues_json)).toMatchObject({ operador: r.datos.id, parteBp: 0 });
    // Su ciudad es la del Gerente.
    const perfil = await m.DB.prepare(
      'SELECT zona_id FROM operaciones_perfil WHERE operador_id = ?',
    )
      .bind(r.datos.id)
      .first<{ zona_id: string }>();
    expect(perfil?.zona_id).toBe(EL_VIGIA.id);
  });

  it('acepta parte y topes, y respeta las mismas validaciones (celular, duplicados, límites)', async () => {
    const { m, a } = await gerenteQueNuncaEntro();
    const ok = await m.admin('POST', `agentes/${a.id}/operaciones`, {
      nombre: 'Carla Mendoza',
      telefono: OP_TEL,
      parteBp: 1_500,
      topeVentaDia: 50_000,
      topePagoDia: 20_000,
    });
    expect(ok.estado, JSON.stringify(ok.datos)).toBe(201);
    expect(ok.datos.operaciones[0]).toMatchObject({
      parteBp: 1_500,
      topeVentaDia: 50_000,
      topePagoDia: 20_000,
    });
    // El mismo celular otra vez: 409.
    const doble = await m.admin('POST', `agentes/${a.id}/operaciones`, {
      nombre: 'Otra Persona',
      telefono: OP_TEL,
    });
    expect(doble.estado).toBe(409);
    // El celular del propio Gerente: 409.
    expect(
      (
        await m.admin('POST', `agentes/${a.id}/operaciones`, {
          nombre: 'Otra Persona',
          telefono: a.telefono,
        })
      ).estado,
    ).toBe(409);
    // Letras en el celular y un nombre sin apellido: no pasan la casilla (400).
    expect(
      (
        await m.admin('POST', `agentes/${a.id}/operaciones`, {
          nombre: 'Ana Ruiz',
          telefono: 'abc',
        })
      ).estado,
    ).toBe(400);
    expect(
      (
        await m.admin('POST', `agentes/${a.id}/operaciones`, {
          nombre: 'Ana',
          telefono: '0414-9990078',
        })
      ).estado,
    ).toBe(400);
    // Parte de más del 50 %: 400.
    expect(
      (
        await m.admin('POST', `agentes/${a.id}/operaciones`, {
          nombre: 'Ana Ruiz',
          telefono: '0414-9990078',
          parteBp: 6_000,
        })
      ).estado,
    ).toBe(400);
    // Un Gerente que no existe: 404.
    expect(
      (
        await m.admin('POST', 'agentes/no-existe/operaciones', {
          nombre: 'Ana Ruiz',
          telefono: '0414-9990078',
        })
      ).estado,
    ).toBe(404);
  });

  it('nadie fuera del equipo de Divoox puede agregar: 403 y no se crea nada', async () => {
    const { m, a } = await gerenteQueNuncaEntro();
    const cliente = await m.e.m.cuenta('cliente', 'Mario Paz');
    const r = await m.e.m.llamar(
      'POST',
      `/datos/admin/agentes/${a.id}/operaciones`,
      { nombre: 'Carla Mendoza', telefono: OP_TEL },
      cliente.token,
    );
    expect(r.estado).toBe(403);
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM gerentes_operaciones').first<{
      n: number;
    }>();
    expect(Number(n?.n)).toBe(0);
  });

  it('el Gerente de Operaciones entra con su celular, su código y crea su PIN aunque su Gerente nunca haya entrado', async () => {
    const { m, a } = await gerenteQueNuncaEntro();
    const r = await m.admin('POST', `agentes/${a.id}/operaciones`, {
      nombre: 'Carla Mendoza',
      telefono: OP_TEL,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const login = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: OP_TEL });
    expect(login.estado, JSON.stringify(login.datos)).toBe(200);
    expect(login.datos).toMatchObject({ paso: 'codigo', pidePin: false });
    expect(login.datos.codigoPrueba).toBeTruthy();
    const v = await m.e.m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: login.datos.codigoPrueba },
      undefined,
      { cookie: m.galleta(login.res) },
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    const op = m.galleta(v.res);
    const yo = await m.como(op, 'GET', 'me');
    expect(yo.estado, JSON.stringify(yo.datos)).toBe(200);
    expect(yo.datos.agente).toMatchObject({ nombre: 'Carla Mendoza', tienePin: false });
    expect((await m.como(op, 'POST', 'pin', { pin: '3691' })).estado).toBe(200);
    expect((await m.como(op, 'GET', 'me')).datos.agente.tienePin).toBe(true);
    // Su Gerente sigue sin haber entrado nunca.
    const g = await m.DB.prepare('SELECT pin_hash FROM agentes WHERE id = ?')
      .bind(a.id)
      .first<{ pin_hash: string | null }>();
    expect(g?.pin_hash).toBeNull();
    // Y cuando el Gerente entra, lo ve en su pestaña «Operaciones» y lo maneja como siempre.
    const gerente = await m.sesionCelular(a.telefono);
    const lista = await m.como(gerente, 'GET', 'operations');
    expect(lista.estado, JSON.stringify(lista.datos)).toBe(200);
    expect(lista.datos.personas).toEqual([
      expect.objectContaining({ id: r.datos.id, nombre: 'Carla Mendoza', conPin: true }),
    ]);
  });
});
