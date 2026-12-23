import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { correrRelojUnaVez } from './rutas/operacion';
import { type TareaReloj, leerMarcasPeriodicas, saludRelojHorarias } from './reloj';

/**
 * C-RELOJ-TURNO-PERDIDO (23 dic 2026, tren e8220c335e): `aviso_version` solo puede empezar en los
 * minutos 26 a 29 de su media hora. A las 19:26 UTC las vueltas pasaban de los 12 segundos y la
 * aplazaron cuatro veces seguidas; al cambiar la media hora volvió a esperar su minuto (19:56) y la
 * salud estuvo media hora en rojo. Un turno perdido se recupera en la vuelta siguiente.
 */
afterEach(() => vi.restoreAllMocks());

type Mundo = ReturnType<typeof mundo>;

function escena() {
  const m = mundo();
  const corridas: string[] = [];
  let ahora = 0;
  let tardanza = 0;
  vi.spyOn(Date, 'now').mockImplementation(() => ahora);
  const minuto: TareaReloj = {
    nombre: 'cada_minuto',
    critica: true,
    correr: async () => {
      ahora += tardanza;
    },
  };
  const periodica = (
    nombre: string,
    cada: 'hora' | 'media_hora',
    suMinuto?: number,
  ): TareaReloj => ({
    nombre,
    critica: false,
    cada,
    ...(suMinuto === undefined ? {} : { minuto: suMinuto }),
    correr: async () => {
      corridas.push(nombre);
    },
  });
  const vuelta = async (ventana: string, tareas: readonly TareaReloj[], tarda = 0) => {
    ahora = Date.parse(`${ventana}:05Z`);
    tardanza = tarda;
    await correrRelojUnaVez(m.extra as never, m.DB, ventana, 'externo', {
      tareas: [minuto, ...tareas],
      tarea: 'reloj',
    });
  };
  return { m, corridas, periodica, vuelta };
}
const marcar = (m: Mundo, marcas: Record<string, string>) =>
  m.DB.prepare("INSERT INTO config (clave, valor) VALUES ('reloj_periodicas', ?)")
    .bind(JSON.stringify(marcas))
    .run();
const salud = (m: Mundo, tareas: readonly TareaReloj[], hora: string) =>
  saludRelojHorarias(
    m.DB,
    tareas.map((t) => ({ nombre: t.nombre, cada: t.cada as 'hora' | 'media_hora' })),
    new Date(hora),
  );

describe('C-RELOJ-TURNO-PERDIDO', () => {
  it('el caso del 23 dic: aplazada en todos sus minutos, se recupera en la vuelta siguiente y no a los 30 minutos', async () => {
    const { m, corridas, periodica, vuelta } = escena();
    await m.cuenta('cliente');
    const lista = [periodica('aviso_version', 'media_hora', 26)];
    await marcar(m, { aviso_version: '2026-12-23T18b' });
    for (const min of [26, 27, 28, 29]) await vuelta(`2026-12-23T19:${min}`, lista, 13_000);
    expect(corridas).toEqual([]);
    await vuelta('2026-12-23T19:30', lista);
    expect(corridas).toEqual(['aviso_version']);
    // Se anota el turno que se perdió, no el de ahora: el canario vuelve a verde…
    expect((await leerMarcasPeriodicas(m.DB)).aviso_version).toBe('2026-12-23T19a');
    expect(await salud(m, lista, '2026-12-23T19:30:40Z')).toBe('ok');
    // …no se repite, y su turno normal sigue siendo en su minuto.
    await vuelta('2026-12-23T19:31', lista);
    expect(corridas).toHaveLength(1);
    await vuelta('2026-12-23T19:56', lista);
    expect(corridas).toHaveLength(2);
    expect((await leerMarcasPeriodicas(m.DB)).aviso_version).toBe('2026-12-23T19b');
  });

  it('vale también para las de cada hora, y si esa vuelta va lenta lo intenta en la otra', async () => {
    const { m, corridas, periodica, vuelta } = escena();
    await m.cuenta('cliente');
    const lista = [periodica('horaria', 'hora', 40)];
    await marcar(m, { horaria: '2026-12-23T17' });
    await vuelta('2026-12-23T19:00', lista, 13_000);
    expect(corridas).toEqual([]);
    await vuelta('2026-12-23T19:01', lista);
    expect(corridas).toEqual(['horaria']);
    expect((await leerMarcasPeriodicas(m.DB)).horaria).toBe('2026-12-23T18');
  });

  it('las atrasadas se recuperan de a una por vuelta: no se juntan las pesadas (C-RELOJ-ESCALONADO)', async () => {
    const { m, corridas, periodica, vuelta } = escena();
    await m.cuenta('cliente');
    const lista = [
      periodica('pesada_a', 'hora', 20),
      periodica('pesada_b', 'hora', 30),
      periodica('media', 'media_hora', 26),
    ];
    await marcar(m, {
      pesada_a: '2026-12-23T17',
      pesada_b: '2026-12-23T16',
      media: '2026-12-23T18a',
    });
    await vuelta('2026-12-23T19:00', lista);
    expect(corridas).toEqual(['media']);
    await vuelta('2026-12-23T19:01', lista);
    await vuelta('2026-12-23T19:02', lista);
    expect(corridas).toEqual(['media', 'pesada_b', 'pesada_a']);
  });

  it('la que no perdió turno sigue esperando su minuto', async () => {
    const { m, corridas, periodica, vuelta } = escena();
    await m.cuenta('cliente');
    const lista = [periodica('aviso_version', 'media_hora', 26)];
    await marcar(m, { aviso_version: '2026-12-23T19a' });
    await vuelta('2026-12-23T19:30', lista);
    expect(corridas).toEqual([]);
  });

  it('no tapa un reloj parado: sin vueltas, o con todas lentas, el canario sigue en rojo', async () => {
    const { m, periodica, vuelta } = escena();
    await m.cuenta('cliente');
    const lista = [periodica('aviso_version', 'media_hora', 26)];
    await marcar(m, { aviso_version: '2026-12-23T18b' });
    expect(await salud(m, lista, '2026-12-23T19:30:10Z')).toBe('error');
    await vuelta('2026-12-23T19:30', lista, 13_000);
    await vuelta('2026-12-23T19:31', lista, 13_000);
    expect(await salud(m, lista, '2026-12-23T19:31:40Z')).toBe('error');
  });
});
