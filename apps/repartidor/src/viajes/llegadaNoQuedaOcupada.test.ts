// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { Fragment, type ReactNode, createElement, isValidElement } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-PASO-GUARDADO-ANTES (T6, 23 dic 2026) — todos los países. La pantalla del viaje de verdad: con la
 * señal cortada, «Desliza al llegar» no puede quedar «ocupado». El envío es una promesa que nunca
 * responde. Vista en ROJO con la pantalla de antes: el deslizador no se soltaba nunca.
 */
const h = vi.hoisted(() => {
  const disco = new Map<string, string>();
  const deslizadores = new Map<
    string,
    { ocupado?: boolean; tono?: string; alConfirmar: () => unknown }
  >();
  const tomarLectura = (): Promise<null> => Promise.resolve(null);
  const ultima = (): Promise<unknown> => new Promise(() => undefined);
  return {
    disco,
    deslizadores,
    tomarLectura,
    ultima,
    pideRuta: [] as boolean[],
    espera: [] as Record<string, unknown>[],
    rodando: { si: false },
  };
});

/** Una pieza de mentira que pinta sus hijos y todo lo que le llega como pantalla. */
const pieza = (p: Record<string, unknown>) =>
  createElement(
    Fragment,
    null,
    ...Object.values(p)
      .flat(2)
      .filter((v): v is ReactNode => isValidElement(v) || typeof v === 'string'),
  );
const nada = () => null;

vi.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove: () => undefined }), currentState: 'active' },
  Platform: { OS: 'android' },
  Text: pieza,
  Image: nada,
  Linking: {},
  Pressable: (p: Record<string, unknown>) =>
    p.testID === 'viaje-acercar' || p.testID === 'viaje-alejar'
      ? createElement('button', { onClick: p.onPress as () => void }, p.testID)
      : pieza(p),
  View: pieza,
}));
vi.mock('expo-location', () => ({ getLastKnownPositionAsync: () => h.ultima() }));
vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({ SaveFormat: {}, manipulateAsync: nada }));
vi.mock('@tumbite/movil', () => ({
  almacenTelefono: {
    leer: (k: string) => Promise.resolve(h.disco.get(k) ?? null),
    guardar: (k: string, v: string) => Promise.resolve(void h.disco.set(k, v)),
    borrar: (k: string) => Promise.resolve(void h.disco.delete(k)),
  },
  Deslizador: (p: { testID: string; ocupado?: boolean; alConfirmar: () => unknown }) => {
    h.deslizadores.set(p.testID, p);
    return null;
  },
  confirmarConSistema: () => new Promise(() => undefined),
  Boton: nada,
  C: {},
  COLOR: {},
  DK: {},
  ChatPedido: nada,
  MontoEnMano: (p: {
    testID?: string;
    etiqueta?: string;
    monto?: { monto: number; local?: { monto: number } | null } | null;
  }) =>
    p.monto
      ? [
          p.etiqueta ?? p.testID,
          `US$${(p.monto.monto / 100).toFixed(2)}`,
          ...(p.monto.local ? [`Bs ${(p.monto.local.monto / 100).toFixed(2)}`] : []),
        ].join(' ')
      : null,
  AnchoDriver: pieza,
  BarraPasosDriver: nada,
  BotonDriver: nada,
  HojaDriver: pieza,
  Modal: nada,
  Icono: nada,
  TarjetaChatViaje: nada,
  EtiquetaServicioDriver: nada,
  TituloPasoDriver: nada,
  achicarFotoEvidencia: nada,
  fotoConCamara: nada,
  Text: pieza,
  AsiSeVeElLugar: nada,
  PreguntaPanico: nada,
}));
vi.mock('@tumbite/movil/src/LlamadaPorApp', () => ({ LlamadaPorApp: nada }));
vi.mock('@tumbite/movil/src/llamadaApp', () => ({ opcionesDeLlamada: () => [] }));
vi.mock('../piezas/AccionFija', () => ({
  AccionFija: pieza,
  AccionFijaEnLinea: pieza,
  ZonaAccionFija: pieza,
  useRegistroAccionFija: () => ({ activa: null, registrar: () => () => undefined }),
}));
vi.mock('./EntregarRecibo', () => ({ EntregarRecibo: nada }));

vi.mock('../comoLlegar', () => ({ comoLlegar: nada }));
vi.mock('../estadoRed', () => ({ useSinRed: () => false }));
vi.mock('./AvisoDestinoCambiado', () => ({ AvisoDestinoCambiado: nada }));
vi.mock('./AvisoRecogidaCambiada', () => ({ AvisoRecogidaCambiada: nada }));
vi.mock('../piezas/MapaViaje', () => ({
  MapaViaje: ({ ajusteZoom, siguiendo }: { ajusteZoom: number; siguiendo: boolean }) =>
    createElement('output', null, String(ajusteZoom) + '/' + String(siguiendo)),
}));
vi.mock('./PantallaViajeMapa', () => ({
  BotonHojaViaje: nada,
  BotonNavegarMapa: nada,
  BotonRedondoMapa: nada,
  HUECO_LOGO_MAPA: 0,
  HojaViaje: pieza,
  LetreroViaje: nada,
  PantallaCodigo: nada,
}));
vi.mock('../piezas/FotosPuerta', () => ({ TarjetaRecogida: nada }));
vi.mock('./useRutaMapa', () => ({
  useRutaMapa: (o: { yo: unknown }) => {
    h.pideRuta.push(o.yo != null);
    return { linea: null, pasos: [], segundosPorMetro: null };
  },
}));
vi.mock('./recordatorioInicio', () => ({ useRodandoSinIniciar: () => h.rodando.si }));
vi.mock('./ViajeSinIniciar', () => ({
  ViajeSinIniciar: (p: Record<string, unknown>) => {
    h.espera.push(p);
    return createElement('section', null, 'viaje-sin-iniciar');
  },
}));
vi.mock('../voz/BotonVozViaje', () => ({ BotonVozViaje: nada }));
vi.mock('../voz/vozDelViaje', () => ({ avisarVozDelPaso: nada }));

const LLAVE = 'divoox.driver.pasosSinSenal.v1';
const PUNTO = { lat: 25.76, lng: -80.19 };
const viaje = {
  id: 'op-1',
  servicio_id: 'moto',
  estado: 'asignado',
  origen: 'Entrada',
  destino: 'Avenida',
  origen_lat: PUNTO.lat,
  origen_lng: PUNTO.lng,
  destino_lat: 25.79,
  destino_lng: -80.13,
  llego_en: null,
  espera_gratis_s: 300,
  intentos_pin_quedan: 5,
  pin_requerido: 0,
  total: 800,
  moneda: 'USD',
  metodo_pago: 'efectivo',
  pasajero: 'Ana',
  paradas: [],
};
const enDisco = () => JSON.parse(h.disco.get(LLAVE) ?? '[]') as Record<string, unknown>[];

async function montar(
  extra: Record<string, unknown>,
  pedir: (...a: unknown[]) => Promise<unknown>,
) {
  const { ViajeActivo } = await import('./ViajeActivo');
  const alGuardar = vi.fn();
  const alCambiar = vi.fn();
  const alCierre = vi.fn();
  const r = render(
    createElement(ViajeActivo as never, {
      viaje: { ...viaje, ...extra },
      idioma: 'es',
      api: { pedir, subirFoto: nada },
      yo: PUNTO,
      alCambiar,
      alCierre,
      sinSenal: { pendientes: 0, tomarLectura: h.tomarLectura, alGuardar },
    }),
  );
  await act(() => vi.advanceTimersByTimeAsync(0));
  return { r, alGuardar, alCambiar, alCierre };
}
const deslizar = async (id: string) => {
  await act(async () => {
    void h.deslizadores.get(id)?.alConfirmar();
    await vi.advanceTimersByTimeAsync(100);
  });
};

describe('C-PASO-GUARDADO-ANTES: el deslizador nunca se queda «ocupado»', () => {
  // La primera carga de la pantalla tarda en una máquina ocupada: no cuenta en el tiempo de la prueba.
  beforeAll(async () => {
    vi.setConfig({ testTimeout: 20_000 });
    await import('./ViajeActivo');
  }, 60_000);
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
    h.disco.clear();
    h.deslizadores.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it.each(['es', 'en'])(
    'C-CIERRE-SIN-PROMESA · no aparece la oferta anterior al cerrar (%s)',
    async (idioma) => {
      const { ViajeActivo } = await import('./ViajeActivo');
      const v = {
        ...viaje,
        estado: 'en_curso',
        metodo_pago: 'saldo',
        saldo_divoox: 800,
        tarifa_servicio: 50,
        cobrar_en_mano: 0,
      };
      const pantalla = (respuesta: unknown) =>
        createElement(ViajeActivo as never, {
          viaje: v,
          idioma,
          api: { pedir: nada },
          alCambiar: nada,
          cierre: {
            viaje: v,
            final: 'terminado',
            respondido: respuesta !== null,
            respuesta,
            estrellas: 0,
          },
          sinSenal: { pendientes: 1, tomarLectura: h.tomarLectura, alGuardar: nada },
        });
      const r = render(pantalla(null));
      expect(r.container.textContent).toContain(
        idioma === 'es' ? 'Confirmando el viaje' : 'Confirming the trip',
      );
      for (const respuesta of [
        { sinSenal: true },
        { totalFinal: 0, cobrarEnMano: 0 },
        { totalFinal: 800, cobrarEnMano: 0, saldoDivoox: 800, saldoEnRevision: true },
      ]) {
        r.rerender(pantalla(respuesta));
        expect(r.container.textContent).not.toMatch(
          /Divoox te paga|lo paga Divoox|Divoox pays|\$8/,
        );
      }
      r.rerender(
        pantalla({
          totalFinal: 850,
          cobrarEnMano: 50,
          saldoDivoox: 800,
          saldoEnRevision: true,
          deudaAnterior: 100,
        }),
      );
      expect(r.container.textContent).not.toMatch(/La verás en Ganancias|see it in Earnings/);
      r.rerender(pantalla({ totalFinal: 850, cobrarEnMano: 850, deudaAnterior: 100 }));
      expect(r.container.textContent).toMatch(/La verás en Ganancias|see it in Earnings/);
      r.rerender(pantalla({ totalFinal: 800, cobrarEnMano: 0, saldoDivoox: 800 }));
      expect(r.container.textContent).toMatch(/Divoox te paga|Divoox pays/);
      expect(r.container.textContent).not.toMatch(/Cobras|You collect/);
      r.rerender(pantalla({ totalFinal: 850, cobrarEnMano: 50, saldoDivoox: 800 }));
      expect(r.container.textContent).not.toMatch(/Cobras|You collect/);
      r.rerender(pantalla({ totalFinal: 800, cobrarEnMano: 800, saldoDivoox: 0 }));
      expect(r.container.textContent).toMatch(/Cobras|You collect/);
    },
  );

  /** La pantalla del viaje con el cierre que se le dé. */
  async function pintarCierre(extra: Record<string, unknown>, cierre: unknown, idioma = 'es') {
    const { ViajeActivo } = await import('./ViajeActivo');
    const v = { ...viaje, estado: 'en_curso', ...extra };
    return render(
      createElement(ViajeActivo as never, {
        viaje: v,
        idioma,
        api: { pedir: nada },
        alCambiar: nada,
        cierre: cierre
          ? { viaje: v, final: 'terminado', respondido: true, respuesta: cierre, estrellas: 0 }
          : null,
        sinSenal: { pendientes: 1, tomarLectura: h.tomarLectura, alGuardar: nada },
      }),
    ).container.textContent;
  }
  describe('C-CIERRE-SIN-PROMESA · sin señal, el conductor sabe cuánto cobrar', () => {
    const SIN_SENAL = { sinSenal: true };
    it.each([
      ['es', 'Por confirmar', 'Cobra en efectivo US$8.00', 'Cobra este monto'],
      ['en', 'To be confirmed', 'Collect in cash US$8.00', 'Collect this amount'],
    ])('efectivo sin saldo ni regalo: el monto, por confirmar (%s)', async (idioma, ...dice) => {
      const texto = await pintarCierre({}, SIN_SENAL, idioma);
      for (const d of dice) expect(texto).toContain(d);
    });
    it('la app se reabrió sin señal y el cierre ya no está: el monto sigue a la vista', async () => {
      const texto = await pintarCierre({ estado: 'terminado' }, null);
      expect(texto).toContain('Cobra en efectivo US$8.00');
      expect(texto).toContain('Por confirmar');
    });
    it.each([
      ['saldo', { saldo_divoox: 250 }],
      ['regalo', { regalo_divoox: 250 }],
      ['invitación', { invitada_fundador: 250 }],
    ])(
      'con %s: solo la parte en mano, por confirmar, y qué hacer con el resto',
      async (_q, extra) => {
        const texto = await pintarCierre({ ...extra, cobrar_en_mano: 550 }, SIN_SENAL);
        expect(texto).toContain('Por confirmar');
        expect(texto).toContain('Cobra al pasajero US$5.50');
        expect(texto).toContain('Cobra solo esta parte');
        expect(texto).not.toMatch(/8\.00|Divoox te paga|2\.50/);
      },
    );
    it('el saldo cubre todo: no promete nada y dice que no cobre por ahora', async () => {
      const texto = await pintarCierre(
        { metodo_pago: 'saldo', saldo_divoox: 800, cobrar_en_mano: 0 },
        SIN_SENAL,
      );
      expect(texto).toContain('No cobres en mano por ahora');
      expect(texto).not.toMatch(/US\$|Divoox te paga/);
    });
    it('con saldo y sin saber la parte en mano, no enseña el total: pide buscar señal', async () => {
      const texto = await pintarCierre({ saldo_divoox: 250 }, SIN_SENAL);
      expect(texto).toContain('Busca señal antes de cobrar');
      expect(texto).not.toContain('US$');
    });
    it.each([
      ['efectivo', { metodo_pago: 'efectivo', efectivo_cobrado: true }, true],
      ['pago móvil', { metodo_pago: 'pago_movil', pago_movil_estado: 'recibido' }, false],
    ])(
      'en un viaje para otra persona ya cobrado en %s, no pide cobrar otra vez',
      async (_q, extra, cobrarEfectivo) => {
        const texto = await pintarCierre(
          { ...extra, paraOtro: { nombre: 'Luis', cobrarEfectivo } },
          SIN_SENAL,
        );
        expect(texto).toContain('Ya cobraste este viaje');
        expect(texto).not.toMatch(/US\$|Cobra este monto/);
      },
    );
    it('con tarjeta no hay nada que cobrar en mano', async () => {
      expect(await pintarCierre({ metodo_pago: 'tarjeta' }, SIN_SENAL)).not.toMatch(
        /US\$|Por confirmar/,
      );
    });
  });
  describe('C-BS-EN-MANO · el pago móvil dice los bolívares antes y después de cerrar', () => {
    const bs = (monto: number) => ({ moneda: 'VES', monto, tasa: 50, fecha: '2026-12-30' });
    const movil = { metodo_pago: 'pago_movil', cobrar_en_mano: 800 };
    it.each([
      [
        'servidor de ahora',
        { en_mano: { monto: 800, moneda: 'USD', local: bs(40000), sinTasa: false } },
      ],
      ['servidor anterior', { referencia: bs(40000) }],
    ])('durante el viaje, sin cierre: %s', async (_q, extra) => {
      const texto = await pintarCierre({ ...movil, ...extra }, null);
      expect(texto).toContain('viaje-pago-movil-monto US$8.00 Bs 400.00');
    });
    it('tras el cierre manda lo que contestó el servidor, no la promesa', async () => {
      const promesa = { monto: 800, moneda: 'USD', local: bs(40000), sinTasa: false };
      const texto = await pintarCierre(
        { ...movil, en_mano: promesa, referencia: bs(40000) },
        {
          totalFinal: 950,
          cobrarEnMano: 950,
          enMano: { monto: 950, moneda: 'USD', local: bs(47500), sinTasa: false },
        },
      );
      expect(texto).toMatch(/Bs\.?\s*475[.,]00/);
      expect(texto).not.toMatch(/400[.,]00|8[.,]00/);
      const sinBs = await pintarCierre(
        { ...movil, en_mano: promesa, referencia: bs(40000) },
        { totalFinal: 950, cobrarEnMano: 950 },
      );
      expect(sinBs).toContain('9.50');
      expect(sinBs).not.toMatch(/400[.,]00/);
    });
  });
  describe('C-CIERRE-REPETIDO-COMPLETO · el cierre se confirma por un reintento', () => {
    const mixto = { saldo_divoox: 250, cobrar_en_mano: 550 };
    const reintento = { ok: true, cobrarEnMano: 550, enMano: { monto: 550, moneda: 'USD' } };
    it('con lo que paga Divoox en la respuesta, se muestra como en el primer cierre', async () => {
      const texto = await pintarCierre(mixto, {
        ...reintento,
        pagoDivoox: { totalFinal: 800, saldoDivoox: 250, regaloDivoox: 0 },
      });
      expect(texto).toContain('US$5.50');
      expect(texto).toMatch(/Divoox te paga.*2[.,]50/);
    });
    it('si quedó en revisión, lo dice y no lo promete', async () => {
      const texto = await pintarCierre(mixto, {
        ...reintento,
        pagoDivoox: { totalFinal: 800, saldoDivoox: 250, regaloDivoox: 0, saldoEnRevision: true },
      });
      expect(texto).not.toMatch(/Divoox te paga/);
      expect(texto).toMatch(/revis/i);
    });
    it('un servidor que no lo dice: lo conocido, por confirmar, nunca como pago hecho', async () => {
      const texto = await pintarCierre(mixto, reintento);
      expect(texto).toMatch(/Parte de Divoox: .*2[.,]50 · por confirmar/);
      expect(texto).not.toMatch(/Divoox te paga/);
    });
  });

  it('ambos botones ajustan la cámara sin perder seguimiento y se restablece a los 10 s del último toque', async () => {
    const { r } = await montar({}, async () => ({}));
    const zoom = () => r.container.querySelector('output')?.textContent;
    expect(zoom()).toBe('0/true');
    act(() => r.getByText('viaje-acercar').click());
    expect(zoom()).toBe('0.75/true');
    await act(() => vi.advanceTimersByTimeAsync(8000));
    act(() => r.getByText('viaje-alejar').click());
    act(() => r.getByText('viaje-alejar').click());
    await act(() => vi.advanceTimersByTimeAsync(9999));
    expect(zoom()).toBe('-0.75/true');
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(zoom()).toBe('0/true');
  });

  it.each([
    ['viaje-llegue', {}, 'llegue', 'guardamos tu llegada'],
    ['viaje-terminar', { estado: 'en_curso' }, 'terminar', 'guardamos el final'],
    [
      'viaje-parada-llegue',
      {
        estado: 'en_curso',
        paradas: [{ orden: 1, ...PUNTO, direccion: 'P', estado: 'pendiente', esperaS: null }],
      },
      'paradas/1/llegue',
      'guardamos tu llegada a la parada',
    ],
  ])(
    '%s sin respuesta: guardado al deslizar y suelto a los 8 segundos',
    async (id, extra, paso, texto) => {
      const pedir = vi.fn(() => new Promise<never>(() => undefined));
      const p = await montar(extra, pedir);
      expect([...h.deslizadores.keys()]).toContain(id);
      await deslizar(id);
      expect(h.deslizadores.get(id)?.ocupado).toBe(true);
      // Ya está en el teléfono, con su clave y su hora: cerrar la app a la fuerza no lo pierde.
      expect(enDisco()).toMatchObject([{ paso, operacionId: 'op-1' }]);
      const clave = (
        pedir.mock.calls.at(0) as unknown as [
          string,
          string,
          unknown,
          { cabeceras: Record<string, string> },
        ]
      )[3].cabeceras['idempotency-key'];
      expect(enDisco().at(0)?.clave).toBe(clave);
      await act(() => vi.advanceTimersByTimeAsync(8_000));
      expect(h.deslizadores.get(id)?.ocupado).toBe(false);
      expect(p.alGuardar).toHaveBeenCalled();
      if (paso !== 'terminar') expect(p.r.container.textContent).toContain(texto);
      else
        expect(p.alCierre).toHaveBeenLastCalledWith(
          expect.objectContaining({ respuesta: { sinSenal: true } }),
        );
    },
  );

  it('C-INICIO-IMPOSIBLE-DE-OLVIDAR: en «Llegué» no hay mapa ni ruta y el botón va en negro; al iniciar, mapa y verde', async () => {
    h.pideRuta.length = 0;
    h.espera.length = 0;
    const espera = await montar(
      { estado: 'conductor_llego', llegada: { ...PUNTO, lejos: true, enPunto: false } },
      async () => ({}),
    );
    expect(espera.r.container.textContent).toContain('viaje-sin-iniciar');
    expect(espera.r.container.querySelector('output')).toBeNull();
    expect(h.pideRuta).not.toContain(true);
    expect(h.espera.at(-1)?.recogida).toEqual(PUNTO);
    expect(h.deslizadores.get('viaje-iniciar')?.tono).toBe('neutro');
    expect(h.deslizadores.has('viaje-terminar')).toBe(false);
    cleanup();

    // Iniciado (lo diga el servidor o el paso guardado sin señal): el mapa y el botón verde, sin red.
    const enCurso = await montar({ estado: 'en_curso' }, () => new Promise(() => undefined));
    expect(enCurso.r.container.querySelector('output')).not.toBeNull();
    expect(enCurso.r.container.textContent).not.toContain('viaje-sin-iniciar');
    expect(h.pideRuta.at(-1)).toBe(true);
    expect(h.deslizadores.get('viaje-terminar')?.tono).toBe('exito');
    cleanup();

    // Un envío conserva su pantalla: el mapa sigue y su azul de siempre.
    const envio = await montar(
      { estado: 'conductor_llego', servicio_id: 'envios' },
      async () => ({}),
    );
    expect(envio.r.container.querySelector('output')).not.toBeNull();
    expect(envio.r.container.textContent).not.toContain('viaje-sin-iniciar');
  });

  it('C-INICIO-IMPOSIBLE-DE-OLVIDAR: «Iniciar» sin señal queda guardado y se suelta (la pantalla sigue sola)', async () => {
    const p = await montar(
      { estado: 'conductor_llego' },
      () => new Promise<never>(() => undefined),
    );
    await deslizar('viaje-iniciar');
    expect(enDisco()).toMatchObject([{ paso: 'iniciar', cuerpo: { conPasajero: false } }]);
    await act(() => vi.advanceTimersByTimeAsync(8_000));
    expect(h.deslizadores.get('viaje-iniciar')?.ocupado).toBe(false);
    expect(p.alGuardar).toHaveBeenCalled();
  });

  it('un viaje para otra persona se inicia sin código; uno que ya lo llevaba lo sigue pidiendo', async () => {
    const paraOtro = { nombre: 'Rosa', pagado: true, cobrarEfectivo: false };
    await montar(
      { estado: 'conductor_llego', paraOtro, abordaje_confirmado: true, metodo_pago: 'tarjeta' },
      async () => ({}),
    );
    expect(h.deslizadores.has('viaje-iniciar')).toBe(true);
    cleanup();
    h.deslizadores.clear();
    await montar(
      { estado: 'conductor_llego', paraOtro, pin_requerido: 1, metodo_pago: 'tarjeta' },
      async () => ({}),
    );
    expect(h.deslizadores.has('viaje-iniciar')).toBe(false);
  });

  it('el servidor contesta tarde: el paso sale de la fila y el viaje se vuelve a leer', async () => {
    let contestar: (v: unknown) => void = () => undefined;
    const p = await montar({}, () => new Promise((ok) => (contestar = ok)));
    await deslizar('viaje-llegue');
    await act(() => vi.advanceTimersByTimeAsync(8_000));
    expect(enDisco()).toHaveLength(1);
    await act(async () => {
      contestar({ ok: true });
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(enDisco()).toEqual([]);
    expect(p.alGuardar).toHaveBeenLastCalledWith([]);
    expect(p.alCambiar).toHaveBeenCalled();
  });

  it('el teléfono tampoco contesta al guardar: a los 8 segundos se suelta igual y el paso queda en la fila', async () => {
    const movil = (await import('@tumbite/movil')) as unknown as {
      almacenTelefono: { guardar: () => Promise<void> };
    };
    const original = movil.almacenTelefono.guardar;
    movil.almacenTelefono.guardar = () => new Promise(() => undefined);
    try {
      await montar({}, () => new Promise<never>(() => undefined));
      await deslizar('viaje-llegue');
      await act(() => vi.advanceTimersByTimeAsync(7_950));
      expect(h.deslizadores.get('viaje-llegue')?.ocupado).toBe(false);
      const { leerFila } = await import('./pasosSinSenal');
      expect(await leerFila()).toMatchObject([{ paso: 'llegue' }]);
    } finally {
      movil.almacenTelefono.guardar = original;
    }
  });

  it('la lectura del inicio nunca contesta: el paso se guarda y se manda igual', async () => {
    const original = h.tomarLectura;
    h.tomarLectura = () => new Promise(() => undefined);
    try {
      const pedir = vi.fn(() => new Promise<never>(() => undefined));
      await montar({}, pedir);
      await deslizar('viaje-llegue');
      await act(() => vi.advanceTimersByTimeAsync(1_000));
      expect(enDisco()).toMatchObject([{ paso: 'llegue' }]);
      expect(pedir).toHaveBeenCalled();
      await act(() => vi.advanceTimersByTimeAsync(8_000));
      expect(h.deslizadores.get('viaje-llegue')?.ocupado).toBe(false);
    } finally {
      h.tomarLectura = original;
    }
  });

  it('«Terminar» lejos del destino y la app se cierra antes de la pregunta: no se da por terminado', async () => {
    const original = h.ultima;
    h.ultima = () =>
      Promise.resolve({
        coords: { latitude: 25.7, longitude: -80.3, accuracy: 10 },
        timestamp: Date.now(),
      });
    try {
      await montar({ estado: 'en_curso' }, () => new Promise<never>(() => undefined));
      await deslizar('viaje-terminar');
      await act(() => vi.advanceTimersByTimeAsync(2_000));
      expect(enDisco()).toMatchObject([{ paso: 'terminar', sinRevisar: true }]);
      // La app se cierra a la fuerza y se vuelve a abrir.
      vi.resetModules();
      const { leerFila } = await import('./pasosSinSenal');
      expect(await leerFila()).toEqual([]);
    } finally {
      h.ultima = original;
    }
  });

  it('«Terminar» en el destino y la app se cierra: sí queda, con su lectura', async () => {
    const original = h.ultima;
    h.ultima = () =>
      Promise.resolve({
        coords: { latitude: 25.79, longitude: -80.13, accuracy: 10 },
        timestamp: Date.now(),
      });
    try {
      await montar({ estado: 'en_curso' }, () => new Promise<never>(() => undefined));
      await deslizar('viaje-terminar');
      await act(() => vi.advanceTimersByTimeAsync(2_000));
      vi.resetModules();
      const { leerFila } = await import('./pasosSinSenal');
      expect(await leerFila()).toMatchObject([{ paso: 'terminar', lectura: { lat: 25.79 } }]);
    } finally {
      h.ultima = original;
    }
  });

  it('el servidor rechaza tarde un paso y ya se deslizó otro: igual se dice', async () => {
    const { ErrorApi } = await import('@tumbite/compartido');
    let rechazar: (x: unknown) => void = () => undefined;
    const pedir = vi.fn(() => new Promise<never>((_, mal) => (rechazar = mal)));
    const p = await montar({}, pedir);
    await deslizar('viaje-llegue');
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    const primero = rechazar;
    await deslizar('viaje-llegue');
    await act(async () => {
      primero(new ErrorApi('Ese viaje ya no es tuyo.', 409));
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(p.r.container.textContent).toContain('Ese viaje ya no es tuyo.');
  });

  it.each([
    ['el conductor cambió de vista con el mismo viaje', 'op-1', null],
    ['el conductor ya lleva otro viaje', 'op-2', 'op-2'],
  ])(
    'rechazo tardío y %s: se dice, y solo se suelta el cierre de ESE viaje',
    async (_, id, otro) => {
      const { ErrorApi } = await import('@tumbite/compartido');
      const pasos = await import('./pasosSinSenal');
      const dicho = vi.fn();
      pasos.oirDevueltos((l) => l.forEach((d) => dicho(pasos.avisoDevuelto(d))));
      let rechazar: (x: unknown) => void = () => undefined;
      const p = await montar(
        { estado: 'en_curso' },
        () => new Promise<never>((_ok, mal) => (rechazar = mal)),
      );
      await deslizar('viaje-terminar');
      await act(() => vi.advanceTimersByTimeAsync(8_000));
      p.r.unmount();
      if (otro) pasos.fijarViajeEnPantalla(otro, 'es');
      p.alCierre.mockClear();
      await act(async () => {
        rechazar(new ErrorApi('El pasajero sigue a bordo.', 409));
        await vi.advanceTimersByTimeAsync(10);
      });
      // El cierre que esté puesto en el inicio: el de este viaje se suelta, el de otro se queda.
      const cierre = { viaje: { id } };
      const queda = p.alCierre.mock.calls.reduce<unknown>(
        (c, [x]) => (typeof x === 'function' ? (x as (c: unknown) => unknown)(c) : x),
        cierre,
      );
      expect(queda).toBe(otro ? cierre : null);
      expect(dicho).toHaveBeenCalledWith(
        expect.objectContaining({
          operacionId: 'op-1',
          mensaje: expect.stringMatching(
            otro ? /viaje anterior[\s\S]*sigue a bordo/ : /^El pasajero sigue a bordo\.$/,
          ),
        }),
      );
      expect(enDisco()).toEqual([]);
      expect(p.alCambiar).toHaveBeenCalled();
    },
  );

  it('C-RECHAZO-NO-SE-PIERDE: un rechazo rápido con la pantalla ya cerrada también se dice', async () => {
    const { ErrorApi } = await import('@tumbite/compartido');
    const pasos = await import('./pasosSinSenal');
    let rechazar: (x: unknown) => void = () => undefined;
    const p = await montar(
      { estado: 'en_curso' },
      () => new Promise<never>((_ok, mal) => (rechazar = mal)),
    );
    await deslizar('viaje-terminar');
    p.r.unmount();
    p.alCierre.mockClear();
    await act(async () => {
      rechazar(new ErrorApi('El pasajero sigue a bordo.', 409));
      await vi.advanceTimersByTimeAsync(10);
    });
    expect((await pasos.leerDevueltos()).map((d) => d.mensaje)).toEqual([
      'El pasajero sigue a bordo.',
    ]);
    // Suelta solo el cierre de ESTE viaje: el de otro se queda.
    const [suelta] = p.alCierre.mock.calls[0] as [(c: unknown) => unknown];
    expect(suelta({ viaje: { id: 'op-1' } })).toBeNull();
    expect(suelta({ viaje: { id: 'op-2' } })).toEqual({ viaje: { id: 'op-2' } });
  });

  it('el servidor contesta «ocupado» a un paso: se dice, y ese paso no tranca a los que siguen', async () => {
    const { ErrorApi } = await import('@tumbite/compartido');
    const original = h.ultima;
    // Lejos de la parada: la pantalla lo deja sin revisar.
    h.ultima = () =>
      Promise.resolve({
        coords: { latitude: 25.7, longitude: -80.3, accuracy: 10 },
        timestamp: Date.now(),
      });
    try {
      const pedir = vi.fn<(...a: unknown[]) => Promise<unknown>>(async () => ({ ok: true }));
      pedir.mockImplementationOnce(() =>
        Promise.reject(new ErrorApi('Hay mucho movimiento.', 503)),
      );
      const p = await montar(
        {
          estado: 'en_curso',
          paradas: [{ orden: 1, ...PUNTO, direccion: 'P', estado: 'pendiente', esperaS: null }],
        },
        pedir,
      );
      await deslizar('viaje-parada-llegue');
      expect(p.r.container.textContent).toContain('Hay mucho movimiento.');
      const { leerFila } = await import('./pasosSinSenal');
      expect(await leerFila()).toEqual([]);
      // El paso siguiente sale directo, no se queda esperando detrás del que falló.
      await deslizar('viaje-parada-llegue');
      expect(pedir).toHaveBeenCalledTimes(2);
      expect(await leerFila()).toEqual([]);
    } finally {
      h.ultima = original;
    }
  });

  it('una pregunta del sistema sin contestar no deja el deslizador ocupado', async () => {
    const { ErrorApi } = await import('@tumbite/compartido');
    const lejos = new ErrorApi('¿Ya tienes al pasajero?', 409, undefined, {
      codigo: 'CONFIRMAR_LEJOS',
    } as never);
    await montar({ estado: 'conductor_llego' }, () => Promise.reject(lejos));
    const id = [...h.deslizadores.keys()].find((k) => /iniciar|empezar/.test(k)) ?? '';
    expect(id, [...h.deslizadores.keys()].join()).not.toBe('');
    await deslizar(id);
    expect(h.deslizadores.get(id)?.ocupado).toBe(false);
  });
});
