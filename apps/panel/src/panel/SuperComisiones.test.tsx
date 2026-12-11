import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperComisiones } from './SuperComisiones';
import { PermisosContexto } from './permisosPanel';

/**
 * C-COMISIONES-POR-CIUDAD (11 dic 2026, Richard): ciudad, porcentaje, guardar. Dice qué rige y de
 * dónde sale, crea la regla por la ruta de siempre y cierra la anterior, y nunca deja encender un
 * cobro en un país que no lo tiene.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const politica = (id: string, ciudad: string | null, pb: number) => ({
  id,
  servicio: 'ride',
  tipoCuenta: 'conductor',
  pais: 'VE',
  ciudad,
  empresaId: null,
  modalidad: 'prepago',
  moneda: 'USD',
  regla: { tipo: 'porcentaje', pb },
  descuentoPb: 0,
  vigenteDesde: '2026-12-01 00:00:00',
  vigenteHasta: null,
  prioridad: 0,
  activa: true,
  revisionLegalAprobada: true,
  revisionLegalNota: 'Nota legal de prueba',
  valida: true,
});
const ZONAS = [
  { id: 'VE-BOL-GUAYANA', nombre: 'Ciudad Guayana', pais: 'VE', moneda: 'USD', activa: true },
  { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía', pais: 'VE', moneda: 'USD', activa: false },
  { id: 'US-MI-NOVI', nombre: 'Novi', pais: 'US', moneda: 'USD', activa: true },
];

function servidor() {
  const llamadas: { metodo: string; url: string; cuerpo: Record<string, unknown> | null }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const metodo = init?.method ?? 'GET';
      llamadas.push({
        metodo,
        url,
        cuerpo: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
      });
      const datos = url.startsWith('/datos/admin/zonas')
        ? { zonas: ZONAS }
        : metodo === 'GET'
          ? {
              ahora: '2026-12-11 12:00:00',
              politicas: [
                politica('general', null, 1500),
                politica('guayana', 'VE-BOL-GUAYANA', 1000),
              ],
            }
          : { politica: {} };
      return Promise.resolve(new Response(JSON.stringify(datos), { status: 200 }));
    }),
  );
  return llamadas;
}

const dibujar = () => render(<SuperComisiones base="/panel/x" idioma="es" />);
const elegir = async (zona: string) => {
  await userEvent.selectOptions(await screen.findByLabelText('Ciudad'), zona);
};

describe('C-COMISIONES-POR-CIUDAD', () => {
  it('dice qué rige y de dónde sale: propio de la ciudad o general del país', async () => {
    servidor();
    dibujar();
    await elegir('VE-BOL-GUAYANA');
    const guayana = screen.getByTestId('com-c-moto');
    expect(guayana).toHaveTextContent('Hoy rige: 10 %');
    expect(guayana).toHaveTextContent('Propio de Ciudad Guayana');
    expect(guayana).toHaveTextContent('El general es: 15 %.');
    await elegir('VE-MER-ELVIGIA');
    const vigia = screen.getByTestId('com-c-moto');
    expect(vigia).toHaveTextContent('Hoy rige: 15 %');
    expect(vigia).toHaveTextContent('General de Venezuela');
    expect(within(vigia).queryByRole('button', { name: 'Volver al general' })).toBeNull();
    // La ciudad sin abrir también se elige.
    expect(screen.getByRole('option', { name: /El Vigía \(todavía sin abrir\)/ })).toBeTruthy();
  });

  it('guardar crea la regla de la ciudad y cierra la anterior', async () => {
    const llamadas = servidor();
    dibujar();
    await elegir('VE-BOL-GUAYANA');
    const fila = within(screen.getByTestId('com-c-moto'));
    await userEvent.type(fila.getByLabelText(/Porcentaje nuevo/), '12,5');
    await userEvent.click(fila.getByRole('button', { name: 'Guardar' }));
    expect(await fila.findByRole('status')).toHaveTextContent('Guardado');
    const escritas = llamadas.filter((l) => l.metodo === 'POST');
    expect(escritas.map((l) => l.url)).toEqual([
      '/datos/admin/finanzas/politicas',
      '/datos/admin/finanzas/politicas/guayana/cerrar',
    ]);
    expect(escritas[0]?.cuerpo).toMatchObject({
      servicio: 'ride',
      tipoCuenta: 'conductor',
      pais: 'VE',
      ciudad: 'VE-BOL-GUAYANA',
      regla: { tipo: 'porcentaje', pb: 1250 },
      revisionLegalNota: 'Nota legal de prueba',
    });
  });

  it('volver al general solo cierra la regla de la ciudad', async () => {
    const llamadas = servidor();
    dibujar();
    await elegir('VE-BOL-GUAYANA');
    await userEvent.click(
      within(screen.getByTestId('com-c-moto')).getByRole('button', { name: 'Volver al general' }),
    );
    await waitFor(() =>
      expect(llamadas.filter((l) => l.metodo === 'POST').map((l) => l.url)).toEqual([
        '/datos/admin/finanzas/politicas/guayana/cerrar',
      ]),
    );
  });

  it('un porcentaje mal escrito no se manda', async () => {
    const llamadas = servidor();
    dibujar();
    await elegir('VE-BOL-GUAYANA');
    const fila = within(screen.getByTestId('com-c-moto'));
    await userEvent.type(fila.getByLabelText(/Porcentaje nuevo/), '80');
    await userEvent.click(fila.getByRole('button', { name: 'Guardar' }));
    expect(fila.getByRole('alert')).toHaveTextContent('porcentaje');
    expect(llamadas.filter((l) => l.metodo === 'POST')).toEqual([]);
  });

  it('en un país sin cobro del saldo no hay casilla: no se enciende nada desde aquí', async () => {
    servidor();
    dibujar();
    await elegir('US-MI-NOVI');
    const fila = screen.getByTestId('com-c-moto');
    expect(fila).toHaveTextContent('no se cobra comisión del saldo');
    expect(within(fila).queryByRole('button', { name: 'Guardar' })).toBeNull();
  });

  it('sin el permiso de configurar dinero solo se ve', async () => {
    servidor();
    render(
      <PermisosContexto.Provider
        value={{
          acceso: null,
          cargando: false,
          puedeVer: (p) => p !== 'dinero.configurar',
          recargar: () => undefined,
        }}
      >
        <SuperComisiones base="/panel/x" idioma="es" />
      </PermisosContexto.Provider>,
    );
    await elegir('VE-BOL-GUAYANA');
    expect(screen.getByTestId('com-c-moto')).toHaveTextContent('Hoy rige: 10 %');
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
  });
});
