import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { medidorDeLecturas, sembrarVolumen } from './pruebas/lecturas';
import { yaEsSuMinuto } from './reloj';
import { TAREAS_RELOJ } from './rutas/operacion';
import { avisarRegalosAl80 } from './topeRegalosZona';

/**
 * C-RELOJ-LIVIANO y C-RELOJ-ESCALONADO (15 dic 2026, base saturada) — todos los países.
 *
 * El 15 dic la base de producción se saturó varias veces («D1 DB is overloaded»). Además de las
 * pantallas (C-BASE-OCUPADA), las horarias pesadas del reloj corrían todas en la primera vuelta de la
 * hora: el canario del bono (unas 166.000 filas), las cuentas trabadas (unas 137.000) y el aviso de
 * regalos al 80 % (unas 103.000), más de 400.000 filas en un mismo minuto. Esta prueba fija que el
 * aviso del 80 % ya no recorre los regalos por cada ciudad y que las tres corren en minutos distintos.
 */
afterEach(() => vi.unstubAllGlobals());

describe('C-RELOJ-LIVIANO · el aviso de regalos al 80 % lee por índice', () => {
  it('con 30 ciudades y 3.000 regalos de arranque no recorre los regalos ni las cuentas de prueba', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    let medidor!: ReturnType<typeof medidorDeLecturas>;
    const m = mundo(
      { RELOJ_SECRETO: 'x' },
      { host: 'staging.tumbite.com', envolver: (db) => (medidor = medidorDeLecturas(db)).db },
    );
    await sembrarVolumen(m.DB);
    await m.llamar('GET', '/datos/version');
    const serie = (n: number) =>
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${n})`;
    await m.DB.prepare(
      `${serie(30)} INSERT INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo)
         SELECT 'ZZ-' || i, 500, 100000, 1 FROM n`,
    ).run();
    await m.DB.prepare(
      `${serie(3000)} INSERT INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo)
         SELECT 'vol-c-' || i, 'vol-u-' || i, 'ZZ-' || (1 + i % 30), 'VE', 'USD', 500, 'regalo_nuevo',
           'Regalo de arranque de Divoox' FROM n`,
    ).run();
    await m.DB.prepare("UPDATE usuarios SET es_prueba = 1 WHERE id LIKE 'vol-u-1%'").run();
    const r = await medidor.medir(() => avisarRegalosAl80(medidor.db));
    const recorridos = r.lecturas.filter((l) =>
      l.escaneos.some(
        (e) =>
          (/^cargas_saldo_conductor\b/.test(e) && !e.includes('por cargas_saldo_regalo_zona')) ||
          (/^usuarios\b/.test(e) && !/\(1\)$/.test(e)),
      ),
    );
    expect(
      recorridos.map((l) => `${l.filas} filas (${l.escaneos.join(', ')})`),
      'ninguna lectura recorre los regalos ni las cuentas',
    ).toEqual([]);
    expect(r.total).toBeLessThanOrEqual(800);
  });
});

describe('C-RELOJ-ESCALONADO · cada horaria pesada en su minuto', () => {
  it('sin minuto corre desde el 0; con minuto, desde ese minuto de su turno', () => {
    expect(yaEsSuMinuto({ cada: 'hora' }, '2026-12-15T22:00')).toBe(true);
    expect(yaEsSuMinuto({ cada: 'hora', minuto: 20 }, '2026-12-15T22:19')).toBe(false);
    expect(yaEsSuMinuto({ cada: 'hora', minuto: 20 }, '2026-12-15T22:20')).toBe(true);
    expect(yaEsSuMinuto({ cada: 'hora', minuto: 20 }, '2026-12-15T22:59')).toBe(true);
    expect(yaEsSuMinuto({ cada: 'media_hora', minuto: 10 }, '2026-12-15T22:35')).toBe(false);
  });

  it('las tres pesadas no comparten minuto ni corren en el minuto 0', () => {
    const pesadas = ['canario_bono_conductor', 'cuentas_trabadas', 'regalos_al_80'];
    const minutos = pesadas.map((n) => TAREAS_RELOJ.find((t) => t.nombre === n)?.minuto ?? 0);
    expect(minutos.every((x) => x > 0 && x <= 45)).toBe(true);
    expect(new Set(minutos).size).toBe(pesadas.length);
  });
});
