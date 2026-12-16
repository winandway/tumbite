// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CasoPanico, type CasoPanicoDatos } from './CasoPanico';

/**
 * C-PANICO-PREGUNTA: la tarjeta del caso dice en qué está (rojo «Llamar ya», verde «sin querer»,
 * ámbar esperando), cuántas veces tocó, deja llamar y escribir con las preguntas listas, y cierra
 * con opciones: «Fue sin querer» solo si la persona lo dijo, y «Otro» pide escribir.
 */
afterEach(cleanup);

const caso = (extra: Record<string, unknown> = {}): CasoPanicoDatos => ({
  id: 'p1',
  operacion_id: 'op1',
  rol: 'pasajero',
  nombre: 'Pasajero De Ejemplo',
  creado_en: '2026-12-16 18:00:00',
  toques: 1,
  respuesta: null,
  escalada_en: null,
  cliente_nombre: 'Pasajero De Ejemplo',
  cliente_telefono: '+1 555 0100',
  conductor_nombre: 'Conductor De Ejemplo',
  conductor_telefono: null,
  ...extra,
});

function montar(c: CasoPanicoDatos) {
  const pedir = vi.fn().mockResolvedValue({ mensajes: [] });
  const alCerrar = vi.fn();
  render(
    <CasoPanico
      caso={c}
      idioma="es"
      pedir={pedir as never}
      rutaChat="/chat"
      rutaCerrar="/cerrar"
      alCerrar={alCerrar}
    />,
  );
  return { pedir, alCerrar };
}

describe('C-PANICO-PREGUNTA: la tarjeta del caso', () => {
  it('rojo cuando pidió ayuda, dice «tocó 2 veces» y abre el chat de una', async () => {
    const { pedir } = montar(caso({ respuesta: 'ayuda', toques: 2 }));
    expect(screen.getByRole('alert').textContent).toContain('LLAMAR YA');
    expect(screen.getByText('Tocó 2 veces')).toBeTruthy();
    expect(
      screen
        .getByText(/Llamar al pasajero/)
        .closest('a')
        ?.getAttribute('href'),
    ).toBe('tel:+15550100');
    await screen.findByText('Todavía no hay mensajes.');
    expect(pedir).toHaveBeenCalledWith('GET', '/chat');
    // La pregunta lista se manda tal cual por el canal oficial.
    fireEvent.change(screen.getByLabelText('Pregunta lista'), { target: { value: '1' } });
    expect(pedir).toHaveBeenCalledWith('POST', '/chat', { texto: '¿Dónde estás ahora?' });
  });

  it('«Fue sin querer» solo si la persona lo dijo; «Otro» no cierra sin nota', () => {
    const { pedir } = montar(caso());
    expect(screen.getByRole('status').textContent).toBe('Esperando su respuesta');
    const sinQuerer = screen.getByRole('option', {
      name: 'Fue sin querer (confirmado por la persona)',
    }) as HTMLOptionElement;
    expect(sinQuerer.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Cómo se resolvió'), { target: { value: 'otro' } });
    const boton = screen.getByRole('button', { name: 'Cerrar el caso' }) as HTMLButtonElement;
    expect(boton.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Nota'), { target: { value: 'Se comunicó solo' } });
    expect(boton.disabled).toBe(false);
    fireEvent.click(boton);
    expect(pedir).toHaveBeenCalledWith('POST', '/cerrar', {
      cierre: 'otro',
      nota: 'Se comunicó solo',
    });
  });

  it('verde cuando dijo que fue sin querer, con ese cierre ya elegido', () => {
    const { pedir } = montar(caso({ respuesta: 'bien' }));
    expect(screen.getByRole('status').textContent).toBe('Dijo que fue sin querer');
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar el caso' }));
    expect(pedir).toHaveBeenCalledWith('POST', '/cerrar', {
      cierre: 'sin_querer',
      nota: undefined,
    });
  });
});
