import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Env } from '../env';
import { mundo } from '../pruebas/ayuda';
import { sinCapaHdr } from '../sinCapaHdr';

/**
 * C-FOTO-HDR-SE-VE (31 dic 2026) — todos los países. La foto «Ultra HDR» de un celular se abría entera
 * en negro o en blanco en el panel. El panel la pinta sin HDR y el servidor la entrega sin esa capa.
 */
const txt = (t: string) => [...t].map((x) => x.charCodeAt(0));
const bloque = (marca: number, datos: number[]) => {
  const largo = datos.length + 2;
  return [0xff, marca, largo >> 8, largo & 0xff, ...datos];
};
const XMP = 'http://ns.adobe.com/xap/1.0/\0';
const ESCANEO = [...bloque(0xda, [1, 1, 0, 0, 63, 0]), 5, 6, 7, 0xff, 0xd9];
/** La forma de la foto del caso: XMP con mapa de brillo, ICC, ISO 21496 y MPF, y la segunda imagen. */
const ultraHdr = () =>
  new Uint8Array([
    ...[0xff, 0xd8],
    ...bloque(0xe1, txt('Exif\0\0MM')),
    ...bloque(0xe1, txt(`${XMP}<x xmlns:hdrgm="http://ns.adobe.com/hdr-gain-map/1.0/"/>`)),
    ...bloque(0xe2, txt('ICC_PROFILE\0perfil')),
    ...bloque(0xe2, txt('urn:iso:std:iso:ts:21496:-1\0')),
    ...bloque(0xe2, txt('MPF\0MM')),
    ...ESCANEO,
    ...[0xff, 0xd8, 0xff, 0xd9],
  ]);
const leer = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

function sinAvisosHdr(b: Uint8Array) {
  const t = leer(b);
  expect(t).not.toContain('MPF\0');
  expect(t).not.toContain('urn:iso:std:iso:ts:21496');
  expect(t).not.toContain(XMP);
  expect(t).toContain('Exif\0\0');
  expect(t).toContain('ICC_PROFILE\0');
}

describe('C-FOTO-HDR-SE-VE: una foto HDR del celular se ve en cualquier pantalla', () => {
  it('apaga solo los avisos de HDR: mismo tamaño, tres bytes distintos, color y giro intactos', () => {
    const antes = ultraHdr();
    const despues = sinCapaHdr(antes);
    sinAvisosHdr(despues);
    expect(despues.length).toBe(antes.length);
    expect([...despues].filter((x, i) => x !== antes[i]).length).toBe(3);
    expect(antes).toEqual(ultraHdr());
  });

  it('una foto normal, una cortada y lo que no es JPEG salen iguales', () => {
    const normal = new Uint8Array([
      ...[0xff, 0xd8],
      ...bloque(0xe1, txt(`${XMP}<x autor="a"/>`)),
      ...ESCANEO,
    ]);
    const cortada = ultraHdr().slice(0, 6);
    for (const b of [normal, cortada, new Uint8Array([0x89, 0x50, 0x4e, 0x47]), new Uint8Array()])
      expect(sinCapaHdr(b)).toEqual(b);
  });

  it('la ruta del documento la entrega sin HDR y lo guardado no cambia', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
    const almacen = (m.extra as Env).BUCKET!;
    const clave = `conductores/${rep.id}/lic-hdr.jpg`;
    await almacen.put(clave, ultraHdr(), { httpMetadata: { contentType: 'image/jpeg' } });
    await m.DB.prepare(
      "INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado) VALUES ('lic-hdr', ?, 'licencia_moto', ?, 'pendiente')",
    )
      .bind(rep.id, clave)
      .run();
    const r = await m.crudo('/datos/admin/papeles-conductor/lic-hdr/archivo', {
      headers: { authorization: `Bearer ${admin.token}` },
    });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/jpeg');
    sinAvisosHdr(new Uint8Array(await r.arrayBuffer()));
    const guardada = await almacen.get(clave);
    expect(new Uint8Array(await guardada!.arrayBuffer())).toEqual(ultraHdr());
  });

  it('el panel entero pinta las fotos en rango normal', () => {
    const css = readFileSync(join(__dirname, '../../../panel/src/estilos.css'), 'utf8');
    expect(css).toMatch(/\nhtml \{[^}]*dynamic-range-limit: standard;/);
  });
});
