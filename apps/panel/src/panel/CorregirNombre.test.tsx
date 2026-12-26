import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CorregirNombre } from './CorregirNombre';

/**
 * C-CORREGIR-NOMBRE (26 dic 2026, Richard por Gerencia): la ficha de verificación no tenía cómo
 * corregir un nombre mal escrito. El formulario trae el nombre de ahora, pide motivo, confirma en el
 * mismo formulario (sin ventanas del navegador) y dice si el nombre nuevo ya cuadra con el documento.
 */
const MAL = 'Andrés Peres Rondón';
const BIEN = 'Andrés Pérez Rondón';
const ESTADO = {
  nombre: MAL,
  documento: { leido: 'PEREZ RONDON ANDRES', cuadra: false },
  historial: [],
};

function servidor(respuesta: Record<string, unknown> = {}) {
  const envios: unknown[] = [];
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    if (!init?.method || init.method === 'GET') return new Response(JSON.stringify(ESTADO));
    envios.push(JSON.parse(String(init.body)));
    return new Response(
      JSON.stringify({
        ok: true,
        nombre: BIEN,
        documento: { leido: 'PEREZ RONDON ANDRES', cuadra: true },
        avisado: true,
        robotAprobo: false,
        ...respuesta,
      }),
    );
  });
  return envios;
}

describe('C-CORREGIR-NOMBRE: corregir el nombre desde la ficha de verificación', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('trae el nombre de ahora, exige motivo, confirma en el mismo formulario y dice si ya cuadra', async () => {
    const envios = servidor();
    const confirmar = vi.fn(() => true);
    vi.stubGlobal('confirm', confirmar);
    const alCorregir = vi.fn();
    render(
      <CorregirNombre
        id="u1"
        nombre={MAL}
        idioma="es"
        alCerrar={() => undefined}
        alCorregir={alCorregir}
      />,
    );
    const campo = screen.getByLabelText('Nombre y apellido');
    expect(campo).toHaveValue(MAL);
    await waitFor(() =>
      expect(screen.getByTestId('corregir-nombre-documento')).toHaveTextContent(
        'PEREZ RONDON ANDRES',
      ),
    );
    // El mismo nombre no es una corrección.
    await userEvent.type(screen.getByLabelText(/Motivo/), 'Una letra cambiada');
    await userEvent.click(screen.getByRole('button', { name: 'Revisar el cambio' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Es el mismo nombre que ya tiene.');
    // Un nombre con números no pasa (la pieza única de nombres).
    await userEvent.clear(campo);
    await userEvent.type(campo, 'Andrés 2 Pérez');
    await userEvent.click(screen.getByRole('button', { name: 'Revisar el cambio' }));
    expect(screen.queryByTestId('corregir-nombre-confirmar')).toBeNull();
    expect(screen.getByRole('alert')).toBeTruthy();
    // Sin motivo no avanza.
    await userEvent.clear(campo);
    await userEvent.type(campo, BIEN);
    await userEvent.clear(screen.getByLabelText(/Motivo/));
    await userEvent.click(screen.getByRole('button', { name: 'Revisar el cambio' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe el motivo');
    await userEvent.type(screen.getByLabelText(/Motivo/), 'Una letra cambiada');
    await userEvent.click(screen.getByRole('button', { name: 'Revisar el cambio' }));
    expect(screen.getByTestId('corregir-nombre-confirmar')).toHaveTextContent(
      `Vas a cambiar el nombre de «${MAL}» a «${BIEN}».`,
    );
    expect(envios).toHaveLength(0);
    // El botón dice a quién afecta.
    await userEvent.click(screen.getByRole('button', { name: `Sí, corregir el nombre a ${BIEN}` }));
    await waitFor(() =>
      expect(alCorregir).toHaveBeenCalledWith(
        `Listo. Ahora se llama ${BIEN}. El nombre ya cuadra con su documento.`,
      ),
    );
    expect(envios).toEqual([{ nombre: BIEN, motivo: 'Una letra cambiada' }]);
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('si todavía no cuadra o el aviso no salió, lo dice (en inglés)', async () => {
    servidor({
      nombre: 'Mike Johnson',
      documento: { leido: 'JOHNSON MICHAEL', cuadra: false },
      avisado: false,
    });
    const alCorregir = vi.fn();
    render(
      <CorregirNombre
        id="u2"
        nombre="Mike Jonhson"
        idioma="en"
        alCerrar={() => undefined}
        alCorregir={alCorregir}
      />,
    );
    const campo = screen.getByLabelText('First and last name');
    await userEvent.clear(campo);
    await userEvent.type(campo, 'Mike Johnson');
    await userEvent.type(screen.getByLabelText(/Reason/), 'Two letters swapped');
    await userEvent.click(screen.getByRole('button', { name: 'Review the change' }));
    await userEvent.click(
      screen.getByRole('button', { name: 'Yes, fix the name to Mike Johnson' }),
    );
    await waitFor(() => expect(alCorregir).toHaveBeenCalled());
    const texto = String(alCorregir.mock.calls[0]?.[0]);
    expect(texto).toContain('Done. Their name is now Mike Johnson.');
    expect(texto).toContain(
      'still doesn’t match what was read on their document (JOHNSON MICHAEL)',
    );
    expect(texto).toContain('The notice to the person did not go out');
  });

  it('el botón va junto al nombre en la cabecera de la ficha de verificación, solo para quien puede', () => {
    const s = readFileSync(join(import.meta.dirname, 'SuperKycFicha.tsx'), 'utf8');
    expect(s).toMatch(/usePuedeCorregirNombre\(id\)/);
    expect(s).toMatch(
      /insignias=\{[\s\S]{0,400}puedeCorregirNombre[\s\S]{0,120}<BotonCorregirNombre/,
    );
    expect(s).toMatch(/<CorregirNombre\s+id=\{id\}\s+nombre=\{p\.nombre\}/);
  });
});
