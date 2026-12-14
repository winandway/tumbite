import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SesionArmazon } from './armazon/Armazon';
import { AccesoAlarma, ProveedorAvisosEnVivo, VolumenAlarma } from './avisosEnVivo';
import { Pedidos } from './Pedidos';
import { entornoNavegador } from './sonarEvento';
import {
  aVolumen,
  ajustesAlarma,
  alarmaPuedeSonar,
  crearAudioAlarma,
  fijarAjustesAlarma,
  reiniciarAjustesAlarma,
} from './volumenAlarma';

/**
 * C-VOLUMEN-ALARMA (14 dic 2026, Richard por Gerencia: «quiero un toggle y un volumen para la
 * alarma… si le bajo volumen a la computadora, también le bajo a la alarma») — todos los países.
 * Con volumen 30 % el audio sale con volume 0,3; con el interruptor apagado no suena (el aviso
 * visual se queda); todas las alarmas nacen de una sola pieza.
 */
const usuario = {
  id: 'u-equipo',
  nombre: 'Equipo Soporte',
  correo: 'equipo@ejemplo.com',
  rol: 'admin' as const,
  idioma: 'es' as const,
};

type Creado = { src: string; volume: number; play: ReturnType<typeof vi.fn>; loop: boolean };
function audioDeMentira() {
  const creados: Creado[] = [];
  class AudioFalso {
    volume = 1;
    loop = false;
    src: string;
    play = vi.fn(() => Promise.resolve());
    pause = vi.fn();
    addEventListener = vi.fn();
    removeEventListener = vi.fn();
    constructor(src: string) {
      this.src = src;
      creados.push(this as unknown as Creado);
    }
  }
  vi.stubGlobal('Audio', AudioFalso);
  return creados;
}

function servidor(pref: Record<string, string> = {}) {
  const guardadas: unknown[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/datos/admin/preferencias/avisos')) {
      if (init?.method === 'PUT') guardadas.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ valor: pref, guardada: true }), { status: 200 });
    }
    if (u.includes('/datos/admin/kyc/marca'))
      return new Response(JSON.stringify({ pendientes: 0, ultimaEnviada: null, firma: 'a' }), {
        status: 200,
      });
    return new Response('{}', { status: 200 });
  });
  return guardadas;
}

function montar(hijos: React.ReactNode) {
  return render(
    <SesionArmazon.Provider value={{ usuario, idioma: 'es', cambiar: vi.fn(), salir: vi.fn() }}>
      <ProveedorAvisosEnVivo activo idioma="es" intervalo={() => 60_000}>
        {hijos}
      </ProveedorAvisosEnVivo>
    </SesionArmazon.Provider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  reiniciarAjustesAlarma();
});
afterEach(() => {
  vi.unstubAllGlobals();
  reiniciarAjustesAlarma();
});

describe('C-VOLUMEN-ALARMA · la pieza única', () => {
  it('el volumen guardado se entiende de 0 a 100 y lo ilegible vuelve a 100', () => {
    expect(aVolumen('30')).toBe(30);
    expect(aVolumen('0')).toBe(0);
    expect(aVolumen('250')).toBe(100);
    expect(aVolumen('mucho')).toBe(100);
    expect(aVolumen(undefined)).toBe(100);
  });

  it('con volumen 30 % el audio sale con volume 0,3', () => {
    const creados = audioDeMentira();
    fijarAjustesAlarma({ volumen: 30, silenciado: false });
    expect(crearAudioAlarma('/x.wav').volume).toBe(0.3);
    // El timbre de verificaciones, documentos y soporte nace por la misma pieza.
    entornoNavegador().sonarUnaVez('/sonidos/alarma-panel.wav', () => undefined);
    expect(creados.at(-1)?.volume).toBe(0.3);
    expect(creados.at(-1)?.play).toHaveBeenCalled();
  });

  it('con el interruptor apagado ninguna alarma puede sonar', () => {
    fijarAjustesAlarma({ volumen: 80, silenciado: true });
    expect(alarmaPuedeSonar()).toBe(false);
    fijarAjustesAlarma({ volumen: 80, silenciado: false });
    expect(alarmaPuedeSonar()).toBe(true);
  });

  it('candado: ningún sonido de alarma del panel nace con `new Audio` suelto', () => {
    // Solo la pieza única y la sirena de pánico (seguridad: siempre entera) pueden crear un Audio.
    const PERMITIDOS = ['volumenAlarma.ts', 'AlarmaPanico.tsx'];
    const sueltos = readdirSync(__dirname, { recursive: true })
      .map(String)
      .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f))
      .filter((f) => /\bnew Audio\(/.test(readFileSync(join(__dirname, f), 'utf8')))
      .filter((f) => !PERMITIDOS.includes(f));
    expect(sueltos).toEqual([]);
  });
});

describe('C-VOLUMEN-ALARMA · lo que ve y toca el equipo', () => {
  it('Configuración: la barra de volumen se guarda en la cuenta y se aplica al instante', async () => {
    audioDeMentira();
    const guardadas = servidor({ sonido: 'si', aparato: 'no', volumen: '100' });
    const r = montar(<VolumenAlarma idioma="es" conInterruptor={false} />);
    const barra = await screen.findByTestId('alarma-volumen');
    expect(screen.queryByTestId('alarma-interruptor')).toBeNull();
    fireEvent.change(barra, { target: { value: '30' } });
    expect(screen.getByTestId('alarma-volumen-valor')).toHaveTextContent('30 %');
    expect(ajustesAlarma().volumen).toBe(30);
    await waitFor(
      () => expect(guardadas).toContainEqual({ valor: expect.objectContaining({ volumen: '30' }) }),
      { timeout: 4_000 },
    );
    r.unmount();
  });

  it('la cuenta que ya tenía volumen guardado arranca con él', async () => {
    servidor({ sonido: 'si', aparato: 'no', volumen: '30' });
    const r = montar(<VolumenAlarma idioma="es" />);
    await waitFor(() => expect(ajustesAlarma().volumen).toBe(30));
    expect(screen.getByTestId('alarma-volumen')).toHaveValue('30');
    r.unmount();
  });

  it('«Probar sonido» suena con el volumen elegido', async () => {
    const creados = audioDeMentira();
    servidor({ sonido: 'si', aparato: 'no', volumen: '30' });
    const r = montar(<VolumenAlarma idioma="es" />);
    await waitFor(() => expect(ajustesAlarma().volumen).toBe(30));
    await userEvent.click(screen.getByTestId('alarma-probar'));
    expect(creados.at(-1)?.volume).toBe(0.3);
    expect(creados.at(-1)?.play).toHaveBeenCalled();
    r.unmount();
  });

  it('el acceso rápido de arriba abre el interruptor y el volumen sin ir a Configuración', async () => {
    servidor({ sonido: 'si', aparato: 'no', volumen: '100' });
    const r = montar(<AccesoAlarma idioma="es" />);
    const boton = await screen.findByTestId('acceso-alarma-boton');
    expect(screen.queryByTestId('alarma-volumen')).toBeNull();
    await userEvent.click(boton);
    fireEvent.change(await screen.findByTestId('alarma-volumen'), { target: { value: '55' } });
    expect(ajustesAlarma().volumen).toBe(55);
    await userEvent.click(screen.getByTestId('alarma-interruptor'));
    await waitFor(() => expect(ajustesAlarma().silenciado).toBe(true));
    // Escape lo cierra.
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByTestId('alarma-volumen')).toBeNull();
    r.unmount();
  });

  it('en inglés se llama «Alarm volume» y «Test sound»', async () => {
    servidor();
    const r = render(
      <SesionArmazon.Provider value={{ usuario, idioma: 'en', cambiar: vi.fn(), salir: vi.fn() }}>
        <ProveedorAvisosEnVivo activo idioma="en" intervalo={() => 60_000}>
          <VolumenAlarma idioma="en" />
        </ProveedorAvisosEnVivo>
      </SesionArmazon.Provider>,
    );
    expect(await screen.findByLabelText('Alarm volume')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Test sound' })).toBeInTheDocument();
    r.unmount();
  });

  it('candado: Configuración trae la barra y la barra de arriba trae el acceso', () => {
    const conf = readFileSync(join(__dirname, 'SuperConfiguracion.tsx'), 'utf8');
    expect(conf).toContain('<VolumenAlarma idioma={idioma} conInterruptor={false} />');
    const app = readFileSync(join(__dirname, 'PanelApp.tsx'), 'utf8');
    expect(app).toContain('<AccesoAlarma idioma={idioma} />');
  });
});

describe('C-VOLUMEN-ALARMA · la alarma de pedidos', () => {
  const nuevo = {
    id: 'e140e994-0000',
    estado: 'pagado',
    subtotal: 800,
    notas: '',
    creadoEn: '2026-12-14 21:42:17',
    pagadoEn: '2026-12-14 21:42:27',
    aceptadoEn: null,
    listoEn: null,
    recogidoEn: null,
    tiempoPrepMin: 20,
    lineas: [
      { platoId: 'pl', nombreEs: 'Pizza', nombreEn: 'Pizza', cantidad: 1, precioCentavos: 800 },
    ],
  };
  const pedidosDeMentira = () =>
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({ pedidos: [nuevo], prepSugerida: 20, cocinaOcupada: 0, restaurante: {} }),
          { status: 200 },
        ),
    );

  it('con volumen 30 % la alarma de un pedido nuevo suena con volume 0,3', async () => {
    const creados = audioDeMentira();
    pedidosDeMentira();
    fijarAjustesAlarma({ volumen: 30, silenciado: false });
    render(<Pedidos idioma="es" />);
    await waitFor(() => expect(creados.some((a) => a.play.mock.calls.length > 0)).toBe(true));
    expect(creados.find((a) => a.src === '/alarma.wav')?.volume).toBe(0.3);
  });

  it('al mover el volumen, la alarma que ya suena lo toma en vivo', async () => {
    const creados = audioDeMentira();
    pedidosDeMentira();
    render(<Pedidos idioma="es" />);
    await waitFor(() => expect(creados.some((a) => a.play.mock.calls.length > 0)).toBe(true));
    fijarAjustesAlarma({ volumen: 30, silenciado: false });
    await waitFor(() => expect(creados.find((a) => a.src === '/alarma.wav')?.volume).toBe(0.3));
  });

  it('con el interruptor apagado la alarma de pedidos no suena, pero el pedido nuevo sigue a la vista', async () => {
    const creados = audioDeMentira();
    pedidosDeMentira();
    fijarAjustesAlarma({ volumen: 100, silenciado: true });
    render(<Pedidos idioma="es" />);
    // El pedido nuevo se ve (el aviso visual se queda) y ningún audio llegó a sonar.
    expect(await screen.findByText(/Pizza/)).toBeInTheDocument();
    expect(creados.flatMap((a) => a.play.mock.calls)).toEqual([]);
  });
});
