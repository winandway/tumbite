import { describe, expect, it } from 'vitest';
import { PIN_PRUEBA, type Mundo, mundo } from './pruebas/agentesMundo';
import {
  AGENTE_SOLO_VENDE_SALDO,
  CLAVE_PALANCA_KYC_INICIAL,
  ZONA_OPERACIONES_CON_KYC,
  sembrarPalancaKyc,
} from './palancaKyc';

/**
 * C-PALANCA-KYC (11 dic 2026, Richard por Gerencia: «yo necesito autorizar desde aquí quién sí y
 * quién no») — todos los países. «Puede verificar conductores (KYC)» es un permiso por persona. Con
 * la palanca apagada el SERVIDOR rechaza registrar y verificar (no basta con esconder el botón), y
 * todo lo demás sigue igual.
 */
const OP_TEL = '0414-9990011';
const PIN_OP = '3691';

async function escenario() {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente('Gerente De Ejemplo');
  expect((await m.fondo(a.id, 40_000)).estado).toBe(200);
  const c = await m.conductor('Conductor De Ejemplo', 40_000);
  const eq = await m.DB.prepare('SELECT id FROM equipos WHERE lider_id = ? AND activo = 1')
    .bind(a.usuarioId)
    .first<{ id: string }>();
  await m.DB.prepare('INSERT INTO miembros_equipo (equipo_id, usuario_id) VALUES (?, ?)')
    .bind(eq?.id, c.id)
    .run();
  return { m, a, c };
}

async function conOperador() {
  const e = await escenario();
  const { m, a } = e;
  const lista = await m.como(a.cookie, 'GET', 'operations');
  const ag = await m.como(a.cookie, 'POST', 'operations', {
    nombre: 'Operaciones De Ejemplo',
    telefono: OP_TEL,
    zonaId: lista.datos.ciudades[0].id,
    parteBp: 1_000,
    pin: PIN_PRUEBA,
  });
  expect(ag.estado, JSON.stringify(ag.datos)).toBe(201);
  const r = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: OP_TEL });
  const v = await m.e.m.llamar(
    'POST',
    '/datos/agent/verify',
    { codigo: r.datos.codigoPrueba },
    undefined,
    { cookie: m.galleta(r.res) },
  );
  expect(v.estado, JSON.stringify(v.datos)).toBe(200);
  const op = m.galleta(v.res);
  expect((await m.como(op, 'POST', 'pin', { pin: PIN_OP })).estado).toBe(200);
  return { ...e, op, opId: ag.datos.id as string };
}

/** Las tres puertas de la verificación de conductores en el panel del Gerente. */
async function puertas(m: Mundo, cookie: string, conductorId: string) {
  const forma = new FormData();
  forma.set('nombre', 'Persona');
  const registrar = await m.e.m.crudo('/datos/agent/drivers/register', {
    method: 'POST',
    headers: { cookie },
    body: forma,
  });
  const ver = await m.como(cookie, 'GET', `drivers/${conductorId}/verification`);
  const completar = await m.e.m.crudo(`/datos/agent/drivers/${conductorId}/verification`, {
    method: 'POST',
    headers: { cookie },
    body: new FormData(),
  });
  return { registrar, ver, completar };
}

describe('C-PALANCA-KYC: el Gerente de Zona', () => {
  it('nace ENCENDIDO: registra y ve la verificación, y su panel lo sabe', async () => {
    const { m, a, c } = await escenario();
    expect((await m.como(a.cookie, 'GET', 'me')).datos.agente.puedeKyc).toBe(true);
    expect((await m.como(a.cookie, 'GET', 'team')).datos.puedeKyc).toBe(true);
    const p = await puertas(m, a.cookie, c.id);
    expect(p.ver.estado).toBe(200);
    // Pasa la palanca: lo que frena ahora es que el formulario va incompleto, no el permiso.
    expect(p.registrar.status).not.toBe(403);
    expect(p.completar.status).not.toBe(403);
  });

  it('apagado por el superadministrador: el servidor rechaza las tres puertas con 403 y un mensaje claro', async () => {
    const { m, a, c } = await escenario();
    const r = await m.admin('PUT', `agentes/${a.id}/kyc`, { puede: false });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect((await m.como(a.cookie, 'GET', 'me')).datos.agente.puedeKyc).toBe(false);
    expect((await m.como(a.cookie, 'GET', 'team')).datos.puedeKyc).toBe(false);
    const p = await puertas(m, a.cookie, c.id);
    expect(p.ver.estado).toBe(403);
    expect(p.ver.datos.codigo).toBe('sin_permiso_kyc');
    // El mensaje sale en el idioma de quien pide (aquí, inglés): claro en los dos.
    expect(p.ver.datos.error).toMatch(
      /no tiene permiso para registrar ni verificar conductores|permission to register or verify drivers/,
    );
    expect(p.registrar.status).toBe(403);
    expect(p.completar.status).toBe(403);
    // No quedó ninguna firma de registro ni de verificación.
    const firmas = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM operaciones_firmas WHERE tipo IN ('registro', 'verificacion')",
    ).first<{ n: number }>();
    expect(firmas?.n).toBe(0);
  });

  it('apagado, todo lo demás sigue igual: vende saldo, ve su equipo y su caja', async () => {
    const { m, a, c } = await escenario();
    await m.admin('PUT', `agentes/${a.id}/kyc`, { puede: false });
    expect((await m.como(a.cookie, 'GET', 'team')).datos.esGerente).toBe(true);
    expect((await m.como(a.cookie, 'GET', 'cash')).estado).toBe(200);
    expect((await m.como(a.cookie, 'POST', 'drivers/find', { telefono: c.telefono })).estado).toBe(
      200,
    );
    const venta = await m.como(a.cookie, 'POST', 'sales', {
      conductorId: c.id,
      monto: 1_000,
      idem: 'venta-sin-kyc-1',
    });
    expect(venta.estado, JSON.stringify(venta.datos)).toBe(201);
  });

  it('cada cambio queda en la auditoría con quién lo hizo, y se ve en las dos fichas del superadministrador', async () => {
    const { m, a } = await escenario();
    await m.admin('PUT', `agentes/${a.id}/kyc`, { puede: false });
    const fila = await m.DB.prepare(
      "SELECT actor_id, antes_json, despues_json FROM auditoria_admin WHERE accion = 'agente.kyc' AND objeto = ?",
    )
      .bind(`agente:${a.id}`)
      .first<{ actor_id: string; antes_json: string; despues_json: string }>();
    expect(fila?.actor_id).toBe(m.e.admin.id);
    expect(JSON.parse(fila!.antes_json)).toEqual({ puedeKyc: true });
    expect(JSON.parse(fila!.despues_json)).toMatchObject({ puedeKyc: false });
    expect((await m.admin('GET', `agentes/${a.id}`)).datos.agente.puedeKyc).toBe(false);
    const gerentes = await m.admin('GET', 'gerentes-zona');
    const suyo = (
      gerentes.datos.gerentes as { caja: { agenteId: string; puedeKyc: boolean } | null }[]
    ).find((g) => g.caja?.agenteId === a.id);
    expect(suyo?.caja?.puedeKyc).toBe(false);
    // Solo el superadministrador: el Gerente no se la enciende a sí mismo.
    const solo = await m.e.m.llamar(
      'PUT',
      `/datos/admin/agentes/${a.id}/kyc`,
      { puede: true },
      undefined,
      {
        cookie: a.cookie,
      },
    );
    expect(solo.estado).toBe(401);
    expect((await m.como(a.cookie, 'GET', 'me')).datos.agente.puedeKyc).toBe(false);
  });
});

describe('C-PALANCA-KYC: el gerente de operaciones', () => {
  it('nace APAGADO aunque su Gerente esté encendido: 403 en las tres puertas', async () => {
    const { m, c, op } = await conOperador();
    expect((await m.como(op, 'GET', 'me')).datos.agente.puedeKyc).toBe(false);
    expect((await m.como(op, 'GET', 'team')).datos.puedeKyc).toBe(false);
    const p = await puertas(m, op, c.id);
    expect(p.ver.estado).toBe(403);
    expect(p.ver.datos.codigo).toBe('sin_permiso_kyc');
    expect(p.registrar.status).toBe(403);
    expect(p.completar.status).toBe(403);
    // Lo demás sigue: ve el equipo y la caja de operaciones.
    expect((await m.como(op, 'GET', 'team')).estado).toBe(200);
    expect((await m.como(op, 'GET', 'cash')).estado).toBe(200);
  });

  it('el superadministrador se la enciende, con auditoría, y entonces pasa', async () => {
    const { m, a, c, op, opId } = await conOperador();
    const r = await m.admin('PUT', `agentes/${a.id}/operaciones/${opId}/kyc`, { puede: true });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect((await m.como(op, 'GET', 'me')).datos.agente.puedeKyc).toBe(true);
    expect((await puertas(m, op, c.id)).ver.estado).toBe(200);
    const ficha = await m.admin('GET', `agentes/${a.id}`);
    expect(
      (ficha.datos.operaciones as { id: string; puedeKyc: boolean }[]).find((o) => o.id === opId)
        ?.puedeKyc,
    ).toBe(true);
    const fila = await m.DB.prepare(
      "SELECT actor_id, despues_json FROM auditoria_admin WHERE accion = 'agente.operaciones.kyc'",
    ).first<{ actor_id: string; despues_json: string }>();
    expect(fila?.actor_id).toBe(m.e.admin.id);
    expect(JSON.parse(fila!.despues_json)).toMatchObject({ operador: opId, puedeKyc: true });
  });

  it('su palanca es la SUYA: con el Gerente apagado y él encendido, él pasa y el Gerente no', async () => {
    const { m, a, c, op, opId } = await conOperador();
    await m.admin('PUT', `agentes/${a.id}/operaciones/${opId}/kyc`, { puede: true });
    await m.admin('PUT', `agentes/${a.id}/kyc`, { puede: false });
    expect((await puertas(m, op, c.id)).ver.estado).toBe(200);
    expect((await puertas(m, a.cookie, c.id)).ver.estado).toBe(403);
  });

  it('el operador de otro Gerente no se toca por esta ruta', async () => {
    const { m, opId } = await conOperador();
    const otro = await m.agente('Otro Gerente', undefined, false);
    expect(
      (await m.admin('PUT', `agentes/${otro.id}/operaciones/${opId}/kyc`, { puede: true })).estado,
    ).toBe(404);
  });
});

describe('C-PALANCA-KYC: los valores iniciales (una sola vez, en la migración)', () => {
  it('operaciones de Valencia encendidos, el Gerente que solo vende saldo apagado, el resto como nace', async () => {
    const { m, a, opId } = await conOperador();
    // Como si la migración todavía no hubiera corrido en esta base.
    await m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVE_PALANCA_KYC_INICIAL).run();
    const ins = (id: string, zona: string) =>
      m.DB.prepare('INSERT INTO agentes (id, nombre, correo, zona_id) VALUES (?, ?, ?, ?)').bind(
        id,
        `Gerente ${id}`,
        `${id}@ejemplo.com`,
        zona,
      );
    const op = (id: string, agente: string, estado = 'activo') =>
      m.DB.prepare(
        'INSERT INTO gerentes_operaciones (id, agente_id, nombre, telefono, estado) VALUES (?, ?, ?, ?, ?)',
      ).bind(id, agente, `Operaciones ${id}`, `+58414000${id.length}${id.charCodeAt(3)}`, estado);
    await m.DB.batch([
      ins('ag-valencia', ZONA_OPERACIONES_CON_KYC),
      ins(AGENTE_SOLO_VENDE_SALDO, 'VE-MER-ELVIGIA'),
      op('op-valencia-1', 'ag-valencia'),
      op('op-valencia-2', 'ag-valencia'),
      op('op-valencia-quitado', 'ag-valencia', 'quitado'),
    ]);
    expect(await sembrarPalancaKyc(m.DB)).toBe(true);
    const valor = async (tabla: 'agentes' | 'gerentes_operaciones', id: string) =>
      (
        await m.DB.prepare(
          tabla === 'agentes'
            ? 'SELECT puede_kyc FROM agentes WHERE id = ?'
            : 'SELECT puede_kyc FROM gerentes_operaciones WHERE id = ?',
        )
          .bind(id)
          .first<{ puede_kyc: number }>()
      )?.puede_kyc;
    expect(await valor('gerentes_operaciones', 'op-valencia-1')).toBe(1);
    expect(await valor('gerentes_operaciones', 'op-valencia-2')).toBe(1);
    expect(await valor('gerentes_operaciones', 'op-valencia-quitado')).toBe(0);
    expect(await valor('gerentes_operaciones', opId)).toBe(0); // el de otra ciudad
    expect(await valor('agentes', 'ag-valencia')).toBe(1);
    expect(await valor('agentes', a.id)).toBe(1);
    expect(await valor('agentes', AGENTE_SOLO_VENDE_SALDO)).toBe(0);
    // Una sola vez: lo que el superadministrador cambie después NO se pisa en la siguiente publicación.
    await m.DB.prepare('UPDATE agentes SET puede_kyc = 1 WHERE id = ?')
      .bind(AGENTE_SOLO_VENDE_SALDO)
      .run();
    expect(await sembrarPalancaKyc(m.DB)).toBe(false);
    expect(await valor('agentes', AGENTE_SOLO_VENDE_SALDO)).toBe(1);
  });
});
