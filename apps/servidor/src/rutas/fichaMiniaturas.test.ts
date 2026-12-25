import { describe, expect, it } from 'vitest';
import type { Env } from '../env';
import { mundo } from '../pruebas/ayuda';
import { claveMiniDoc, esMiniDoc } from '../miniDocumento';

/**
 * C-FICHA-MINIATURAS (25 dic 2026, Richard: «Sí, miniaturas») — todos los países. La tarjeta de un
 * documento en la ficha recibe una copia liviana; el original no cambia y sigue abriéndose entero.
 */
const png = (marca: number) =>
  new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, marca]);
const txt = (t: string) => [...t].map((x) => x.charCodeAt(0));
const le32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
const le24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff];
/** Un WebP mínimo que declara sus medidas (VP8X guarda ancho-1 y alto-1). */
const webp = (ancho: number, alto: number, relleno = 0) => {
  const trozo = (tipo: string, datos: number[]) => [
    ...txt(tipo),
    ...le32(datos.length),
    ...datos,
    ...(datos.length % 2 ? [0] : []),
  ];
  const cuerpo = [
    ...txt('WEBP'),
    ...trozo('VP8X', [0, 0, 0, 0, ...le24(ancho - 1), ...le24(alto - 1)]),
    ...trozo('VP8 ', [1, 2, 3, 4, 5, ...new Array<number>(relleno).fill(7)]),
  ];
  return new Uint8Array([...txt('RIFF'), ...le32(cuerpo.length), ...cuerpo]);
};

async function preparar() {
  const m = mundo();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
  const almacen = (m.extra as Env).BUCKET!;
  const subir = (ruta: string, bytes: Uint8Array, token: string, tipo: string) =>
    m.crudo(ruta, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': tipo },
      body: bytes as BodyInit,
    });
  const leer = async (ruta: string, token = admin.token) => {
    const r = await m.crudo(ruta, { headers: { authorization: `Bearer ${token}` } });
    return {
      estado: r.status,
      tipo: r.headers.get('content-type'),
      cache: r.headers.get('cache-control'),
      bytes: new Uint8Array(await r.arrayBuffer()),
    };
  };
  // Un papel del conductor con su original en el almacén.
  const original = png(9);
  const clave = `conductores/${rep.id}/lic-1.png`;
  await almacen.put(clave, original, { httpMetadata: { contentType: 'image/png' } });
  await m.DB.prepare(
    "INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado) VALUES ('lic-1', ?, 'licencia_moto', ?, 'pendiente')",
  )
    .bind(rep.id, clave)
    .run();
  return { m, admin, rep, almacen, subir, leer, original, clave };
}

describe('C-FICHA-MINIATURAS: la tarjeta recibe la copia liviana y la lupa el original', () => {
  it('sin copia todavía, «?mini=1» entrega el original (nunca una tarjeta vacía)', async () => {
    const p = await preparar();
    const r = await p.leer('/datos/admin/papeles-conductor/lic-1/archivo?mini=1');
    expect(r.estado).toBe(200);
    expect(r.bytes).toEqual(p.original);
  });

  it('con la copia guardada, la tarjeta la recibe y el original sigue intacto', async () => {
    const p = await preparar();
    const mini = webp(640, 400);
    const g = await p.subir(
      '/datos/admin/papeles-conductor/lic-1/miniatura',
      mini,
      p.admin.token,
      'image/webp',
    );
    expect(g.status).toBe(201);
    const tarjeta = await p.leer('/datos/admin/papeles-conductor/lic-1/archivo?mini=1');
    expect(tarjeta.bytes).toEqual(mini);
    expect(tarjeta.tipo).toBe('image/webp');
    // Sigue siendo un documento de identidad: nunca a la caché.
    expect(tarjeta.cache).toBe('private, no-store');
    // La lupa (sin «mini») abre el ORIGINAL, byte por byte.
    const lupa = await p.leer('/datos/admin/papeles-conductor/lic-1/archivo');
    expect(lupa.bytes).toEqual(p.original);
    expect(lupa.tipo).toBe('image/png');
    // La copia vive junto al original, en la carpeta de la persona (se borra con su cuenta).
    expect(claveMiniDoc(p.clave).startsWith(`conductores/${p.rep.id}/`)).toBe(true);
    expect(await p.almacen.head(claveMiniDoc(p.clave))).not.toBeNull();
  });

  it('la copia se escribe una sola vez: un segundo envío no la cambia', async () => {
    const p = await preparar();
    const primera = webp(640, 400);
    const ruta = '/datos/admin/papeles-conductor/lic-1/miniatura';
    expect((await p.subir(ruta, primera, p.admin.token, 'image/webp')).status).toBe(201);
    const otra = await p.subir(ruta, webp(320, 200), p.admin.token, 'image/webp');
    expect(((await otra.json()) as { nueva: boolean }).nueva).toBe(false);
    expect((await p.leer('/datos/admin/papeles-conductor/lic-1/archivo?mini=1')).bytes).toEqual(
      primera,
    );
  });

  it('no acepta como copia algo que no sea un WebP del tamaño de una tarjeta', async () => {
    const p = await preparar();
    const ruta = '/datos/admin/papeles-conductor/lic-1/miniatura';
    // Un PNG, un WebP más grande que una tarjeta y uno que pesa de más.
    expect((await p.subir(ruta, png(1), p.admin.token, 'image/png')).status).toBe(422);
    expect((await p.subir(ruta, webp(2400, 1800), p.admin.token, 'image/webp')).status).toBe(422);
    expect(esMiniDoc(webp(640, 400, 210 * 1024))).toBe(false);
    expect(await p.almacen.head(claveMiniDoc(p.clave))).toBeNull();
  });

  it('nadie fuera del equipo deja ni lee copias, y no se inventan para un documento que no existe', async () => {
    const p = await preparar();
    const mini = webp(640, 400);
    expect(
      (
        await p.subir(
          '/datos/admin/papeles-conductor/lic-1/miniatura',
          mini,
          p.rep.token,
          'image/webp',
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await p.subir(
          '/datos/admin/papeles-conductor/no-existe/miniatura',
          mini,
          p.admin.token,
          'image/webp',
        )
      ).status,
    ).toBe(404);
  });

  it('las fotos de la verificación de identidad también: copia para la tarjeta, original para la lupa', async () => {
    const p = await preparar();
    const doc = png(3);
    expect(
      (await p.subir('/datos/kyc/foto/doc_frente', doc, p.rep.token, 'image/png')).status,
    ).toBe(201);
    const ruta = `/datos/admin/kyc/${p.rep.id}/foto/doc_frente`;
    const antes = await p.leer(`${ruta}?mini=1`);
    expect(antes.estado).toBe(200);
    const mini = webp(600, 380);
    expect((await p.subir(`${ruta}/miniatura`, mini, p.admin.token, 'image/webp')).status).toBe(
      201,
    );
    expect((await p.leer(`${ruta}?mini=1`)).bytes).toEqual(mini);
    expect((await p.leer(ruta)).bytes).toEqual(antes.bytes);
    // La cara tiene su propia miniatura (C-FOTO-CONDUCTOR-MINIATURA): por aquí no se pisa.
    expect(
      (
        await p.subir(
          `/datos/admin/kyc/${p.rep.id}/foto/selfie/miniatura`,
          mini,
          p.admin.token,
          'image/webp',
        )
      ).status,
    ).toBe(404);
  });
});
