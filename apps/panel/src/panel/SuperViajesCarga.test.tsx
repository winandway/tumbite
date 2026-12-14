import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SesionArmazon } from './armazon/Armazon';
import { SuperViajes, valoresDeTarifa } from './SuperViajes';
import { factoresCargaDeTexto, lineasTarifaCarga } from './tarifaCarga';

/**
 * C-CARGA (8 dic 2026, orden de Richard: «todo lo de los camiones» funcional) — todos los países. La
 * tarifa de Carga y mudanzas de una ciudad se escribe en «Viajes · Emergencias y tarifas»: la base es
 * la de la pick-up; cada vehículo más grande va por su factor (× 1,25) y vacío = la ciudad no lo
 * ofrece; «Por ayudante» es un monto fijo por ayudante, que es del conductor.
 */
type Llamada = { url: string; metodo: string; cuerpo?: unknown };

function servidor(llamadas: Llamada[], tarifas: unknown[] = []) {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    const metodo = init?.method ?? 'GET';
    llamadas.push({
      url: u,
      metodo,
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (u.includes('/datos/admin/panico/sin-atender'))
      return new Response(JSON.stringify({ cantidad: 0, ultimo: null, zonasSinResponsable: [] }));
    if (u.includes('/datos/admin/viajes/precios-zona'))
      return new Response(JSON.stringify({ rutas: [] }));
    if (u.includes('/datos/admin/viajes/ajustes'))
      return new Response(JSON.stringify({ ajustes: [] }));
    if (metodo === 'POST' && u.endsWith('/datos/admin/viajes/tarifas'))
      return new Response(JSON.stringify({ ok: true }), { status: 201 });
    if (u.includes('/datos/admin/viajes'))
      return new Response(JSON.stringify({ emergencias: [], viajes: [], tarifas }));
    return new Response(JSON.stringify({}));
  });
}

const SESION = {
  usuario: { id: 'emp-1', nombre: 'Equipo', correo: 'e@ejemplo.com', rol: 'admin' },
  idioma: 'es',
  cambiar: () => {},
  salir: () => {},
} as never;

/** El formulario de «Nueva tarifa» (otras secciones de la pantalla también tienen «Servicio»). */
const formulario = () =>
  within(
    screen
      .getByRole('heading', { name: 'Nueva tarifa (cierra la anterior de esa ciudad)' })
      .closest('form') as HTMLElement,
  );

const pintar = (idioma: 'es' | 'en' = 'es') =>
  render(
    <SesionArmazon.Provider value={SESION}>
      <SuperViajes base="/panel/super" idioma={idioma} />
    </SesionArmazon.Provider>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const TARIFA_CARGA = {
  id: 't1',
  zona: 'VE-MER-ELVIGIA',
  zonaNombre: 'El Vigía',
  moneda: 'USD',
  servicio: 'carga',
  base: 400,
  porKm: 70,
  porMinuto: 8,
  minimo: 800,
  cargoFijo: 0,
  porMinutoEspera: 10,
  cargoCancelacion: 200,
  cargoNoSePresento: 300,
  esperaGratisS: 1800,
  cancelacionGratisS: 120,
  redondeo: 50,
  dePrueba: true,
  creadaEn: '2026-12-08 10:00:00',
  cargaVanPb: 12_500,
  carga350Pb: 19_000,
  cargaMudanzaPb: 31_000,
  cargoAyudante: 500,
};

describe('C-CARGA · los factores de la tarifa', () => {
  it('se escriben como «veces el precio de la pick-up» y se guardan en puntos básicos', () => {
    expect(
      factoresCargaDeTexto({
        cargaVan: '1,25',
        carga350: '1.9',
        cargaCerrado: '',
        cargaMudanza: '3,1',
      }),
    ).toEqual({
      ok: true,
      factores: { cargaVanPb: 12_500, carga350Pb: 19_000, cargaMudanzaPb: 31_000 },
    });
  });

  it('vacío = la ciudad no ofrece ese vehículo; fuera de 1 a 6 se dice en palabras', () => {
    expect(
      factoresCargaDeTexto({ cargaVan: '', carga350: '', cargaCerrado: '', cargaMudanza: '' }),
    ).toEqual({
      ok: true,
      factores: {},
    });
    expect(
      factoresCargaDeTexto({ cargaVan: '0,8', carga350: '', cargaCerrado: '', cargaMudanza: '' })
        .ok,
    ).toBe(false);
    expect(
      factoresCargaDeTexto({ cargaVan: '7', carga350: '', cargaCerrado: '', cargaMudanza: '' }).ok,
    ).toBe(false);
    expect(
      factoresCargaDeTexto({ cargaVan: 'abc', carga350: '', cargaCerrado: '', cargaMudanza: '' })
        .ok,
    ).toBe(false);
  });

  it('la lista dice cada vehículo con su multiplicador y lo de cada ayudante', () => {
    expect(lineasTarifaCarga(TARIFA_CARGA, 'es')).toEqual([
      'Pick-up (tarifa base)',
      'Van × 1,25',
      'Camión 350 × 1,9',
      'Mudanza × 3,1',
      'Por ayudante $5.00',
    ]);
    expect(lineasTarifaCarga({ ...TARIFA_CARGA, cargoAyudante: 0 }, 'en')).toEqual([
      'Pickup (base fare)',
      'Cargo van × 1.25',
      'Stake truck × 1.9',
      'Moving truck × 3.1',
      'No helpers',
    ]);
  });

  it('«Cambiar esta tarifa» carga los factores y el monto por ayudante en el formulario', () => {
    const v = valoresDeTarifa(TARIFA_CARGA as never);
    expect(v.servicio).toBe('carga');
    expect(v.cargaVan).toBe('1.25');
    expect(v.carga350).toBe('1.9');
    expect(v.cargaCerrado).toBe('');
    expect(v.cargaMudanza).toBe('3.1');
    expect(v.cargoAyudante).toBe('5.00');
  });
});

describe('C-CARGA · la pantalla de tarifas', () => {
  it('la tarifa activa de Carga se ve con sus vehículos y su monto por ayudante', async () => {
    servidor([], [TARIFA_CARGA]);
    pintar();
    expect(await screen.findByText(/Van × 1,25/)).toBeInTheDocument();
    expect(screen.getByText(/Por ayudante \$5\.00/)).toBeInTheDocument();
  });

  it('elegir Carga muestra los factores por vehículo y «Por ayudante», y los manda al guardar', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    pintar();
    await screen.findByText('No hay emergencias abiertas.');
    const f = formulario();
    await userEvent.selectOptions(f.getByLabelText('Servicio'), 'carga');
    // Lo de Carro (XL, paradas) no aplica a una carga.
    expect(f.queryByLabelText(/Camioneta \(XL\)/)).toBeNull();
    await userEvent.type(f.getByLabelText(/Código de la ciudad/), 'VE-MER-ELVIGIA');
    await userEvent.type(f.getByLabelText('Banderazo'), '4');
    await userEvent.type(f.getByLabelText('Por kilómetro'), '0.70');
    await userEvent.type(f.getByLabelText('Por minuto'), '0.08');
    await userEvent.type(f.getByLabelText('Precio mínimo'), '8');
    await userEvent.type(f.getByLabelText(/^Van: veces/), '1,25');
    await userEvent.type(f.getByLabelText(/^Camión 350: veces/), '1,9');
    await userEvent.type(f.getByLabelText(/^Por ayudante/), '5');
    await userEvent.type(f.getByLabelText('Motivo del cambio'), 'Carga El Vigía');
    await userEvent.click(f.getByRole('button', { name: 'Guardar tarifa' }));
    await waitFor(() => {
      const post = llamadas.find((l) => l.metodo === 'POST' && l.url.endsWith('/viajes/tarifas'));
      expect(post?.cuerpo).toMatchObject({
        servicio: 'carga',
        zona: 'VE-MER-ELVIGIA',
        tarifa: {
          base: 400,
          porKm: 70,
          minimo: 800,
          cargaVanPb: 12_500,
          carga350Pb: 19_000,
          cargoAyudante: 500,
        },
      });
      const tarifa = (post?.cuerpo as { tarifa: Record<string, unknown> }).tarifa;
      expect(tarifa.cargaCerradoPb).toBeUndefined();
      expect(tarifa.xlPb).toBeUndefined();
    });
  });

  it('un factor fuera de rango no se guarda y se dice por qué', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    pintar();
    await screen.findByText('No hay emergencias abiertas.');
    const f = formulario();
    await userEvent.selectOptions(f.getByLabelText('Servicio'), 'carga');
    await userEvent.type(f.getByLabelText(/^Van: veces/), '9');
    await userEvent.click(f.getByRole('button', { name: 'Guardar tarifa' }));
    expect(await screen.findByText(/van de 1 a 6/)).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'POST' && l.url.endsWith('/viajes/tarifas'))).toBe(
      false,
    );
  });

  it('C-CARGA-REFRIGERADA: las tres propuestas salen de la cava y se eligen con un toque', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    pintar();
    await screen.findByText('No hay emergencias abiertas.');
    const f = formulario();
    await userEvent.selectOptions(f.getByLabelText('Servicio'), 'carga');
    // El borrador de la prueba anterior (una van fuera de rango) no cuenta aquí.
    await userEvent.clear(f.getByLabelText(/^Van: veces/));
    await userEvent.clear(f.getByLabelText(/^Camión cava: veces/));
    expect(f.getByText(/Escribe primero el factor del camión cava/)).toBeInTheDocument();
    await userEvent.type(f.getByLabelText(/Código de la ciudad/), 'VE-MER-ELVIGIA');
    await userEvent.type(f.getByLabelText('Banderazo'), '4');
    await userEvent.type(f.getByLabelText('Por kilómetro'), '0.70');
    await userEvent.type(f.getByLabelText('Por minuto'), '0.08');
    await userEvent.type(f.getByLabelText('Precio mínimo'), '8');
    await userEvent.type(f.getByLabelText(/^Camión cava: veces/), '2,3');
    const propuestas = within(f.getByTestId('tarifa-propuestas-refrigerado'));
    expect(propuestas.getAllByRole('button')).toHaveLength(3);
    await userEvent.click(propuestas.getByRole('button', { name: /\+30 % sobre la cava/ }));
    expect(f.getByLabelText(/^Camión refrigerado: veces/)).toHaveValue('2.99');
    // El precio aprobado por Richard: mínimo de 25 USD por viaje refrigerado.
    await userEvent.clear(f.getByLabelText(/^Camión refrigerado: mínimo por viaje/));
    await userEvent.type(f.getByLabelText(/^Camión refrigerado: mínimo por viaje/), '25');
    await userEvent.type(f.getByLabelText('Motivo del cambio'), 'Refrigerado Valencia');
    await userEvent.click(f.getByRole('button', { name: 'Guardar tarifa' }));
    await waitFor(() => {
      const post = llamadas.find((l) => l.metodo === 'POST' && l.url.endsWith('/viajes/tarifas'));
      expect(post?.cuerpo).toMatchObject({
        tarifa: {
          cargaCerradoPb: 23_000,
          cargaRefrigeradoPb: 29_900,
          cargaRefrigeradoMinimo: 2_500,
        },
      });
    });
  });
});
