import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FirmaContrato } from './FirmaContrato';

/**
 * C-CONTRATO-FIRMA (6 dic 2026) — todos los países. La página donde el Gerente de Zona firma. El
 * guion de capturas encontró que un celular escrito o pegado con espacios («+1 248 555 0142») no
 * dejaba firmar: «Usa solo números». Como en el resto de los formularios (alEscribir), la casilla se
 * queda solo con los números y el «+», y el aviso de formato no culpa a la persona por un espacio.
 */
const TOKEN = 'A'.repeat(43);
const CONTRATO = {
  estado: 'visto',
  plantilla: 'gerente-zona',
  idioma: 'en',
  gerenteNombre: 'Jordan Miller',
  paisIso: 'US',
  texto: '# ZONE MANAGER AGREEMENT\n\n## 1. Purpose and scope\n\nSample text.',
  huella: 'a'.repeat(64),
  firmadoEn: null,
  firmaNombre: null,
  contrafirmadoEn: null,
};

describe('C-CONTRATO-FIRMA · página para firmar', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(JSON.stringify({ contrato: CONTRATO }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('muestra el contrato con el nombre del Gerente de Zona', async () => {
    render(<FirmaContrato token={TOKEN} idioma="en" />);
    expect(await screen.findByText('Prepared for Jordan Miller')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'ZONE MANAGER AGREEMENT' })).toBeTruthy();
  });

  it('el celular con espacios se guarda solo con números y no da error de formato', async () => {
    render(<FirmaContrato token={TOKEN} idioma="en" />);
    const celular = await screen.findByLabelText('Mobile number');
    await userEvent.type(celular, '+1 248 555 0142');
    expect((celular as HTMLInputElement).value).toBe('+12485550142');
    await userEvent.click(screen.getByRole('button', { name: 'Sign' }));
    expect(screen.queryByText('Use numbers only.')).toBeNull();
    expect(celular.getAttribute('aria-invalid')).toBe('false');
  });
});
