import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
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

it.each(['es', 'en'] as const)(
  'al día siguiente queda el acceso a Gerente de Zona en %s',
  (idioma) => {
    render(
      <Lanzamientos
        idioma={idioma}
        hoy="2026-12-13"
        lista={LANZAMIENTOS.filter((l) => l.fecha === '2026-12-12')}
      />,
    );
    expect(screen.queryByTestId('lanzamiento-tucani')).toBeNull();
    expect(screen.queryByTestId('lanzamiento-ciudad-guayana')).toBeNull();
    expect(screen.getByTestId('boton-gerente')).toHaveAttribute(
      'href',
      idioma === 'es' ? '/es/zone-managers' : '/zone-managers',
    );
    expect(screen.getByTestId('lanzamientos')).toHaveAccessibleName(/Gerente de Zona|Zone Manager/);
  },
);

it('una portada abierta vence al cambiar el día en Caracas', () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date('2026-12-13T03:59:59Z'));
    const { unmount } = render(<Lanzamientos idioma="es" />);
    expect(screen.getByTestId('lanzamiento-tucani')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByTestId('lanzamiento-tucani')).toBeNull();
    expect(screen.getByTestId('boton-gerente')).toBeInTheDocument();
    unmount();
  } finally {
    vi.useRealTimers();
  }
});
