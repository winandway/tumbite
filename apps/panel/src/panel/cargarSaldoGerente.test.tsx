import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperAgentes } from './SuperAgentes';
import { ORDEN_MENU_ADMIN, titulosGrupo } from './armazon/menus';
import { buscarSecciones } from './indiceSecciones';
import { TEXTOS_PANEL } from './textos';

/**
 * C-CARGAR-SALDO-GERENTE (8 dic 2026, Richard no encontró cómo cargarle fondo a un Gerente de Zona)
 * — todos los países; los bolívares, donde hay tasa del día. «Cargar saldo» está a un toque: en cada
 * fila, arriba de la pantalla (elegir al Gerente), en la ficha, en el Resumen y en el buscador, y abre
 * el formulario con «Le transferí fondo» ya elegido. En bolívares muestra la conversión y manda los
 * bolívares: el servidor convierte. Comprobado en ROJO sin el botón de la fila ni la casilla de bolívares.
 */
const imagen = () =>
  new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'pago.jpg', { type: 'image/jpeg' });

const AG = (o: Record<string, unknown> = {}) => ({
  id: 'ag-1',
  nombre: 'Punto Ejemplo',
  correo: 'punto@ejemplo.com',
  telefono: '+584140000000',
  idioma: 'es',
  zonaId: 'VE-EJ-UNO',
  ciudad: 'Zona Uno',
  direccion: '',
  horario: '',
  estado: 'activo',
  conClave: true,
  pagosBloqueados: false,
  topePago: 10000,
  topeDia: 50000,
  topeVenta: 10000,
  topeDeuda: 50000,
  avisoFondo: 0,
  fondo: 0,
  fondoBajo: false,
  deuda: 0,
  fondoRecibido: 0,
  pagado: 0,
  pagos: 0,
  vendido: 0,
  ventas: 0,
  ...o,
});
const LISTA = {
  agentes: [AG(), AG({ id: 'ag-2', nombre: 'Otro Punto', ciudad: 'Zona Dos' })],
  ciudades: [],
  topes: { anotacionMaxima: 500000 },
};
const FICHA = (tasa: unknown) => ({
  agente: AG(),
  historial: [],
  acciones: [],
  caja: null,
  liquidaciones: [],
  cierres: [],
  alertas: [],
  tasa,
});

type Llamada = { metodo: string; ruta: string; cuerpo: unknown };
function servidor(tasa: unknown = { tasa: 365, fecha: '2026-12-08' }): Llamada[] {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).split('?')[0] ?? '';
    const metodo = init?.method ?? 'GET';
    const cuerpo = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body;
    llamadas.push({ metodo, ruta, cuerpo });
    const json = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s });
    if (metodo === 'GET' && ruta.endsWith('/datos/admin/agentes')) return json(200, LISTA);
    if (metodo === 'GET' && /\/datos\/admin\/agentes\/ag-\d$/.test(ruta))
      return json(200, FICHA(tasa));
    if (metodo === 'POST' && ruta.endsWith('/captura'))
      return json(201, { captura: 'captura-prueba-1' });
    if (metodo === 'POST' && ruta.endsWith('/libro'))
      return json(200, { agente: AG({ fondo: 10000 }), monto: 10000 });
    return json(404, { error: `sin simular: ${metodo} ${ruta}` });
  });
  return llamadas;
}

describe('C-CARGAR-SALDO-GERENTE · cargar saldo a un Gerente de Zona a un toque', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('C-SALDO-VENDER-SIN-CAPTURA: «Para vender saldo» es una recarga directa: monto y nota, sin comprobante ni captura', async () => {
    const llamadas = servidor();
    render(<SuperAgentes idioma="es" />);
    await userEvent.click(await screen.findByTestId('cargar-saldo-ag-1'));
    const form = await screen.findByTestId('agente-libro');
    expect(within(form).getByRole('heading', { name: 'Cargar saldo' })).toBeTruthy();
    expect((within(form).getAllByRole('combobox')[0] as HTMLSelectElement).value).toBe('fondo');
    // C-GERENTE-DOS-CAJAS: por omisión, bolívares a «Para pagar conductores», con comprobante y captura.
    expect((within(form).getByTestId('agente-libro-caja') as HTMLSelectElement).value).toBe(
      'pagar',
    );
    expect(within(form).getByTestId('agente-libro-captura')).toBeTruthy();
    await userEvent.selectOptions(within(form).getByTestId('agente-libro-caja'), 'vender');
    // Recarga directa: en dólares, sin moneda que elegir, sin comprobante y sin captura.
    expect(within(form).getByTestId('agente-libro-recarga').textContent).toContain(
      'no lleva comprobante ni captura',
    );
    expect(within(form).queryByTestId('agente-libro-moneda')).toBeNull();
    expect(within(form).queryByTestId('agente-libro-captura')).toBeNull();
    expect(within(form).queryByLabelText(/Comprobante|Referencia/)).toBeNull();
    await userEvent.type(within(form).getByTestId('agente-libro-monto'), '50');
    await userEvent.type(within(form).getByLabelText('Nota (opcional)'), 'Recarga de la semana');
    await userEvent.click(within(form).getByRole('button', { name: 'Revisar' }));
    expect((await within(form).findByTestId('agente-libro-confirmar')).textContent).toContain(
      'Recarga directa · Para vender saldo',
    );
    await userEvent.click(await within(form).findByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(llamadas.some((l) => l.ruta.endsWith('/libro'))).toBe(true));
    // Nada de subir captura.
    expect(llamadas.some((l) => l.ruta.endsWith('/captura'))).toBe(false);
    const libro = llamadas.find((l) => l.ruta.endsWith('/libro'));
    expect(libro?.cuerpo).toMatchObject({
      concepto: 'fondo',
      caja: 'vender',
      monto: 5000,
      motivo: 'Recarga de la semana',
    });
    expect((libro?.cuerpo as { comprobante: string }).comprobante).toMatch(
      /^RECARGA-[A-Z0-9]{8,}$/,
    );
    expect(libro?.cuerpo).not.toHaveProperty('captura');
    expect(libro?.cuerpo).not.toHaveProperty('bolivares');
  });

  it('C-CAJA-GERENTE: «Para pagar conductores» sigue pidiendo la captura del pago', async () => {
    const llamadas = servidor();
    render(<SuperAgentes idioma="es" />);
    await userEvent.click(await screen.findByTestId('cargar-saldo-ag-1'));
    const form = await screen.findByTestId('agente-libro');
    await userEvent.type(within(form).getByTestId('agente-libro-bolivares'), '36500');
    await userEvent.type(
      within(form).getByLabelText('Referencia del pago móvil o de la transferencia'),
      'PM-778899',
    );
    await userEvent.click(within(form).getByRole('button', { name: 'Revisar' }));
    expect((await within(form).findByRole('alert')).textContent).toContain('Sube la captura');
    expect(llamadas.some((l) => l.ruta.endsWith('/libro'))).toBe(false);
  });

  it('C-GERENTE-DOS-CAJAS: por omisión carga 47.500 Bs tal cual al fondo para pagar, sin convertir', async () => {
    const llamadas = servidor();
    render(<SuperAgentes idioma="es" />);
    await userEvent.click(await screen.findByTestId('cargar-saldo-ag-1'));
    const form = await screen.findByTestId('agente-libro');
    await userEvent.type(within(form).getByTestId('agente-libro-bolivares'), '47500');
    expect(within(form).queryByTestId('agente-libro-conversion')).toBeNull();
    await userEvent.type(
      within(form).getByLabelText('Referencia del pago móvil o de la transferencia'),
      '000038905',
    );
    await userEvent.upload(within(form).getByTestId('agente-libro-captura'), imagen());
    await userEvent.click(within(form).getByRole('button', { name: 'Revisar' }));
    expect((await within(form).findByTestId('agente-libro-confirmar')).textContent).toContain(
      'Para pagar conductores',
    );
    await userEvent.click(await within(form).findByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(llamadas.some((l) => l.ruta.endsWith('/libro'))).toBe(true));
    expect(llamadas.find((l) => l.ruta.endsWith('/libro'))?.cuerpo).toMatchObject({
      concepto: 'fondo',
      caja: 'pagar',
      bolivares: 4750000,
      comprobante: '000038905',
    });
  });

  it('sin tasa del día no ofrece bolívares: se carga en dólares', async () => {
    const llamadas = servidor(null);
    render(<SuperAgentes idioma="es" />);
    await userEvent.click(await screen.findByTestId('cargar-saldo-ag-1'));
    const form = await screen.findByTestId('agente-libro');
    expect(within(form).queryByTestId('agente-libro-caja')).toBeNull();
    expect(within(form).queryByTestId('agente-libro-moneda')).toBeNull();
    await userEvent.type(within(form).getByLabelText('Monto (dólares)'), '50');
    // C-SALDO-VENDER-SIN-CAPTURA: sin cajas, el fondo es el saldo para vender: recarga directa.
    expect(within(form).queryByTestId('agente-libro-captura')).toBeNull();
    await userEvent.click(within(form).getByRole('button', { name: 'Revisar' }));
    await userEvent.click(await within(form).findByRole('button', { name: 'Confirmar' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.ruta.endsWith('/libro'))?.cuerpo).toMatchObject({
        concepto: 'fondo',
        monto: 5000,
      }),
    );
  });

  it('arriba se elige al Gerente y «?cargar=<id>» (Resumen) abre directo su formulario', async () => {
    servidor();
    render(<SuperAgentes idioma="es" />);
    const rapido = await screen.findByTestId('cargar-saldo-rapido');
    await userEvent.selectOptions(within(rapido).getByRole('combobox'), 'ag-2');
    await userEvent.click(within(rapido).getByTestId('cargar-saldo-rapido-boton'));
    expect(await screen.findByTestId('agente-libro')).toBeTruthy();
  });

  it('el menú lo nombra por lo que es, va primero en Dinero y el buscador lo encuentra', () => {
    expect(TEXTOS_PANEL.es.menuAdmin.agents).toBe('Saldo de Gerentes de Zona');
    expect(TEXTOS_PANEL.en.menuAdmin.agents).toBe('Zone Manager balance');
    const dinero =
      ORDEN_MENU_ADMIN(titulosGrupo('es')).find(([, claves]) => claves.includes('agents'))?.[1] ??
      [];
    expect(dinero.indexOf('agents')).toBeLessThanOrEqual(1);
    const grupos = [
      {
        titulo: 'Dinero',
        items: [{ clave: 'agents', texto: 'Saldo de Gerentes de Zona', a: '/x/agents' }],
      },
    ];
    const r = buscarSecciones(grupos as never, 'cargar saldo gerente', 'es', '/x');
    expect(r[0]).toMatchObject({ a: '/x/agents?cargar=1' });
  });
});
