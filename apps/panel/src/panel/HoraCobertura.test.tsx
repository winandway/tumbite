import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HoraCobertura } from './HoraCobertura';

/** C-ZONA-HORA-ESTADO (26 dic 2026): corregir la hora, el radio o el punto sin pisar lo demás. */
const HUNTSVILLE = {
  id: 'US-HUNTSVILLE',
  pais: 'US',
  region: 'AL',
  lat: 34.73,
  lng: -86.59,
  radioKm: 12,
  zonaHoraria: 'America/New_York',
};

function pintar(zona = HUNTSVILLE) {
  const cuerpos: unknown[] = [];
  vi.stubGlobal('fetch', async (_: string, init?: RequestInit) => {
    cuerpos.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ ok: true }));
  });
  render(<HoraCobertura zona={zona} cuenta="emp-1" idioma="es" alGuardar={async () => {}} />);
  return cuerpos;
}

describe('C-ZONA-HORA-ESTADO · la hora y la cobertura en la tarjeta', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('avisa que la hora no es la de su estado, y corregirla manda solo la hora', async () => {
    const cuerpos = pintar();
    expect(screen.getByText(/Por su estado debería ser America\/Chicago/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Corregir hora o cobertura' }));
    await userEvent.type(screen.getByLabelText('Zona horaria'), 'America/Chicago');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() =>
      expect(cuerpos).toEqual([
        { id: 'US-HUNTSVILLE', pais: 'US', zonaHoraria: 'America/Chicago' },
      ]),
    );
  });

  it('una hora que no existe se dice en la casilla y no se manda', async () => {
    const cuerpos = pintar();
    await userEvent.click(screen.getByRole('button', { name: 'Corregir hora o cobertura' }));
    await userEvent.type(screen.getByLabelText('Zona horaria'), 'America/Huntsville');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esa zona horaria no existe');
    expect(cuerpos).toEqual([]);
  });

  it('en un estado de dos horas pide confirmar; con la hora de su estado no dice nada', () => {
    pintar({ ...HUNTSVILLE, id: 'US-FL-MIAMI', region: 'FL', lat: 25.76, lng: -80.19 });
    expect(screen.getByText(/dos zonas horarias/)).toBeInTheDocument();
    // Pensacola guardada con la hora del este: cerca de la línea se sugiere, no se afirma.
    pintar({ ...HUNTSVILLE, id: 'US-FL-OTRA', region: 'FL', lat: 30.42, lng: -87.22 });
    expect(screen.getByText(/podría ser America\/Chicago/)).toBeInTheDocument();
    pintar({ ...HUNTSVILLE, id: 'US-AL-OTRA', zonaHoraria: 'America/Chicago' });
    expect(screen.queryByText(/debería ser/)).toBeNull();
  });
});
