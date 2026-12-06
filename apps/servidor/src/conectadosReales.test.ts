import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { MINUTOS_CONECTADO_SIN_UBICACION, desconectarSinUbicacion } from './conectadosReales';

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

describe('C-CONECTADO-REAL: conectado es tener la marca Y ubicación reciente', () => {
  it('quien lleva más de 5 minutos sin ubicación pasa solo a desconectado y recibe el aviso', async () => {
    const m = mundo();
    const fantasma = await conductor(m, 60 * 20);
    const justo = await conductor(m, MINUTOS_CONECTADO_SIN_UBICACION + 1);
    const real = await conductor(m, 1);
    const ocupado = await conductor(m, 60);
    await m.DB.prepare(
      "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
    )
      .bind(ocupado)
      .run();

    const r = await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);

    expect(r.desconectados).toBe(2);
    expect(await conectado(m, fantasma)).toBe(0);
    expect(await conectado(m, justo)).toBe(0);
    expect(await conectado(m, real)).toBe(1);
    // Con un trabajo en curso no se le corta: la recuperación «sin señal» del servicio se encarga.
    expect(await conectado(m, ocupado)).toBe(1);

    const aviso = await m.DB.prepare(
      "SELECT titulo_es, cuerpo_es, titulo_en FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'desconectado_sin_ubicacion'",
    )
      .bind(fantasma)
      .first<{ titulo_es: string; cuerpo_es: string; titulo_en: string }>();
    expect(aviso?.titulo_es).toBe('Te desconectamos');
    expect(aviso?.cuerpo_es).toMatch(/Abre Divoox Driver y conéctate/);
    expect(aviso?.titulo_en).toBe('You’re offline');

    // Una segunda vuelta no hace nada (ni repite el aviso).
    expect((await desconectarSinUbicacion({ DB: m.DB } as never, m.DB)).desconectados).toBe(0);
  });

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
