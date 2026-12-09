import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { EL_VIGIA, abrirComida } from './pruebas/comidaVe';

/**
 * C-GERENTE-DOS-ZONAS (8 dic 2026, orden de Richard: el Gerente de Valencia dirige también Maracay) —
 * todos los países. Una persona puede ser Gerente de Zona de VARIAS zonas: un cargo por zona, cada uno
 * con su equipo y su código (en cada zona sigue habiendo un solo código de ese Gerente). Su panel es
 * uno solo, con un selector de zona; el servidor solo acepta zonas que son suyas. Meta va SIMULADO.
 * Comprobado en ROJO: sin el cambio, agregarle una segunda zona respondía «ya es Gerente de Zona».
 */
const META = {
  STRIPE_SECRET_KEY: 'sk_test_x',
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  WHATSAPP_ENCENDIDO: 'si',
};
const CELULAR = '+584141238811';
const ZONA_DOS = 'VE-PRU-ZONADOS';
const ZONA_TRES = 'VE-PRU-ZONATRES';

afterEach(() => vi.unstubAllGlobals());

async function escenario() {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('graph.facebook.com') && init?.method === 'POST')
      return new Response(JSON.stringify({ messages: [{ id: 'wamid.1' }] }), { status: 200 });
    return new Response(JSON.stringify({ id: 'x', status: 'succeeded' }), { status: 200 });
  });
  const m = mundo(META, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Cliente El Vigía');
  expect((await abrirComida({ m, admin, cliente })).estado).toBe(201);
  // Dos zonas más de Venezuela, copias de El Vigía con su propio id y nombre.
  for (const [id, nombre] of [
    [ZONA_DOS, 'Zona Dos'],
    [ZONA_TRES, 'Zona Tres'],
  ] as const) {
    const cols = (
      await m.DB.prepare('PRAGMA table_info(zonas)').all<{ name: string }>()
    ).results.map((c) => c.name);
    const resto = cols.filter((c) => c !== 'id' && c !== 'nombre');
    await m.DB.prepare(
      `INSERT INTO zonas (id, nombre, ${resto.join(', ')}) SELECT ?, ?, ${resto.join(', ')} FROM zonas WHERE id = ?`,
    )
      .bind(id, nombre, EL_VIGIA.id)
      .run();
  }
  const persona = await m.cuenta('repartidor', 'Gerente Dos Zonas');
  await m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
    .bind(CELULAR, CELULAR.slice(1), persona.id)
    .run();
  const otro = await m.cuenta('repartidor', 'Gerente Zona Tres');
  const nombrar = (usuarioId: string, zonaId: string) =>
    m.llamar('POST', '/datos/admin/gerentes-zona', { usuarioId, zonaId }, admin.token);
  const galleta = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  async function entrar() {
    const e = await m.llamar('POST', '/datos/agent/login/phone', { telefono: CELULAR });
    const v = await m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: e.datos.codigoPrueba },
      undefined,
      { cookie: galleta(e.res) },
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    const cookie = galleta(v.res);
    return (ruta: string, zona?: string) =>
      m.llamar('GET', `/datos/agent/${ruta}`, undefined, undefined, {
        cookie,
        ...(zona ? { 'x-divoox-zona': zona } : {}),
      });
  }
  return { m, admin, persona, otro, nombrar, entrar };
}

describe('C-GERENTE-DOS-ZONAS · un Gerente de Zona con varias zonas', () => {
  it('el superadmin le agrega otra zona: cargo, equipo y código propios en cada una', async () => {
    const x = await escenario();
    const r = await x.nombrar(x.persona.id, EL_VIGIA.id);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const otra = await x.m.llamar(
      'POST',
      `/datos/admin/gerentes-zona/${r.datos.gerente.id}/zonas`,
      { zonaId: ZONA_DOS },
      x.admin.token,
    );
    expect(otra.estado, JSON.stringify(otra.datos)).toBe(201);
    const cargos = (
      await x.m.DB.prepare(
        `SELECT g.zona_id, e.codigo, e.zona_id AS zona_equipo FROM gerentes_zona g JOIN equipos e ON e.id = g.equipo_id
          WHERE g.usuario_id = ? AND g.fin_en IS NULL ORDER BY g.zona_id`,
      )
        .bind(x.persona.id)
        .all<{ zona_id: string; codigo: string; zona_equipo: string }>()
    ).results;
    expect(cargos.map((c) => c.zona_id)).toEqual([ZONA_DOS, EL_VIGIA.id].sort());
    for (const c of cargos) expect(c.zona_equipo).toBe(c.zona_id);
    expect(new Set(cargos.map((c) => c.codigo)).size).toBe(2);
    // La misma zona dos veces no.
    const repetida = await x.m.llamar(
      'POST',
      `/datos/admin/gerentes-zona/${r.datos.gerente.id}/zonas`,
      { zonaId: ZONA_DOS },
      x.admin.token,
    );
    expect(repetida.estado).toBe(409);
    // Nombrarlo «de nuevo» por el camino normal sigue avisando que ya es Gerente.
    expect((await x.nombrar(x.persona.id, ZONA_TRES)).estado).toBe(409);
    // Un solo panel para la persona.
    const paneles = await x.m.DB.prepare('SELECT COUNT(*) AS n FROM agentes WHERE usuario_id = ?')
      .bind(x.persona.id)
      .first<{ n: number }>();
    expect(paneles?.n).toBe(1);
  });

  it('en su panel ve sus dos zonas y nunca una tercera que no es suya', async () => {
    const x = await escenario();
    const r = await x.nombrar(x.persona.id, EL_VIGIA.id);
    expect(r.estado).toBe(201);
    expect(
      (
        await x.m.llamar(
          'POST',
          `/datos/admin/gerentes-zona/${r.datos.gerente.id}/zonas`,
          { zonaId: ZONA_DOS },
          x.admin.token,
        )
      ).estado,
    ).toBe(201);
    expect((await x.nombrar(x.otro.id, ZONA_TRES)).estado).toBe(201);
    const agente = await x.entrar();

    const yo = await agente('me');
    expect(yo.estado).toBe(200);
    expect(yo.datos.agente.zonas.map((z: { id: string }) => z.id).sort()).toEqual(
      [EL_VIGIA.id, ZONA_DOS].sort(),
    );

    const uno = await agente('team', EL_VIGIA.id);
    const dos = await agente('team', ZONA_DOS);
    expect(uno.estado).toBe(200);
    expect(dos.estado).toBe(200);
    expect(uno.datos.zona.id).toBe(EL_VIGIA.id);
    expect(dos.datos.zona.id).toBe(ZONA_DOS);
    expect(uno.datos.esGerente && dos.datos.esGerente).toBe(true);
    expect(uno.datos.equipo.codigo).not.toBe(dos.datos.equipo.codigo);

    // La tercera zona (de otro Gerente) jamás: ni su equipo ni sus retiros ni su caja.
    for (const ruta of ['team', 'withdrawals', 'cash', 'history']) {
      const ajena = await agente(ruta, ZONA_TRES);
      expect(ajena.estado, `${ruta}: ${JSON.stringify(ajena.datos)}`).toBe(403);
    }
    // Una zona inventada, tampoco.
    expect((await agente('team', 'VE-NO-EXISTE')).estado).toBe(403);
  });

  it('al quitarle una zona deja de verla y la otra sigue', async () => {
    const x = await escenario();
    const r = await x.nombrar(x.persona.id, EL_VIGIA.id);
    const otra = await x.m.llamar(
      'POST',
      `/datos/admin/gerentes-zona/${r.datos.gerente.id}/zonas`,
      { zonaId: ZONA_DOS },
      x.admin.token,
    );
    expect(otra.estado).toBe(201);
    const quitar = await x.m.llamar(
      'POST',
      `/datos/admin/gerentes-zona/${otra.datos.gerente.id}/quitar`,
      { motivo: 'Prueba de quitar una zona' },
      x.admin.token,
    );
    expect(quitar.estado, JSON.stringify(quitar.datos)).toBe(200);
    const agente = await x.entrar();
    expect((await agente('team', ZONA_DOS)).estado).toBe(403);
    expect((await agente('team', EL_VIGIA.id)).estado).toBe(200);
  });
});
