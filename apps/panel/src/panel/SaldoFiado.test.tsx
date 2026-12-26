import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperSaldoConductores } from './SuperSaldoConductores';
import { ReciboSaldoPublico } from '../sitio/ReciboSaldoPublico';

/**
 * C-FIADO-RECIBO (26 dic 2026, Richard, caso C-6) en el panel — todos los países. El motivo es una
 * lista fija con «Abono» y «Fiado», se avisa antes de abonar a quien debe, al guardar sale el recibo
 * para mandar por WhatsApp, la deuda se ve en rojo, se busca por celular o placa y un pago no se
 * registra sin captura.
 */
type Pedido = { metodo: string; ruta: string; cuerpo: Record<string, unknown> | undefined };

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
const RECIBO = {
  id: 'rec1',
  numero: 'R-000128',
  nombre: 'Carlos',
  conductor: 'Carlos MENDOZA',
  ciudad: 'Ciudad Ejemplo',
  monto: 1_000,
  moneda: 'USD',
  motivo: 'fiado',
  fecha: '2026-12-26 15:00:00',
  estado: 'vigente',
  autor: 'Soporte Ejemplo',
  debeDespues: 3_000,
  llave: 'x'.repeat(43),
  url: `https://divoox.com/es/balance-receipt/${'x'.repeat(43)}`,
  urlEn: `https://divoox.com/balance-receipt/${'x'.repeat(43)}`,
  pdf: `https://divoox.com/datos/publico/recibo-saldo/${'x'.repeat(43)}/pdf`,
};

function servidor(pedidos: Pedido[], opciones: { debe?: number } = {}) {
  const debe = opciones.debe ?? 2_000;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    const metodo = init?.method ?? 'GET';
    const cuerpo =
      typeof init?.body === 'string'
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : undefined;
    pedidos.push({ metodo, ruta, cuerpo });
    const json = (datos: unknown, status = 200) => new Response(JSON.stringify(datos), { status });
    if (ruta.replace(/\?.*$/, '').endsWith('/conductores-ciudad/fiados'))
      return json({
        deudores: [
          {
            id: 'a',
            nombre: 'Carlos MENDOZA',
            celular: '',
            ciudad: 'Ciudad Ejemplo',
            moneda: 'USD',
            debe,
            desde: '2026-12-25 10:00:00',
          },
        ],
      });
    if (ruta.endsWith('/a/fiado') || ruta.endsWith('/b/fiado'))
      return json({
        moneda: 'USD',
        debe: ruta.endsWith('/a/fiado') ? debe : 0,
        tope: 5_000,
        movimientos: [],
        recibos: [],
        cargasParaPasar: [],
      });
    if (ruta.includes('/recibos-saldo/')) return json({ recibo: RECIBO });
    if (metodo === 'POST' && ruta.endsWith('/saldo'))
      return json({
        id: 'carga1',
        saldo: 1_500,
        moneda: 'USD',
        fiado: true,
        debe: 3_000,
        recibo: { id: 'rec1' },
      });
    if (metodo === 'POST' && ruta.endsWith('/fiado/captura'))
      return json({ captura: 'captura-123456' }, 201);
    if (metodo === 'POST' && ruta.endsWith('/fiado/pagos'))
      return json({ id: 'pago1', moneda: 'USD', debe: 1_500, recibo: { id: 'rec1' } }, 201);
    return json({
      zonas: [{ id: 'Z1', nombre: 'Ciudad Ejemplo', pais: 'VE', moneda: 'USD' }],
      ciudad: {
        zonaId: 'Z1',
        moneda: 'USD',
        total: 2,
        activos: 2,
        conectados: 0,
        sinSaldo: 0,
        debenFiado: 1,
        totalFiado: debe,
        conductores: [
          conductor('a', 'Carlos MENDOZA', { celular: '+58 555-0101', placas: 'AB123CD', debe }),
          conductor('b', 'Beto ROJAS', { celular: '+58 555-0199', placas: 'ZZ999ZZ' }),
        ],
      },
      regalosNuevos: [],
      regalosComercio: [],
      topes: { cargaMaxima: 5_000, regaloNuevoMaximo: 1_000, presupuestoRegaloNuevoMaximo: 100 },
    });
  });
}

const fila = (nombre: string) => {
  const tr = within(screen.getByTestId('saldo-tabla')).getByText(nombre).closest('tr');
  if (!tr) throw new Error(`sin fila para ${nombre}`);
  return tr;
};

describe('C-FIADO-RECIBO en «Saldo de conductores»', () => {
  let pedidos: Pedido[] = [];
  beforeEach(() => {
    localStorage.clear();
    pedidos = [];
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('la deuda sale en rojo en la fila y en la tarjeta de quién debe, con sus botones con nombre', async () => {
    servidor(pedidos);
    render(<SuperSaldoConductores idioma="es" />);
    await screen.findByTestId('saldo-tabla');
    const celda = within(fila('Carlos MENDOZA')).getByTestId('saldo-debe');
    expect(celda.textContent).toContain('20');
    expect(celda.className).toContain('peligro');
    expect(within(fila('Beto ROJAS')).getByTestId('saldo-debe').className).not.toContain('peligro');
    const tarjetas = await screen.findByTestId('fiado-deudores');
    expect(tarjetas.querySelector('.pd-caso-monto-problema')?.textContent).toContain('20');
    expect(
      within(tarjetas).getByRole('button', { name: 'Registrar pago de Carlos MENDOZA' }),
    ).toBeTruthy();
    expect(within(tarjetas).getByTestId('caso-ciudad').textContent).toBe('Ciudad Ejemplo');
  });

  it('«Quién debe fiado» empieza por la ciudad elegida arriba y un botón la abre a todas', async () => {
    servidor(pedidos);
    render(<SuperSaldoConductores idioma="es" />);
    await screen.findByTestId('fiado-deudores');
    const listas = () =>
      pedidos.filter((p) => p.ruta.includes('/conductores-ciudad/fiados')).map((p) => p.ruta);
    expect(listas().at(-1)).toMatch(/\/fiados\?zona=Z1$/);
    expect(screen.getByText('Quién debe fiado en Ciudad Ejemplo')).toBeTruthy();
    fireEvent.click(screen.getByTestId('fiado-todas'));
    await waitFor(() => expect(listas().at(-1)).toMatch(/\/fiados$/));
    expect(screen.getByTestId('fiado-todas').textContent).toBe('Ver solo Ciudad Ejemplo');
  });

  it('el buscador encuentra por celular y por placa', async () => {
    servidor(pedidos);
    render(<SuperSaldoConductores idioma="es" />);
    await screen.findByTestId('saldo-tabla');
    const buscador = screen.getByRole('searchbox', { name: 'Buscar conductor' });
    await userEvent.type(buscador, '0101');
    expect(within(screen.getByTestId('saldo-tabla')).queryByText('Beto ROJAS')).toBeNull();
    expect(fila('Carlos MENDOZA')).toBeTruthy();
    await userEvent.clear(buscador);
    await userEvent.type(buscador, 'zz-999');
    expect(within(screen.getByTestId('saldo-tabla')).queryByText('Carlos MENDOZA')).toBeNull();
    expect(fila('Beto ROJAS')).toBeTruthy();
  });

  it('el motivo es una lista fija con Abono y Fiado; abonar a quien debe avisa antes', async () => {
    servidor(pedidos);
    render(<SuperSaldoConductores idioma="es" />);
    await screen.findByTestId('saldo-tabla');
    await userEvent.click(within(fila('Carlos MENDOZA')).getByRole('button', { name: 'Cargar' }));
    const motivo = screen.getByTestId('saldo-motivo') as HTMLSelectElement;
    expect([...motivo.options].map((o) => o.textContent)).toEqual([
      'Regalo de arranque',
      'Pagó por pago móvil',
      'Corrección del equipo',
      'Abono',
      'Fiado',
    ]);
    expect(screen.queryByTestId('saldo-aviso-abono')).toBeNull();
    await userEvent.selectOptions(motivo, 'abono');
    await waitFor(() =>
      expect(screen.getByTestId('saldo-aviso-abono').textContent).toMatch(/NO baja esa deuda/),
    );
  });

  it('un fiado dice cuánto va a quedar debiendo, manda el motivo fijo con su clave y muestra el recibo', async () => {
    servidor(pedidos);
    render(<SuperSaldoConductores idioma="es" />);
    await screen.findByTestId('saldo-tabla');
    await userEvent.click(within(fila('Carlos MENDOZA')).getByRole('button', { name: 'Cargar' }));
    const carga = screen.getByTestId('saldo-carga');
    await userEvent.type(carga.querySelector('input[type="number"]') as HTMLInputElement, '10');
    await userEvent.selectOptions(screen.getByTestId('saldo-motivo'), 'fiado');
    await waitFor(() =>
      expect(screen.getByTestId('saldo-aviso-fiado').textContent).toMatch(/quedará debiendo/),
    );
    await userEvent.click(within(carga).getByRole('button', { name: 'Revisar la carga' }));
    expect(screen.getByTestId('saldo-confirmar-texto').textContent).toMatch(/FIAR/);
    await userEvent.click(within(carga).getByRole('button', { name: 'Confirmar la carga' }));
    const recibo = await screen.findByTestId('recibo-saldo');
    await within(recibo).findByText(/R-000128/);
    const enviado = pedidos.find((p) => p.metodo === 'POST' && p.ruta.endsWith('/a/saldo'));
    expect(enviado?.cuerpo).toMatchObject({ monto: 1_000, clase: 'fiado', motivo: 'Fiado' });
    expect(String(enviado?.cuerpo?.clave).length).toBeGreaterThanOrEqual(8);
    // El monto de un fiado va en rojo y lo que queda debiendo también.
    expect(within(recibo).getByTestId('recibo-saldo-monto').className).toContain('problema');
    expect(within(recibo).getByTestId('recibo-saldo-debe').className).toContain('peligro');
    // El WhatsApp lleva el enlace público y solo el nombre de pila.
    const wa = within(recibo).getByTestId('recibo-saldo-whatsapp').getAttribute('href') ?? '';
    const texto = decodeURIComponent(wa.split('text=')[1] ?? '');
    expect(texto).toContain('/es/balance-receipt/');
    expect(texto).toContain('Carlos');
    expect(texto).not.toContain('MENDOZA');
    expect(screen.getByText('Saldo cargado.')).toBeTruthy();
  });

  it('un pago de fiado no se registra sin captura; con captura, sí', async () => {
    servidor(pedidos);
    render(<SuperSaldoConductores idioma="es" />);
    const tarjetas = await screen.findByTestId('fiado-deudores');
    await userEvent.click(
      within(tarjetas).getByRole('button', { name: 'Registrar pago de Carlos MENDOZA' }),
    );
    const pago = await screen.findByTestId('fiado-pago');
    await userEvent.type(pago.querySelector('input[type="number"]') as HTMLInputElement, '5');
    await userEvent.click(within(pago).getByRole('button', { name: /Registrar pago de/ }));
    expect(screen.getByText(/Sin captura no se anota/)).toBeTruthy();
    expect(pedidos.some((p) => p.ruta.endsWith('/fiado/pagos'))).toBe(false);
    await userEvent.upload(
      screen.getByTestId('fiado-captura'),
      new File([new Uint8Array([0xff, 0xd8, 0xff])], 'pago.jpg', { type: 'image/jpeg' }),
    );
    await screen.findByTestId('fiado-captura-lista');
    await userEvent.click(within(pago).getByRole('button', { name: /Registrar pago de/ }));
    await waitFor(() => {
      const p = pedidos.find((x) => x.ruta.endsWith('/fiado/pagos'));
      expect(p?.cuerpo).toMatchObject({ monto: 500, captura: 'captura-123456' });
    });
    expect(await screen.findByText('Pago anotado.')).toBeTruthy();
  });
});

describe('C-FIADO-RECIBO: el recibo público', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra solo lo mínimo, con el monto de un abono en verde, y no se indexa', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({
            recibo: {
              numero: 'R-000131',
              nombre: 'Carlos',
              monto: 1_000,
              moneda: 'USD',
              motivo: 'abono',
              fecha: '2026-12-26 15:00:00',
              estado: 'vigente',
            },
          }),
          { status: 200 },
        ),
    );
    render(<ReciboSaldoPublico llave={'x'.repeat(43)} idioma="es" />);
    const pagina = await screen.findByTestId('recibo-publico');
    await within(pagina).findByText('R-000131');
    expect(within(pagina).getByText('Abono')).toBeTruthy();
    expect(pagina.querySelector('.recibo-publico-monto')?.className).toContain('entra');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toContain(
      'noindex',
    );
  });

  it('una llave que no existe dice que el enlace no existe', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(JSON.stringify({ error: 'Este enlace no existe.' }), { status: 404 }),
    );
    render(<ReciboSaldoPublico llave={'y'.repeat(43)} idioma="en" />);
    expect(await screen.findByText('This link does not exist.')).toBeTruthy();
  });
});
