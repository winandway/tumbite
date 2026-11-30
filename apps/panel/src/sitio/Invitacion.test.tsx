import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Invitacion } from './Invitacion';

/**
 * C-EQUIPO-JOIN-WEB (29 nov 2026, el equipo de Yuswaldo en cero) — todos los países. La página del
 * enlace de un equipo ofrecía también la app de pedir: una persona invitada a manejar se registró como
 * cliente y su código se perdió. Con el código de un equipo, la página solo lleva a la cuenta de
 * conductor (en la web con el código ya puesto, o bajando Driver).
 */
afterEach(() => vi.unstubAllGlobals());

function servir(invitacion: Record<string, unknown>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ invitacion }), { status: 200 })),
  );
}

describe('C-EQUIPO-JOIN-WEB · la página del enlace de invitación', () => {
  it('con el código de un equipo: crear la cuenta de conductor en la web, sin la app de pedir', async () => {
    servir({ codigo: 'EJEMPLO01', nombre: 'Ana', equipo: 'Equipo Ejemplo', ciudad: null });
    render(<Invitacion idioma="es" codigo="EJEMPLO01" />);
    const web = await screen.findByTestId('invitacion-web');
    expect(web.getAttribute('href')).toBe('/driver/?equipo=EJEMPLO01');
    expect(screen.queryByText('Bajar Divoox')).toBeNull();
    expect(screen.getByText('Bajar Divoox Driver')).toBeTruthy();
  });
  it('con el código personal de alguien: las dos apps, como siempre', async () => {
    servir({ codigo: 'EJEMPLO02', nombre: 'Ana', equipo: null, ciudad: null });
    render(<Invitacion idioma="es" codigo="EJEMPLO02" />);
    expect(await screen.findByText('Bajar Divoox')).toBeTruthy();
    expect(screen.queryByTestId('invitacion-web')).toBeNull();
  });
});
