import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { type TimbreConductor, TimbreBienvenidaLinea } from './TimbreBienvenida';

/**
 * C-TIMBRE-BIENVENIDA (18 dic 2026, Richard por Gerencia): en la ficha del conductor se ve «Timbre:
 * probado ✓ / falló / sin probar» con su fecha, la versión de su app y por qué falló.
 */
const base: TimbreConductor = {
  estado: 'verificado',
  en: '2026-12-18 15:00:09',
  segundos: 7,
  versionApp: '28.1.0',
  diagnostico: 'ok',
  intentos: 1,
  origen: 'bienvenida',
  canalOfertas: true,
};

describe('C-TIMBRE-BIENVENIDA en la ficha del panel', () => {
  it('probado: verde, con la fecha, los segundos y la versión de su app', () => {
    render(<TimbreBienvenidaLinea timbre={base} idioma="es" />);
    const p = screen.getByTestId('timbre-bienvenida');
    expect(p.textContent).toMatch(/^Timbre: Probado ✓ le llegó el .* y respondió en 7 s/);
    expect(p.textContent).toContain('app 28.1.0');
    expect(p.textContent).toContain('prueba de bienvenida');
    expect(p.querySelector('.insignia')?.getAttribute('data-tono')).toBe('hecho');
  });

  it('falló: rojo, con el porqué', () => {
    render(
      <TimbreBienvenidaLinea
        timbre={{
          ...base,
          estado: 'fallo',
          diagnostico: 'aviso_llego_sin_oferta',
          segundos: null,
          intentos: 3,
        }}
        idioma="es"
      />,
    );
    const p = screen.getByTestId('timbre-bienvenida');
    expect(p.textContent).toContain('Falló');
    expect(p.textContent).toContain('el aviso llegó pero la app no mostró la oferta');
    expect(p.textContent).toContain('3 intentos');
    expect(p.querySelector('.insignia')?.getAttribute('data-tono')).toBe('problema');
  });

  it('sin probar y en inglés', () => {
    render(
      <TimbreBienvenidaLinea
        timbre={{
          ...base,
          estado: 'sin_probar',
          en: null,
          diagnostico: null,
          intentos: 0,
          origen: null,
        }}
        idioma="en"
      />,
    );
    const p = screen.getByTestId('timbre-bienvenida');
    expect(p.textContent).toMatch(/^Ring test: Not tested/);
    expect(p.querySelector('.insignia')?.getAttribute('data-tono')).toBe('apagado');
  });

  it('sin dato (ficha vieja) no pinta nada, y va en la ficha de Verificaciones', () => {
    const { container } = render(<TimbreBienvenidaLinea timbre={undefined} idioma="es" />);
    expect(container.textContent).toBe('');
    expect(readFileSync(join(__dirname, 'KycSimple.tsx'), 'utf8')).toContain(
      '<TimbreBienvenidaLinea',
    );
  });
});
