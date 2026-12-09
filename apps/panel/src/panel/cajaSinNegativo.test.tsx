import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DeudaZonaGerente } from './DeudaZona';
import { avisosDelSuperadmin } from './armazon/avisosCampana';

/**
 * C-CAJA-SIN-NEGATIVO y C-EFECTIVO-EN (9 dic 2026, orden de Richard) — Venezuela. En la caja del
 * Gerente: lo que Divoox debe en su zona frente al fondo que le queda (en rojo si no alcanza), la lista
 * por conductor y «Avisarme cuando el fondo baje de» en bolívares; en la campana, el aviso de caja.
 */
const DEUDA = {
  conductores: 2,
  enBilleteras: 3_000,
  retirosPendientes: 1,
  montoRetiros: 600,
  total: 3_600,
  totalBs: 3_600_000,
  tasa: 1_000,
  fondoQueQueda: 500_000,
  alcanza: false,
  lista: [
    {
      conductorId: 'c1',
      nombre: 'Ana Ejemplo',
      enBilletera: 1_200,
      retiroPendiente: 600,
      total: 1_800,
    },
    {
      conductorId: 'c2',
      nombre: 'Luis Ejemplo',
      enBilletera: 1_800,
      retiroPendiente: 0,
      total: 1_800,
    },
  ],
};

function servidor() {
  const llamadas: { metodo: string; ruta: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).split('?')[0] ?? '';
    const metodo = init?.method ?? 'GET';
    const cuerpo = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body;
    llamadas.push({ metodo, ruta, cuerpo });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  });
  return llamadas;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('C-CAJA-SIN-NEGATIVO: lo que Divoox debe en la zona del Gerente', () => {
  it('muestra lo que se debe, el fondo que queda, el rojo si no alcanza y la lista por conductor', () => {
    servidor();
    render(
      <DeudaZonaGerente
        agenteId="ag-1"
        deuda={DEUDA}
        umbral={null}
        umbralEnBs={false}
        idioma="es"
        alGuardar={() => undefined}
      />,
    );
    expect(screen.getByText('Lo que Divoox debe en su zona')).toBeTruthy();
    expect(screen.getByTestId('caja-gerente-se-debe').textContent).toContain('2 conductores');
    expect(screen.getByTestId('caja-gerente-se-debe').textContent).toContain('1 retiro esperando');
    expect(screen.getByTestId('caja-gerente-fondo-queda').className).toContain('bajo');
    expect(screen.getByTestId('caja-gerente-no-alcanza').textContent).toMatch(/faltan/);
    const filas = within(screen.getByTestId('caja-gerente-deuda-lista')).getAllByRole('row');
    expect(filas).toHaveLength(3);
  });

  it('en inglés dice lo mismo', () => {
    servidor();
    render(
      <DeudaZonaGerente
        agenteId="ag-1"
        deuda={{ ...DEUDA, fondoQueQueda: 5_000_000, alcanza: true }}
        umbral={null}
        umbralEnBs={false}
        idioma="en"
        alGuardar={() => undefined}
      />,
    );
    expect(screen.getByText('What Divoox owes in their zone')).toBeTruthy();
    expect(screen.queryByTestId('caja-gerente-no-alcanza')).toBeNull();
    expect(screen.getByText('The fund covers what is owed in their zone.')).toBeTruthy();
  });

  it('«Avisarme cuando el fondo baje de» guarda en bolívares (céntimos)', async () => {
    const llamadas = servidor();
    const alGuardar = vi.fn();
    render(
      <DeudaZonaGerente
        agenteId="ag-1"
        deuda={DEUDA}
        umbral={null}
        umbralEnBs={false}
        idioma="es"
        alGuardar={alGuardar}
      />,
    );
    await userEvent.type(screen.getByTestId('caja-gerente-aviso-bs'), '4.000');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(alGuardar).toHaveBeenCalled());
    expect(llamadas.at(-1)).toMatchObject({
      metodo: 'PUT',
      ruta: '/datos/admin/agentes/ag-1/aviso-fondo-bs',
      cuerpo: { bolivares: 400_000 },
    });
  });

  it('el aviso de caja de la campana lleva a Saldo de Gerentes, en los dos idiomas', () => {
    const aviso = {
      tipo: 'caja',
      id: 'al-1',
      titulo: 'Gerente Ejemplo: falta fondo',
      en: '2026-12-09 10:00:00',
      leido: false,
    };
    const [es] = avisosDelSuperadmin([aviso], '/panel/x', 'es');
    const [en] = avisosDelSuperadmin([aviso], '/panel/x', 'en');
    expect(es).toMatchObject({
      texto: 'Caja de un Gerente de Zona: falta fondo',
      a: '/panel/x/agents',
    });
    expect(en?.texto).toBe('Zone Manager cash: fund running out');
  });
});
