import * as lector from '@tumbite/compartido/src/lecturaWeb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { RetirosPorPagar, useRetirosPorPagar } from './Retiros';

/**
 * C-RETIRO-PAGO-MOVIL (7 dic 2026) en el panel del Gerente: el retiro por pagar con el monto en
 * dólares y bolívares y los datos para copiar; sin captura «Marcar como pagado» no se habilita y lo
 * dice; con la captura subida se manda con ella.
 */
type Pedido = { metodo: string; ruta: string; cuerpo: unknown };
const RETIRO = {
  id: 'r1',
  monto: 2_000,
  moneda: 'USD',
  pais: 'VE',
  banco: '0102',
  bancoNombre: 'Banco de Venezuela',
  cedula: 'V-12345678',
  telefono: '0414-0000001',
  estado: 'pendiente',
  conCaptura: false,
  referencia: '',
  pagoMontoLocal: null,
  pagadoEn: null,
  creadoEn: '2026-12-07 10:00:00',
  horas: 3,
  atrasado: false,
  conductor: 'Carlos Ejemplo',
  gerente: null,
  montoLocal: 1_000_000,
};

function servidor() {
  const pedidos: Pedido[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    const metodo = init?.method ?? 'GET';
    const esJson = typeof init?.body === 'string';
    pedidos.push({ metodo, ruta, cuerpo: esJson ? JSON.parse(String(init?.body)) : init?.body });
    const datos =
      ruta === '/datos/agent/withdrawals'
        ? {
            horas: 72,
            tasa: { tasa: 500, fecha: '2026-12-07' },
            retiros: [RETIRO],
            caja: { enMano: 13_000, enRevision: 1 },
          }
        : ruta.endsWith('/proof')
          ? { captura: 'foto:retiro-pm/r1/abc' }
          : { retiro: { ...RETIRO, estado: 'pagado' } };
    return new Response(JSON.stringify(datos), {
      status: ruta.endsWith('/proof') ? 201 : 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  return pedidos;
}

describe('C-RETIRO-PAGO-MOVIL en el panel del Gerente', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('compara centavos de bolívar, excluye pagados y no revela la caja en Operaciones', async () => {
    const retiros = [
      { ...RETIRO, horas: 73, atrasado: true },
      { ...RETIRO, id: 'r2', estado: 'pagado' },
    ];
    const datos = {
      retiros,
      horas: 72,
      tasa: { tasa: 500 },
      caja: { fondoBs: { disponible: 900000, cargado: 900000, movimientos: [] } },
    };
    vi.stubGlobal('fetch', async () => Response.json(datos));
    const vista = render(<RetirosPorPagar idioma="es" />);
    const resumen = await screen.findByTestId('resumen-retiros');
    expect(resumen.textContent).toContain('Faltan');
    expect(resumen.textContent).toContain('Fuera de plazo · 1');
    expect(resumen.textContent).toContain('1 retiro por pagar');
    vista.unmount();
    vi.stubGlobal('fetch', async () => Response.json({ ...datos, caja: undefined }));
    render(<RetirosPorPagar idioma="en" />);
    expect((await screen.findByTestId('resumen-retiros')).textContent).toContain(
      'Never use personal funds',
    );
    expect(screen.queryByText(/Shortfall/)).toBeNull();
  });
  it('C-CAJA-GERENTE: muestra el dinero de Divoox que tiene en la mano y sus pagos en revisión', async () => {
    servidor();
    render(<RetirosPorPagar idioma="es" />);
    const caja = await screen.findByTestId('agente-en-mano');
    expect(caja.textContent).toContain('Dinero de Divoox en tu mano');
    expect(caja.textContent).toContain('$130.00');
    expect(screen.getByTestId('resumen-retiros').textContent).toContain('$20.00');
    expect(screen.getByText(/69 h/)).toBeTruthy();
    expect(caja.textContent).toContain('1 pago tuyo está en revisión.');
  });

  it('muestra el retiro con sus datos y sin captura no deja marcarlo pagado', async () => {
    servidor();
    render(<RetirosPorPagar idioma="es" />);
    await screen.findByText('Carlos Ejemplo');
    expect(screen.getByText(/2026-12-07/)).toBeTruthy();
    expect(screen.getByText('V-12345678')).toBeTruthy();
    expect(screen.getByText('0414-0000001')).toBeTruthy();
    expect(screen.getByText('$20.00')).toBeTruthy();
    expect(screen.getByTestId('agente-retiro-pagar')).toHaveProperty('disabled', true);
    expect(screen.getByTestId('agente-retiro-falta').textContent).toContain(
      'Adjunta la captura del pago',
    );
  });

  it('sugiere referencia y monto sin pagar y permite corregirlos', async () => {
    const pedidos = servidor();
    vi.spyOn(lector, 'leerComprobanteWeb').mockResolvedValue({
      referencia: '00012345',
      centavos: 1000000,
      moneda: 'VES',
    });
    render(<RetirosPorPagar idioma="es" />);
    await userEvent.upload(
      await screen.findByTestId('agente-retiro-subir'),
      new File(['imagen'], 'pago.jpg', { type: 'image/jpeg' }),
    );
    const ref = await screen.findByDisplayValue('00012345');
    expect(screen.getByTestId('agente-retiro-monto')).toHaveProperty('value', '10000.00');
    await userEvent.clear(ref);
    await userEvent.type(ref, '987654');
    expect(pedidos.some((p) => p.ruta.endsWith('/pay'))).toBe(false);
    await userEvent.click(screen.getByTestId('agente-retiro-pagar'));
    await waitFor(() =>
      expect(pedidos.find((p) => p.ruta.endsWith('/pay'))?.cuerpo).toMatchObject({
        referencia: '987654',
        montoCaptura: 1000000,
      }),
    );
  });

  it('con la captura subida se habilita y se marca pagado con ella', async () => {
    const pedidos = servidor();
    render(<RetirosPorPagar idioma="es" />);
    await screen.findByText('Carlos Ejemplo');
    const archivo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'pago.jpg', {
      type: 'image/jpeg',
    });
    await userEvent.upload(screen.getByTestId('agente-retiro-subir'), archivo);
    // C-CAJA-GERENTE: sin el monto que dice la captura tampoco se marca pagado.
    await waitFor(() => expect(screen.queryByTestId('agente-retiro-falta')).toBeNull());
    expect(screen.getByTestId('agente-retiro-pagar')).toHaveProperty('disabled', true);
    await userEvent.type(screen.getByTestId('agente-retiro-monto'), '7.300,50');
    await waitFor(() =>
      expect(screen.getByTestId('agente-retiro-pagar')).toHaveProperty('disabled', false),
    );
    await userEvent.type(screen.getByLabelText('Número de referencia'), '00451234');
    await userEvent.click(screen.getByTestId('agente-retiro-pagar'));
    await waitFor(() =>
      expect(pedidos.some((p) => p.ruta === '/datos/agent/withdrawals/r1/pay')).toBe(true),
    );
    const pago = pedidos.find((p) => p.ruta === '/datos/agent/withdrawals/r1/pay');
    expect(pago?.cuerpo).toMatchObject({
      captura: 'foto:retiro-pm/r1/abc',
      montoCaptura: 730_050,
      referencia: '00451234',
    });
  });

  it('C-REFERENCIA-OBLIGATORIA: en Venezuela sin el número de referencia no se marca pagado y dice por qué', async () => {
    const pedidos = servidor();
    render(<RetirosPorPagar idioma="es" />);
    await screen.findByText('Carlos Ejemplo');
    const archivo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'pago.jpg', {
      type: 'image/jpeg',
    });
    await userEvent.upload(screen.getByTestId('agente-retiro-subir'), archivo);
    await waitFor(() => expect(screen.queryByTestId('agente-retiro-falta')).toBeNull());
    await userEvent.type(screen.getByTestId('agente-retiro-monto'), '7.300,50');
    // Sin «(opcional)»: es obligatoria.
    const campo = screen.getByLabelText('Número de referencia');
    await userEvent.type(campo, '123');
    await userEvent.click(screen.getByTestId('agente-retiro-pagar'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Escribe el número de referencia del comprobante.',
    );
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(pedidos.some((p) => p.ruta === '/datos/agent/withdrawals/r1/pay')).toBe(false);
    await userEvent.type(campo, '4');
    await userEvent.click(screen.getByTestId('agente-retiro-pagar'));
    await waitFor(() =>
      expect(pedidos.some((p) => p.ruta === '/datos/agent/withdrawals/r1/pay')).toBe(true),
    );
  });

  it('C-REFERENCIA-UNICA-RETIRO: referencia ya usada → lo dice y «El número es correcto» paga en revisión', async () => {
    const pedidos = servidor();
    const base = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const r = await base(url, init);
      const cuerpo = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
      if (String(url).endsWith('/pay') && !cuerpo.confirmarReferencia)
        return new Response(
          JSON.stringify({
            error:
              'Esa referencia ya la usaste en otro retiro. Revisa el número en el comprobante de este pago.',
            campo: 'referencia',
            codigo: 'referencia_repetida',
          }),
          { status: 409, headers: { 'content-type': 'application/json' } },
        );
      return r;
    });
    render(<RetirosPorPagar idioma="es" />);
    await screen.findByText('Carlos Ejemplo');
    const archivo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'pago.jpg', {
      type: 'image/jpeg',
    });
    await userEvent.upload(screen.getByTestId('agente-retiro-subir'), archivo);
    await userEvent.type(screen.getByTestId('agente-retiro-monto'), '10.000,00');
    await userEvent.type(screen.getByLabelText('Número de referencia'), '00123456');
    await waitFor(() =>
      expect(screen.getByTestId('agente-retiro-pagar')).toHaveProperty('disabled', false),
    );
    await userEvent.click(screen.getByTestId('agente-retiro-pagar'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Esa referencia ya la usaste en otro retiro.',
    );
    await userEvent.click(screen.getByTestId('agente-retiro-referencia-correcta'));
    await waitFor(() =>
      expect(
        pedidos.filter((p) => p.ruta === '/datos/agent/withdrawals/r1/pay').map((p) => p.cuerpo),
      ).toEqual([
        expect.objectContaining({ referencia: '00123456', confirmarReferencia: false }),
        expect.objectContaining({ referencia: '00123456', confirmarReferencia: true }),
      ]),
    );
  });

  it('C-REFERENCIA-UNICA-RETIRO: si cambia la referencia, el botón de confirmar se va', async () => {
    servidor();
    const base = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) =>
      String(url).endsWith('/pay')
        ? new Response(
            JSON.stringify({
              error:
                'You already used that reference on another withdrawal. Check the number on the receipt for this payment.',
              campo: 'referencia',
            }),
            { status: 409, headers: { 'content-type': 'application/json' } },
          )
        : base(url, init),
    );
    render(<RetirosPorPagar idioma="en" />);
    await screen.findByText('Carlos Ejemplo');
    await userEvent.upload(
      screen.getByTestId('agente-retiro-subir'),
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'pago.jpg', { type: 'image/jpeg' }),
    );
    await userEvent.type(screen.getByTestId('agente-retiro-monto'), '10000');
    await userEvent.type(screen.getByLabelText('Reference number'), '00451230');
    await waitFor(() =>
      expect(screen.getByTestId('agente-retiro-pagar')).toHaveProperty('disabled', false),
    );
    await userEvent.click(screen.getByTestId('agente-retiro-pagar'));
    expect(await screen.findByTestId('agente-retiro-referencia-correcta')).toHaveTextContent(
      'The number is correct',
    );
    await userEvent.type(screen.getByLabelText('Reference number'), '4');
    expect(screen.queryByTestId('agente-retiro-referencia-correcta')).toBeNull();
  });
});

/**
 * C-RETIRO-CORREGIR-DATOS (25 dic 2026; caso real de Valencia): el Gerente corrige los datos de un
 * retiro por pagar o se lo devuelve al conductor con su motivo, siempre con su PIN.
 */
describe('C-RETIRO-CORREGIR-DATOS en el panel del Gerente', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('«Corregir datos» trae los tres campos escritos y manda solo eso, con el PIN', async () => {
    const pedidos = servidor();
    render(<RetirosPorPagar idioma="es" />);
    await userEvent.click(await screen.findByTestId('retiro-corregir'));
    expect(screen.getByLabelText('Banco')).toHaveValue('0102');
    const cedula = screen.getByLabelText('Cédula del titular');
    expect(cedula).toHaveValue('V-12345678');
    expect(screen.getByLabelText('Celular del pago móvil')).toHaveValue('0414-0000001');
    const guardar = screen.getByTestId('retiro-cambio-confirmar');
    await userEvent.type(screen.getByLabelText(/PIN/), '2580');
    // Sin ningún cambio no hay nada que guardar.
    expect(guardar).toBeDisabled();
    await userEvent.clear(cedula);
    await userEvent.type(cedula, 'V-87654321');
    await userEvent.click(guardar);
    await waitFor(() =>
      expect(pedidos.find((p) => p.ruta === '/datos/agent/withdrawals/r1/fix')?.cuerpo).toEqual({
        banco: '0102',
        cedula: 'V-87654321',
        telefono: '0414-0000001',
        pin: '2580',
      }),
    );
    expect(await screen.findByText(/quedaron corregidos/)).toBeTruthy();
  });

  it('«Devolver al conductor» no deja seguir sin motivo ni PIN', async () => {
    const pedidos = servidor();
    render(<RetirosPorPagar idioma="es" />);
    await userEvent.click(await screen.findByTestId('retiro-devolver'));
    const boton = screen.getByTestId('retiro-cambio-confirmar');
    const pin = screen.getByLabelText(/PIN/);
    await userEvent.type(pin, '2580');
    expect(boton).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Motivo/), 'La cédula tiene un número de más');
    await userEvent.clear(pin);
    expect(boton).toBeDisabled();
    await userEvent.type(pin, '2580');
    await userEvent.click(boton);
    await waitFor(() =>
      expect(pedidos.find((p) => p.ruta === '/datos/agent/withdrawals/r1/return')?.cuerpo).toEqual({
        motivo: 'La cédula tiene un número de más',
        pin: '2580',
      }),
    );
    expect(await screen.findByText(/volvió a Carlos Ejemplo/)).toBeTruthy();
  });

  it('si el servidor lo frena, lo dice en su casilla y no se pierde lo escrito', async () => {
    servidor();
    const base = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) =>
      String(url).endsWith('/fix')
        ? Response.json({ error: 'Revisa la cédula.', campo: 'cedula' }, { status: 422 })
        : base(url, init),
    );
    render(<RetirosPorPagar idioma="es" />);
    await userEvent.click(await screen.findByTestId('retiro-corregir'));
    const cedula = screen.getByLabelText('Cédula del titular');
    await userEvent.clear(cedula);
    await userEvent.type(cedula, 'V-1');
    await userEvent.type(screen.getByLabelText(/PIN/), '2580');
    await userEvent.click(screen.getByTestId('retiro-cambio-confirmar'));
    expect(await screen.findByText('Revisa la cédula.')).toBeTruthy();
    expect(screen.getByLabelText('Cédula del titular')).toHaveValue('V-1');
  });

  /** El servidor de siempre, pero alguien corrige la cédula mientras el Gerente mira la lista. */
  function servidorQueCambia(cuando: 'al pagar' | 'al releer') {
    const pedidos = servidor();
    const base = globalThis.fetch;
    const nuevo = { ...RETIRO, cedula: 'V-87654321' };
    const estado = { corregido: false, sinLista: false };
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const ruta = String(url);
      const r = await base(url, init);
      if (ruta.endsWith('/pay')) {
        const { vistos } = JSON.parse(String(init?.body));
        if (cuando === 'al pagar') estado.corregido = true;
        if (estado.corregido && vistos?.cedula !== nuevo.cedula)
          return Response.json(
            { error: 'Los datos cambiaron.', codigo: 'datos_cambiaron' },
            { status: 409 },
          );
      }
      if (!ruta.endsWith('/withdrawals')) return r;
      if (estado.sinLista) return Response.json({ error: 'Sin lista.' }, { status: 500 });
      return Response.json({
        horas: 72,
        tasa: null,
        retiros: [estado.corregido ? nuevo : RETIRO, { ...RETIRO, id: 'r2', conductor: 'Otro' }],
      });
    });
    return { pedidos, estado };
  }
  const adjuntar = async (n = 0) => {
    await userEvent.upload(
      (await screen.findAllByTestId('agente-retiro-subir'))[n]!,
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'pago.jpg', { type: 'image/jpeg' }),
    );
    await screen.findByText(/Captura adjunta/);
    await userEvent.type(screen.getAllByTestId('agente-retiro-monto')[n]!, '10000');
    await userEvent.type(screen.getAllByLabelText('Número de referencia')[n]!, '00123456');
  };
  const pagos = (pedidos: Pedido[]) =>
    pedidos.filter((p) => p.ruta.endsWith('/r1/pay')).map((p) => p.cuerpo);

  it('paga con los datos que estaban a la vista; si cambiaron, relee y dice qué hacer si ya transfirió', async () => {
    const { pedidos } = servidorQueCambia('al pagar');
    render(<RetirosPorPagar idioma="es" />);
    await adjuntar();
    await userEvent.click(screen.getAllByTestId('agente-retiro-pagar')[0]!);
    const aviso = await screen.findByTestId('agente-retiro-cambiaron');
    expect(pagos(pedidos)).toEqual([
      expect.objectContaining({
        vistos: { banco: '0102', cedula: 'V-12345678', telefono: '0414-0000001' },
      }),
    ]);
    // Los nuevos arriba, los que él tenía en el aviso, y el camino si ya transfirió.
    expect(screen.getByText('V-87654321')).toBeTruthy();
    expect(aviso.textContent).toContain('V-12345678');
    expect(aviso.textContent).toContain('no transfieras otra vez');
    expect(aviso.textContent).toContain('«Corregir datos»');
    // Hasta que diga que los vio no puede pagar, y la captura de antes no sirve para los nuevos.
    expect(screen.getAllByTestId('agente-retiro-pagar')[0]).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Ya vi los datos nuevos' }));
    expect(screen.queryByTestId('agente-retiro-cambiaron')).toBeNull();
    expect(screen.queryByText(/Captura adjunta/)).toBeNull();
    await adjuntar();
    await userEvent.click(screen.getAllByTestId('agente-retiro-pagar')[0]!);
    await waitFor(() =>
      expect(pagos(pedidos).at(-1)).toMatchObject({ vistos: { cedula: 'V-87654321' } }),
    );
  });

  it('si la lista se relee sola con datos nuevos, no los da por vistos', async () => {
    const { pedidos, estado } = servidorQueCambia('al releer');
    render(<RetirosPorPagar idioma="es" />);
    await adjuntar(1);
    estado.corregido = true;
    // Paga el OTRO retiro: eso relee la lista y trae la cédula nueva de este.
    await userEvent.click(screen.getAllByTestId('agente-retiro-pagar')[1]!);
    const aviso = await screen.findByTestId('agente-retiro-cambiaron');
    expect(aviso.textContent).toContain('V-12345678');
    expect(screen.getAllByTestId('agente-retiro-pagar')[0]).toBeDisabled();
    expect(pagos(pedidos)).toHaveLength(0);
  });

  it('si al releer falla la conexión, la explicación sigue ahí cuando vuelve la lista', async () => {
    const { estado } = servidorQueCambia('al pagar');
    render(<RetirosPorPagar idioma="es" />);
    await adjuntar();
    estado.sinLista = true;
    await userEvent.click(screen.getAllByTestId('agente-retiro-pagar')[0]!);
    const volver = await screen.findByRole('button', { name: 'Volver a consultar' });
    estado.sinLista = false;
    await userEvent.click(volver);
    expect((await screen.findByTestId('agente-retiro-cambiaron')).textContent).toContain(
      'V-12345678',
    );
  });

  // El recorrido que encontró calidad (25 dic): transfiere A, alguien corrige A, y él cierra B.
  it.each(['corregir', 'devolver'] as const)(
    '%s OTRO retiro no da por vistos los datos que cambiaron en este, ni le quita la captura',
    async (accion) => {
      const { pedidos, estado } = servidorQueCambia('al releer');
      render(<RetirosPorPagar idioma="es" />);
      await adjuntar();
      estado.corregido = true;
      await userEvent.click(screen.getAllByTestId(`retiro-${accion}`)[1]!);
      if (accion === 'corregir') {
        const cedula = screen.getByLabelText('Cédula del titular');
        await userEvent.clear(cedula);
        await userEvent.type(cedula, 'V-11111111');
      } else await userEvent.type(screen.getByLabelText(/Motivo/), 'Datos equivocados');
      await userEvent.type(screen.getByLabelText(/PIN/), '2580');
      await userEvent.click(screen.getByTestId('retiro-cambio-confirmar'));
      await screen.findByText('V-87654321');
      // Con la lista ya releída y todo asentado, A sigue avisando y no se puede pagar.
      await new Promise((r) => setTimeout(r, 50));
      expect(screen.getByTestId('agente-retiro-cambiaron').textContent).toContain('V-12345678');
      expect(screen.getByText(/Captura adjunta/)).toBeTruthy();
      expect(screen.getAllByTestId('agente-retiro-pagar')[0]).toBeDisabled();
      expect(pagos(pedidos)).toHaveLength(0);
    },
  );

  it('si cambia de pestaña y vuelve, lo que tenía a la vista no se olvida', async () => {
    const { estado } = servidorQueCambia('al releer');
    function Panel() {
      const { memoria } = useRetirosPorPagar();
      const [ver, setVer] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setVer(!ver)}>
            pestaña
          </button>
          {ver ? <RetirosPorPagar idioma="es" memoria={memoria} /> : null}
        </>
      );
    }
    render(<Panel />);
    await screen.findAllByText('V-12345678');
    await userEvent.click(screen.getByText('pestaña'));
    estado.corregido = true;
    await userEvent.click(screen.getByText('pestaña'));
    expect((await screen.findByTestId('agente-retiro-cambiaron')).textContent).toContain(
      'V-12345678',
    );
  });

  it('lo que corrige él mismo no le sale como un cambio ajeno', async () => {
    const { estado } = servidorQueCambia('al releer');
    render(<RetirosPorPagar idioma="es" />);
    await userEvent.click((await screen.findAllByTestId('retiro-corregir'))[0]!);
    const cedula = screen.getByLabelText('Cédula del titular');
    await userEvent.clear(cedula);
    await userEvent.type(cedula, 'V-87654321');
    await userEvent.type(screen.getByLabelText(/PIN/), '2580');
    estado.corregido = true;
    await userEvent.click(screen.getByTestId('retiro-cambio-confirmar'));
    expect(await screen.findByText('V-87654321')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('agente-retiro-cambiaron')).toBeNull());
  });

  it('se ve quién lo corrigió y qué decía antes, y lo devuelto con su motivo', async () => {
    const antes = { banco: 'Banco de Venezuela', cedula: 'V-123456789', telefono: '0414-0000001' };
    const cambio = {
      por: 'operaciones',
      nombre: 'Luis Ejemplo',
      motivo: '',
      cuando: '2026-12-25 10:00:00',
      antes,
      despues: { ...antes, cedula: 'V-12345678' },
    };
    vi.stubGlobal('fetch', async () =>
      Response.json({
        horas: 72,
        tasa: null,
        retiros: [
          { ...RETIRO, cambios: [{ ...cambio, accion: 'corregido' }] },
          {
            ...RETIRO,
            id: 'r2',
            estado: 'anulado',
            motivo: 'Cédula equivocada',
            cambios: [{ ...cambio, accion: 'devuelto', despues: antes }],
          },
        ],
      }),
    );
    render(<RetirosPorPagar idioma="es" />);
    const corregido = await screen.findByTestId('cambio-retiro-corregido');
    expect(corregido.textContent).toContain('Luis Ejemplo (Operaciones)');
    expect(corregido.textContent).toContain('Antes decía: V-123456789');
    expect(corregido.textContent).not.toContain('Banco de Venezuela');
    expect(screen.getByTestId('cambio-retiro-devuelto')).toBeTruthy();
    expect(screen.getByText('Cédula equivocada')).toBeTruthy();
    expect(screen.queryByText('Anulado por Divoox')).toBeNull();
  });
});
