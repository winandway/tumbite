import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { abrirZonasDeConductores } from './zonasAutomaticas';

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

/**
 * El idioma con que NACE una ciudad sale de su país, venga de donde venga. Antes la que creaba el equipo
 * nacía en inglés (también en Venezuela) y la que se abría sola, en español (también en Estados Unidos).
 */
describe('C-ZONA-IDIOMA: una ciudad nace en el idioma de su país', () => {
  const nueva = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    nombre: 'Ciudad ' + id,
    pais: id.slice(0, 2),
    lat: 10.1,
    lng: -70.1,
    radioKm: 10,
    ...extra,
  });
  async function crear() {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const guardar = async (cuerpo: Record<string, unknown>) => {
      const r = await m.llamar('PUT', '/datos/admin/zonas', cuerpo, admin.token);
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      const f = await m.DB.prepare('SELECT idioma FROM zonas WHERE id = ?')
        .bind(cuerpo.id)
        .first<{ idioma: string }>();
      return f?.idioma;
    };
    return { m, admin, guardar };
  }

  it('la que crea el equipo: Estados Unidos en inglés; Venezuela, Perú, Colombia y Ecuador en español', async () => {
    const { guardar } = await crear();
    expect(await guardar(nueva('US-EJ-UNO'))).toBe('en');
    for (const id of ['VE-EJ-UNO', 'PE-EJ-UNO', 'CO-EJ-UNO', 'EC-EJ-UNO'])
      expect(await guardar(nueva(id)), id).toBe('es');
  });

  it('el idioma escrito a mano se respeta, y volver a guardarla sin decirlo no se lo cambia', async () => {
    const { guardar } = await crear();
    expect(await guardar(nueva('US-EJ-DOS', { idioma: 'es' }))).toBe('es');
    expect(await guardar(nueva('US-EJ-DOS'))).toBe('es');
    expect(await guardar(nueva('US-EJ-DOS', { idioma: 'en' }))).toBe('en');
  });

  it('volver a guardar una ciudad que ya existe no le borra el estado ni la apaga si el equipo no lo pide', async () => {
    const { m, guardar } = await crear();
    const fila = (id: string) =>
      m.DB.prepare('SELECT nombre, region, activa FROM zonas WHERE id = ?').bind(id).first();
    // Una de tres partes y una que se abrió sola (código corto, su estado solo está en la región).
    for (const id of ['US-EJ-TRES', 'US-EJEMPLO']) {
      await m.DB.prepare(
        "INSERT INTO zonas (id, nombre, pais, moneda, lat, lng, radio_km, activa, region, idioma) VALUES (?, 'Antes', 'US', 'USD', 42.4, -83.4, 12, 1, 'MI', 'en')",
      )
        .bind(id)
        .run();
      await guardar(nueva(id, { nombre: 'Después', region: '' }));
      expect(await fila(id), id).toEqual({ nombre: 'Después', region: 'MI', activa: 1 });
      // Lo que sí se escribe, se guarda.
      await guardar(nueva(id, { nombre: 'Después', region: 'oh', activa: false }));
      expect(await fila(id), id).toEqual({ nombre: 'Después', region: 'OH', activa: 0 });
    }
    // Una nueva sigue naciendo apagada.
    await guardar(nueva('US-EJ-NUEVA'));
    expect(await fila('US-EJ-NUEVA')).toMatchObject({ activa: 0, region: '' });
  });

  it('la que se abre sola: Estados Unidos en inglés, Venezuela en español', async () => {
    const { m } = await crear();
    for (const [pais, ciudad, lat, lng] of [
      ['US', 'Ejemplo Norte', 41.5, -81.7],
      ['VE', 'Ejemplo Sur', 9.15, -71.05],
    ] as const) {
      const rep = await m.cuenta('repartidor', 'Conductor ' + ciudad);
      await m.DB.prepare(
        "UPDATE usuarios SET lugar_pais = ?, lugar_ciudad = ?, lugar_estado = 'EJ', lugar_lat = ?, lugar_lng = ?, zona_id = NULL WHERE id = ?",
      )
        .bind(pais, ciudad, lat, lng, rep.id)
        .run();
    }
    await abrirZonasDeConductores(m.DB);
    const { results } = await m.DB.prepare(
      "SELECT pais, idioma FROM zonas WHERE nombre LIKE 'Ejemplo %' ORDER BY pais",
    ).all();
    expect(results).toEqual([
      { pais: 'US', idioma: 'en' },
      { pais: 'VE', idioma: 'es' },
    ]);
  });
});
