import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { type Agente, COLUMNAS_AGENTE } from './agentes';
import { avisoPagoMovilDelPanel } from './recargasPagoMovil';

/**
 * C-PAGO-MOVIL-QUIEN-ATIENDE (22 dic 2026, Gerencia por orden de Richard) — Venezuela (todo país con
 * pago móvil). En Valencia atiende a los conductores una Gerente de Operaciones con su pago móvil
 * cargado, pero la tarjeta de Driver y «Ya pagué» buscaban SOLO el del Gerente de Zona, que no lo
 * tenía: ningún conductor de Valencia veía a quién pagarle. Ahora: el pago móvil de quien atiende; si
 * no tiene, el del Gerente de Zona; si ninguno, el conductor ve el motivo y el Gerente su aviso.
 */
const ZONA = 'VE-EJ-SUR';
afterEach(() => vi.unstubAllGlobals());

async function escenario(o: { pmGerente?: boolean; pmOperador?: boolean; atiende?: boolean }) {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, activa) VALUES (?, 'Zona Sur Ejemplo', 'VE', 'USD', 8.6, -71.6, 1)",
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
      "INSERT OR REPLACE INTO agentes (id, nombre, correo, zona_id, usuario_id, estado) VALUES ('ag-1', 'Mariana Ejemplo', 'ag1@ejemplo.com', ?, ?, 'activo')",
    ).bind(ZONA, gerente.id),
    m.DB.prepare(
      "INSERT INTO gerentes_operaciones (id, agente_id, nombre, telefono, estado) VALUES ('op-1', 'ag-1', 'Loriana Ejemplo', '+584140000001', 'activo')",
    ),
    m.DB.prepare(
      "INSERT OR REPLACE INTO agentes_ciudad (zona_id, activo, paga_en, minimo) VALUES (?, 1, 'USD', 100)",
    ).bind(ZONA),
  ]);
  if (o.pmOperador)
    await m.DB.prepare(
      "INSERT INTO operaciones_perfil (operador_id, agente_id, zona_id, pm_banco, pm_telefono, pm_documento, pm_titular) VALUES ('op-1', 'ag-1', ?, '0105', '04140000009', 'V-00000009', 'Loriana Ejemplo')",
    )
      .bind(ZONA)
      .run();
  if (o.pmGerente)
    await m.DB.prepare(
      "INSERT INTO gerente_contacto (usuario_id, pm_banco, pm_telefono, pm_documento) VALUES (?, '0102', '04140000000', 'V-00000000') ON CONFLICT (usuario_id) DO UPDATE SET pm_banco = '0102', pm_telefono = '04140000000', pm_documento = 'V-00000000'",
    )
      .bind(gerente.id)
      .run();
  if (o.atiende) {
    const a = await m.llamar(
      'PUT',
      '/datos/gerente-zona/contacto-atencion',
      { operadorId: 'op-1' },
      gerente.token,
    );
    expect(a.estado, JSON.stringify(a.datos)).toBe(200);
  }
  const conductor = await m.cuenta('repartidor', 'Conductor Ejemplo');
  await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(ZONA, conductor.id).run();
  expect(
    (await m.llamar('POST', '/datos/repartidor/invitacion', { codigo }, conductor.token)).estado,
  ).toBe(201);
  await m.DB.prepare(
    'INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?) ON CONFLICT (usuario_id) DO UPDATE SET zona_id = excluded.zona_id',
  )
    .bind(conductor.id, ZONA)
    .run();
  const miGerente = async () =>
    (await m.llamar('GET', '/datos/repartidor/mi-gerente', undefined, conductor.token)).datos
      .gerente;
  const recarga = async () =>
    (await m.llamar('GET', '/datos/repartidor/recargas-pago-movil', undefined, conductor.token))
      .datos;
  return { m, gerente, miGerente, recarga };
}

describe('C-PAGO-MOVIL-QUIEN-ATIENDE', () => {
  it('atiende la Gerente de Operaciones con su pago móvil: Driver y «Ya pagué» muestran el suyo, con su nombre', async () => {
    const e = await escenario({ atiende: true, pmOperador: true });
    const g = await e.miGerente();
    expect(g.cargo).toBe('operaciones');
    expect(g.pagoMovil).toMatchObject({ banco: '0105', telefono: '04140000009' });
    const r = await e.recarga();
    expect(r.disponible).toBe(true);
    expect(r.receptor).toMatchObject({
      nombre: 'Loriana Ejemplo',
      pagoMovil: { banco: '0105', telefono: '04140000009', documento: 'V-00000009' },
    });
  });

  it('atiende la Gerente de Operaciones sin pago móvil: se usa el del Gerente de Zona', async () => {
    const e = await escenario({ atiende: true, pmGerente: true });
    expect((await e.miGerente()).pagoMovil).toMatchObject({ banco: '0102' });
    const r = await e.recarga();
    expect(r.disponible).toBe(true);
    expect(r.receptor).toMatchObject({ nombre: 'Mariana Ejemplo', pagoMovil: { banco: '0102' } });
  });

  it('con los dos cargados manda el de quien atiende', async () => {
    const e = await escenario({ atiende: true, pmGerente: true, pmOperador: true });
    expect((await e.miGerente()).pagoMovil).toMatchObject({ banco: '0105' });
  });

  it('si atiende el Gerente de Zona, el pago móvil de un operador que no atiende no se muestra', async () => {
    const e = await escenario({ pmOperador: true });
    expect((await e.miGerente()).pagoMovil).toBeNull();
    expect((await e.recarga()).motivo).toBe('sin_pago_movil');
  });

  it('si la que atiende se quita, vuelve al pago móvil del Gerente de Zona', async () => {
    const e = await escenario({ atiende: true, pmGerente: true, pmOperador: true });
    await e.m.DB.prepare(
      "UPDATE gerentes_operaciones SET estado = 'quitado' WHERE id = 'op-1'",
    ).run();
    expect((await e.miGerente()).pagoMovil).toMatchObject({ banco: '0102' });
    expect((await e.recarga()).receptor.nombre).toBe('Mariana Ejemplo');
  });

  it('ninguno tiene pago móvil: el conductor recibe el motivo, nunca una tarjeta vacía', async () => {
    const e = await escenario({ atiende: true });
    expect((await e.miGerente()).pagoMovil).toBeNull();
    const r = await e.recarga();
    expect(r).toMatchObject({ disponible: false, motivo: 'sin_pago_movil' });
  });

  describe('el aviso del panel del Gerente', () => {
    const agente = async (db: D1Database) =>
      (await db
        .prepare(`SELECT ${COLUMNAS_AGENTE} FROM agentes a WHERE a.id = 'ag-1'`)
        .first<Agente>()) as Agente;

    it('sin ningún pago móvil: el Gerente de Zona ve el aviso para cargarlo', async () => {
      const e = await escenario({});
      expect(await avisoPagoMovilDelPanel(e.m.DB, await agente(e.m.DB), 'VE')).toBe('zona');
    });

    it('la Gerente de Operaciones que atiende ve que lo cargue en «Mi perfil»; otro del equipo, que lo pida', async () => {
      const e = await escenario({ atiende: true });
      const a = await agente(e.m.DB);
      expect(await avisoPagoMovilDelPanel(e.m.DB, { ...a, operador: { id: 'op-1' } }, 'VE')).toBe(
        'operador_atiende',
      );
      expect(await avisoPagoMovilDelPanel(e.m.DB, { ...a, operador: { id: 'op-2' } }, 'VE')).toBe(
        'operador',
      );
    });

    it('con un pago móvil a la vista, o fuera de un país con pago móvil, no hay aviso', async () => {
      const e = await escenario({ atiende: true, pmOperador: true });
      const a = await agente(e.m.DB);
      expect(await avisoPagoMovilDelPanel(e.m.DB, a, 'VE')).toBeNull();
      const sinNada = await escenario({});
      expect(
        await avisoPagoMovilDelPanel(sinNada.m.DB, await agente(sinNada.m.DB), 'US'),
      ).toBeNull();
    });
  });
});
