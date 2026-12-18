import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PestanaOperaciones } from './Operaciones';
import { MiPerfil, TarjetaPerfil } from './Perfil';
import { OperadoresDelGerente } from '../panel/SuperOperaciones';

/**
 * C-OPERACIONES-PERFIL (8 dic 2026) en el panel: el alta pide solo nombre, WhatsApp y ciudad; el
 * Gerente de Operaciones llena lo demás en «Mi perfil» (3 de 7), con la cámara en cada foto y lo
 * escrito guardado solo; su Gerente ve qué le falta en la lista y en la ficha.
 */
type Pedido = { metodo: string; ruta: string; cuerpo: unknown };

const AVANCE = {
  hechos: 3,
  total: 7,
  faltan: ['cedula', 'rif', 'direccion', 'pagoMovil'],
};
const VISTA = {
  ciudad: { id: 'zona1', nombre: 'Ciudad de prueba' },
  pais: 'VE',
  pagoMovilDelPais: true,
  datos: {
    fotos: { foto: true, cedula: false, rif: false },
    correo: 'persona@ejemplo.com',
    direccion: null,
    lat: null,
    lng: null,
    horario: 'De 8 a 6',
    pagoMovil: null,
  },
  avance: AVANCE,
};
const PERSONA = {
  id: 'op1',
  nombre: 'Carlos Rivas',
  nombreCorto: 'Carlos R.',
  telefonoFinal: '4567',
  estado: 'activo',
  bloqueado: false,
  conPin: true,
  parteBp: 0,
  topeVentaDia: null,
  topePagoDia: null,
  hoy: { vendido: 0, pagado: 0 },
  efectivoEnMano: 0,
  parteSemana: 0,
  conectado: false,
  ultimaVez: null,
  perfil: AVANCE,
};
const LISTA = {
  ciudades: [{ id: 'zona1', nombre: 'Ciudad de prueba' }],
  moneda: 'USD',
  gananciasSemana: 0,
  partesSemana: 0,
  maximo: 10,
  personas: [PERSONA],
};
const SUMAS = { vendido: 0, pagado: 0, retiros: 0, entregado: 0, adelantos: 0, efectivo: 0 };
const FICHA = {
  moneda: 'USD',
  pagoMovil: true,
  persona: { id: 'op1', nombre: 'Carlos Rivas', nombreCorto: 'Carlos R.', estado: 'activo' },
  conexion: { conectado: false, ultimaVez: null },
  dinero: { efectivoEnMano: 0, leDebe: 0, parteSemana: 0, hoy: SUMAS, semana: SUMAS },
  dias: [],
  actividad: [],
  perfil: VISTA,
};

const ACTIVIDAD = { personas: [], actividad: [] };

function servidor(datos: (ruta: string, metodo: string) => unknown) {
  const pedidos: Pedido[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    const metodo = init?.method ?? 'GET';
    pedidos.push({
      metodo,
      ruta,
      cuerpo: typeof init?.body === 'string' ? JSON.parse(String(init.body)) : undefined,
    });
    const respuesta = ruta.startsWith('/datos/agent/operations/activity')
      ? ACTIVIDAD
      : datos(ruta, metodo);
    return new Response(JSON.stringify(respuesta), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  return pedidos;
}

describe('C-OPERACIONES-PERFIL en el panel', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('el alta pide solo nombre, WhatsApp, ciudad y su vehículo (sin parte ni topes)', async () => {
    const pedidos = servidor((ruta, metodo) =>
      ruta === '/datos/agent/operations' && metodo === 'POST' ? { id: 'op2', ...LISTA } : LISTA,
    );
    const u = userEvent.setup();
    render(<PestanaOperaciones idioma="es" />);
    await u.click(await screen.findByTestId('agente-op-agregar'));
    const form = screen.getByTestId('agente-op-formulario');
    expect(form.textContent).not.toMatch(/parte|Tope/);
    expect(screen.getByTestId('agente-op-ciudad')).toHaveProperty('value', 'zona1');
    const [nombre, whatsapp] = Array.from(form.querySelectorAll('input'));
    await u.type(nombre as HTMLInputElement, 'Ana Pérez');
    await u.type(whatsapp as HTMLInputElement, '04145550199');
    await u.selectOptions(screen.getByTestId('agente-op-vehiculo'), 'moto');
    await u.type(screen.getByLabelText(/PIN/), '2580');
    await u.click(screen.getByTestId('agente-op-guardar'));
    // Se busca el POST de guardar por su ruta: la revisión del celular (sale sola 400 ms después de
    // la última tecla) también es un POST, y en una máquina lenta llega antes (18 dic 2026).
    const guardados = () =>
      pedidos.filter((p) => p.metodo === 'POST' && p.ruta === '/datos/agent/operations');
    await waitFor(() =>
      expect(guardados()[0]?.cuerpo).toEqual({
        nombre: 'Ana Pérez',
        telefono: expect.stringMatching(/555/),
        zonaId: 'zona1',
        vehiculo: 'moto',
        idioma: 'es',
        pin: '2580',
      }),
    );
    expect(guardados()).toHaveLength(1);
  });

  it('el Gerente ve «Perfil 3 de 7» en la tarjeta y lo que le falta en la ficha', async () => {
    servidor((ruta) => (ruta === '/datos/agent/operations/op1' ? FICHA : LISTA));
    const u = userEvent.setup();
    render(<PestanaOperaciones idioma="es" />);
    expect((await screen.findByTestId('agente-op-perfil')).textContent).toBe('Perfil 3 de 7');
    await u.click(screen.getByTestId('agente-op-abrir'));
    const perfil = await screen.findByTestId('agente-op-ficha-perfil');
    expect(perfil.textContent).toContain('Le falta:');
    expect(perfil.textContent).toContain('Pago móvil');
    expect(perfil.textContent).toContain('persona@ejemplo.com');
    expect(screen.getByTestId('agente-op-ver-foto-foto')).toBeTruthy();
  });

  it('«Mi perfil»: su avance, la cámara en cada foto y guardar manda lo escrito', async () => {
    const pedidos = servidor(() => VISTA);
    const u = userEvent.setup();
    render(<MiPerfil idioma="es" cuenta="Carlos Rivas" />);
    expect((await screen.findByTestId('agente-perfil-cuenta')).textContent).toBe('3 de 7');
    for (const tipo of ['foto', 'cedula', 'rif']) {
      const fila = screen.getByTestId(`agente-perfil-foto-${tipo}`);
      expect(fila.textContent).toContain('Tomar foto');
      expect(fila.textContent).toMatch(/Subir desde archivos|Cambiar/);
    }
    await u.selectOptions(screen.getByTestId('agente-perfil-banco'), '0102');
    await u.type(screen.getByLabelText('Teléfono afiliado'), '04145550199');
    await u.type(screen.getByLabelText('Cédula del titular'), 'V12345678');
    await u.type(screen.getByLabelText('Nombre del titular'), 'Carlos Rivas');
    await u.click(screen.getByTestId('agente-perfil-guardar'));
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === 'PUT')?.cuerpo).toMatchObject({
        correo: 'persona@ejemplo.com',
        horario: 'De 8 a 6',
        pagoMovil: {
          banco: '0102',
          telefono: expect.stringMatching(/555/),
          documento: expect.stringMatching(/12345678/),
          titular: 'Carlos Rivas',
        },
      }),
    );
  });

  it('lo escrito en «Mi perfil» vuelve si se cierra la pantalla sin guardar', async () => {
    servidor(() => VISTA);
    const u = userEvent.setup();
    const { unmount } = render(<MiPerfil idioma="es" cuenta="Carlos Rivas" />);
    const horario = await screen.findByTestId('agente-perfil-horario');
    await u.clear(horario);
    await u.type(horario, 'Lunes a viernes');
    await act(() => new Promise((r) => setTimeout(r, 700)));
    unmount();
    render(<MiPerfil idioma="es" cuenta="Carlos Rivas" />);
    await waitFor(() =>
      expect(screen.getByTestId('agente-perfil-horario')).toHaveProperty(
        'value',
        'Lunes a viernes',
      ),
    );
    expect(screen.getByText('Recuperamos lo que estabas escribiendo.')).toBeTruthy();
  });

  it('la tarjeta del inicio avisa que sin pago móvil no vende, y se va al completar', () => {
    const abrir = vi.fn();
    const { rerender } = render(
      <TarjetaPerfil idioma="en" avance={AVANCE as never} alAbrir={abrir} />,
    );
    const tarjeta = screen.getByTestId('agente-perfil-tarjeta');
    expect(tarjeta.textContent).toContain('3 of 7');
    expect(tarjeta.textContent).toContain('To sell balance, you need your Pago Móvil details.');
    rerender(
      <TarjetaPerfil idioma="en" avance={{ hechos: 7, total: 7, faltan: [] }} alAbrir={abrir} />,
    );
    expect(screen.queryByTestId('agente-perfil-tarjeta')).toBeNull();
  });

  it('el superadmin ve, en la ficha del Gerente, qué le falta a cada uno', () => {
    render(
      <OperadoresDelGerente
        idioma="es"
        dinero={(c) => String(c / 100)}
        lista={[
          {
            id: 'op1',
            nombre: 'Carlos Rivas',
            telefono: '+584145550199',
            estado: 'activo',
            bloqueado: false,
            parteBp: 0,
            topeVentaDia: null,
            topePagoDia: null,
            efectivoEnMano: 0,
            perfil: AVANCE as never,
            creadoEn: '2026-12-08 10:00:00',
          },
        ]}
      />,
    );
    expect(screen.getByTestId('super-operaciones-perfil').textContent).toBe(
      '3 de 7 · Le falta: Foto de la cédula, Foto del RIF, Dirección donde atiende, Pago móvil',
    );
  });
});
