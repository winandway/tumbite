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

/**
 * C-REFERIDOS-CLIENTES-CONDUCTOR (8 dic 2026) — todos los países. El enlace de «Invita a tus clientes»
 * de Driver (`/join/<código>?para=cliente`) le habla al pasajero y lleva SOLO a la app de pedir: si
 * mostrara Driver, el pasajero se registraría como conductor y el conductor no ganaría nada.
 */
describe('C-REFERIDOS-CLIENTES-CONDUCTOR · el enlace del conductor para sus pasajeros', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));
  it('con ?para=cliente: «conductor de Divoox te invitó», solo la app de pedir', async () => {
    window.history.replaceState(null, '', '/join/EJEMPLO04?para=cliente');
    servir({ codigo: 'EJEMPLO04', nombre: 'ANA', equipo: null, ciudad: null, deConductor: true });
    render(<Invitacion idioma="es" codigo="EJEMPLO04" />);
    const de = await screen.findByTestId('invitacion-de');
    expect(de.textContent).toBe(
      'Ana, conductor de Divoox, te invitó a pedir tus viajes en Divoox.',
    );
    expect(screen.getByTestId('invitacion-bajar-cliente').textContent).toBe('Bajar Divoox');
    expect(screen.queryByText('Bajar Divoox Driver')).toBeNull();
  });
  it('el mismo código sin ?para=cliente sigue invitando a manejar o a pedir, como siempre', async () => {
    servir({ codigo: 'EJEMPLO04', nombre: 'Ana', equipo: null, ciudad: null, deConductor: true });
    render(<Invitacion idioma="en" codigo="EJEMPLO04" />);
    expect((await screen.findByTestId('invitacion-de')).textContent).toBe(
      'Ana invited you to Divoox.',
    );
    expect(screen.getByText('Get Divoox Driver')).toBeTruthy();
  });
});

/**
 * C-SOCIO-FLOTA (16 dic 2026): el enlace de un Socio de Flota es para manejar, con cualquier vehículo;
 * lleva a la cuenta de conductor con el código ya puesto, nunca a la app de pedir.
 */
describe('C-SOCIO-FLOTA · la página del código de un Socio de Flota', () => {
  const socio = {
    codigo: 'EJEMPLO04',
    nombre: 'Luis',
    equipo: null,
    ciudad: 'Ciudad Ejemplo',
    flota: true,
  };
  it('dice que entras a su flota y lleva a la cuenta de conductor', async () => {
    servir(socio);
    render(<Invitacion idioma="es" codigo="EJEMPLO04" />);
    expect((await screen.findByTestId('invitacion-flota')).textContent).toContain(
      'Entras a la flota de Luis, Fleet Partner de Divoox en Ciudad Ejemplo',
    );
    expect(screen.getByTestId('invitacion-web').getAttribute('href')).toBe(
      '/driver/?equipo=EJEMPLO04',
    );
    expect(screen.queryByText('Bajar Divoox')).toBeNull();
  });
  it('en inglés', async () => {
    servir(socio);
    render(<Invitacion idioma="en" codigo="EJEMPLO04" />);
    expect((await screen.findByTestId('invitacion-flota')).textContent).toContain(
      'You join the fleet of Luis, Fleet Partner of Divoox',
    );
  });
});
