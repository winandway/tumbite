import { afterEach, describe, expect, it } from 'vitest';
import { leerPlanillaProductos } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { crearAlmacenPruebas } from '../pruebas/r2';
import { type LlamadaIa, usarModeloVerificacion } from '../verificacionIa';
import { LECTURAS_POR_TIENDA_DIA, precioLeido, topeCatalogoMicro } from './catalogoFoto';

/**
 * C-CATALOGO-FOTO (29 nov 2026, Richard; estudio de cómo sube productos un supermercado) — todos los
 * países. La foto del producto o de la lista de precios rellena nombre, marca, tamaño y precio; la
 * lista sale como planilla lista para «Carga masiva». Con tope de gasto en código. Comprobado en ROJO:
 * sin mirar el dueño de la foto, una tienda leía la foto de otra; sin el tope por tienda, una tienda
 * gastaba el cupo de todas.
 */
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 4, 0, 0, 0,
]);

function modelo(productos: unknown[]): LlamadaIa {
  return async () => ({ texto: JSON.stringify({ productos }), entrada: 1300, salida: 200 });
}

async function preparar() {
  const r2 = crearAlmacenPruebas();
  const m = mundo({ BUCKET: r2.bucket, DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000' });
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km) VALUES ('VE-ZZ-FOTO', 'Ciudad Foto', 'VE', 'USD', 'America/Caracas', 8.3, -62.7, 30)",
  ).run();
  await m.DB.prepare(
    "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-1 day'), 'bcv', 100)",
  ).run();
  const dueno = await m.cuenta('restaurante', 'Dueño Ejemplo');
  const rid = 'tienda-foto';
  await m.DB.prepare(
    "INSERT INTO restaurantes (id, dueno_id, nombre, zona_id, tipo_comercio) VALUES (?, ?, 'Tienda Ejemplo', 'VE-ZZ-FOTO', 'mercado')",
  )
    .bind(rid, dueno.id)
    .run();
  await r2.bucket.put(`fotos/${rid}/foto-1.webp`, WEBP);
  // C-PERMISO-IA-COMERCIO: estas pruebas son de la lectura; el «sí» ya está dado.
  await m.DB.prepare('INSERT INTO comercio_permiso_ia (restaurante_id, acepto) VALUES (?, 1)')
    .bind(rid)
    .run();
  const leer = (imagen: string, modo = 'uno') =>
    m.llamar('POST', '/datos/mi-restaurante/productos/leer-foto', { imagen, modo }, dueno.token);
  return { m, rid, leer };
}

afterEach(() => usarModeloVerificacion(null));

describe('C-CATALOGO-FOTO: la foto rellena el producto', () => {
  it('el precio leído pasa a la moneda de la tienda sin inventar', () => {
    expect(precioLeido({ precio: 1.8, moneda: 'USD' }, 'USD', null)).toBe(180);
    expect(precioLeido({ precio: 180, moneda: 'VES' }, 'USD', 100)).toBe(180);
    expect(precioLeido({ precio: 1.8, moneda: '' }, 'USD', null)).toBe(180);
    expect(precioLeido({ precio: 180, moneda: 'VES' }, 'USD', null)).toBeNull();
    expect(precioLeido({ precio: null, moneda: 'USD' }, 'USD', 100)).toBeNull();
    expect(topeCatalogoMicro({ TOPE_CATALOGO_IA_CENTAVOS: '9999' })).toBe(500 * 10_000);
  });

  it('un producto: nombre, marca, tamaño y precio para revisar', async () => {
    usarModeloVerificacion(
      modelo([
        {
          nombre: 'Harina de maíz',
          marca: 'Marca Ejemplo',
          tamano: 1,
          unidad: 'kg',
          precio: 1.8,
          moneda: 'USD',
          codigoBarras: '',
          categoria: 'Despensa',
        },
      ]),
    );
    const s = await preparar();
    const r = await s.leer(`/media/fotos/${s.rid}/foto-1.webp`);
    expect(r.estado).toBe(200);
    expect(r.datos.productos).toEqual([
      expect.objectContaining({ nombre: 'Harina de maíz', marca: 'Marca Ejemplo', precio: 180 }),
    ]);
    const n = await s.m.DB.prepare('SELECT llamadas FROM catalogo_ia_gasto WHERE comercio_id = ?')
      .bind(s.rid)
      .first<{ llamadas: number }>();
    expect(n?.llamadas).toBe(1);
  });

  it('una lista de precios sale como planilla válida para la carga masiva', async () => {
    usarModeloVerificacion(
      modelo([
        {
          nombre: 'Arroz',
          marca: '',
          tamano: 1,
          unidad: 'kg',
          precio: 120,
          moneda: 'VES',
          codigoBarras: '',
          categoria: 'Despensa',
        },
        {
          nombre: 'Jabón, en barra',
          marca: 'Marca Ejemplo',
          tamano: null,
          unidad: '',
          precio: 0.9,
          moneda: 'USD',
          codigoBarras: '',
          categoria: 'Limpieza',
        },
        {
          nombre: '',
          marca: '',
          tamano: null,
          unidad: '',
          precio: 1,
          moneda: 'USD',
          codigoBarras: '',
          categoria: '',
        },
      ]),
    );
    const s = await preparar();
    const r = await s.leer(`/media/fotos/${s.rid}/foto-1.webp`, 'lista');
    expect(r.estado).toBe(200);
    expect(r.datos.productos).toHaveLength(2);
    const hoja = leerPlanillaProductos(String(r.datos.csv), 'es');
    expect(hoja.faltanColumnas).toEqual([]);
    expect(hoja.validas.map((x) => x.ficha.nombreEs)).toEqual(['Arroz', 'Jabón, en barra']);
    expect(hoja.validas.map((x) => x.oferta?.precio)).toEqual([120, 90]);
  });

  it('la foto de otra tienda no se lee', async () => {
    usarModeloVerificacion(modelo([]));
    const s = await preparar();
    const r = await s.leer('/media/fotos/otra-tienda/foto-1.webp');
    expect(r.estado).toBe(422);
  });

  it('con el cupo del día gastado, no llama a la IA y pide escribirlo a mano', async () => {
    let llamadas = 0;
    usarModeloVerificacion(async () => {
      llamadas++;
      return { texto: '{"productos":[]}', entrada: 1, salida: 1 };
    });
    const s = await preparar();
    await s.m.DB.prepare(
      "INSERT INTO catalogo_ia_gasto (dia, comercio_id, microdolares, llamadas) VALUES (date('now'), ?, 0, ?)",
    )
      .bind(s.rid, LECTURAS_POR_TIENDA_DIA)
      .run();
    const r = await s.leer(`/media/fotos/${s.rid}/foto-1.webp`);
    expect(r.estado).toBe(503);
    expect(llamadas).toBe(0);
  });
});
