import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { EL_VIGIA } from './pruebas/comidaVe';
import { mundo } from './pruebas/agentesMundo';
import { equipoDelLider } from './equipoLider';

/**
 * C-PANEL-GERENTE y C-REGISTRO-GERENTE (7 dic 2026, Richard: «el panel de control que le vamos a
 * entregar al Gerente de Zona… cuántas personas están en vivo, la opción de hacer el KYC») — todos los
 * países. El Gerente ve en vivo a SU equipo y registra conductores solo en SU ciudad, con la misma alta
 * del equipo interno.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

function forma(zonaId: string, extra: Record<string, string> = {}) {
  const f = new FormData();
  const campos: Record<string, string> = {
    nombre: 'Luis Ejemplo Pérez',
    telefono: '04241239876',
    zonaId,
    fechaNacimiento: '1994-03-02',
    cedula: 'V-21.555.444',
    marca: 'Motos Ejemplo',
    modelo: 'M150',
    color: 'Rojo',
    anio: '2022',
    placa: 'AC2D34E',
    consentimiento: 'si',
    ...extra,
  };
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  for (const foto of ['doc_frente', 'cara', 'moto_frente', 'moto_placa', 'registro'])
    f.set(foto, new Blob([JPEG], { type: 'image/jpeg' }), `${foto}.jpg`);
  return f;
}

async function listo() {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente('Gerente Ejemplo');
  // Su equipo, como lo crea el sistema al nombrarlo.
  const eq = await m.DB.prepare('SELECT id FROM equipos WHERE lider_id = ? AND activo = 1')
    .bind(a.usuarioId)
    .first<{ id: string }>();
  const registrar = async (f: FormData, cookie = a.cookie) => {
    const r = await m.e.m.crudo('/datos/agent/drivers/register', {
      method: 'POST',
      headers: { cookie },
      body: f,
    });
    return { estado: r.status, datos: (await r.json()) as Record<string, any> };
  };
  return { m, a, equipo: eq?.id ?? null, registrar };
}

describe('C-PANEL-GERENTE · «En vivo» del Gerente de Zona', () => {
  it('ve su equipo con la misma cuenta que «Mi equipo» de Driver, y solo su equipo', async () => {
    const { m, a, equipo } = await listo();
    expect(equipo).toBeTruthy();
    const c = await m.conductor('Pedro Equipo');
    await m.DB.prepare('INSERT INTO miembros_equipo (equipo_id, usuario_id) VALUES (?, ?)')
      .bind(equipo, c.id)
      .run();
    // Alguien de otro equipo no aparece.
    await m.conductor('Ajeno Ejemplo');
    const r = await m.como(a.cookie, 'GET', 'team');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.esGerente).toBe(true);
    expect(r.datos.zona.id).toBe(EL_VIGIA.id);
    // La pieza única: los mismos contadores que ve el Gerente en Driver.
    const vista = await equipoDelLider(m.DB, a.usuarioId);
    expect(r.datos.equipo.contadores).toEqual(vista?.contadores);
    const nombres = (r.datos.equipo.personas as { nombre: string }[]).map((p) => p.nombre);
    expect(nombres).toContain('Pedro Equipo');
    expect(nombres).not.toContain('Ajeno Ejemplo');
    for (const persona of r.datos.equipo.personas) {
      for (const campo of ['ubicacion', 'comparteUbicacion', 'vistoEn', 'directo'])
        expect(persona).not.toHaveProperty(campo);
    }
    // Nada sensible: ni documentos ni saldo.
    expect(JSON.stringify(r.datos)).not.toMatch(/cedula|selfie|doc_frente|"saldo":\d|"monto"/i);
  });

  it('un vendedor que no es Gerente no ve ningún equipo', async () => {
    const { m } = await listo();
    const legado = await m.agenteLegado('Vendedor de antes');
    const r = await m.como(legado.cookie, 'GET', 'team');
    expect(r.estado).toBe(200);
    expect(r.datos.esGerente).toBe(false);
    expect(r.datos.equipo).toBeNull();
    expect((await m.como(legado.cookie, 'GET', 'owed')).datos).toEqual({
      deudores: [],
      apagados: [],
    });
    expect((await m.como(legado.cookie, 'GET', 'team/stuck')).datos).toEqual({ cuentas: [] });
    expect(
      (await m.como(legado.cookie, 'POST', 'team/stuck/otra/contact', { incidentes: ['x'] }))
        .estado,
    ).toBe(403);
  });

  it('sin sesión no se ve nada', async () => {
    const { m } = await listo();
    const r = await m.como('', 'GET', 'team');
    expect(r.estado).toBe(401);
  });
});

describe('C-REGISTRO-GERENTE · el Gerente registra y verifica conductores', () => {
  it('registra en su ciudad: todo queda en revisión de Divoox, entra a su equipo y a su nombre', async () => {
    const { m, a, equipo, registrar } = await listo();
    const r = await registrar(forma(EL_VIGIA.id));
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.id as string;
    const u = await m.DB.prepare('SELECT rol, alta_equipo_por, zona_id FROM usuarios WHERE id = ?')
      .bind(id)
      .first<Record<string, string>>();
    expect(u).toMatchObject({
      rol: 'repartidor',
      alta_equipo_por: a.usuarioId,
      zona_id: EL_VIGIA.id,
    });
    // La identidad la aprueba una persona del equipo de Divoox (disparador de la Fase 2): queda enviada.
    const k = await m.DB.prepare('SELECT estado, doc_frente, selfie FROM kyc WHERE usuario_id = ?')
      .bind(id)
      .first<Record<string, string | null>>();
    expect(k?.estado).toBe('pendiente');
    expect(k?.doc_frente).toBeTruthy();
    expect(k?.selfie).toBeTruthy();
    const v = await m.DB.prepare('SELECT estado FROM vehiculos WHERE conductor_id = ?')
      .bind(id)
      .first<{ estado: string }>();
    expect(v?.estado).toBe('en_revision');
    const docs = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id WHERE v.conductor_id = ? AND d.estado = 'pendiente'",
    )
      .bind(id)
      .first<{ n: number }>();
    expect(Number(docs?.n)).toBeGreaterThanOrEqual(3);
    // Nunca se le dice «activa» antes de tiempo.
    expect(r.datos.aviso.texto).toMatch(/revisa tus datos/);
    expect(r.datos.aviso.texto).not.toMatch(/cuenta está activa/);
    const miembro = await m.DB.prepare(
      'SELECT 1 AS si FROM miembros_equipo WHERE equipo_id = ? AND usuario_id = ?',
    )
      .bind(equipo, id)
      .first();
    expect(miembro).toBeTruthy();
    const audit = await m.DB.prepare(
      "SELECT actor_id, despues_json FROM auditoria_admin WHERE accion = 'conductor.alta_equipo' AND objeto = ?",
    )
      .bind(`usuario:${id}`)
      .first<{ actor_id: string; despues_json: string }>();
    expect(audit?.actor_id).toBe(a.usuarioId);
    expect(JSON.parse(audit?.despues_json ?? '{}')).toMatchObject({ porGerente: true });
  });

  it('no registra fuera de su ciudad (aunque la otra ciudad exista y reciba conductores)', async () => {
    const { m, registrar } = await listo();
    expect((await abrirCaracas(m.e)).estado).toBe(201);
    const r = await registrar(forma(CCS.id));
    expect(r.estado).toBe(404);
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM usuarios WHERE telefono_canonico = '584241239876'",
    ).first<{ n: number }>();
    expect(Number(n?.n)).toBe(0);
  });

  it('un vendedor que no es Gerente no registra a nadie', async () => {
    const { m, registrar } = await listo();
    const legado = await m.agenteLegado('Vendedor de antes');
    const r = await registrar(forma(EL_VIGIA.id), legado.cookie);
    expect(r.estado).toBe(403);
  });

  it('sin la casilla de consentimiento no se crea nada', async () => {
    const { m, registrar } = await listo();
    const f = forma(EL_VIGIA.id);
    f.delete('consentimiento');
    const r = await registrar(f);
    expect(r.estado).toBe(422);
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM usuarios WHERE telefono_canonico = '584241239876'",
    ).first<{ n: number }>();
    expect(Number(n?.n)).toBe(0);
  });
});

describe('C-PIN-OLVIDADO · el Gerente que olvidó su PIN', () => {
  it('el equipo lo reinicia: se cierran sus sesiones y al entrar crea uno nuevo', async () => {
    const { m, a } = await listo();
    expect((await m.como(a.cookie, 'GET', 'me')).estado).toBe(200);
    const r = await m.admin('PATCH', `agentes/${a.id}`, { reiniciarPin: true });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const f = await m.DB.prepare(
      'SELECT pin_hash, pin_fallidos, bloqueado_en FROM agentes WHERE id = ?',
    )
      .bind(a.id)
      .first<{ pin_hash: string | null; pin_fallidos: number; bloqueado_en: string | null }>();
    expect(f).toMatchObject({ pin_hash: null, pin_fallidos: 0, bloqueado_en: null });
    // La sesión que tenía abierta ya no sirve.
    expect((await m.como(a.cookie, 'GET', 'me')).estado).toBe(401);
    // Entra con su celular y su código, sin PIN, y el panel le pide crear uno.
    const entrada = await m.e.m.llamar('POST', '/datos/agent/login/phone', {
      telefono: a.telefono,
    });
    expect(entrada.datos.pidePin).toBe(false);
    const auditoria = await m.DB.prepare(
      "SELECT despues_json FROM auditoria_admin WHERE accion = 'agente.cambiar' AND objeto = ?",
    )
      .bind(`agente:${a.id}`)
      .first<{ despues_json: string }>();
    expect(JSON.parse(auditoria?.despues_json ?? '{}')).toMatchObject({ reiniciarPin: true });
  });

  it('un Gerente no puede reiniciar su propio PIN desde su panel', async () => {
    const { m, a } = await listo();
    const r = await m.e.m.llamar(
      'PATCH',
      `/datos/admin/agentes/${a.id}`,
      { reiniciarPin: true },
      undefined,
      {
        cookie: a.cookie,
      },
    );
    expect(r.estado).toBe(401);
  });
});
