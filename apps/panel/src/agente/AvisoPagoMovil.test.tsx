import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AvisoPagoMovilPanel, RUTA_DATOS_EQUIPO } from './AvisoPagoMovil';

/**
 * C-PAGO-MOVIL-QUIEN-ATIENDE en el panel del Gerente: si sus conductores no tienen a quién pagarle, el
 * aviso sale arriba con lo que tiene que hacer quien entró; sin aviso del servidor, no sale nada.
 */
afterEach(cleanup);

describe('C-PAGO-MOVIL-QUIEN-ATIENDE · aviso del panel', () => {
  it('el Gerente de Zona ve que sus conductores no pueden recargar y el botón a «Datos para mi equipo»', () => {
    render(<AvisoPagoMovilPanel idioma="es" aviso="zona" />);
    expect(screen.getByRole('alert').textContent).toContain(
      'Tus conductores no pueden recargar por pago móvil',
    );
    const boton = screen.getByTestId('agente-aviso-pago-movil-cargar');
    expect(boton.getAttribute('href')).toBe(RUTA_DATOS_EQUIPO);
    expect(boton.textContent).toBe('Cargar mi pago móvil');
  });

  it('la Gerente de Operaciones que atiende va a «Mi perfil»', () => {
    const alAbrir = vi.fn();
    render(<AvisoPagoMovilPanel idioma="es" aviso="operador_atiende" alAbrirPerfil={alAbrir} />);
    fireEvent.click(screen.getByTestId('agente-aviso-pago-movil-perfil'));
    expect(alAbrir).toHaveBeenCalledOnce();
  });

  it('otro del equipo ve que se lo pida a su Gerente de Zona, sin botón', () => {
    render(<AvisoPagoMovilPanel idioma="en" aviso="operador" />);
    expect(screen.getByRole('alert').textContent).toContain('Ask your Zone Manager');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('sin aviso del servidor no dibuja nada', () => {
    const { container } = render(<AvisoPagoMovilPanel idioma="es" aviso={null} />);
    expect(container.innerHTML).toBe('');
  });
});
