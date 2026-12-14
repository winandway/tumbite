import { afterEach, describe, expect, it, vi } from 'vitest';
import { aliasCliente, procesarRecordatoriosClientes } from './clientesGerente';
import type { Env } from './env';
import { usarTransporteAvisos } from './notificaciones';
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
    // C-CLIENTES-CIUDAD-SIN-NOMBRE: llegó sin su código, así que va con su alias, no con su nombre.
    expect(eq.clientes.lista[0]).toMatchObject({
      nombre: expect.stringMatching(/^Cliente C-\d{5}$/),
      invitadoPorTi: false,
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

  it('con un código de Gerente o de un amigo manda la ciudad: queda bajo el de su ciudad', async () => {
    const { m, elensi, registrarCliente } = await escenario();
    const conCodigo = await registrarCliente('Beto Cliente', { invitacion: 'EQOTRO' });
    expect(conCodigo.estado, JSON.stringify(conCodigo.datos)).toBe(201);
    const fila = await m.DB.prepare(
      'SELECT gerente_id FROM clientes_de_gerente WHERE cliente_id = ?',
    )
      .bind(conCodigo.datos.usuario.id)
      .first<{ gerente_id: string }>();
    expect(fila?.gerente_id).toBe(elensi.id);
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

/**
 * C-EQUIPO-CONTACTAR (6 dic 2026, Richard: a Yusbaldo lo llaman pidiendo carros y no sabe cómo contactar
 * a su gente) — todos los países. El Gerente ve el vehículo de cada miembro, la ubicación SOLO de quien
 * está conectado y libre en su ciudad, y puede pedirle a un desconectado que se conecte.
 */
describe('C-EQUIPO-CONTACTAR', () => {
  async function conMiembro() {
    const e = await escenario();
    const { m } = e;
    const luis = await m.cuenta('repartidor', 'Luis Miembro');
    await m.DB.batch([
      m.DB.prepare(
        "INSERT INTO repartidores (usuario_id, zona_id, lat, lng, ubicacion_en) VALUES (?, ?, 8.62, -71.65, datetime('now'))",
      ).bind(luis.id, EL_VIGIA.id),
      m.DB.prepare('INSERT INTO miembros_equipo (usuario_id, equipo_id) VALUES (?, ?)').bind(
        luis.id,
        'eqoficial',
      ),
      m.DB.prepare(
        "INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, placa, estado) VALUES ('v1', ?, 'carro', 'Toyota', 'Corolla', 'ab123cd', 'aprobado')",
      ).bind(luis.id),
    ]);
    return { ...e, luis };
  }

  it('cada miembro trae su vehículo con la placa; desconectado, su ubicación NO llega', async () => {
    const { elensi, luis, miEquipo } = await conMiembro();
    const p = (await miEquipo(elensi.token)).personas.find((x: { id: string }) => x.id === luis.id);
    expect(p.vehiculo).toEqual({
      tipo: 'carro',
      placa: 'AB123CD',
      marca: 'Toyota',
      modelo: 'Corolla',
    });
    expect(p.conectado).toBe(false);
    expect(p.ubicacion).toBeNull();
  });

  it('la ubicación solo de quien está conectado y libre: en viaje o desconectado, nunca', async () => {
    const { ubicacionVisible } = await import('./equipoLider');
    expect(ubicacionVisible(true, false, '8.62,-71.65', true)).toEqual({ lat: 8.62, lng: -71.65 });
    expect(ubicacionVisible(true, true, '8.62,-71.65', true)).toBeNull();
    expect(ubicacionVisible(false, false, '8.62,-71.65', true)).toBeNull();
    expect(ubicacionVisible(true, false, null, true)).toBeNull();
    // C-GERENTE-VE-CON-PERMISO: conectado y libre, pero sin su permiso, nunca.
    expect(ubicacionVisible(true, false, '8.62,-71.65', false)).toBeNull();
  });

  it('C-GERENTE-VE-CON-PERMISO: el miembro decide; sin decidir no comparte, y puede apagarlo', async () => {
    const { m, elensi, luis, miEquipo } = await conMiembro();
    const mio = async () =>
      (await m.llamar('GET', '/datos/repartidor/mi-gerente', undefined, luis.token)).datos
        .ubicacionLider;
    const comparte = async () =>
      (await miEquipo(elensi.token)).personas.find((x: { id: string }) => x.id === luis.id)
        .comparteUbicacion;
    const decidir = (permitir: boolean, token = luis.token) =>
      m.llamar('PUT', '/datos/repartidor/mi-gerente/ubicacion', { permitir }, token);
    expect(await mio()).toMatchObject({ permitido: null });
    expect((await mio()).nombre).toBeTruthy();
    expect(await comparte()).toBe(false);
    expect((await decidir(true)).estado).toBe(200);
    expect(await mio()).toMatchObject({ permitido: true });
    expect(await comparte()).toBe(true);
    expect((await decidir(false)).estado).toBe(200);
    expect(await mio()).toMatchObject({ permitido: false });
    expect(await comparte()).toBe(false);
    // Quien no está en ningún equipo no tiene a quién permitirle.
    const solo = await m.cuenta('repartidor', 'Pedro Sinequipo');
    expect((await decidir(true, solo.token)).estado).toBe(404);
    // Un permiso dado a OTRO equipo no sirve para este.
    await m.DB.prepare(
      "UPDATE permisos_ubicacion_equipo SET equipo_id = 'otroequipo', permitido = 1 WHERE conductor_id = ?",
    )
      .bind(luis.id)
      .run();
    expect(await comparte()).toBe(false);
    expect(await mio()).toMatchObject({ permitido: null });
  });

  it('pedir que se conecte: llega el aviso, una vez cada 30 minutos, y nunca a quien ya está conectado', async () => {
    const { m, elensi, luis } = await conMiembro();
    const pedir = () =>
      m.llamar('POST', `/datos/repartidor/mi-equipo/${luis.id}/pedir-conexion`, {}, elensi.token);
    const r = await pedir();
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const aviso = await m.DB.prepare(
      "SELECT titulo_es FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'pedir_conexion'",
    )
      .bind(luis.id)
      .first<{ titulo_es: string }>();
    expect(aviso?.titulo_es).toBe('Hay una carrera esperando cerca de ti');
    expect((await pedir()).estado).toBe(429);
    await m.DB.prepare("DELETE FROM avisos_enviados WHERE tipo = 'pedir_conexion'").run();
    await m.DB.prepare('UPDATE repartidores SET conectado = 1 WHERE usuario_id = ?')
      .bind(luis.id)
      .run();
    expect((await pedir()).estado).toBe(409);
  });

  it('otro Gerente no puede pedírselo a alguien que no es de su equipo', async () => {
    const { m, otro, luis } = await conMiembro();
    const r = await m.llamar(
      'POST',
      `/datos/repartidor/mi-equipo/${luis.id}/pedir-conexion`,
      {},
      otro.token,
    );
    expect(r.estado).toBe(404);
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM avisos_enviados WHERE tipo = 'pedir_conexion'",
    ).first<{ n: number }>();
    expect(n?.n).toBe(0);
  });
});

/**
 * C-CLIENTES-CIUDAD-SIN-NOMBRE (14 dic 2026, Gerencia; Richard lo notó) — todos los países. El cliente
 * que llegó SIN el código del Gerente es un desconocido para él: el servidor no manda su nombre ni su
 * id, solo un alias estable. El que el Gerente invitó con su código sigue con su nombre. Los
 * recordatorios los manda Divoox por la app del cliente, uno cada 72 horas, por tandas.
 */
describe('C-CLIENTES-CIUDAD-SIN-NOMBRE', () => {
  afterEach(() => usarTransporteAvisos(null));

  it('la respuesta nunca trae el nombre ni el id de un cliente que llegó sin su código', async () => {
    const { elensi, registrarCliente, miEquipo, m } = await escenario();
    const r = await registrarCliente('Carla Desconocida');
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.usuario.id as string;
    const alias = await aliasCliente(id);
    expect(alias).toMatch(/^C-\d{5}$/);
    for (const respuesta of [
      await miEquipo(elensi.token),
      (await m.llamar('GET', '/datos/repartidor/invitaciones', undefined, elensi.token)).datos,
    ]) {
      const texto = JSON.stringify(respuesta);
      expect(texto).not.toContain('Carla Desconocida');
      expect(texto).not.toContain('Carla');
      expect(texto).not.toContain(id);
    }
    expect(JSON.stringify((await miEquipo(elensi.token)).clientes)).toContain(`Cliente ${alias}`);
    // Estable: el mismo alias en cada vista.
    const otraVez = await miEquipo(elensi.token);
    expect(otraVez.clientes.lista[0]).toMatchObject({ id: alias, alias, invitadoPorTi: false });
  });

  it('el cliente que el Gerente invitó con su propio código sigue con su nombre', async () => {
    const { m, elensi, registrarCliente, miEquipo } = await escenario();
    const r = await registrarCliente('Hilda Invitada');
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    // Llegó con el código personal del Gerente (C-REFERIDOS-CLIENTES-CONDUCTOR).
    await m.DB.prepare(
      "INSERT INTO clientes_de_conductor (cliente_id, conductor_id, zona_id, estado) VALUES (?, ?, ?, 'activo')",
    )
      .bind(r.datos.usuario.id, elensi.id, EL_VIGIA.id)
      .run();
    const eq = await miEquipo(elensi.token);
    expect(eq.clientes.lista[0]).toMatchObject({ nombre: 'Hilda Invitada', invitadoPorTi: true });
  });

  it('los recordatorios los manda Divoox por la app del cliente: uno cada 72 horas y por tandas', async () => {
    const { m, elensi, otro, registrarCliente, miEquipo } = await escenario();
    const r = await registrarCliente('Iris Cliente');
    const cliente = r.datos;
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: 'ExponentPushToken[iris]', plataforma: 'android' },
      cliente.token,
      { 'x-tumbite-app': 'cliente/0.1.90 android' },
    );
    const enviados: { to: string; title: string }[] = [];
    usarTransporteAvisos(async (url, init) => {
      if (String(url).includes('getReceipts'))
        return new Response(JSON.stringify({ data: {} }), { status: 200 });
      const lote = JSON.parse(String(init.body)) as { to: string; title: string }[];
      enviados.push(...lote);
      return new Response(
        JSON.stringify({ data: lote.map((_, i) => ({ status: 'ok', id: `t-${i}` })) }),
        { status: 200 },
      );
    });
    expect((await miEquipo(elensi.token)).clientes.porRecordar).toEqual({ celular: 1, viaje: 1 });
    const recordar = (token: string, tipo: string) =>
      m.llamar('POST', '/datos/repartidor/mi-equipo/clientes/recordar', { tipo }, token);
    // Un Gerente sin clientes no puede pedirlo.
    expect((await recordar(otro.token, 'celular')).estado).toBe(403);
    const a = await recordar(elensi.token, 'celular');
    expect(a.estado, JSON.stringify(a.datos)).toBe(200);
    expect(a.datos).toEqual({ encolados: 1, recientes: 0 });
    // Nada sale al tocar el botón: lo manda el reloj, y nunca el teléfono al Gerente.
    expect(enviados).toHaveLength(0);
    expect(JSON.stringify(a.datos)).not.toContain('5842470000');
    // Otro recordatorio (de lo mismo o de lo otro) antes de 72 horas: no.
    expect((await recordar(elensi.token, 'celular')).estado).toBe(429);
    expect((await recordar(elensi.token, 'viaje')).estado).toBe(429);
    expect((await miEquipo(elensi.token)).clientes.porRecordar).toEqual({ celular: 0, viaje: 0 });
    const env = { DB: m.DB } as unknown as Env;
    expect(await procesarRecordatoriosClientes(env, m.DB)).toEqual({
      enviados: 1,
      innecesarios: 0,
      sinTelefono: 0,
    });
    expect(enviados.map((e) => e.to)).toEqual(['ExponentPushToken[iris]']);
    expect(['Confirma tu celular en Divoox', 'Confirm your phone on Divoox']).toContain(
      enviados[0]?.title,
    );
    // La segunda vuelta no repite.
    await procesarRecordatoriosClientes(env, m.DB);
    expect(enviados).toHaveLength(1);
    // Pasadas las 72 horas se puede otra vez; si al salir ya confirmó, no se le manda.
    await m.DB.prepare(
      "UPDATE recordatorios_clientes SET creado_en = datetime('now', '-73 hours')",
    ).run();
    expect((await recordar(elensi.token, 'celular')).datos.encolados).toBe(1);
    await m.DB.prepare("UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = ?")
      .bind(cliente.usuario.id)
      .run();
    expect((await procesarRecordatoriosClientes(env, m.DB)).innecesarios).toBe(1);
    expect(enviados).toHaveLength(1);
  });

  it('un recordatorio de una cuenta que ya no existe no frena la cola', async () => {
    const { m, elensi } = await escenario();
    await m.DB.prepare(
      "INSERT INTO recordatorios_clientes (id, cliente_id, gerente_id, tipo) VALUES ('rc-huerfano', 'no-existe', ?, 'viaje')",
    )
      .bind(elensi.id)
      .run();
    const env = { DB: m.DB } as unknown as Env;
    expect((await procesarRecordatoriosClientes(env, m.DB)).innecesarios).toBe(1);
    const f = await m.DB.prepare(
      "SELECT estado FROM recordatorios_clientes WHERE id = 'rc-huerfano'",
    ).first<{
      estado: string;
    }>();
    expect(f?.estado).toBe('innecesario');
  });

  it('la cola sale de a 40 por vuelta', async () => {
    const { m, elensi } = await escenario();
    const lote: D1PreparedStatement[] = [];
    for (let i = 0; i < 50; i++) {
      const id = `cl-${i}-${crypto.randomUUID()}`;
      lote.push(
        m.DB.prepare(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Cliente Ejemplo', 'cliente', 'x')",
        ).bind(id, `${id}@ejemplo.com`),
        m.DB.prepare(
          'INSERT INTO clientes_de_gerente (cliente_id, gerente_id, zona_id) VALUES (?, ?, ?)',
        ).bind(id, elensi.id, EL_VIGIA.id),
      );
    }
    await m.DB.batch(lote);
    const a = await m.llamar(
      'POST',
      '/datos/repartidor/mi-equipo/clientes/recordar',
      { tipo: 'viaje' },
      elensi.token,
    );
    expect(a.datos.encolados).toBe(50);
    usarTransporteAvisos(async () => new Response(JSON.stringify({ data: [] }), { status: 200 }));
    const env = { DB: m.DB } as unknown as Env;
    const v1 = await procesarRecordatoriosClientes(env, m.DB);
    expect(v1.enviados + v1.sinTelefono + v1.innecesarios).toBe(40);
    const v2 = await procesarRecordatoriosClientes(env, m.DB);
    expect(v2.enviados + v2.sinTelefono + v2.innecesarios).toBe(10);
  });
});
