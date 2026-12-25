import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import {
  MINUTOS_AVISO_SIN_SENAL,
  MINUTOS_CONECTADO_SIN_UBICACION,
  MINUTOS_ENTRE_AVISOS_SENAL,
  MINUTOS_GRACIA_SIN_SENAL,
  desconectarSinUbicacion,
} from './conectadosReales';

/**
 * C-CONECTADO-REAL (6 dic 2026, Guayana: 8 de 10 «conectados» llevaban horas sin mandar ubicación)
 * — todos los países. Quien lleva más de 5 minutos «conectado» sin ubicación pasa solo a desconectado
 * y recibe el aviso; quien manda ubicación o tiene un trabajo en curso se queda. Y ningún despacho
 * ofrece a quien no mandó ubicación en esos minutos.
 */
type M = ReturnType<typeof mundo>;

async function conductor(m: M, minutosSinUbicacion: number | null) {
  const c = await m.cuenta('repartidor');
  await m.DB.prepare(
    `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en) VALUES (?, 1, 8.3, -62.7, ${
      minutosSinUbicacion === null ? 'NULL' : `datetime('now', '-${minutosSinUbicacion} minutes')`
    })
     ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, ubicacion_en = excluded.ubicacion_en`,
  )
    .bind(c.id)
    .run();
  return c.id;
}

const conectado = async (m: M, id: string) =>
  (
    await m.DB.prepare('SELECT conectado FROM repartidores WHERE usuario_id = ?')
      .bind(id)
      .first<{ conectado: number }>()
  )?.conectado;

const historial = async (m: M, id: string) =>
  (
    await m.DB.prepare(
      'SELECT evento, motivo, origen, plataforma, version FROM historial_conexion WHERE conductor_id = ? ORDER BY id',
    )
      .bind(id)
      .all<{
        evento: string;
        motivo: string;
        origen: string;
        plataforma: string | null;
        version: string | null;
      }>()
  ).results;

/** Lleva el reloj hacia atrás: el aviso se dio hace `minutos` minutos (y la ubicación, antes). */
async function avisoHace(m: M, id: string, minutos: number) {
  await m.DB.batch([
    m.DB.prepare(
      `UPDATE historial_conexion SET en = datetime('now', '-${minutos} minutes') WHERE conductor_id = ? AND evento = 'aviso_senal'`,
    ).bind(id),
    m.DB.prepare(
      `UPDATE repartidores SET ubicacion_en = datetime('now', '-${minutos + MINUTOS_AVISO_SIN_SENAL} minutes') WHERE usuario_id = ?`,
    ).bind(id),
  ]);
}

describe('C-AVISO-SENAL-RAPIDO: el aviso sale a los 4 minutos, no a los 10', () => {
  it('el tiempo del aviso es 4 minutos y sigue siendo uno por corte, máximo uno por hora', () => {
    expect(MINUTOS_AVISO_SIN_SENAL).toBe(4);
    expect(MINUTOS_ENTRE_AVISOS_SENAL).toBe(60);
  });
});

describe('C-AVISO-ANTES-DE-DESCONECTAR: sin señal, primero «¿Sigues conectado?» y solo después se desconecta', () => {
  // 24 dic 2026 (C-AVISO-SENAL-RAPIDO, Richard: «tenemos que estar sobrados con este problema»): el
  // aviso bajó de 10 a 4 minutos porque es lo único que hoy recupera a un conductor con el rastreo
  // muerto. Un rato corto sin ubicación (menos que el aviso) sigue sin molestar a nadie.
  it('sale al mapa un momento (Jefferson, 9 dic): sigue conectado, sin aviso', async () => {
    const m = mundo();
    const jefferson = await conductor(m, MINUTOS_AVISO_SIN_SENAL - 1);
    const r = await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    expect(r).toEqual({ avisados: 0, desconectados: 0 });
    expect(await conectado(m, jefferson)).toBe(1);
    expect(await historial(m, jefferson)).toEqual([]);
  });

  it('con 4 minutos sin señal se le avisa al celular y SIGUE conectado', async () => {
    const m = mundo();
    const id = await conductor(m, MINUTOS_AVISO_SIN_SENAL + 1);
    const real = await conductor(m, 1);
    const ocupado = await conductor(m, 60);
    await m.DB.prepare(
      "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
    )
      .bind(ocupado)
      .run();

    const r = await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    expect(r).toEqual({ avisados: 1, desconectados: 0 });
    expect(await conectado(m, id)).toBe(1);
    expect(await conectado(m, real)).toBe(1);
    // Con un trabajo en curso no se le corta: la recuperación «sin señal» del servicio se encarga.
    expect(await conectado(m, ocupado)).toBe(1);
    expect(await historial(m, ocupado)).toEqual([]);
    const aviso = await m.DB.prepare(
      "SELECT titulo_es, cuerpo_es, titulo_en FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'sigues_conectado'",
    )
      .bind(id)
      .first<{ titulo_es: string; cuerpo_es: string; titulo_en: string }>();
    expect(aviso?.titulo_es).toBe('Abre Divoox Driver');
    expect(aviso?.titulo_en).toBe('Open Divoox Driver');
    expect((await historial(m, id)).map((h) => h.evento)).toEqual(['aviso_senal']);

    // La vuelta siguiente no repite el aviso ni lo desconecta (todavía tiene tiempo para responder).
    expect(await desconectarSinUbicacion({ DB: m.DB } as never, m.DB)).toEqual({
      avisados: 0,
      desconectados: 0,
    });
  });

  it('tras las horas de gracia sin ninguna ubicación, se desconecta con motivo, origen y versión de la app en el historial', async () => {
    const m = mundo();
    const id = await conductor(m, MINUTOS_AVISO_SIN_SENAL + 1);
    await m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, app, version) VALUES ('t-1', ?, 'android', 'repartidor', '0.1.96')",
    )
      .bind(id)
      .run();
    await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    await avisoHace(m, id, MINUTOS_GRACIA_SIN_SENAL - MINUTOS_AVISO_SIN_SENAL + 1);

    const r = await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    expect(r.desconectados).toBe(1);
    expect(await conectado(m, id)).toBe(0);
    expect(await historial(m, id)).toEqual([
      {
        evento: 'aviso_senal',
        motivo: 'sin_senal',
        origen: 'servidor',
        plataforma: 'android',
        version: '0.1.96',
      },
      {
        evento: 'desconectado',
        motivo: 'sin_senal',
        origen: 'servidor',
        plataforma: 'android',
        version: '0.1.96',
      },
    ]);
    const aviso = await m.DB.prepare(
      "SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'desconectado_sin_ubicacion'",
    )
      .bind(id)
      .first<{ titulo_es: string; cuerpo_es: string }>();
    expect(aviso?.titulo_es).toBe('Te desconectamos');
    expect(aviso?.cuerpo_es).toMatch(/2 horas/);
    expect(aviso?.cuerpo_es).toMatch(/Abre Divoox Driver y conéctate/);
    expect((await desconectarSinUbicacion({ DB: m.DB } as never, m.DB)).desconectados).toBe(0);
  });

  it('si vuelve la señal (llega una ubicación después del aviso), sigue conectado sin tocar nada', async () => {
    const m = mundo();
    const id = await conductor(m, MINUTOS_AVISO_SIN_SENAL + 1);
    await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    await avisoHace(m, id, MINUTOS_GRACIA_SIN_SENAL + 1);
    await m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(id)
      .run();
    expect((await desconectarSinUbicacion({ DB: m.DB } as never, m.DB)).desconectados).toBe(0);
    expect(await conectado(m, id)).toBe(1);
  });
});

/**
 * C-SENAL-NO-DESCONECTA (12 dic 2026, emergencia de Venezuela) — todos los países. Perder la señal un
 * rato no desconecta: con la regla vieja (aviso a los 10 minutos y desconexión 10 minutos después)
 * el reloj desconectaba unas 100 veces al día a 64 conductores. Rojo comprobado con esa regla.
 */
describe('C-SENAL-NO-DESCONECTA: perder la señal un rato no desconecta', () => {
  it('avisado y 30, 60 y 110 minutos sin señal: SIGUE conectado y nadie lo desconecta', async () => {
    const m = mundo();
    const id = await conductor(m, MINUTOS_AVISO_SIN_SENAL + 1);
    expect((await desconectarSinUbicacion({ DB: m.DB } as never, m.DB)).avisados).toBe(1);
    for (const minutos of [30, 60, 110]) {
      await avisoHace(m, id, minutos - MINUTOS_AVISO_SIN_SENAL);
      const r = await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
      expect(r).toEqual({ avisados: 0, desconectados: 0 });
      expect(await conectado(m, id)).toBe(1);
    }
    expect((await historial(m, id)).map((h) => h.evento)).toEqual(['aviso_senal']);
  });

  it('el aviso ya no amenaza con desconectar: dice que sigue conectado y que no le llegan viajes', async () => {
    const m = mundo();
    const id = await conductor(m, MINUTOS_AVISO_SIN_SENAL + 1);
    await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    const aviso = await m.DB.prepare(
      "SELECT cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'sigues_conectado'",
    )
      .bind(id)
      .first<{ cuerpo_es: string; cuerpo_en: string }>();
    expect(aviso?.cuerpo_es).toMatch(/dejó de enviar tu ubicación/);
    expect(aviso?.cuerpo_es).not.toMatch(/desconectaremos/);
    expect(aviso?.cuerpo_en).toMatch(/stopped sending your location/i);
  });

  // C-AVISO-SIN-CONTRADECIR (13 dic 2026): «solo me dice tienes 10 minutos desconectado y estoy
  // conectado». Rojo comprobado con el texto y la regla de antes.
  it('el aviso no habla de minutos, dice qué hacer y trae el remedio de desconectarse y volver', async () => {
    const m = mundo();
    const id = await conductor(m, MINUTOS_AVISO_SIN_SENAL + 1);
    await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    const aviso = await m.DB.prepare(
      "SELECT cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'sigues_conectado'",
    )
      .bind(id)
      .first<{ cuerpo_es: string; cuerpo_en: string }>();
    expect(aviso?.cuerpo_es).not.toMatch(/minuto/i);
    expect(aviso?.cuerpo_en).not.toMatch(/minute/i);
    expect(aviso?.cuerpo_es).toMatch(/Toca aquí para abrir Divoox Driver/);
    expect(aviso?.cuerpo_es).toMatch(/Toca «Desconectarme» y vuelve a «Conectarme»/);
    expect(aviso?.cuerpo_en).toMatch(/“Go offline” and then “Go online”/);
  });

  it('no se repite cada rato: como mucho un aviso por hora aunque la ubicación vuelva y se vaya', async () => {
    const m = mundo();
    const id = await conductor(m, MINUTOS_AVISO_SIN_SENAL + 1);
    expect((await desconectarSinUbicacion({ DB: m.DB } as never, m.DB)).avisados).toBe(1);
    // Abrió la app un momento (llegó una ubicación) y otra vez 11 minutos sin señal.
    await m.DB.prepare(
      `UPDATE historial_conexion SET en = datetime('now', '-30 minutes') WHERE conductor_id = ?`,
    )
      .bind(id)
      .run();
    await m.DB.prepare(
      `UPDATE repartidores SET ubicacion_en = datetime('now', '-${MINUTOS_AVISO_SIN_SENAL + 1} minutes') WHERE usuario_id = ?`,
    )
      .bind(id)
      .run();
    expect((await desconectarSinUbicacion({ DB: m.DB } as never, m.DB)).avisados).toBe(0);
    // Pasada la hora, sí vuelve a avisar.
    await m.DB.prepare(
      `UPDATE historial_conexion SET en = datetime('now', '-${MINUTOS_ENTRE_AVISOS_SENAL + 1} minutes') WHERE conductor_id = ?`,
    )
      .bind(id)
      .run();
    expect((await desconectarSinUbicacion({ DB: m.DB } as never, m.DB)).avisados).toBe(1);
  });

  it('sin señal sigue sin recibir ofertas (la regla de conectado real no cambia) y la gracia es amplia', () => {
    expect(MINUTOS_CONECTADO_SIN_UBICACION).toBe(5);
    expect(MINUTOS_GRACIA_SIN_SENAL).toBeGreaterThanOrEqual(120);
  });

  it('con un trabajo en curso nunca se le desconecta por señal, pasen las horas que pasen', async () => {
    const m = mundo();
    const ocupado = await conductor(m, MINUTOS_GRACIA_SIN_SENAL + 60);
    await m.DB.prepare(
      "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
    )
      .bind(ocupado)
      .run();
    expect(await desconectarSinUbicacion({ DB: m.DB } as never, m.DB)).toEqual({
      avisados: 0,
      desconectados: 0,
    });
    expect(await conectado(m, ocupado)).toBe(1);
  });

  it('quien cerró la app y se fue (más de la gracia sin ubicación) sí queda desconectado, aunque nunca se le avisara', async () => {
    const m = mundo();
    const id = await conductor(m, MINUTOS_GRACIA_SIN_SENAL + 5);
    const r = await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    expect(r.desconectados).toBe(1);
    expect(await conectado(m, id)).toBe(0);
    expect((await historial(m, id)).at(-1)).toMatchObject({
      evento: 'desconectado',
      motivo: 'sin_senal',
    });
  });
});

describe('C-HISTORIAL-DESCONEXIONES: ninguna desconexión queda sin fila', () => {
  it('cualquier camino que desconecta deja su fila, aunque no diga el motivo', async () => {
    const m = mundo();
    const id = await conductor(m, 1);
    await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?').bind(id).run();
    // Ya desconectado: una segunda escritura no suma otra fila.
    await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?').bind(id).run();
    expect(await historial(m, id)).toEqual([
      {
        evento: 'desconectado',
        motivo: 'sin_motivo',
        origen: 'servidor',
        plataforma: null,
        version: null,
      },
    ]);
  });
});

describe('C-CONECTADO-REAL: ningún despacho ofrece a quien no manda ubicación', () => {
  it('ningún despacho acepta una ubicación más vieja que la regla de conectado', () => {
    // Antes: comida y el conductor de confianza aceptaban 10 minutos, y se le ofrecía a un fantasma.
    const raiz = join(__dirname);
    const archivos = ['operaciones.ts', 'rutas/operacion.ts'];
    const viejas: string[] = [];
    for (const a of archivos) {
      const texto = readFileSync(join(raiz, a), 'utf8');
      for (const x of texto.matchAll(/ubicacion_en\s*>=?\s*datetime\('now',\s*'-(\d+) minutes'\)/g))
        if (Number(x[1]) > MINUTOS_CONECTADO_SIN_UBICACION) viejas.push(`${a}: ${x[0]}`);
      for (const x of texto.matchAll(/const MINUTOS_UBICACION_\w+ = (\d+);/g))
        if (Number(x[1]) > MINUTOS_CONECTADO_SIN_UBICACION) viejas.push(`${a}: ${x[0]}`);
    }
    expect(viejas).toEqual([]);
  });
});
