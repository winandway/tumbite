import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Recargas } from './Recargas';

/**
 * C-RECARGA-SIN-COMPROBANTE (30 dic 2026): «Un conductor me pagó y no aparece aquí» en el panel del
 * Gerente. Sin la opción del servidor no existe; tres pasos; cada freno se explica; y con la red caída el
 * mismo toque lleva la misma llave.
 */
vi.mock('../panel/SubirFoto', () => ({ reducirFoto: async (f: Blob) => f }));

const OPCION = { minimo: 200, maximo: 1_000, tasa: { tasa: 400, fecha: '2026-12-30' } };
const MISSING = '/datos/agent/recharges/missing';
type Llamada = { ruta: string; cuerpo: Record<string, unknown> | null };
const llamadas: Llamada[] = [];
let respuestas: (() => Response)[] = [];
function servidor(sinComprobante: unknown) {
  llamadas.length = 0;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    const cuerpo =
      typeof init?.body === 'string' ? (JSON.parse(init.body) as Llamada['cuerpo']) : null;
    llamadas.push({ ruta, cuerpo });
    if (ruta === '/datos/agent/recharges')
      return Response.json({ pendientes: [], atendidas: [], sinComprobante });
    if (ruta === '/datos/agent/drivers/find')
      return Response.json({
        conductor: { id: 'c1', nombre: 'Conductor De Ejemplo', telefonoFinal: '0010' },
      });
    if (ruta.startsWith(`${MISSING}/photo`))
      return Response.json({ captura: 'recarga-pm/c1/gerente-1' }, { status: 201 });
    if (ruta === MISSING) return respuestas.shift()!();
    return Response.json({ error: 'No hay.' }, { status: 404 });
  });
}
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  respuestas = [];
});
const dinero = (c: number) => `$${(c / 100).toFixed(2)}`;
const boton = (id: string) => screen.getByTestId(id) as HTMLButtonElement;

async function hastaElPago() {
  await userEvent.click(await screen.findByTestId('sin-comprobante-abrir'));
  await userEvent.type(screen.getByLabelText(/Celular del conductor/), '04147770010');
  await userEvent.click(screen.getByRole('button', { name: 'Seguir' }));
  expect((await screen.findByTestId('sin-comprobante-conductor')).textContent).toContain(
    'Conductor De Ejemplo',
  );
}
async function llenar() {
  await userEvent.type(screen.getByTestId('sin-comprobante-bs'), '2.000,00');
  await userEvent.type(screen.getByTestId('sin-comprobante-referencia'), '004512345678');
  await userEvent.upload(
    screen.getByTestId('sin-comprobante-captura'),
    new File(['x'], 'pago.png', { type: 'image/png' }),
  );
  await screen.findByText('Captura lista');
}

describe('C-RECARGA-SIN-COMPROBANTE: el botón del Gerente', () => {
  it('apagado no existe', async () => {
    servidor(null);
    render(<Recargas idioma="es" dinero={dinero} />);
    await screen.findByTestId('recargas-vacio');
    expect(screen.queryByTestId('sin-comprobante-abrir')).toBeNull();
  });

  it('los tres pasos: exige monto, referencia y captura; confirma con el nombre, el monto y el PIN', async () => {
    servidor(OPCION);
    const cambio = vi.fn();
    render(<Recargas idioma="es" dinero={dinero} alCambiar={cambio} />);
    await hastaElPago();
    expect(boton('sin-comprobante-revisar').disabled).toBe(true);
    await llenar();
    expect(screen.getByTestId('sin-comprobante-saldo').textContent).toContain('$5.00');
    await userEvent.click(boton('sin-comprobante-revisar'));
    const acreditar = boton('sin-comprobante-acreditar');
    expect(acreditar.textContent).toBe('Acreditar $5.00 a Conductor De Ejemplo');
    expect(acreditar.disabled).toBe(true);
    await userEvent.type(screen.getByTestId('sin-comprobante-pin'), '2580');
    respuestas = [
      () => Response.json({ recarga: { acreditado: 500, monto: 500 } }, { status: 201 }),
    ];
    await userEvent.click(acreditar);
    expect(await screen.findByText(/ya están en la cuenta de Conductor De Ejemplo/)).toBeTruthy();
    expect(llamadas.find((l) => l.ruta === MISSING)?.cuerpo).toMatchObject({
      conductorId: 'c1',
      bs: 200_000,
      tasaVista: 400,
      referencia: '004512345678',
      captura: 'recarga-pm/c1/gerente-1',
      pin: '2580',
    });
    expect(cambio).toHaveBeenCalled();
  });

  it('dice por qué no deja seguir: monto fuera de tope y referencia corta', async () => {
    servidor(OPCION);
    render(<Recargas idioma="es" dinero={dinero} />);
    await hastaElPago();
    await llenar();
    expect(boton('sin-comprobante-revisar').disabled).toBe(false);
    const bs = screen.getByTestId('sin-comprobante-bs');
    await userEvent.clear(bs);
    await userEvent.type(bs, '9.000,00');
    expect(screen.getByText('Aquí puedes acreditar hasta $10.00 de una vez.')).toBeTruthy();
    expect(boton('sin-comprobante-revisar').disabled).toBe(true);
    await userEvent.clear(bs);
    await userEvent.type(bs, '100,00');
    expect(screen.getByText('La recarga mínima es de $2.00.')).toBeTruthy();
    const ref = screen.getByTestId('sin-comprobante-referencia');
    await userEvent.clear(ref);
    await userEvent.type(ref, '0012345');
    expect(screen.getByText(/al menos seis cifras/)).toBeTruthy();
  });

  it('con la red caída repite la MISMA llave; tras un no claro del servidor, una nueva', async () => {
    servidor(OPCION);
    render(<Recargas idioma="es" dinero={dinero} />);
    await hastaElPago();
    await llenar();
    await userEvent.click(boton('sin-comprobante-revisar'));
    respuestas = [
      () => Response.json({ error: 'Fallo uno.' }, { status: 500 }),
      () => Response.json({ error: 'Fallo dos.' }, { status: 409 }),
      () => Response.json({ error: 'Fallo tres.' }, { status: 409 }),
    ];
    for (const texto of ['Fallo uno.', 'Fallo dos.', 'Fallo tres.']) {
      await userEvent.type(screen.getByTestId('sin-comprobante-pin'), '2580');
      await userEvent.click(boton('sin-comprobante-acreditar'));
      await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(texto));
    }
    const llaves = llamadas.filter((l) => l.ruta === MISSING).map((l) => l.cuerpo?.idem);
    expect(llaves).toHaveLength(3);
    expect(llaves[1]).toBe(llaves[0]);
    expect(llaves[2]).not.toBe(llaves[1]);
  });

  it('sin saldo para vender lo explica en vez de dejar llenar todo', async () => {
    servidor({ ...OPCION, maximo: 0 });
    render(<Recargas idioma="es" dinero={dinero} />);
    await userEvent.click(await screen.findByTestId('sin-comprobante-abrir'));
    expect(screen.getByText(/No tienes saldo para vender/)).toBeTruthy();
  });

  it('si la tasa cambió, la lee de nuevo y el siguiente toque manda la de ahora', async () => {
    const opcion = structuredClone(OPCION);
    servidor(opcion);
    render(<Recargas idioma="es" dinero={dinero} />);
    await hastaElPago();
    await llenar();
    await userEvent.click(boton('sin-comprobante-revisar'));
    respuestas = [
      () => {
        opcion.tasa.tasa = 500;
        return Response.json({ error: 'La tasa cambió.', campo: 'tasa' }, { status: 409 });
      },
      () => Response.json({ error: 'Otro.' }, { status: 409 }),
    ];
    await userEvent.type(screen.getByTestId('sin-comprobante-pin'), '2580');
    await userEvent.click(boton('sin-comprobante-acreditar'));
    await waitFor(() => expect(boton('sin-comprobante-acreditar').textContent).toContain('$4.00'));
    expect(screen.getByRole('alert').textContent).toBe('La tasa cambió.');
    await userEvent.type(screen.getByTestId('sin-comprobante-pin'), '2580');
    await userEvent.click(boton('sin-comprobante-acreditar'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Otro.'));
    expect(llamadas.filter((l) => l.ruta === MISSING).at(-1)?.cuerpo?.tasaVista).toBe(500);
  });

  it('cancelar borra lo de ese conductor y vuelve a leer la lista', async () => {
    servidor(OPCION);
    render(<Recargas idioma="es" dinero={dinero} />);
    await hastaElPago();
    await llenar();
    const leidas = () => llamadas.filter((l) => l.ruta === '/datos/agent/recharges').length;
    const antes = leidas();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(leidas()).toBe(antes + 1));
    await hastaElPago();
    expect((screen.getByTestId('sin-comprobante-bs') as HTMLInputElement).value).toBe('');
    expect((screen.getByTestId('sin-comprobante-referencia') as HTMLInputElement).value).toBe('');
    expect(screen.queryByText('Captura lista')).toBeNull();
  });

  it('si ya le vendió ese monto en efectivo, pregunta y el siguiente toque dice que es otro pago', async () => {
    servidor(OPCION);
    render(<Recargas idioma="es" dinero={dinero} />);
    await hastaElPago();
    await llenar();
    await userEvent.click(boton('sin-comprobante-revisar'));
    respuestas = [
      () => Response.json({ error: 'Ya le vendiste.', campo: 'efectivo' }, { status: 409 }),
      () => Response.json({ recarga: { acreditado: 500, monto: 500 } }, { status: 201 }),
    ];
    await userEvent.type(screen.getByTestId('sin-comprobante-pin'), '2580');
    await userEvent.click(boton('sin-comprobante-acreditar'));
    await waitFor(() =>
      expect(boton('sin-comprobante-acreditar').textContent).toBe(
        'Es otro pago: acreditar $5.00 a Conductor De Ejemplo',
      ),
    );
    await userEvent.type(screen.getByTestId('sin-comprobante-pin'), '2580');
    await userEvent.click(boton('sin-comprobante-acreditar'));
    await screen.findByText(/ya están en la cuenta/);
    const enviados = llamadas.filter((l) => l.ruta === MISSING).map((l) => l.cuerpo?.esOtroPago);
    expect(enviados).toEqual([undefined, true]);
  });

  it('si el tope bajó mientras confirmaba, lo dice ahí mismo y no deja un botón que no hace nada', async () => {
    const opcion = structuredClone(OPCION);
    servidor(opcion);
    render(<Recargas idioma="es" dinero={dinero} />);
    await hastaElPago();
    await llenar();
    await userEvent.click(boton('sin-comprobante-revisar'));
    respuestas = [
      () => {
        opcion.maximo = 300;
        return Response.json({ error: 'Pasa el tope.', campo: 'bs' }, { status: 409 });
      },
    ];
    await userEvent.type(screen.getByTestId('sin-comprobante-pin'), '2580');
    await userEvent.click(boton('sin-comprobante-acreditar'));
    expect(await screen.findByText('Aquí puedes acreditar hasta $3.00 de una vez.')).toBeTruthy();
    await userEvent.type(screen.getByTestId('sin-comprobante-pin'), '2580');
    expect(boton('sin-comprobante-acreditar').disabled).toBe(true);
  });
});
