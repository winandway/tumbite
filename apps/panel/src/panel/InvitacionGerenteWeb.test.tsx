import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PuertaCiudad } from './PuertaCiudad';

/**
 * C-CANDIDATO-GERENTE (15 dic 2026) — todos los países. En la web, la cuenta cuya ciudad no tiene
 * servicio (o no tiene Gerente de Zona) ve las gracias y la invitación a ser el Gerente de Zona, con
 * el enlace al formulario. Nunca «no hay servicio» ni «no hay gerente». «Ahora no» no la repite.
 * Comprobado en ROJO: sin leer `invitarGerente`, la cuenta pasaba directo a su panel sin invitación.
 */
function servidor() {
  vi.stubGlobal(
    'fetch',
    async () =>
      new Response(
        JSON.stringify({
          lugar: { pais: 'US', estado: 'MI', ciudad: 'Novi' },
          zona: null,
          enEspera: true,
          lugarEscrito: 'Novi, Michigan',
          falta: false,
          invitarGerente: { motivo: 'sin_servicio', zona: 'Novi' },
        }),
        { status: 200 },
      ),
  );
}

describe('C-CANDIDATO-GERENTE · invitación a ser Gerente de Zona en la web', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('da las gracias, invita y enlaza al formulario; «Ahora no» deja pasar y no vuelve', async () => {
    window.localStorage.clear();
    servidor();
    const { unmount } = render(
      <PuertaCiudad activa negocio={false} idioma="en">
        <p>My panel</p>
      </PuertaCiudad>,
    );
    const tarjeta = await screen.findByTestId('invitacion-gerente');
    expect(tarjeta.textContent).toContain('Thanks for signing up!');
    expect(tarjeta.textContent).toContain('Novi');
    expect(tarjeta.textContent ?? '').not.toMatch(/no service|no manager|coming soon|beta/i);
    expect(screen.getByTestId('invitacion-gerente-abrir').getAttribute('href')).toBe(
      '/zone-managers?zona=Novi',
    );
    await userEvent.click(screen.getByTestId('invitacion-gerente-ahora-no'));
    expect(await screen.findByText('My panel')).toBeTruthy();
    unmount();
    render(
      <PuertaCiudad activa negocio={false} idioma="en">
        <p>My panel</p>
      </PuertaCiudad>,
    );
    expect(await screen.findByText('My panel')).toBeTruthy();
    expect(screen.queryByTestId('invitacion-gerente')).toBeNull();
  });

  it('C-INVITACION-SIN-EMPUJAR: al volver a entrar, la invitación no tapa el panel de la persona', async () => {
    // Rojo comprobado: con la invitación a pantalla completa, un restaurante no llegaba a «Mis
    // repartidores» hasta tocar «Ahora no» (recorrido de las novedades del 10 nov).
    window.localStorage.clear();
    servidor();
    render(
      <PuertaCiudad activa negocio idioma="en">
        <p>My panel</p>
      </PuertaCiudad>,
    );
    expect(await screen.findByTestId('invitacion-gerente')).toBeTruthy();
    expect(screen.getByText('My panel')).toBeTruthy();
  });

  it('en español enlaza a la página en español', async () => {
    window.localStorage.clear();
    servidor();
    render(
      <PuertaCiudad activa negocio={false} idioma="es">
        <p>Mi panel</p>
      </PuertaCiudad>,
    );
    expect((await screen.findByTestId('invitacion-gerente')).textContent).toContain(
      '¡Gracias por registrarte!',
    );
    expect(screen.getByTestId('invitacion-gerente-abrir').getAttribute('href')).toBe(
      '/es/zone-managers?zona=Novi',
    );
  });
});
