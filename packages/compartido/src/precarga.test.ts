import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearApi, esperaBaseOcupada } from './api';
import {
  ESCALONAR_CORTO,
  ESCALONAR_LARGO,
  MS_PRECARGA,
  RUTAS_ARRANQUE_DESPUES,
  RUTAS_ARRANQUE_PRONTO,
  leerEscalonar,
  RUTA_ARRANQUE,
  consultaArranque,
  crearPrecarga,
  desdeGananciasInicio,
  rutasArranqueDriver,
} from './precarga';

/** C-BASE-CARGA (18 dic 2026): Driver pide su arranque en una petición y lo reparte a sus pantallas. */
describe('C-BASE-CARGA · la precarga del arranque de Driver', () => {
  it('guarda solo lo que salió bien, sirve UNA vez a la primera pantalla y vence a los diez segundos', () => {
    let ahora = 1_000;
    const p = crearPrecarga(() => ahora);
    expect(
      p.guardar({
        rutas: {
          '/datos/billetera': { estado: 200, datos: { saldo: 5 } },
          '/datos/repartidor/estado': { estado: 200, datos: { conectado: true } },
          '/datos/repartidor/avisos': { estado: 503, datos: { codigo: 'base_ocupada' } },
        },
      }),
    ).toBe(2);
    expect(p.tomar('/datos/repartidor/avisos')).toBeUndefined();
    expect(p.tomar('/datos/billetera')).toEqual({ datos: { saldo: 5 } });
    // La segunda vez va al servidor: nunca una copia de hace unos segundos.
    expect(p.tomar('/datos/billetera')).toBeUndefined();
    ahora += MS_PRECARGA;
    expect(p.tomar('/datos/repartidor/estado')).toBeUndefined();
    expect(p.cuantas).toBe(0);
    expect(p.guardar(null)).toBe(0);
    expect(p.guardar({ rutas: 'x' })).toBe(0);
  });

  it('la lista de Driver: veintiséis rutas, con su aviso y sus fechas, en una sola consulta', () => {
    const rutas = rutasArranqueDriver({ avisoIa: 3, desde: '2026-12-01' });
    expect(rutas).toHaveLength(26);
    expect(rutas).toContain('/datos/conductor/verificacion?opcionales=1&aviso=3');
    expect(rutas).toContain('/datos/repartidor/ganancias?desde=2026-12-01');
    const q = consultaArranque(rutas);
    expect(q.startsWith(`${RUTA_ARRANQUE}?r=`)).toBe(true);
    expect(new URL(q, 'https://x.test').searchParams.getAll('r')).toEqual(rutas);
  });

  it('las ganancias de Inicio: desde antes del lunes y del día 1, con un día de margen', () => {
    // Jueves 17 y miércoles 2 de diciembre de 2026: el día 1 llega antes que el lunes. El margen (un día
    // menos, en UTC) cae el 29 o el 30 de noviembre según la zona horaria de la computadora.
    for (const dia of [17, 2]) {
      const desde = desdeGananciasInicio(new Date(2026, 11, dia, 12));
      expect(desde >= '2026-11-29' && desde <= '2026-11-30', desde).toBe(true);
    }
    // Lunes 25 de enero de 2027: el lunes es el mismo día y el día 1 llega antes.
    expect(desdeGananciasInicio(new Date(2027, 0, 25, 12)) <= '2026-12-31').toBe(true);
  });

  it('la app sirve de la precarga sin ir al servidor; un envío la borra y un 404 no rompe nada', async () => {
    const pedidos: string[] = [];
    const respuestas = new Map<string, unknown>([
      [RUTA_ARRANQUE, { rutas: { '/datos/billetera': { estado: 200, datos: { saldo: 7 } } } }],
    ]);
    const api = crearApi({
      base: '',
      fetch: async (u, init) => {
        const ruta = String(u).split('?')[0] ?? '';
        pedidos.push(`${String(init?.method)} ${ruta}`);
        const cuerpo = respuestas.get(ruta) ?? { saldo: 1 };
        return new Response(JSON.stringify(cuerpo), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    });
    expect(await api.precargar(['/datos/billetera'])).toBe(1);
    expect(await api.pedir('GET', '/datos/billetera')).toEqual({ saldo: 7 });
    expect(pedidos).toEqual([`GET ${RUTA_ARRANQUE}`]);
    await api.pedir('POST', '/datos/repartidor/estado', { conectado: true });
    expect(await api.pedir('GET', '/datos/billetera')).toEqual({ saldo: 1 });
    expect(pedidos.filter((p) => p === 'GET /datos/billetera')).toHaveLength(1);

    const vieja = crearApi({
      base: '',
      fetch: async () => new Response('{"error":"No existe."}', { status: 404 }),
    });
    expect(await vieja.precargar(['/datos/billetera'])).toBe(0);
  });

  afterEach(() => vi.useRealTimers());

  it('mientras el arranque viaja, la pantalla que pide una de sus rutas lo espera (no la pide otra vez)', async () => {
    const pedidos: string[] = [];
    let soltar!: () => void;
    const listo = new Promise<void>((r) => (soltar = r));
    const api = crearApi({
      base: '',
      fetch: async (u) => {
        const ruta = String(u).split('?')[0] ?? '';
        pedidos.push(ruta);
        if (ruta === RUTA_ARRANQUE) await listo;
        const cuerpo =
          ruta === RUTA_ARRANQUE
            ? { rutas: { '/datos/billetera': { estado: 200, datos: { saldo: 3 } } } }
            : { saldo: 1 };
        return new Response(JSON.stringify(cuerpo), { status: 200 });
      },
    });
    const arranque = api.precargar(['/datos/billetera']);
    const pantalla = api.pedir('GET', '/datos/billetera');
    await Promise.resolve();
    soltar();
    expect(await pantalla).toEqual({ saldo: 3 });
    expect(await arranque).toBe(1);
    expect(pedidos).toEqual([RUTA_ARRANQUE]);
  });

  it('con la base ocupada, TODO el teléfono espera la pausa antes de volver a leer', async () => {
    vi.useFakeTimers();
    const pedidos: { ruta: string; en: number }[] = [];
    let primera = true;
    const api = crearApi({
      base: '',
      fetch: async (u) => {
        const ruta = String(u);
        pedidos.push({ ruta, en: Date.now() });
        if (primera) {
          primera = false;
          return new Response(JSON.stringify({ codigo: 'base_ocupada', error: 'ocupada' }), {
            status: 503,
          });
        }
        return new Response('{}', { status: 200 });
      },
    });
    const inicio = Date.now();
    const a = api.pedir('GET', '/datos/billetera');
    await vi.advanceTimersByTimeAsync(10);
    const b = api.pedir('GET', '/datos/repartidor/estado');
    await vi.advanceTimersByTimeAsync(10);
    // La segunda lectura no salió: espera la misma pausa que la que chocó.
    expect(pedidos.map((p) => p.ruta)).toEqual(['/datos/billetera']);
    await vi.advanceTimersByTimeAsync(6000);
    await Promise.all([a, b]);
    const estado = pedidos.find((p) => p.ruta === '/datos/repartidor/estado');
    expect(estado && estado.en - inicio).toBeGreaterThanOrEqual(1000);
  });

  it('lo que la base no alcanzó dentro del arranque se repite en UN arranque, no ruta por ruta', async () => {
    vi.useFakeTimers();
    const pedidos: string[] = [];
    let vez = 0;
    const api = crearApi({
      base: '',
      fetch: async (u) => {
        const url = new URL(String(u), 'https://x.test');
        pedidos.push(`${url.pathname} ${url.searchParams.getAll('r').join(',')}`);
        vez++;
        const billetera =
          vez === 1
            ? { estado: 503, datos: { codigo: 'base_ocupada', error: 'ocupada' } }
            : { estado: 200, datos: { saldo: 9 } };
        const rutas =
          vez === 1
            ? {
                '/datos/billetera': billetera,
                '/datos/repartidor/estado': { estado: 200, datos: {} },
              }
            : { '/datos/billetera': billetera };
        return new Response(JSON.stringify({ rutas }), { status: 200 });
      },
    });
    const arranque = api.precargar(['/datos/billetera', '/datos/repartidor/estado']);
    const pantalla = api.pedir('GET', '/datos/billetera');
    await vi.advanceTimersByTimeAsync(6000);
    expect(await arranque).toBe(2);
    expect(await pantalla).toEqual({ saldo: 9 });
    expect(pedidos).toEqual([
      `${RUTA_ARRANQUE} /datos/billetera,/datos/repartidor/estado`,
      `${RUTA_ARRANQUE} /datos/billetera`,
    ]);
  });

  it('si la base sigue ocupada, el teléfono espera cada vez el doble y repite solo el arranque: cuatro intentos y se corta', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0); // escalones 2, 4, 8 s: la mitad con este azar
    const pedidos: { ruta: string; en: number }[] = [];
    const inicio = Date.now();
    const api = crearApi({
      base: '',
      fetch: async (u) => {
        pedidos.push({
          ruta: new URL(String(u), 'https://x.test').pathname,
          en: Date.now() - inicio,
        });
        return new Response(JSON.stringify({ codigo: 'base_ocupada', error: 'ocupada' }), {
          status: 503,
        });
      },
    });
    const arranque = api.precargar(['/datos/billetera']);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(await arranque).toBe(0);
    // Solo arranques (cada uno con su repetición), nunca la ruta suelta; y cada vez más espaciados.
    expect(new Set(pedidos.map((p) => p.ruta))).toEqual(new Set([RUTA_ARRANQUE]));
    expect(pedidos).toHaveLength(4);
    const huecos = pedidos.slice(1).map((p, k) => p.en - (pedidos[k]?.en ?? 0));
    expect(huecos[0]).toBeGreaterThanOrEqual(1000);
    expect(huecos[1]).toBeGreaterThanOrEqual(2000);
    expect(huecos[2]).toBeGreaterThanOrEqual(4000);
    vi.restoreAllMocks();
  });

  it('con la base ocupada, las pantallas que piden rutas del arranque van juntas en UNA petición', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const pedidos: string[] = [];
    let ocupada = true;
    const api = crearApi({
      base: '',
      fetch: async (u) => {
        const url = new URL(String(u), 'https://x.test');
        pedidos.push(url.pathname);
        if (ocupada)
          return new Response(JSON.stringify({ codigo: 'base_ocupada', error: 'ocupada' }), {
            status: 503,
          });
        const rutas = Object.fromEntries(
          url.searchParams.getAll('r').map((r) => [r, { estado: 200, datos: { ruta: r } }]),
        );
        return new Response(JSON.stringify({ rutas }), { status: 200 });
      },
    });
    const arranque = api.precargar([
      '/datos/billetera',
      '/datos/repartidor/estado',
      '/datos/repartidor/avisos',
    ]);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(await arranque).toBe(0);
    pedidos.length = 0;
    ocupada = false;
    // Tres pantallas a la vez, con la base todavía «ocupada» para este teléfono: un solo pedido.
    const tres = Promise.all([
      api.pedir('GET', '/datos/billetera'),
      api.pedir('GET', '/datos/repartidor/estado'),
      api.pedir('GET', '/datos/repartidor/avisos'),
    ]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await tres).toEqual([
      { ruta: '/datos/billetera' },
      { ruta: '/datos/repartidor/estado' },
      { ruta: '/datos/repartidor/avisos' },
    ]);
    expect(pedidos).toEqual([RUTA_ARRANQUE]);
    // Con la base ya bien, cada pantalla vuelve a pedir lo suyo, como siempre.
    await api.pedir('GET', '/datos/billetera');
    expect(pedidos).toEqual([RUTA_ARRANQUE, '/datos/billetera']);
    vi.restoreAllMocks();
  });

  it('las tarjetas que se montan dos veces reciben la precarga dos veces; lo demás, una', () => {
    const p = crearPrecarga(() => 0);
    p.guardar({
      rutas: {
        '/datos/conductor/fundador': { estado: 200, datos: { fundador: null } },
        '/datos/conductor/operaciones/actual': { estado: 200, datos: { operacion: null } },
      },
    });
    expect(p.tomar('/datos/conductor/fundador')).toEqual({ datos: { fundador: null } });
    expect(p.tomar('/datos/conductor/fundador')).toEqual({ datos: { fundador: null } });
    expect(p.tomar('/datos/conductor/fundador')).toBeUndefined();
    expect(p.tomar('/datos/conductor/operaciones/actual')).toEqual({ datos: { operacion: null } });
    expect(p.tomar('/datos/conductor/operaciones/actual')).toBeUndefined();
  });

  it('C-ESCUDO-BASE · los escalones son 2, 4, 8 y 16 s al azar, y el Retry-After del servidor manda', async () => {
    expect([1, 2, 3, 4, 9].map((v) => esperaBaseOcupada(v, 0))).toEqual([
      1000, 2000, 4000, 8000, 8000,
    ]);
    expect([1, 2, 3, 4].map((v) => esperaBaseOcupada(v, 0.999))).toEqual([1999, 3998, 7996, 15992]);
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const pedidos: { ruta: string; en: number }[] = [];
    let vez = 0;
    const inicio = Date.now();
    const api = crearApi({
      base: '',
      fetch: async (u) => {
        pedidos.push({ ruta: String(u), en: Date.now() - inicio });
        if (vez++ === 0)
          return new Response(JSON.stringify({ codigo: 'base_ocupada', error: 'ocupada' }), {
            status: 503,
            headers: { 'retry-after': '6' },
          });
        return new Response('{}', { status: 200 });
      },
    });
    const a = api.pedir('GET', '/datos/billetera');
    await vi.advanceTimersByTimeAsync(20_000);
    await a;
    // El escalón daba 1 s; el servidor pidió 6: se esperaron 6.
    expect(pedidos[1]?.en).toBeGreaterThanOrEqual(6000);
    vi.restoreAllMocks();
  });

  it('C-ESCUDO-BASE · lo que el servidor manda a esperar (lo secundario) no sale hasta entonces, y lo demás sigue', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const pedidos: string[] = [];
    const api = crearApi({
      base: '',
      fetch: async (u) => {
        const ruta = String(u);
        pedidos.push(ruta);
        if (ruta === '/datos/repartidor/clientes' && pedidos.length === 1)
          return new Response(
            JSON.stringify({ codigo: 'base_ocupada', error: 'ocupada', escudo: true }),
            { status: 503, headers: { 'retry-after': '20' } },
          );
        return new Response('{"ok":true}', { status: 200 });
      },
    });
    await expect(api.pedir('GET', '/datos/repartidor/clientes')).rejects.toMatchObject({
      estado: 503,
    });
    // No se repitió sola: el servidor pidió 20 s.
    expect(pedidos).toEqual(['/datos/repartidor/clientes']);
    // Antes de los 20 s, la tarjeta vuelve a preguntar: no sale nada.
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(api.pedir('GET', '/datos/repartidor/clientes')).rejects.toMatchObject({
      estado: 503,
      datos: { codigo: 'base_ocupada' },
    });
    expect(pedidos).toEqual(['/datos/repartidor/clientes']);
    // Lo vivo (el estado) sigue saliendo tras la pausa corta del teléfono.
    const estado = api.pedir('GET', '/datos/repartidor/estado');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await estado).toEqual({ ok: true });
    // Pasados los 20 s, vuelve a pedirse.
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await api.pedir('GET', '/datos/repartidor/clientes')).toEqual({ ok: true });
    vi.restoreAllMocks();
  });

  it('C-ESCUDO-BASE · con el escalón corto (sitio de pruebas) lo secundario va de 2 a 5 s después', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const pedidos: { rutas: string[]; en: number }[] = [];
    const inicio = Date.now();
    const api = crearApi({
      base: '',
      fetch: async (u) => {
        const url = new URL(String(u), 'https://x.test');
        const rutas = url.searchParams.getAll('r');
        pedidos.push({ rutas, en: Date.now() - inicio });
        return new Response(
          JSON.stringify({
            rutas: Object.fromEntries(rutas.map((r) => [r, { estado: 200, datos: { r } }])),
            escalonar: ESCALONAR_CORTO,
          }),
          { status: 200 },
        );
      },
    });
    const arranque = api.precargar(['/datos/billetera', '/datos/repartidor/clientes']);
    // La tarjeta secundaria se monta enseguida: espera su arranque, no sale sola.
    const tarjeta = api.pedir('GET', '/datos/repartidor/clientes');
    expect(await arranque).toBe(1);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(await tarjeta).toEqual({ r: '/datos/repartidor/clientes' });
    expect(pedidos.map((p) => p.rutas)).toEqual([
      ['/datos/billetera'],
      ['/datos/repartidor/clientes'],
    ]);
    expect(pedidos[1]?.en).toBeGreaterThanOrEqual(2000);
    expect(pedidos[1]?.en).toBeLessThanOrEqual(5000);
    for (const r of RUTAS_ARRANQUE_DESPUES)
      expect(rutasArranqueDriver({ avisoIa: 1 }).map((x) => x.split('?')[0])).toContain(r);
    vi.restoreAllMocks();
  });

  /** Un servidor de mentira que contesta cada arranque y anota cuándo llegó. */
  function servidorDeArranque(escalonar?: unknown) {
    const pedidos: { rutas: string[]; en: number }[] = [];
    const inicio = Date.now();
    const api = crearApi({
      base: '',
      fetch: async (u) => {
        const url = new URL(String(u), 'https://x.test');
        const rutas = url.searchParams.getAll('r');
        pedidos.push({ rutas: rutas.length ? rutas : [url.pathname], en: Date.now() - inicio });
        return new Response(
          JSON.stringify(
            rutas.length
              ? {
                  rutas: Object.fromEntries(rutas.map((r) => [r, { estado: 200, datos: { r } }])),
                  ...(escalonar ? { escalonar } : {}),
                }
              : { suelta: url.pathname },
          ),
          { status: 200 },
        );
      },
    });
    return { api, pedidos };
  }
  const ARRANQUE_DE_PRUEBA = [
    '/datos/billetera',
    '/datos/repartidor/avisos',
    '/datos/repartidor/clientes',
    '/datos/cuentas/yo/regalo',
  ];

  it('C-OLA-EN-FRIO · en producción: lo esencial ya, la campana de 3 a 10 s y las tarjetas de 20 a 90 s', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    // Sin «escalonar» (un servidor de antes) vale el de producción.
    const { api, pedidos } = servidorDeArranque();
    const arranque = api.precargar(ARRANQUE_DE_PRUEBA);
    // Las tarjetas y la campana se montan enseguida: esperan su escalón, no salen solas.
    const campana = api.pedir('GET', '/datos/repartidor/avisos');
    const regalo = api.pedir('GET', '/datos/cuentas/yo/regalo');
    expect(await arranque).toBe(1);
    await vi.advanceTimersByTimeAsync(100_000);
    expect(await campana).toEqual({ r: '/datos/repartidor/avisos' });
    expect(await regalo).toEqual({ r: '/datos/cuentas/yo/regalo' });
    expect(pedidos.map((p) => p.rutas)).toEqual([
      ['/datos/billetera'],
      ['/datos/repartidor/avisos'],
      ['/datos/repartidor/clientes', '/datos/cuentas/yo/regalo'],
    ]);
    expect(pedidos[1]?.en).toBeGreaterThanOrEqual(3_000);
    expect(pedidos[1]?.en).toBeLessThanOrEqual(10_000);
    expect(pedidos[2]?.en).toBeGreaterThanOrEqual(20_000);
    expect(pedidos[2]?.en).toBeLessThanOrEqual(90_000);
    vi.restoreAllMocks();
  });

  it('C-OLA-EN-FRIO · con el escalón corto, la campana sale justo después de lo esencial', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { api, pedidos } = servidorDeArranque(ESCALONAR_CORTO);
    expect(await api.precargar(ARRANQUE_DE_PRUEBA)).toBe(1);
    await vi.advanceTimersByTimeAsync(10);
    expect(pedidos.map((p) => p.rutas)).toEqual([
      ['/datos/billetera'],
      ['/datos/repartidor/avisos'],
    ]);
    expect(pedidos[1]?.en).toBeLessThan(1_000);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(pedidos).toHaveLength(3);
    vi.restoreAllMocks();
  });

  it('C-OLA-EN-FRIO · una pantalla que el conductor abre después no espera los 90 s: adelanta su escalón', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const { api, pedidos } = servidorDeArranque();
    expect(await api.precargar(ARRANQUE_DE_PRUEBA)).toBe(1);
    // Lo esencial llegó; el conductor abre «Invita clientes» a los 5 s.
    await vi.advanceTimersByTimeAsync(5_000);
    const t0 = Date.now();
    const clientes = await api.pedir('GET', '/datos/repartidor/clientes');
    expect(clientes).toEqual({ r: '/datos/repartidor/clientes' });
    expect(Date.now() - t0).toBeLessThan(1_000);
    // Salió su escalón entero (con el regalo), en UN arranque.
    expect(pedidos.at(-1)?.rutas).toEqual([
      '/datos/repartidor/clientes',
      '/datos/cuentas/yo/regalo',
    ]);
    const cuantos = pedidos.length;
    await vi.advanceTimersByTimeAsync(100_000);
    expect(pedidos.filter((p) => p.rutas.includes('/datos/repartidor/clientes'))).toHaveLength(1);
    // Después solo salió la campana, en su propio escalón.
    expect(pedidos.slice(cuantos).map((p) => p.rutas)).toEqual([['/datos/repartidor/avisos']]);
    vi.restoreAllMocks();
  });

  it('C-OLA-EN-FRIO · si entra otra cuenta, el escalón pendiente de la anterior no sale', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { api, pedidos } = servidorDeArranque();
    await api.precargar(ARRANQUE_DE_PRUEBA);
    await api.precargar(['/datos/billetera']);
    await vi.advanceTimersByTimeAsync(100_000);
    expect(pedidos.map((p) => p.rutas)).toEqual([['/datos/billetera'], ['/datos/billetera']]);
    vi.restoreAllMocks();
  });

  it('C-OLA-EN-FRIO · lo que dice el servidor se revisa: nada negativo, nada de más de dos minutos', () => {
    expect(leerEscalonar(ESCALONAR_LARGO)).toEqual(ESCALONAR_LARGO);
    expect(leerEscalonar(undefined)).toBeNull();
    expect(leerEscalonar({ prontoMs: [1, 2] })).toBeNull();
    expect(leerEscalonar({ prontoMs: ['a', 2], despuesMs: [1, 2] })).toBeNull();
    expect(leerEscalonar({ prontoMs: [-5, 9e9], despuesMs: [50, 10] })).toEqual({
      prontoMs: [0, 120_000],
      despuesMs: [50, 50],
    });
    // Cada ruta de los escalones es del arranque de Driver, y ninguna está en dos escalones.
    const todas = rutasArranqueDriver({ avisoIa: 1 }).map((x) => x.split('?')[0]);
    for (const r of RUTAS_ARRANQUE_PRONTO) {
      expect(todas).toContain(r);
      expect(RUTAS_ARRANQUE_DESPUES.has(r)).toBe(false);
    }
    // Lo que decide si el conductor puede conectarse nunca espera: saldo, estado, verificación.
    for (const r of [
      '/datos/repartidor/saldo-prepago',
      '/datos/repartidor/estado',
      '/datos/conductor/verificacion',
      '/datos/conductor/que-te-falta',
      '/datos/conductor/panel-servicios',
      '/datos/conductor/operaciones/actual',
    ]) {
      expect(RUTAS_ARRANQUE_PRONTO.has(r) || RUTAS_ARRANQUE_DESPUES.has(r)).toBe(false);
    }
  });
});
