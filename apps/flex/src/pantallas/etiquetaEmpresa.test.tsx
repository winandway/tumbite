import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PDFPage } from 'pdf-lib';
import { Etiqueta } from './PantallasEnvios';
import { TEXTOS_FLEX } from './textos';
import { PAGINA_4X6, type EtiquetaLote, pdfEtiquetas } from './pdfEtiquetas';

/**
 * C-FLEX-ETIQUETA-EMPRESA (21 dic 2026, Richard) — todos los países. Toda etiqueta de Divoox Flex lleva
 * el logo de Divoox y, en texto plano y pequeño, el nombre de la empresa que usa el software, para
 * saber de quién es el paquete: la etiqueta del panel (también la compacta) y la térmica de 4 × 6.
 */
const datos = {
  paqueteId: 'p1',
  codigoEtiqueta: 'DVX0000000001',
  codigoSeguimiento: 'DX-1001',
  qr: 'dvx:DVX0000000001',
  qrImagen: 'data:image/png;base64,AA==',
  referenciaExterna: 'SC-1',
  destinatarioNombre: 'María José Pérez',
  direccion: 'Av. Bolívar 120, Zona norte',
  instrucciones: '',
  centro: null,
  empresa: 'Importadora Ejemplo',
  pieza: 1,
  total: 1,
  descripcion: 'Fundas',
};

describe('C-FLEX-ETIQUETA-EMPRESA', () => {
  it('la etiqueta del panel, normal y compacta, lleva el logo y el nombre de la empresa', () => {
    for (const compacta of [false, true]) {
      const { unmount } = render(<Etiqueta d={datos} t={TEXTOS_FLEX.es} compacta={compacta} />);
      expect(screen.getByAltText('Divoox')).toBeTruthy();
      expect(screen.getByTestId('etiqueta-empresa').textContent).toBe('Importadora Ejemplo');
      unmount();
    }
  });

  it('la etiqueta térmica 4 × 6 pone el nombre de la empresa arriba, bajo el logo', async () => {
    const dibujados: { texto: string; y: number }[] = [];
    const original = PDFPage.prototype.drawText;
    const espia = vi.spyOn(PDFPage.prototype, 'drawText').mockImplementation(function (
      this: PDFPage,
      t,
      o,
    ) {
      dibujados.push({ texto: t, y: o?.y ?? 0 });
      return original.call(this, t, o);
    });
    const e = {
      ...datos,
      referencias: '',
      codigoPlus: null,
      cobro: null,
      ciudadCentro: null,
      pesoG: null,
      largoCm: null,
      anchoCm: null,
      altoCm: null,
    } as unknown as EtiquetaLote;
    await pdfEtiquetas([e]);
    espia.mockRestore();
    const arriba = dibujados.filter(
      (d) => d.texto === 'Importadora Ejemplo' && d.y > PAGINA_4X6.alto - 60,
    );
    expect(arriba).toHaveLength(1);
  });
});
