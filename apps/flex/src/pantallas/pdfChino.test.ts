// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { type BytesLetraChina, letrasDelPdf } from './letrasPdf';
import {
  type EtiquetaLote,
  PAGINA_4X6,
  TITULOS_ETIQUETA,
  pdfEtiquetas,
  tamanoPieza,
  titulosEtiqueta,
} from './pdfEtiquetas';
import { csvManifiesto, pdfManifiesto, titulosManifiesto } from './pdfManifiesto';

/**
 * C-FLEX-IDIOMA-CHINO (22 dic 2026, Richard por Gerencia): con el panel de empresas en chino, cada título
 * de la etiqueta 4 × 6 y del manifiesto suma el chino como tercer idioma («Destinatario · Ship to ·
 * 收件人»), y todo sigue cabiendo en su lugar.
 */
const china: BytesLetraChina = {
  normal: readFileSync(
    new URL('../../../../docs/letras-flex/noto-sans-sc-400.ttf', import.meta.url),
  ),
  negrita: readFileSync(
    new URL('../../../../docs/letras-flex/noto-sans-sc-700.ttf', import.meta.url),
  ),
};
const CJK = /[\u4e00-\u9fff]/;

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
  cobro: { monto: 125000, moneda: 'USD' },
  centro: 'Centro Valencia',
  ciudadCentro: 'Valencia',
  empresa: 'Importadora Ejemplo',
  pieza: 12,
  total: 120,
  descripcion: 'Phone cases',
  pesoG: 450,
  largoCm: 20,
  anchoCm: 15,
  altoCm: 5,
};

describe('C-FLEX-IDIOMA-CHINO: la etiqueta 4 × 6 en tres idiomas', () => {
  it('en español e inglés los títulos no cambian', () => {
    expect(titulosEtiqueta('es')).toBe(TITULOS_ETIQUETA);
    expect(titulosEtiqueta('en')).toBe(TITULOS_ETIQUETA);
  });

  it('en chino cada título lleva español, inglés y chino', () => {
    const zh = titulosEtiqueta('zh');
    expect(zh.destinatario).toBe('Destinatario · Ship to · 收件人');
    expect(zh.pieza(1, 2)).toMatch(/^Paquete 1 de 2 · Package 1 of 2 · .*[\u4e00-\u9fff]/);
    for (const [clave, valor] of Object.entries(zh)) {
      const v = typeof valor === 'function' ? valor(12, 120) : valor;
      const base = Object.entries(TITULOS_ETIQUETA).find(([k]) => k === clave)?.[1];
      const b = typeof base === 'function' ? base(12, 120) : base;
      expect(v.startsWith(`${b} · `), clave).toBe(true);
      expect(v, clave).toMatch(CJK);
    }
  });

  it('los títulos en chino caben en la etiqueta de 4 × 6', async () => {
    const doc = await PDFDocument.create();
    const { normal } = await letrasDelPdf(doc, china);
    const zh = titulosEtiqueta('zh');
    const util = PAGINA_4X6.ancho - 2 * 12;
    const ancho = (t: string, tam: number) => normal.widthOfTextAtSize(t, tam);
    // Cada título con su tamaño y el espacio que le deja el diseño de la etiqueta.
    // «Paquete 120 de 120 · Package 120 of 120 · 第 120/120 件» se achica sin pisar el logo (90 pt).
    const tam = tamanoPieza(zh.pieza(120, 120), normal, 90);
    expect(tam).toBeGreaterThanOrEqual(6);
    expect(ancho(zh.pieza(120, 120), tam)).toBeLessThanOrEqual(util - 90 - 8);
    expect(tamanoPieza(TITULOS_ETIQUETA.pieza(1, 2), normal, 90)).toBe(7);
    expect(ancho(zh.seguimiento, 6.5)).toBeLessThanOrEqual(util);
    expect(ancho(zh.destinatario, 6.5)).toBeLessThanOrEqual(util - 92 - 8);
    // El monto va a la derecha del recuadro: el título le deja al menos 90 puntos.
    expect(ancho(zh.cobrar, 6.5)).toBeLessThanOrEqual(util - 12 - 90);
    for (const t of [zh.referencia, zh.peso, zh.medidas, zh.contenido])
      expect(ancho(t, 6)).toBeLessThanOrEqual(util / 2 - 6);
    expect(ancho(zh.remitente, 6)).toBeLessThanOrEqual(util);
    expect(ancho(zh.lema, 6.5)).toBeLessThanOrEqual(PAGINA_4X6.ancho - 8);
  });

  it('el PDF en chino lleva la letra china aunque los datos no tengan chino', async () => {
    const bytes = await pdfEtiquetas([etiqueta], { letraChina: china, idioma: 'zh' });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect((await letrasDe(bytes)).some((n) => n.includes('NotoSansSC'))).toBe(true);
    // En español, sin chino en los datos, el PDF sigue sin la letra china (liviano).
    const es = await pdfEtiquetas([etiqueta], { letraChina: china, idioma: 'es' });
    expect((await letrasDe(es)).some((n) => n.includes('NotoSansSC'))).toBe(false);
  });
});

describe('C-FLEX-IDIOMA-CHINO: el manifiesto en tres idiomas', () => {
  const m = {
    id: 'm1',
    tipo: 'origen' as const,
    nombre: 'SZ-2026-12-22',
    centroOrigen: 'Shenzhen',
    centroDestino: 'Valencia',
    referenciaCarga: 'AWB 123-45678901',
    transportista: 'Air cargo',
    bultos: 3,
    estado: 'abierto',
    enviadoEn: null,
    creadoEn: '2026-12-22 10:00:00',
    total: 1,
  };
  const paquete = {
    codigoSeguimiento: 'DX-1001',
    codigoEtiqueta: 'DVX0000000001',
    bulto: 'B1',
    referenciaExterna: 'SZ-1',
    destinatario: 'María Pérez',
    documento: 'V-12345678',
    telefono: '+584141234567',
    direccion: 'Av. Principal 10, Valencia, Carabobo',
    descripcion: 'Phone cases',
    pesoG: 450,
    cobro: null,
    estado: 'en_centro',
    recibidoEn: null,
  };

  it('en chino los títulos suman el chino; en español no cambian', () => {
    const es = titulosManifiesto('es');
    const zh = titulosManifiesto('zh');
    expect(zh.titulo('origen')).toBe(`${es.titulo('origen')} · 货物舱单`);
    for (const [i, [t]] of zh.datos.entries()) {
      expect(t.startsWith(`${es.datos[i]?.[0]} · `)).toBe(true);
      expect(t).toMatch(CJK);
    }
    for (const c of zh.columnas) expect(c.zh).toMatch(CJK);
    expect(es.columnas.every((c) => !c.zh)).toBe(true);
  });

  it('el PDF y el CSV del manifiesto salen en chino', async () => {
    const bytes = await pdfManifiesto(m, 'Importadora Ejemplo', [paquete], null, china, 'zh');
    expect((await letrasDe(bytes)).some((n) => n.includes('NotoSansSC'))).toBe(true);
    const csv = csvManifiesto([paquete], 'zh');
    expect(csv.split('\r\n')[0]).toContain('Código de seguimiento / Tracking number / 运单号');
    expect(csvManifiesto([paquete]).split('\r\n')[0]).not.toMatch(CJK);
  });

  it('los títulos del manifiesto en chino caben en la hoja', async () => {
    const doc = await PDFDocument.create();
    const { normal, negrita } = await letrasDelPdf(doc, china);
    const zh = titulosManifiesto('zh');
    const util = 612 - 2 * 40;
    expect(negrita.widthOfTextAtSize(zh.titulo('troncal'), 13)).toBeLessThanOrEqual(util - 140);
    for (const [t] of zh.datos)
      expect(normal.widthOfTextAtSize(t, 7)).toBeLessThanOrEqual(util / 2 - 10);
    for (const c of zh.columnas) {
      expect(negrita.widthOfTextAtSize(c.t, 7)).toBeLessThanOrEqual(c.w - 2);
      expect(negrita.widthOfTextAtSize(c.zh ?? '', 7)).toBeLessThanOrEqual(c.w - 2);
    }
  });
});
