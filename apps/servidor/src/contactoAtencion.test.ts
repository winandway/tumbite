import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { textoBienvenida } from './camila/bienvenida';

/**
 * C-CONTACTO-DE-ATENCION (15 dic 2026, orden de Richard por Gerencia) — todos los países. En Valencia el
 * Gerente de Zona es José Martínez, pero quien atiende a los conductores es Loriana Ortega, Gerente de
 * Operaciones. El Gerente de Zona (o el equipo, desde el panel de control) elige QUIÉN de su equipo es el
 * contacto; la tarjeta de Driver y la bienvenida de Camila usan su nombre y su WhatsApp con su cargo.
 */
const ZONA = 'VE-EJ-NORTE';
afterEach(() => vi.unstubAllGlobals());

async function escenario() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, activa) VALUES (?, 'Zona Norte Ejemplo', 'VE', 'USD', 8.6, -71.6, 1)",
  )
    .bind(ZONA)
    .run();
  const gerente = await m.cuenta('repartidor', 'Mariana Ejemplo');
  const r = await m.llamar(
    'POST',
    '/datos/admin/gerentes-zona',
    { usuarioId: gerente.id, zonaId: ZONA },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const codigo = r.datos.gerente.equipo.codigo as string;
  await m.DB.batch([
    m.DB.prepare(
      'INSERT INTO agentes (id, nombre, correo, zona_id, usuario_id) VALUES (?, ?, ?, ?, ?)',
    ).bind('ag-1', 'Mariana Ejemplo', 'ag1@ejemplo.com', ZONA, gerente.id),
    m.DB.prepare(
      'INSERT INTO gerentes_operaciones (id, agente_id, nombre, telefono, estado) VALUES (?, ?, ?, ?, ?)',
    ).bind('op-1', 'ag-1', 'Loriana Ejemplo', '+584140000001', 'activo'),
    m.DB.prepare(
      'INSERT INTO gerentes_operaciones (id, agente_id, nombre, telefono, estado) VALUES (?, ?, ?, ?, ?)',
    ).bind('op-quitado', 'ag-1', 'Quitado Ejemplo', '+584140000002', 'quitado'),
  ]);
  const conductor = await m.cuenta('repartidor', 'Conductor Ejemplo');
  await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(ZONA, conductor.id).run();
  expect(
    (await m.llamar('POST', '/datos/repartidor/invitacion', { codigo }, conductor.token)).estado,
  ).toBe(201);
  await m.llamar(
    'PUT',
    '/datos/gerente-zona/datos-equipo',
    { telefono: '0412-000-0001', whatsapp: '0412-000-0002' },
    gerente.token,
  );
  const miGerente = async () =>
    (await m.llamar('GET', '/datos/repartidor/mi-gerente', undefined, conductor.token)).datos;
  const elegir = (operadorId: string | null) =>
    m.llamar('PUT', '/datos/gerente-zona/contacto-atencion', { operadorId }, gerente.token);
  return { m, admin, gerente, conductor, miGerente, elegir };
}

describe('C-CONTACTO-DE-ATENCION', () => {
  it('sin elegir, la tarjeta es la del Gerente de Zona, con su cargo', async () => {
    const e = await escenario();
    const g = (await e.miGerente()).gerente;
    expect(g.cargo).toBe('zona');
    expect(g.nombre).toBe('Mariana Ejemplo');
  });

  it('el Gerente de Zona elige a su Gerente de Operaciones: la tarjeta usa su nombre, su WhatsApp y su cargo', async () => {
    const e = await escenario();
    const r = await e.elegir('op-1');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.atiendeOperadorId).toBe('op-1');
    const g = (await e.miGerente()).gerente;
    expect(g.cargo).toBe('operaciones');
    expect(g.nombre).toBe('Loriana Ejemplo');
    expect(g.whatsappUrl).toBe('https://wa.me/584140000001');
    // El resto de lo de la zona (dónde comprar saldo, el grupo) sigue siendo del Gerente de Zona.
    expect(g.esUsted).toBe(false);
  });

  it('solo se puede elegir a un Gerente de Operaciones ACTIVO de su propio equipo', async () => {
    const e = await escenario();
    expect((await e.elegir('op-quitado')).estado).toBe(409);
    expect((await e.elegir('no-existe')).estado).toBe(409);
  });

  it('si el elegido se quita, la tarjeta vuelve sola al Gerente de Zona', async () => {
    const e = await escenario();
    await e.elegir('op-1');
    await e.m.DB.prepare(
      "UPDATE gerentes_operaciones SET estado = 'quitado' WHERE id = 'op-1'",
    ).run();
    const g = (await e.miGerente()).gerente;
    expect(g.cargo).toBe('zona');
    expect(g.nombre).toBe('Mariana Ejemplo');
  });

  it('el equipo lo elige desde el panel de control y queda en la bitácora', async () => {
    const e = await escenario();
    const r = await e.m.llamar(
      'PUT',
      '/datos/admin/agentes/ag-1/atencion',
      { operadorId: 'op-1' },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect((await e.miGerente()).gerente.cargo).toBe('operaciones');
    const fila = await e.m.DB.prepare(
      "SELECT actor_id, despues_json FROM auditoria_admin WHERE accion = 'gerente.contacto_atencion'",
    ).first<{ actor_id: string; despues_json: string }>();
    expect(fila?.actor_id).toBe(e.admin.id);
    expect(JSON.parse(fila?.despues_json ?? '{}')).toEqual({ operadorId: 'op-1' });
  });

  it('volver a null deja al Gerente de Zona como contacto', async () => {
    const e = await escenario();
    await e.elegir('op-1');
    expect((await e.elegir(null)).estado).toBe(200);
    expect((await e.miGerente()).gerente.cargo).toBe('zona');
  });

  it('la bienvenida de Camila nombra al Gerente de operaciones con su cargo', () => {
    const t = textoBienvenida('Ana', 'es', null, {
      nombre: 'Mariana',
      grupoUrl: null,
      whatsapp: '584120000002',
      atiende: { nombre: 'Loriana', whatsapp: '584140000001' },
    });
    expect(t).toContain('Tu Gerente de Zona: Mariana');
    expect(t).toContain('Gerente de operaciones, para atenderte: Loriana, WhatsApp +584140000001');
  });
});
