import { afterEach, describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { crearAlmacenPruebas } from '../pruebas/r2';
import { type LlamadaIa, usarModeloVerificacion } from '../verificacionIa';

/**
 * C-PERMISO-IA-COMERCIO (22 dic 2026, auditor de tiendas por orden de Gerencia) — todos los países.
 * Apple 5.1.2(i): antes de compartir datos con una IA de terceros hay que avisar y pedir permiso
 * explícito. La lectura de la foto del menú o de la lista de precios de Merchant (y del panel web
 * del comercio) mandaba la foto a la IA sin preguntar. Ahora, sin un «sí» guardado para ESE
 * comercio, el servidor no llama al modelo. Mismo estándar que C-PERMISO-IA de Driver.
 */
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 4, 0, 0, 0,
]);

async function preparar() {
  let llamadas = 0;
  const modelo: LlamadaIa = async () => {
    llamadas += 1;
    return {
      texto: JSON.stringify({
        productos: [
          {
            nombre: 'Arepa de ejemplo',
            marca: '',
            tamano: null,
            unidad: '',
            precio: 2,
            moneda: 'USD',
            codigoBarras: '',
            categoria: 'Platos',
          },
        ],
      }),
      entrada: 1000,
      salida: 100,
    };
  };
  usarModeloVerificacion(modelo);
  const r2 = crearAlmacenPruebas();
  const m = mundo({ BUCKET: r2.bucket, DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000' });
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km) VALUES ('VE-ZZ-PIA', 'Ciudad Permiso', 'VE', 'USD', 'America/Caracas', 8.3, -62.7, 30)",
  ).run();
  const dueno = await m.cuenta('restaurante', 'Dueña Ejemplo');
  const otro = await m.cuenta('restaurante', 'Otro Ejemplo');
  const rid = 'comercio-permiso';
  await m.DB.prepare(
    "INSERT INTO restaurantes (id, dueno_id, nombre, zona_id, tipo_comercio) VALUES (?, ?, 'Comercio Ejemplo', 'VE-ZZ-PIA', 'restaurante')",
  )
    .bind(rid, dueno.id)
    .run();
  await m.DB.prepare(
    "INSERT INTO restaurantes (id, dueno_id, nombre, zona_id, tipo_comercio) VALUES ('comercio-otro', ?, 'Otro Comercio', 'VE-ZZ-PIA', 'restaurante')",
  )
    .bind(otro.id)
    .run();
  await r2.bucket.put(`fotos/${rid}/carta-1.webp`, WEBP);
  // Estas pruebas son del iPhone, el único sitio donde se pide el permiso (Apple 5.1.2(i)).
  const IPHONE = { 'x-tumbite-app': 'restaurante/0.1.49 ios' };
  const leer = (cabeceras: Record<string, string> = IPHONE) =>
    m.llamar(
      'POST',
      '/datos/mi-restaurante/productos/leer-foto',
      { imagen: `/media/fotos/${rid}/carta-1.webp`, modo: 'carta' },
      dueno.token,
      cabeceras,
    );
  const permiso = () => m.llamar('GET', '/datos/mi-restaurante/permiso-ia', undefined, dueno.token);
  const decidir = (acepto: boolean, token = dueno.token) =>
    m.llamar('POST', '/datos/mi-restaurante/permiso-ia', { acepto }, token);
  return { m, rid, dueno, otro, leer, permiso, decidir, llamadas: () => llamadas };
}

afterEach(() => usarModeloVerificacion(null));

describe('C-PERMISO-IA-COMERCIO: en el iPhone, la foto del menú no va a la IA sin el «sí» del comercio', () => {
  it('sin contestar, no se llama al modelo y la respuesta pide el permiso', async () => {
    const s = await preparar();
    expect((await s.permiso()).datos).toEqual({ permisoIa: null });
    const r = await s.leer();
    expect(r.estado).toBe(403);
    expect(r.datos).toEqual(expect.objectContaining({ campo: 'permisoIa' }));
    expect(s.llamadas()).toBe(0);
  });

  it('con «no», tampoco; con «sí», lee la foto', async () => {
    const s = await preparar();
    expect((await s.decidir(false)).estado).toBe(200);
    expect((await s.permiso()).datos).toEqual({ permisoIa: false });
    expect((await s.leer()).estado).toBe(403);
    expect(s.llamadas()).toBe(0);
    expect((await s.decidir(true)).estado).toBe(200);
    expect((await s.permiso()).datos).toEqual({ permisoIa: true });
    const r = await s.leer();
    expect(r.estado).toBe(200);
    expect(s.llamadas()).toBe(1);
  });

  // C-PERMISO-IA-COMERCIO-QUITAR (22 dic 2026): quitar el permiso después del «sí» corta la lectura.
  it('quitar el permiso después del «sí» deja de mandar la foto', async () => {
    const s = await preparar();
    await s.decidir(true);
    expect((await s.leer()).estado).toBe(200);
    expect((await s.decidir(false)).estado).toBe(200);
    expect((await s.permiso()).datos).toEqual({ permisoIa: false });
    expect((await s.leer()).estado).toBe(403);
    expect(s.llamadas()).toBe(1);
  });

  it('el permiso es de cada comercio: el «sí» de otro no sirve', async () => {
    const s = await preparar();
    expect((await s.decidir(true, s.otro.token)).estado).toBe(200);
    expect((await s.leer()).estado).toBe(403);
    expect(s.llamadas()).toBe(0);
  });

  it('el permiso se borra con la cuenta del dueño', async () => {
    const s = await preparar();
    await s.decidir(true);
    expect((await s.m.llamar('DELETE', '/datos/cuentas/yo', undefined, s.dueno.token)).estado).toBe(
      200,
    );
    const fila = await s.m.DB.prepare('SELECT 1 FROM comercio_permiso_ia WHERE restaurante_id = ?')
      .bind(s.rid)
      .first();
    expect(fila).toBeNull();
  });
});

/**
 * C-COMERCIO-FOTO-SIN-PERMISO (26 dic 2026, orden de Richard) — todos los países. «Queda totalmente
 * prohibido hacerle firmar cosas a la gente… Eso solamente se hace si Google nos obliga». En Android
 * y en la web (Merchant web y el panel de comercios, que no manda plataforma) la foto se lee sin que el
 * comercio haya contestado nada. Visto en ROJO: con la guarda vieja estas lecturas daban 403.
 */
describe('C-COMERCIO-FOTO-SIN-PERMISO: en Android y en la web la foto se lee sin pedir permiso', () => {
  it.each([
    ['Android', { 'x-tumbite-app': 'restaurante/0.1.49 android' }],
    ['Merchant en la web', { 'x-tumbite-app': 'restaurante/0.1.49 web' }],
    ['el panel de comercios (sin cabecera de app)', {}],
  ])('%s: sin contestar nada, lee la foto', async (_nombre, cabeceras) => {
    const s = await preparar();
    expect((await s.permiso()).datos).toEqual({ permisoIa: null });
    const r = await s.leer(cabeceras);
    expect(r.estado).toBe(200);
    expect(s.llamadas()).toBe(1);
  });

  it('un «no» guardado antes no traba a Android ni a la web; al iPhone sí', async () => {
    const s = await preparar();
    await s.decidir(false);
    expect((await s.leer({ 'x-tumbite-app': 'restaurante/0.1.49 android' })).estado).toBe(200);
    expect((await s.leer({})).estado).toBe(200);
    const frenado = await s.leer();
    expect(frenado.estado).toBe(403);
    // Un iPhone con una versión sin la ventana tiene que saber qué hacer: actualizar.
    expect(JSON.stringify(frenado.datos)).toMatch(
      /actualiza Divoox Merchant|update Divoox Merchant/,
    );
    expect(s.llamadas()).toBe(2);
  });
});
