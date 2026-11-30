import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { activadosSinWhatsapp } from './activacion';
import {
  AJUSTES_WHATSAPP_FALTA_DE_FABRICA,
  PLANTILLAS_SEGUIDAS,
  guardarAjustesWhatsappFalta,
} from './whatsappFalta';
import type { Env } from './env';
import {
  WABA_DIVOOX,
  estadoDePlantilla,
  guardarEstadoPlantilla,
  plantillaUsable,
  sincronizarPlantillasMeta,
} from './whatsappFalta';
import {
  PLANTILLAS_ACTIVADO,
  PLANTILLAS_ALTA_EQUIPO,
  TODAS_LAS_PLANTILLAS,
} from './whatsappPlantillaFalta';
import { TAREAS_RELOJ } from './rutas/operacion';

/**
 * C-WHATSAPP-PLANTILLAS-SYNC (29 nov 2026, caso Ruben Mendoza) — todos los países. Meta aprobó
 * `divoox_driver_activado` pero su aviso (webhook) nunca llegó: la base siguió en PENDING y el
 * conductor activado no recibió el WhatsApp. El estado se lee de Meta (cada hora y al abrir el panel).
 * Meta va SIMULADO.
 */
const META = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
};

function simularListaDeMeta(lista: object[], o: { falla?: boolean } = {}) {
  const pedidas: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    const u = String(url);
    pedidas.push(u);
    if (u.includes('/message_templates')) {
      if (o.falla)
        return new Response(JSON.stringify({ error: { code: 190, message: 'token vencido' } }), {
          status: 401,
        });
      return new Response(JSON.stringify({ data: lista }), { status: 200 });
    }
    return new Response('{}', { status: 200 });
  });
  return pedidas;
}

const aprobadasEnMeta = TODAS_LAS_PLANTILLAS.map((d) => ({
  name: d.nombre,
  language: d.idioma,
  status: 'APPROVED',
  category: 'UTILITY',
}));

afterEach(() => vi.unstubAllGlobals());

describe('C-WHATSAPP-PLANTILLAS-SYNC', () => {
  it('lo aprobado en Meta queda aprobado en la base aunque el aviso de Meta nunca llegó', async () => {
    const m = mundo(META, { host: 'staging.tumbite.com' });
    const env = { DB: m.DB, ...m.extra } as unknown as Env;
    const def = PLANTILLAS_ACTIVADO.es;
    await guardarEstadoPlantilla(m.DB, def.nombre, def.idioma, {
      estado: 'PENDING',
      categoria: 'UTILITY',
      motivo: null,
      fuente: 'meta',
    });
    expect(plantillaUsable(await estadoDePlantilla(m.DB, def))).toBe(false);
    const pedidas = simularListaDeMeta(aprobadasEnMeta);
    const r = await sincronizarPlantillasMeta(env, m.DB);
    expect(r.error).toBeNull();
    expect(r.consultadas).toBe(TODAS_LAS_PLANTILLAS.length);
    expect(pedidas.some((u) => u.includes(`/${WABA_DIVOOX}/message_templates`))).toBe(true);
    for (const d of TODAS_LAS_PLANTILLAS)
      expect(plantillaUsable(await estadoDePlantilla(m.DB, d))).toBe(true);
    // La segunda vuelta no escribe nada (presupuesto de escrituras).
    expect((await sincronizarPlantillasMeta(env, m.DB)).cambiadas).toBe(0);
  });

  it('rechazada o pasada a marketing en Meta = no usable; Meta caída = error anotado, nada cambia', async () => {
    const m = mundo(META, { host: 'staging.tumbite.com' });
    const env = { DB: m.DB, ...m.extra } as unknown as Env;
    simularListaDeMeta([
      { name: 'divoox_driver_activado', language: 'es', status: 'APPROVED', category: 'MARKETING' },
      {
        name: 'divoox_driver_activado',
        language: 'en_US',
        status: 'REJECTED',
        category: 'UTILITY',
        rejected_reason: 'INVALID_FORMAT',
      },
    ]);
    const r = await sincronizarPlantillasMeta(env, m.DB);
    expect(r.faltan.length).toBe(PLANTILLAS_SEGUIDAS.length - 2);
    expect(plantillaUsable(await estadoDePlantilla(m.DB, PLANTILLAS_ACTIVADO.es))).toBe(false);
    const en = await estadoDePlantilla(m.DB, PLANTILLAS_ACTIVADO.en);
    expect(en.estado).toBe('REJECTED');
    expect(en.motivo).toBe('INVALID_FORMAT');
    simularListaDeMeta([], { falla: true });
    const caida = await sincronizarPlantillasMeta(env, m.DB);
    expect(caida.error).toMatch(/190/);
    expect((await estadoDePlantilla(m.DB, PLANTILLAS_ACTIVADO.en)).estado).toBe('REJECTED');
  });

  it('sin credenciales de Meta no llama a nadie', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const pedidas = simularListaDeMeta(aprobadasEnMeta);
    const r = await sincronizarPlantillasMeta({ DB: m.DB, ...m.extra } as unknown as Env, m.DB);
    expect(r.error).toBe('sin_credenciales');
    expect(pedidas).toHaveLength(0);
  });

  it('el reloj la corre cada hora y el panel al abrirse', async () => {
    const t = TAREAS_RELOJ.find((x) => x.nombre === 'plantillas_whatsapp');
    expect(t?.cada).toBe('hora');
    const m = mundo(META, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    simularListaDeMeta(aprobadasEnMeta);
    const r = await m.llamar('GET', '/datos/admin/camila/whatsapp', undefined, admin.token);
    expect(r.estado).toBe(200);
    expect(plantillaUsable(await estadoDePlantilla(m.DB, PLANTILLAS_ACTIVADO.es))).toBe(true);
    const b = await m.llamar(
      'POST',
      '/datos/admin/camila/whatsapp/plantillas/sincronizar',
      {},
      admin.token,
    );
    expect(b.estado, JSON.stringify(b.datos)).toBe(200);
  });

  it('el activado que se quedó sin su WhatsApp lo recibe después de sincronizar, una sola vez', async () => {
    const m = mundo(META, { host: 'staging.tumbite.com' });
    const env = { DB: m.DB, ...m.extra } as unknown as Env;
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
    expect((await abrirCaracas({ m, admin, cliente })).estado).toBe(201);
    const rep = await m.cuenta('repartidor', 'Marina Ejemplo');
    expect(
      (await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id }, rep.token)).estado,
    ).toBe(200);
    await m.DB.prepare(
      "UPDATE usuarios SET idioma = 'es', telefono = '+584121234567', telefono_verificado_en = datetime('now', '-1 hour') WHERE id = ?",
    )
      .bind(rep.id)
      .run();
    await m.DB.prepare(
      `INSERT INTO codigos_telefono (usuario_id, telefono, codigo_hash, intentos, enviados_hoy, canal, referencia)
       VALUES (?, '+584121234567', '-', 5, 1, 'whatsapp', 'wamid.codigo') ON CONFLICT(usuario_id) DO UPDATE SET canal = 'whatsapp'`,
    )
      .bind(rep.id)
      .run();
    await guardarAjustesWhatsappFalta(m.DB, {
      ...AJUSTES_WHATSAPP_FALTA_DE_FABRICA,
      paises: { VE: true },
    });
    await m.DB.prepare(
      "UPDATE repartidores SET activacion_avisada_en = datetime('now', '-2 hours') WHERE usuario_id = ?",
    )
      .bind(rep.id)
      .run();
    const enviados: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/message_templates'))
        return new Response(JSON.stringify({ data: aprobadasEnMeta }), { status: 200 });
      if (u.includes('/messages') && init?.method === 'POST') {
        enviados.push(
          (JSON.parse(String(init.body)) as { template: { name: string } }).template.name,
        );
        return new Response(JSON.stringify({ messages: [{ id: 'wamid.activado1' }] }), {
          status: 200,
        });
      }
      return new Response('{}', { status: 200 });
    });
    // Plantilla todavía «pendiente» en la base: no sale nada.
    expect(await activadosSinWhatsapp(env, m.DB)).toBe(0);
    expect(enviados).toHaveLength(0);
    await sincronizarPlantillasMeta(env, m.DB);
    expect(await activadosSinWhatsapp(env, m.DB)).toBe(1);
    expect(enviados).toEqual(['divoox_driver_activado']);
    expect(await activadosSinWhatsapp(env, m.DB)).toBe(0);
    expect(enviados).toHaveLength(1);
  });
  it('C-ALTA-EQUIPO-PLANTILLA: la bienvenida del alta no habla de códigos (Meta la rechazó como de verificación) y va con nombre y servicios', async () => {
    // Meta rechazó «divoox_driver_alta_equipo» con INCORRECT_CATEGORY: decía «te mandamos un código»
    // y llevaba el celular como variable. La nueva tiene otro nombre y las mismas dos variables que
    // «activado» (nombre y servicios).
    for (const def of Object.values(PLANTILLAS_ALTA_EQUIPO)) {
      expect(def.nombre).toBe('divoox_driver_alta_equipo_2');
      expect(def.cuerpo).not.toMatch(/c[oó]digo|code|contrase|password|verific/i);
      expect(def.cuerpo).not.toMatch(/\+\d/);
      expect(def.ejemplos).toHaveLength(2);
      expect(def.ejemplos[1]).not.toMatch(/\d/);
    }
    const m = mundo(META, { host: 'staging.tumbite.com' });
    const env = { DB: m.DB, ...m.extra } as unknown as Env;
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
    expect((await abrirCaracas({ m, admin, cliente })).estado).toBe(201);
    const rep = await m.cuenta('repartidor', 'Marina Ejemplo');
    expect(
      (await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id }, rep.token)).estado,
    ).toBe(200);
    await m.DB.prepare(
      "UPDATE usuarios SET idioma = 'es', telefono = '+584121234567', alta_equipo_por = ? WHERE id = ?",
    )
      .bind(admin.id, rep.id)
      .run();
    await guardarAjustesWhatsappFalta(m.DB, {
      ...AJUSTES_WHATSAPP_FALTA_DE_FABRICA,
      paises: { VE: true },
    });
    await m.DB.prepare(
      "UPDATE repartidores SET activacion_avisada_en = datetime('now', '-2 hours') WHERE usuario_id = ?",
    )
      .bind(rep.id)
      .run();
    const enviados: { name: string; params: string[] }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/message_templates'))
        return new Response(JSON.stringify({ data: aprobadasEnMeta }), { status: 200 });
      if (u.includes('/messages') && init?.method === 'POST') {
        const t = (
          JSON.parse(String(init.body)) as {
            template: { name: string; components: { parameters: { text: string }[] }[] };
          }
        ).template;
        enviados.push({ name: t.name, params: t.components[0]!.parameters.map((p) => p.text) });
        return new Response(JSON.stringify({ messages: [{ id: 'wamid.alta1' }] }), {
          status: 200,
        });
      }
      return new Response('{}', { status: 200 });
    });
    await sincronizarPlantillasMeta(env, m.DB);
    expect(await activadosSinWhatsapp(env, m.DB)).toBe(1);
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.name).toBe('divoox_driver_alta_equipo_2');
    expect(enviados[0]!.params[0]).toBe('Marina');
    expect(enviados[0]!.params[1]).not.toMatch(/\d/);
  });
});

describe('C-WHATSAPP-PEDIDOS · el servidor sigue en Meta las plantillas de los avisos', () => {
  it('cada plantilla de aviso está en la lista que sincroniza y que lee el aviso de Meta', async () => {
    const { PLANTILLAS_AVISOS } = await import('./whatsappPlantillasAvisos');
    for (const p of PLANTILLAS_AVISOS)
      expect(
        PLANTILLAS_SEGUIDAS.some((d) => d.nombre === p.nombre && d.idioma === p.idioma),
        `${p.nombre}:${p.idioma}`,
      ).toBe(true);
  });
});
