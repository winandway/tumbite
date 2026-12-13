// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AvisoSinEntrar,
  EstadoBienvenidaOperador,
  SugerenciaCelular,
  useSugerenciaCelular,
} from './BienvenidaOperador';
import { CorregirCelularOperador } from '../panel/CorregirCelularOperador';

/**
 * C-OPERACIONES-BIENVENIDA (12 dic 2026, fallo real: Fernando en Valencia): lo que el Gerente y el
 * superadministrador ven de la bienvenida, del «Aún no ha entrado» y del «¿Quisiste decir …?».
 */
const pedir = vi.fn();
vi.mock('../panel/api', () => ({ pedir: (...a: unknown[]) => pedir(...a) }));

afterEach(() => {
  cleanup();
  pedir.mockReset();
  vi.useRealTimers();
});

describe('C-OPERACIONES-BIENVENIDA · la bienvenida y el aviso', () => {
  it('si no le llegó, lo dice en rojo y ofrece mandarla desde el WhatsApp propio', () => {
    render(
      <EstadoBienvenidaOperador
        idioma="es"
        bienvenida={{
          estado: 'fallido',
          motivo: 'plantilla_no_aprobada',
          en: '2026-12-12 10:00:00',
        }}
        whatsapp="https://wa.me/584125550142?text=hola"
      />,
    );
    const b = screen.getByTestId('op-bienvenida');
    expect(b.textContent).toContain('Bienvenida por WhatsApp: no le llegó');
    expect(b.className).toContain('mal');
    expect(screen.getByTestId('op-bienvenida-mandar').getAttribute('href')).toBe(
      'https://wa.me/584125550142?text=hola',
    );
  });

  it('si le llegó, va en verde y sin botón', () => {
    render(
      <EstadoBienvenidaOperador
        idioma="en"
        bienvenida={{ estado: 'leido', motivo: null, en: '2026-12-12 10:00:00' }}
        whatsapp="https://wa.me/1"
      />,
    );
    expect(screen.getByTestId('op-bienvenida').textContent).toContain('WhatsApp welcome: read');
    expect(screen.getByTestId('op-bienvenida').className).toContain('ok');
    expect(screen.queryByTestId('op-bienvenida-mandar')).toBeNull();
  });

  it('«Aún no ha entrado» con el número guardado; nada si todos entraron', () => {
    const { rerender } = render(
      <AvisoSinEntrar
        idioma="es"
        personas={[{ id: 'op1', nombre: 'Carlos R.', telefonoRevisar: '+584125550142' }]}
      />,
    );
    const aviso = screen.getByTestId('op-sin-entrar');
    expect(aviso.textContent).toContain('Aún no ha entrado');
    expect(aviso.textContent).toContain('Carlos R. todavía no ha entrado');
    expect(aviso.textContent).toContain('+58 412 5550142');
    rerender(<AvisoSinEntrar idioma="es" personas={[]} />);
    expect(screen.queryByTestId('op-sin-entrar')).toBeNull();
  });
});

function CampoConSugerencia() {
  const [tel, setTel] = useState('');
  const sugerencia = useSugerenciaCelular('/datos/agent/operations/phone-check', tel);
  return (
    <>
      <input aria-label="celular" value={tel} onChange={(e) => setTel(e.target.value)} />
      <SugerenciaCelular idioma="es" sugerencia={sugerencia} usar={setTel} />
    </>
  );
}

describe('C-OPERACIONES-BIENVENIDA · «¿Quisiste decir …?»', () => {
  it('pregunta al escribir el número y con un toque usa el sugerido', async () => {
    vi.useFakeTimers();
    pedir.mockResolvedValue({ sugerencia: '+584225550142' });
    render(<CampoConSugerencia />);
    fireEvent.change(screen.getByLabelText('celular'), { target: { value: '0412-5550142' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(pedir).toHaveBeenCalledWith('POST', '/datos/agent/operations/phone-check', {
      telefono: '0412-5550142',
    });
    expect(screen.getByTestId('op-quisiste').textContent).toContain(
      '¿Quisiste decir +58 422 5550142?',
    );
    fireEvent.click(screen.getByTestId('op-quisiste-usar'));
    expect((screen.getByLabelText('celular') as HTMLInputElement).value).toBe('+584225550142');
  });

  it('con pocos números no pregunta nada', async () => {
    vi.useFakeTimers();
    render(<CampoConSugerencia />);
    fireEvent.change(screen.getByLabelText('celular'), { target: { value: '0412' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(pedir).not.toHaveBeenCalled();
    expect(screen.queryByTestId('op-quisiste')).toBeNull();
  });
});

describe('C-OPERACIONES-BIENVENIDA · el superadministrador corrige el celular', () => {
  it('sin motivo no se puede guardar; con motivo manda número y motivo', async () => {
    pedir.mockResolvedValue({ operaciones: [] });
    const alListo = vi.fn();
    render(
      <CorregirCelularOperador
        idioma="es"
        agenteId="ag1"
        operador={{ id: 'op1', nombre: 'Carlos Ramírez', telefono: '+584125550142' }}
        pais="VE"
        alCancelar={() => undefined}
        alListo={alListo}
      />,
    );
    const guardar = screen.getByTestId('super-op-corregir-guardar') as HTMLButtonElement;
    const [celular, motivo] = screen.getAllByRole('textbox') as HTMLInputElement[];
    fireEvent.change(celular!, { target: { value: '0422-5550142' } });
    expect(guardar.disabled).toBe(true);
    fireEvent.change(motivo!, { target: { value: 'Su Gerente escribió mal el prefijo' } });
    expect(guardar.disabled).toBe(false);
    await act(async () => {
      fireEvent.click(guardar);
    });
    expect(pedir).toHaveBeenCalledWith('PUT', '/datos/admin/agentes/ag1/operaciones/op1/telefono', {
      telefono: '04225550142',
      motivo: 'Su Gerente escribió mal el prefijo',
    });
    expect(alListo).toHaveBeenCalled();
  });
});
