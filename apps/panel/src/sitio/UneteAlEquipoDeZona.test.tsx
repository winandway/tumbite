import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UneteAlEquipoDeZona } from './UneteAlEquipoDeZona';

/**
 * C-MODELO-GERENTE-ZONA (30 nov 2026): /register-line ya no registra líneas con jefe; invita a unirse al
 * equipo del Gerente de Zona, en los dos idiomas, sin prometer código, QR ni control propio.
 */
describe('C-MODELO-GERENTE-ZONA · /register-line invita a unirse al Gerente de Zona', () => {
  it('la ruta muestra la invitación mientras la bandera esté apagada', () => {
    const app = readFileSync(join(import.meta.dirname, '..', 'App.tsx'), 'utf8');
    expect(app).toMatch(
      /LINEAS_CON_JEFE_ACTIVAS \? \(\s*<RegistraLinea idioma=\{idioma\} \/>\s*\) : \(\s*<UneteAlEquipoDeZona idioma=\{idioma\} \/>/,
    );
  });
  it.each(['es', 'en'] as const)(
    '(%s) dice Gerente de Zona y no promete control de la línea',
    (idioma) => {
      const { container } = render(<UneteAlEquipoDeZona idioma={idioma} />);
      const texto = container.textContent ?? '';
      expect(texto).toMatch(idioma === 'es' ? /Gerente de Zona/ : /Zone Manager/);
      expect(texto).not.toMatch(
        /líder de la línea|tu línea|aceptas|tu QR|line leader|your line|you accept/i,
      );
      expect(
        screen
          .getByRole('link', {
            name: idioma === 'es' ? 'Crear mi cuenta de conductor' : 'Create my driver account',
          })
          .getAttribute('href'),
      ).toBe('/driver/');
    },
  );
});
