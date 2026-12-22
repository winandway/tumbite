import { afterEach, describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { crearAlmacenPruebas } from '../pruebas/r2';
import { type LlamadaIa, usarModeloVerificacion } from '../verificacionIa';

/**
 * C-CARTA-POR-FOTO (14 dic 2026, Richard vía Gerencia: «subir la carta es muy complicado») — todos los
 * países. El restaurante le toma una foto a su carta impresa y Divoox lee cada plato con su
 * descripción y su precio. La persona revisa y publica: la lectura nunca guarda sola. Mismo modelo
 * barato y mismos topes de la lectura del catálogo (C-CATALOGO-FOTO).
 */
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 4, 0, 0, 0,
]);

let pedido: Parameters<LlamadaIa>[1] | null = null;
function modelo(productos: unknown[]): LlamadaIa {
  return async (_env, p) => {
    pedido = p;
    return { texto: JSON.stringify({ productos }), entrada: 1300, salida: 400 };
  };
}

async function preparar() {
  const r2 = crearAlmacenPruebas();
  const m = mundo({ BUCKET: r2.bucket, DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000' });
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km) VALUES ('VE-ZZ-CARTA', 'Ciudad Carta', 'VE', 'USD', 'America/Caracas', 8.3, -62.7, 30)",
  ).run();
  const dueno = await m.cuenta('restaurante', 'Dueño Ejemplo');
  const rid = 'rest-carta';
  await m.DB.prepare(
    "INSERT INTO restaurantes (id, dueno_id, nombre, zona_id, tipo_comercio) VALUES (?, ?, 'Restaurante Ejemplo', 'VE-ZZ-CARTA', 'restaurante')",
  )
    .bind(rid, dueno.id)
    .run();
  await r2.bucket.put(`fotos/${rid}/carta-1.webp`, WEBP);
  // C-PERMISO-IA-COMERCIO: estas pruebas son de la lectura; el «sí» ya está dado.
  await m.DB.prepare('INSERT INTO comercio_permiso_ia (restaurante_id, acepto) VALUES (?, 1)')
    .bind(rid)
    .run();
  const leer = (modo: string) =>
    m.llamar(
      'POST',
      '/datos/mi-restaurante/productos/leer-foto',
      { imagen: `/media/fotos/${rid}/carta-1.webp`, modo },
      dueno.token,
    );
  return { m, rid, leer };
}

afterEach(() => {
  usarModeloVerificacion(null);
  pedido = null;
});

describe('C-CARTA-POR-FOTO: la foto de la carta llena los platos para revisar', () => {
  it('lee cada plato con su descripción y su precio, sin guardar nada', async () => {
    usarModeloVerificacion(
      modelo([
        {
          nombre: 'Pizza margarita',
          descripcion: 'Tomate, mozzarella y albahaca',
          precio: 8.5,
          moneda: 'USD',
          categoria: 'Pizzas',
        },
        { nombre: 'Jugo natural', descripcion: '', precio: null, moneda: '', categoria: 'Bebidas' },
        { nombre: '   ', precio: 3, moneda: 'USD' },
      ]),
    );
    const s = await preparar();
    const r = await s.leer('carta');
    expect(r.estado).toBe(200);
    expect(r.datos.modo).toBe('carta');
    expect(r.datos.productos).toEqual([
      expect.objectContaining({
        nombre: 'Pizza margarita',
        descripcion: 'Tomate, mozzarella y albahaca',
        precio: 850,
        categoria: 'Pizzas',
      }),
      // Sin precio legible no se inventa: la persona lo escribe al revisar.
      expect.objectContaining({ nombre: 'Jugo natural', precio: null }),
    ]);
    // Se le pidió leer una carta de restaurante, no un producto de tienda.
    expect(String(pedido?.sistema)).toMatch(/carta|menú/i);
    const platos = await s.m.DB.prepare('SELECT COUNT(*) AS n FROM platos WHERE restaurante_id = ?')
      .bind(s.rid)
      .first<{ n: number }>();
    expect(platos?.n).toBe(0);
  });

  it('la respuesta no nombra al proveedor de la lectura', async () => {
    usarModeloVerificacion(modelo([{ nombre: 'Arepa', precio: 2, moneda: 'USD' }]));
    const s = await preparar();
    const r = await s.leer('carta');
    expect(JSON.stringify(r.datos)).not.toMatch(/deepseek|gemini|openai|claude|gpt/i);
  });

  it('una carta larga pide respuesta larga, y si llega cortada se rescata lo leído completo', async () => {
    const platos = Array.from({ length: 30 }, (_, i) => ({
      nombre: `Plato número ${i + 1}`,
      descripcion: 'Con su acompañante de la casa',
      precio: 2 + i,
      moneda: 'USD',
      categoria: 'Principales',
    }));
    const entero = JSON.stringify({ productos: platos });
    // El proveedor corta a mitad del plato 13: ese no cuenta, los doce anteriores sí.
    const corte = entero.indexOf('Plato número 13') + 4;
    usarModeloVerificacion(async (_env, p) => {
      pedido = p;
      return { texto: entero.slice(0, corte), entrada: 1300, salida: 4096, cortada: true };
    });
    const s = await preparar();
    const r = await s.leer('carta');
    expect(r.estado).toBe(200);
    expect(r.datos.productos).toHaveLength(12);
    expect(r.datos.productos[11]).toMatchObject({ nombre: 'Plato número 12', precio: 1300 });
    // Una carta o una lista nunca cabe en la respuesta corta de una sola foto.
    expect(pedido?.salidaMaxima ?? 0).toBeGreaterThanOrEqual(4096);
  });
});
