// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { type BytesLetraChina, letrasDelPdf, necesitaLetraChina } from './letrasPdf';
import { type EtiquetaLote, pdfEtiquetas, renglones } from './pdfEtiquetas';
import { pdfManifiesto } from './pdfManifiesto';

/**
 * C-FLEX-LETRA-CHINA (22 dic 2026, importadora de China) — todos los países. El chino de la etiqueta y
 * del manifiesto se escribe con su letra (Noto Sans SC), no como «???». Antes, «手机壳 Phone cases»
 * salía «??? Phone cases» en la etiqueta 4 × 6.
 */
const china: BytesLetraChina = {
  normal: readFileSync(
    new URL('../../../../../docs/letras-flex/noto-sans-sc-400.ttf', import.meta.url),
  ),
  negrita: readFileSync(
    new URL('../../../../../docs/letras-flex/noto-sans-sc-700.ttf', import.meta.url),
  ),
};

/** Los nombres de las letras que lleva el PDF. */
async function letrasDe(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes);
  return doc.context
    .enumerateIndirectObjects()
    .map(([, o]) => o)
    .filter(
      (o): o is PDFDict => o instanceof PDFDict && o.get(PDFName.of('Type')) === PDFName.of('Font'),
    )
    .map((o) => String(o.get(PDFName.of('BaseFont'))));
}

const etiqueta: EtiquetaLote = {
  paqueteId: 'p1',
  codigoEtiqueta: 'DVX0000000001',
  codigoSeguimiento: 'DX-1001',
  qr: 'dvx:DVX0000000001',
  referenciaExterna: 'SZ-1',
  destinatarioNombre: 'María Pérez',
  direccion: 'Av. Principal 10, Valencia, Carabobo',
  referencias: '',
  codigoPlus: null,
  cobro: null,
  centro: 'Centro Valencia',
  ciudadCentro: 'Valencia',
  empresa: '深圳示例贸易公司',
  pieza: 1,
  total: 1,
  descripcion: '手机壳 Phone cases',
  pesoG: 450,
  largoCm: 20,
  anchoCm: 15,
  altoCm: 5,
};

describe('C-FLEX-LETRA-CHINA: el chino sale escrito en los PDF de Flex', () => {
  it('la letra escribe chino y latino en la misma línea; sin la letra china, «?»', async () => {
    const doc = await PDFDocument.create();
    const con = await letrasDelPdf(doc, china);
    expect(con.normal.limpiar('手机壳 Phone cases')).toBe('手机壳 Phone cases');
    expect(con.negrita.limpiar('深圳，义乌')).toBe('深圳，义乌');
    expect(con.normal.widthOfTextAtSize('手机壳', 10)).toBeGreaterThan(20);
    const sin = await letrasDelPdf(await PDFDocument.create(), null);
    expect(sin.normal.limpiar('手机壳 Phone cases')).toBe('??? Phone cases');
  });

  it('la etiqueta 4 × 6 lleva la letra china recortada y sigue liviana', async () => {
    const bytes = await pdfEtiquetas([etiqueta], { letraChina: china });
    const letras = await letrasDe(bytes);
    expect(letras.some((l) => l.includes('NotoSansSC'))).toBe(true);
    expect(bytes.byteLength).toBeLessThan(60_000);
  });

  it('sin chino no baja ni mete la letra china', async () => {
    const bytes = await pdfEtiquetas([{ ...etiqueta, empresa: 'Empresa', descripcion: 'Fundas' }], {
      letraChina: china,
    });
    expect((await letrasDe(bytes)).some((l) => l.includes('NotoSansSC'))).toBe(false);
    expect(necesitaLetraChina({ a: 'Pérez Ñandú ¿qué?' })).toBe(false);
    expect(necesitaLetraChina(['Fundas', '手机壳'])).toBe(true);
  });

  it('el manifiesto escribe en chino al destinatario y a la empresa', async () => {
    const bytes = await pdfManifiesto(
      {
        id: 'm1',
        nombre: 'M-1',
        tipo: 'carga',
        estado: 'abierto',
        referenciaCarga: null,
        transportista: null,
        centroOrigen: '义乌仓库',
        centroDestino: 'Valencia',
        bultos: 1,
        creadoEn: '2026-12-22 10:00:00',
        enviadoEn: null,
      } as unknown as Parameters<typeof pdfManifiesto>[0],
      '深圳示例贸易公司',
      [
        {
          codigoSeguimiento: 'DX-1',
          referenciaExterna: null,
          destinatario: '王小明',
          documento: 'V-1',
          direccion: 'Calle 1, Valencia, Carabobo',
          pesoG: 100,
          bulto: null,
        } as unknown as Parameters<typeof pdfManifiesto>[2][number],
      ],
      null,
      china,
    );
    expect((await letrasDe(bytes)).some((l) => l.includes('NotoSansSC'))).toBe(true);
  });

  it('un texto chino largo, sin espacios, se parte en renglones que caben', () => {
    const fuente = { widthOfTextAtSize: (t: string, s: number) => [...t].length * s };
    const r = renglones('深圳市南山区科技园南区高新南一道', fuente, 10, 50, 3);
    expect(r.length).toBeGreaterThan(1);
    for (const x of r)
      expect(fuente.widthOfTextAtSize(x.replace('…', ''), 10)).toBeLessThanOrEqual(50);
  });
});
