import { afterEach, describe, expect, it, vi } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import type { Env } from '../env';
import { conPermisoIaDelChat, mundo } from '../pruebas/ayuda';
import { textoBienvenida } from './bienvenida';
import { usarModeloCamila } from './modelo';
import { retomarTrasEquipo } from './retomarTrasEquipo';

/**
 * C-CAMILA-NADIE-SIN-RESPUESTA (27 dic 2026) — todos los países. Lo que quedaba sin respuesta: quien escribió
 * mientras el equipo tenía su conversación y nadie siguió, el equipo que no podía contestar porque lo último
 * era un aviso automático, y la respuesta que salía solo por correo sin que nadie lo supiera.
 */
const RESPUESTA = 'Abre Perfil y toca «Mis datos y vehículo» para cambiar tu foto.';
const PREGUNTA = '¿Y dónde cambio la foto de mi perfil?';

afterEach(() => {
  vi.unstubAllGlobals();
  usarModeloCamila(null);
  usarTransporteCorreo(null);
});

async function escenario({ canal = 'app', delModelo = RESPUESTA } = {}) {
  let consultas = 0;
  usarModeloCamila(async () => {
    consultas++;
    return { partes: [{ text: delModelo }], entrada: 900, salida: 60 };
  });
  usarTransporteCorreo(async () => new Response('{"success":true,"message_id":"m1"}'), {
    omitirDePrueba: false,
  });
  vi.stubGlobal('fetch', async () => new Response('{}'));
  const m = mundo({
    YAD_TOKEN: 'x'.repeat(40),
    ADMIN_CORREOS: 'equipo@windoce.com',
    DEEPSEEK_API_KEY: 'llave-de-prueba',
  });
  await conPermisoIaDelChat(m.DB);
  const rep = await m.cuenta('repartidor', 'Rafael Prueba');
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  await q('DELETE FROM camila_personas WHERE usuario_id = ?', rep.id);
  await q(
    `INSERT INTO camila_personas (id, usuario_id, nombre, idioma, canal_ultimo, mensajes, humano_hasta, humano_id, permiso_ia, permiso_ia_en)
     VALUES ('p1', ?, 'Rafael Prueba', 'es', ?, 3, datetime('now', '-10 minutes'), 'eq', 1, datetime('now'))`,
    rep.id,
    canal,
  );
  let n = 0;
  /** `hace` en horas. */
  const dice = (autor: string, texto: string, hace: number, herramienta: string | null = null) =>
    q(
      `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, herramienta, creado_en)
       VALUES (?, 'p1', ?, ?, ?, ?, datetime('now', '-${Math.round(hace * 60)} minutes'))`,
      `m${++n}`,
      canal,
      autor,
      texto,
      herramienta,
    );
  const env = { ...m.extra, DB: m.DB } as unknown as Env;
  return {
    m,
    q,
    dice,
    rep,
    admin,
    pasada: () => retomarTrasEquipo(env, m.DB),
    consultas: () => consultas,
    ultimo: () =>
      m.DB.prepare(
        "SELECT autor, texto FROM camila_mensajes WHERE persona_id = 'p1' ORDER BY rowid DESC LIMIT 1",
      ).first<{ autor: string; texto: string }>(),
    casos: async () =>
      (
        await m.DB.prepare(
          "SELECT motivo, resumen FROM camila_casos WHERE persona_id = 'p1' AND estado = 'abierto'",
        ).all<{ motivo: string; resumen: string }>()
      ).results,
  };
}

describe('C-CAMILA-NADIE-SIN-RESPUESTA · al pasar las 12 horas del equipo', () => {
  it('contesta lo que quedó escrito y no vuelve a escribir en la vuelta siguiente', async () => {
    const e = await escenario();
    await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
    await e.dice('persona', PREGUNTA, 11);
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 1, alEquipo: 0 });
    const u = await e.ultimo();
    expect(u?.autor).toBe('camila');
    expect(u?.texto).toContain('Mis datos y vehículo');
    expect(await e.casos()).toEqual([]);
    expect(await e.pasada()).toEqual({ mirados: 0, contestados: 0, alEquipo: 0 });
  });

  it.each(['aviso', 'aviso_trabada', 'registro:papeles', null])(
    'un aviso que salió solo después de la pregunta no cuenta como respuesta (%s)',
    async (marca) => {
      const e = await escenario();
      await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
      await e.dice('persona', PREGUNTA, 11);
      await e.dice('camila', 'Ana acaba de registrarse en tu equipo.', 5, marca);
      expect(await e.pasada()).toEqual({ mirados: 1, contestados: 1, alEquipo: 0 });
      expect((await e.ultimo())?.texto).toContain('Mis datos y vehículo');
    },
  );

  it.each([
    ['BAJA', 'baja_whatsapp', 'Listo, no te mandamos más avisos.'],
    ['Quiero los avisos', 'acuse_driver', 'Recibimos tu solicitud de avisos.'],
    ['(mandó una foto)', 'formulario', 'Recibí tu foto.'],
  ])(
    'lo que ya recibió su respuesta directa no se contesta otra vez (%s)',
    async (dijo, marca, r) => {
      const e = await escenario();
      await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
      await e.dice('persona', dijo, 11);
      await e.dice('camila', r, 11, marca);
      await e.dice('camila', 'Ana acaba de registrarse en tu equipo.', 5);
      expect(await e.pasada()).toEqual({ mirados: 1, contestados: 0, alEquipo: 0 });
      expect(e.consultas()).toBe(0);
      expect(await e.casos()).toEqual([]);
    },
  );

  it('una respuesta directa contesta SU mensaje, no la pregunta de antes', async () => {
    const e = await escenario();
    await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
    await e.dice('persona', PREGUNTA, 11);
    await e.dice('persona', '(mandó una foto)', 10);
    await e.dice('persona', '(mandó una foto)', 10);
    await e.dice('camila', 'Recibí tu foto.', 10, 'formulario');
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 1, alEquipo: 0 });
    expect((await e.ultimo())?.texto).toContain('Mis datos y vehículo');
  });

  it('preguntó y pidió la baja: Camila no le escribe; su pregunta queda con el equipo', async () => {
    const e = await escenario();
    await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
    await e.dice('persona', PREGUNTA, 11);
    await e.dice('persona', 'BAJA', 10);
    await e.dice('camila', 'Listo, no te mandamos más avisos.', 10, 'baja_whatsapp');
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 0, alEquipo: 1 });
    expect(e.consultas()).toBe(0);
    expect((await e.casos())[0]?.resumen).toContain(PREGUNTA);
  });

  it('vencidas las 12 horas ya le contestó en el chat: la vuelta de la hora no lo repite', async () => {
    const e = await escenario();
    await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
    const r = await e.m.llamar(
      'POST',
      '/datos/camila/mensaje',
      { texto: PREGUNTA, canal: 'app' },
      e.rep.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect((await e.ultimo())?.texto).toContain('Mis datos y vehículo');
    const antes = e.consultas();
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 0, alEquipo: 0 });
    expect(e.consultas()).toBe(antes);
    expect(await e.casos()).toEqual([]);
  });

  it('vencidas las 12 horas solo saludó: el saludo se contesta y la pregunta de antes sigue esperando', async () => {
    const e = await escenario();
    await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
    await e.dice('persona', PREGUNTA, 11);
    const chat = (texto: string) =>
      e.m.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'app' }, e.rep.token);
    expect((await chat('Hola')).estado).toBe(200);
    expect((await e.ultimo())?.texto).toContain('¿En qué te puedo ayudar?');
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 1, alEquipo: 0 });
    expect((await e.ultimo())?.texto).toContain('Mis datos y vehículo');
    // Una sola vez: la vuelta siguiente ya no encuentra nada.
    expect(await e.pasada()).toEqual({ mirados: 0, contestados: 0, alEquipo: 0 });
  });

  it('saludó y después repitió su pregunta: lo que Camila le contestó cubre todo', async () => {
    const e = await escenario();
    await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
    await e.dice('persona', PREGUNTA, 11);
    for (const texto of ['Hola', PREGUNTA])
      await e.m.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'app' }, e.rep.token);
    const antes = e.consultas();
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 0, alEquipo: 0 });
    expect(e.consultas()).toBe(antes);
  });

  it('en una ráfaga, una respuesta de verdad que termina con una cortesía cubre la pregunta', async () => {
    const e = await escenario();
    await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
    await e.dice('persona', PREGUNTA, 0.05);
    await e.dice('persona', 'ok', 0.05);
    await e.dice(
      'camila',
      'Entra a «Mis datos y vehículo».\n\nPerfecto. Si necesitas algo más, escríbeme.',
      0,
    );
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 0, alEquipo: 0 });
    expect(e.consultas()).toBe(0);
  });

  it('un aviso que sale después de vencer tampoco tapa la pregunta', async () => {
    const e = await escenario();
    await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
    await e.dice('persona', PREGUNTA, 11);
    const { mensajeDeCamila } = await import('./cerebro');
    const { personaPorId } = await import('./memoria');
    await mensajeDeCamila(
      { ...e.m.extra, DB: e.m.DB } as unknown as Env,
      e.m.DB,
      (await personaPorId(e.m.DB, 'p1'))!,
      'Ana acaba de registrarse en tu equipo.',
      ['app'],
    );
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 1, alEquipo: 0 });
  });

  it('lo que Camila ya había contestado antes de que el equipo la tomara no se contesta otra vez', async () => {
    const e = await escenario();
    await e.dice('persona', PREGUNTA, 14);
    await e.dice('camila', RESPUESTA, 13.9);
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 0, alEquipo: 0 });
  });

  it('si el equipo la toma mientras Camila piensa, ella no manda nada ni abre caso', async () => {
    const e = await escenario();
    await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
    await e.dice('persona', PREGUNTA, 11);
    usarModeloCamila(async () => {
      await e.q("UPDATE camila_personas SET humano_hasta = datetime('now', '+12 hours')");
      return { partes: [{ text: RESPUESTA }], entrada: 900, salida: 60 };
    });
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 0, alEquipo: 0 });
    expect((await e.ultimo())?.autor).toBe('persona');
    expect(await e.casos()).toEqual([]);
  });

  it('a quien solo dio las gracias no se le escribe ni se le abre caso', async () => {
    const e = await escenario();
    await e.dice('equipo', 'Listo, ya quedó.', 12.2);
    await e.dice('persona', 'Muchas gracias', 12);
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 0, alEquipo: 0 });
    expect((await e.ultimo())?.autor).toBe('persona');
    expect(await e.casos()).toEqual([]);
  });

  it('si lo último lo dijo el equipo, nadie espera', async () => {
    const e = await escenario();
    await e.dice('persona', PREGUNTA, 13);
    await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 0, alEquipo: 0 });
    expect(await e.casos()).toEqual([]);
  });

  it.each([
    ['un audio que nadie oyó', '(mandó un audio)'],
    ['el número que el equipo le pidió', '0412 000 0000'],
  ])('%s queda en un caso del equipo, sin contestar a ciegas', async (_n, texto) => {
    const e = await escenario();
    await e.dice('equipo', 'Mándame tu número, por favor.', 12.2);
    await e.dice('persona', texto, 11);
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 0, alEquipo: 1 });
    expect(e.consultas()).toBe(0);
    expect(await e.casos()).toHaveLength(1);
  });

  it('por WhatsApp, fuera de las 24 horas de Meta, no escribe: queda con el equipo', async () => {
    const e = await escenario({ canal: 'whatsapp' });
    await e.dice('equipo', 'Ya revisamos tu cuenta.', 27);
    await e.dice('persona', PREGUNTA, 26);
    expect(await e.pasada()).toEqual({ mirados: 1, contestados: 0, alEquipo: 1 });
    expect(await e.casos()).toHaveLength(1);
  });

  it('no toca la conversación que el equipo todavía tiene, ni la de solo personas, ni las viejas', async () => {
    for (const hasta of [
      "datetime('now', '+1 hours')",
      "'9999-12-31 00:00:00'",
      "datetime('now', '-7 hours')",
    ]) {
      const e = await escenario();
      await e.dice('equipo', 'Ya revisamos tu cuenta.', 12.2);
      await e.dice('persona', PREGUNTA, 11);
      await e.q(`UPDATE camila_personas SET humano_hasta = ${hasta} WHERE id = 'p1'`);
      expect((await e.pasada()).mirados).toBe(0);
      expect((await e.ultimo())?.autor).toBe('persona');
    }
  });

  it('corre sola en el reloj de cada hora', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    expect(readFileSync(join(__dirname, '../rutas/operacion.ts'), 'utf8')).toMatch(
      /nombre: 'camila_tras_equipo',[\s\S]{0,200}await retomarTrasEquipo\(env, db\)/,
    );
  });
});

describe('C-CAMILA-NADIE-SIN-RESPUESTA · lo que contesta el equipo', () => {
  it('se puede contestar aunque lo último sea un aviso automático, y el hilo dice por dónde salió', async () => {
    const e = await escenario({ canal: 'whatsapp' });
    await e.dice('persona', PREGUNTA, 40);
    await e.dice('camila', 'Actualiza Divoox Driver para seguir.', 30, 'aviso_trabada');
    const ruta = '/datos/admin/camila/hilos/p1';
    const r = await e.m.llamar(
      'POST',
      `${ruta}/responder`,
      { texto: 'Hola, te ayudo.' },
      e.admin.token,
    );
    expect(r.estado).toBe(200);
    // Más de 24 horas sin escribir y sin plantilla disponible: solo queda su correo.
    expect(r.datos).toMatchObject({ enviado: true, por: ['correo'] });
    const hilo = (await e.m.llamar('GET', ruta, undefined, e.admin.token)).datos as {
      mensajes: { autor: string; salio_por: string | null }[];
    };
    expect(hilo.mensajes.at(-1)).toMatchObject({ autor: 'equipo', salio_por: 'correo' });
    expect(hilo.mensajes[0]).toMatchObject({ autor: 'persona', salio_por: null });
  });

  it('si no salió por ningún lado, queda dicho', async () => {
    const e = await escenario({ canal: 'whatsapp' });
    usarTransporteCorreo(async () => new Response('{"success":false}', { status: 500 }), {
      omitirDePrueba: false,
    });
    await e.dice('persona', PREGUNTA, 40);
    const ruta = '/datos/admin/camila/hilos/p1';
    const r = await e.m.llamar('POST', `${ruta}/responder`, { texto: 'Hola.' }, e.admin.token);
    expect(r.datos).toMatchObject({ enviado: false, por: [] });
    const hilo = (await e.m.llamar('GET', ruta, undefined, e.admin.token)).datos as {
      mensajes: { salio_por: string | null }[];
    };
    expect(hilo.mensajes.at(-1)?.salio_por).toBe('no_salio');
  });
});

it('C-CAMILA-NADIE-SIN-RESPUESTA · la bienvenida no le habla de moto a quien todavía no dijo qué maneja', () => {
  for (const idioma of ['es', 'en'] as const)
    expect(textoBienvenida('Ana', idioma)).not.toMatch(/\bmoto(cicleta|rcycle)?\b/i);
});
