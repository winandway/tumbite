import { describe, expect, it } from 'vitest';
import {
  PERMISOS_DELEGABLES,
  PERMISO_KYC,
  PERMISO_KYC_REVISAR,
  PERMISO_PANICO_ZONA,
  PERMISO_PROBAR_TIMBRE,
  PERMISO_REGISTROS,
  PERMISO_REGISTROS_CONTACTO,
  PERMISO_SOPORTE,
} from '@tumbite/compartido';
import { PIN_PRUEBA, mundo } from './pruebas/agentesMundo';

/**
 * C-DELEGAR-GERENTE (13 dic 2026, Richard por Gerencia: «él con un toggle puede activar o quitar una
 * herramienta que él tenga») — todos los países. El Gerente de Zona enciende o apaga a SU equipo de
 * operaciones solo lo que él tiene; nunca dinero ni el contacto de los registros; Divoox puede
 * bloquearle una herramienta para que no la pase.
 */
const OP_TEL = '0414-9990031';

async function escenario() {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente('Gerente De Ejemplo');
  const lista = await m.como(a.cookie, 'GET', 'operations');
  const ag = await m.como(a.cookie, 'POST', 'operations', {
    nombre: 'Operaciones De Ejemplo',
    telefono: OP_TEL,
    zonaId: lista.datos.ciudades[0].id,
    parteBp: 1_000,
    pin: PIN_PRUEBA,
  });
  expect(ag.estado, JSON.stringify(ag.datos)).toBe(201);
  return { m, a, opId: ag.datos.id as string };
}

type Escenario = Awaited<ReturnType<typeof escenario>>;

const dar = (e: Escenario, permiso: string, activo: boolean, opId = e.opId) =>
  e.m.como(e.a.cookie, 'PUT', `team-permissions/${opId}`, { permiso, activo });

const delOperador = async (e: Escenario) => {
  const r = await e.m.admin('GET', 'permisos-gerentes');
  for (const c of r.datos.ciudades as {
    personas: { id: string; permisos: Record<string, boolean> }[];
  }[])
    for (const x of c.personas) if (x.id === e.opId) return x.permisos;
  throw new Error('no apareció el gerente de operaciones');
};

const encenderAlGerente = async (e: Escenario, permiso: string, activo = true) => {
  const r = await e.m.admin('PUT', 'permisos-gerentes', {
    tipo: 'gerente',
    id: e.a.id,
    permiso,
    activo,
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
};

describe('C-DELEGAR-GERENTE: qué se puede pasar al equipo', () => {
  // C-KYC-ZONA (15 dic 2026, Richard por Gerencia): se suma revisar las verificaciones de su ciudad.
  // Siguen fuera el dinero y el contacto de los registros.
  it('solo kyc, revisar verificaciones, registros, soporte y pánicos; nunca el contacto de los registros ni lo de dinero', () => {
    // C-PANICO-PREGUNTA: los pánicos de su ciudad también los atiende su equipo de operaciones.
    expect(PERMISOS_DELEGABLES.map((p) => p.clave).sort()).toEqual(
      [
        PERMISO_KYC,
        PERMISO_REGISTROS,
        PERMISO_SOPORTE,
        PERMISO_KYC_REVISAR,
        PERMISO_PANICO_ZONA,
        // C-CARRERA-DE-PRUEBA: mandar una carrera de prueba a un conductor de su ciudad.
        PERMISO_PROBAR_TIMBRE,
      ].sort(),
    );
    expect(PERMISOS_DELEGABLES.map((p) => p.clave)).not.toContain(PERMISO_REGISTROS_CONTACTO);
  });
});

describe('C-DELEGAR-GERENTE: el Gerente de Zona y su equipo', () => {
  it('ve sus herramientas y a su equipo; no puede dar lo que él no tiene', async () => {
    const e = await escenario();
    await encenderAlGerente(e, PERMISO_SOPORTE, false);
    const v = await e.m.como(e.a.cookie, 'GET', 'team-permissions');
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    const soporte = (v.datos.herramientas as { clave: string; laTienes: boolean }[]).find(
      (h) => h.clave === PERMISO_SOPORTE,
    );
    expect(soporte?.laTienes).toBe(false);
    expect((v.datos.equipo as { id: string }[]).map((x) => x.id)).toEqual([e.opId]);
    const r = await dar(e, PERMISO_SOPORTE, true);
    expect(r.estado).toBe(403);
    expect(r.datos.codigo).toBe('herramienta_no_la_tienes');
    expect((await delOperador(e))[PERMISO_SOPORTE]).toBe(false);
  });

  it('da y quita una herramienta suya, y queda en la bitácora con su nombre de usuario', async () => {
    const e = await escenario();
    await encenderAlGerente(e, PERMISO_SOPORTE);
    const r = await dar(e, PERMISO_SOPORTE, true);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect((await delOperador(e))[PERMISO_SOPORTE]).toBe(true);
    const v = await e.m.como(e.a.cookie, 'GET', 'team-permissions');
    expect(
      (v.datos.equipo as { permisos: Record<string, boolean> }[])[0]?.permisos[PERMISO_SOPORTE],
    ).toBe(true);
    const bit = await e.m.DB.prepare(
      "SELECT a.actor_id, g.usuario_id FROM auditoria_admin a JOIN agentes g ON g.id = ? WHERE a.accion = 'gerente.permiso' ORDER BY a.id DESC LIMIT 1",
    )
      .bind(e.a.id)
      .first<{ actor_id: string; usuario_id: string }>();
    expect(bit?.actor_id).toBe(bit?.usuario_id);
    expect((await dar(e, PERMISO_SOPORTE, false)).estado).toBe(200);
    expect((await delOperador(e))[PERMISO_SOPORTE]).toBe(false);
  });

  it('la verificación de conductores se pasa por su palanca de siempre', async () => {
    const e = await escenario();
    await encenderAlGerente(e, PERMISO_KYC);
    expect((await dar(e, PERMISO_KYC, true)).estado).toBe(200);
    const f = await e.m.DB.prepare('SELECT puede_kyc FROM gerentes_operaciones WHERE id = ?')
      .bind(e.opId)
      .first<{ puede_kyc: number }>();
    expect(Number(f?.puede_kyc)).toBe(1);
  });

  it('el contacto de los registros y lo no construido no se delegan', async () => {
    const e = await escenario();
    await encenderAlGerente(e, PERMISO_REGISTROS);
    await encenderAlGerente(e, PERMISO_REGISTROS_CONTACTO);
    for (const p of [PERMISO_REGISTROS_CONTACTO, 'saldos.ver', 'no.existe']) {
      const r = await dar(e, p, true);
      expect(r.estado, p).toBe(403);
    }
    expect((await delOperador(e))[PERMISO_REGISTROS_CONTACTO]).toBe(false);
  });

  it('solo a SU equipo: una persona de otro gerente da 404', async () => {
    const e = await escenario();
    await encenderAlGerente(e, PERMISO_SOPORTE);
    const otro = await e.m.agente('Otro Gerente De Ejemplo');
    const r = await e.m.como(otro.cookie, 'PUT', `team-permissions/${e.opId}`, {
      permiso: PERMISO_SOPORTE,
      activo: true,
    });
    expect(r.estado).toBe(404); // la persona no es de su equipo (sin decir nada más)…
    await e.m.admin('PUT', 'permisos-gerentes', {
      tipo: 'gerente',
      id: otro.id,
      permiso: PERMISO_SOPORTE,
      activo: true,
    });
    const r2 = await e.m.como(otro.cookie, 'PUT', `team-permissions/${e.opId}`, {
      permiso: PERMISO_SOPORTE,
      activo: true,
    });
    expect(r2.estado).toBe(404); // …ni aunque él tenga la herramienta.
  });

  it('Divoox bloquea una herramienta: no se puede pasar, pero sí apagar', async () => {
    const e = await escenario();
    await encenderAlGerente(e, PERMISO_SOPORTE);
    expect((await dar(e, PERMISO_SOPORTE, true)).estado).toBe(200);
    const b = await e.m.admin('PUT', 'permisos-gerentes/bloqueo', {
      agenteId: e.a.id,
      permiso: PERMISO_SOPORTE,
      bloqueado: true,
    });
    expect(b.estado, JSON.stringify(b.datos)).toBe(200);
    const lista = await e.m.admin('GET', 'permisos-gerentes');
    const yo = (lista.datos.ciudades as { personas: { id: string; sinDelegar?: string[] }[] }[])
      .flatMap((c) => c.personas)
      .find((x) => x.id === e.a.id);
    expect(yo?.sinDelegar).toEqual([PERMISO_SOPORTE]);
    expect((await dar(e, PERMISO_SOPORTE, false)).estado).toBe(200);
    const r = await dar(e, PERMISO_SOPORTE, true);
    expect(r.estado).toBe(403);
    expect(r.datos.codigo).toBe('herramienta_bloqueada');
    // El bloqueo no le quita la herramienta a él.
    expect((await e.m.como(e.a.cookie, 'GET', 'me')).datos.agente.permisos[PERMISO_SOPORTE]).toBe(
      true,
    );
  });

  it('el gerente de operaciones no reparte herramientas', async () => {
    const e = await escenario();
    const ent = await e.m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: OP_TEL });
    const v = await e.m.e.m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: ent.datos.codigoPrueba },
      undefined,
      {
        cookie: e.m.galleta(ent.res),
      },
    );
    const op = e.m.galleta(v.res);
    expect((await e.m.como(op, 'POST', 'pin', { pin: '3692' })).estado).toBe(200);
    expect((await e.m.como(op, 'GET', 'team-permissions')).estado).toBe(403);
    expect(
      (
        await e.m.como(op, 'PUT', `team-permissions/${e.opId}`, {
          permiso: PERMISO_SOPORTE,
          activo: true,
        })
      ).estado,
    ).toBe(403);
  });
});
