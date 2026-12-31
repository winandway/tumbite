// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pedir = vi.hoisted(() => vi.fn());
vi.mock('./zonaPanel', () => ({ pedir }));
const { LoNuevoDriver } = await import('./LoNuevoDriver');

/** C-LO-NUEVO-EN-TU-APP — todos los países. El Gerente copia a su grupo lo mismo que ven sus conductores. */
const texto =
  'Lo nuevo en Divoox Driver 0.1.249\n\nCambio uno.\nDónde está: En Inicio.\n\nCambio dos.';
const copiar = vi.fn();
beforeEach(() => {
  copiar.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: copiar },
    configurable: true,
  });
  pedir.mockReset().mockResolvedValue({ novedad: { version: '0.1.249', texto } });
});
afterEach(cleanup);

describe('C-LO-NUEVO-EN-TU-APP · el Gerente de Zona', () => {
  it('ve el texto y copia exactamente eso', async () => {
    render(<LoNuevoDriver idioma="es" />);
    await screen.findByText('Lo nuevo en Divoox Driver 0.1.249');
    expect(screen.getByTestId('gerente-lo-nuevo-driver').textContent).toContain('Cambio dos.');
    fireEvent.click(screen.getByRole('button', { name: 'Copiar para mi grupo' }));
    await screen.findByRole('button', { name: 'Copiado' });
    expect(copiar).toHaveBeenCalledExactlyOnceWith(texto);
  });
  it('si no se pudo copiar, se dice', async () => {
    copiar.mockRejectedValue(new Error('no'));
    render(<LoNuevoDriver idioma="en" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Copy for my group' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Couldn’t copy');
  });
  it('sin novedad o sin red no ocupa lugar', async () => {
    pedir.mockResolvedValueOnce({ novedad: null }).mockRejectedValueOnce(new Error('sin red'));
    for (let i = 0; i < 2; i++) {
      render(<LoNuevoDriver idioma="es" />);
      await waitFor(() => expect(pedir).toHaveBeenCalledTimes(i + 1));
      expect(screen.queryByTestId('gerente-lo-nuevo-driver')).toBeNull();
      cleanup();
    }
  });
  it('está en el Inicio de su panel, solo para el Gerente de Zona', () => {
    const agente = readFileSync(join(__dirname, 'Agente.tsx'), 'utf8');
    expect(agente).toContain('{equipo?.esGerente ? <LoNuevoDriver idioma={idioma} /> : null}');
  });
});
