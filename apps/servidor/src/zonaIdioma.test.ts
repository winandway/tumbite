import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-ZONA-IDIOMA (26 dic 2026, pedido de Gerencia al abrir Novi) — todos los países.
 *
 * El idioma principal de una ciudad se ve y se cambia desde la tarjeta de Zonas, sin tener que volver a
 * escribir la ciudad entera. Antes el servidor lo guardaba pero la tarjeta no tenía dónde elegirlo.
 */
const ZONA = 'US-EJ-EJEMPLO';

async function preparar() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, activa, idioma) VALUES (?, 'Ciudad de ejemplo', 'US', 'USD', 42.4, -83.4, 1, 'es')",
  )
    .bind(ZONA)
    .run();
  const idiomaEnLista = async () => {
    const r = await m.llamar('GET', '/datos/admin/zonas', undefined, admin.token);
    return (r.datos.zonas as { id: string; idioma?: string }[]).find((z) => z.id === ZONA)?.idioma;
  };
  return { m, admin, idiomaEnLista };
}

describe('C-ZONA-IDIOMA: el idioma de la ciudad se cambia desde su tarjeta', () => {
  it('la lista de zonas trae el idioma, y cambiarlo no toca nada más de la ciudad', async () => {
    const { m, admin, idiomaEnLista } = await preparar();
    expect(await idiomaEnLista()).toBe('es');
    const r = await m.llamar('PATCH', `/datos/admin/zonas/${ZONA}`, { idioma: 'en' }, admin.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await idiomaEnLista()).toBe('en');
    const f = await m.DB.prepare('SELECT nombre, activa, moneda, idioma FROM zonas WHERE id = ?')
      .bind(ZONA)
      .first();
    expect(f).toEqual({ nombre: 'Ciudad de ejemplo', activa: 1, moneda: 'USD', idioma: 'en' });
  });

  it('otro cambio de la tarjeta (apagarla) no le cambia el idioma', async () => {
    const { m, admin, idiomaEnLista } = await preparar();
    await m.llamar('PATCH', `/datos/admin/zonas/${ZONA}`, { idioma: 'en' }, admin.token);
    await m.llamar('PATCH', `/datos/admin/zonas/${ZONA}`, { activa: false }, admin.token);
    expect(await idiomaEnLista()).toBe('en');
  });

  it('un idioma que no atendemos no se guarda', async () => {
    const { m, admin, idiomaEnLista } = await preparar();
    const r = await m.llamar('PATCH', `/datos/admin/zonas/${ZONA}`, { idioma: 'fr' }, admin.token);
    expect(r.estado).toBe(400);
    expect(await idiomaEnLista()).toBe('es');
  });

  it('solo el equipo lo cambia', async () => {
    const { m, idiomaEnLista } = await preparar();
    const cliente = await m.cuenta('cliente', 'Persona de Ejemplo');
    const r = await m.llamar(
      'PATCH',
      `/datos/admin/zonas/${ZONA}`,
      { idioma: 'en' },
      cliente.token,
    );
    expect(r.estado).toBe(403);
    expect(await idiomaEnLista()).toBe('es');
  });
});
