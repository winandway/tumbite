import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PuertaCiudad } from './PuertaCiudad';

/**
 * C-GERENTE-SOLO-EN-LA-PAGINA (23 dic 2026, orden de Richard por Gerencia) — todos los países. En la web
 * con sesión nadie recibe la invitación a ser Gerente de Zona, aunque un servidor viejo la mande. Quien
 * espera su ciudad lee un mensaje amable, sin tapar su pantalla. Vista en ROJO con la puerta de antes.
 */
function servidor(cambios: object = {}) {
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
          ...cambios,
        }),
        { status: 200 },
      ),
  );
}
const abrir = (idioma: 'es' | 'en', negocio = false) =>
  render(
    <PuertaCiudad activa negocio={negocio} idioma={idioma}>
      <p>My panel</p>
    </PuertaCiudad>,
  );
const INVITA = /gerente|manager|no hay servicio|no service|not in|todavía no/i;

describe('C-GERENTE-SOLO-EN-LA-PAGINA · la web con sesión', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('quien espera su ciudad lee el mensaje amable encima de su panel; «Entendido» no lo repite', async () => {
    servidor();
    const { unmount } = abrir('en', true);
    const aviso = await screen.findByTestId('espera-ciudad');
    expect(aviso.textContent).toContain('You’re one of the first in Novi.');
    expect(aviso.textContent).toContain('We’ll let you know as soon as we arrive.');
    expect(aviso.textContent ?? '').not.toMatch(INVITA);
    expect(aviso.querySelector('a')).toBeNull();
    // C-INVITACION-SIN-EMPUJAR: el panel está a la vista, no detrás de una pantalla.
    expect(screen.getByText('My panel')).toBeTruthy();
    expect(screen.queryByTestId('invitacion-gerente')).toBeNull();
    await userEvent.click(screen.getByTestId('espera-ciudad-entendido'));
    expect(screen.queryByTestId('espera-ciudad')).toBeNull();
    unmount();
    abrir('en', true);
    expect(await screen.findByText('My panel')).toBeTruthy();
    expect(screen.queryByTestId('espera-ciudad')).toBeNull();
  });

  it('en español también', async () => {
    servidor();
    abrir('es');
    const aviso = await screen.findByTestId('espera-ciudad');
    expect(aviso.textContent).toContain(
      'Eres de los primeros en Novi. Te avisamos apenas lleguemos.',
    );
    expect(aviso.textContent ?? '').not.toMatch(INVITA);
  });

  it('con servicio y sin Gerente en su zona entra directo, sin ningún aviso', async () => {
    servidor({
      zona: { id: 'z', nombre: 'Novi' },
      enEspera: false,
      invitarGerente: { motivo: 'sin_gerente', zona: 'Novi' },
    });
    abrir('es');
    expect(await screen.findByText('My panel')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByTestId('invitacion-gerente')).toBeNull();
  });

  it('ninguna pantalla con sesión enlaza a la página de Gerentes ni ofrece el cargo', () => {
    const malos = (readdirSync(import.meta.dirname, { recursive: true }) as string[])
      // `Super…` es el panel del equipo: ahí se revisan las postulaciones, nadie se postula.
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.|(^|\/)Super[A-Z]/.test(f))
      .filter((f) =>
        /mensajeInvitacionGerente|PAGINAS\.zoneManagers|zone-managers\?zona|puedes ser el Gerente|sé (el )?Gerente de Zona|(be|become) (the|a) Zone Manager/i.test(
          readFileSync(join(import.meta.dirname, f), 'utf8')
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/^\s*\/\/.*$/gm, ''),
        ),
      );
    expect(malos).toEqual([]);
  });
});
