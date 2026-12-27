import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

/**
 * C-WEB-EMERGENCIA-PRIMERO (27 dic 2026, Richard): «Seguridad» llama PRIMERO, al instante y sin esperar
 * ni la red ni la ubicación; el aviso al equipo sale después, en segundo plano.
 */
describe('C-WEB-EMERGENCIA-PRIMERO · primero la llamada, después el aviso', () => {
  const ubicacionDeVerdad = window.location;
  const RUTA = `/datos/publico/viaje/${CODIGO}/emergencia`;
  type Aviso = { opciones: RequestInit; cuerpo: Record<string, unknown> };
  let pasos: string[] = [];
  let avisos: Aviso[] = [];
  let ubicaciones: Aviso[] = [];

  /** Anota en orden la llamada (`tel:`) y cada aviso. */
  function preparar(
    pais: string | undefined,
    aviso: () => Promise<Response>,
    ubicar?: (ok: PositionCallback, falla: PositionErrorCallback) => void,
  ) {
    pasos = [];
    avisos = [];
    ubicaciones = [];
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        origin: 'http://localhost',
        pathname: '/ride/x',
        get href() {
          return 'http://localhost/ride/x';
        },
        set href(a: string) {
          pasos.push(a);
        },
      },
    });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: ubicar ? { getCurrentPosition: vi.fn(ubicar) } : undefined,
    });
    vi.stubGlobal('fetch', async (url: string, opciones: RequestInit = {}) => {
      if (String(url).endsWith(`${RUTA}/p1/ubicacion`)) {
        ubicaciones.push({ opciones, cuerpo: JSON.parse(String(opciones.body)) });
        return new Response(JSON.stringify({ ok: true, actualizada: true }), { status: 200 });
      }
      if (String(url).endsWith(RUTA)) {
        pasos.push('aviso');
        avisos.push({ opciones, cuerpo: JSON.parse(String(opciones.body ?? '{}')) });
        return aviso();
      }
      return new Response(
        JSON.stringify({
          viaje: {
            ...BASE,
            pais,
            paraTi: { nombre: 'Rosa', pidio: 'Carmen', pin: null, pagado: true },
          },
        }),
        { status: 200 },
      );
    });
  }
  const llego = async () =>
    new Response(JSON.stringify({ numero: '911', panicoId: 'p1', toques: 1 }), { status: 200 });
  const sinRed = () => Promise.reject(new TypeError('Failed to fetch'));
  const nunca = () => new Promise<Response>(() => undefined);
  async function tocar() {
    const vista = render(<ViajeCompartido codigo={CODIGO} idioma="es" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Seguridad' }));
    return vista;
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'geolocation');
    Object.defineProperty(window, 'location', { configurable: true, value: ubicacionDeVerdad });
  });

  it.each([
    ['CO', '123'],
    ['PE', '105'],
    ['VE', '911'],
    ['US', '911'],
  ])('%s: marca el %s en el mismo toque, antes que el aviso', async (pais, numero) => {
    preparar(pais, nunca);
    await tocar();
    // Sin ninguna espera entre el toque y esta línea: el servidor todavía no contestó nada.
    expect(pasos).toEqual([`tel:${numero}`, 'aviso']);
  });

  it.each([
    ['America/Bogota', '123'],
    ['America/Lima', '105'],
    ['America/Caracas', '911'],
    ['America/Chicago', '911'],
  ])('sin el país del viaje, manda la hora del teléfono: %s marca el %s', async (hora, numero) => {
    preparar(undefined, nunca);
    const opciones = new Intl.DateTimeFormat().resolvedOptions();
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      ...opciones,
      timeZone: hora,
    });
    await tocar();
    expect(pasos).toEqual([`tel:${numero}`, 'aviso']);
  });

  it('el país del viaje manda sobre la hora del teléfono', async () => {
    preparar('PE', nunca);
    const opciones = new Intl.DateTimeFormat().resolvedOptions();
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      ...opciones,
      timeZone: 'America/Bogota',
    });
    await tocar();
    expect(pasos[0]).toBe('tel:105');
  });

  it.each([
    ['es', 'Seguridad', 'Llama al número de emergencias. Después avisamos a nuestro equipo.'],
    ['en', 'Safety', 'Calls emergency services. Then we alert our team.'],
  ] as const)('%s: debajo del botón se dice primero la llamada', async (idioma, boton, texto) => {
    preparar('VE', nunca);
    render(<ViajeCompartido codigo={CODIGO} idioma={idioma} />);
    await screen.findByRole('button', { name: boton });
    expect(screen.getByText(texto)).toBeTruthy();
  });

  it.each([
    [
      'es',
      'Seguridad',
      'No pudimos avisar a nuestro equipo. Si estás en peligro, llama al número de emergencias.',
      /Avisamos al equipo/,
    ],
    [
      'en',
      'Safety',
      'We couldn’t alert our team. If you’re in danger, call your emergency number.',
      /We alerted/,
    ],
  ] as const)(
    '%s: si el servidor no confirma el aviso se dice que no pudimos, y la llamada ya salió',
    async (idioma, boton, fallo, listo) => {
      // Un error del servidor cuenta igual que no tener red.
      preparar('VE', async () => new Response('{}', { status: 500 }));
      render(<ViajeCompartido codigo={CODIGO} idioma={idioma} />);
      fireEvent.click(await screen.findByRole('button', { name: boton }));
      expect(pasos[0]).toBe('tel:911');
      expect(await screen.findByText(fallo)).toBeTruthy();
      expect(screen.getByTestId('compartido-seguridad').textContent).not.toMatch(listo);
    },
  );

  it('si el servidor confirma, se dice que avisamos; mientras no contesta, ni una cosa ni la otra', async () => {
    let contestar: (r: Response) => void = () => undefined;
    preparar('VE', () => new Promise<Response>((ok) => (contestar = ok)));
    await tocar();
    const seccion = () => screen.getByTestId('compartido-seguridad').textContent;
    await act(async () => undefined);
    expect(seccion()).not.toMatch(/Avisamos al equipo|No pudimos avisar/);
    await act(async () => contestar(await llego()));
    await waitFor(() => expect(seccion()).toContain('Avisamos al equipo de Divoox'));
    expect(seccion()).not.toContain('No pudimos avisar');
  });

  it('sin red, la llamada se abre igual y no se dice que avisamos', async () => {
    preparar('CO', sinRed);
    await tocar();
    expect(pasos[0]).toBe('tel:123');
    await act(async () => undefined);
    expect(screen.getByTestId('compartido-seguridad').textContent).not.toContain('Avisamos al');
    expect(screen.queryByTestId('compartido-pregunta-panico')).toBeNull();
  });

  it('con el GPS colgado, la llamada y el aviso salen igual, sin esperarlo', async () => {
    preparar('PE', llego, () => undefined);
    await tocar();
    expect(pasos).toEqual(['tel:105', 'aviso']);
    expect(avisos[0]?.cuerpo).toEqual({ llamadaAbierta: true });
    expect(await screen.findByTestId('compartido-pregunta-panico')).toBeTruthy();
  });

  it('el aviso sobrevive a que el teléfono pase a la llamada (keepalive)', async () => {
    preparar('VE', llego);
    await tocar();
    expect(avisos[0]?.opciones).toMatchObject({ method: 'POST', keepalive: true });
  });

  it('la ubicación que llega después va a la misma alerta, con su edad: ni otro toque ni otra llamada', async () => {
    let entregar: PositionCallback = () => undefined;
    preparar('VE', llego, (ok) => {
      entregar = ok;
    });
    await tocar();
    await screen.findByTestId('compartido-pregunta-panico');
    await act(async () =>
      entregar({
        coords: { latitude: 8.6, longitude: -71.6 },
        timestamp: Date.now() - 7_000,
      } as GeolocationPosition),
    );
    await waitFor(() => expect(ubicaciones).toHaveLength(1));
    expect(ubicaciones[0]?.cuerpo).toMatchObject({ lat: 8.6, lng: -71.6, edadS: 7 });
    expect(ubicaciones[0]?.opciones.keepalive).toBe(true);
    // Un segundo POST a la emergencia contaría «tocó 2 veces».
    expect(avisos).toHaveLength(1);
    expect(pasos.filter((x) => x.startsWith('tel:'))).toEqual(['tel:911']);
  });

  it('si el primer aviso no llegó, se manda otra vez aunque el GPS siga colgado', async () => {
    let veces = 0;
    preparar(
      'VE',
      () => (++veces === 1 ? sinRed() : llego()),
      () => undefined,
    );
    const vista = render(<ViajeCompartido codigo={CODIGO} idioma="es" />);
    const boton = await screen.findByRole('button', { name: 'Seguridad' });
    vi.useFakeTimers();
    fireEvent.click(boton);
    await act(async () => vi.advanceTimersByTimeAsync(11_000));
    expect(avisos).toHaveLength(2);
    expect(screen.getByTestId('compartido-seguridad').textContent).toContain('Avisamos al equipo');
    vista.unmount();
  });
});
