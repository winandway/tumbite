import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CapturaRecarga } from '../CapturaRecarga';
import { Recargas } from './Recargas';
import { RecargarPagoMovil } from '../panel/RecargarPagoMovil';
import { RecargasGerencia } from '../panel/RecargasGerencia';

/**
 * C-RECARGA-PAGO-MOVIL (13 dic 2026, Richard por Gerencia): la bandeja del Gerente («Sí llegó» con su
 * PIN, «No llegó» con motivo) y el «Ya pagué» del conductor en la web (monto en bolívares a la tasa del
 * día, referencia, banco y captura obligatoria; sin saldo del Gerente, el aviso en lugar del botón).
 */
const RECARGA = {
  id: 'rpm-1',
  monto: 500,
  pagadoEn: 'VES',
  tasa: 400,
  bs: 200_000,
  referencia: 'ABC12345',
  bancoOrigen: '0105',
  bancoOrigenNombre: 'Mercantil',
  estado: 'pendiente',
  motivo: null,
  creadoEn: '2026-12-13 15:00:00',
  atendidaEn: null,
  conductor: 'Conductor De Ejemplo',
  conductorId: 'c1',
  telefonoFinal: '0010',
};

const llamadas: { ruta: string; cuerpo: unknown }[] = [];
function servidor(rutas: Record<string, unknown>) {
  llamadas.length = 0;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    llamadas.push({ ruta, cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
    if (ruta.endsWith('/photo')) return new Response(new Blob(['x'], { type: 'image/webp' }));
    const r = new Map(Object.entries(rutas)).get(ruta);
    if (r === undefined) return new Response(JSON.stringify({ error: 'No hay.' }), { status: 404 });
    return new Response(JSON.stringify(r));
  });
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }),
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const dinero = (c: number) => `$${(c / 100).toFixed(2)}`;

describe('C-RECARGA-PAGO-MOVIL: bandeja del Gerente', () => {
  it('Gerencia pide la imagen solo al abrir y permite reintentar si falla', async () => {
    const cargar = vi
      .fn()
      .mockRejectedValueOnce(new Error('red'))
      .mockResolvedValue('data:image/png;base64,AA==');
    render(<CapturaRecarga idioma="en" ruta="/foto" cargar={cargar} texto="See the screenshot" />);
    expect(cargar).not.toHaveBeenCalled();
    await userEvent.click(screen.getByText('See the screenshot'));
    await userEvent.click(await screen.findByText('Retry'));
    expect(await screen.findByRole('img')).toBeTruthy();
    expect(cargar).toHaveBeenCalledTimes(2);
  });
  it('abre y cierra la captura en el panel sin navegar ni confirmar', async () => {
    servidor({ '/datos/agent/recharges': { pendientes: [RECARGA], atendidas: [] } });
    render(<Recargas idioma="es" dinero={dinero} />);
    const boton = await screen.findByRole('button', { name: 'Ver la captura' });
    const foto = boton.querySelector('img')?.getAttribute('src');
    expect(foto).toMatch(/^data:/);
    await userEvent.click(boton);
    const visor = screen.getByRole('dialog');
    expect(visor.querySelector('img')?.getAttribute('src')).toBe(foto);
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(llamadas.map((l) => l.ruta)).toEqual([
      '/datos/agent/recharges',
      '/datos/agent/recharges/rpm-1/photo',
    ]);
  });
  it('lleva al perfil si falta el pago móvil antes de vender', async () => {
    const perfil = vi.fn();
    vi.stubGlobal('fetch', async () => Response.json({ pendientes: [], atendidas: [] }));
    render(<Recargas idioma="es" dinero={dinero} alPerfil={perfil} alVender={vi.fn()} />);
    expect(screen.queryByText('Vender saldo')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Mi perfil' }));
    expect(perfil).toHaveBeenCalledOnce();
  });
  it('muestra monto, bolívares, referencia y banco; «Sí llegó» manda su PIN', async () => {
    servidor({
      '/datos/agent/recharges': { pendientes: [RECARGA], atendidas: [] },
      '/datos/agent/recharges/rpm-1/approve': { recarga: { ...RECARGA, estado: 'aprobada' } },
    });
    const vender = vi.fn();
    render(<Recargas idioma="es" dinero={dinero} alVender={vender} />);
    await userEvent.click(screen.getByRole('button', { name: 'Vender saldo' }));
    expect(vender).toHaveBeenCalledOnce();
    expect(await screen.findByText('Conductor De Ejemplo')).toBeTruthy();
    expect(screen.getByTestId('recarga-referencia').textContent).toBe('ABC12345');
    expect(screen.getByText(/Bs 2\.000,00/)).toBeTruthy();
    expect(screen.getByText('Mercantil')).toBeTruthy();
    expect(screen.queryByTestId('recarga-enviar-motivo')).toBeNull();
    await userEvent.click(screen.getByTestId('recarga-si'));
    expect((screen.getByTestId('recarga-acreditar') as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(screen.getByLabelText('Escribe tu PIN para confirmar'), '2580');
    await userEvent.click(screen.getByTestId('recarga-acreditar'));
    expect(llamadas.find((l) => l.ruta.endsWith('/approve'))?.cuerpo).toEqual({
      pin: '2580',
      recibido: 200_000,
    });
    expect(await screen.findByText(/el saldo ya está en la cuenta del conductor/)).toBeTruthy();
  });

  it('«No llegó» exige un motivo y lo manda', async () => {
    servidor({
      '/datos/agent/recharges': { pendientes: [RECARGA], atendidas: [] },
      '/datos/agent/recharges/rpm-1/reject': { recarga: { ...RECARGA, estado: 'rechazada' } },
    });
    render(<Recargas idioma="es" dinero={dinero} />);
    await userEvent.click(await screen.findByTestId('recarga-no'));
    expect((screen.getByTestId('recarga-enviar-motivo') as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByLabelText('La referencia no coincide'));
    await userEvent.click(screen.getByTestId('recarga-enviar-motivo'));
    expect(llamadas.find((l) => l.ruta.endsWith('/reject'))?.cuerpo).toEqual({
      motivo: 'La referencia no coincide',
    });
  });
});

/**
 * C-RECARGA-MONTO-RECIBIDO (24 dic 2026, caso real de Valencia): pidió 2,00 dólares (Bs 1.897,93) y
 * llegaron Bs 2.000,00.
 */
describe('C-RECARGA-MONTO-RECIBIDO: el monto que llegó, en las dos bandejas', () => {
  const VALENCIA = { ...RECARGA, monto: 200, tasa: 948.9664, bs: 189_793, recibidoMax: 379_586 };
  const HECHA = { ...VALENCIA, estado: 'aprobada', recibido: 200_000, acreditado: 210 };

  it('Gerente: viene con lo que dijo el conductor, se corrige y acredita lo que llegó', async () => {
    servidor({
      '/datos/agent/recharges': { pendientes: [VALENCIA], atendidas: [] },
      '/datos/agent/recharges/rpm-1/approve': { recarga: HECHA },
    });
    render(<Recargas idioma="es" dinero={dinero} />);
    await userEvent.click(await screen.findByTestId('recarga-si'));
    const casilla = screen.getByLabelText('Monto que llegó (Bs)') as HTMLInputElement;
    expect(casilla.value).toBe('1.897,93');
    const saldo = () => screen.getByTestId('recarga-a-acreditar');
    expect(saldo().textContent).toBe('Se acreditan $2.00');
    await userEvent.clear(casilla);
    await userEvent.type(casilla, '2.000,00');
    expect(saldo().textContent).toBe('Pidió $2.00, llegaron Bs 2.000,00: se acreditan $2.10');
    expect(saldo().querySelector('.texto-exito')?.textContent).toBe('$2.10');
    await userEvent.type(screen.getByLabelText('Escribe tu PIN para confirmar'), '2580');
    await userEvent.click(screen.getByTestId('recarga-acreditar'));
    expect(llamadas.find((l) => l.ruta.endsWith('/approve'))?.cuerpo).toEqual({
      pin: '2580',
      recibido: 200_000,
    });
    expect(await screen.findByText(/Se acreditaron \$2\.10\./)).toBeTruthy();
  });

  it('Gerente: si llegó menos, lo confirma aparte antes del PIN; cambiar el monto lo vuelve a pedir', async () => {
    servidor({
      '/datos/agent/recharges': {
        pendientes: [{ ...RECARGA, recibidoMax: 400_000 }],
        atendidas: [],
      },
      '/datos/agent/recharges/rpm-1/approve': { recarga: { ...RECARGA, estado: 'aprobada' } },
    });
    render(<Recargas idioma="es" dinero={dinero} />);
    await userEvent.click(await screen.findByTestId('recarga-si'));
    expect(screen.queryByTestId('recarga-confirma-menos')).toBeNull();
    const casilla = screen.getByTestId('recarga-recibido');
    await userEvent.clear(casilla);
    await userEvent.type(casilla, '1.000,00');
    const PIN = 'Escribe tu PIN para confirmar';
    expect(screen.queryByLabelText(PIN)).toBeNull();
    const CONFIRMO = 'Confirmo que llegó menos de lo pedido: se acreditan $2.50 en vez de $5.00.';
    await userEvent.click(screen.getByLabelText(CONFIRMO));
    expect(screen.getByLabelText(PIN)).toBeTruthy();
    await userEvent.type(casilla, '{Backspace}1');
    expect((screen.getByLabelText(CONFIRMO) as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByLabelText(PIN)).toBeNull();
    await userEvent.click(screen.getByLabelText(CONFIRMO));
    await userEvent.type(screen.getByLabelText(PIN), '2580');
    await userEvent.click(screen.getByTestId('recarga-acreditar'));
    expect(llamadas.find((l) => l.ruta.endsWith('/approve'))?.cuerpo).toEqual({
      pin: '2580',
      recibido: 100_001,
      confirmaMenos: true,
    });
  });

  it('Gerencia: con menos de lo pedido no acredita hasta confirmarlo aparte', async () => {
    servidor({
      '/datos/admin/recargas-pago-movil': {
        recargas: [{ ...RECARGA, responsable: 'Gerente De Ejemplo', ciudad: 'Ciudad de ejemplo' }],
        atendidas: [],
      },
      '/datos/admin/recargas-pago-movil/rpm-1/aprobar': { recarga: RECARGA },
    });
    render(
      <RecargasGerencia
        idioma="es"
        ciudades={[]}
        agentes={[]}
        dinero={dinero}
        alCambiar={() => undefined}
      />,
    );
    await userEvent.click(await screen.findByTestId('gerencia-recarga-si'));
    const casilla = screen.getByTestId('recarga-recibido');
    await userEvent.clear(casilla);
    await userEvent.type(casilla, '1000');
    const boton = screen.getByTestId('gerencia-recarga-acreditar') as HTMLButtonElement;
    expect(boton.disabled).toBe(true);
    await userEvent.click(screen.getByTestId('recarga-confirma-menos'));
    await userEvent.click(boton);
    expect(llamadas.find((l) => l.ruta.endsWith('/aprobar'))?.cuerpo).toEqual({
      recibido: 100_000,
      confirmaMenos: true,
    });
  });

  it('un cero de más o un texto no dejan acreditar, y dice por qué', async () => {
    servidor({ '/datos/agent/recharges': { pendientes: [VALENCIA], atendidas: [] } });
    render(<Recargas idioma="es" dinero={dinero} />);
    await userEvent.click(await screen.findByTestId('recarga-si'));
    await userEvent.type(screen.getByLabelText('Escribe tu PIN para confirmar'), '2580');
    const casilla = screen.getByTestId('recarga-recibido');
    const boton = screen.getByTestId('recarga-acreditar') as HTMLButtonElement;
    expect(boton.disabled).toBe(false);
    await userEvent.clear(casilla);
    expect(boton.disabled).toBe(true);
    expect(screen.getByTestId('recarga-a-acreditar').textContent).toMatch(/Escribe el monto/);
    await userEvent.type(casilla, '20.000,00');
    expect(boton.disabled).toBe(true);
    expect(screen.getByTestId('recarga-a-acreditar').textContent).toMatch(
      /hasta Bs 3\.795,86\. Revisa los ceros/,
    );
  });

  it('en inglés y pagada en dólares, la casilla va en dólares', async () => {
    servidor({
      '/datos/agent/recharges': {
        pendientes: [{ ...VALENCIA, pagadoEn: 'USD', tasa: null, bs: null, recibidoMax: 400 }],
        atendidas: [],
      },
    });
    render(<Recargas idioma="en" dinero={dinero} />);
    await userEvent.click(await screen.findByTestId('recarga-si'));
    const casilla = screen.getByLabelText('Amount that arrived (USD)') as HTMLInputElement;
    expect(casilla.value).toBe('2.00');
    await userEvent.clear(casilla);
    await userEvent.type(casilla, '2.50');
    expect(screen.getByTestId('recarga-a-acreditar').textContent).toBe(
      'Asked for $2.00, $2.50 arrived. Balance to credit: $2.50',
    );
  });

  it('«Últimas atendidas» dice lo pedido y lo recibido solo cuando difieren', async () => {
    servidor({
      '/datos/agent/recharges': {
        pendientes: [],
        atendidas: [
          HECHA,
          { ...HECHA, id: 'rpm-2', conductor: 'Otro', recibido: 189_793, acreditado: 200 },
        ],
      },
    });
    render(<Recargas idioma="es" dinero={dinero} />);
    const filas = await screen.findAllByRole('listitem');
    expect(filas[0]?.textContent).toBe(
      'Conductor De Ejemplo · $2.10 · ABC12345 · Aprobada · Pidió $2.00, llegaron Bs 2.000,00',
    );
    expect(filas[1]?.textContent).toBe('Otro · $2.00 · ABC12345 · Aprobada');
  });

  it('Gerencia: la misma casilla antes de acreditar, y sus últimas atendidas', async () => {
    const deGerencia = { responsable: 'Gerente De Ejemplo', ciudad: 'Ciudad de ejemplo' };
    servidor({
      '/datos/admin/recargas-pago-movil': {
        recargas: [{ ...VALENCIA, ...deGerencia }],
        atendidas: [{ ...HECHA, ...deGerencia, id: 'rpm-2' }],
      },
      '/datos/admin/recargas-pago-movil/rpm-1/aprobar': { recarga: HECHA },
    });
    render(
      <RecargasGerencia
        idioma="es"
        ciudades={[]}
        agentes={[]}
        dinero={dinero}
        alCambiar={() => undefined}
      />,
    );
    await userEvent.click(await screen.findByTestId('gerencia-recarga-si'));
    expect(llamadas.some((l) => l.ruta.endsWith('/aprobar'))).toBe(false);
    const casilla = screen.getByTestId('recarga-recibido');
    await userEvent.clear(casilla);
    await userEvent.type(casilla, '2000');
    expect(screen.getByTestId('recarga-a-acreditar').textContent).toBe(
      'Pidió $2.00, llegaron Bs 2.000,00: se acreditan $2.10',
    );
    expect(screen.getByTestId('gerencia-recargas-atendidas').textContent).toContain(
      '$2.10 · ABC12345 · Aprobada · Pidió $2.00, llegaron Bs 2.000,00',
    );
    await userEvent.click(screen.getByTestId('gerencia-recarga-acreditar'));
    expect(llamadas.find((l) => l.ruta.endsWith('/aprobar'))?.cuerpo).toEqual({
      recibido: 200_000,
    });
  });
});

const ESTADO = {
  disponible: true,
  motivo: null,
  receptor: {
    nombre: 'Gerente De Ejemplo',
    pagoMovil: {
      banco: '0102',
      bancoNombre: 'Venezuela',
      telefono: '04140000000',
      documento: 'V-00000000',
    },
  },
  tasa: { tasa: 400, fecha: '2026-12-13' },
  minimo: 200,
  maximo: 10_000,
  recargas: [],
};

describe('C-RECARGA-PAGO-MOVIL: «Ya pagué» del conductor en la web', () => {
  it('en bolívares muestra el monto exacto a la tasa del día y no deja enviar sin captura', async () => {
    servidor({ '/datos/repartidor/recargas-pago-movil': ESTADO });
    render(<RecargarPagoMovil idioma="es" />);
    await userEvent.click(await screen.findByTestId('recargar-ya-pague'));
    await userEvent.type(screen.getByTestId('recargar-monto'), '5');
    expect(screen.getByTestId('recargar-bs').textContent).toBe(
      'Paga exactamente Bs 2.000,00 (tasa BCV de hoy: 400).',
    );
    await userEvent.type(screen.getByTestId('recargar-referencia'), 'ABC12345');
    await userEvent.selectOptions(screen.getByTestId('recargar-banco'), '0105');
    expect((screen.getByTestId('recargar-enviar') as HTMLButtonElement).disabled).toBe(true);
  });

  it('bajo el mínimo dice cuál es', async () => {
    servidor({ '/datos/repartidor/recargas-pago-movil': ESTADO });
    render(<RecargarPagoMovil idioma="es" />);
    await userEvent.click(await screen.findByTestId('recargar-ya-pague'));
    await userEvent.type(screen.getByTestId('recargar-monto'), '1.99');
    expect(screen.getByTestId('recargar-motivo').textContent).toBe(
      'La recarga mínima en tu ciudad es de $2,00.',
    );
  });

  it('sin saldo del Gerente no aparece «Ya pagué»: aparece por qué', async () => {
    servidor({
      '/datos/repartidor/recargas-pago-movil': {
        ...ESTADO,
        disponible: false,
        motivo: 'sin_saldo',
      },
    });
    render(<RecargarPagoMovil idioma="es" />);
    expect((await screen.findByTestId('recargar-no-disponible')).textContent).toMatch(
      /No le pagues todavía/,
    );
    expect(screen.queryByTestId('recargar-ya-pague')).toBeNull();
  });
});
