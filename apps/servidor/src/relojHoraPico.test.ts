import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { correrRelojUnaVez, TAREAS_RELOJ } from './rutas/operacion';
import {
  CADA_MINUTO_SIEMPRE,
  MINUTOS_EN_HORA_PICO,
  type TareaReloj,
  cadaMinutoLeToca,
  esHoraPico,
  minutoPropio,
} from './reloj';

/**
 * C-RELOJ-HORA-PICO (16 dic 2026, emergencia): en la hora pico de Venezuela la vuelta del reloj de
 * cada minuto desbordaba la base, llena con el sondeo de 51 conductores. Las de cada minuto que no
 * son de dinero ni de despacho pasan a cada cinco minutos, cada una en su minuto.
 */
describe('C-RELOJ-HORA-PICO', () => {
  const cadaMinuto = TAREAS_RELOJ.filter((t) => !t.cada && !t.fondo);

  it('la hora pico es todo el día (desde el 16 dic, hasta medir la app nueva de Driver)', () => {
    for (let h = 0; h < 24; h++)
      for (const m of ['00', '30', '59'])
        expect(esHoraPico(`2026-12-16T${String(h).padStart(2, '0')}:${m}`)).toBe(true);
  });

  it('lo de dinero y despacho corre en cada vuelta de la hora pico', () => {
    for (const n of CADA_MINUTO_SIEMPRE)
      expect(TAREAS_RELOJ.some((t) => t.nombre === n)).toBe(true);
    const fijas = cadaMinuto.filter((t) => t.critica || CADA_MINUTO_SIEMPRE.has(t.nombre));
    for (let m = 0; m < 10; m++) {
      const v = `2026-12-16T12:0${m}`;
      for (const t of fijas) expect(cadaMinutoLeToca(t, v)).toBe(true);
    }
    for (const n of [
      'ofertas',
      'cobros_viaje',
      'conciliacion',
      'desconectar_sin_ubicacion',
      'panico',
    ])
      expect(cadaMinuto.some((t) => t.nombre === n)).toBe(true);
  });

  it('en hora pico, cada tarea que puede esperar corre una vez cada cinco minutos, y repartidas', () => {
    const espaciables = cadaMinuto.filter((t) => !t.critica && !CADA_MINUTO_SIEMPRE.has(t.nombre));
    expect(espaciables.length).toBeGreaterThan(5);
    const porVuelta: number[] = [];
    for (let m = 0; m < MINUTOS_EN_HORA_PICO; m++) {
      const v = `2026-12-16T12:${String(10 + m)}`;
      porVuelta.push(espaciables.filter((t) => cadaMinutoLeToca(t, v)).length);
    }
    // Cada una exactamente una vez en los cinco minutos.
    expect(porVuelta.reduce((a, b) => a + b, 0)).toBe(espaciables.length);
    // Ninguna vuelta carga más de la mitad (antes: todas en cada vuelta).
    expect(Math.max(...porVuelta)).toBeLessThanOrEqual(Math.ceil(espaciables.length / 2));
    // Ninguna cae en un minuto múltiplo de cinco (el de las horarias escalonadas y la media hora).
    for (const m of ['00', '20', '30', '40'])
      expect(espaciables.filter((t) => cadaMinutoLeToca(t, `2026-12-16T12:${m}`))).toEqual([]);
    // Con la hora pico todo el día, también a las 07:13 corre solo la que le toca.
    expect(espaciables.every((t) => cadaMinutoLeToca(t, '2026-12-16T07:13'))).toBe(false);
  });

  it('la vuelta real de la hora pico no corre la que no es su minuto', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const corrio: string[] = [];
    const t = (nombre: string, critica: boolean): TareaReloj => ({
      nombre,
      critica,
      correr: async () => void corrio.push(nombre),
    });
    const nombre = 'espera_prueba';
    const suyo = minutoPropio(nombre);
    const otro = (suyo + 1) % MINUTOS_EN_HORA_PICO;
    await correrRelojUnaVez(m.extra as never, m.DB, `2026-12-16T12:2${otro}`, 'externo', {
      tareas: [t('dinero_prueba', true), t(nombre, false)],
      tarea: 'reloj',
      horaPico: true,
    });
    expect(corrio).toEqual(['dinero_prueba']);
    corrio.length = 0;
    await correrRelojUnaVez(m.extra as never, m.DB, `2026-12-16T12:3${suyo}`, 'externo', {
      tareas: [t('dinero_prueba', true), t(nombre, false)],
      tarea: 'reloj',
      horaPico: true,
    });
    expect(corrio).toEqual(['dinero_prueba', nombre]);
  });
});
