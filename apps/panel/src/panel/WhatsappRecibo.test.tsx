import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WhatsappRecibo } from './WhatsappRecibo';

/**
 * C-RECIBO-VIAJE, paso 2 — el recibo por WhatsApp en Configuración: apagado por país, con su tope;
 * Estados Unidos no se puede encender. Datos neutros.
 */
const DATOS = {
  puedeCambiar: true,
  paises: [
    { pais: 'US', admite: false, encendido: false, topeDiario: 100, hoy: 0 },
    { pais: 'VE', admite: true, encendido: false, topeDiario: 100, hoy: 7 },
  ],
  plantillas: [
    { nombre: 'divoox_recibo_viaje', idioma: 'es', estado: { estado: 'APPROVED' } },
    { nombre: 'divoox_recibo_viaje', idioma: 'en_US', estado: null },
  ],
};
afterEach(() => vi.unstubAllGlobals());

function montar(puedeCambiar = true) {
  const puts: unknown[] = [];
  vi.stubGlobal('fetch', async (_u: string, init?: RequestInit) => {
    if (init?.method === 'PUT') puts.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ ...DATOS, puedeCambiar }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  render(<WhatsappRecibo idioma="es" />);
  return puts;
}

describe('C-RECIBO-VIAJE: el recibo por WhatsApp en Configuración', () => {
  it('nace apagado, se enciende un país con su tope y Estados Unidos queda cerrado', async () => {
    const puts = montar();
    const ve = await screen.findByTestId('whatsapp-recibo-VE');
    expect(ve).not.toBeChecked();
    expect(screen.getByTestId('whatsapp-recibo-US')).toBeDisabled();
    expect(screen.getByText('Hoy: 7')).toBeInTheDocument();
    await userEvent.click(ve);
    const tope = screen.getByTestId('whatsapp-recibo-tope-VE');
    await userEvent.clear(tope);
    await userEvent.type(tope, '40');
    await userEvent.click(screen.getByTestId('whatsapp-recibo-guardar'));
    await screen.findByText('Guardado.');
    expect(puts).toEqual([{ paises: { VE: { encendido: true, topeDiario: 40 } } }]);
  });

  it('si el servidor dice que no puede cambiarlo, ve los valores en solo lectura y sin «Guardar»', async () => {
    montar(false);
    expect(await screen.findByTestId('whatsapp-recibo-VE')).toBeDisabled();
    expect(screen.getByTestId('whatsapp-recibo-tope-VE')).toBeDisabled();
    expect(screen.getByTestId('whatsapp-recibo-tope-VE')).toHaveValue(100);
    expect(screen.queryByTestId('whatsapp-recibo-guardar')).toBeNull();
    expect(screen.getByText(/lo cambia alguien del equipo con alcance total/)).toBeInTheDocument();
  });
});
