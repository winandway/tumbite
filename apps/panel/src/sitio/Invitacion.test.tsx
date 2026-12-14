import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
 * C-ENLACE-INVITA-SOLO (14 dic 2026, orden de Richard por Gerencia) — todos los países. La página del
 * enlace ya no pide escribir ningún código: deja la invitación guardada (cookie de divoox.com) y los
 * botones de Google Play la llevan a la app (Install Referrer). El primero siempre es crear la cuenta
 * en la web, que sirve también en iPhone. El equipo de un Gerente ofrece además registrar un comercio.
 */
describe('C-ENLACE-INVITA-SOLO · la página del enlace guarda la invitación y no muestra códigos', () => {
  afterEach(() => {
    document.cookie = 'divoox_invitacion=; Path=/; Max-Age=0';
    window.history.replaceState(null, '', '/');
  });
  it('sin «escribe este código»: la invitación queda guardada y viaja en el enlace de la tienda', async () => {
    servir({ codigo: 'EJEMPLO05', nombre: 'Ana', equipo: null, ciudad: null });
    render(<Invitacion idioma="es" codigo="EJEMPLO05" />);
    expect((await screen.findByTestId('invitacion-guardada')).textContent).toBe(
      'No tienes que escribir ningún código: tu invitación ya quedó guardada.',
    );
    expect(document.body.textContent).not.toMatch(/escribe este código|Código de invitación/);
    expect(screen.queryByTestId('invitacion-codigo')).toBeNull();
    expect(document.cookie).toContain('divoox_invitacion=EJEMPLO05');
    expect(screen.getByTestId('invitacion-web-cliente').getAttribute('href')).toBe('/app/');
    expect(screen.getByTestId('invitacion-bajar-cliente').getAttribute('href')).toContain(
      'referrer=invitacion%3DEJEMPLO05',
    );
    expect(screen.getByTestId('invitacion-bajar-driver').getAttribute('href')).toContain(
      'referrer=invitacion%3DEJEMPLO05',
    );
  });
  it('en inglés tampoco se pide el código', async () => {
    servir({ codigo: 'EJEMPLO05', nombre: 'Ana', equipo: null, ciudad: null });
    render(<Invitacion idioma="en" codigo="EJEMPLO05" />);
    expect((await screen.findByTestId('invitacion-guardada')).textContent).toBe(
      'You don’t have to type any code: your invitation is already saved.',
    );
    expect(document.body.textContent).not.toMatch(/enter this code|Invitation code/);
  });
  it('el pasajero del conductor: crear su cuenta en la web o bajar Divoox con la invitación', async () => {
    window.history.replaceState(null, '', '/join/EJEMPLO06?para=cliente');
    servir({ codigo: 'EJEMPLO06', nombre: 'Ana', equipo: null, ciudad: null, deConductor: true });
    render(<Invitacion idioma="es" codigo="EJEMPLO06" />);
    expect((await screen.findByTestId('invitacion-web-cliente')).textContent).toBe(
      'Crear mi cuenta',
    );
    expect(screen.getByTestId('invitacion-bajar-cliente').getAttribute('href')).toContain(
      'referrer=invitacion%3DEJEMPLO06',
    );
    expect(screen.queryByText('Bajar Divoox Driver')).toBeNull();
  });
  it('el equipo de un Gerente ofrece también registrar un comercio', async () => {
    servir({
      codigo: 'EJEMPLO07',
      nombre: 'Ana',
      equipo: 'Equipo Ejemplo',
      ciudad: null,
      gerente: true,
    });
    render(<Invitacion idioma="es" codigo="EJEMPLO07" />);
    expect((await screen.findByTestId('invitacion-comercio')).getAttribute('href')).toBe(
      '/panel?registro=restaurante',
    );
  });
});

/**
 * C-SIN-EQUIPOS-DE-LINEA (14 dic 2026, Richard por Gerencia: «lo de los equipos sí hay que eliminarlo…
 * eso era lo de los mototaxis… no me gustó») — todos los países. Ningún enlace de invitación dice «Vas a
 * entrar al equipo…» ni «pedir entrar a la línea…». El Gerente de Zona sigue igual.
 */
describe('C-SIN-EQUIPOS-DE-LINEA', () => {
  it('la página del enlace no tiene textos de entrar a un equipo o a una línea', () => {
    const s = readFileSync(join(import.meta.dirname, 'Invitacion.tsx'), 'utf8');
    expect(s).not.toMatch(/Vas a entrar al equipo|pedir entrar a la línea|join the “|line\$\{/);
    expect(s).not.toMatch(/t\.linea|t\.equipo\(/);
    expect(s).toMatch(/gerente: \(n: string/);
  });
});
