// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CuponesComidaGerente } from './CuponesComidaGerente';

/**
 * C-CUPON-COMIDA-GERENTE en el panel del Gerente: anota el combo, su precio, cuántos y hasta cuándo,
 * con la captura del pago; el botón dice qué falta en vez de quedarse apagado; y cada cupón es un
 * tique con el combo, «la comida es gratis» y lo que se le paga al conductor. Los lotes llegan por
 * páginas y sus tiques se piden al abrirlos; un vencido no se ofrece ni se imprime; anular pide
 * confirmar.
 */
const CUPON = {
  codigo: 'CABCD2345',
  lote: 'lote-1',
  restaurante: 'Comercio de ejemplo',
  valor: 500,
  moneda: 'USD',
  estado: 'libre',
  vence: '2027-01-15',
  combo: 'Perro caliente con refresco',
};
const DATOS = {
  topes: { porLote: 40, porDia: 100, sinUsar: 200, diasMaximo: 60, valorMaximo: 2000 },
  uso: { hoy: 30, sinUsar: 2 },
  comercios: [
    {
      id: 'r1',
      nombre: 'Comercio de ejemplo',
      ciudad: 'Ciudad de ejemplo',
      moneda: 'USD',
      hoy: '2026-12-26',
      maximo: '2027-02-24',
    },
  ],
  sinCuenta: [{ nombre: 'Comercio sin cuenta', ciudad: 'Ciudad de ejemplo' }],
  lotes: [
    {
      lote: 'lote-1',
      restaurante: 'Comercio de ejemplo',
      combo: 'Perro caliente con refresco',
      valor: 500,
      moneda: 'USD',
      cantidad: 3,
      vence: '2027-01-15',
      libres: 1,
      enPedido: 0,
      usados: 1,
      vencidos: 1,
      anulados: 0,
    },
  ],
  siguiente: null as string | null,
};
const TIQUES = [
  CUPON,
  { ...CUPON, codigo: 'CWXYZ6789', estado: 'usado' },
  { ...CUPON, codigo: 'CVENC2345', estado: 'vencido' },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function conServidor(datos: unknown = DATOS) {
  const llamadas: { metodo: string; url: string; cuerpo: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const metodo = init?.method ?? 'GET';
      const esFoto = String(url).endsWith('/proof');
      llamadas.push({
        metodo,
        url: String(url),
        cuerpo: init?.body && !esFoto ? JSON.parse(String(init.body)) : null,
      });
      const cuerpo = esFoto
        ? { captura: 'captura-de-ejemplo-1' }
        : metodo === 'POST'
          ? String(url).endsWith('/void')
            ? { anulados: 1 }
            : { lote: 'lote-2', restaurante: 'Comercio de ejemplo', codigos: ['CNUEVO234'] }
          : /\/food-coupons\/lote-/.test(String(url))
            ? { cupones: TIQUES }
            : String(url).includes('before=')
              ? {
                  lotes: [{ ...DATOS.lotes[0], lote: 'lote-viejo', combo: 'Combo de antes' }],
                  siguiente: null,
                }
              : datos;
      return new Response(JSON.stringify(cuerpo), {
        status: metodo === 'POST' && !String(url).endsWith('/void') ? 201 : 200,
        headers: { 'content-type': 'application/json' },
      });
    }),
  );
  return llamadas;
}

const escribir = (etiqueta: RegExp, valor: string) =>
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });

describe('C-CUPON-COMIDA-GERENTE · la pantalla del Gerente', () => {
  it('el botón dice qué falta, y con todo y la captura manda el lote en centavos', async () => {
    const llamadas = conServidor();
    render(<CuponesComidaGerente idioma="es" cuenta="gerente-de-ejemplo" />);
    await screen.findByTestId('cupones-gerente-crear');
    const generar = screen.getByRole('button', { name: 'Generar cupones' });
    fireEvent.click(generar);
    expect((await screen.findByRole('alert')).textContent).toBe('Elige el comercio.');
    fireEvent.change(screen.getByLabelText(/^Comercio/), { target: { value: 'r1' } });
    escribir(/Qué combo lleva/, 'Perro caliente con refresco');
    escribir(/Precio de cada combo/, '4,50');
    escribir(/Cuántos combos/, '30');
    escribir(/Sirven hasta/, '2027-01-15');
    expect(screen.getByTestId('cupones-gerente-total').textContent).toMatch(/135/);
    fireEvent.click(generar);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Sube la captura del pago al comercio.',
    );
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
    const foto = new File([new Uint8Array([1, 2, 3])], 'pago.webp', { type: 'image/webp' });
    fireEvent.change(screen.getByTestId('cupones-gerente-captura'), { target: { files: [foto] } });
    await screen.findByText('Captura cargada');
    fireEvent.click(generar);
    await waitFor(() =>
      expect(
        llamadas.find((l) => l.url.endsWith('/food-coupons') && l.metodo === 'POST'),
      ).toBeTruthy(),
    );
    expect(
      llamadas.find((l) => l.url.endsWith('/food-coupons') && l.metodo === 'POST')!.cuerpo,
    ).toEqual({
      restauranteId: 'r1',
      combo: 'Perro caliente con refresco',
      valor: 450,
      cantidad: 30,
      vence: '2027-01-15',
      captura: 'captura-de-ejemplo-1',
    });
    expect((await screen.findByRole('status')).textContent).toMatch(
      /1 cupón para Comercio de ejemplo/,
    );
  });

  it('cada cupón es un tique con el combo, la comida gratis y la carrera al conductor', async () => {
    conServidor();
    render(<CuponesComidaGerente idioma="es" cuenta="gerente-de-ejemplo" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver los tiques' }));
    const tiques = await screen.findAllByTestId('tique-cupon');
    expect(tiques).toHaveLength(3);
    // El resumen del lote cuenta bien y en singular.
    expect(screen.getByTestId('cupones-gerente-lotes').textContent).toContain(
      '1 sin usar · 1 usado · 1 vencido',
    );
    const texto = tiques[0]!.textContent ?? '';
    expect(texto).toContain('Combo: Perro caliente con refresco');
    expect(texto).toContain('En Comercio de ejemplo');
    expect(texto).toContain('CABCD2345');
    expect(texto).toContain('La comida es gratis');
    expect(texto).toContain('le pagas al conductor la carrera y el servicio');
    // La fecha se lee como fecha, nunca cruda.
    expect(texto).toContain('15 de enero de 2027');
    expect(texto).not.toContain('2027-01-15');
    expect(texto).not.toMatch(/repartidor/i);
    // El libre se manda por WhatsApp con el tique entero; el usado ya no ofrece mandarlo.
    const enlace = tiques[0]!.querySelector('a');
    expect(decodeURIComponent(enlace?.getAttribute('href') ?? '')).toContain(
      'Combo: Perro caliente con refresco',
    );
    expect(tiques[1]!.querySelector('a')).toBeNull();
    expect(tiques[1]!.textContent).toContain('Usado');
    // El vencido se dice «Vencido» (no «Anulado»), no se ofrece y lleva la clase que no se imprime.
    expect(tiques[2]!.textContent).toContain('Vencido');
    expect(tiques[2]!.textContent).not.toContain('Anulado');
    expect(tiques[2]!.querySelector('a')).toBeNull();
    expect(tiques[2]!.className).toContain('tique-cupon-vencido');
    expect(screen.getByRole('button', { name: 'Imprimir los tiques' })).toBeTruthy();
  });

  it('anular pide confirmar, y un comercio sin cuenta de cobro se avisa en palabras', async () => {
    const llamadas = conServidor();
    render(<CuponesComidaGerente idioma="es" cuenta="gerente-de-ejemplo" />);
    expect((await screen.findByTestId('cupones-gerente-sin-cuenta')).textContent).toContain(
      'Comercio sin cuenta',
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Ver los tiques' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Anular los que no se usaron' }));
    // Un toque no anula: primero pregunta.
    expect(llamadas.some((l) => l.url.endsWith('/void'))).toBe(false);
    expect(screen.getByTestId('cupones-gerente-confirmar-anular').textContent).toContain(
      'No se puede deshacer',
    );
    fireEvent.click(screen.getByRole('button', { name: 'No, dejarlos' }));
    expect(screen.queryByTestId('cupones-gerente-confirmar-anular')).toBeNull();
    expect(llamadas.some((l) => l.url.endsWith('/void'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Anular los que no se usaron' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, anular' }));
    await waitFor(() => expect(llamadas.some((l) => l.url.endsWith('/void'))).toBe(true));
  });

  it('«hoy puedes generar» respeta también el tope de cupones sin usar', async () => {
    // Nada generado hoy, pero 190 sin usar de 200: solo caben 10.
    conServidor({ ...DATOS, uso: { hoy: 0, sinUsar: 190 } });
    render(<CuponesComidaGerente idioma="es" cuenta="gerente-de-ejemplo" />);
    expect(await screen.findByText(/Hoy puedes generar 10 más/)).toBeTruthy();
    expect(screen.queryByText(/Hoy puedes generar 100 más/)).toBeNull();
  });

  it('al anular un lote de una página vieja, ese lote sigue a la vista', async () => {
    const llamadas = conServidor({ ...DATOS, siguiente: '2026-12-01 10:00:00 lote-1' });
    render(<CuponesComidaGerente idioma="es" cuenta="gerente-de-ejemplo" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver cupones más viejos' }));
    const viejo = (await screen.findByText('Combo de antes')).closest('li')!;
    fireEvent.click(within(viejo).getByRole('button', { name: 'Ver los tiques' }));
    fireEvent.click(
      await within(viejo).findByRole('button', { name: 'Anular los que no se usaron' }),
    );
    fireEvent.click(within(viejo).getByRole('button', { name: 'Sí, anular' }));
    await waitFor(() =>
      expect(llamadas.some((l) => l.url.endsWith('/lote-viejo/void'))).toBe(true),
    );
    expect(await screen.findByText(/Se anuló 1 cupón/)).toBeTruthy();
    expect(screen.getByText('Combo de antes')).toBeTruthy();
  });

  it('los lotes más viejos se piden con «ver más» y no se pierden', async () => {
    conServidor({ ...DATOS, siguiente: '2026-12-01 10:00:00 lote-1' });
    render(<CuponesComidaGerente idioma="es" cuenta="gerente-de-ejemplo" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver cupones más viejos' }));
    expect(await screen.findByText('Combo de antes')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ver cupones más viejos' })).toBeNull();
  });

  it('en inglés el tique habla de «driver» y un servidor sin listas no rompe la pantalla', async () => {
    conServidor({ topes: DATOS.topes, uso: DATOS.uso });
    render(<CuponesComidaGerente idioma="en" cuenta="gerente-de-ejemplo" />);
    expect(await screen.findByText(/There is no approved business/)).toBeTruthy();
    cleanup();
    conServidor();
    render(<CuponesComidaGerente idioma="en" cuenta="gerente-de-ejemplo" />);
    fireEvent.click(await screen.findByRole('button', { name: 'See the tickets' }));
    const texto = (await screen.findAllByTestId('tique-cupon'))[0]!.textContent ?? '';
    expect(texto).toContain('The food is free');
    expect(texto).toContain('you pay the driver the delivery and the service');
    expect(texto).toContain('January 15, 2027');
  });
});
