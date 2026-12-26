import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PermisosContexto } from './permisosPanel';
import { RecordatorioFotoVehiculo } from './RecordatorioFotoVehiculo';
import { VehiculosSinFotos } from './VehiculosSinFotos';

/**
 * C-VEHICULO-SIN-FOTOS en el panel — todos los países. La lista «Vehículo sin fotos» (operaciones y
 * Gerente de Zona) y el interruptor por ciudad del recordatorio en Configuración.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

const CONDUCTORES = [
  {
    conductorId: 'u-1',
    nombre: 'Marina Ejemplo',
    telefono: '+584141234567',
    zonaId: 'VE-A',
    ciudad: 'Ciudad Ejemplo',
    tipo: 'moto',
    desde: '2026-12-20 10:00:00',
    identidad: 'aprobado',
    conApp: false,
    ultimoMensajeEn: null,
  },
  {
    conductorId: 'u-2',
    nombre: 'Pablo Ejemplo',
    telefono: null,
    zonaId: 'VE-B',
    ciudad: 'Otra Ciudad',
    tipo: 'carro',
    desde: '2026-12-22 10:00:00',
    identidad: 'sin_enviar',
    conApp: true,
    ultimoMensajeEn: null,
  },
];

describe('C-VEHICULO-SIN-FOTOS: la lista «Vehículo sin fotos»', () => {
  it('cada conductor va en su tarjeta, con su ciudad, su celular y el botón que le escribe por su nombre', async () => {
    const pedidas: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      pedidas.push(String(url));
      return json({ conductores: CONDUCTORES });
    });
    render(
      <VehiculosSinFotos ruta="/datos/admin/vehiculos-sin-fotos" idioma="es" fichaBase="/x" />,
    );
    const tarjetas = await screen.findAllByTestId('vehiculo-sin-fotos');
    expect(tarjetas).toHaveLength(2);
    expect(pedidas.some((u) => u.includes('/datos/admin/vehiculos-sin-fotos'))).toBe(true);
    const marina = within(tarjetas[0]!);
    expect(marina.getByTestId('caso-ciudad').textContent).toBe('Ciudad Ejemplo');
    expect(marina.getByTestId('vehiculo-sin-fotos-celular').textContent).toBe('+584141234567');
    const boton = marina.getByTestId('vehiculo-sin-fotos-whatsapp');
    expect(boton.textContent).toBe('Escribirle por WhatsApp a Marina');
    const enlace = boton.getAttribute('href') ?? '';
    expect(enlace.startsWith('https://wa.me/584141234567?text=')).toBe(true);
    expect(decodeURIComponent(enlace)).toContain('tu moto');
    expect(marina.getByText('Llamar a Marina')).toBeTruthy();
    expect(marina.getByText('Abrir la ficha de Marina').getAttribute('href')).toBe(
      '/x/drivers/u-1',
    );
    // Sin celular no hay botón que no lleve a nada: lo dice.
    const pablo = within(tarjetas[1]!);
    expect(pablo.queryByTestId('vehiculo-sin-fotos-whatsapp')).toBeNull();
    expect(pablo.getByTestId('vehiculo-sin-fotos-celular').textContent).toBe(
      'Sin celular registrado',
    );
    // Más de una ciudad: lleva su filtro.
    await userEvent.selectOptions(
      within(screen.getByTestId('filtro-ciudad')).getByRole('combobox'),
      'Otra Ciudad',
    );
    expect(screen.getAllByTestId('vehiculo-sin-fotos')).toHaveLength(1);
  });

  it('el Gerente de Zona la ve con su propia sesión y sin enlace a la ficha del equipo', async () => {
    const pedir = vi.fn(async () => ({ conductores: [CONDUCTORES[0]] }));
    render(
      <VehiculosSinFotos
        ruta="/datos/agent/team/no-photos"
        idioma="en"
        pedirLista={pedir as never}
      />,
    );
    expect(await screen.findByText('Message Marina on WhatsApp')).toBeTruthy();
    expect(pedir).toHaveBeenCalledWith('GET', '/datos/agent/team/no-photos');
    expect(screen.queryByText(/profile/)).toBeNull();
  });

  it('en el panel del Gerente, sin nadie en la lista no ocupa lugar', async () => {
    const pedir = vi.fn(async () => ({ conductores: [] }));
    const { container } = render(
      <VehiculosSinFotos
        ruta="/datos/agent/team/no-photos"
        idioma="es"
        pedirLista={pedir as never}
        ocultarVacia
      />,
    );
    await vi.waitFor(() => expect(pedir).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('si la lista no se puede leer, lo dice (no muestra «nadie»)', async () => {
    vi.stubGlobal('fetch', async () => json({ error: 'x' }, 500));
    render(<VehiculosSinFotos ruta="/datos/admin/vehiculos-sin-fotos" idioma="es" />);
    expect(await screen.findByTestId('vehiculos-sin-fotos-error')).toBeTruthy();
    expect(screen.queryByText(/Nadie tiene/)).toBeNull();
  });
});

const CIUDADES = [
  {
    zonaId: 'VE-A',
    ciudad: 'Ciudad Ejemplo',
    pais: 'VE',
    sinFotos: 40,
    conWhatsapp: 12,
    conIdentidad: 30,
    alcanzables: 22,
    todoEncendido: false,
    encendido: false,
  },
  {
    zonaId: 'VE-B',
    ciudad: 'Otra Ciudad',
    pais: 'VE',
    sinFotos: 14,
    conWhatsapp: 9,
    conIdentidad: 10,
    alcanzables: 9,
    todoEncendido: true,
    encendido: true,
  },
];

function montarConfig(puede = true, confirma = true) {
  const puts: unknown[] = [];
  vi.stubGlobal(
    'confirm',
    vi.fn(() => confirma),
  );
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const cuerpo = JSON.parse(String(init.body)) as { zonaId: string; encender: boolean };
      puts.push(cuerpo);
      return json({
        ciudades: CIUDADES.map((c) =>
          c.zonaId === cuerpo.zonaId ? { ...c, encendido: cuerpo.encender } : c,
        ),
      });
    }
    return json({ ciudades: CIUDADES });
  });
  render(
    <PermisosContexto.Provider
      value={{
        acceso: null,
        cargando: false,
        puedeVer: (p) => puede || p !== 'config.editar',
        recargar: () => undefined,
      }}
    >
      <RecordatorioFotoVehiculo idioma="es" />
    </PermisosContexto.Provider>,
  );
  return puts;
}

describe('C-VEHICULO-SIN-FOTOS: el recordatorio por ciudad en Configuración', () => {
  it('dice a cuántos les llegaría en cada ciudad y nace apagado donde no corría', async () => {
    montarConfig();
    expect(await screen.findByTestId('recordatorio-foto-vehiculo-VE-A')).not.toBeChecked();
    expect(screen.getByTestId('recordatorio-foto-vehiculo-total').textContent).toBe(
      '54 conductores con el vehículo sin fotos en 2 ciudades.',
    );
    expect(
      screen.getByText(/40 sin fotos · 22 a quienes les llegaría · 12 con WhatsApp confirmado/),
    ).toBeTruthy();
    // La que ya tiene todos los recordatorios se ve encendida y no se cambia desde aquí.
    expect(screen.getByTestId('recordatorio-foto-vehiculo-VE-B')).toBeChecked();
    expect(screen.getByTestId('recordatorio-foto-vehiculo-VE-B')).toBeDisabled();
  });

  it('encender una ciudad pide confirmar con su nombre y el número de personas', async () => {
    const puts = montarConfig();
    await userEvent.click(await screen.findByTestId('recordatorio-foto-vehiculo-VE-A'));
    expect(window.confirm).toHaveBeenCalledWith(
      expect.stringMatching(/Ciudad Ejemplo.*como mucho a 22 conductores reales/),
    );
    expect(puts).toEqual([{ zonaId: 'VE-A', encender: true }]);
    expect(await screen.findByText(/Encendido en Ciudad Ejemplo/)).toBeTruthy();
    expect(screen.getByTestId('recordatorio-foto-vehiculo-VE-A')).toBeChecked();
  });

  it('sin confirmar no se enciende nada', async () => {
    const puts = montarConfig(true, false);
    await userEvent.click(await screen.findByTestId('recordatorio-foto-vehiculo-VE-A'));
    expect(puts).toEqual([]);
    expect(screen.getByTestId('recordatorio-foto-vehiculo-VE-A')).not.toBeChecked();
  });

  it('sin permiso de configuración solo se ve', async () => {
    montarConfig(false);
    expect(await screen.findByTestId('recordatorio-foto-vehiculo-VE-A')).toBeDisabled();
    expect(screen.getByText('Solo lo cambia quien tiene permiso de configuración.')).toBeTruthy();
  });
});
