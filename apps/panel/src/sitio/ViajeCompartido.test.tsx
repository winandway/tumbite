import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { ViajeCompartido } from './ViajeCompartido';

// C-MAPA-EN-EL-ENLACE: el marco del mapa no se carga en la prueba; se mira qué se le manda pintar.
const pintado = vi.hoisted(() => ({ ultimo: null as Record<string, unknown> | null }));
vi.mock('./MapaEnMarco', () => ({
  MapaEnMarco: (props: Record<string, unknown>) => {
    pintado.ultimo = props;
    return <div data-testid="mapa-en-marco-de-prueba" />;
  },
}));
vi.mock('@tumbite/compartido/src/mapaWebGoogle', async (original) => ({
  ...(await original<typeof import('@tumbite/compartido/src/mapaWebGoogle')>()),
  MapaGoogleBajoDemanda: (props: Record<string, unknown>) => {
    pintado.ultimo = props;
    return <div data-testid="mapa-google-de-prueba" />;
  },
}));

/**
 * C-VIAJE-TERCERO (6 dic 2026): la persona sin app abre su enlace y ve que el viaje es para ella,
 * quién lo pidió, si ya está pagado, su código para subir, la foto del conductor y «Seguridad».
 * El enlace de «Compartir mi viaje» de siempre NO muestra nada de eso.
 */
const CODIGO = 'b'.repeat(43);

function servidor(viaje: Record<string, unknown>) {
  vi.stubGlobal('fetch', async (url: string) =>
    String(url).includes(`/datos/publico/viaje/${CODIGO}`)
      ? new Response(JSON.stringify({ viaje }), { status: 200 })
      : new Response('{}', { status: 404 }),
  );
}

const BASE = {
  estado: 'asignado',
  servicio: 'carro',
  terminado: false,
  origen: 'Calle 5, casa 12',
  destino: 'Clínica Santa Ana',
  conductor: 'José',
  vehiculo: { marca: 'Toyota', modelo: 'Corolla', color: 'gris', placa: 'AB123CD' },
  ubicacion: null,
};

describe('C-VIAJE-TERCERO · el enlace de la persona sin app', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pagado: su nombre, quién lo pidió, «Pagado», su código, la foto y Seguridad', async () => {
    servidor({
      ...BASE,
      paraTi: { nombre: 'Rosa', pidio: 'Carmen', pin: '4827', pagado: true, conductorFoto: true },
    });
    render(<ViajeCompartido codigo={CODIGO} idioma="es" />);
    expect(await screen.findByRole('heading', { name: 'Tu viaje, Rosa' })).toBeTruthy();
    expect(screen.getByTestId('compartido-para-ti').textContent).toBe(
      'Viaje pedido por Carmen · Pagado',
    );
    expect(screen.getByTestId('compartido-codigo').textContent).toContain('4827');
    expect(screen.getByRole('img', { name: 'Foto del conductor' }).getAttribute('src')).toBe(
      `/datos/publico/viaje/${CODIGO}/foto`,
    );
    expect(screen.getByRole('button', { name: 'Seguridad' })).toBeTruthy();
  });

  it('en efectivo dice que paga quien lo pidió; ya en camino, el código no se muestra', async () => {
    servidor({
      ...BASE,
      estado: 'en_curso',
      paraTi: { nombre: 'Rosa', pidio: 'Carmen', pin: null, pagado: false, conductorFoto: false },
    });
    render(<ViajeCompartido codigo={CODIGO} idioma="en" />);
    expect(await screen.findByRole('heading', { name: 'Your ride, Rosa' })).toBeTruthy();
    expect(screen.getByTestId('compartido-para-ti').textContent).toBe(
      'Ride requested by Carmen · Carmen pays at pickup',
    );
    expect(screen.queryByTestId('compartido-codigo')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('button', { name: 'Safety' })).toBeTruthy();
  });

  it('el enlace de «Compartir mi viaje» de siempre no trae nada de la otra persona', async () => {
    servidor({ ...BASE, paraTi: null });
    render(<ViajeCompartido codigo={CODIGO} idioma="es" />);
    expect(await screen.findByRole('heading', { name: 'Viaje en Carro en vivo' })).toBeTruthy();
    expect(screen.queryByTestId('compartido-para-ti')).toBeNull();
    expect(screen.queryByTestId('compartido-codigo')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Seguridad' })).toBeNull();
  });
});

describe('C-MAPA-EN-EL-ENLACE · el mapa en vivo del enlace compartido', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    pintado.ultimo = null;
  });
  const LLAVE = `AIza${'k'.repeat(35)}`;
  // Una línea corta por una calle, de sur a norte (codificada como la manda el servidor).
  const LINEA = '_ibE_seK_ibE?_ibE?';
  const EN_VIAJE = {
    ...BASE,
    estado: 'en_curso',
    ubicacion: { lat: 2.0001, lng: 2.0 },
    destinoPunto: { lat: 3, lng: 2 },
    origenPunto: { lat: 1, lng: 2 },
  };
  function conLinea(viaje: Record<string, unknown>, linea: Record<string, unknown>) {
    const pedidas: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      const u = String(url);
      pedidas.push(u);
      if (u.endsWith(`/datos/publico/viaje/${CODIGO}/ruta-mapa`))
        return new Response(JSON.stringify(linea), { status: 200 });
      if (u.includes(`/datos/publico/viaje/${CODIGO}`))
        return new Response(JSON.stringify({ viaje }), { status: 200 });
      return new Response('{}', { status: 404 });
    });
    return pedidas;
  }
  type Linea = { id: string; viva?: boolean; puntos: { lat: number; lng: number }[] };
  const lineas = () => (pintado.ultimo?.lineas ?? []) as Linea[];

  it('con la línea del servidor: la ruta por las calles, desde el carro hacia adelante', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_WEB_KEY', LLAVE);
    const pedidas = conLinea(
      { ...EN_VIAJE, rutaMarca: 1000 },
      { etapa: 'destino', puntos: LINEA, marca: 1000 },
    );
    render(<ViajeCompartido codigo={CODIGO} idioma="es" />);
    expect(await screen.findByTestId('compartido-mapa')).toBeTruthy();
    await waitFor(() => expect(lineas()).toHaveLength(1));
    const l = lineas()[0] as Linea;
    expect(l).toMatchObject({ id: 'ruta-real', viva: true });
    // Empieza donde va el carro (lo ya recorrido se borra) y termina en el destino de la línea.
    expect(l.puntos[0]?.lat).toBeCloseTo(2.0001, 3);
    expect(l.puntos.at(-1)?.lat).toBeCloseTo(3, 3);
    expect(pintado.ultimo?.abierto).toBe(true);
    // El carro se pinta donde va de verdad: en el comienzo de lo que falta, no en el de la línea
    // guardada (que empieza donde iba el conductor cuando se calculó, lejos de aquí).
    const marcas = pintado.ultimo?.puntos as { id: string; lat: number; isotipo?: boolean }[];
    const carro = marcas.find((m) => m.id === 'conductor');
    expect(carro).toMatchObject({ isotipo: true });
    expect(carro?.lat).toBeCloseTo(2.0001, 3);
    // La cámara no se reencuadra con cada ubicación: la marca se desliza.
    expect(pintado.ultimo?.deslizar).toBe(true);
    // La línea se pide una sola vez por marca.
    expect(pedidas.filter((u) => u.endsWith('/ruta-mapa'))).toHaveLength(1);
  });

  it('el punto de la recogida y el del destino llevan nombres distintos: al subir, el mapa encuadra de nuevo', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_WEB_KEY', LLAVE);
    const nombres = () =>
      (pintado.ultimo?.puntos as { id: string; lat: number }[]).map((m) => `${m.id}@${m.lat}`);
    conLinea({ ...EN_VIAJE, estado: 'asignado', rutaMarca: null }, {});
    const antes = render(<ViajeCompartido codigo={CODIGO} idioma="es" />);
    await screen.findByTestId('compartido-mapa');
    expect(nombres()).toContain('recogida@1');
    antes.unmount();
    conLinea({ ...EN_VIAJE, rutaMarca: null }, {});
    render(<ViajeCompartido codigo={CODIGO} idioma="es" />);
    await screen.findByTestId('compartido-mapa');
    expect(nombres()).toContain('destino@3');
    expect(nombres().some((n) => n.startsWith('recogida'))).toBe(false);
  });

  it('sin línea guardada no se inventa una raya recta', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_WEB_KEY', LLAVE);
    const pedidas = conLinea({ ...EN_VIAJE, rutaMarca: null }, {});
    render(<ViajeCompartido codigo={CODIGO} idioma="es" />);
    expect(await screen.findByTestId('compartido-mapa')).toBeTruthy();
    expect(lineas()).toHaveLength(0);
    expect(pedidas.filter((u) => u.endsWith('/ruta-mapa'))).toHaveLength(0);
  });

  it('la línea de otro tramo no se pinta', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_WEB_KEY', LLAVE);
    const pedidas = conLinea(
      { ...EN_VIAJE, rutaMarca: 1000 },
      { etapa: 'recogida', puntos: LINEA, marca: 1000 },
    );
    render(<ViajeCompartido codigo={CODIGO} idioma="es" />);
    await screen.findByTestId('compartido-mapa');
    await waitFor(() => expect(pedidas.some((u) => u.endsWith('/ruta-mapa'))).toBe(true));
    expect(lineas()).toHaveLength(0);
  });

  it('sin llave de mapas queda el enlace de siempre, sin mapa', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_WEB_KEY', '');
    conLinea({ ...EN_VIAJE, rutaMarca: 1000 }, { etapa: 'destino', puntos: LINEA, marca: 1000 });
    render(<ViajeCompartido codigo={CODIGO} idioma="en" />);
    expect(await screen.findByText('See the driver’s location on the map')).toBeTruthy();
    expect(screen.queryByTestId('compartido-mapa')).toBeNull();
  });
});
