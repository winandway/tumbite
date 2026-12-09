import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn(async () => 'data:image/png;base64,QR') },
}));

import { SuperGerentesZona } from './SuperGerentesZona';

/**
 * C-PORCENTAJE-POR-GERENTE (9 dic 2026, Richard por Gerencia: «lo firmado manda») — todos los países.
 * La ficha de cada Gerente dice qué porcentajes rigen para él y si son los de su contrato, y el equipo
 * los cambia con confirmación. Vacío = el general.
 */
const G = (o: Record<string, unknown> = {}) => ({
  id: 'gz-1',
  usuarioId: 'u1',
  nombre: 'Persona Ejemplo',
  telefono: '+10000000000',
  zona: { id: 'VE-EJ-UNO', nombre: 'Zona Uno' },
  cargo: 'gerente',
  inicioEn: '2026-11-01 10:00:00',
  finEn: null,
  venceEn: null,
  acuerdoAceptadoEn: '2026-11-02 10:00:00',
  porcentajes: { equipo: 15, saldo: 10, restaurantes: 0, propios: false },
  equipo: null,
  caja: null,
  ganancias: { semanaEnCurso: [], porPagar: [], pagado: [] },
  ...o,
});
const LISTA = (gerentes: unknown[]) => ({
  porcentajes: { saldo: 10, equipo: 15, extraDirector: 5, meses: 0 },
  gerentes,
  anteriores: [],
});

type Llamada = { metodo: string; ruta: string; cuerpo: unknown };
function servidor(lista: () => unknown): Llamada[] {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url);
    const c = {
      metodo: init?.method ?? 'GET',
      ruta,
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    llamadas.push(c);
    if (c.metodo === 'GET' && ruta.endsWith('/datos/admin/gerentes-zona'))
      return new Response(JSON.stringify(lista()), { status: 200 });
    if (c.metodo === 'PUT' && ruta.endsWith('/datos/admin/gerentes-zona/gz-1/porcentajes'))
      return new Response(JSON.stringify({ gerente: G() }), { status: 200 });
    if (ruta.endsWith('/datos/admin/zonas'))
      return new Response(JSON.stringify({ zonas: [] }), { status: 200 });
    return new Response(JSON.stringify({ error: 'sin simular' }), { status: 404 });
  });
  return llamadas;
}

describe('C-PORCENTAJE-POR-GERENTE · «Sus porcentajes» en la ficha del Gerente', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('dice si son los de su contrato o los generales', async () => {
    servidor(() =>
      LISTA([
        G({ porcentajes: { equipo: 50, saldo: 0, restaurantes: 50, propios: true } }),
        G({ id: 'gz-2', usuarioId: 'u2' }),
      ]),
    );
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const propio = await screen.findByTestId('gerente-pct-gz-1');
    expect(propio.textContent).toContain('De su contrato');
    expect(propio.textContent).toMatch(/De lo que Divoox gana con su equipo\s*50 %/);
    expect(propio.textContent).toMatch(/Del saldo que vende, aparte\s*0 %/);
    expect(propio.textContent).toMatch(/De lo que Divoox cobra a sus comercios\s*50 %/);
    expect(screen.getByTestId('gerente-pct-gz-2').textContent).toContain('Los generales');
  });

  it('cambiarlos pide confirmación y manda lo escrito; lo vacío va como el general', async () => {
    const llamadas = servidor(() => LISTA([G()]));
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    await userEvent.click(await screen.findByTestId('editar-pct-gz-1'));
    await userEvent.type(screen.getByTestId('pct-propio-equipo'), '50');
    await userEvent.type(screen.getByTestId('pct-propio-saldo'), '0');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar sus porcentajes' }));
    expect(confirmar).toHaveBeenCalled();
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toEqual({
        equipo: 50,
        saldo: 0,
        restaurantes: null,
        puntosViaje: null,
        tasaViaje: null,
        alcance: null,
      }),
    );
    expect(
      await within(screen.getByTestId('gerente-gz-1')).findByText(
        'Listo: guardamos sus porcentajes.',
      ),
    ).toBeTruthy();
  });

  it('un porcentaje fuera de 0 a 100 no se manda', async () => {
    const llamadas = servidor(() => LISTA([G()]));
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    await userEvent.click(await screen.findByTestId('editar-pct-gz-1'));
    await userEvent.type(screen.getByTestId('pct-propio-equipo'), '150');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar sus porcentajes' }));
    expect(screen.getByRole('alert').textContent).toContain('de 0 a 100');
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
  });

  // C-REPARTO-ZONA (9 dic 2026): El Vigía. Elensi, 5 puntos de cada viaje de toda la zona.
  it('El Vigía: la ficha dice «5 puntos de cada viaje» y «Toda la zona»', async () => {
    servidor(() =>
      LISTA([
        G({
          porcentajes: {
            equipo: 33,
            saldo: 10,
            restaurantes: 0,
            propios: true,
            alcance: 'zona',
            puntosViaje: 500,
            tasaViaje: 1500,
          },
          ganancias: {
            semanaEnCurso: [
              {
                moneda: 'USD',
                saldoVendido: 0,
                comisionEquipo: 150,
                pctSaldo: 10,
                pctEquipo: 33,
                montoSaldo: 0,
                montoEquipo: 50,
                total: 50,
                puntosViaje: 500,
                tasaViaje: 1500,
                alcance: 'zona',
              },
            ],
            porPagar: [],
            pagado: [],
          },
        }),
      ]),
    );
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    expect((await screen.findByTestId('pct-equipo-gz-1')).textContent).toBe(
      '5 puntos de cada viaje (comisión del 15 %)',
    );
    expect(screen.getByTestId('pct-alcance-gz-1').textContent).toBe('Toda la zona');
    expect(screen.getByTestId('gerente-gz-1').textContent).toContain('5 puntos de cada viaje');
  });

  it('cargar 5 puntos de 15 en toda la zona manda centésimas; puntos sin comisión no se mandan', async () => {
    const llamadas = servidor(() => LISTA([G()]));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    await userEvent.click(await screen.findByTestId('editar-pct-gz-1'));
    await userEvent.type(screen.getByTestId('pct-propio-puntos'), '5');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar sus porcentajes' }));
    expect(screen.getByRole('alert').textContent).toContain('los dos');
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
    await userEvent.type(screen.getByTestId('pct-propio-tasa'), '15');
    await userEvent.selectOptions(screen.getByTestId('pct-propio-alcance'), 'zona');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar sus porcentajes' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toEqual({
        equipo: null,
        saldo: null,
        restaurantes: null,
        puntosViaje: 500,
        tasaViaje: 1500,
        alcance: 'zona',
      }),
    );
  });
});
