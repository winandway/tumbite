import { describe, expect, it } from 'vitest';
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
  it('guarda solo lo que salió bien, da una copia a cada pantalla y vence a los diez segundos', () => {
    let ahora = 1_000;
    const p = crearPrecarga(() => ahora);
    expect(
      p.guardar({
        rutas: {
          '/datos/billetera': { estado: 200, datos: { saldo: 5 } },
          '/datos/repartidor/avisos': { estado: 503, datos: { codigo: 'base_ocupada' } },
        },
      }),
    ).toBe(1);
    expect(p.tomar('/datos/repartidor/avisos')).toBeUndefined();
    const una = p.tomar('/datos/billetera') as { datos: { saldo: number } };
    una.datos.saldo = 99;
    expect(p.tomar('/datos/billetera')).toEqual({ datos: { saldo: 5 } });
    ahora += MS_PRECARGA;
    expect(p.tomar('/datos/billetera')).toBeUndefined();
    expect(p.cuantas).toBe(0);
    expect(p.guardar(null)).toBe(0);
    expect(p.guardar({ rutas: 'x' })).toBe(0);
  });

  it('la lista de Driver: veinticuatro rutas, con su aviso y sus fechas, en una sola consulta', () => {
    const rutas = rutasArranqueDriver({ avisoIa: 3, desde: '2026-12-01' });
    expect(rutas).toHaveLength(24);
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
});
