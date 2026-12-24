import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CapturaRecarga } from '../CapturaRecarga';
import { Recargas } from './Recargas';
import { RecargarPagoMovil } from '../panel/RecargarPagoMovil';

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
    expect(llamadas.find((l) => l.ruta.endsWith('/approve'))?.cuerpo).toEqual({ pin: '2580' });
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
