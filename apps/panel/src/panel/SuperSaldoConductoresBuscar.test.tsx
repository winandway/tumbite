import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PAUSA_TECLAS_MS } from './memoriaBusqueda';
import { SuperSaldoConductores } from './SuperSaldoConductores';

/**
 * C-SALDO-BUSCAR-TODAS (1 ene 2027, Richard) — todos los países. El buscador de «Saldo de conductores»
 * solo miraba la ciudad abierta y decía que no había nadie. Reglas:
 * - lo escrito encuentra en todas las ciudades: primero la abierta, luego «En otras ciudades»;
 * - «Cargar» y «Fiado y recibos» funcionan ahí mismo, con la moneda y el tope de la ciudad de ESA persona;
 * - una sola pregunta al servidor por pausa de escritura, y la anterior se cancela;
 * - buscando, nadie y fallo son tres mensajes distintos: un fallo nunca dice que no hay nadie.
 */
const conductor = (id: string, nombre: string, extra: Record<string, unknown> = {}) => ({
  id,
  nombre,
  conectado: false,
  activo: true,
  saldo: 500,
  reservado: 0,
  ganancias: 0,
  carreras: 1,
  carreras7d: 1,
  regaloArranque: false,
  celular: '',
  placas: '',
  debe: 0,
  ...extra,
});
const ICA = { zonaId: 'PE-ICA-ICA', ciudad: 'Ica', moneda: 'PEN', cargaMaxima: 20_000 };
const TUCANI = { zonaId: 'VE-MER-TUCANI', ciudad: 'Tucaní', moneda: 'USD', cargaMaxima: 5_000 };
const ABIERTA = { zonaId: 'VE-MER-ELVIGIA', ciudad: 'El Vigía', moneda: 'USD', cargaMaxima: 5_000 };
const AQUI = [
  conductor('a', 'Ana PÉREZ', { celular: '+584145550101' }),
  conductor('b', 'Beto ROJAS'),
];

type Pedido = { url: string; metodo: string; senal?: AbortSignal | null };
let pedidos: Pedido[] = [];
let buscar: (q: string) => Response | Promise<Response>;
let locales = AQUI;
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
const delBuscador = () => pedidos.filter((p) => p.url.includes('/conductores-ciudad/buscar'));

beforeEach(() => {
  localStorage.clear();
  pedidos = [];
  locales = AQUI;
  buscar = () => json({ conductores: [], sobran: 0 });
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = new URL(String(url), 'https://x.test');
    pedidos.push({ url: String(url), metodo: init?.method ?? 'GET', senal: init?.signal });
    if (u.pathname.endsWith('/conductores-ciudad/buscar')) return buscar(u.searchParams.get('q')!);
    if (u.pathname.endsWith('/fiado'))
      return json({
        moneda: 'PEN',
        debe: 0,
        tope: 20_000,
        movimientos: [],
        recibos: [],
        cargasParaPasar: [],
      });
    if (u.pathname.endsWith('/conductores-ciudad'))
      return json({
        zonas: [
          { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía', pais: 'VE', moneda: 'USD' },
          { id: 'PE-ICA-ICA', nombre: 'Ica', pais: 'PE', moneda: 'PEN' },
        ],
        ciudad: {
          zonaId: 'VE-MER-ELVIGIA',
          moneda: 'USD',
          total: locales.length,
          activos: 0,
          conectados: 0,
          sinSaldo: 0,
          conductores: locales,
        },
        regalosNuevos: [],
        regalosComercio: [],
        topes: { cargaMaxima: 5_000, regaloNuevoMaximo: 1_000, presupuestoRegaloNuevoMaximo: 100 },
      });
    return json({});
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function abrir(idioma: 'es' | 'en' = 'es') {
  render(<SuperSaldoConductores idioma={idioma} />);
  await screen.findByTestId('saldo-tabla');
  return screen.getByRole('searchbox', {
    name: idioma === 'es' ? 'Buscar conductor' : 'Search driver',
  });
}

describe('C-SALDO-BUSCAR-TODAS: el buscador mira todas las ciudades', () => {
  it('quien está en otra ciudad sale con su ciudad y se le carga ahí mismo, en su moneda y con su tope', async () => {
    buscar = () => json({ conductores: [{ ...conductor('i', 'Iris NÚÑEZ'), ...ICA }], sobran: 0 });
    await userEvent.type(await abrir(), 'nunez iris');
    const otras = await screen.findByTestId('saldo-tabla-otras');
    const fila = within(otras).getByText('Iris NÚÑEZ').closest('tr')!;
    expect(within(fila).getByText('Ica')).toBeTruthy();
    expect(within(fila).getByText(/^S\/\s5\.00$/)).toBeTruthy();
    expect(screen.getByText('En otras ciudades')).toBeTruthy();
    expect(screen.queryByTestId('saldo-nadie')).toBeNull();

    await userEvent.click(within(fila).getByRole('button', { name: 'Cargar' }));
    const zona = screen.getByTestId('saldo-carga-zona');
    expect(within(zona).getByText('Cargar saldo a Iris NÚÑEZ')).toBeTruthy();
    expect(within(zona).getByText('Su ciudad: Ica')).toBeTruthy();
    expect(within(zona).getByText(/Tope fijo/).textContent).toMatch(/200/);
    expect(within(zona).getByText(/Tope fijo/).textContent).not.toMatch(/\$50/);
    await userEvent.type(within(zona).getByLabelText('Monto (soles)'), '30');
    await userEvent.click(within(zona).getByRole('button', { name: 'Revisar la carga' }));
    await userEvent.click(within(zona).getByRole('button', { name: 'Confirmar la carga' }));
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === 'POST')?.url).toContain(
        '/datos/admin/conductores-ciudad/i/saldo',
      ),
    );
  });

  it('«Fiado y recibos» abre la cuenta de quien está en otra ciudad', async () => {
    buscar = () => json({ conductores: [{ ...conductor('i', 'Iris NÚÑEZ'), ...ICA }], sobran: 0 });
    await userEvent.type(await abrir(), 'iris');
    const otras = await screen.findByTestId('saldo-tabla-otras');
    await userEvent.click(within(otras).getByRole('button', { name: 'Fiado y recibos' }));
    await waitFor(() =>
      expect(pedidos.some((p) => p.url.includes('/conductores-ciudad/i/fiado'))).toBe(true),
    );
  });

  it('primero la ciudad abierta y cada persona una sola vez, en SU ciudad', async () => {
    buscar = () =>
      json({
        conductores: [
          { ...conductor('a', 'Ana PÉREZ'), ...ABIERTA },
          // La lista de la ciudad abierta tiene un máximo: quien no cupo también sale ahí.
          { ...conductor('x', 'Anabel SOTO'), ...ABIERTA },
          { ...conductor('c', 'Ana CASTRO'), ...TUCANI },
        ],
        sobran: 1,
      });
    await userEvent.type(await abrir(), 'ana');
    const otras = await screen.findByTestId('saldo-tabla-otras');
    const aqui = screen.getByTestId('saldo-tabla');
    expect(within(aqui).getByText('Ana PÉREZ')).toBeTruthy();
    expect(within(aqui).getByText('Anabel SOTO')).toBeTruthy();
    expect(within(otras).getAllByRole('row')).toHaveLength(2);
    expect(within(otras).getByText('Tucaní')).toBeTruthy();
    expect(screen.getAllByText('Ana PÉREZ')).toHaveLength(1);
    // La abierta va antes.
    expect(aqui.compareDocumentPosition(otras) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText(/Hay más personas que coinciden/)).toBeTruthy();
  });

  it('en la ciudad abierta: palabras en cualquier orden y el celular con o sin el cero', async () => {
    const casilla = await abrir();
    for (const q of ['perez ana', '04145550101', '4145550101']) {
      await userEvent.clear(casilla);
      await userEvent.type(casilla, q);
      const tabla = screen.getByTestId('saldo-tabla');
      expect(within(tabla).getByText('Ana PÉREZ')).toBeTruthy();
      expect(within(tabla).queryByText('Beto ROJAS')).toBeNull();
    }
  });

  it('una sola pregunta por pausa, sin amarrarla a la ciudad abierta, y la anterior se cancela', async () => {
    buscar = () => new Promise<Response>(() => undefined);
    const casilla = await abrir();
    await userEvent.type(casilla, 'iris');
    await waitFor(() => expect(delBuscador()).toHaveLength(1));
    // Con `zona` la entrada preguntaría solo en la base de esa ciudad (celdas.ts).
    const url = new URL(delBuscador()[0]!.url, 'https://x.test');
    expect(url.searchParams.get('q')).toBe('iris');
    expect(url.searchParams.get('abierta')).toBe('VE-MER-ELVIGIA');
    expect(url.searchParams.has('zona')).toBe(false);
    await userEvent.type(casilla, ' nunez');
    await waitFor(() => expect(delBuscador()).toHaveLength(2));
    expect(delBuscador()[0]!.senal?.aborted).toBe(true);
    expect(delBuscador()[1]!.senal?.aborted).toBe(false);
    // Con una sola letra no se pregunta, y se dice.
    await userEvent.clear(casilla);
    await userEvent.type(casilla, 'z');
    await new Promise((r) => setTimeout(r, PAUSA_TECLAS_MS + 60));
    expect(delBuscador()).toHaveLength(2);
    expect(screen.getByText(/Escribe al menos dos letras/)).toBeTruthy();
  });

  it('buscando, nadie y fallo se dicen distinto; con el fallo se puede buscar otra vez', async () => {
    let soltar: (r: Response) => void = () => undefined;
    buscar = () =>
      new Promise<Response>((r) => {
        soltar = r;
      });
    await userEvent.type(await abrir(), 'zzz');
    expect(screen.getByText('Buscando en todas las ciudades…')).toBeTruthy();
    expect(screen.queryByTestId('saldo-nadie')).toBeNull();
    await waitFor(() => expect(delBuscador()).toHaveLength(1));
    soltar(json({ error: 'caída' }, 500));
    const aviso = await screen.findByTestId('saldo-buscar-fallo');
    expect(screen.queryByTestId('saldo-nadie')).toBeNull();
    expect(screen.queryByText('Buscando en todas las ciudades…')).toBeNull();
    buscar = () => json({ conductores: [], sobran: 0 });
    await userEvent.click(within(aviso).getByRole('button', { name: 'Buscar otra vez' }));
    expect(await screen.findByTestId('saldo-nadie')).toBeTruthy();
    expect(screen.queryByTestId('saldo-buscar-fallo')).toBeNull();
  });

  it('una ciudad abierta sin conductores también tiene buscador', async () => {
    locales = [];
    buscar = () =>
      json({ conductores: [{ ...conductor('c', 'Carla DÍAZ'), ...TUCANI }], sobran: 0 });
    render(<SuperSaldoConductores idioma="es" />);
    await userEvent.type(
      await screen.findByRole('searchbox', { name: 'Buscar conductor' }),
      'carla',
    );
    expect(
      within(await screen.findByTestId('saldo-tabla-otras')).getByText('Carla DÍAZ'),
    ).toBeTruthy();
  });

  it('a quien todavía no tiene ciudad se le ve, sin inventarle saldo ni dejar cargarle', async () => {
    buscar = () =>
      json({
        conductores: [
          {
            ...conductor('s', 'Sara LUNA'),
            zonaId: null,
            ciudad: null,
            moneda: null,
            cargaMaxima: 5_000,
          },
        ],
        sobran: 0,
      });
    await userEvent.type(await abrir(), 'sara');
    const otras = await screen.findByTestId('saldo-tabla-otras');
    expect(within(otras).getByText('Todavía sin ciudad')).toBeTruthy();
    expect(within(otras).queryByText(/\$/)).toBeNull();
    expect(
      (within(otras).getByRole('button', { name: 'Cargar' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(within(otras).getByText('Se le puede cargar cuando tenga su ciudad.')).toBeTruthy();
  });

  it('en inglés, todo en inglés', async () => {
    buscar = () =>
      json({
        conductores: [
          {
            ...conductor('d', 'Dana FOX'),
            zonaId: 'US-MI-NOVI',
            ciudad: 'Novi',
            moneda: 'USD',
            cargaMaxima: 5_000,
          },
        ],
        sobran: 0,
      });
    await userEvent.type(await abrir('en'), 'dana');
    expect(await screen.findByText('In other cities')).toBeTruthy();
    expect(screen.getByText('No one matches in El Vigía.')).toBeTruthy();
  });
});
