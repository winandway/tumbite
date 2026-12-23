import { it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TarifasEspeciales } from './TarifasEspeciales';
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it('simula sin guardar y solo programa tras confirmar', async () => {
  const enviados: unknown[] = [];
  vi.stubGlobal('fetch', async (url: string, op: RequestInit) => {
    if (op.method === 'POST') enviados.push(JSON.parse(String(op.body)));
    return Response.json({
      zonas: [{ id: 'VE-TEST', pais: 'VE', nombre: 'Zona', tz: 'America/Caracas' }],
      historial: [],
      puedeProgramar: true,
      ahora: Date.now(),
    });
  });
  const aceptar = vi.spyOn(window, 'confirm').mockReturnValue(false);
  render(<TarifasEspeciales idioma="es" />);
  fireEvent.click(screen.getByText('Tarifas especiales'));
  const campo = await screen.findByLabelText('Aumento (%)');
  expect((campo as HTMLInputElement).value).toBe('');
  fireEvent.change(campo, { target: { value: '35' } });
  fireEvent.change(screen.getByLabelText('Simular con un precio base'), { target: { value: '5' } });
  expect(screen.getByText('5,00 → 6,75')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Empezar ahora'));
  fireEvent.change(screen.getByLabelText('Fin automático'), {
    target: { value: '2099-12-25T00:00' },
  });
  fireEvent.click(screen.getByText('Activar ahora'));
  expect(aceptar).toHaveBeenCalled();
  expect(enviados).toHaveLength(0);
  aceptar.mockReturnValue(true);
  fireEvent.click(screen.getByText('Activar ahora'));
  await screen.findByText(/Tarifa guardada/);
  expect(enviados).toEqual([{ zona: 'VE-TEST', porcentaje: 35, hasta: '2099-12-25T00:00' }]);
});

it('si falta autorización permite simular pero bloquea la programación', async () => {
  const llamada = vi.fn(async () =>
    Response.json({
      zonas: [{ id: 'VE-TEST', pais: 'VE', nombre: 'Zona', tz: 'America/Caracas' }],
      historial: [],
      ahora: Date.now(),
    }),
  );
  vi.stubGlobal('fetch', llamada);
  render(<TarifasEspeciales idioma="es" />);
  fireEvent.click(screen.getByText('Tarifas especiales'));
  const campo = await screen.findByLabelText('Aumento (%)');
  expect((screen.getByText('Programar aumento') as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText(/La programación de aumentos está desactivada/)).toBeTruthy();
  fireEvent.submit(campo.closest('form')!);
  expect(llamada).toHaveBeenCalledTimes(1);
});

it('recupera la simulación sin activar ni trasladar el aumento a una nueva ciudad', async () => {
  let id = 'Z1';
  const llamada = vi.fn(async () =>
    Response.json({
      zonas: [{ id, pais: 'VE', nombre: 'Zona', tz: 'America/Caracas' }],
      historial: [],
      puedeProgramar: true,
      ahora: Date.now(),
    }),
  );
  vi.stubGlobal('fetch', llamada);
  const aceptar = vi.spyOn(window, 'confirm').mockReturnValue(true);
  const vista = render(<TarifasEspeciales idioma="es" />);
  fireEvent.click(screen.getByText('Tarifas especiales'));
  fireEvent.change(await screen.findByLabelText('Aumento (%)'), { target: { value: '25' } });
  fireEvent.click(screen.getByLabelText('Empezar ahora'));
  vista.unmount();
  id = 'Z2';
  render(<TarifasEspeciales idioma="es" />);
  fireEvent.click(screen.getByText('Tarifas especiales'));
  const campo = (await screen.findByLabelText('Aumento (%)')) as HTMLInputElement;
  expect(campo.value).toBe('25');
  expect((screen.getByLabelText('Empezar ahora') as HTMLInputElement).checked).toBe(false);
  expect((screen.getByLabelText('Ciudad') as HTMLSelectElement).value).toBe('');
  fireEvent.submit(campo.closest('form')!);
  expect(aceptar).not.toHaveBeenCalled();
  expect(llamada).toHaveBeenCalledTimes(2);
});

it('programa Venezuela desde el simulador nacional sin empezar ahora, con trece confirmaciones', async () => {
  const enviados: unknown[] = [];
  const tramos = [
    { pais: 'VE', porcentaje: 10, desde: '2026-12-24T12:00', hasta: '2026-12-24T13:00' },
    { pais: 'VE', porcentaje: 20, desde: '2026-12-24T13:00', hasta: '2026-12-24T14:00' },
    { pais: 'VE', porcentaje: 30, desde: '2026-12-24T14:00', hasta: '2026-12-24T15:00' },
    { pais: 'VE', porcentaje: 40, desde: '2026-12-24T15:00', hasta: '2026-12-24T16:00' },
    { pais: 'VE', porcentaje: 50, desde: '2026-12-24T16:00', hasta: '2026-12-24T17:00' },
    { pais: 'VE', porcentaje: 60, desde: '2026-12-24T17:00', hasta: '2026-12-24T18:00' },
    { pais: 'VE', porcentaje: 70, desde: '2026-12-24T18:00', hasta: '2026-12-25T00:00' },
    { pais: 'VE', porcentaje: 60, desde: '2026-12-25T00:00', hasta: '2026-12-25T01:00' },
    { pais: 'VE', porcentaje: 50, desde: '2026-12-25T01:00', hasta: '2026-12-25T02:00' },
    { pais: 'VE', porcentaje: 40, desde: '2026-12-25T02:00', hasta: '2026-12-25T03:00' },
    { pais: 'VE', porcentaje: 30, desde: '2026-12-25T03:00', hasta: '2026-12-25T22:00' },
    { pais: 'VE', porcentaje: 20, desde: '2026-12-25T22:00', hasta: '2026-12-25T23:00' },
    { pais: 'VE', porcentaje: 10, desde: '2026-12-25T23:00', hasta: '2026-12-26T00:00' },
  ];
  vi.stubGlobal('fetch', async (url: string, op: RequestInit) => {
    if (op.method === 'POST')
      enviados.push({
        ruta: new URL(url, window.location.origin).pathname,
        datos: JSON.parse(String(op.body)),
      });
    return Response.json({
      zonas: [
        { id: 'VE-TEST', pais: 'VE', nombre: 'Zona', tz: 'America/Caracas' },
        { id: 'CO-TEST', pais: 'CO', nombre: 'Zona CO', tz: 'America/Bogota' },
      ],
      historial: [],
      puedeProgramar: true,
      ahora: Date.parse('2026-12-22T21:05Z'),
    });
  });
  const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
  render(<TarifasEspeciales nacional idioma="es" />);
  fireEvent.click(screen.getByText('Tarifas especiales'));
  await screen.findByLabelText('Aumento (%)');
  for (const [i, t] of tramos.entries()) {
    const fijar = (e: HTMLElement, value: string) => fireEvent.change(e, { target: { value } });
    fijar(screen.getByRole('combobox'), t.pais);
    expect(screen.getByText(/America\/Caracas/)).toBeTruthy();
    expect((screen.getByLabelText('Empezar ahora') as HTMLInputElement).checked).toBe(false);
    fijar(screen.getByLabelText('Inicio'), t.desde);
    fijar(screen.getByLabelText('Fin automático'), t.hasta);
    fijar(screen.getByLabelText('Aumento (%)'), String(t.porcentaje));
    fijar(screen.getByLabelText('Simular con un precio base'), '5');
    expect(
      screen.getByText('5,00 → ' + (5 + t.porcentaje / 20).toFixed(2).replace('.', ',')),
    ).toBeTruthy();
    fireEvent.click(screen.getByText('Programar aumento'));
    await screen.findByText(/Tarifa guardada/);
    expect(enviados[i]).toEqual({ ruta: '/datos/admin/tarifas-especiales', datos: t });
  }
  expect(confirmar).toHaveBeenCalledTimes(13);
  expect(enviados).toHaveLength(13);
}, 20000);
