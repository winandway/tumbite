import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-MIS-COMERCIOS (1 dic 2026, Richard por Gerencia: «todo el que le recargue saldo, él lo tiene que
 * ver, en qué estado está, porque él necesita ir a hablar con esa persona y ayudarlo») — todos los
 * países. Un comercio entra al equipo del Gerente de Zona con su código al registrarse (al instante,
 * sin aceptar nada, C-EQUIPO-SIN-ACEPTAR) o lo liga el equipo de Divoox. En «Mi equipo» el Gerente ve
 * «Mis comercios»: nombre, teléfono con su chulito, estado (aprobado, productos, saldo, primer pedido)
 * y qué le falta. Solo los de su equipo.
 */
const MIAMI = 'US-FL-MIAMI';
const MIAMI_LUGAR = {
  pais: 'US',
  estado: 'FL',
  municipio: 'Miami-Dade',
  ciudad: 'Miami',
  lugarId: 'gn:4164138',
  lat: 25.7743,
  lng: -80.1937,
};

async function conGerente() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const gerente = await m.cuenta('repartidor', 'Gema Gerente');
  const r = await m.llamar(
    'POST',
    '/datos/admin/gerentes-zona',
    { usuarioId: gerente.id, zonaId: MIAMI },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const codigo = r.datos.gerente.equipo.codigo as string;
  const registrarComercio = (extra: Record<string, unknown> = {}) =>
    m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Carla Comercio',
      correo: `comercio-${Math.random().toString(36).slice(2)}@ejemplo.com`,
      clave: 'clave-segura-1',
      rol: 'restaurante',
      telefono: '+13055550777',
      // C-GERENTE-POR-CIUDAD: el comercio queda con el Gerente de su ciudad, sin código.
      lugar: MIAMI_LUGAR,
      ...extra,
    });
  const comercios = async () =>
    (await m.llamar('GET', '/datos/repartidor/mi-equipo', undefined, gerente.token)).datos.equipo
      .comercios as {
      usuarioId: string;
      nombre: string;
      telefono: string | null;
      telefonoVerificado: boolean;
      origen: string;
      tienda: { id: string; nombre: string; estado: string } | null;
      productos: number;
      pedidos: number;
      faltan: { clave: string; quien: string }[];
    }[];
  return { m, admin, gerente, codigo, registrarComercio, comercios };
}

describe('C-MIS-COMERCIOS', () => {
  it('un comercio se registra con el código del Gerente y sale al instante en «Mis comercios»', async () => {
    const { registrarComercio, codigo, comercios } = await conGerente();
    const r = await registrarComercio({ invitacion: codigo });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const lista = await comercios();
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({
      nombre: 'Carla Comercio',
      telefono: '+13055550777',
      telefonoVerificado: false,
      origen: 'equipo',
      tienda: null,
      productos: 0,
      pedidos: 0,
    });
    // Sin tienda todavía: lo primero que le falta es crearla.
    expect(lista[0]!.faltan.map((f) => f.clave)).toEqual(['sin_tienda']);
  });

  it('el estado sigue al comercio: en revisión, sin productos, con productos y sin primer pedido', async () => {
    const { m, registrarComercio, codigo, comercios } = await conGerente();
    const r = await registrarComercio({ invitacion: codigo });
    const dueno = r.datos.usuario.id as string;
    await m.DB.prepare("UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = ?")
      .bind(dueno)
      .run();
    await m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, zona_id, estado) VALUES ('r-mc-1', ?, 'Villa Ejemplo', ?, 'pendiente')",
    )
      .bind(dueno, MIAMI)
      .run();
    let c = (await comercios())[0]!;
    expect(c.telefonoVerificado).toBe(true);
    expect(c.nombre).toBe('Villa Ejemplo');
    expect(c.tienda).toMatchObject({ id: 'r-mc-1', estado: 'pendiente' });
    expect(c.faltan.map((f) => f.clave)).toEqual(['en_revision', 'sin_productos']);
    expect(c.faltan.find((f) => f.clave === 'en_revision')?.quien).toBe('divoox');
    await m.DB.prepare("UPDATE restaurantes SET estado = 'aprobado' WHERE id = 'r-mc-1'").run();
    await m.DB.prepare(
      "INSERT INTO platos (id, restaurante_id, nombre_es, precio_centavos) VALUES ('p-mc-1', 'r-mc-1', 'Arepa', 300)",
    ).run();
    c = (await comercios())[0]!;
    expect(c.productos).toBe(1);
    expect(c.faltan.map((f) => f.clave)).toEqual(['sin_primer_pedido']);
  });

  it('el código de una persona no sirve para un comercio, y se dice en su casilla', async () => {
    const { m, registrarComercio } = await conGerente();
    const cliente = await m.cuenta('cliente', 'Cleo Cliente');
    const suyo = (await m.llamar('GET', '/datos/referidos/mio', undefined, cliente.token)).datos
      ?.codigo as string | undefined;
    const r = await registrarComercio({ invitacion: suyo ?? 'NOEXISTE99' });
    expect([404, 409]).toContain(r.estado);
    expect(r.datos.campo).toBe('invitacion');
  });

  it('el equipo de Divoox liga un comercio que ya existe; otro Gerente no lo ve', async () => {
    const { m, admin, codigo, comercios } = await conGerente();
    const viejo = await m.cuenta('restaurante', 'Rosa Repuestos');
    const r = await m.llamar(
      'POST',
      '/datos/admin/comercios-equipo',
      { usuarioId: viejo.id, codigo },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const lista = await comercios();
    expect(lista.map((x) => x.nombre)).toEqual(['Rosa Repuestos']);
    expect(lista[0]!.origen).toBe('equipo');
    const aud = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'comercio_equipo'",
    ).first<{ n: number }>();
    expect(Number(aud?.n)).toBe(1);
    // Otro Gerente, en otra zona, no lo ve.
    const otro = await m.cuenta('repartidor', 'Omar Otro');
    await m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, activa) VALUES ('VE-PRUEBA-MC', 'Zona MC', 'VE', 'USD', 8.6, -71.6, 1)",
    ).run();
    await m.llamar(
      'POST',
      '/datos/admin/gerentes-zona',
      { usuarioId: otro.id, zonaId: 'VE-PRUEBA-MC' },
      admin.token,
    );
    const suyo = await m.llamar('GET', '/datos/repartidor/mi-equipo', undefined, otro.token);
    expect(suyo.datos.equipo.comercios).toEqual([]);
    // Solo una cuenta de comercio se liga.
    const noEs = await m.llamar(
      'POST',
      '/datos/admin/comercios-equipo',
      { usuarioId: otro.id, codigo },
      admin.token,
    );
    expect(noEs.estado).toBe(409);
  });
});
