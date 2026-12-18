import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearApi } from './api';
import {
  MS_PRECARGA,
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

  it('si la base sigue ocupada, el teléfono espera cada vez el doble y repite solo el arranque, tres rondas', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0); // pausa base: 1 s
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
    expect(pedidos).toHaveLength(6);
    const huecos = pedidos.slice(1).map((p, k) => p.en - (pedidos[k]?.en ?? 0));
    expect(Math.max(...huecos)).toBeGreaterThanOrEqual(8000);
    vi.restoreAllMocks();
  });
});
