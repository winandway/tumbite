import { afterEach, describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { crearAlmacenPruebas } from './pruebas/r2';
import { type LlamadaIa, usarModeloVerificacion } from './verificacionIa';

/**
 * C-INGLES-SOLO (14 dic 2026, Richard por Gerencia: «un restaurante de Venezuela no va a escribir en
 * inglés») — todos los países. Un plato se guarda solo con nombre, precio y foto en español, y el
 * servidor pone el inglés después, sin pisar lo que el dueño escribió y sin nombrar al proveedor.
 */
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 4, 0, 0, 0,
]);

const traductor: LlamadaIa = async (_env, p) => {
  const platos = (JSON.parse(p.texto) as { id: string; nombre: string; categoria: string }[]).map(
    (x) => ({
      id: x.id,
      nombre: x.nombre === 'Pizza' ? 'Pizza' : `EN ${x.nombre}`,
      descripcion: '',
      categoria: x.categoria ? `EN ${x.categoria}` : '',
    }),
  );
  return { texto: JSON.stringify({ platos }), entrada: 300, salida: 120 };
};

async function preparar(llave = true) {
  const r2 = crearAlmacenPruebas();
  const m = mundo({
    BUCKET: r2.bucket,
    ...(llave ? { DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000' } : {}),
  });
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km) VALUES ('VE-ZZ-INGLES', 'Ciudad Ejemplo', 'VE', 'USD', 'America/Caracas', 8.3, -62.7, 30)",
  ).run();
  const dueno = await m.cuenta('restaurante', 'Dueño Ejemplo');
  const rid = 'rest-ingles';
  await m.DB.prepare(
    "INSERT INTO restaurantes (id, dueno_id, nombre, zona_id, tipo_comercio) VALUES (?, ?, 'Restaurante Ejemplo', 'VE-ZZ-INGLES', 'restaurante')",
  )
    .bind(rid, dueno.id)
    .run();
  await r2.bucket.put(`fotos/${rid}/pizza.webp`, WEBP);
  return { m, rid, dueno };
}

afterEach(() => usarModeloVerificacion(null));

describe('C-INGLES-SOLO: el dueño escribe solo en su idioma', () => {
  it('guarda con nombre, precio y foto en español, y el inglés llega solo', async () => {
    usarModeloVerificacion(traductor);
    const { m, rid, dueno } = await preparar();
    const r = await m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      {
        nombreEs: 'Pizza',
        precioCentavos: 3000,
        imagen: `/media/fotos/${rid}/pizza.webp`,
        categoria: 'Pizzas',
      },
      dueno.token,
    );
    expect(r.estado).toBe(201);
    const f = await m.DB.prepare(
      'SELECT nombre_en, categoria_en FROM platos WHERE restaurante_id = ?',
    )
      .bind(rid)
      .first<{ nombre_en: string; categoria_en: string }>();
    expect(f).toEqual({ nombre_en: 'Pizza', categoria_en: 'EN Pizzas' });
    expect(JSON.stringify(r.datos).toLowerCase()).not.toMatch(/deepseek|gemini|openai/);
  });

  it('nunca pisa el inglés que escribió el dueño', async () => {
    usarModeloVerificacion(traductor);
    const { m, rid, dueno } = await preparar();
    await m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      { nombreEs: 'Arepa', nombreEn: 'Corn arepa', precioCentavos: 350, categoria: 'Arepas' },
      dueno.token,
    );
    const f = await m.DB.prepare(
      'SELECT nombre_en, categoria_en FROM platos WHERE restaurante_id = ?',
    )
      .bind(rid)
      .first<{ nombre_en: string; categoria_en: string }>();
    expect(f).toEqual({ nombre_en: 'Corn arepa', categoria_en: 'EN Arepas' });
  });

  it('sin llave se guarda igual y queda sin traducir', async () => {
    const { m, rid, dueno } = await preparar(false);
    const r = await m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      { nombreEs: 'Cachapa', precioCentavos: 400 },
      dueno.token,
    );
    expect(r.estado).toBe(201);
    const f = await m.DB.prepare('SELECT nombre_en FROM platos WHERE restaurante_id = ?')
      .bind(rid)
      .first<{ nombre_en: string }>();
    expect(f?.nombre_en).toBe('');
  });
});
