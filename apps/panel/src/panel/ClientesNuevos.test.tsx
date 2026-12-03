import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { ClientesNuevos } from './ClientesNuevos';
import { CLIENTES_NUEVOS_EJEMPLO } from './clientesNuevosEjemplo';

/**
 * C-CLIENTES-PANEL (1 dic 2026, Richard por Gerencia): arriba de «Clientes», los contadores (hoy, ayer,
 * esta semana, este mes, mes pasado) y cada cliente nuevo con su ciudad, origen, celular confirmado,
 * sus 5 USD (fecha o motivo), activo y primer pedido.
 */
describe('C-CLIENTES-PANEL en el panel', () => {
  it('muestra los cinco contadores y cada cliente con todo lo pedido', () => {
    render(<ClientesNuevos base="/panel/x" idioma="es" datosFijos={CLIENTES_NUEVOS_EJEMPLO} />);
    const caja = screen.getByTestId('clientes-nuevos');
    for (const t of ['Hoy', 'Ayer', 'Esta semana', 'Este mes', 'Mes pasado'])
      expect(within(caja).getAllByText(t).length).toBeGreaterThan(0);
    const [ciudad, sinCiudad] = screen.getAllByTestId('cliente-ciudad') as [
      HTMLElement,
      HTMLElement,
    ];
    expect(ciudad.textContent).toBe('Ciudad de EjemploHoy8Ayer3Esta semana11Este mes8Mes pasado4');
    expect(sinCiudad.textContent).toContain('Pueblo de Ejemplo · sin servicio');
    const filas = screen.getAllByTestId('cliente-nuevo');
    expect(filas).toHaveLength(3);
    const [ana, luis, sara] = filas as [HTMLElement, HTMLElement, HTMLElement];
    expect(ana.textContent).toContain('Ciudad de Ejemplo');
    expect(ana.textContent).toContain('Anuncio de Meta');
    expect(ana.textContent).toContain('Bono de bienvenida: 5 USD entregado el 1 dic 2026');
    expect(ana.textContent).toContain('Primer pedido: 1 dic · 10:40 p. m.');
    expect(within(ana).getByTestId('marca-celular-si')).toBeTruthy();
    expect(within(ana).getByTestId('cliente-activo').textContent).toBe('Activo');
    expect(ana.querySelector('a')?.getAttribute('href')).toBe('/panel/x/customers/cli-1');
    expect(luis.textContent).toContain('Le llega apenas confirme su celular con el código.');
    expect(luis.textContent).toContain('Sin pedidos todavía');
    expect(within(luis).getByTestId('marca-celular-no')).toBeTruthy();
    // Ana y Luis entraron «hoy» (1 dic); Sara, el 30 nov.
    expect(within(ana).getByTestId('cliente-nuevo-hoy').textContent).toBe('Nuevo hoy');
    expect(within(luis).queryByTestId('cliente-nuevo-hoy')).toBeTruthy();
    expect(within(sara).queryByTestId('cliente-nuevo-hoy')).toBeNull();
    expect(sara.textContent).toContain('Código de Gerente');
    expect(sara.textContent).toContain('Pueblo de Ejemplo · sin servicio');
    expect(sara.textContent).toContain('Ese celular ya lo recibió en otra cuenta');
    expect(within(sara).getByTestId('cliente-activo').textContent).toBe('Suspendido');
  });

  it('en inglés, todo en inglés', () => {
    render(<ClientesNuevos base="/panel/x" idioma="en" datosFijos={CLIENTES_NUEVOS_EJEMPLO} />);
    const caja = screen.getByTestId('clientes-nuevos');
    expect(caja.textContent).toContain('New customers');
    expect(caja.textContent).toContain('Meta ad');
    expect(caja.textContent).toContain('It arrives as soon as they confirm their phone');
    expect(caja.textContent).not.toMatch(/Hoy|Directo|Sin pedidos/);
  });

  it('C-CLIENTES-CIUDAD-REAL: alarma si entra alguien sin ningún dato de ciudad', () => {
    render(
      <ClientesNuevos
        base="/panel/x"
        idioma="es"
        datosFijos={{ ...CLIENTES_NUEVOS_EJEMPLO, sinCiudad7d: 2 }}
      />,
    );
    expect(screen.getByTestId('alarma-sin-ciudad').textContent).toContain(
      '2 clientes nuevos de esta semana sin ningún dato de ciudad',
    );
  });
});
