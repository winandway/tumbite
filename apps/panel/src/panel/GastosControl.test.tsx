import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ControlGastos, GastosControl } from './GastosControl';
import { SuperGastos, type Tarifas, normalizar } from './SuperGastos';

/** C-GASTOS-CONECTADOS (1 ene 2027, todos los países): la primera parte de «Gastos». Cifras inventadas. */
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const fila = { tipo: 'proveedor', hoyUsd: null, pagoRechazado: false } as const;
const CONTROL: ControlGastos = {
  mes: '2027-03',
  totalUsd: 42.5,
  estimadoUsd: 10,
  sinDato: ['fal'],
  filas: [
    {
      ...fila,
      id: 'whatsapp',
      estado: 'ok',
      fuente: 'oficial',
      mesUsd: 30,
      topeUsd: 35,
      tarjeta: '0000',
      leidoEn: '2027-03-10T15:00:00.000Z',
    },
    {
      ...fila,
      id: 'google_cloud',
      estado: 'falta_permiso',
      fuente: 'estimacion',
      mesUsd: 10,
      mapas: [{ tipo: 'llegada', cantidad: 6000, gratis: 5000, usd: 10 }],
    },
    {
      ...fila,
      id: 'plan',
      nombre: 'Plan de ejemplo',
      tipo: 'fijo',
      estado: 'anotado',
      fuente: 'anotado',
      mesUsd: 2.5,
      pagoRechazado: true,
      proximo: { fecha: '2027-03-12', usd: 2.5 },
    },
    { ...fila, id: 'fal', estado: 'falta_permiso', fuente: 'oficial', mesUsd: null },
  ],
  atencion: [
    { tipo: 'rechazado', id: 'plan', nombre: 'Plan de ejemplo', usd: 2.5 },
    { tipo: 'tope', id: 'whatsapp', nivel: 80, usd: 30, contraUsd: 35 },
  ],
};

const nada = async () => {};

describe('C-GASTOS-CONECTADOS · la pantalla', () => {
  it('el total va en rojo y dice a quién le falta sumar; lo que no se sabe nunca es cero', () => {
    render(<GastosControl control={CONTROL} idioma="es" guardarTope={nada} />);
    const total = screen.getByTestId('gastos-control-total');
    expect(total.textContent).toBe('$42,50');
    expect(total.className).toMatch(/gastos-total/);
    expect(screen.getByTestId('gastos-sin-dato').textContent).toMatch(/Falta sumar: fal\./);
    const fal = screen.getByText('fal').closest('tr')!;
    expect(within(fal).getByText('Falta')).toBeTruthy();
    expect(within(fal).queryByText(/\$0/)).toBeNull();
  });

  it('con solo la estimación, Google sigue en «Falta sumar» y lo dice; Cloudflare nombra la cuenta sin renglones', () => {
    const filas = [
      { ...fila, id: 'google_cloud', estado: 'error', fuente: 'estimacion', mesUsd: 10 },
      { ...fila, id: 'cloudflare', estado: 'ok', fuente: 'oficial', mesUsd: 4, cuentasSinDato: 1 },
    ] as ControlGastos['filas'];
    render(
      <GastosControl
        control={{ ...CONTROL, filas, sinDato: ['google_cloud'] }}
        idioma="es"
        guardarTope={nada}
      />,
    );
    expect(screen.getByTestId('gastos-sin-dato').textContent).toMatch(
      /Falta sumar: Google Cloud \(solo va una estimación\)/,
    );
    expect(screen.getByText(/Una de sus cuentas no trajo renglones/)).toBeTruthy();
  });

  it('Google: «esperando» no es un fallo ni falta de permiso; un mes a medias dice hasta dónde llega', () => {
    const google = { ...fila, id: 'google_cloud', mesUsd: 10 } as const;
    const con = (f: ControlGastos['filas'][number]) => ({ ...CONTROL, filas: [f] });
    const { rerender } = render(
      <GastosControl
        control={con({ ...google, estado: 'esperando', fuente: 'estimacion' })}
        idioma="es"
        guardarTope={nada}
      />,
    );
    expect(screen.getByText('Encendido, esperando el primer dato')).toBeTruthy();
    expect(screen.queryByText('No contestó')).toBeNull();
    expect(screen.getByText('Estimado con nuestros contadores')).toBeTruthy();
    rerender(
      <GastosControl
        control={con({
          ...google,
          estado: 'ok',
          fuente: 'oficial',
          parcial: { desde: '2027-03-02', hasta: '2027-03-09' },
        })}
        idioma="es"
        guardarTope={nada}
      />,
    );
    expect(screen.getByText(/^Parcial: con datos del 2 mar.* al 9 mar/)).toBeTruthy();
  });

  it('anuncios: dice que es lo consumido y que lo por cobrar va aparte; un mes sin gasto es cero, no «Falta»', () => {
    const meta = {
      ...fila,
      id: 'meta_ads',
      estado: 'ok',
      fuente: 'oficial',
      mesUsd: 0,
      debeUsd: 12.25,
    } as const;
    render(
      <GastosControl
        control={{ ...CONTROL, filas: [...CONTROL.filas, meta] }}
        idioma="es"
        guardarTope={nada}
      />,
    );
    const f = document.querySelector<HTMLElement>('[data-proveedor="meta_ads"]')!;
    expect(within(f).getByText('$0,00')).toBeTruthy();
    expect(within(f).queryByText('Falta')).toBeNull();
    expect(within(f).getByText('Por cobrar: $12,25')).toBeTruthy();
    expect(within(f).getByText(/lo consumido en el mes, no lo pagado/)).toBeTruthy();
  });

  it('atención, próximos cobros y mapas en palabras, con la estimación dicha como estimación', () => {
    render(<GastosControl control={CONTROL} idioma="es" guardarTope={nada} />);
    const atencion = screen.getByTestId('gastos-atencion');
    expect(within(atencion).getByText('Pago rechazado')).toBeTruthy();
    expect(within(atencion).getByText(/80 % de su tope: van \$30,00 de \$35,00/)).toBeTruthy();
    expect(
      within(screen.getByTestId('gastos-proximos')).getAllByText('Plan de ejemplo'),
    ).toHaveLength(2);
    expect(within(screen.getByTestId('gastos-proximos')).getByText('Vencido')).toBeTruthy();
    expect(screen.getByText('Estimado con nuestros contadores')).toBeTruthy();
    expect(screen.getByTestId('gastos-mapas').textContent).toMatch(/puede ser mayor/);
    expect(screen.queryByText(/falta_permiso|google_cloud/)).toBeNull();
  });

  it('filtra lo que falta por conectar, también en inglés', async () => {
    render(<GastosControl control={CONTROL} idioma="en" guardarTope={nada} />);
    await userEvent.click(screen.getByRole('button', { name: 'Needs permission (2)' }));
    const filas = within(screen.getByTestId('gastos-proveedores')).getAllByRole('row').slice(1);
    expect(filas.map((f) => f.getAttribute('data-proveedor'))).toEqual(['google_cloud', 'fal']);
  });

  it('dice el mes, quién pesa más, lo de una sola vez aparte, un servicio sin tope y la última lectura', () => {
    render(
      <GastosControl
        control={{ ...CONTROL, unaVez: [{ nombre: 'Registro de ejemplo', usd: 25 }] }}
        idioma="es"
        guardarTope={nada}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Marzo de 2027' })).toBeTruthy();
    expect(screen.getByText('WhatsApp de Meta es el 71 % de lo que va del mes.')).toBeTruthy();
    expect(
      screen.getByText('Aparte, pagos de una sola vez: Registro de ejemplo, $25,00.'),
    ).toBeTruthy();
    expect(within(screen.getByTestId('gastos-atencion')).getByText('Sin tope')).toBeTruthy();
    expect(screen.getByTestId('gastos-ultima-lectura').textContent).toMatch(/Última lectura: .+/);
  });

  it('el tope se cambia en su celda: vacío lo quita, un texto raro no se guarda y un fallo se dice', async () => {
    const guardar = vi.fn(async () => {});
    render(<GastosControl control={CONTROL} idioma="es" guardarTope={guardar} />);
    const abrir = () =>
      userEvent.click(screen.getByRole('button', { name: /^Cambiar el tope de WhatsApp de Meta/ }));
    const casilla = () =>
      screen.getByRole('textbox', { name: 'Cambiar el tope de WhatsApp de Meta' });
    const enviar = () => userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await abrir();
    await userEvent.clear(casilla());
    await userEvent.type(casilla(), 'mucho');
    await enviar();
    expect(screen.getByRole('alert').textContent).toMatch(/Revisa el monto/);
    expect(guardar).not.toHaveBeenCalled();
    await userEvent.clear(casilla());
    await userEvent.type(casilla(), '40,5');
    await enviar();
    expect(guardar).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'whatsapp' }), 40.5);
    await abrir();
    await userEvent.clear(casilla());
    await enviar();
    expect(guardar).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'whatsapp' }),
      undefined,
    );
    guardar.mockRejectedValueOnce(new Error('sin red'));
    await abrir();
    await enviar();
    expect((await screen.findByRole('alert')).textContent).toMatch(/No se pudo guardar/);
  });

  it('un tope a medio escribir vuelve al abrir la pantalla; cancelar lo tira', async () => {
    const nombre = 'Cambiar el tope de WhatsApp de Meta';
    const pintar = () => render(<GastosControl control={CONTROL} idioma="es" guardarTope={nada} />);
    const primera = pintar();
    await userEvent.click(screen.getByRole('button', { name: /^Cambiar el tope de WhatsApp/ }));
    await userEvent.type(screen.getByRole('textbox', { name: nombre }), '0');
    primera.unmount();
    const segunda = pintar();
    expect(((await screen.findByRole('textbox', { name: nombre })) as HTMLInputElement).value).toBe(
      '350',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('textbox')).toBeNull();
    segunda.unmount();
    pintar();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('una casilla vacía no se guarda como tope cero', () => {
    const t = normalizar({
      whatsapp: { mercados: {}, servicioGratisMes: 0 },
      sms: {},
      facturas: [],
      fijos: [{ id: 'a', nombre: 'A', usd: 1, cada: 'mes', topeUsd: '' as never, tarjeta: ' ' }],
      proveedores: { fal: { topeUsd: '40' as never, saldoMinimoUsd: '' as never } },
    } as unknown as Tarifas);
    expect(JSON.parse(JSON.stringify(t.fijos[0]))).toEqual({
      id: 'a',
      nombre: 'A',
      usd: 1,
      cada: 'mes',
    });
    expect(JSON.parse(JSON.stringify(t.proveedores))).toEqual({ fal: { topeUsd: 40 } });
  });

  it('guardar un tope parte de lo que hay guardado ahora y no pisa lo demás', async () => {
    const cero = {
      desde: '',
      hasta: '',
      porCanal: { whatsapp: 0, sms: 0, correo: 0, push: 0, ia: 0 },
    };
    const periodo = { ...cero, fijosUsd: 0, totalUsd: 0, lineas: [] };
    const tarifas = (usd: number) => ({
      actualizadas: '2027-03-01',
      whatsapp: { vigentesDesde: '', fuente: '', servicioGratisMes: 0, mercados: {} },
      sms: {},
      correoUsd: 0,
      pushUsd: 0,
      fijos: [{ id: 'plan', nombre: 'Plan de ejemplo', usd, cada: 'mes' }],
      proveedores: { whatsapp: { tarjeta: '0000', topeUsd: 35 } },
      inicioFactura: '2027-03-01',
      facturas: [],
    });
    let lecturas = 0;
    const guardados: Tarifas[] = [];
    vi.stubGlobal('fetch', async (_u: string, init?: RequestInit) => {
      if (init?.method === 'PUT') guardados.push(JSON.parse(String(init.body)) as Tarifas);
      else lecturas += 1;
      return Response.json({
        // Otra persona del equipo cambió el plan después de abrir esta pantalla.
        tarifas: tarifas(lecturas > 1 ? 9 : 5),
        control: CONTROL,
        periodos: { hoy: periodo, semana: periodo, mes: periodo, factura: periodo },
        cuadres: [],
      });
    });
    render(<SuperGastos idioma="es" />);
    const boton = { name: /^Cambiar el tope de WhatsApp de Meta/ };
    await userEvent.click(await screen.findByRole('button', boton));
    const casilla = screen.getByRole('textbox', boton);
    await userEvent.clear(casilla);
    await userEvent.type(casilla, '60');
    await userEvent.click(
      within(casilla.closest('form')!).getByRole('button', { name: 'Guardar' }),
    );
    await vi.waitFor(() => expect(guardados).toHaveLength(1));
    expect(guardados[0]!.proveedores).toEqual({ whatsapp: { tarjeta: '0000', topeUsd: 60 } });
    expect(guardados[0]!.fijos[0]!.usd).toBe(9);
  });
});
