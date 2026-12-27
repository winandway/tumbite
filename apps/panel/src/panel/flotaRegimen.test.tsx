import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn(async () => 'data:image/png;base64,QR') },
}));

import { FlotaAgregar } from './FlotaAgregar';
import { FlotaCobroSemanal } from './FlotaCobroSemanal';
import { MiFlotaSocio } from './MiFlotaSocio';

/**
 * C-FLOTA-REGIMEN (16 dic 2026, Richard por Gerencia) — todos los países. «Agregar conductores» del
 * superadmin (buscador y lista pegada, uno por uno, elegir a mano si hay dudas, quitar, historial), el
 * interruptor del cobro semanal y el dinero de la semana en «Mi flota». Respuestas simuladas con la
 * forma exacta del contrato del servidor.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

type Llamada = { metodo: string; ruta: string; cuerpo: unknown };
function servidor(respuestas: Record<string, (c: Llamada) => unknown>): Llamada[] {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const c = {
      metodo: init?.method ?? 'GET',
      ruta: String(url),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    llamadas.push(c);
    for (const [clave, f] of Object.entries(respuestas)) {
      const [m, r] = clave.split(' ');
      if (m === c.metodo && c.ruta.includes(r ?? ''))
        return new Response(JSON.stringify(f(c)), { status: m === 'POST' ? 201 : 200 });
    }
    return new Response(JSON.stringify({ error: 'sin simular' }), { status: 404 });
  });
  return llamadas;
}

const ANA = {
  id: 'u-ana',
  nombre: 'Ana Pérez',
  celular: '•••• 0101',
  ciudad: 'Ciudad Ejemplo',
  placa: 'AB123CD',
  flota: null,
  aprobado: true,
};
const ANA2 = { ...ANA, id: 'u-ana2', placa: 'XY987ZW', celular: '•••• 0202' };
const LUIS = { ...ANA, id: 'u-luis', nombre: 'Luis Gómez', placa: null, flota: 'Otro Socio' };

describe('C-FLOTA-REGIMEN · Agregar conductores (superadmin)', () => {
  it('la lista pegada se busca línea por línea; con dos iguales se elige a mano', async () => {
    let enFlota: unknown[] = [];
    const llamadas = servidor({
      'GET /buscar?q=Ana%20P%C3%A9rez': () => ({ conductores: [ANA, ANA2] }),
      'GET /buscar?q=Luis%20G%C3%B3mez': () => ({ conductores: [LUIS] }),
      'GET /buscar?q=Nadie': () => ({ conductores: [] }),
      'GET /conductores': () => ({ conductores: enFlota, historial: [] }),
      'POST /conductores': () => {
        enFlota = [{ id: 'u-ana2', nombre: 'Ana Pérez', desde: '2026-12-16', cuenta: null }];
        return { ok: true, promoBorrado: 500, saldoPropio: 300 };
      },
    });
    render(<FlotaAgregar idioma="es" socio={{ id: 's1', nombre: 'Socio Ejemplo' }} />);
    await userEvent.type(
      await screen.findByLabelText('Pega la lista de nombres (uno por línea)'),
      'Ana Pérez\nLuis Gómez\nNadie',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Buscar la lista' }));
    const ana = await screen.findByTestId('flota-linea-0');
    expect(ana.textContent).toContain('Hay 2 personas con ese nombre. Elige la correcta.');
    expect(ana.textContent).toContain('AB123CD');
    expect(ana.textContent).toContain('XY987ZW');
    const luis = await screen.findByTestId('flota-linea-1');
    expect(luis.textContent).toContain('Ya está en la flota de Otro Socio');
    expect(within(luis).queryByRole('button', { name: /Agregar/ })).toBeNull();
    expect((await screen.findByTestId('flota-linea-2')).textContent).toContain(
      'No encontramos a nadie',
    );
    // Elige la segunda Ana (la placa XY987ZW).
    const botones = within(ana).getAllByRole('button', { name: /Agregar a la flota/ });
    await userEvent.click(botones[1]!);
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({ usuarioId: 'u-ana2' }),
    );
    expect(await screen.findByText(/Ana Pérez entró a la flota/)).toBeTruthy();
    expect(screen.getByText(/5,00 US\$|5.00/)).toBeTruthy();
  });

  it('el buscador encuentra uno y se puede quitar a quien ya está, con su historial', async () => {
    const llamadas = servidor({
      'GET /buscar?q=AB123': () => ({ conductores: [ANA] }),
      'GET /conductores': () => ({
        conductores: [
          {
            id: 'u-ana',
            nombre: 'Ana Pérez',
            desde: '2026-12-16 10:00:00',
            cuenta: {
              conductorId: 'u-ana',
              moneda: 'USD',
              deuda: 1200,
              aFavor: 0,
              tope: 5000,
              viajes: 4,
              fletes: 1,
              generado: 8000,
              comision: 1200,
              estado: 'al_dia',
            },
          },
        ],
        historial: [
          {
            accion: 'alta',
            via: 'admin',
            cuando: '2026-12-16 10:00:00',
            conductor: 'Ana Pérez',
            autor: 'Equipo Divoox',
            promoBorrado: 500,
            saldoPropio: 0,
            moneda: 'USD',
          },
        ],
      }),
      'DELETE /conductores/u-ana': () => ({ ok: true }),
    });
    vi.stubGlobal('confirm', () => true);
    render(<FlotaAgregar idioma="es" socio={{ id: 's1', nombre: 'Socio Ejemplo' }} />);
    const tabla = await screen.findByTestId('flota-miembros');
    expect(tabla.textContent).toContain('Ana Pérez');
    expect(tabla.textContent).toContain('4 viajes · 1 flete ·');
    expect(screen.getByTestId('flota-historial').textContent).toContain('Equipo Divoox');
    await userEvent.type(
      screen.getByLabelText('Buscar por nombre, celular, cédula o placa'),
      'AB123',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect((await screen.findByTestId('flota-resultados')).textContent).toContain('AB123CD');
    // Quitar vive en el menú de tres puntos, nunca a la vista.
    expect(within(tabla).queryByRole('menuitem', { name: 'Quitar de la flota' })).toBeNull();
    await userEvent.click(within(tabla).getByRole('button', { name: 'Más acciones: Ana Pérez' }));
    await userEvent.click(within(tabla).getByRole('menuitem', { name: 'Quitar de la flota' }));
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'DELETE')).toBe(true));
  });

  it('en inglés', async () => {
    servidor({ 'GET /conductores': () => ({ conductores: [], historial: [] }) });
    render(<FlotaAgregar idioma="en" socio={{ id: 's1', nombre: 'Socio Ejemplo' }} />);
    expect(await screen.findByLabelText('Paste the list of names (one per line)')).toBeTruthy();
    expect(screen.getByLabelText('Search by name, cell phone, ID number or plate')).toBeTruthy();
  });
});

describe('C-FLOTA-REGIMEN · el interruptor del cobro semanal', () => {
  it('nace apagado y se enciende con un toque', async () => {
    let encendido = false;
    const llamadas = servidor({
      'GET /datos/admin/flota-cobro-semanal': () => ({
        encendido,
        actualizadoEn: null,
        desde: '2026-12-18 04:00:00',
      }),
      'PUT /datos/admin/flota-cobro-semanal': (c) => {
        encendido = (c.cuerpo as { encendido: boolean }).encendido;
        return { encendido, desde: '2026-12-18 04:00:00' };
      },
    });
    render(<FlotaCobroSemanal idioma="es" />);
    const caja = await screen.findByRole('checkbox', { name: /Cobro semanal de las flotas/ });
    expect((caja as HTMLInputElement).checked).toBe(false);
    await userEvent.click(caja);
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toEqual({ encendido: true }),
    );
  });

  it('la fecha de inicio se ve y se cambia desde aquí (decisión de Richard, 16 dic 2026)', async () => {
    const llamadas = servidor({
      'GET /datos/admin/flota-cobro-semanal': () => ({
        encendido: false,
        actualizadoEn: null,
        desde: '2026-12-18 04:00:00',
      }),
      'PUT /datos/admin/flota-cobro-semanal': (c) => ({
        encendido: false,
        desde: `${(c.cuerpo as { desde: string }).desde} 04:00:00`,
      }),
    });
    render(<FlotaCobroSemanal idioma="es" />);
    const fecha = (await screen.findByLabelText('El cobro cuenta desde')) as HTMLInputElement;
    expect(fecha.value).toBe('2026-12-18');
    fireEvent.change(fecha, { target: { value: '2026-12-25' } });
    await userEvent.click(screen.getByRole('button', { name: 'Guardar fecha' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toEqual({
        encendido: false,
        desde: '2026-12-25',
      }),
    );
    expect(await screen.findByText('Fecha guardada.')).toBeTruthy();
  });
});

describe('C-FLOTA-REGIMEN · el dinero de la semana en «Mi flota»', () => {
  const VISTA = {
    socio: {
      nombre: 'Socio Ejemplo',
      codigo: 'EJEMPLO05',
      ciudad: 'Ciudad Ejemplo',
      enlace: 'https://divoox.com/join/EJEMPLO05',
    },
    resumen: {
      total: 1,
      conectados: 0,
      aprobados: 1,
      enVerificacion: 0,
      generado: 30000,
      viajes: 12,
      deuda: 5000,
      bloqueados: 1,
      moneda: 'USD',
    },
    semana: { semana: '2026-12-11', diaPago: '2026-12-17', vence: '2026-12-18 03:59:00' },
    cobroSemanal: false,
    participacion: null,
    conductores: [
      {
        id: 'c1',
        nombre: 'Conductor Uno',
        desde: '2026-12-16 10:00:00',
        vehiculo: 'auto',
        estado: 'aprobado',
        conectado: false,
        cuenta: {
          conductorId: 'c1',
          moneda: 'USD',
          deuda: 5000,
          aFavor: 0,
          tope: 5000,
          viajes: 12,
          generado: 30000,
          comision: 4500,
          estado: 'tope',
        },
      },
    ],
  };
  it('lo generado, la deuda contra el tope, el día de pago y quién llegó al tope', async () => {
    servidor({ 'GET /datos/socio-flota/mi-flota': () => VISTA });
    render(<MiFlotaSocio idioma="es" />);
    const tabla = await screen.findByTestId('mi-flota-tabla');
    expect(tabla.textContent).toContain('Llegó al tope');
    expect(tabla.textContent).toMatch(/50[.,]00/);
    expect(screen.getByTestId('mi-flota-semana').textContent).toContain('jueves 17 dic');
    // Regla global: lo generado (ganancia) en verde sobre fondo verde; lo que deben, en rojo.
    expect(screen.getByText('Generado esta semana').closest('li')?.className).toContain(
      'pd-metrica-ganancia',
    );
    expect(screen.getByText('Deben esta semana').closest('li')?.className).toContain(
      'pd-metrica-gasto',
    );
    // Sin el cobro semanal encendido no se promete ningún 3 %.
    expect(screen.queryByText(/3 %/)).toBeNull();
  });
  it('los fletes de Camiones se cuentan aparte de los viajes, y sin fletes no se nombran', async () => {
    const con = (fletes: number) => ({
      ...VISTA,
      conductores: VISTA.conductores.map((c) => ({ ...c, cuenta: { ...c.cuenta, fletes } })),
    });
    servidor({ 'GET /datos/socio-flota/mi-flota': () => con(2) });
    const { unmount } = render(<MiFlotaSocio idioma="es" />);
    expect((await screen.findByTestId('mi-flota-tabla')).textContent).toContain(
      '12 viajes · 2 fletes ·',
    );
    unmount();
    servidor({ 'GET /datos/socio-flota/mi-flota': () => con(0) });
    render(<MiFlotaSocio idioma="es" />);
    expect((await screen.findByTestId('mi-flota-tabla')).textContent).not.toContain('flete');
  });
  it('los pagos los confirma el Gerente de Zona: el socio solo mira, sin botón para confirmar', async () => {
    servidor({ 'GET /datos/socio-flota/mi-flota': () => VISTA });
    render(<MiFlotaSocio idioma="es" />);
    const semana = await screen.findByTestId('mi-flota-semana');
    expect(semana.textContent).toContain('Los pagos los confirma el Gerente de Zona de tu ciudad');
    for (const b of screen.queryAllByRole('button'))
      expect(b.textContent ?? '').not.toMatch(/confirm|aprob|approve|pag[oó]/i);
  });
  it('en una moneda sin tope muestra solo lo que debe, nunca «0,00 de 0,00»', async () => {
    servidor({
      'GET /datos/socio-flota/mi-flota': () => ({
        ...VISTA,
        conductores: VISTA.conductores.map((c) => ({
          ...c,
          cuenta: c.cuenta
            ? { ...c.cuenta, moneda: 'VES', tope: 0, deuda: 0, estado: 'al_dia' }
            : null,
        })),
      }),
    });
    render(<MiFlotaSocio idioma="es" />);
    const tabla = await screen.findByTestId('mi-flota-tabla');
    expect(tabla.textContent).not.toMatch(/0,00 de /);
  });
  it('se llama «Fleet Partner» en español y en inglés', async () => {
    servidor({ 'GET /datos/socio-flota/mi-flota': () => VISTA });
    const { unmount } = render(<MiFlotaSocio idioma="es" />);
    expect(await screen.findByRole('heading', { name: 'Fleet Partner' })).toBeTruthy();
    unmount();
    render(<MiFlotaSocio idioma="en" />);
    expect(await screen.findByRole('heading', { name: 'Fleet Partner' })).toBeTruthy();
  });
  it('C-FLOTA-DUENO-MANEJA: el dueño que maneja se ve marcado como «Tú» y sabe que su 3 % no cuenta lo suyo', async () => {
    servidor({
      'GET /datos/socio-flota/mi-flota': () => ({
        ...VISTA,
        cobroSemanal: true,
        participacion: { ganancia: 600, publicidad: 300 },
        conductores: VISTA.conductores.map((c) => ({ ...c, tu: true })),
      }),
    });
    render(<MiFlotaSocio idioma="es" />);
    expect(await screen.findByTestId('mi-flota-tu')).toBeTruthy();
    expect(screen.getByTestId('mi-flota-parte').textContent).toMatch(
      /No cuenta lo que tú mismo manejas/,
    );
  });
  it('con el cobro semanal encendido muestra su 3 %', async () => {
    servidor({
      'GET /datos/socio-flota/mi-flota': () => ({
        ...VISTA,
        cobroSemanal: true,
        participacion: { ganancia: 600, publicidad: 300 },
      }),
    });
    render(<MiFlotaSocio idioma="en" />);
    expect(await screen.findByText(/Your 3 %/)).toBeTruthy();
  });
});

describe('C-FLEET-PARTNER-VISIBLE · la lista del Fleet Partner, cargada en bloque', () => {
  const BETO = { ...ANA, id: 'u-beto', nombre: 'Beto Ríos', placa: 'BB222BB' };

  it('con la lista pegada, un solo botón agrega a todos los que salieron una vez y no están en otra flota', async () => {
    const llamadas = servidor({
      'POST /conductores/lote': () => ({
        agregados: 1,
        resultados: [
          { usuarioId: 'u-ana', ok: true, motivo: null },
          { usuarioId: 'u-beto', ok: false, motivo: 'Ya está en la flota de Otro Socio.' },
        ],
      }),
      'GET /buscar?q=Ana': () => ({ conductores: [ANA] }),
      'GET /buscar?q=Beto': () => ({ conductores: [BETO] }),
      'GET /buscar?q=Luis': () => ({ conductores: [LUIS] }),
      'GET /buscar?q=Nadie': () => ({ conductores: [] }),
      'GET /conductores': () => ({ conductores: [], historial: [] }),
    });
    vi.stubGlobal('confirm', () => true);
    render(<FlotaAgregar idioma="es" socio={{ id: 's1', nombre: 'Luis Villamizar' }} />);
    await userEvent.type(
      await screen.findByLabelText('Pega la lista de nombres (uno por línea)'),
      'Ana\nBeto\nLuis\nNadie',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Buscar la lista' }));
    // Espera a que termine la última línea.
    await waitFor(() =>
      expect(screen.getByTestId('flota-linea-3').textContent).toContain('No encontramos a nadie'),
    );
    // Solo Ana y Beto: Luis ya está en otra flota y «Nadie» no existe.
    const boton = await screen.findByRole('button', {
      name: 'Agregar los 2 encontrados a la flota',
    });
    await userEvent.click(boton);
    await waitFor(() =>
      expect(llamadas.find((l) => l.ruta.includes('/conductores/lote'))?.cuerpo).toEqual({
        usuarioIds: ['u-ana', 'u-beto'],
      }),
    );
    const aviso = await screen.findByRole('status');
    expect(aviso.textContent).toContain('1 conductor entró a la flota.');
    expect(aviso.textContent).toContain('1 no se pudo agregar');
    expect(aviso.textContent).toContain('Beto Ríos: Ya está en la flota de Otro Socio.');
  });

  it('sin nadie que agregar, el botón no aparece', async () => {
    servidor({
      'GET /buscar?q=Luis': () => ({ conductores: [LUIS] }),
      'GET /conductores': () => ({ conductores: [], historial: [] }),
    });
    render(
      <FlotaAgregar idioma="es" socio={{ id: 's-otro-borrador', nombre: 'Luis Villamizar' }} />,
    );
    await userEvent.type(
      await screen.findByLabelText('Pega la lista de nombres (uno por línea)'),
      'Luis',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Buscar la lista' }));
    await screen.findByTestId('flota-linea-0');
    await waitFor(() =>
      expect(screen.getByTestId('flota-linea-0').textContent).toContain('Ya está en la flota'),
    );
    expect(screen.queryByTestId('flota-agregar-listos')).toBeNull();
  });
});
