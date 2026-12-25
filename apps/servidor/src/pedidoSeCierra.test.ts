import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { subirA } from './pruebas/motoVe';
import { APRUEBAN_SIN_MIRAR, vencerPedidos } from './pedidosReemplazo';
import { ROBOT_ID, asegurarCuentaRobot } from './robotIdentidad';
import { decidirPapelConductor } from './rutas/conductorPapeles';
import { decidirKyc } from './rutas/kyc';
import { MOTIVO_APRUEBA_SOLO, decidirDocumentoVehiculo, decidirVehiculo } from './rutas/servicios';
import type { Env } from './env';

/**
 * C-PEDIDO-SE-CIERRA (25 dic 2026, todos los países). Lo que el equipo pidió de nuevo se cierra, y su
 * pausa se levanta, por CUALQUIER camino por el que el conductor cumpla: subirlo desde el perfil,
 * subirlo por la verificación de identidad, o que el equipo apruebe el documento. Y el reloj, antes
 * de pausar a alguien por plazo vencido, cierra los pedidos que ya están cumplidos.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cond = await conductorDeMoto(m, { lat: 25.7617, lng: -80.1918 });
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  const pedir = (clave: string) =>
    m.llamar(
      'POST',
      `/datos/admin/conductores/${cond.id}/kyc/pedido`,
      { clave, motivo: 'La foto salió borrosa', bloquear: true },
      admin.token,
    );
  const uno = async (sql: string) =>
    Number((await m.DB.prepare(sql).bind(cond.id).first<{ n: number }>())?.n);
  const pausas = () =>
    uno(
      'SELECT COUNT(*) AS n FROM conductor_bloqueos WHERE conductor_id = ? AND levantado_en IS NULL',
    );
  const abiertos = () =>
    uno(
      'SELECT COUNT(*) AS n FROM pedidos_reemplazo WHERE conductor_id = ? AND resuelto_en IS NULL',
    );
  return { m, env, admin, cond, pedir, pausas, abiertos };
}

describe('C-PEDIDO-SE-CIERRA', () => {
  it('subir la licencia desde el perfil cierra el pedido y levanta la pausa', async () => {
    const s = await escenario();
    expect((await s.pedir('licencia')).estado).toBe(200);
    expect(await s.pausas()).toBe(1);
    const r = await subirA(
      { m: s.m } as never,
      '/datos/conductor/papeles?tipo=licencia_moto',
      s.cond.token,
    );
    expect(r.estado).toBe(201);
    expect(await s.abiertos()).toBe(0);
    expect(await s.pausas()).toBe(0);
  });

  it('subir el documento por la verificación de identidad cierra el pedido de la cédula', async () => {
    const s = await escenario();
    // Su identidad todavía no está aprobada: la foto entra a revisión, que es lo que el equipo pidió.
    await s.m.DB.prepare(
      "INSERT INTO kyc (usuario_id, estado) VALUES (?, 'rechazado') ON CONFLICT(usuario_id) DO UPDATE SET estado = 'rechazado'",
    )
      .bind(s.cond.id)
      .run();
    expect((await s.pedir('cedula')).estado).toBe(200);
    expect(await s.pausas()).toBe(1);
    const r = await subirA({ m: s.m } as never, '/datos/kyc/foto/doc_frente', s.cond.token);
    expect(r.estado).toBeLessThan(300);
    expect(await s.abiertos()).toBe(0);
    expect(await s.pausas()).toBe(0);
  });

  it('otra foto de la identidad no cierra lo que no se pidió', async () => {
    const s = await escenario();
    await s.m.DB.prepare(
      "INSERT INTO kyc (usuario_id, estado) VALUES (?, 'rechazado') ON CONFLICT(usuario_id) DO UPDATE SET estado = 'rechazado'",
    )
      .bind(s.cond.id)
      .run();
    await s.pedir('cara');
    await subirA({ m: s.m } as never, '/datos/kyc/foto/doc_frente', s.cond.token);
    expect(await s.abiertos()).toBe(1);
    expect(await s.pausas()).toBe(1);
  });

  it('cuando el equipo aprueba el documento del vehículo, el pedido se cierra', async () => {
    const s = await escenario();
    await s.m.DB.prepare(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES ('doc-seg', ?, 'seguro', 'x', 'pendiente')",
    )
      .bind(s.cond.vehiculo)
      .run();
    await s.pedir('seguro');
    expect(await s.pausas()).toBe(1);
    const r = await s.m.llamar(
      'PUT',
      `/datos/admin/vehiculos/${s.cond.vehiculo}/documentos/doc-seg`,
      { estado: 'aprobado', motivo: '' },
      s.admin.token,
    );
    expect(r.estado).toBe(200);
    expect(await s.abiertos()).toBe(0);
    expect(await s.pausas()).toBe(0);
  });

  it('rechazar el documento no cierra el pedido', async () => {
    const s = await escenario();
    await s.m.DB.prepare(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES ('doc-seg', ?, 'seguro', 'x', 'pendiente')",
    )
      .bind(s.cond.vehiculo)
      .run();
    await s.pedir('seguro');
    await s.m.llamar(
      'PUT',
      `/datos/admin/vehiculos/${s.cond.vehiculo}/documentos/doc-seg`,
      { estado: 'rechazado', motivo: 'No se lee la fecha' },
      s.admin.token,
    );
    expect(await s.abiertos()).toBe(1);
    expect(await s.pausas()).toBe(1);
  });

  it('cuando el equipo aprueba la identidad, se cierran la cédula y la cara pedidas', async () => {
    const s = await escenario();
    await s.pedir('cedula');
    await s.pedir('cara');
    expect(await s.abiertos()).toBe(2);
    await s.m.DB.prepare(
      `INSERT INTO kyc (usuario_id, estado, doc_frente, selfie) VALUES (?, 'pendiente', 'kyc/a', 'kyc/b')
       ON CONFLICT(usuario_id) DO UPDATE SET estado = 'pendiente', doc_frente = 'kyc/a', selfie = 'kyc/b'`,
    )
      .bind(s.cond.id)
      .run();
    await decidirKyc(s.env, s.m.DB, s.admin.id, s.cond.id, { estado: 'aprobado', motivo: '' });
    expect(await s.abiertos()).toBe(0);
    expect(await s.pausas()).toBe(0);
  });

  it('el reloj cierra lo que ya estaba cumplido en vez de dejarlo en pausa', async () => {
    const s = await escenario();
    await s.pedir('registro');
    // El caso viejo: el título se subió y se aprobó después del pedido, y nadie cerró el pedido.
    await s.m.DB.prepare(
      `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, creado_en, revisado_en)
       VALUES ('doc-reg', ?, 'registro', 'x', 'aprobado', datetime('now', '+1 minute'), datetime('now', '+2 minutes'))`,
    )
      .bind(s.cond.vehiculo)
      .run();
    expect(await s.pausas()).toBe(1);
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.abiertos()).toBe(0);
    expect(await s.pausas()).toBe(0);
  });

  it('el reloj no toma por nueva la foto vieja que el sistema copió con fecha de hoy', async () => {
    const s = await escenario();
    await s.pedir('cedula');
    // La foto de la verificación vieja, copiada al asistente después del pedido (no es una subida).
    await s.m.DB.prepare(
      `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, estado, creado_en)
       VALUES ('vf-copia', ?, 'doc_frente', 'kyc/vieja-doc_frente', 'vigente', datetime('now', '+1 minute'))`,
    )
      .bind(s.cond.id)
      .run();
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.abiertos()).toBe(1);
    expect(await s.pausas()).toBe(1);
    // La que el conductor sí subió por el asistente después del pedido cierra.
    await s.m.DB.prepare(
      `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, estado, creado_en)
       VALUES ('vf-nueva', ?, 'doc_frente', 'verificacion/nueva-doc_frente', 'vigente', datetime('now', '+2 minutes'))`,
    )
      .bind(s.cond.id)
      .run();
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.abiertos()).toBe(0);
    expect(await s.pausas()).toBe(0);
  });

  it('aprobar el vehículo entero cierra el «vehículo» pedido de nuevo', async () => {
    const s = await escenario();
    await s.pedir('vehiculo');
    expect(await s.pausas()).toBe(1);
    const r = await s.m.llamar(
      'PUT',
      `/datos/admin/vehiculos/${s.cond.vehiculo}`,
      { estado: 'aprobado', motivo: '' },
      s.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await s.abiertos()).toBe(0);
    expect(await s.pausas()).toBe(0);
  });

  it('la aprobación sola del vehículo no cierra lo pedido: nadie lo miró', async () => {
    const s = await escenario();
    await s.pedir('vehiculo');
    const r = await decidirVehiculo(s.env, s.m.DB, s.admin.id, s.cond.vehiculo, {
      estado: 'aprobado',
      motivo: MOTIVO_APRUEBA_SOLO,
    });
    expect('faltaParaAprobar' in r).toBe(false);
    expect(await s.abiertos()).toBe(1);
    expect(await s.pausas()).toBe(1);
  });

  it('el robot aprueba las fotos viejas del vehículo: lo pedido sigue abierto, también tras el reloj', async () => {
    const s = await escenario();
    await asegurarCuentaRobot(s.m.DB);
    await s.m.DB.prepare(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, creado_en) VALUES ('doc-fr', ?, 'foto_frente', 'x', 'pendiente', datetime('now', '-3 days'))",
    )
      .bind(s.cond.vehiculo)
      .run();
    await s.pedir('vehiculo');
    await decidirDocumentoVehiculo(s.env, s.m.DB, ROBOT_ID, s.cond.vehiculo, 'doc-fr', {
      estado: 'aprobado',
      motivo: '',
    });
    expect(await s.abiertos()).toBe(1);
    expect(await s.pausas()).toBe(1);
    // La aprobación quedó con fecha posterior al pedido: el reloj tampoco la toma por cumplida.
    await s.m.DB.prepare(
      "UPDATE vehiculo_documentos SET revisado_en = datetime('now', '+1 minute') WHERE id = 'doc-fr'",
    ).run();
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.abiertos()).toBe(1);
    expect(await s.pausas()).toBe(1);
  });

  it('el robot aprueba la otra licencia: la licencia pedida sigue abierta, también tras el reloj', async () => {
    const s = await escenario();
    await asegurarCuentaRobot(s.m.DB);
    await s.m.DB.prepare(
      "INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, creado_en) VALUES ('pap-lic', ?, 'licencia_conducir', 'x', datetime('now', '-3 days'))",
    )
      .bind(s.cond.id)
      .run();
    await s.pedir('licencia');
    await decidirPapelConductor(s.env, s.m.DB, ROBOT_ID, 'pap-lic', {
      estado: 'aprobado',
      motivo: '',
    });
    expect(await s.abiertos()).toBe(1);
    await s.m.DB.prepare(
      "UPDATE conductor_documentos SET revisado_en = datetime('now', '+1 minute') WHERE id = 'pap-lic'",
    ).run();
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.abiertos()).toBe(1);
    expect(await s.pausas()).toBe(1);
  });

  it('la identidad que aprobó el motor automático no cierra la cédula pedida en el reloj', async () => {
    const s = await escenario();
    await s.pedir('cedula');
    await s.m.DB.prepare(
      `INSERT INTO kyc (usuario_id, estado, revisado_por, revisado_en) VALUES (?, 'aprobado', 'motor', datetime('now', '+1 minute'))
       ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', revisado_por = 'motor', revisado_en = datetime('now', '+1 minute')`,
    )
      .bind(s.cond.id)
      .run();
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.abiertos()).toBe(1);
    expect(await s.pausas()).toBe(1);
  });

  it('la lista de quién no cierra nombra al robot de verificación', () => {
    expect(APRUEBAN_SIN_MIRAR).toContain(ROBOT_ID);
  });

  it('el reloj no cierra lo que nadie mandó', async () => {
    const s = await escenario();
    await s.pedir('registro');
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.abiertos()).toBe(1);
    expect(await s.pausas()).toBe(1);
  });
});
