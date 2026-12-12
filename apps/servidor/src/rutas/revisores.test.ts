import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { CUENTAS_REVISOR } from './superadmin';

/** C-REVISORES: el botón del superadmin deja las tres cuentas del revisor listas de un clic. */
describe('cuentas del revisor de las tiendas (C-REVISORES)', () => {
  it('solo el superadmin; crea las tres cuentas y con la contraseña devuelta se entra', async () => {
    const m = mundo({ KYC_OBLIGATORIO: '1' });
    const cli = await m.cuenta('cliente');
    expect((await m.llamar('POST', '/datos/admin/revisores', {}, cli.token)).estado).toBe(403);
    const admin = await m.cuenta('admin');
    const r = await m.llamar('POST', '/datos/admin/revisores', {}, admin.token);
    expect(r.estado).toBe(200);
    expect(r.datos.cuentas.map((x: { correo: string }) => x.correo)).toEqual(
      CUENTAS_REVISOR.map((x) => x.correo),
    );
    for (const cuenta of r.datos.cuentas as { rol: string; correo: string; clave: string }[]) {
      expect(cuenta.clave).toMatch(/^[a-zA-Z0-9]{20}$/);
      const e = await m.llamar('POST', '/datos/cuentas/entrar', {
        correo: cuenta.correo,
        clave: cuenta.clave,
      });
      expect(e.estado).toBe(200);
      expect(e.datos.usuario.rol).toBe(cuenta.rol);
      expect(e.datos.usuario.nombre).toMatch(/Soporte/);
    }
  });

  it('C-REVISOR-SIN-TRATO-ESPECIAL: el repartidor revisor nace como cualquier registro (sin identidad aprobada, sin vehículo, sin comercio sembrado) y no se conecta sin verificarse', async () => {
    const m = mundo({ KYC_OBLIGATORIO: '1', SELFIE_CONTROL_SIEMPRE: '1' });
    const admin = await m.cuenta('admin');
    const r = await m.llamar('POST', '/datos/admin/revisores', {}, admin.token);
    const driver = r.datos.cuentas.find((x: { rol: string }) => x.rol === 'repartidor');
    const e = await m.llamar('POST', '/datos/cuentas/entrar', {
      correo: driver.correo,
      clave: driver.clave,
    });
    const con = await m.llamar(
      'POST',
      '/datos/repartidor/conectar',
      { conectado: true, lat: 25.77, lng: -80.19 },
      e.datos.token,
    );
    // La misma puerta que cualquier conductor nuevo: sin identidad verificada no se conecta.
    expect(con.estado).toBe(403);
    const de = (tabla: string, columna: string) =>
      m.DB.prepare(
        `SELECT 1 FROM ${tabla} WHERE ${columna} = (SELECT id FROM usuarios WHERE correo = ?)`,
      )
        .bind(driver.correo)
        .first();
    expect(await de('kyc', 'usuario_id')).toBeNull();
    expect(await de('repartidor_datos', 'usuario_id')).toBeNull();
    expect(
      await m.DB.prepare("SELECT codigo FROM repartidores WHERE codigo LIKE 'US-REV-%'").first(),
    ).toBeNull();
    expect(
      await m.DB.prepare('SELECT 1 FROM revisores WHERE correo = ?').bind(driver.correo).first(),
    ).toBeTruthy();
    // Las cuentas que crea el superadmin nacen con el correo confirmado (el buzón es del equipo).
    expect(
      await m.DB.prepare(
        'SELECT 1 FROM usuarios WHERE correo = ? AND correo_confirmado_en IS NOT NULL',
      )
        .bind(driver.correo)
        .first(),
    ).toBeTruthy();
    // Ningún comercio sembrado: el dueño lo crea por «Completar mi negocio», como todos.
    expect(
      await m.DB.prepare(
        "SELECT 1 FROM restaurantes r JOIN usuarios u ON u.id = r.dueno_id WHERE u.correo = 'revisor.restaurante@windoce.com'",
      ).first(),
    ).toBeNull();
    // Repetir conserva la contraseña entregada a Google.
    const r2 = await m.llamar('POST', '/datos/admin/revisores', {}, admin.token);
    expect(r2.estado).toBe(200);
    expect(r2.datos.cuentas[1].clave).toBeNull();
    expect(
      (
        await m.llamar('POST', '/datos/cuentas/entrar', {
          correo: driver.correo,
          clave: driver.clave,
        })
      ).estado,
    ).toBe(200);
    const n = await m.DB.prepare(
      "SELECT count(*) AS n FROM usuarios WHERE correo LIKE 'revisor.%@windoce.com'",
    ).first<{ n: number }>();
    expect(n?.n).toBe(3);
  });
  it('renueva solo la clave elegida, exige confirmación y revoca su sesión anterior', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    const r = await m.llamar('POST', '/datos/admin/revisores', {}, admin.token);
    const driver = r.datos.cuentas[1];
    const entrada = await m.llamar('POST', '/datos/cuentas/entrar', {
      correo: driver.correo,
      clave: driver.clave,
    });
    expect(
      (
        await m.llamar(
          'POST',
          '/datos/admin/revisores/repartidor/clave',
          { confirmar: true },
          entrada.datos.token,
        )
      ).estado,
    ).toBe(403);
    expect(
      (await m.llamar('POST', '/datos/admin/revisores/repartidor/clave', {}, admin.token)).estado,
    ).toBe(400);
    const nueva = await m.llamar(
      'POST',
      '/datos/admin/revisores/repartidor/clave',
      { confirmar: true },
      admin.token,
    );
    expect(nueva.estado).toBe(200);
    expect(nueva.res.headers.get('cache-control')).toBe('no-store');
    expect(
      (
        await m.llamar('POST', '/datos/cuentas/entrar', {
          correo: driver.correo,
          clave: driver.clave,
        })
      ).estado,
    ).toBe(401);
    expect(
      (
        await m.llamar('POST', '/datos/cuentas/entrar', {
          correo: driver.correo,
          clave: nueva.datos.clave,
        })
      ).estado,
    ).toBe(200);
    const session = await m.llamar(
      'POST',
      '/datos/repartidor/conectar',
      { conectado: true, lat: 25.77, lng: -80.19 },
      entrada.datos.token,
    );
    expect(session.estado).toBe(401);
    const cliente = r.datos.cuentas[0];
    expect(
      (
        await m.llamar('POST', '/datos/cuentas/entrar', {
          correo: cliente.correo,
          clave: cliente.clave,
        })
      ).estado,
    ).toBe(200);
  });

  it('dos creaciones concurrentes no cambian las claves del ganador', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    const rs = await Promise.all(
      [1, 2].map(() => m.llamar('POST', '/datos/admin/revisores', {}, admin.token)),
    );
    expect(rs.every((r) => [200, 409].includes(r.estado))).toBe(true);
    const ganador = rs.find((r) => r.estado === 200 && r.datos.cuentas[0].clave);
    expect(ganador).toBeTruthy();
    for (const c of ganador!.datos.cuentas) {
      expect(
        (await m.llamar('POST', '/datos/cuentas/entrar', { correo: c.correo, clave: c.clave }))
          .estado,
      ).toBe(200);
    }
  });

  it('un fallo al crear la tercera cuenta revierte las tres', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    await m.DB.exec(
      "CREATE TRIGGER fallo_revisor BEFORE INSERT ON usuarios WHEN NEW.correo = 'revisor.restaurante@windoce.com' BEGIN SELECT RAISE(ABORT, 'fallo controlado'); END",
    );
    expect((await m.llamar('POST', '/datos/admin/revisores', {}, admin.token)).estado).toBe(500);
    const n = await m.DB.prepare(
      "SELECT count(*) AS n FROM usuarios WHERE correo LIKE 'revisor.%@windoce.com'",
    ).first<{ n: number }>();
    expect(n?.n).toBe(0);
  });
  it('no toma control de una cuenta que no fue creada como revisor', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Soporte Divoox',
      correo: CUENTAS_REVISOR[0].correo,
      clave: 'Otra-clave-segura-1',
      rol: 'cliente',
    });
    expect((await m.llamar('POST', '/datos/admin/revisores', {}, admin.token)).estado).toBe(409);
    expect(
      (
        await m.llamar('POST', '/datos/cuentas/entrar', {
          correo: CUENTAS_REVISOR[0].correo,
          clave: 'Otra-clave-segura-1',
        })
      ).estado,
    ).toBe(200);
  });

  it('volver a tocar el botón confirma las cuentas de revisión viejas (sin confirmar), y solo esas', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    expect((await m.llamar('POST', '/datos/admin/revisores', {}, admin.token)).estado).toBe(200);
    // Como las que se crearon antes del candado del 27 oct 2026: sin el correo confirmado.
    await m.DB.prepare(
      "UPDATE usuarios SET correo_confirmado_en = NULL WHERE correo LIKE 'revisor.%@windoce.com'",
    ).run();
    const otra = await m.cuenta('cliente');
    await m.DB.prepare('UPDATE usuarios SET correo_confirmado_en = NULL WHERE id = ?')
      .bind(otra.id)
      .run();
    const r = await m.llamar('POST', '/datos/admin/revisores', {}, admin.token);
    expect(r.estado).toBe(200);
    // No se cambian las claves de las cuentas que ya existían.
    expect(r.datos.cuentas.every((x: { clave: string | null }) => x.clave === null)).toBe(true);
    const { results } = await m.DB.prepare(
      "SELECT correo_confirmado_en FROM usuarios WHERE correo LIKE 'revisor.%@windoce.com'",
    ).all<{ correo_confirmado_en: string | null }>();
    expect(results).toHaveLength(3);
    expect(results.every((x) => x.correo_confirmado_en)).toBe(true);
    const ajena = await m.DB.prepare('SELECT correo_confirmado_en FROM usuarios WHERE id = ?')
      .bind(otra.id)
      .first<{ correo_confirmado_en: string | null }>();
    expect(ajena!.correo_confirmado_en).toBeNull();
  });
});
