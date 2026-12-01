import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { CabeceraFicha, iniciales } from './CabeceraFicha';

// C-FICHA-CABECERA: correo y teléfono completos con copiar; si llegan tapados, nunca se copia lo tapado.
describe('C-FICHA-CABECERA · la cabecera fija', () => {
  const base = {
    id: 'u1',
    tipo: 'repartidor' as const,
    nombre: 'Valeria Ríos',
    detalle: 'US-MIA-000001 · Miami · Conductor',
    foto: null,
    luz: null,
    idioma: 'es' as const,
  };

  it('sin foto salen las iniciales', () => {
    render(<CabeceraFicha {...base} correo="valeria@ejemplo.com" telefono="+13055550111" />);
    expect(screen.getByText('VR')).toBeInTheDocument();
    expect(iniciales('  ana  ')).toBe('A');
  });

  it('el dato tapado no trae «Copiar»: va con «Ver dato»', () => {
    render(<CabeceraFicha {...base} correo="v···@ejemplo.com" telefono="" />);
    const correo = screen.getByTestId('cabecera-correo');
    expect(within(correo).queryByRole('button', { name: /Copiar/ })).toBeNull();
    expect(correo).toHaveTextContent('v···@ejemplo.com');
    expect(screen.getByTestId('cabecera-telefono')).toHaveTextContent('Sin teléfono');
  });

  it('el dato completo trae «Copiar»', () => {
    render(<CabeceraFicha {...base} correo="valeria@ejemplo.com" telefono="+13055550111" />);
    expect(screen.getByRole('button', { name: 'Copiar el correo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copiar el teléfono' })).toBeInTheDocument();
  });
});
