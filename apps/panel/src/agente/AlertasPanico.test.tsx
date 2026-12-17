// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { avisosDelCaso } from '../panel/CasoPanico';
import { AvisoAlertasPanico, type EstadoAlertas, InterruptorAlertas } from './AlertasPanico';

const pedir = vi.hoisted(() => vi.fn());
vi.mock('./zonaPanel', () => ({ pedir }));

/**
 * C-PANICO-ALERTAS-ZONA: nunca un número sin permiso de su dueño. El interruptor pide confirmar
 * antes de encender; la entrada se lo pide a quien atiende los pánicos y no las activó, y al Gerente
 * de Zona le dice si nadie de su ciudad las recibe.
 */
afterEach(() => {
  cleanup();
  pedir.mockReset();
});

const base = (extra: Partial<EstadoAlertas> = {}): EstadoAlertas => ({
  tienePermiso: true,
  activo: false,
  correo: 'gerente@ejemplo.com',
  celular: true,
  zonaCubierta: false,
  equipo: [],
  panicos: { abiertos: 0, enRojo: 0, ultimo: null },
  ...extra,
});

describe('C-PANICO-ALERTAS-ZONA: el consentimiento de cada persona', () => {
  it('encender pide confirmar y manda la confirmación; sin confirmar no se guarda nada', async () => {
    pedir.mockResolvedValue({ ok: true });
    const alCambiar = vi.fn();
    render(<InterruptorAlertas idioma="es" estado={base()} alCambiar={alCambiar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Activar mis alertas' }));
    expect(pedir).not.toHaveBeenCalled();
    expect(screen.getByText(/Acepto recibir en mi celular/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sí, quiero recibirlas' }));
    await waitFor(() => expect(alCambiar).toHaveBeenCalled());
    expect(pedir).toHaveBeenCalledWith('PUT', '/datos/agent/panic/alerts', {
      activo: true,
      confirmo: true,
      correo: 'gerente@ejemplo.com',
    });
  });

  it('sin el permiso no hay interruptor', () => {
    render(
      <InterruptorAlertas idioma="es" estado={base({ tienePermiso: false })} alCambiar={vi.fn()} />,
    );
    expect(screen.queryByTestId('alertas-panico')).toBeNull();
  });

  it('al entrar: a quien no las activó se lo pide; al Gerente, si nadie las recibe, se lo dice', () => {
    const { rerender } = render(
      <AvisoAlertasPanico
        idioma="es"
        estado={base({ tienePermiso: false, equipo: [] })}
        esGerenteDeZona
        alCambiar={vi.fn()}
        alAbrir={vi.fn()}
      />,
    );
    expect(screen.getByText(/Nadie de tu equipo recibe hoy/)).toBeTruthy();
    rerender(
      <AvisoAlertasPanico
        idioma="es"
        estado={base({ activo: true, zonaCubierta: true })}
        esGerenteDeZona
        alCambiar={vi.fn()}
        alAbrir={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('aviso-alertas-panico')).toBeNull();
    rerender(
      <AvisoAlertasPanico
        idioma="en"
        estado={base({ zonaCubierta: true })}
        esGerenteDeZona={false}
        alCambiar={vi.fn()}
        alAbrir={vi.fn()}
      />,
    );
    expect(screen.getByText(/you are not getting them yet/)).toBeTruthy();
  });

  it('la tarjeta del caso lee la lista de avisos (texto de la base o lista)', () => {
    const l = avisosDelCaso(
      JSON.stringify([{ nombre: 'Ana', canal: 'sms', estado: 'enviado', motivo: null }]),
    );
    expect(l).toHaveLength(1);
    expect(avisosDelCaso('no es json')).toEqual([]);
    expect(avisosDelCaso(null)).toEqual([]);
  });
});
