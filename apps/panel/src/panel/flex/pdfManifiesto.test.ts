// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  type DatosManifiesto,
  type PaqueteManifiesto,
  celdaCsv,
  csvManifiesto,
  pdfManifiesto,
} from './pdfManifiesto';

/**
 * C-FLEX-MANIFIESTO (21 dic 2026, importadora de China) — todos los países. El manifiesto para el agente de
 * carga: el CSV abre bien en Excel (acentos, comas, sin fórmulas que se ejecuten) y el PDF vertical
 * pasa a otra página cuando la lista no cabe.
 */
const m: DatosManifiesto = {
  id: 'm1',
  tipo: 'origen',
  nombre: 'Contenedor 12',
  centroOrigen: null,
  centroDestino: 'Centro Valencia',
  referenciaCarga: 'MSKU1234567',
  transportista: 'Agente Ejemplo',
  bultos: 40,
  estado: 'abierto',
  enviadoEn: null,
  creadoEn: '2026-12-21 10:00:00',
  total: 300,
};
const paquete = (i: number): PaqueteManifiesto => ({
  codigoSeguimiento: `DX-${i}`,
  codigoEtiqueta: `DVX${i}`,
  bulto: `S-${Math.ceil(i / 10)}`,
  referenciaExterna: `SC-${i}`,
  destinatario: i === 2 ? '=HYPERLINK("http://x")' : `Cliente "${i}", Pérez`,
  documento: `V-${10000000 + i}`,
  telefono: '+584121234567',
  direccion: 'Av. Bolívar, Valencia, Carabobo',
  descripcion: 'Fundas',
  pesoG: 450,
  cobro: null,
  estado: 'creado',
  recibidoEn: null,
});

describe('C-FLEX-MANIFIESTO: PDF y CSV del manifiesto', () => {
  it('CSV con BOM, comillas escapadas y sin fórmulas ejecutables', () => {
    const csv = csvManifiesto([paquete(1), paquete(2)]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const filas = csv.trim().split('\r\n');
    expect(filas).toHaveLength(3);
    expect(filas[0]).toContain('Destinatario / Consignee');
    expect(filas[1]).toContain('"Cliente ""1"", Pérez"');
    expect(filas[2]).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(celdaCsv('-1+1')).toBe(`"'-1+1"`);
    expect(celdaCsv('Valencia')).toBe('"Valencia"');
  });

  it('el PDF es vertical y sigue en otra página cuando la lista no cabe', async () => {
    const bytes = await pdfManifiesto(
      m,
      'Importadora Ejemplo',
      Array.from({ length: 300 }, (_, i) => paquete(i + 1)),
      null,
    );
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(4);
    const [p] = doc.getPages();
    expect(p!.getHeight()).toBeGreaterThan(p!.getWidth());
  });
});
