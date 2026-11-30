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

/**
 * C-EQUIPO-GERENTE-DIRECTO (30 nov 2026, orden de Richard por Gerencia): la página del código de un
 * Gerente de Zona dice «Te unes al equipo de …, Gerente de Zona de Divoox», en español y en inglés,
 * nunca «línea» ni «su líder te acepta». El nombre va como se escribe aunque la cuenta lo tenga en
 * mayúsculas.
 */
describe('C-EQUIPO-GERENTE-DIRECTO · la página del código de un Gerente de Zona', () => {
  const gerente = {
    codigo: 'EJEMPLO03',
    nombre: 'ANA',
    equipo: 'Equipo Ejemplo',
    ciudad: 'Ciudad Ejemplo',
    gerente: true,
    linea: false,
  };
  it('en español: «Te unes al equipo de Ana, Gerente de Zona de Divoox», sin «línea»', async () => {
    servir(gerente);
    render(<Invitacion idioma="es" codigo="EJEMPLO03" />);
    const p = await screen.findByTestId('invitacion-equipo');
    expect(p.textContent).toContain(
      'Te unes al equipo de Ana, Gerente de Zona de Divoox en Ciudad Ejemplo',
    );
    expect(document.body.textContent).not.toMatch(/línea|te acepta/i);
    expect(document.body.textContent).toContain('Ana te invitó a Divoox.');
  });
  it('en inglés: «You join the team of Ana, Divoox Zone Manager», sin «line»', async () => {
    servir(gerente);
    render(<Invitacion idioma="en" codigo="EJEMPLO03" />);
    const p = await screen.findByTestId('invitacion-equipo');
    expect(p.textContent).toContain(
      'You join the team of Ana, Divoox Zone Manager in Ciudad Ejemplo',
    );
    expect(document.body.textContent).not.toMatch(/\bline\b|accepts you/i);
  });
});
