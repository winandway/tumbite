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
