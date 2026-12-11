import { afterEach, describe, expect, it, vi } from 'vitest';
import { EL_VIGIA, abrirComida, escenarioVe } from './pruebas/comidaVe';

/**
 * C-GERENTE-POR-CIUDAD (11 dic 2026, orden de Richard: «el código ahora va a ser la ciudad») — todos los
 * países. Quien elige una ciudad con Gerente de Zona queda con ese Gerente (conductor en su equipo,
 * cliente anotado, comercio en sus comercios), sin código. Un enlace viejo con código no rompe ni pide
 * nada. Una ciudad sin Gerente deja a la gente sin dueño, y pasa a él cuando se nombra uno.
 */
const LUGAR = {
  pais: 'VE',
  estado: 'L',
  municipio: 'Alberto Adriani',
  ciudad: 'El Vigía',
  lugarId: 'gn:3830307',
  lat: 8.6219,
  lng: -71.6506,
};

afterEach(() => vi.unstubAllGlobals());

async function escenario({ conGerente = true } = {}) {
  const e = await escenarioVe();
  expect((await abrirComida(e)).estado).toBe(201);
  const { m, admin } = e;
  async function gerente(nombre: string, equipo: string, zona: string, telefono: string) {
    const g = await m.cuenta('repartidor', nombre);
    await m.DB.batch([
      m.DB.prepare(
        'UPDATE usuarios SET zona_id = ?, telefono = ?, telefono_canonico = ? WHERE id = ?',
      ).bind(zona, telefono, telefono.replace(/\D/g, ''), g.id),
      m.DB.prepare(
        'INSERT INTO equipos (id, nombre, zona_id, lider_id, codigo, creado_por) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(equipo, `Equipo ${nombre}`, zona, g.id, equipo.toUpperCase(), admin.id),
      m.DB.prepare(
        "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en, nombrado_por) VALUES (?, ?, ?, ?, 'gerente', datetime('now'), ?)",
      ).bind(`gz-${equipo}`, g.id, zona, equipo, admin.id),
    ]);
    return g;
  }
  // El Gerente de El Vigía y otro de otra ciudad, cuyo código viejo sigue rodando.
  const local = conGerente
    ? await gerente('Gerente Local Ejemplo', 'eqlocal', EL_VIGIA.id, '+584247000010')
    : null;
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('VE-ZZ-LEJOS', 'Ciudad Lejos Ejemplo', 'VE', 'USD', 'America/Caracas', 10, -60, 10, 1)`,
  ).run();
  const lejano = await gerente('Gerente Lejano Ejemplo', 'eqlejos', 'VE-ZZ-LEJOS', '+584247000020');
  let n = 90;
  const registrar = (rol: string, nombre: string, extra: Record<string, unknown> = {}) =>
    m.llamar('POST', '/datos/cuentas/registro', {
      nombre,
      correo: `${rol}-${Math.random().toString(36).slice(2)}@ejemplo.com`,
      clave: 'clave-segura-1',
      rol,
      telefono: `+5842470000${n++}`,
      fechaNacimiento: '1990-01-01',
      lugar: LUGAR,
      ...extra,
    });
  const gerenteDe = async (id: string) => ({
    conductor: (
      await m.DB.prepare('SELECT equipo_id AS e FROM miembros_equipo WHERE usuario_id = ?')
        .bind(id)
        .first<{ e: string }>()
    )?.e,
    cliente: (
      await m.DB.prepare('SELECT gerente_id AS g FROM clientes_de_gerente WHERE cliente_id = ?')
        .bind(id)
        .first<{ g: string }>()
    )?.g,
    comercio: (
      await m.DB.prepare('SELECT equipo_id AS e FROM comercios_equipo WHERE usuario_id = ?')
        .bind(id)
        .first<{ e: string }>()
    )?.e,
  });
  return { ...e, gerente, local, lejano, registrar, gerenteDe };
}

describe('C-GERENTE-POR-CIUDAD · registro', () => {
  it('sin código: conductor, cliente y comercio quedan con el Gerente de su ciudad', async () => {
    const { local, registrar, gerenteDe } = await escenario();
    const conductor = await registrar('repartidor', 'Ana Conductora');
    const cliente = await registrar('cliente', 'Beto Cliente');
    const comercio = await registrar('restaurante', 'Casa Ejemplo');
    for (const r of [conductor, cliente, comercio])
      expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect((await gerenteDe(conductor.datos.usuario.id)).conductor).toBe('eqlocal');
    expect((await gerenteDe(cliente.datos.usuario.id)).cliente).toBe(local!.id);
    expect((await gerenteDe(comercio.datos.usuario.id)).comercio).toBe('eqlocal');
  });

  it('un código viejo de otro Gerente no rompe nada y manda la ciudad', async () => {
    const { local, registrar, gerenteDe } = await escenario();
    const viejo = { invitacion: 'EQLEJOS' };
    const conductor = await registrar('repartidor', 'Carla Conductora', viejo);
    const cliente = await registrar('cliente', 'Dani Cliente', viejo);
    const comercio = await registrar('restaurante', 'Bodega Ejemplo', viejo);
    for (const r of [conductor, cliente, comercio])
      expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect((await gerenteDe(conductor.datos.usuario.id)).conductor).toBe('eqlocal');
    expect((await gerenteDe(cliente.datos.usuario.id)).cliente).toBe(local!.id);
    expect((await gerenteDe(comercio.datos.usuario.id)).comercio).toBe('eqlocal');
  });

  it('el enlace viejo /join/<código> de un Gerente dice que manda la ciudad', async () => {
    const { m } = await escenario();
    const r = await m.llamar('GET', '/datos/publico/invitacion/EQLEJOS');
    expect(r.estado).toBe(200);
    expect(r.datos.porCiudad).toBe(true);
    expect(JSON.stringify(r.datos)).not.toContain('Lejano Ejemplo');
  });
});

describe('C-GERENTE-POR-CIUDAD · ciudad sin Gerente y los de antes', () => {
  it('quedan sin dueño y pasan al Gerente cuando se nombra', async () => {
    const { m, admin, registrar, gerenteDe } = await escenario({ conGerente: false });
    const conductor = await registrar('repartidor', 'Eva Conductora');
    const cliente = await registrar('cliente', 'Fito Cliente');
    const comercio = await registrar('restaurante', 'Tienda Ejemplo');
    expect(await gerenteDe(conductor.datos.usuario.id)).toEqual({});
    expect((await gerenteDe(cliente.datos.usuario.id)).cliente).toBeUndefined();
    const futuro = await m.cuenta('repartidor', 'Gina Futura');
    await m.DB.prepare("UPDATE usuarios SET zona_id = ?, telefono = '+584247000055' WHERE id = ?")
      .bind(EL_VIGIA.id, futuro.id)
      .run();
    const n = await m.llamar(
      'POST',
      '/datos/admin/gerentes-zona',
      { usuarioId: futuro.id, zonaId: EL_VIGIA.id },
      admin.token,
    );
    expect(n.estado, JSON.stringify(n.datos)).toBeLessThan(300);
    const eq = await m.DB.prepare(
      'SELECT equipo_id FROM gerentes_zona WHERE usuario_id = ? AND fin_en IS NULL',
    )
      .bind(futuro.id)
      .first<{ equipo_id: string }>();
    expect((await gerenteDe(conductor.datos.usuario.id)).conductor).toBe(eq!.equipo_id);
    expect((await gerenteDe(cliente.datos.usuario.id)).cliente).toBe(futuro.id);
    expect((await gerenteDe(comercio.datos.usuario.id)).comercio).toBe(eq!.equipo_id);
  });

  it('la pasada reparte una sola vez a los que ya estaban, sin tocar a quien tiene equipo', async () => {
    const { m, local, registrar, gerenteDe } = await escenario();
    const suelto = await registrar('cliente', 'Hugo Cliente');
    const conductor = await registrar('repartidor', 'Ines Conductora');
    const deOtro = await registrar('repartidor', 'Juan Conductor');
    await m.DB.batch([
      m.DB.prepare('DELETE FROM clientes_de_gerente'),
      m.DB.prepare('DELETE FROM miembros_equipo WHERE usuario_id = ?').bind(
        conductor.datos.usuario.id,
      ),
      m.DB.prepare('DELETE FROM pedidos_linea WHERE usuario_id = ?').bind(
        conductor.datos.usuario.id,
      ),
      m.DB.prepare('UPDATE miembros_equipo SET equipo_id = ? WHERE usuario_id = ?').bind(
        'eqlejos',
        deOtro.datos.usuario.id,
      ),
    ]);
    const { repartirPorCiudadUnaVez } = await import('./ciudadDeSuGerente');
    await repartirPorCiudadUnaVez(m.DB);
    expect((await gerenteDe(suelto.datos.usuario.id)).cliente).toBe(local!.id);
    expect((await gerenteDe(conductor.datos.usuario.id)).conductor).toBe('eqlocal');
    expect((await gerenteDe(deOtro.datos.usuario.id)).conductor).toBe('eqlejos');
    await m.DB.prepare('DELETE FROM clientes_de_gerente').run();
    await repartirPorCiudadUnaVez(m.DB);
    expect((await gerenteDe(suelto.datos.usuario.id)).cliente).toBeUndefined();
  });
});
