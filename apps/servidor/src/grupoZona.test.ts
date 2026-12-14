import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { ciudadDeZona } from './grupoZona';

/**
 * C-BIENVENIDA-GRUPO-ZONA (9 dic 2026, orden de Richard para el arranque de Valencia, Maracay y El
 * Vigía) — todos los países.
 *
 * Al terminar el registro, el conductor (nunca el cliente: C-GRUPO-SOLO-CONDUCTORES) ve UNA SOLA VEZ la bienvenida con el grupo de
 * WhatsApp de su zona. Si la zona no tiene enlace, no sale. Lo carga el Gerente de la zona o el
 * superadmin; gana el último. Después queda como «Grupo de tu zona».
 */
const VALENCIA = 'VE-EJ-VALENCIA';
const OTRA = 'VE-EJ-OTRA';
const GRUPO = 'https://chat.whatsapp.com/EJEMPLO00000000000000';
const GRUPO_2 = 'https://chat.whatsapp.com/EJEMPLO11111111111111';

async function preparar() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  for (const [id, nombre] of [
    [VALENCIA, 'Valencia (casco urbano)'],
    [OTRA, 'Zona Otra Ejemplo'],
  ])
    await m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, activa) VALUES (?, ?, 'VE', 'USD', 10.1, -68, 1)",
    )
      .bind(id, nombre)
      .run();
  const enZona = async (rol: 'cliente' | 'repartidor', nombre: string, zona: string) => {
    const c = await m.cuenta(rol, nombre);
    await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(zona, c.id).run();
    await m.DB.prepare('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?')
      .bind(zona, c.id)
      .run();
    return c;
  };
  const grupo = async (token: string) => {
    const r = await m.llamar('GET', '/datos/cuentas/grupo-zona', undefined, token, {
      'x-tumbite-app': 'repartidor/0.1.102',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    return r.datos as {
      zona: { id: string; ciudad: string } | null;
      grupoUrl: string | null;
      bienvenida: boolean;
    };
  };
  const ponerAdmin = (zona: string, grupoUrl: string | null) =>
    m.llamar('PUT', `/datos/admin/zonas/${zona}/grupo-whatsapp`, { grupoUrl }, admin.token);
  return { m, admin, enZona, grupo, ponerAdmin };
}

describe('C-BIENVENIDA-GRUPO-ZONA: bienvenida con el grupo de la zona', () => {
  it('sin enlace en la zona, la ventana no sale', async () => {
    const { enZona, grupo } = await preparar();
    const cliente = await enZona('repartidor', 'Ana Ejemplo', VALENCIA);
    expect(await grupo(cliente.token)).toMatchObject({ grupoUrl: null, bienvenida: false });
  });

  it('el superadmin carga el enlace: el conductor la ve una sola vez, y queda el grupo', async () => {
    const { enZona, grupo, ponerAdmin, m } = await preparar();
    const r = await ponerAdmin(VALENCIA, `${GRUPO}?mode=ems_copy_t`);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.grupo).toMatchObject({ url: GRUPO, fuente: 'equipo' });
    for (const rol of ['repartidor'] as const) {
      const p = await enZona(rol, `Persona ${rol} Ejemplo`, VALENCIA);
      expect(await grupo(p.token)).toEqual({
        zona: { id: VALENCIA, ciudad: 'Valencia' },
        publico: 'conductores',
        grupoUrl: GRUPO,
        bienvenida: true,
        grupoNombre: null,
        grupoNombreEn: null,
      });
      const v = await m.llamar('POST', '/datos/cuentas/grupo-zona/vista', {}, p.token);
      expect(v.estado).toBe(200);
      // La segunda vez no sale, pero el grupo sigue a mano («Grupo de tu zona»).
      expect(await grupo(p.token)).toMatchObject({ grupoUrl: GRUPO, bienvenida: false });
    }
  });

  it('una persona de otra zona no ve el grupo de Valencia', async () => {
    const { enZona, grupo, ponerAdmin } = await preparar();
    await ponerAdmin(VALENCIA, GRUPO);
    const otra = await enZona('repartidor', 'Luis Ejemplo', OTRA);
    expect(await grupo(otra.token)).toMatchObject({ grupoUrl: null, bienvenida: false });
  });

  it('una cuenta vieja no ve la ventana (solo la recién registrada), pero sí el grupo', async () => {
    const { enZona, grupo, ponerAdmin, m } = await preparar();
    await ponerAdmin(VALENCIA, GRUPO);
    const vieja = await enZona('repartidor', 'Rosa Ejemplo', VALENCIA);
    await m.DB.prepare("UPDATE usuarios SET creado_en = datetime('now', '-60 days') WHERE id = ?")
      .bind(vieja.id)
      .run();
    expect(await grupo(vieja.token)).toMatchObject({ grupoUrl: GRUPO, bienvenida: false });
  });

  it('el enlace de un chat no se acepta: solo el de un grupo', async () => {
    const { ponerAdmin } = await preparar();
    const r = await ponerAdmin(VALENCIA, 'https://wa.me/10000000000');
    expect(r.estado).toBe(400);
    expect(JSON.stringify(r.datos)).toContain('chat.whatsapp.com');
  });

  it('el Gerente de la zona lo carga en su panel; gana el último que guarda', async () => {
    const { m, admin, enZona, grupo, ponerAdmin } = await preparar();
    const gerente = await m.cuenta('repartidor', 'Mariana Ejemplo');
    const n = await m.llamar(
      'POST',
      '/datos/admin/gerentes-zona',
      { usuarioId: gerente.id, zonaId: VALENCIA },
      admin.token,
    );
    expect(n.estado, JSON.stringify(n.datos)).toBe(201);
    const guardar = (grupoUrl: string) =>
      m.llamar('PUT', '/datos/gerente-zona/datos-equipo', { grupoUrl }, gerente.token);
    expect((await guardar(GRUPO)).estado).toBe(200);
    const cliente = await enZona('repartidor', 'Ana Ejemplo', VALENCIA);
    expect(await grupo(cliente.token)).toMatchObject({ grupoUrl: GRUPO, bienvenida: true });
    // El superadmin lo cambia: manda el nuevo, y el Gerente lo ve en su casilla.
    await ponerAdmin(VALENCIA, GRUPO_2);
    expect(await grupo(cliente.token)).toMatchObject({ grupoUrl: GRUPO_2 });
    const panel = await m.llamar(
      'GET',
      '/datos/gerente-zona/datos-equipo',
      undefined,
      gerente.token,
    );
    expect(panel.datos.datos.grupoUrl).toBe(GRUPO_2);
    // El propio Gerente nunca recibe la bienvenida de su zona.
    expect((await grupo(gerente.token)).bienvenida).toBe(false);
  });

  it('solo el superadmin cambia el grupo de una zona desde la ficha', async () => {
    const { enZona, m } = await preparar();
    const cliente = await enZona('repartidor', 'Ana Ejemplo', VALENCIA);
    const r = await m.llamar(
      'PUT',
      `/datos/admin/zonas/${VALENCIA}/grupo-whatsapp`,
      { grupoUrl: GRUPO },
      cliente.token,
    );
    expect(r.estado).toBe(403);
  });

  it('C-GRUPO-SOPORTE-ZONA: el superadmin le pone nombre al grupo y el Gerente no se lo borra', async () => {
    const { m, admin, enZona, grupo } = await preparar();
    const r = await m.llamar(
      'PUT',
      `/datos/admin/zonas/${VALENCIA}/grupo-whatsapp`,
      {
        grupoUrl: GRUPO,
        nombre: 'Grupo de soporte de Valencia · Gerente de Operaciones',
        nombreEn: 'Valencia support group · Operations Manager',
      },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const cliente = await enZona('repartidor', 'Ana Ejemplo', VALENCIA);
    expect(await grupo(cliente.token)).toMatchObject({
      grupoUrl: GRUPO,
      grupoNombre: 'Grupo de soporte de Valencia · Gerente de Operaciones',
      grupoNombreEn: 'Valencia support group · Operations Manager',
    });
    // El Gerente cambia el enlace desde su panel: el nombre se queda.
    const gerente = await m.cuenta('repartidor', 'Mariana Ejemplo');
    await m.llamar(
      'POST',
      '/datos/admin/gerentes-zona',
      { usuarioId: gerente.id, zonaId: VALENCIA },
      admin.token,
    );
    const g = await m.llamar(
      'PUT',
      '/datos/gerente-zona/datos-equipo',
      { grupoUrl: GRUPO_2 },
      gerente.token,
    );
    expect(g.estado, JSON.stringify(g.datos)).toBe(200);
    expect(await grupo(cliente.token)).toMatchObject({
      grupoUrl: GRUPO_2,
      grupoNombre: 'Grupo de soporte de Valencia · Gerente de Operaciones',
    });
    // Otra zona no hereda el nombre de Valencia.
    await m.llamar(
      'PUT',
      `/datos/admin/zonas/${OTRA}/grupo-whatsapp`,
      { grupoUrl: GRUPO },
      admin.token,
    );
    const otra = await enZona('repartidor', 'Luis Ejemplo', OTRA);
    expect(await grupo(otra.token)).toMatchObject({ grupoUrl: GRUPO, grupoNombre: null });
  });

  it('la ciudad se dice corta: «Divoox en Valencia», no el nombre largo de la zona', () => {
    expect(ciudadDeZona('El Vigía (casco urbano)')).toBe('El Vigía');
    expect(ciudadDeZona('Valencia, Naguanagua, San Diego')).toBe('Valencia');
    expect(ciudadDeZona('Maracay')).toBe('Maracay');
  });
});

describe('C-GRUPO-SOLO-CONDUCTORES: el grupo de la zona nunca llega a un cliente', () => {
  const pedir = (m: Awaited<ReturnType<typeof preparar>>['m'], token: string, app?: string) =>
    m.llamar(
      'GET',
      '/datos/cuentas/grupo-zona',
      undefined,
      token,
      app ? { 'x-tumbite-app': app } : undefined,
    );

  it('una cuenta de cliente con grupo cargado en su zona no recibe el enlace, ni la bienvenida', async () => {
    const { m, ponerAdmin } = await preparar();
    await ponerAdmin(VALENCIA, GRUPO);
    const cliente = await m.cuenta('cliente', 'Ana Ejemplo');
    await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?')
      .bind(VALENCIA, cliente.id)
      .run();
    for (const app of [undefined, 'cliente/0.1.93', 'repartidor/0.1.102']) {
      const r = await pedir(m, cliente.token, app);
      expect(r.estado).toBe(200);
      expect(r.datos).toMatchObject({ grupoUrl: null, bienvenida: false });
      expect(JSON.stringify(r.datos)).not.toContain('chat.whatsapp.com');
    }
  });

  it('un conductor que abre la app o la web de clientes tampoco lo recibe ahí; en Driver sí', async () => {
    const { m, enZona, ponerAdmin } = await preparar();
    await ponerAdmin(VALENCIA, GRUPO);
    const conductor = await enZona('repartidor', 'Pedro Ejemplo', VALENCIA);
    const enClientes = await pedir(m, conductor.token, 'cliente/0.1.93');
    expect(enClientes.datos).toMatchObject({ grupoUrl: null, bienvenida: false });
    const enDriver = await pedir(m, conductor.token, 'repartidor/0.1.102');
    expect(enDriver.datos).toMatchObject({ grupoUrl: GRUPO, bienvenida: true });
  });

  it('cada grupo queda marcado como «de conductores»; uno que no lo sea no se reparte', async () => {
    const { m, enZona, ponerAdmin } = await preparar();
    await ponerAdmin(VALENCIA, GRUPO);
    const fila = await m.DB.prepare('SELECT publico FROM zona_grupo_whatsapp WHERE zona_id = ?')
      .bind(VALENCIA)
      .first<{ publico: string }>();
    expect(fila?.publico).toBe('conductores');
    await m.DB.prepare("UPDATE zona_grupo_whatsapp SET publico = 'clientes' WHERE zona_id = ?")
      .bind(VALENCIA)
      .run();
    const conductor = await enZona('repartidor', 'Pedro Ejemplo', VALENCIA);
    expect((await pedir(m, conductor.token, 'repartidor/0.1.102')).datos).toMatchObject({
      grupoUrl: null,
    });
  });
});

/**
 * C-GRUPOS-POR-PUBLICO (14 dic 2026, orden de Richard) — todos los países. Cada ciudad tiene tres
 * grupos separados (conductores, clientes, comercios). Cada enlace le llega SOLO a su público, y lo
 * decide el servidor. Sin grupo de su público, nada: nunca el de otro como respaldo.
 */
describe('C-GRUPOS-POR-PUBLICO: cada grupo solo a su público', () => {
  const ENLACE = {
    conductores: 'https://chat.whatsapp.com/EJEMPLOCONDUCTORES000',
    clientes: 'https://chat.whatsapp.com/EJEMPLOCLIENTES0000000',
    comercios: 'https://chat.whatsapp.com/EJEMPLOCOMERCIOS000000',
  } as const;
  type Publico = keyof typeof ENLACE;

  async function tresPublicos() {
    const p = await preparar();
    const { m, enZona } = p;
    const conductor = await enZona('repartidor', 'Pedro Ejemplo', VALENCIA);
    const cliente = await enZona('cliente', 'Ana Ejemplo', VALENCIA);
    const comercio = await m.cuenta('restaurante', 'Comercio Ejemplo');
    await m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, zona_id, estado) VALUES ('r-grupo-1', ?, 'Comercio Ejemplo', ?, 'aprobado')",
    )
      .bind(comercio.id, VALENCIA)
      .run();
    const pedir = async (token: string, app?: string) => {
      const r = await m.llamar(
        'GET',
        '/datos/cuentas/grupo-zona',
        undefined,
        token,
        app ? { 'x-tumbite-app': app } : undefined,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      return r.datos as { publico: string | null; grupoUrl: string | null; bienvenida: boolean };
    };
    // Cada público, como llega de verdad: su app (y el panel web del comercio, sin cabecera).
    const quien: Record<Publico, () => Promise<{ grupoUrl: string | null }>[]> = {
      conductores: () => [pedir(conductor.token, 'repartidor/0.1.103')],
      clientes: () => [pedir(cliente.token, 'cliente/0.1.94'), pedir(cliente.token)],
      comercios: () => [pedir(comercio.token, 'restaurante/0.1.35'), pedir(comercio.token)],
    };
    const cargar = (publico: Publico, url: string | null) =>
      m.llamar(
        'PUT',
        `/datos/admin/zonas/${VALENCIA}/grupo-whatsapp`,
        { grupoUrl: url, publico },
        p.admin.token,
      );
    return { ...p, conductor, cliente, comercio, pedir, quien, cargar };
  }

  it('con los tres grupos cargados, cada público recibe SOLO el suyo (los tres cruzados)', async () => {
    const { quien, cargar } = await tresPublicos();
    for (const publico of Object.keys(ENLACE) as Publico[])
      expect((await cargar(publico, ENLACE[publico])).estado).toBe(200);
    for (const publico of Object.keys(ENLACE) as Publico[])
      for (const r of await Promise.all(quien[publico]())) {
        expect(r.grupoUrl, publico).toBe(ENLACE[publico]);
        for (const otro of Object.keys(ENLACE) as Publico[])
          if (otro !== publico)
            expect(JSON.stringify(r), `${otro} le llegó a ${publico}`).not.toContain(ENLACE[otro]);
      }
  });

  it('si la zona no cargó el grupo de un público, ese público no ve nada: nunca el de otro', async () => {
    for (const falta of Object.keys(ENLACE) as Publico[]) {
      const { quien, cargar } = await tresPublicos();
      for (const publico of Object.keys(ENLACE) as Publico[])
        if (publico !== falta) await cargar(publico, ENLACE[publico]);
      for (const r of await Promise.all(quien[falta]()))
        expect(r.grupoUrl, `${falta} sin su grupo recibió otro`).toBeNull();
    }
  });

  it('la app de un público no recibe el grupo de otro aunque sea la misma cuenta', async () => {
    const { pedir, conductor, comercio, cargar } = await tresPublicos();
    await cargar('conductores', ENLACE.conductores);
    await cargar('comercios', ENLACE.comercios);
    // El conductor abre la app de clientes y el comercio Driver: ninguno recibe el grupo ajeno.
    expect((await pedir(conductor.token, 'cliente/0.1.94')).grupoUrl).toBeNull();
    expect((await pedir(comercio.token, 'repartidor/0.1.103')).grupoUrl).toBeNull();
    expect((await pedir(comercio.token, 'cliente/0.1.94')).grupoUrl).toBeNull();
  });

  it('la bienvenida de clientes sale una vez, también a una cuenta vieja; vista, no vuelve', async () => {
    const { m, cliente, pedir, cargar } = await tresPublicos();
    await cargar('clientes', ENLACE.clientes);
    await m.DB.prepare("UPDATE usuarios SET creado_en = datetime('now', '-200 days') WHERE id = ?")
      .bind(cliente.id)
      .run();
    expect(await pedir(cliente.token, 'cliente/0.1.94')).toMatchObject({
      publico: 'clientes',
      bienvenida: true,
    });
    await m.llamar('POST', '/datos/cuentas/grupo-zona/vista', {}, cliente.token, {
      'x-tumbite-app': 'cliente/0.1.94',
    });
    expect(await pedir(cliente.token, 'cliente/0.1.94')).toMatchObject({
      grupoUrl: ENLACE.clientes,
      bienvenida: false,
    });
  });

  it('el Gerente de la zona carga, cambia y quita los grupos de clientes y de comercios', async () => {
    const { m, admin, pedir, cliente, comercio } = await tresPublicos();
    const gerente = await m.cuenta('repartidor', 'Gerente Ejemplo');
    const r = await m.llamar(
      'POST',
      '/datos/admin/gerentes-zona',
      { usuarioId: gerente.id, zonaId: VALENCIA },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const poner = (cuerpo: Record<string, unknown>) =>
      m.llamar('PUT', '/datos/gerente-zona/datos-equipo', cuerpo, gerente.token);
    let d = await poner({ grupoClientesUrl: ENLACE.clientes, grupoComerciosUrl: ENLACE.comercios });
    expect(d.estado, JSON.stringify(d.datos)).toBe(200);
    expect(d.datos.gruposPublico).toEqual({
      clientes: ENLACE.clientes,
      comercios: ENLACE.comercios,
    });
    expect((await pedir(cliente.token, 'cliente/0.1.94')).grupoUrl).toBe(ENLACE.clientes);
    expect((await pedir(comercio.token)).grupoUrl).toBe(ENLACE.comercios);
    d = await poner({ grupoClientesUrl: null });
    expect(d.datos.gruposPublico).toEqual({ clientes: null, comercios: ENLACE.comercios });
    expect((await pedir(cliente.token, 'cliente/0.1.94')).grupoUrl).toBeNull();
  });
});
