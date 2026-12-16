import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../app';
import { crearBasePruebas } from '../pruebas/d1';

let DB: D1Database;
const SEMILLA = 'semilla-de-prueba-larga-123456';
const env = () => ({ DB, ADMIN_CORREOS: 'jefe@tumbite.com', ADMIN_SEMILLA: SEMILLA });

async function llamar(
  ruta: string,
  cuerpo?: unknown,
  token?: string,
  ip = `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'cf-connecting-ip': ip,
  };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await app.request(
    ruta,
    {
      method: cuerpo === undefined ? 'GET' : 'POST',
      headers,
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    },
    env(),
  );
  return { res, datos: (await res.json()) as Record<string, any> };
}

const nueva = {
  nombre: 'Ana Cliente',
  correo: 'Ana@Correo.com',
  clave: 'clave-segura-1',
  rol: 'cliente',
};

describe('cuentas', () => {
  beforeEach(() => {
    DB = crearBasePruebas();
  });

  it('registra, entra, dice quién soy y sale de verdad', async () => {
    const r = await llamar('/datos/cuentas/registro', nueva);
    expect(r.res.status).toBe(201);
    expect(r.datos.usuario.correo).toBe('ana@correo.com');
    expect(r.res.headers.get('set-cookie')).toContain('HttpOnly');

    const e = await llamar('/datos/cuentas/entrar', {
      correo: 'ana@correo.com',
      clave: 'clave-segura-1',
    });
    expect(e.res.status).toBe(200);
    const token = e.datos.token as string;

    const yo = await llamar('/datos/cuentas/yo', undefined, token);
    expect(yo.datos.usuario.nombre).toBe('Ana Cliente');

    await llamar('/datos/cuentas/salir', {}, token);
    const despues = await llamar('/datos/cuentas/yo', undefined, token);
    expect(despues.res.status).toBe(401);
  });

  it('C-REPARTIDOR-UN-TELEFONO: el repartidor que entra en otro teléfono cierra el anterior; el cliente no', async () => {
    const entrar = async (correo: string) =>
      (await llamar('/datos/cuentas/entrar', { correo, clave: 'clave-segura-1' })).datos
        .token as string;
    await llamar('/datos/cuentas/registro', {
      ...nueva,
      correo: 'rep@correo.com',
      rol: 'repartidor',
    });
    const tel1 = await entrar('rep@correo.com');
    const tel2 = await entrar('rep@correo.com');
    const viejo = await llamar('/datos/cuentas/yo', undefined, tel1);
    expect(viejo.res.status).toBe(401);
    // C-SESION-OTRO-TELEFONO (16 dic 2026): el teléfono viejo sabe POR QUÉ quedó fuera (antes solo
    // veía «Entrar», sin explicación), y la sesión que salió sola no lleva ese motivo.
    expect(viejo.datos).toMatchObject({ codigo: 'sesion_terminada', motivo: 'otro_telefono' });
    expect((await llamar('/datos/cuentas/yo', undefined, tel2)).res.status).toBe(200);
    await llamar('/datos/cuentas/salir', {}, tel2);
    const salio = await llamar('/datos/cuentas/yo', undefined, tel2);
    expect(salio.res.status).toBe(401);
    expect(salio.datos.motivo).toBeUndefined();
    await llamar('/datos/cuentas/registro', nueva);
    const c1 = await entrar('ana@correo.com');
    const c2 = await entrar('ana@correo.com');
    expect((await llamar('/datos/cuentas/yo', undefined, c1)).res.status).toBe(200);
    expect((await llamar('/datos/cuentas/yo', undefined, c2)).res.status).toBe(200);
  });

  it('no guarda la contraseña en claro', async () => {
    await llamar('/datos/cuentas/registro', nueva);
    const fila = await DB.prepare('SELECT clave_hash FROM usuarios').first<{
      clave_hash: string;
    }>();
    expect(fila?.clave_hash).toMatch(/^pbkdf2\$/);
    expect(fila?.clave_hash).not.toContain('clave-segura-1');
  });

  // C-MENSAJES-ACCESO (24 nov 2026, decisión de Richard): cada caso con su mensaje y su código.
  it('rechaza la contraseña mala y el correo sin cuenta, cada uno con su mensaje', async () => {
    await llamar('/datos/cuentas/registro', nueva);
    const mala = await llamar('/datos/cuentas/entrar', {
      correo: 'ana@correo.com',
      clave: 'otra-clave',
    });
    const noExiste = await llamar('/datos/cuentas/entrar', {
      correo: 'nadie@correo.com',
      clave: 'otra-clave',
    });
    expect(mala.res.status).toBe(401);
    expect(noExiste.res.status).toBe(401);
    expect(mala.datos.codigo).toBe('clave_incorrecta');
    expect(noExiste.datos.codigo).toBe('correo_sin_cuenta');
    expect(mala.datos.error).not.toBe(noExiste.datos.error);
  });

  it('no deja registrar el mismo correo dos veces', async () => {
    await llamar('/datos/cuentas/registro', nueva);
    const otra = await llamar('/datos/cuentas/registro', { ...nueva, correo: 'ANA@correo.com' });
    expect(otra.res.status).toBe(409);
    expect(otra.datos.campo).toBe('correo');
  });

  it('valida los datos con mensajes claros', async () => {
    const corta = await llamar('/datos/cuentas/registro', { ...nueva, clave: '123' });
    expect(corta.res.status).toBe(400);
    expect(corta.datos.campo).toBe('clave');
    const admin = await llamar('/datos/cuentas/registro', { ...nueva, rol: 'admin' });
    expect(admin.res.status).toBe(400);
  });

  it('las cuentas de @windoce.com deben llamarse «Soporte»', async () => {
    const sin = await llamar('/datos/cuentas/registro', {
      ...nueva,
      correo: 'jose@windoce.com',
      nombre: 'José Pérez',
    });
    expect(sin.res.status).toBe(400);
    expect(sin.datos.campo).toBe('nombre');
    const con = await llamar('/datos/cuentas/registro', {
      ...nueva,
      correo: 'jose@windoce.com',
      nombre: 'José Pérez (Soporte)',
    });
    expect(con.res.status).toBe(201);
  });

  it('registrarse con un correo de la lista NO da poderes de administrador', async () => {
    const r = await llamar('/datos/cuentas/registro', {
      ...nueva,
      correo: 'jefe@tumbite.com',
      nombre: 'Soporte Divoox',
    });
    expect(r.datos.usuario.rol).toBe('cliente');
  });

  it('volverse admin exige sesión, correo en la lista y la semilla correcta', async () => {
    const jefe = await llamar('/datos/cuentas/registro', {
      ...nueva,
      correo: 'jefe@tumbite.com',
      nombre: 'Soporte Divoox',
    });
    const mala = await llamar('/datos/cuentas/hacer-admin', { semilla: 'otra' }, jefe.datos.token);
    expect(mala.res.status).toBe(403);
    const intruso = await llamar('/datos/cuentas/registro', {
      ...nueva,
      correo: 'intruso@correo.com',
    });
    const conSemilla = await llamar(
      '/datos/cuentas/hacer-admin',
      { semilla: SEMILLA },
      intruso.datos.token,
    );
    expect(conSemilla.res.status).toBe(403);
    const ok = await llamar('/datos/cuentas/hacer-admin', { semilla: SEMILLA }, jefe.datos.token);
    expect(ok.res.status).toBe(200);
    const yo = await llamar('/datos/cuentas/yo', undefined, jefe.datos.token);
    expect(yo.datos.usuario.rol).toBe('admin');
  });

  it('frena a quien prueba contraseñas a lo bruto', async () => {
    let ultimo = 0;
    for (let i = 0; i < 12; i++) {
      const r = await llamar(
        '/datos/cuentas/entrar',
        { correo: 'x@correo.com', clave: 'nada' },
        undefined,
        '203.0.113.50',
      );
      ultimo = r.res.status;
    }
    expect(ultimo).toBe(429);
  });

  it('borrar la cuenta quita los datos personales y cierra la sesión', async () => {
    const r = await llamar('/datos/cuentas/registro', nueva);
    const token = r.datos.token as string;
    const res = await app.request(
      '/datos/cuentas/yo',
      { method: 'DELETE', headers: { authorization: `Bearer ${token}` } },
      env(),
    );
    expect(res.status).toBe(200);
    expect((await llamar('/datos/cuentas/yo', undefined, token)).res.status).toBe(401);
    const fila = await DB.prepare('SELECT correo, nombre, activo FROM usuarios').first<{
      correo: string;
      nombre: string;
      activo: number;
    }>();
    expect(fila?.correo).not.toContain('correo.com');
    expect(fila?.activo).toBe(0);
    // El correo queda libre para volver a registrarse.
    expect((await llamar('/datos/cuentas/registro', nueva)).res.status).toBe(201);
  });

  it('borrar la cuenta también limpia direcciones, comentarios, avisos y la lista de espera', async () => {
    const r = await llamar('/datos/cuentas/registro', nueva);
    const token = r.datos.token as string;
    const id = r.datos.usuario.id as string;
    // Un pedido entregado, su calificación, un teléfono con avisos y la anotación en la lista.
    await DB.prepare(
      "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES ('d1', 'dueno@ejemplo.com', 'Dueño', 'restaurante', 'x')",
    ).run();
    await DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre) VALUES ('r1', 'd1', 'Restaurante')",
    ).run();
    await DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio,
        cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia,
        plan, direccion, notas, lat, lng)
       VALUES ('p1', ?, 'r1', 'entregado', '[]', 1000, 299, 99, 0, 200, 1598, 75, 925, 499, 0, 174,
        'inicial', 'Calle Privada 123', 'Tocar el timbre', 25.77, -80.19)`,
    )
      .bind(id)
      .run();
    await DB.prepare(
      "INSERT INTO calificaciones (pedido_id, estrellas_restaurante, comentario) VALUES ('p1', 5, 'Me llamo Ana y vivo aquí')",
    ).run();
    await DB.prepare("INSERT INTO dispositivos (token, usuario_id) VALUES ('tok-1', ?)")
      .bind(id)
      .run();
    await DB.prepare(
      "INSERT INTO lista_espera (id, tipo, nombre, correo) VALUES ('l1', 'comensal', 'Ana', 'ana@correo.com')",
    ).run();

    const res = await app.request(
      '/datos/cuentas/yo',
      { method: 'DELETE', headers: { authorization: `Bearer ${token}` } },
      env(),
    );
    expect(res.status).toBe(200);
    const pedido = await DB.prepare('SELECT direccion, notas, lat, lng, total FROM pedidos').first<
      Record<string, unknown>
    >();
    expect(pedido?.direccion).not.toContain('Privada');
    expect(pedido?.notas).toBe('');
    expect(pedido?.lat).toBeNull();
    // El importe se guarda: lo exigen los impuestos y la contabilidad.
    expect(pedido?.total).toBe(1598);
    const cal = await DB.prepare(
      'SELECT comentario, estrellas_restaurante FROM calificaciones',
    ).first<Record<string, unknown>>();
    expect(cal?.comentario).toBe('');
    expect(cal?.estrellas_restaurante).toBe(5);
    expect(await DB.prepare('SELECT 1 FROM dispositivos').first()).toBeNull();
    expect(await DB.prepare('SELECT 1 FROM lista_espera').first()).toBeNull();
  });

  it('sin sesión, quién soy responde 401', async () => {
    const r = await llamar('/datos/cuentas/yo');
    expect(r.res.status).toBe(401);
  });
});

describe('configuración de la cuenta', () => {
  it('edita el perfil, cambia la clave sabiendo la actual y cambia el correo con la clave', async () => {
    const { mundo } = await import('../pruebas/ayuda');
    const m = mundo({ YAD_TOKEN: 'x'.repeat(40) });
    const { usarTransporteCorreo } = await import('../correo');
    const enviados: { to: { address: string }[] }[] = [];
    usarTransporteCorreo(async (_u, init) => {
      enviados.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ success: true, rebotados: [] }));
    });
    const u = await m.cuenta('cliente', 'Rosa Prueba');
    const perfil = await m.llamar('GET', '/datos/cuentas/perfil', undefined, u.token);
    expect(perfil.datos.perfil.nombre).toBe('Rosa Prueba');

    const ed = await m.llamar(
      'PATCH',
      '/datos/cuentas/yo',
      { nombre: 'Rosa María', telefono: '3055550100', fechaNacimiento: '1990-05-20', idioma: 'en' },
      u.token,
    );
    expect(ed.datos.usuario.nombre).toBe('Rosa María');
    expect(
      (await m.llamar('GET', '/datos/cuentas/perfil', undefined, u.token)).datos.perfil
        .fechaNacimiento,
    ).toBe('1990-05-20');

    expect(
      (
        await m.llamar(
          'POST',
          '/datos/cuentas/clave',
          { actual: 'mala', nueva: 'nueva-clave-99' },
          u.token,
        )
      ).estado,
      // C-SESION-TERMINADA: 403, no 401 (la sesión es buena; un 401 hace que la app salga).
    ).toBe(403);
    expect(
      (
        await m.llamar(
          'POST',
          '/datos/cuentas/clave',
          { actual: 'clave-segura-1', nueva: 'nueva-clave-99' },
          u.token,
        )
      ).estado,
    ).toBe(200);
    // La sesión actual sigue viva.
    expect((await m.llamar('GET', '/datos/cuentas/yo', undefined, u.token)).estado).toBe(200);

    const antes = enviados.length;
    const correo = await m.llamar(
      'POST',
      '/datos/cuentas/correo',
      { correo: 'rosa.nueva@ejemplo.com', clave: 'nueva-clave-99' },
      u.token,
    );
    expect(correo.datos.usuario.correo).toBe('rosa.nueva@ejemplo.com');
    expect(enviados.length).toBe(antes + 1);
    expect(enviados.at(-1)?.to[0]?.address).toBe('rosa.nueva@ejemplo.com');
    expect(
      (await m.llamar('GET', '/datos/cuentas/perfil', undefined, u.token)).datos.perfil
        .correoConfirmado,
    ).toBe(false);
    usarTransporteCorreo(null);
  });
});
