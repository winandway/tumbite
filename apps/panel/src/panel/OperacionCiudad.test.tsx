import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  COLOR_PEDIDO,
  type DatosOperacion,
  MapaEnVivoGerente,
  OperacionCiudad,
  REFRESCO_MAPA_GERENTE_MS,
  marcasDelMapa,
} from './OperacionCiudad';

/**
 * C-OPERACION-CIUDAD en el panel: los números grandes, el aviso de quién NO recibe avisos con cómo
 * se arregla, la lista con Llamar y WhatsApp, y que mirar solo pide lecturas (GET).
 */
const DATOS: DatosOperacion = {
  zona: { id: 'ZZ-NORTE', nombre: 'Zona Norte', pais: 'VE' },
  generadoEn: '2026-12-06T14:20:00.000Z',
  conUbicacion: true,
  resumen: {
    conectados: 2,
    carros: 1,
    motos: 1,
    libres: 1,
    enViaje: 1,
    enPausa: 0,
    sinSenal: 1,
    desconectados: 1,
    registrados: 4,
    puedenTrabajar: 3,
    conAvisos: 2,
    sinAvisos: 2,
  },
  hoy: { pedidos: 5, aceptados: 3, completados: 2, sinConductor: 1, cancelados: 1, buscando: 0 },
  ultimaCampana: {
    nombre: 'Viajes saliendo ahora',
    en: '2026-12-06 14:09:49',
    entregados: 1,
    fallidos: 1,
    pendientes: 0,
  },
  conductores: [
    {
      id: 'c1',
      nombre: 'Soporte Conductor Uno',
      telefono: '+58•••••••01',
      vehiculo: { tipo: 'moto', detalle: 'Honda CB', placa: '' },
      puedeTrabajar: true,
      estado: 'en_viaje',
      haceMin: 1,
      avisos: true,
      campana: 'entregado',
      campanaError: '',
      ubicacion: { lat: 8.3, lng: -62.7 },
    },
    {
      id: 'c2',
      nombre: 'Soporte Conductor Dos',
      telefono: '+58•••••••02',
      vehiculo: { tipo: 'carro', detalle: 'Toyota Corolla', placa: '' },
      puedeTrabajar: true,
      estado: 'libre',
      haceMin: 2,
      avisos: true,
      campana: 'fallo',
      campanaError: 'MessageRateExceeded',
      ubicacion: { lat: 8.31, lng: -62.71 },
    },
    {
      id: 'c3',
      nombre: 'Soporte Conductor Tres',
      telefono: '+58•••••••03',
      vehiculo: { tipo: 'moto', detalle: '', placa: '' },
      puedeTrabajar: true,
      estado: 'sin_senal',
      haceMin: 300,
      avisos: false,
      campana: 'no_enviado',
      campanaError: '',
      ubicacion: null,
    },
    {
      id: 'c4',
      nombre: 'Soporte Conductor Cuatro',
      telefono: '',
      vehiculo: null,
      puedeTrabajar: false,
      estado: 'desconectado',
      haceMin: null,
      avisos: false,
      campana: 'no_enviado',
      campanaError: '',
      ubicacion: null,
    },
  ],
};

function servidor() {
  const llamadas: { url: string; metodo: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    llamadas.push({ url: String(url), metodo });
    if (String(url).includes('/datos-personales/'))
      return new Response(JSON.stringify({ valor: '+58 412 000 0001' }), { status: 200 });
    if (String(url).includes('zona=')) return new Response(JSON.stringify(DATOS), { status: 200 });
    return new Response(
      JSON.stringify({
        zonas: [{ id: 'ZZ-NORTE', nombre: 'Zona Norte', pais: 'VE', conductores: 4 }],
      }),
      { status: 200 },
    );
  });
  return llamadas;
}

describe('C-OPERACION-CIUDAD: Operación de ciudad', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('muestra los números grandes, el aviso de quién no recibe avisos y cada conductor', async () => {
    const llamadas = servidor();
    render(<OperacionCiudad idioma="es" />);
    expect(await screen.findByText('Conectados ahora')).toBeInTheDocument();
    expect(screen.getByText('1 carro · 1 moto')).toBeInTheDocument();
    expect(screen.getByText('Pedidos de hoy')).toBeInTheDocument();
    const aviso = screen.getByTestId('sin-avisos');
    expect(within(aviso).getByText('2 conductores no pueden recibir avisos')).toBeInTheDocument();
    expect(aviso.textContent).toMatch(/abra la app Divoox Driver/);
    expect(aviso.textContent).toMatch(/«Permitir»/);
    expect(screen.getByTestId('sin-senal').textContent).toMatch(/sin señal/);
    expect(screen.getByTestId('ultima-campana').textContent).toBe(
      'Última campaña a conductores: «Viajes saliendo ahora». Le llegó a 1, falló en 1.',
    );
    expect(screen.getByText('Soporte Conductor Tres')).toBeInTheDocument();
    expect(screen.getAllByText('No le llegan').length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText('Última campaña: Falló · demasiados avisos seguidos'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Llamar a Soporte Conductor Uno' })).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Escribir por WhatsApp a Soporte Conductor Uno' }),
    ).toBeVisible();
    // Mirar solo lee.
    expect(llamadas.every((l) => l.metodo === 'GET')).toBe(true);
  });

  it('«Ver solo a quién no le llegan» deja en la lista solo a quien no tiene avisos', async () => {
    servidor();
    render(<OperacionCiudad idioma="es" />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Ver solo a quién no le llegan' }),
    );
    expect(screen.queryByText('Soporte Conductor Uno')).not.toBeInTheDocument();
    expect(screen.getByText('Soporte Conductor Tres')).toBeInTheDocument();
    expect(screen.getByText('Soporte Conductor Cuatro')).toBeInTheDocument();
  });

  it('Llamar pide el número completo por la ruta de datos personales', async () => {
    const llamadas = servidor();
    const original = window.location;
    const ubicacion = { href: '' };
    Object.defineProperty(window, 'location', { value: ubicacion, configurable: true });
    render(<OperacionCiudad idioma="es" />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Llamar a Soporte Conductor Uno' }),
    );
    await waitFor(() => expect(ubicacion.href).toBe('tel:+584120000001'));
    expect(
      llamadas.some((l) => l.url.includes('/datos/admin/datos-personales/repartidor/c1/telefono')),
    ).toBe(true);
    Object.defineProperty(window, 'location', { value: original, configurable: true });
  });

  it('en inglés, todo en inglés', async () => {
    servidor();
    render(<OperacionCiudad idioma="en" />);
    expect(await screen.findByText('Online now')).toBeInTheDocument();
    expect(screen.getByText('2 drivers can’t get notifications')).toBeInTheDocument();
    expect(screen.getByText('1 car · 1 motorcycle')).toBeInTheDocument();
  });
});

describe('C-OPERACION-MAPA-PEDIDOS: el mapa enseña dónde están los conductores y dónde piden', () => {
  const pedidos = [
    { lat: 8.297, lng: -62.711, tipo: 'atendido' as const, cantidad: 3 },
    { lat: 8.271, lng: -62.77, tipo: 'sin_conductor' as const, cantidad: 1 },
  ];
  it('cada pedido es un punto del color de cómo terminó, con su número, y la leyenda los nombra', () => {
    const { puntos, leyenda } = marcasDelMapa(
      DATOS.conductores.filter((c) => c.ubicacion),
      pedidos,
      'es',
    );
    const dePedidos = puntos.filter((p) => !p.isotipo);
    expect(dePedidos).toHaveLength(2);
    expect(dePedidos[0]).toMatchObject({
      color: COLOR_PEDIDO.atendido,
      etiqueta: '3 pedidos · Pedido de hoy atendido',
    });
    expect(dePedidos[1]).toMatchObject({ color: COLOR_PEDIDO.sin_conductor });
    expect(puntos.some((p) => p.isotipo)).toBe(true);
    expect(leyenda.map((r) => r.texto)).toEqual([
      'Conductor conectado',
      'Pedido de hoy atendido',
      'Pedido de hoy sin conductor',
    ]);
    const en = marcasDelMapa([], pedidos, 'en');
    expect(en.leyenda.map((r) => r.texto)).toEqual([
      'Today’s request, served',
      'Today’s request, no driver',
    ]);
  });
  it('ningún color de pedido es morado ni el rojo de la marca de los conductores', () => {
    for (const color of Object.values(COLOR_PEDIDO)) {
      expect(color.toUpperCase()).not.toBe('#F20D20');
      const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
      expect(r - g > 30 && b - g > 30).toBe(false);
    }
  });
});

/**
 * C-MAPA-VIVO-GERENTE (8 dic 2026): la MISMA pantalla en el panel del Gerente de Zona, solo para mirar.
 * Lee su propia ruta (la ciudad la decide el servidor; no hay selector), sin la ayuda interna «?», con
 * Llamar y WhatsApp directos a su gente y la lista en tarjetas en el celular.
 */
describe('C-MAPA-VIVO-GERENTE: el mapa en vivo del Gerente de Zona', () => {
  afterEach(() => vi.unstubAllGlobals());
  const GERENTE: DatosOperacion = {
    ...DATOS,
    conductores: DATOS.conductores.map((c, i) => ({ ...c, telefono: `+5841400000${i}` })),
  };
  function servidorGerente() {
    const llamadas: { url: string; metodo: string }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      llamadas.push({ url: String(url), metodo: init?.method ?? 'GET' });
      return new Response(JSON.stringify(GERENTE), { status: 200 });
    });
    return llamadas;
  }

  it('lee solo su ruta, sin elegir ciudad ni ayuda interna, y nada se edita', async () => {
    const llamadas = servidorGerente();
    render(<MapaEnVivoGerente idioma="es" />);
    expect(await screen.findByText('Conectados ahora')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Mapa en vivo · Zona Norte' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ayuda|help/i })).not.toBeInTheDocument();
    expect(screen.getByText(/aceptaron en Divoox Driver que los veas/)).toBeInTheDocument();
    expect(llamadas.length).toBeGreaterThan(0);
    expect(
      llamadas.every((l) => l.metodo === 'GET' && l.url.endsWith('/datos/agent/live-map')),
    ).toBe(true);
    expect(llamadas.some((l) => l.url.includes('/datos/admin/'))).toBe(false);
    // Solo mirar: ningún campo para escribir.
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('C-EQUIPO-SIN-N-MAS-1: refresca cada minuto como mínimo y nunca con la pestaña oculta', async () => {
    expect(REFRESCO_MAPA_GERENTE_MS).toBeGreaterThanOrEqual(60_000);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    try {
      const llamadas = servidorGerente();
      render(<MapaEnVivoGerente idioma="es" />);
      await vi.advanceTimersByTimeAsync(0);
      expect(llamadas).toHaveLength(1);
      // A los 30 segundos (el refresco viejo) no vuelve a pedir.
      await vi.advanceTimersByTimeAsync(30_000);
      expect(llamadas).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(30_000);
      expect(llamadas).toHaveLength(2);
      // Con la pestaña oculta, nada.
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      await vi.advanceTimersByTimeAsync(180_000);
      expect(llamadas).toHaveLength(2);
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('Llamar y WhatsApp abren directo al celular de su gente; la lista va en tarjetas en el celular', async () => {
    servidorGerente();
    const { container } = render(<MapaEnVivoGerente idioma="es" />);
    const llamar = await screen.findByRole('link', { name: 'Llamar a Soporte Conductor Uno' });
    expect(llamar).toHaveAttribute('href', 'tel:+58414000000');
    expect(
      screen.getByRole('link', { name: 'Escribir por WhatsApp a Soporte Conductor Uno' }),
    ).toHaveAttribute('href', 'https://wa.me/58414000000');
    expect(container.querySelector('.pd-tabla-tarjetas')).not.toBeNull();
    expect(container.querySelector('td[data-titulo="Estado"]')).not.toBeNull();
  });

  it('en inglés, todo en inglés', async () => {
    servidorGerente();
    render(<MapaEnVivoGerente idioma="en" />);
    expect(
      await screen.findByRole('heading', { name: 'Live map · Zona Norte' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/agreed in Divoox Driver to let you see them/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Call Soporte Conductor Uno' })).toBeVisible();
  });
});
