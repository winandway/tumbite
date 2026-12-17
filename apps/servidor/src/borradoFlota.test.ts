import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-PRIVACIDAD-FLEET-PARTNER (17 dic 2026, auditor de tiendas) — todos los países. La política de
 * privacidad dice qué ve el Fleet Partner de los conductores de su flota y qué pasa con ese vínculo
 * cuando la cuenta se borra. Esta prueba comprueba que lo que dice es lo que el servidor hace:
 *  - el conductor que borra su cuenta sale de la flota (su fila de `flota_socio` desaparece) y el
 *    resto de la flota sigue igual;
 *  - el Fleet Partner que borra su cuenta deja su flota sin cuenta (`usuario_id` vacío): el código y
 *    su gente siguen, y su cuenta ya no entra a «Mi flota»;
 *  - lo que queda es el historial por número interno (altas y cortes), sin nombre.
 */
const CIUDAD = 'VE-ZZ-BORRA-FLOTA';

async function escenario() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' });
  const admin = await m.cuenta('admin', 'Equipo Divoox');
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, 'Ciudad Borra Ejemplo', 'VE', 'USD', 'America/Caracas', 8.6, -71.6, 30, 1)`,
  )
    .bind(CIUDAD)
    .run();
  const r = await m.llamar(
    'POST',
    '/datos/admin/socios-flota',
    { nombre: 'Luis Villamizar', zonaId: CIUDAD },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const socio = r.datos.socio as { id: string; codigo: string };
  const conductor = async (nombre: string) => {
    const c = await m.cuenta('repartidor', nombre);
    await m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)
       ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
    )
      .bind(c.id, CIUDAD)
      .run();
    const a = await m.llamar(
      'POST',
      `/datos/admin/socios-flota/${socio.id}/conductores`,
      { usuarioId: c.id },
      admin.token,
    );
    expect(a.estado, JSON.stringify(a.datos)).toBe(201);
    return c;
  };
  return { m, admin, socio, conductor };
}

describe('C-PRIVACIDAD-FLEET-PARTNER: borrar la cuenta y la flota', () => {
  it('el conductor que borra su cuenta sale de la flota; sus compañeros siguen', async () => {
    const e = await escenario();
    const a = await e.conductor('Carlos Carro');
    const b = await e.conductor('Pedro Pick');
    expect((await e.m.llamar('DELETE', '/datos/cuentas/yo', undefined, a.token)).estado).toBe(200);
    const enFlota = async (id: string) =>
      e.m.DB.prepare('SELECT socio_id FROM flota_socio WHERE usuario_id = ?')
        .bind(id)
        .first<{ socio_id: string }>();
    expect(await enFlota(a.id)).toBeNull();
    expect((await enFlota(b.id))?.socio_id).toBe(e.socio.id);
  });

  it('el Fleet Partner que borra su cuenta deja la flota sin cuenta; el código y su gente siguen', async () => {
    const e = await escenario();
    const a = await e.conductor('Carlos Carro');
    const luis = await e.m.cuenta('repartidor', 'Luis Villamizar');
    const fila = await e.m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(luis.id)
      .first<{ correo: string }>();
    const unir = await e.m.llamar(
      'PUT',
      `/datos/admin/socios-flota/${e.socio.id}`,
      { cuenta: fila?.correo },
      e.admin.token,
    );
    expect(unir.estado, JSON.stringify(unir.datos)).toBe(200);
    const antes = await e.m.DB.prepare('SELECT usuario_id FROM socios_flota WHERE id = ?')
      .bind(e.socio.id)
      .first<{ usuario_id: string | null }>();
    expect(antes?.usuario_id).toBe(luis.id);

    expect((await e.m.llamar('DELETE', '/datos/cuentas/yo', undefined, luis.token)).estado).toBe(
      200,
    );
    const despues = await e.m.DB.prepare(
      'SELECT usuario_id, codigo, activo FROM socios_flota WHERE id = ?',
    )
      .bind(e.socio.id)
      .first<{ usuario_id: string | null; codigo: string; activo: number }>();
    expect(despues?.usuario_id).toBeNull();
    expect(despues?.codigo).toBe(e.socio.codigo);
    const suyo = await e.m.DB.prepare('SELECT socio_id FROM flota_socio WHERE usuario_id = ?')
      .bind(a.id)
      .first<{ socio_id: string }>();
    expect(suyo?.socio_id).toBe(e.socio.id);
  });

  it('el historial de altas queda por número interno, sin nombre', async () => {
    const e = await escenario();
    const a = await e.conductor('Carlos Carro');
    await e.m.llamar('DELETE', '/datos/cuentas/yo', undefined, a.token);
    const alta = await e.m.DB.prepare('SELECT * FROM flota_altas WHERE usuario_id = ?')
      .bind(a.id)
      .first<Record<string, unknown>>();
    expect(alta).not.toBeNull();
    expect(JSON.stringify(alta)).not.toContain('Carlos');
  });
});
