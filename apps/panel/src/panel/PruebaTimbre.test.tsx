import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type DatosPrueba, type FilaPrueba, PruebaTimbre } from './PruebaTimbre';

/**
 * C-PRUEBA-TIMBRE en el panel: el botón «Probar timbre de la zona» (con su confirmación, nunca
 * window.confirm), el resultado de cada conductor (me llegó y en cuántos segundos, no respondió, sin
 * aviso, versión de la app) y «Repetir solo a los que faltan». Mirar solo lee (GET).
 */
const base: FilaPrueba = {
  conductorId: 'c0',
  nombre: 'Conductor',
  vehiculo: 'moto',
  conectado: true,
  haceMin: 1,
  versionApp: '27.1.0',
  canalOfertas: true,
  estado: 'sin_probar',
  enviadaEn: null,
  vistaEn: null,
  confirmadaEn: null,
  respuesta: null,
  segundos: null,
  recibo: null,
  reciboError: '',
  repeticion: 0,
  abierta: false,
  verificadoHoy: false,
};
const fila = (x: Partial<FilaPrueba>): FilaPrueba => ({ ...base, ...x });

const ENVIADA = '2026-12-17 15:00:00';
const CONDUCTORES: FilaPrueba[] = [
  fila({
    conductorId: 'c1',
    nombre: 'Luis Villa',
    estado: 'verificado',
    enviadaEn: ENVIADA,
    confirmadaEn: '2026-12-17 15:00:09',
    respuesta: 'aceptada',
    segundos: 9,
    recibo: 'entregado',
  }),
  fila({
    conductorId: 'c2',
    nombre: 'Ana Rojas',
    estado: 'sin_respuesta',
    enviadaEn: ENVIADA,
    conectado: false,
    versionApp: '25.0.0',
    canalOfertas: false,
  }),
  fila({
    conductorId: 'c3',
    nombre: 'Pedro Gil',
    estado: 'sin_aviso',
    enviadaEn: ENVIADA,
    canalOfertas: null,
    versionApp: null,
  }),
  fila({
    conductorId: 'c4',
    nombre: 'Rosa Paz',
    estado: 'aviso_fallo',
    enviadaEn: ENVIADA,
    recibo: 'fallo',
    reciboError: 'DeviceNotRegistered',
  }),
  fila({ conductorId: 'c5', nombre: 'Tomás León', estado: 'ocupado' }),
];
const DATOS: DatosPrueba = {
  servicio: 'moto',
  ultimoEnvio: ENVIADA,
  trabajando: false,
  resumen: {
    total: 5,
    verificados: 1,
    abiertas: 0,
    sinRespuesta: 1,
    sinAviso: 1,
    avisoFallo: 1,
    ocupados: 1,
    sinProbar: 0,
    enCola: 0,
    faltan: 3,
  },
  conductores: CONDUCTORES,
};

function servidor(datos: DatosPrueba = DATOS) {
  const llamadas: { url: string; metodo: string; cuerpo?: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    llamadas.push({
      url: String(url),
      metodo,
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (metodo === 'POST')
      return new Response(JSON.stringify({ ok: true, enviadas: 3, ...datos }), { status: 200 });
    return new Response(JSON.stringify(datos), { status: 200 });
  });
  return llamadas;
}

describe('C-PRUEBA-TIMBRE: la pantalla de la prueba', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('muestra por conductor si le llegó y en cuántos segundos, si no respondió, si no tiene aviso y su versión', async () => {
    const llamadas = servidor();
    render(<PruebaTimbre zona="VE-EVG" idioma="es" />);
    expect(await screen.findByText('Luis Villa')).toBeInTheDocument();
    expect(screen.getByText(/Aceptó a los 9 s/)).toBeInTheDocument();
    expect(screen.getAllByText('Me llegó').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('No respondió')).toBeInTheDocument();
    expect(screen.getAllByText('Sin aviso registrado').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('El aviso falló')).toBeInTheDocument();
    expect(screen.getByText('la app ya no está en ese celular')).toBeInTheDocument();
    expect(screen.getAllByText('Versión 27.1.0').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Versión 25.0.0')).toBeInTheDocument();
    expect(screen.getByText('Versión desconocida')).toBeInTheDocument();
    expect(screen.getByText('Sin tono largo (app vieja)')).toBeInTheDocument();
    expect(screen.getByText('En un viaje u oferta')).toBeInTheDocument();
    // Dice que el servidor no sabe del sonido apagado.
    expect(screen.getByText(/no puede saber si el sonido está apagado/)).toBeInTheDocument();
    // Mirar solo lee.
    expect(llamadas.every((l) => l.metodo === 'GET')).toBe(true);
  });

  it('«Probar timbre de la zona» pide confirmación y manda la prueba a todos; Cancelar no manda nada', async () => {
    const llamadas = servidor();
    render(<PruebaTimbre zona="VE-EVG" idioma="es" />);
    await screen.findByText('Luis Villa');
    await userEvent.click(screen.getByRole('button', { name: 'Probar timbre de la zona' }));
    const confirmar = screen.getByTestId('prueba-confirmar');
    expect(confirmar.textContent).toMatch(/Les va a sonar el celular/);
    await userEvent.click(within(confirmar).getByRole('button', { name: 'Cancelar' }));
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Probar timbre de la zona' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sí, mandar' }));
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'POST')).toBe(true));
    const post = llamadas.find((l) => l.metodo === 'POST');
    expect(post?.url).toContain('/datos/admin/prueba-timbre');
    expect(post?.cuerpo).toEqual({ zona: 'VE-EVG', servicio: 'moto', modo: 'todos' });
    expect(
      await screen.findByText('Prueba mandada a 3 conductores. Esta pantalla se actualiza sola.'),
    ).toBeInTheDocument();
  });

  it('«Repetir solo a los que faltan» manda el modo faltan y dice a cuántos', async () => {
    const llamadas = servidor();
    render(<PruebaTimbre zona="VE-EVG" idioma="es" />);
    await screen.findByText('Luis Villa');
    await userEvent.click(screen.getByRole('button', { name: 'Repetir solo a los que faltan' }));
    expect(screen.getByTestId('prueba-confirmar').textContent).toMatch(
      /3 conductores que todavía no confirmaron/,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Sí, mandar' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
        zona: 'VE-EVG',
        servicio: 'moto',
        modo: 'faltan',
      }),
    );
  });

  it('con Carro elegido, pide y manda Carro', async () => {
    const llamadas = servidor();
    render(<PruebaTimbre zona="VE-EVG" idioma="es" />);
    await screen.findByText('Luis Villa');
    await userEvent.selectOptions(screen.getByLabelText('Servicio'), 'carro');
    await waitFor(() => expect(llamadas.some((l) => l.url.includes('servicio=carro'))).toBe(true));
  });

  it('sin nada que repetir, el botón de repetir está apagado; en inglés, todo en inglés', async () => {
    servidor({
      ...DATOS,
      conductores: [CONDUCTORES[0]!],
      resumen: { ...DATOS.resumen, faltan: 0, total: 1 },
    });
    render(<PruebaTimbre zona="VE-EVG" idioma="en" />);
    expect(await screen.findByText('Luis Villa')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Repeat only to those missing' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Test the zone’s ring' })).toBeEnabled();
    expect(screen.getByText(/Accepted after 9 s/)).toBeInTheDocument();
  });

  // C-PRUEBA-TIMBRE-TANDAS: los avisos salen en tandas, en segundo plano; la pantalla dice cuántos
  // faltan y, si nadie está mandando, pide seguir; y las lecturas de cada pocos segundos son «ligeras».
  describe('C-PRUEBA-TIMBRE-TANDAS', () => {
    const EN_COLA: DatosPrueba = {
      ...DATOS,
      trabajando: false,
      resumen: { ...DATOS.resumen, enCola: 2, abiertas: 0 },
      conductores: [
        fila({
          conductorId: 'q1',
          nombre: 'Marta Uzcátegui',
          estado: 'en_cola',
          enviadaEn: ENVIADA,
        }),
        fila({ conductorId: 'q2', nombre: 'Jorge Paz', estado: 'en_cola', enviadaEn: ENVIADA }),
      ],
    };

    it('dice cuántos faltan por su turno y pide seguir cuando nadie está mandando', async () => {
      const llamadas = servidor(EN_COLA);
      render(<PruebaTimbre zona="VE-EVG" idioma="es" />);
      expect(await screen.findByText('Marta Uzcátegui')).toBeInTheDocument();
      expect(screen.getByTestId('prueba-cola').textContent).toMatch(
        /30 conductores por minuto.*faltan 2/,
      );
      expect(screen.getAllByText('En cola').length).toBeGreaterThanOrEqual(2);
      await waitFor(() =>
        expect(
          llamadas.some(
            (l) =>
              l.metodo === 'POST' &&
              (l.cuerpo as { modo?: string } | undefined)?.modo === 'continuar',
          ),
        ).toBe(true),
      );
      // «Repetir» no cuenta a los que todavía esperan su turno.
      expect(screen.getByRole('button', { name: 'Repetir solo a los que faltan' })).toBeDisabled();
    });

    it('si una tanda está saliendo ahora, no pide seguir (no se mandan dos a la vez)', async () => {
      const llamadas = servidor({ ...EN_COLA, trabajando: true });
      render(<PruebaTimbre zona="VE-EVG" idioma="es" />);
      await screen.findByText('Marta Uzcátegui');
      await new Promise((r) => setTimeout(r, 50));
      expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
    });

    it('la primera lectura es fresca y la de cada pocos segundos pide la versión ligera', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const llamadas = servidor({ ...EN_COLA, trabajando: true });
        render(<PruebaTimbre zona="VE-EVG" idioma="es" />);
        await screen.findByText('Marta Uzcátegui');
        expect(llamadas[0]?.url).not.toContain('ligero');
        await vi.advanceTimersByTimeAsync(7_000);
        expect(llamadas.some((l) => l.url.includes('ligero=1'))).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
