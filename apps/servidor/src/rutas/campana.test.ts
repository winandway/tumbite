import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { PRIMER_VIAJE_SQL } from './campana';

/**
 * C-CAMPANA-PANEL (1 dic 2026, Richard por Gerencia) — todos los países. «Cómo va la campaña»: cuentas
 * nuevas por día y por ciudad con su origen (Meta, código de Gerente, directo), conductores aprobados,
 * primer viaje, regalos de bienvenida y conductores sin Gerente. Solo cuentas reales.
 */
const ZONA = 'US-FL-MIAMI';
const OTRA = 'US-MI-EJEMPLO';
const hoy = () => new Date().toISOString().slice(0, 10);

async function escenario() {
  const m = mundo();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const sql = (q: string, ...v: unknown[]) =>
    m.DB.prepare(q)
      .bind(...v)
      .run();
  const conductor = async (nombre: string, zonaId = ZONA) => {
    const c = await m.cuenta('repartidor', nombre);
    if (zonaId === ZONA) await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId }, c.token);
    // La ciudad de ejemplo no tiene servicios abiertos: su ciudad se pone directo.
    else
      await sql(
        `INSERT INTO repartidores (usuario_id, zona_id) VALUES (?1, ?2)
         ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
        c.id,
        zonaId,
      );
    return c;
  };
  // Un Gerente de Zona con su equipo (él mismo no cuenta como «sin Gerente»).
  const gerente = await conductor('Gerente de Ejemplo');
  const g = await m.llamar(
    'POST',
    '/datos/admin/gerentes-zona',
    { usuarioId: gerente.id, zonaId: ZONA },
    admin.token,
  );
  expect(g.estado, JSON.stringify(g.datos)).toBeLessThan(300);
  // Meta: llegó por un anuncio (fbclid), aunque el enlace trajera un código.
  const deMeta = await conductor('Ana de Meta');
  await sql(
    "UPDATE usuarios SET fbclid = 'XYZ', utm_source = 'meta', team_code = 'EQUIPOYBH' WHERE id = ?",
    deMeta.id,
  );
  // Código: escribió el código del Gerente; aprobado y con su primer viaje.
  const deCodigo = await conductor('Luis de Código');
  await sql("UPDATE usuarios SET team_code = 'EQUIPO01' WHERE id = ?", deCodigo.id);
  await sql("INSERT INTO kyc (usuario_id, estado) VALUES (?, 'aprobado')", deCodigo.id);
  const pasajero = await m.cuenta('cliente', 'Pasajera de Ejemplo');
  await sql(
    "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general) VALUES ('op-campana', 'moto', 'viaje_pasajero', ?, ?, ?, 'terminada')",
    pasajero.id,
    deCodigo.id,
    ZONA,
  );
  // Directo, en una ciudad sin Gerente de Zona: queda «sin Gerente».
  await conductor('Sara Directa', OTRA);
  // Las cuentas de prueba no cuentan.
  const prueba = await conductor('Cuenta de prueba');
  await sql('UPDATE usuarios SET es_prueba = 1 WHERE id = ?', prueba.id);
  return { m, admin, gerente, deMeta, deCodigo, pasajero };
}

describe('C-CAMPANA-PANEL · cómo va la campaña', () => {
  it('cuenta registros por origen, aprobados, primer viaje y conductores sin Gerente (solo reales)', async () => {
    const { m, admin } = await escenario();
    const r = await m.llamar(
      'GET',
      `/datos/admin/campana?desde=${hoy()}&hasta=${hoy()}`,
      undefined,
      admin.token,
    );
    expect(r.estado).toBe(200);
    // Gerente + Meta + Código + Directa (la de prueba no).
    expect(r.datos.conductores).toEqual({
      registros: 4,
      meta: 1,
      codigo: 1,
      directo: 2,
      aprobados: 1,
      primerViaje: 1,
    });
    // El cliente que viajó cuenta su primer viaje; el admin no es cliente de la campaña.
    expect(r.datos.clientes).toMatchObject({ registros: 1, primerViaje: 1, directo: 1 });
    expect(r.datos.porDia).toEqual([
      { dia: hoy(), conductores: 4, clientes: 1, meta: 1, codigo: 1, directo: 3 },
    ]);
    const miami = r.datos.porCiudad.find((c: { zonaId: string }) => c.zonaId === ZONA);
    // En la ciudad del Gerente, quien elige esa ciudad entra solo a su equipo (C-EQUIPO-UNICO-GERENTE).
    expect(miami).toMatchObject({
      conductores: 3,
      aprobados: 1,
      primerViaje: 1,
      meta: 1,
      codigo: 1,
      directo: 1,
      sinGerente: 0,
    });
    const detroit = r.datos.porCiudad.find((c: { zonaId: string }) => c.zonaId === OTRA);
    expect(detroit).toMatchObject({ conductores: 1, directo: 1, sinGerente: 1 });
    expect(r.datos.sinGerente).toBe(1);
  });

  it('quien sale del equipo vuelve a contar «sin Gerente»; el Gerente nunca', async () => {
    const { m, admin, deCodigo } = await escenario();
    await m.DB.prepare('DELETE FROM miembros_equipo WHERE usuario_id = ?').bind(deCodigo.id).run();
    const r = await m.llamar('GET', '/datos/admin/campana', undefined, admin.token);
    expect(r.datos.sinGerente).toBe(2);
  });

  it('filtrada por ciudad, solo esa ciudad', async () => {
    const { m, admin } = await escenario();
    const r = await m.llamar('GET', `/datos/admin/campana?zona=${OTRA}`, undefined, admin.token);
    expect(r.datos.conductores.registros).toBe(1);
    expect(r.datos.porCiudad.map((c: { zonaId: string }) => c.zonaId)).toEqual([OTRA]);
  });

  it('cuenta los regalos de bienvenida del período y rechaza fechas al revés', async () => {
    const { m, admin, pasajero } = await escenario();
    await m.DB.prepare(
      "INSERT INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, zona_id, monto_inicial, restante, movimiento_ref) VALUES ('l1', ?, 'USD', 'regalo', 'bienvenida', ?, 500, 500, 'ref-l1')",
    )
      .bind(pasajero.id, ZONA)
      .run();
    const r = await m.llamar('GET', '/datos/admin/campana', undefined, admin.token);
    expect(r.datos.bienvenida.clientes).toEqual({ personas: 1, monto: 500 });
    const mal = await m.llamar(
      'GET',
      '/datos/admin/campana?desde=2026-12-02&hasta=2026-12-01',
      undefined,
      admin.token,
    );
    expect(mal.estado).toBe(400);
  });

  it('un cliente o un conductor no la puede leer', async () => {
    const { m, pasajero } = await escenario();
    const r = await m.llamar(
      'GET',
      '/datos/admin/campana',
      undefined,
      (await m.cuenta('cliente')).token,
    );
    expect(r.estado).toBe(403);
    void pasajero;
  });

  it('EMERGENCIA 1 dic: el primer viaje se busca por la persona, nunca recorriendo todos los pedidos entregados', async () => {
    const m = mundo();
    // El índice por repartidor lo crea `esquema.ts` en cada publicación (producción y pruebas lo tienen).
    await m.DB.prepare(
      'CREATE INDEX IF NOT EXISTS pedidos_repartidor_estado ON pedidos(repartidor_id, estado)',
    ).run();
    const plan = (
      await m.DB.prepare(
        `EXPLAIN QUERY PLAN SELECT ${PRIMER_VIAJE_SQL} FROM usuarios u WHERE u.id = 'x'`,
      ).all<{
        detail: string;
      }>()
    ).results
      .map((f) => f.detail)
      .join('\n');
    // Con el índice por estado, cada cuenta recorría todos los pedidos entregados (16 s en pruebas).
    expect(plan).not.toMatch(/pedidos_estado/);
    expect(plan).not.toMatch(/SCAN (p|op)\b/);
    expect(plan).toMatch(/pedidos_cliente/);
  });
});

describe('C-META-ORIGEN-PLAY · la instalación por un anuncio de Meta cuenta como Meta', () => {
  it('utm_source de Meta en el Play Install Referrer (apps.facebook.com, apps.instagram.com) no es «directo»', async () => {
    const { ORIGEN_SQL } = await import('./campana');
    const m = mundo();
    const nombres = ['Ana Uno', 'Luis Dos', 'Sara Tres', 'Juan Cuatro', 'Rosa Cinco'];
    const origen = async (utm: string | null) => {
      const c = await m.cuenta('cliente', nombres.shift()!);
      await m.DB.prepare('UPDATE usuarios SET utm_source = ? WHERE id = ?').bind(utm, c.id).run();
      const f = await m.DB.prepare(`SELECT ${ORIGEN_SQL} AS o FROM usuarios u WHERE u.id = ?`)
        .bind(c.id)
        .first<{ o: string }>();
      return f?.o;
    };
    expect(await origen('apps.facebook.com')).toBe('meta');
    expect(await origen('apps.instagram.com')).toBe('meta');
    expect(await origen('facebook_ads')).toBe('meta');
    expect(await origen('google-play')).toBe('directo');
    expect(await origen(null)).toBe('directo');
  });
});
