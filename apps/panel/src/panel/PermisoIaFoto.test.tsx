import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { LineaFotoIa } from './PermisoIaFoto';

/**
 * C-COMERCIO-FOTO-SIN-PERMISO (26 dic 2026, orden de Richard) — todos los países. En el panel de
 * comercios no se le hace aceptar nada al comercio para leer una foto: solo una línea que informa.
 * Estas pruebas reemplazan a las de C-PERMISO-IA-COMERCIO-QUITAR del panel, que afirmaban lo contrario
 * (la fila para quitar un permiso que en la web ya no se pide).
 */
describe('C-COMERCIO-FOTO-SIN-PERMISO: el panel informa con una línea y no pide permiso', () => {
  it('la línea dice cómo se procesa la foto y enlaza a la política, en español y en inglés', () => {
    const { unmount } = render(<LineaFotoIa idioma="es" />);
    expect(screen.getByTestId('linea-foto-ia')).toHaveTextContent(
      /un proveedor externo la procesa/,
    );
    expect(screen.getByRole('link', { name: 'Privacidad' })).toHaveAttribute(
      'href',
      'https://divoox.com/es/privacy',
    );
    unmount();
    render(<LineaFotoIa idioma="en" />);
    expect(screen.getByTestId('linea-foto-ia')).toHaveTextContent(
      /an outside provider processes it/,
    );
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute(
      'href',
      'https://divoox.com/privacy',
    );
  });

  it('en el panel no queda ventana, ni botones de sí o no, ni llamada al permiso', () => {
    for (const archivo of ['PermisoIaFoto.tsx', 'Productos.tsx']) {
      const fuente = readFileSync(new URL(archivo, import.meta.url), 'utf8');
      expect(fuente).not.toMatch(/permiso-ia-si|permiso-ia-no|permiso-ia-quitar|\/permiso-ia/);
      expect(fuente).not.toMatch(/usePermisoIaFoto|FilaPermisoIaFoto|\.asegurar\(/);
    }
  });
});
