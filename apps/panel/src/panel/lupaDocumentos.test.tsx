import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CALIDAD_FOTO_DOCUMENTO } from '@tumbite/compartido';
import { FotoConLupa, FotoGrande, siguienteZoom, zoomConRueda, ZOOM_MAXIMO } from './KycPiezas';

/**
 * C-LUPA-DOCUMENTOS y C-CALIDAD-DOCUMENTOS (1 dic 2026, Richard: una póliza de seguro no se podía leer).
 * Al abrir un documento se carga el ORIGINAL, con lupa: un toque ×2, otro ×4, el tercero vuelve; se
 * mueve, se pellizca, la rueda y los botones «+» y «−». Y las fotos de documentos se toman casi sin
 * comprimir (la cámara web, con su mayor resolución).
 */
const RAIZ = join(__dirname, '..', '..', '..', '..');
const src = (f: string) => readFileSync(join(RAIZ, f), 'utf8');

/** Un toque en el lienzo: apoyar y soltar sin moverse. */
function tocar(el: Element) {
  fireEvent.pointerDown(el, { pointerId: 1, clientX: 100, clientY: 100 });
  fireEvent.pointerUp(el, { pointerId: 1, clientX: 100, clientY: 100 });
}

describe('C-LUPA-DOCUMENTOS: el documento se lee con lupa', () => {
  it('la escala: ×1 → ×2 → ×4 → ×1; la rueda acerca y aleja dentro de sus límites', () => {
    expect(siguienteZoom(1)).toBe(2);
    expect(siguienteZoom(2)).toBe(4);
    expect(siguienteZoom(4)).toBe(1);
    // Desde una escala intermedia (rueda o pellizco), un toque vuelve al tamaño normal.
    expect(siguienteZoom(2.7)).toBe(1);
    expect(zoomConRueda(1, -100)).toBeGreaterThan(1);
    expect(zoomConRueda(1, 100)).toBe(1);
    expect(zoomConRueda(ZOOM_MAXIMO, -100)).toBe(ZOOM_MAXIMO);
  });

  it('abre el ORIGINAL; un toque agranda, otro más, el tercero vuelve; «+» y «−» a la vista', async () => {
    render(
      <FotoGrande
        foto={{ src: '/datos/admin/papeles/ejemplo/archivo', titulo: 'Seguro' }}
        cerrar={() => undefined}
        idioma="es"
      />,
    );
    expect(screen.getByTestId('lupa-imagen')).toHaveAttribute(
      'src',
      '/datos/admin/papeles/ejemplo/archivo',
    );
    const lienzo = screen.getByTestId('lupa-lienzo');
    const escala = () => screen.getByTestId('lupa-escala').textContent;
    expect(escala()).toBe('100 %');
    expect(screen.getByTestId('lupa-menos')).toBeDisabled();
    tocar(lienzo);
    expect(escala()).toBe('200 %');
    tocar(lienzo);
    expect(escala()).toBe('400 %');
    tocar(lienzo);
    expect(escala()).toBe('100 %');
    await userEvent.click(screen.getByTestId('lupa-mas'));
    expect(escala()).toBe('150 %');
    await userEvent.click(screen.getByTestId('lupa-menos'));
    expect(escala()).toBe('100 %');
    fireEvent.wheel(lienzo, { deltaY: -100 });
    expect(escala()).toBe('120 %');
  });

  it('agrandada, se mueve arrastrando (y arrastrar no cuenta como toque)', () => {
    render(
      <FotoGrande
        foto={{ src: '/f/1', titulo: 'Licencia' }}
        cerrar={() => undefined}
        idioma="es"
      />,
    );
    const lienzo = screen.getByTestId('lupa-lienzo');
    tocar(lienzo);
    fireEvent.pointerDown(lienzo, { pointerId: 2, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(lienzo, { pointerId: 2, clientX: 160, clientY: 130 });
    fireEvent.pointerUp(lienzo, { pointerId: 2, clientX: 160, clientY: 130 });
    expect(screen.getByTestId('lupa-escala').textContent).toBe('200 %');
    expect(screen.getByTestId('lupa-imagen').style.transform).toBe(
      'translate(60px, 30px) scale(2)',
    );
  });

  it('en el celular se pellizca con dos dedos', () => {
    render(
      <FotoGrande foto={{ src: '/f/2', titulo: 'Cédula' }} cerrar={() => undefined} idioma="es" />,
    );
    const lienzo = screen.getByTestId('lupa-lienzo');
    fireEvent.pointerDown(lienzo, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerDown(lienzo, { pointerId: 2, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(lienzo, { pointerId: 2, clientX: 300, clientY: 100 });
    expect(screen.getByTestId('lupa-escala').textContent).toBe('200 %');
  });

  it('en Soporte y en la ficha completa, la foto se abre en grande con la misma lupa', async () => {
    render(<FotoConLupa src="/f/captura" alt="Captura" idioma="es" testId="captura" />);
    expect(screen.queryByTestId('foto-grande')).toBeNull();
    await userEvent.click(screen.getByTestId('captura-abrir'));
    expect(screen.getByTestId('foto-grande')).toBeTruthy();
    expect(screen.getByTestId('lupa-mas')).toBeEnabled();
    const fallos = src('apps/panel/src/panel/SuperCamilaFallos.tsx');
    expect(fallos.match(/<FotoConLupa/g)?.length).toBe(2);
    expect(src('apps/panel/src/panel/SuperMoto.tsx')).toContain('<FotoConLupa');
  });
});

describe('C-CALIDAD-DOCUMENTOS: los documentos se toman casi sin comprimir', () => {
  it('la cámara web pide su mayor resolución (sin pedirla, el navegador da 640 × 480)', () => {
    expect(src('packages/movil/src/camaraWeb.ts')).toMatch(/width: \{ ideal: 3840 \}/);
  });

  it('Driver toma las fotos de documentos con la calidad de documento (0,9), no 0,6', () => {
    expect(CALIDAD_FOTO_DOCUMENTO).toBe(0.9);
    for (const f of [
      'apps/repartidor/src/Verificacion.tsx',
      'apps/repartidor/src/servicios/PerfilAcordeon.tsx',
      'apps/repartidor/src/viajes/AltaPasajeros.tsx',
    ])
      expect(src(f), f).toContain('quality: CALIDAD_FOTO_DOCUMENTO');
  });
});
