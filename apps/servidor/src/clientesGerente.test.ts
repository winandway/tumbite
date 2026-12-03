import { afterEach, describe, expect, it, vi } from 'vitest';
import { anotarClienteDeGerente } from './clientesGerente';
import { EL_VIGIA, abrirComida, escenarioVe } from './pruebas/comidaVe';

/**
 * C-CLIENTES-GERENTE-OFICIAL y C-ESTADO-MIEMBRO (2 dic 2026, Gerencia con Richard) — todos los países.
 * - El cliente nuevo SIN código en una ciudad con Gerente oficial queda anotado bajo ese Gerente y lo
 *   ve en «Mi equipo», sin dinero y sin tocar `miembros_equipo` (que cuenta conductores y comisión).
 * - Cada miembro trae cuándo se conectó por última vez (leído, sin escrituras nuevas).
 * - El celular de un miembro solo lo ve SU Gerente: otro Gerente, con su propio equipo, no lo ve.
 */
const EL_VIGIA_LUGAR = {
  pais: 'VE',
  estado: 'L',
  municipio: 'Alberto Adriani',
  ciudad: 'El Vigía',
  lugarId: 'gn:3830307',
  lat: 8.6219,
  lng: -71.6506,
};

afterEach(() => vi.unstubAllGlobals());

async function escenario({ oficial = true } = {}) {
  const e = await escenarioVe();
  expect((await abrirComida(e)).estado).toBe(201);
  const { m, admin } = e;
  async function gerente(nombre: string, equipo: string, telefono: string) {
    const g = await m.cuenta('repartidor', nombre);
    await m.DB.batch([
      m.DB.prepare(
        'UPDATE usuarios SET zona_id = ?, telefono = ?, telefono_canonico = ? WHERE id = ?',
      ).bind(EL_VIGIA.id, telefono, telefono.replace(/\D/g, ''), g.id),
      m.DB.prepare(
        'INSERT INTO equipos (id, nombre, zona_id, lider_id, codigo, creado_por) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(equipo, `Equipo ${nombre}`, EL_VIGIA.id, g.id, equipo.toUpperCase(), admin.id),
      m.DB.prepare(
        "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en, nombrado_por) VALUES (?, ?, ?, ?, 'gerente', datetime('now'), ?)",
      ).bind(`gz-${equipo}`, g.id, EL_VIGIA.id, equipo, admin.id),
    ]);
    return g;
  }
  const elensi = await gerente('Elensi Oficial', 'eqoficial', '+584247000010');
  const otro = await gerente('Omar Otro', 'eqotro', '+584247000020');
  if (oficial)
    await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(`gerente_oficial:${EL_VIGIA.id}`, elensi.id)
      .run();
  let n = 90;
  const registrarCliente = (nombre: string, extra: Record<string, unknown> = {}) =>
    m.llamar('POST', '/datos/cuentas/registro', {
      nombre,
      correo: `cli-${Math.random().toString(36).slice(2)}@ejemplo.com`,
      clave: 'clave-segura-1',
      rol: 'cliente',
      telefono: `+5842470000${n++}`,
      lugar: EL_VIGIA_LUGAR,
      ...extra,
    });
  const miEquipo = async (token: string) =>
    (await m.llamar('GET', '/datos/repartidor/mi-equipo', undefined, token)).datos.equipo;
  return { ...e, elensi, otro, registrarCliente, miEquipo };
}

describe('C-CLIENTES-GERENTE-OFICIAL', () => {
  it('el cliente sin código queda bajo el Gerente oficial y lo ve en «Mi equipo», sin dinero ni contacto', async () => {
    const { m, elensi, registrarCliente, miEquipo } = await escenario();
    const r = await registrarCliente('Carla Cliente');
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const fila = await m.DB.prepare(
      'SELECT gerente_id, zona_id FROM clientes_de_gerente WHERE cliente_id = ?',
    )
      .bind(r.datos.usuario.id)
      .first<{ gerente_id: string; zona_id: string }>();
    expect(fila).toEqual({ gerente_id: elensi.id, zona_id: EL_VIGIA.id });
    const eq = await miEquipo(elensi.token);
    expect(eq.clientes.total).toBe(1);
    expect(eq.clientes.lista[0]).toMatchObject({
      nombre: 'Carla Cliente',
      celularConfirmado: false,
      primerViaje: false,
    });
    // No es conductor: no cuenta en el equipo ni en la comisión.
    expect(eq.contadores.registrados).toBe(0);
    const miembro = await m.DB.prepare('SELECT 1 FROM miembros_equipo WHERE usuario_id = ?')
      .bind(r.datos.usuario.id)
      .first();
    expect(miembro).toBeNull();
    const texto = JSON.stringify(eq.clientes);
    for (const prohibido of ['@ejemplo.com', '584247000090', 'saldo', 'monto', 'ganancia'])
      expect(texto).not.toContain(prohibido);
  });

  it('con código no se toca: ni con el código de un equipo en su enlace ni con el de un amigo', async () => {
    const { m, registrarCliente } = await escenario();
    const r = await registrarCliente('Beto Cliente');
    await m.DB.prepare('DELETE FROM clientes_de_gerente WHERE cliente_id = ?')
      .bind(r.datos.usuario.id)
      .run();
    await m.DB.prepare("UPDATE usuarios SET team_code = 'EQOTRO' WHERE id = ?")
      .bind(r.datos.usuario.id)
      .run();
    expect(await anotarClienteDeGerente(m.DB, r.datos.usuario.id, EL_VIGIA.id)).toBe(false);
    const amigo = await registrarCliente('Dora Cliente');
    await m.DB.batch([
      m.DB.prepare('DELETE FROM clientes_de_gerente WHERE cliente_id = ?').bind(
        amigo.datos.usuario.id,
      ),
      m.DB.prepare(
        "INSERT INTO referidos (id, invitado_id, invitador_id, estado) VALUES ('ref1', ?, ?, 'pendiente')",
      ).bind(amigo.datos.usuario.id, r.datos.usuario.id),
    ]);
    expect(await anotarClienteDeGerente(m.DB, amigo.datos.usuario.id, EL_VIGIA.id)).toBe(false);
  });

  it('ciudad sin Gerente oficial: nadie queda anotado y el Gerente no ve la sección de clientes', async () => {
    const { m, elensi, registrarCliente, miEquipo } = await escenario({ oficial: false });
    const r = await registrarCliente('Eva Cliente');
    expect(r.estado).toBe(201);
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM clientes_de_gerente').first<{
      n: number;
    }>();
    expect(n?.n).toBe(0);
    expect((await miEquipo(elensi.token)).clientes).toBeUndefined();
  });

  it('otro Gerente de la misma ciudad no ve los clientes del oficial', async () => {
    const { otro, registrarCliente, miEquipo } = await escenario();
    await registrarCliente('Flor Cliente');
    expect((await miEquipo(otro.token)).clientes).toBeUndefined();
  });

  it('al borrar la cuenta del cliente se borra su vínculo con el Gerente', async () => {
    const { m, registrarCliente } = await escenario();
    const r = await registrarCliente('Gabo Cliente');
    const antes = await m.DB.prepare('SELECT 1 AS si FROM clientes_de_gerente WHERE cliente_id = ?')
      .bind(r.datos.usuario.id)
      .first();
    expect(antes).not.toBeNull();
    const b = await m.llamar(
      'DELETE',
      '/datos/cuentas/yo',
      { clave: 'clave-segura-1' },
      r.datos.token,
    );
    expect(b.estado, JSON.stringify(b.datos)).toBeLessThan(300);
    const fila = await m.DB.prepare('SELECT 1 FROM clientes_de_gerente WHERE cliente_id = ?')
      .bind(r.datos.usuario.id)
      .first();
    expect(fila).toBeNull();
  });
});

describe('C-ESTADO-MIEMBRO', () => {
  it('cada miembro trae su última conexión, y otro Gerente no ve su celular', async () => {
    const { m, elensi, otro, miEquipo } = await escenario();
    const luis = await m.cuenta('repartidor', 'Luis Miembro');
    await m.DB.batch([
      m.DB.prepare("UPDATE usuarios SET telefono_canonico = '584247000033' WHERE id = ?").bind(
        luis.id,
      ),
      m.DB.prepare(
        "INSERT INTO repartidores (usuario_id, zona_id, ubicacion_en) VALUES (?, ?, '2026-12-01 10:00:00')",
      ).bind(luis.id, EL_VIGIA.id),
      m.DB.prepare('INSERT INTO miembros_equipo (usuario_id, equipo_id) VALUES (?, ?)').bind(
        luis.id,
        'eqoficial',
      ),
    ]);
    const p = (await miEquipo(elensi.token)).personas.find((x: { id: string }) => x.id === luis.id);
    expect(p.vistoEn).toBe('2026-12-01 10:00:00');
    expect(p.telefono).toBe('+584247000033');
    const ajeno = JSON.stringify(await miEquipo(otro.token));
    expect(ajeno).not.toContain('584247000033');
    expect(ajeno).not.toContain('Luis Miembro');
  });
});

describe('C-MI-EQUIPO-A-LA-VISTA', () => {
  it('el estado de Driver dice si es Gerente (lidera un equipo activo); un conductor cualquiera, no', async () => {
    const { m, elensi } = await escenario();
    const otro = await m.cuenta('repartidor', 'Pablo Conductor');
    const estado = async (token: string) =>
      (await m.llamar('GET', '/datos/repartidor/estado', undefined, token)).datos;
    expect((await estado(elensi.token)).lideraEquipo).toBe(true);
    expect((await estado(otro.token)).lideraEquipo).toBe(false);
  });
});
