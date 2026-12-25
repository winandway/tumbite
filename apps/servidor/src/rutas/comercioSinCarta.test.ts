import { afterEach, describe, expect, it } from 'vitest';
import { RESTAURANTE_BASE, mundo } from '../pruebas/ayuda';
import type { Env } from '../env';
import { usarTransporteCorreo } from '../correo';
import {
  CANAL_SIN_CARTA,
  MAX_RECORDATORIOS_CARTA,
  comerciosSinCarta,
  recordarComerciosSinCarta,
} from '../comercioSinCarta';

/**
 * C-COMERCIO-SIN-CARTA (25 dic 2026, Richard: «piden aceptar la cuenta, nosotros la aceptamos, pero
 * luego se quedan allí») — todos los países. Al comercio aprobado que todavía no cargó nada que vender
 * se le recuerda que suba sus primeros platos: el primero a la hora de aprobado, después uno cada 48
 * horas, cuatro en total, y deja de salir en cuanto carga su primer plato. El correo va SIMULADO.
 */
type Mundo = ReturnType<typeof mundo>;
const envDe = (m: Mundo) => ({ ...m.extra, DB: m.DB }) as unknown as Env;
const ENV = { YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x') };
let n = 0;
/** Las 15:00 UTC: dentro del horario de oficina del recordatorio. */
const DE_DIA = new Date('2026-12-28T15:00:00Z');
const DE_NOCHE = new Date('2026-12-28T04:00:00Z');

function simularCorreo() {
  const correos: { para: string; cuerpo: string }[] = [];
  usarTransporteCorreo(async (_url, init) => {
    const cuerpo = String(init.body);
    const para = (JSON.parse(cuerpo) as { to: { address: string }[] }).to[0]?.address ?? '';
    correos.push({ para, cuerpo });
    return new Response(
      JSON.stringify({
        success: true,
        message_id: `m${correos.length}`,
        rebotados: [],
        enviados_hoy: 1,
        incluidos_por_dia: 1000,
      }),
    );
  });
  return correos;
}
afterEach(() => usarTransporteCorreo(null));

async function comercioAprobado(m: Mundo, horas = 2) {
  const dueno = await m.cuenta('restaurante', 'Dueña de ejemplo');
  const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
  const id = r.datos.restaurante.id as string;
  await m.DB.prepare(
    `UPDATE restaurantes SET estado = 'aprobado', aprobado_en = datetime('now', '-${horas} hours') WHERE id = ?`,
  )
    .bind(id)
    .run();
  // Una cuenta real: ni de prueba ni interna.
  n += 1;
  await m.DB.prepare('UPDATE usuarios SET es_prueba = 0, activo = 1, correo = ? WHERE id = ?')
    .bind(`negocio.carta.${n}@correo-real.com`, dueno.id)
    .run();
  return { id, dueno };
}
const recordatorios = async (m: Mundo, duenoId: string) =>
  Number(
    (
      await m.DB.prepare(
        'SELECT COUNT(*) AS n FROM rezagados_mensajes WHERE usuario_id = ? AND canal = ?',
      )
        .bind(duenoId, CANAL_SIN_CARTA)
        .first<{ n: number }>()
    )?.n,
  );
/** Deja el último recordatorio «hace tres días», para que le toque el siguiente. */
const pasarDias = (m: Mundo) =>
  m.DB.prepare(
    "UPDATE rezagados_mensajes SET creado_en = datetime(creado_en, '-3 days') WHERE canal = ?",
  )
    .bind(CANAL_SIN_CARTA)
    .run();

describe('C-COMERCIO-SIN-CARTA · al aprobado sin platos se le recuerda que suba su carta', () => {
  it('aprobado hace dos horas y sin platos: le llega el recordatorio con el paso exacto', async () => {
    const correos = simularCorreo();
    const m = mundo(ENV, { host: 'divoox.com' });
    const c = await comercioAprobado(m);
    const hechos = await recordarComerciosSinCarta(envDe(m), m.DB, DE_DIA);
    expect(hechos.map((h) => h.restauranteId)).toContain(c.id);
    expect(await recordatorios(m, c.dueno.id)).toBe(1);
    const mio = correos.filter((x) => /primeros 3 platos|first 3 dishes/.test(x.cuerpo));
    expect(mio.length).toBe(1);
    expect((await comerciosSinCarta(m.DB)).map((x) => x.id)).toContain(c.id);
  });

  it('no repite antes de 48 horas, ni pasa de cuatro en total', async () => {
    simularCorreo();
    const m = mundo(ENV, { host: 'divoox.com' });
    const c = await comercioAprobado(m);
    await recordarComerciosSinCarta(envDe(m), m.DB, DE_DIA);
    await recordarComerciosSinCarta(envDe(m), m.DB, DE_DIA);
    expect(await recordatorios(m, c.dueno.id)).toBe(1);
    for (let i = 0; i < MAX_RECORDATORIOS_CARTA + 2; i++) {
      await pasarDias(m);
      await recordarComerciosSinCarta(envDe(m), m.DB, DE_DIA);
    }
    expect(await recordatorios(m, c.dueno.id)).toBe(MAX_RECORDATORIOS_CARTA);
  });

  it('con su primer plato cargado deja de recibirlo', async () => {
    simularCorreo();
    const m = mundo(ENV, { host: 'divoox.com' });
    const c = await comercioAprobado(m);
    const r = await m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      { nombreEs: 'Perro caliente de ejemplo', precioCentavos: 200 },
      c.dueno.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    await recordarComerciosSinCarta(envDe(m), m.DB, DE_DIA);
    expect(await recordatorios(m, c.dueno.id)).toBe(0);
    expect((await comerciosSinCarta(m.DB)).map((x) => x.id)).not.toContain(c.id);
  });

  it('nunca en su primera hora, ni de madrugada, ni al que sigue en revisión', async () => {
    simularCorreo();
    const m = mundo(ENV, { host: 'divoox.com' });
    const nuevo = await comercioAprobado(m, 0);
    const viejo = await comercioAprobado(m);
    await recordarComerciosSinCarta(envDe(m), m.DB, DE_NOCHE);
    expect(await recordatorios(m, viejo.dueno.id)).toBe(0);
    await m.DB.prepare("UPDATE restaurantes SET estado = 'pendiente' WHERE id = ?")
      .bind(viejo.id)
      .run();
    await recordarComerciosSinCarta(envDe(m), m.DB, DE_DIA);
    expect(await recordatorios(m, nuevo.dueno.id)).toBe(0);
    expect(await recordatorios(m, viejo.dueno.id)).toBe(0);
  });
});
