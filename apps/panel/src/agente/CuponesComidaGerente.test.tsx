// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CuponesComidaGerente, lotesDe } from './CuponesComidaGerente';

/**
 * C-CUPON-COMIDA-GERENTE en el panel del Gerente: anota el combo, su precio, cuántos y hasta cuándo,
 * con la captura del pago; el botón dice qué falta en vez de quedarse apagado; y cada cupón es un
 * tique con el combo, «la comida es gratis» y «le pagas la carrera al conductor».
 */
const CUPON = {
  codigo: 'CABCD2345',
  lote: 'lote-1',
  restaurante: 'Comercio de ejemplo',
  valor: 500,
  moneda: 'USD',
  estado: 'libre',
  venceEn: '2027-01-15 23:59:59',
  combo: 'Perro caliente con refresco',
};
const DATOS = {
  topes: { porLote: 40, porDia: 100, sinUsar: 200, diasMaximo: 60, valorMaximo: 2000 },
  uso: { hoy: 30, sinUsar: 2 },
  fechas: { hoy: '2026-12-26', maximo: '2027-02-24' },
  comercios: [
    { id: 'r1', nombre: 'Comercio de ejemplo', ciudad: 'Ciudad de ejemplo', moneda: 'USD' },
  ],
  cupones: [CUPON, { ...CUPON, codigo: 'CWXYZ6789', estado: 'usado' }],
};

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
  it('agrupa los cupones por lote, lo más nuevo arriba', () => {
    const lotes = lotesDe([
      { ...CUPON, lote: 'b', estado: 'libre' as const },
      { ...CUPON, lote: 'a', estado: 'libre' as const },
      { ...CUPON, lote: 'b', estado: 'usado' as const },
    ]);
    expect(lotes.map((l) => [l.lote, l.cupones.length])).toEqual([
      ['b', 2],
      ['a', 1],
    ]);
  });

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
    expect(tiques).toHaveLength(2);
    const texto = tiques[0]!.textContent ?? '';
    expect(texto).toContain('Combo: Perro caliente con refresco');
    expect(texto).toContain('En Comercio de ejemplo');
    expect(texto).toContain('CABCD2345');
    expect(texto).toContain('La comida es gratis');
    expect(texto).toContain('le pagas la carrera al conductor');
    expect(texto).toContain('2027-01-15');
    expect(texto).not.toMatch(/repartidor/i);
    // El libre se manda por WhatsApp con el tique entero; el usado ya no ofrece mandarlo.
    const enlace = tiques[0]!.querySelector('a');
    expect(decodeURIComponent(enlace?.getAttribute('href') ?? '')).toContain(
      'Combo: Perro caliente con refresco',
    );
    expect(tiques[1]!.querySelector('a')).toBeNull();
    expect(tiques[1]!.textContent).toContain('Usado');
    expect(screen.getByRole('button', { name: 'Imprimir los tiques' })).toBeTruthy();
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
    expect(texto).toContain('you pay the driver for the delivery');
  });
});
