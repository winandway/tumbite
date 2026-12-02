import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { LANZAMIENTOS, problemasLanzamiento } from './datosLanzamientos';
import { Lanzamientos } from './Lanzamientos';

/**
 * C-PORTADA-LANZAMIENTOS (1 dic 2026, orden de Richard por Gerencia): Tucaní se lanza el 12 de
 * diciembre con Heriberto Montes como Gerente de Zona; su tarjeta lleva su nombre y «Únete a su
 * equipo», que abre su página /join/EQUIPOKHX. Solo los servicios abiertos en Tucaní.
 */
describe('C-PORTADA-LANZAMIENTOS · Tucaní con su Gerente de Zona', () => {
  it('Tucaní llega el 12 de diciembre con Moto, Carro, Envíos y Comida (Carro abierto el 2 dic, orden de Richard)', () => {
    const t = LANZAMIENTOS.find((l) => l.id === 'tucani');
    expect(t).toMatchObject({ pais: 'VE', fecha: '2026-12-12' });
    expect(t?.servicios).toEqual(['moto', 'carro', 'envios', 'comida']);
    expect(t?.gerente).toEqual({ nombre: 'Heriberto Montes', codigo: 'EQUIPOKHX' });
  });

  it('la tarjeta dice quién es el Gerente de Zona y lleva a unirse a su equipo, en los dos idiomas', () => {
    for (const [idioma, gerente, unete] of [
      ['es', 'Gerente de Zona: Heriberto Montes', 'Únete a su equipo'],
      ['en', 'Zone Manager: Heriberto Montes', 'Join their team'],
    ] as const) {
      const { unmount } = render(<Lanzamientos idioma={idioma} hoy="2026-12-01" />);
      const tarjeta = screen.getByTestId('lanzamiento-tucani');
      expect(within(tarjeta).getByText(gerente)).toBeInTheDocument();
      expect(within(tarjeta).getByRole('link', { name: unete })).toHaveAttribute(
        'href',
        '/join/EQUIPOKHX',
      );
      unmount();
    }
  });

  it('Ciudad Guayana lleva a su Gerente de Zona Yuswaldo Silva y su página /join/EQUIPOYBH', () => {
    render(<Lanzamientos idioma="es" hoy="2026-12-01" />);
    const tarjeta = screen.getByTestId('lanzamiento-ciudad-guayana');
    expect(within(tarjeta).getByText('Gerente de Zona: Yuswaldo Silva')).toBeInTheDocument();
    expect(within(tarjeta).getByRole('link', { name: 'Únete a su equipo' })).toHaveAttribute(
      'href',
      '/join/EQUIPOYBH',
    );
  });

  it('un código mal escrito no pasa', () => {
    const t = LANZAMIENTOS.find((l) => l.id === 'tucani');
    if (!t) throw new Error('sin Tucaní');
    expect(
      problemasLanzamiento({ ...t, gerente: { nombre: 'X', codigo: 'equipo khx' } }),
    ).toContain('gerente: nombre y código (letras y números en mayúscula)');
  });
});
