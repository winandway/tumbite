import { describe, expect, it } from 'vitest';
import type { LugarCuenta } from '@tumbite/compartido';
import { EL_VIGIA, abrirComida, escenarioVe } from './pruebas/comidaVe';
import { CLAVE_REPARACION_CIUDAD, repararCiudades } from './reparacionCiudad';
import type { Env } from './env';

/**
 * C-SIN-CIUDAD-NO-EXISTE (29 nov 2026, orden de Richard por Gerencia) — todos los países. En
 * producción había 18 clientes, 7 conductores y 6 negocios «Sin ciudad». Comprobado en ROJO:
 * (a) sin la reparación, la cliente de El Vigía con su lugar y el restaurante con la ciudad en su otra
 * cuenta del mismo celular seguían sin zona; (b) sin guardar la zona del cliente en el registro y en
 * `PUT /cuentas/lugar`, la cuenta nueva volvía a nacer «Sin ciudad»; (c) sin `falta`, la app y la web
 * no sabían a quién no dejar pasar.
 */
const EL_VIGIA_LUGAR: LugarCuenta = {
  pais: 'VE',
  estado: 'L',
  municipio: 'Alberto Adriani',
  ciudad: 'El Vigía',
  lugarId: 'gn:3830307',
  lat: 8.6219,
  lng: -71.6506,
};

type E = Awaited<ReturnType<typeof escenarioVe>>;

async function registrar(e: E, rol: 'cliente' | 'repartidor' | 'restaurante', lugar?: unknown) {
  const r = await e.m.llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Persona Real',
    correo: `${rol}-${Math.random().toString(36).slice(2)}@ejemplo.com`,
    clave: 'clave-segura-1',
    rol,
    idioma: 'es',
    ...(lugar === undefined ? {} : { lugar }),
  });
  expect(r.estado).toBe(201);
  return { id: r.datos.usuario.id as string, token: r.datos.token as string };
}

const zonaDe = async (e: E, id: string) =>
  (
    await e.m.DB.prepare('SELECT zona_id FROM usuarios WHERE id = ?')
      .bind(id)
      .first<{ zona_id: string | null }>()
  )?.zona_id ?? null;

const reparar = (e: E) =>
  repararCiudades({} as Env, e.m.DB as unknown as D1Database, { produccion: false });

describe('C-SIN-CIUDAD-NO-EXISTE · las cuentas nuevas nacen con su ciudad', () => {
  it('el cliente con su lugar dentro de una zona abierta nace con esa zona (registro y cambio de lugar)', async () => {
    const e = await escenarioVe();
    expect((await abrirComida(e)).estado).toBe(201);
    const c = await registrar(e, 'cliente', EL_VIGIA_LUGAR);
    expect(await zonaDe(e, c.id)).toBe(EL_VIGIA.id);
    const sin = await registrar(e, 'cliente');
    expect(await zonaDe(e, sin.id)).toBeNull();
    const put = await e.m.llamar(
      'PUT',
      '/datos/cuentas/lugar',
      { lugar: EL_VIGIA_LUGAR },
      sin.token,
    );
    expect(put.estado).toBe(200);
    expect(put.datos.falta).toBe(false);
    expect(await zonaDe(e, sin.id)).toBe(EL_VIGIA.id);
  });

  it('«falta» dice a quién no dejar pasar: sin zona ni lugar sí; con su ciudad, no', async () => {
    const e = await escenarioVe();
    expect((await abrirComida(e)).estado).toBe(201);
    for (const rol of ['cliente', 'repartidor', 'restaurante'] as const) {
      const sin = await registrar(e, rol);
      const l = await e.m.llamar('GET', '/datos/cuentas/lugar', undefined, sin.token);
      expect(l.datos.falta, rol).toBe(true);
      const con = await registrar(e, rol, EL_VIGIA_LUGAR);
      const l2 = await e.m.llamar('GET', '/datos/cuentas/lugar', undefined, con.token);
      expect(l2.datos.falta, rol).toBe(false);
    }
    // Con zona (el equipo se la puso) y sin lugar tampoco falta: ya tiene ciudad.
    const z = await registrar(e, 'cliente');
    await e.m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?')
      .bind(EL_VIGIA.id, z.id)
      .run();
    const l3 = await e.m.llamar('GET', '/datos/cuentas/lugar', undefined, z.token);
    expect(l3.datos.falta).toBe(false);
  });

  it('el dueño de un negocio que ya tiene su ciudad (la del local) no queda trabado en la puerta', async () => {
    const e = await escenarioVe();
    expect((await abrirComida(e)).estado).toBe(201);
    const d = await registrar(e, 'restaurante');
    await e.m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, estado, zona_id) VALUES ('r-con-ciudad', ?, 'Negocio Ejemplo', 'aprobado', ?)",
    )
      .bind(d.id, EL_VIGIA.id)
      .run();
    const l = await e.m.llamar('GET', '/datos/cuentas/lugar', undefined, d.token);
    expect(l.datos.falta).toBe(false);
  });

  it('candado: «Registrar mi restaurante» sin ciudad del negocio ni del dueño no crea nada', async () => {
    const e = await escenarioVe();
    const p = await registrar(e, 'cliente');
    const r = await e.m.llamar(
      'POST',
      '/datos/cuentas/mis-restaurantes',
      { nombre: 'Negocio Sin Ciudad', aceptaTerminos: true },
      p.token,
    );
    expect(r.estado).toBe(422);
    const n = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM usuarios WHERE rol = 'restaurante' AND nombre = 'Negocio Sin Ciudad'",
    ).first<{ n: number }>();
    expect(n?.n).toBe(0);
  });
});

describe('C-SIN-CIUDAD-NO-EXISTE · la reparación de una vez', () => {
  it('le da su ciudad a quien ya la tenía en algún lado y deja la marca', async () => {
    const e = await escenarioVe();
    expect((await abrirComida(e)).estado).toBe(201);
    // a) Cliente con su lugar y sin zona (como Franceris antes de esta versión).
    const cliente = await registrar(e, 'cliente', EL_VIGIA_LUGAR);
    await e.m.DB.prepare('UPDATE usuarios SET zona_id = NULL, lugar_espera = NULL WHERE id = ?')
      .bind(cliente.id)
      .run();
    // d) Restaurante sin ciudad cuyo conductor (mismo celular) sí la tiene.
    const conductor = await registrar(e, 'repartidor', EL_VIGIA_LUGAR);
    const resto = await registrar(e, 'restaurante');
    await e.m.DB.batch([
      e.m.DB.prepare("UPDATE usuarios SET telefono_canonico = '584121817669' WHERE id = ?").bind(
        conductor.id,
      ),
      e.m.DB.prepare("UPDATE usuarios SET telefono_canonico = '584121817669' WHERE id = ?").bind(
        resto.id,
      ),
    ]);
    // b) Restaurante con su local dentro de El Vigía.
    const local = await registrar(e, 'restaurante');
    await e.m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, lat, lng) VALUES ('r-local', ?, 'Local', 8.6225, -71.651)",
    )
      .bind(local.id)
      .run();
    // e) Nadie sabe su ciudad: queda igual (se la pide la app al entrar).
    const nadie = await registrar(e, 'cliente');
    expect(await zonaDe(e, cliente.id)).toBeNull();
    expect(await zonaDe(e, resto.id)).toBeNull();

    const r = await reparar(e);
    expect(r).toMatchObject({ terminada: true });
    expect(await zonaDe(e, cliente.id)).toBe(EL_VIGIA.id);
    expect(await zonaDe(e, resto.id)).toBe(EL_VIGIA.id);
    expect(await zonaDe(e, local.id)).toBe(EL_VIGIA.id);
    expect(await zonaDe(e, nadie.id)).toBeNull();
    const lugarResto = await e.m.DB.prepare('SELECT lugar_ciudad FROM usuarios WHERE id = ?')
      .bind(resto.id)
      .first<{ lugar_ciudad: string }>();
    expect(lugarResto?.lugar_ciudad).toBe('El Vigía');
    const aud = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'cuenta.ciudad_reparada'",
    ).first<{ n: number }>();
    expect(aud?.n).toBe(3);
    // Una sola vez: con la marca, la segunda vuelta no hace nada.
    expect(await reparar(e)).toBeNull();
    const marca = await e.m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_REPARACION_CIUDAD)
      .first<{ valor: string }>();
    expect(JSON.parse(String(marca?.valor)).terminada).toBe(true);
  });

  it('el negocio de la cuenta única toma la ciudad de su dueño', async () => {
    const e = await escenarioVe();
    expect((await abrirComida(e)).estado).toBe(201);
    const dueno = await registrar(e, 'cliente', EL_VIGIA_LUGAR);
    const n = await e.m.llamar(
      'POST',
      '/datos/cuentas/mis-restaurantes',
      { nombre: 'Villa de Prueba', aceptaTerminos: true },
      dueno.token,
    );
    expect(n.estado).toBe(201);
    const id = n.datos.negocioId as string;
    // Como Villa Recarga: el negocio quedó sin zona ni lugar.
    await e.m.DB.prepare(
      'UPDATE usuarios SET zona_id = NULL, lugar_id = NULL, lugar_ciudad = NULL, lugar_espera = NULL WHERE id = ?',
    )
      .bind(id)
      .run();
    await reparar(e);
    expect(await zonaDe(e, id)).toBe(EL_VIGIA.id);
  });
  it('0.2c (v2): el cliente sin lugar toma la ciudad de su dirección guardada o de su último pedido', async () => {
    const e = await escenarioVe();
    expect((await abrirComida(e)).estado).toBe(201);
    // La versión 1 ya terminó en producción el 30 nov: la 2 corre igual.
    await e.m.DB.prepare(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('reparacion:ciudad:v1', '{\"terminada\":true}')",
    ).run();
    const conDireccion = await registrar(e, 'cliente');
    await e.m.DB.prepare(
      "INSERT INTO direcciones_cliente (id, usuario_id, direccion, lat, lng) VALUES ('d-1', ?, 'Calle 1, El Vigía', 8.6219, -71.6506)",
    )
      .bind(conDireccion.id)
      .run();
    const conPedido = await registrar(e, 'cliente');
    await e.m.DB.prepare(
      "INSERT INTO direcciones_cliente (id, usuario_id, direccion) VALUES ('d-2', ?, 'Sin punto')",
    )
      .bind(conPedido.id)
      .run();
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT OR IGNORE INTO restaurantes (id, dueno_id, nombre, lat, lng) VALUES ('r-ped', ?, 'Local', 8.6225, -71.651)",
      ).bind(conPedido.id),
      e.m.DB.prepare(
        `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio,
           cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia,
           plan, direccion, lat, lng)
         VALUES ('p-1', ?, 'r-ped', 'entregado', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'basico', 'Calle 2', 8.6219, -71.6506)`,
      ).bind(conPedido.id),
    ]);
    const nadie = await registrar(e, 'cliente');
    expect(await zonaDe(e, conDireccion.id)).toBeNull();
    const r = await reparar(e);
    expect(r).toMatchObject({ terminada: true });
    expect(await zonaDe(e, conDireccion.id)).toBe(EL_VIGIA.id);
    expect(await zonaDe(e, conPedido.id)).toBe(EL_VIGIA.id);
    expect(await zonaDe(e, nadie.id)).toBeNull();
    expect(CLAVE_REPARACION_CIUDAD).toBe('reparacion:ciudad:v2');
  });
});
