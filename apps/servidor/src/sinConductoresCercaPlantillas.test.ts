import { afterEach, describe, expect, it, vi } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { abrirCaracas } from './pruebas/motoVe';
import { avisarClienteCercaPorWhatsapp, PARES_UTILITY_CLIENTE_CERCA } from './sinConductoresCerca';
import { guardarEstadoPlantilla } from './whatsappFalta';
import { AVISO, plantillaAviso, variablesDe } from './whatsappPlantillasAvisos';

/**
 * C-PLANTILLA-UTILITY + C-SIN-CONDUCTORES-CERCA (6 dic 2026) — todos los países. Meta va SIMULADO.
 * Meta pasó divoox_driver_cliente_cerca(_actualiza) a MARKETING; sus reemplazos de UTILIDAD son
 * divoox_driver_viaje_cerca(_version). Se manda la de UTILIDAD si está aprobada; si no, la vieja,
 * y la pieza única nunca manda una de MARKETING.
 * Comprobado en ROJO: mandando siempre la vieja, la de UTILIDAD aprobada no sale.
 */
const META = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
};

function simularMeta() {
  const enviados: { plantilla: string; idioma: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('graph.facebook.com') && init?.method === 'POST') {
      const b = JSON.parse(String(init.body)) as {
        template: { name: string; language: { code: string } };
      };
      enviados.push({ plantilla: b.template.name, idioma: b.template.language.code });
      return new Response(JSON.stringify({ messages: [{ id: `wamid.cerca${enviados.length}` }] }), {
        status: 200,
      });
    }
    return new Response(JSON.stringify({ id: 'x', status: 'succeeded' }), { status: 200 });
  });
  return enviados;
}
afterEach(() => vi.unstubAllGlobals());

async function escenario() {
  const enviados = simularMeta();
  const m = mundo(META, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const conductor = await m.cuenta('cliente', 'Luis Conductor');
  expect((await abrirCaracas({ m, admin, cliente: conductor })).estado).toBe(201);
  await m.DB.prepare(
    "UPDATE usuarios SET idioma = 'es', zona_id = ?, telefono = '+584121112244', telefono_verificado_en = datetime('now', '-1 hour') WHERE id = ?",
  )
    .bind(CCS.id, conductor.id)
    .run();
  await m.DB.prepare(
    `INSERT INTO codigos_telefono (usuario_id, telefono, codigo_hash, intentos, enviados_hoy, canal, referencia)
     VALUES (?, '+584121112244', '-', 5, 1, 'whatsapp', 'wamid.codigo-cerca')`,
  )
    .bind(conductor.id)
    .run();
  const estado = (nombre: string, e: 'APPROVED' | 'PENDING', categoria = 'UTILITY') =>
    guardarEstadoPlantilla(m.DB, nombre, 'es', {
      estado: e,
      categoria,
      motivo: null,
      fuente: 'meta',
    });
  let n = 0;
  const avisar = (viejo = false) =>
    avisarClienteCercaPorWhatsapp(META as never, m.DB, {
      usuarioId: conductor.id,
      viejo,
      operacionId: `op-cerca-${++n}`,
      zonaId: CCS.id,
      km: 2,
    });
  return { enviados, estado, avisar };
}

describe('C-PLANTILLA-UTILITY · el aviso de cliente cerca usa la plantilla de UTILIDAD', () => {
  it('con la de UTILIDAD aprobada sale esa, también la del instalador viejo', async () => {
    const { enviados, estado, avisar } = await escenario();
    await estado(AVISO.viajeCerca, 'APPROVED');
    await estado(AVISO.viajeCercaVersion, 'APPROVED');
    await estado(AVISO.clienteCerca, 'APPROVED');
    expect(await avisar()).toBe('enviado');
    expect(await avisar(true)).toBe('enviado');
    expect(enviados).toEqual([
      { plantilla: 'divoox_driver_viaje_cerca', idioma: 'es' },
      { plantilla: 'divoox_driver_viaje_cerca_version', idioma: 'es' },
    ]);
  });

  it('con la de UTILIDAD en revisión sale la vieja si sigue siendo de UTILIDAD', async () => {
    const { enviados, estado, avisar } = await escenario();
    await estado(AVISO.viajeCerca, 'PENDING');
    await estado(AVISO.clienteCerca, 'APPROVED');
    expect(await avisar()).toBe('enviado');
    expect(enviados).toEqual([{ plantilla: 'divoox_driver_cliente_cerca', idioma: 'es' }]);
  });

  it('si la vieja pasó a MARKETING y la nueva no está aprobada, no sale nada y queda el motivo', async () => {
    const { enviados, estado, avisar } = await escenario();
    await estado(AVISO.viajeCercaVersion, 'PENDING');
    await estado(AVISO.clienteCercaActualiza, 'APPROVED', 'MARKETING');
    expect(await avisar(true)).toBe('plantilla_no_aprobada');
    expect(enviados).toEqual([]);
  });

  it('cada reemplazo tiene los mismos parámetros que la vieja, en los dos idiomas', () => {
    for (const p of PARES_UTILITY_CLIENTE_CERCA)
      for (const i of ['es', 'en'] as const) {
        const vieja = plantillaAviso(p.vieja, i);
        const nueva = plantillaAviso(p.utility, i);
        expect(nueva.categoria).toBe('UTILITY');
        expect(variablesDe(nueva.cuerpo)).toBe(variablesDe(vieja.cuerpo));
        expect(nueva.ejemplos).toEqual(vieja.ejemplos);
        expect(nueva.cuerpo).not.toMatch(
          /regalo|gratis|\$5|bono|promo|oferta|descuento|gift|free|bonus|offer|discount/i,
        );
      }
  });
});
