import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  type CarreraDeConductor,
  ErrorApi,
  type MotivoNoCarrera,
  type ResultadoCarrera,
  TEXTO_NO_CARRERA,
  textoFinCarrera,
  textoResultadoCarrera,
} from '@tumbite/compartido';
import { CarreraDePrueba } from './CarreraDePrueba';

/**
 * C-CARRERA-DE-PRUEBA (26 dic 2026, Richard) — todos los países. El botón y el resultado: si no se puede
 * mandar, el motivo está a la vista (nunca un botón apagado y mudo); si salió bien, dice en cuántos
 * segundos; si falló, por qué. Sin permiso se ve el resultado y no el botón.
 */
const ultima = (x: Partial<ResultadoCarrera> = {}): ResultadoCarrera => ({
  id: 'ptb_1',
  origen: 'equipo',
  estado: 'bien',
  enviadaEn: '2026-12-26 15:00:00',
  segundos: 6,
  rechazada: false,
  causa: null,
  ...x,
});
const pintar = (
  carrera: CarreraDeConductor | null | undefined,
  pedir: unknown = vi.fn(),
  o: { idioma?: 'es' | 'en'; puede?: boolean } = {},
) =>
  render(
    <CarreraDePrueba
      carrera={carrera}
      ruta="/datos/x"
      pedir={pedir as never}
      idioma={o.idioma ?? 'es'}
      puede={o.puede}
    />,
  );

afterEach(() => vi.useRealTimers());

describe('C-CARRERA-DE-PRUEBA en el panel', () => {
  it('cada motivo se dice al lado del botón, en los dos idiomas', () => {
    for (const motivo of Object.keys(TEXTO_NO_CARRERA) as MotivoNoCarrera[]) {
      if (motivo === 'en_curso') continue;
      for (const idioma of ['es', 'en'] as const) {
        const v = pintar({ motivoNo: motivo, ultima: null }, vi.fn(), { idioma });
        expect(screen.getByRole('button', { name: /prueba|test ride/i })).toBeDisabled();
        expect(screen.getByTestId('carrera-prueba-motivo')).toHaveTextContent(
          TEXTO_NO_CARRERA[motivo][idioma],
        );
        v.unmount();
      }
    }
  });

  it('se manda, muestra que espera, y al cerrarse la ventana vuelve a leer y dice cómo salió', async () => {
    vi.useFakeTimers();
    const pedir = vi.fn(async (metodo: string) =>
      metodo === 'POST'
        ? {
            segundos: 35,
            carrera: {
              motivoNo: 'en_curso',
              ultima: ultima({ estado: 'en_curso', segundos: null }),
            },
          }
        : { motivoNo: null, ultima: ultima() },
    );
    pintar({ motivoNo: null, ultima: null }, pedir);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Mandar carrera de prueba' }));
    });
    expect(screen.getByTestId('carrera-prueba-resultado')).toHaveTextContent(
      'Prueba enviada. Esperando su respuesta.',
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(screen.getByTestId('carrera-prueba-resultado')).toHaveTextContent(
      'Prueba bien: la aceptó en 6 s.',
    );
    expect(pedir.mock.calls.map((x) => x[0])).toEqual(['POST', 'GET']);
  });

  it('si el servidor dice que ya no se puede, se ve su motivo y el estado nuevo', async () => {
    const texto = TEXTO_NO_CARRERA.desconectado.es;
    const pedir = vi.fn(async (metodo: string) => {
      if (metodo === 'POST') throw new ErrorApi(texto, 409);
      return { motivoNo: 'desconectado', ultima: null };
    });
    pintar({ motivoNo: null, ultima: null }, pedir);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Mandar carrera de prueba' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent(texto);
    expect(screen.getByRole('button', { name: 'Mandar carrera de prueba' })).toBeDisabled();
  });

  it('sin permiso se ve el resultado y no el botón; sin dato del servidor no se dibuja nada', () => {
    const v = pintar({ motivoNo: null, ultima: ultima() }, vi.fn(), { puede: false });
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByTestId('carrera-prueba-resultado')).toBeInTheDocument();
    v.unmount();
    pintar(undefined);
    expect(screen.queryByTestId('carrera-prueba')).toBeNull();
  });

  it('los textos dicen la causa y nunca culpan ni hablan de máquinas', () => {
    expect(
      textoResultadoCarrera(ultima({ estado: 'fallo', causa: 'vista_sin_aceptar' }), 'es'),
    ).toBe('Prueba falló: venció; su app la recibió pero no tocó Aceptar.');
    expect(textoResultadoCarrera(ultima({ estado: 'interrumpida' }), 'en')).toContain('real offer');
    expect(textoResultadoCarrera(ultima({ rechazada: true }), 'es')).toContain('la rechazó en 6 s');
    for (const fin of [
      'aceptada',
      'rechazada',
      'vencida_vista',
      'vencida_sin_senal',
      'tarde',
    ] as const)
      for (const i of ['es', 'en'])
        expect(textoFinCarrera(fin, 5, i)).not.toMatch(
          /asistente|assistant|robot|\bbot\b|inteligencia|\bIA\b|\bAI\b|tu culpa/i,
        );
  });
});
