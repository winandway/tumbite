// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { PAGINA_4X6, type EtiquetaLote, pdfEtiquetas, renglones, textoPdf } from './pdfEtiquetas';

/**
 * C-FLEX-ETIQUETA-TERMICA (21 dic 2026, importadora de China) — todos los países. El PDF del lote sale con
 * una etiqueta por página de 4 × 6 pulgadas, aunque sean miles, y no se rompe con letras que la
 * fuente del PDF no tiene (por ejemplo, chino en la descripción).
 */
const base = (i: number): EtiquetaLote => ({
  paqueteId: `p${i}`,
  codigoEtiqueta: `DVX${String(i).padStart(10, '0')}`,
  codigoSeguimiento: `DX-${1000 + i}`,
  qr: `dvx:DVX${String(i).padStart(10, '0')}`,
  referenciaExterna: `SC-${i}`,
  destinatarioNombre: 'María José Pérez Rodríguez',
  direccion: 'Av. Bolívar, edificio Torre Norte, piso 3, apartamento 3-B, Valencia, Carabobo',
  referencias: 'Frente a la panadería',
  codigoPlus: '7G9V+2C Valencia',
  cobro: i % 2 ? { monto: 1250, moneda: 'USD' } : null,
  centro: 'Centro Valencia',
  ciudadCentro: 'Valencia',
  empresa: 'Importadora Ejemplo',
  pieza: 1,
  total: 1,
  descripcion: i === 3 ? '手机壳 x2 (fundas)' : 'Fundas de teléfono',
  pesoG: 450,
  largoCm: 20,
  anchoCm: 15,
  altoCm: 5,
});

describe('C-FLEX-ETIQUETA-TERMICA: PDF de etiquetas 4 × 6', () => {
  it('una etiqueta por página de 4 × 6 pulgadas, también con chino en la descripción', async () => {
    const etiquetas = Array.from({ length: 120 }, (_, i) => base(i));
    const avances: number[] = [];
    const bytes = await pdfEtiquetas(etiquetas, { alAvanzar: (n) => avances.push(n) });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(120);
    for (const p of doc.getPages()) {
      expect(Math.round(p.getWidth())).toBe(PAGINA_4X6.ancho);
      expect(Math.round(p.getHeight())).toBe(PAGINA_4X6.alto);
    }
    expect(avances.at(-1)).toBe(120);
    // Liviano: el lote entero cabe en un correo (menos de 15 KB por etiqueta).
    expect(bytes.byteLength / 120).toBeLessThan(15_000);
  });

  it('lo que la letra del PDF no tiene se cambia por «?» y los acentos quedan', () => {
    expect(textoPdf('Pérez Ñandú ¿qué?')).toBe('Pérez Ñandú ¿qué?');
    expect(textoPdf('手机 caso')).toBe('?? caso');
  });

  it('la dirección larga se parte en renglones que caben, con «…» al pasar el tope', () => {
    const fuente = { widthOfTextAtSize: (t: string, s: number) => t.length * s * 0.5 };
    const r = renglones('uno dos tres cuatro cinco seis siete ocho nueve diez', fuente, 10, 60, 2);
    expect(r).toHaveLength(2);
    for (const x of r) expect(fuente.widthOfTextAtSize(x, 10)).toBeLessThanOrEqual(60);
    expect(r[1]?.endsWith('…')).toBe(true);
  });
});
