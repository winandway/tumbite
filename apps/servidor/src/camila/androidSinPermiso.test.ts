import { VERSION_AVISO_IA_FOTOS, marcaLineaIa } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { avisosSuperadmin } from '../campana';
import { usarTransporteCorreo } from '../correo';
import type { Env } from '../env';
import { PREGUNTA, enviado, escenario } from '../pruebas/soporteCamila';
import { type Persona, canalesParaElModelo, mensajePermitido } from './memoria';
import { usarModeloCamila } from './modelo';
import { resumenDiarioDeFallos } from '../rutas/camilaFallos';
import { numeroDeCaso } from './reportaConCaso';
import { retomarCasosDeCamila } from './retomarCasos';

/**
 * C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026, orden de Richard; condiciones del auditor de tiendas) — todos los
 * países. En Android el chat de Driver no pide permiso: una línea dice qué pasa al enviar, y su marca viaja con
 * CADA mensaje. Sin marca, en el iPhone o con un «no» guardado, rige lo de siempre.
 */
type Escenario = Awaited<ReturnType<typeof escenario>>;
const MARCA = marcaLineaIa('android');
const CON_LINEA = { avisoIa: MARCA };
const SECRETA = 'Topacio: ¿puedo llevar una nevera en la moto?';

const desde = (e: Escenario, token: string, texto: string, extra: object = CON_LINEA) =>
  e.chat(token, texto, 'app', extra, 'android');
const conductora = async (e: Escenario) => e.cuenta('repartidor', 'Marina Ejemplo');
const casos = async (e: Escenario, id: string) =>
  (
    await e.m.DB.prepare(
      `SELECT k.motivo, k.estado FROM camila_casos k JOIN camila_personas p ON p.id = k.persona_id
        WHERE p.usuario_id = ? ORDER BY k.creado_en, k.id`,
    )
      .bind(id)
      .all<{ motivo: string; estado: string }>()
  ).results;
const marcas = async (e: Escenario, id: string) =>
  (
    await e.m.DB.prepare(
      `SELECT m.herramienta FROM camila_mensajes m JOIN camila_personas p ON p.id = m.persona_id
        WHERE p.usuario_id = ? AND m.autor = 'persona' ORDER BY m.creado_en, m.rowid`,
    )
      .bind(id)
      .all<{ herramienta: string | null }>()
  ).results.map((x) => x.herramienta);

afterEach(() => {
  usarModeloCamila(null);
  usarTransporteCorreo(null);
  vi.unstubAllGlobals();
});

describe('C-CAMILA-ANDROID-SIN-PERMISO: con la línea a la vista, Camila contesta en Android', () => {
  it('contesta con su cuenta delante, guarda la marca con el mensaje y no guarda ningún permiso', async () => {
    const e = await escenario();
    const u = await conductora(e);
    await desde(e, u.token, PREGUNTA);
    expect(e.llamadas).toHaveLength(1);
    expect(enviado(e.llamadas)).toContain('Marina');
    expect(await marcas(e, u.id)).toEqual([MARCA]);
    expect((await e.guardado(u.id))?.permiso ?? null).toBeNull();
    expect(await casos(e, u.id)).toEqual([]);
    // Y el siguiente ve lo que se dijo antes, también si sigue por WhatsApp.
    await e.wa('¿Y con dos perros?');
    expect(enviado(e.llamadas.slice(-1))).toContain('perro grande');
  });

  it.each([
    ['la app de antes, sin marca', {}, 'android'],
    ['un iPhone con la marca de Android', CON_LINEA, 'ios'],
    ['un iPhone con una marca suya', { avisoIa: MARCA.replace('android', 'ios') }, 'ios'],
    ['una app que no dice su plataforma', CON_LINEA, ''],
    ['Android con la marca de la web', { avisoIa: marcaLineaIa('web') }, 'android'],
    ['una marca de otra versión', { avisoIa: 'linea-2026-11-23/android' }, 'android'],
  ])('%s: nada sale y lo atiende una persona', async (_caso, extra, aparato) => {
    const e = await escenario();
    const u = await conductora(e);
    await e.chat(u.token, SECRETA, 'app', extra, aparato);
    expect(e.llamadas).toHaveLength(0);
    expect(await marcas(e, u.id)).toEqual([null]);
    expect(await casos(e, u.id)).toEqual([{ motivo: 'sin_permiso_ia', estado: 'abierto' }]);
    // Tampoco sale después, por otro canal ni con la línea.
    await e.wa(PREGUNTA);
    await desde(e, u.token, '¿Y con dos perros?');
    expect(e.llamadas.length).toBeGreaterThanOrEqual(2);
    expect(enviado(e.llamadas)).not.toContain('Topacio');
    // Y su caso sigue abierto: Camila contestó otra cosa, no eso.
    expect(await casos(e, u.id)).toEqual([{ motivo: 'sin_permiso_ia', estado: 'abierto' }]);
  });

  it('quien dijo que no sigue con personas aunque su app ya traiga la línea, y su mensaje no guarda marca', async () => {
    const e = await escenario();
    const u = await conductora(e);
    await e.permiso(u.id, 0, null);
    const r = await desde(e, u.token, SECRETA);
    expect(e.llamadas).toHaveLength(0);
    expect(r.permisoIa).toBe(false);
    expect(await marcas(e, u.id)).toEqual([null]);
    await e.wa(PREGUNTA);
    expect(enviado(e.llamadas)).not.toContain('Topacio');
  });

  it('decir que no a la revisión de las FOTOS en Android no apaga el chat', async () => {
    const e = await escenario();
    const u = await conductora(e);
    const r = await e.m.llamar(
      'POST',
      '/datos/conductor/aviso-ia',
      { acepto: false, plataforma: 'android', aviso: VERSION_AVISO_IA_FOTOS },
      u.token,
    );
    expect(r.estado).toBe(200);
    await desde(e, u.token, PREGUNTA);
    expect(e.llamadas).toHaveLength(1);
  });

  it('lo que el equipo contestó a algo escrito sin la línea tampoco sale', async () => {
    const e = await escenario();
    const u = await conductora(e);
    await e.chat(u.token, SECRETA, 'app', {}, 'android');
    await e.m.DB.prepare(
      `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto)
        SELECT 'm-equipo', id, 'app', 'equipo', 'La nevera Topacio no cabe' FROM camila_personas WHERE usuario_id = ?`,
    )
      .bind(u.id)
      .run();
    await desde(e, u.token, PREGUNTA);
    expect(e.llamadas).toHaveLength(1);
    expect(enviado(e.llamadas)).not.toContain('Topacio');
  });

  it('la regla por mensaje: de la app pasa el que lleva la marca, y solo si la persona no contestó nada', () => {
    const pasa = (permiso_app: number | null, herramienta: string | null, canal = 'app') =>
      mensajePermitido(canalesParaElModelo({ permiso_app } as Persona), { canal, herramienta });
    expect(pasa(null, MARCA)).toBe(true);
    expect(pasa(null, null)).toBe(false);
    expect(pasa(null, 'sin_respuesta')).toBe(false);
    expect(pasa(0, MARCA)).toBe(false);
    expect(pasa(1, null)).toBe(true);
    for (const canal of ['web', 'whatsapp', 'correo']) expect(pasa(0, null, canal)).toBe(true);
  });

  it('la retoma de casos solo toma lo enviado con la línea', async () => {
    for (const [extra, sale] of [
      [CON_LINEA, 1],
      [{}, 0],
    ] as const) {
      const e = await escenario();
      const u = await conductora(e);
      // Lo de antes de la línea no se cuela junto con lo de después: la retoma une los mensajes.
      await desde(e, u.token, SECRETA, {});
      await desde(e, u.token, PREGUNTA, extra);
      const antes = e.llamadas.length;
      // Quedó un caso que Camila no supo; la respuesta de entonces se quita para que haya algo que retomar.
      await e.m.DB.prepare("DELETE FROM camila_mensajes WHERE autor = 'camila'").run();
      await e.m.DB.prepare('DELETE FROM camila_casos').run();
      await e.m.DB.prepare(
        `INSERT INTO camila_casos (id, persona_id, resumen, motivo, estado, creado_en)
          SELECT 'k-1', id, 'No supo', 'no_supo', 'abierto', datetime('now') FROM camila_personas WHERE usuario_id = ?`,
      )
        .bind(u.id)
        .run();
      await e.m.DB.prepare(
        "UPDATE camila_mensajes SET creado_en = datetime('now', '-2 hours')",
      ).run();
      await e.m.DB.prepare("UPDATE camila_casos SET creado_en = datetime('now', '-2 hours')").run();
      await retomarCasosDeCamila(
        { DB: e.m.DB, DEEPSEEK_API_KEY: 'llave-de-prueba' } as unknown as Env,
        e.m.DB,
      );
      expect(e.llamadas.length - antes).toBe(sale);
      expect(enviado(e.llamadas)).not.toContain('Topacio');
    }
  });
});

describe('C-CAMILA-ANDROID-SIN-PERMISO: «Prefiero que me atienda una persona» es de verdad', () => {
  it.each(['web', 'app'] as const)(
    'en %s: Camila deja de contestar y nada más sale',
    async (canal) => {
      const e = await escenario();
      const u = await conductora(e);
      const extra = canal === 'app' ? CON_LINEA : { avisoIa: marcaLineaIa('web') };
      const r = (await e.chat(
        u.token,
        'Quiero hablar con una persona',
        canal,
        { ...extra, soloPersonas: true },
        'android',
      )) as { respuesta: string | null; soloPersonas?: boolean };
      expect(r.soloPersonas).toBe(true);
      expect(r.respuesta).toMatch(/te atiende una persona de nuestro equipo/i);
      // No se le habla de IA: no lo preguntó.
      expect(r.respuesta).not.toMatch(/inteligencia artificial/i);
      expect(await casos(e, u.id)).toEqual([{ motivo: 'solo_personas', estado: 'abierto' }]);
      // Desde ahí, ni en ese chat, ni por WhatsApp, ni por correo.
      await e.chat(u.token, PREGUNTA, canal, extra, 'android');
      await e.wa(PREGUNTA);
      await e.correo(u.correo, PREGUNTA);
      expect(e.llamadas).toHaveLength(0);
      expect(await casos(e, u.id)).toHaveLength(1);
    },
  );

  it('escribir «quiero hablar con una persona» sin tocar el botón sigue como antes: caso, y Camila puede seguir', async () => {
    const e = await escenario();
    const u = await conductora(e);
    await e.chat(u.token, 'Quiero hablar con una persona', 'web');
    expect((await casos(e, u.id)).map((k) => k.motivo)).toEqual(['pide_persona']);
    await e.chat(u.token, PREGUNTA, 'web');
    expect(e.llamadas).toHaveLength(1);
  });
});

describe('C-CAMILA-ANDROID-SIN-PERMISO: «Prefiero que me atienda una persona» no depende de que alguien mire el panel', () => {
  const abiertos = async (e: Escenario, id: string) =>
    (
      await e.m.DB.prepare(
        `SELECT k.id, k.motivo, k.resumen FROM camila_casos k JOIN camila_personas p ON p.id = k.persona_id
          WHERE p.usuario_id = ? AND k.estado = 'abierto' ORDER BY k.creado_en`,
      )
        .bind(id)
        .all<{ id: string; motivo: string; resumen: string }>()
    ).results;
  const toca = async (e: Escenario, token: string, canal: 'web' | 'app') =>
    (await e.chat(
      token,
      'Quiero hablar con una persona',
      canal,
      { avisoIa: marcaLineaIa(canal === 'app' ? 'android' : 'web'), soloPersonas: true },
      'android',
    )) as { respuesta: string };
  const resumen = async (e: Escenario) => {
    const correos: { asunto: string; texto: string }[] = [];
    usarTransporteCorreo(
      async (_u, init) => {
        const c = JSON.parse(String(init.body)) as { subject: string; text: string };
        correos.push({ asunto: c.subject, texto: c.text });
        return new Response(JSON.stringify({ success: true, message_id: 'm1' }));
      },
      { omitirDePrueba: false },
    );
    const n = await resumenDiarioDeFallos(
      { ...e.m.extra, DB: e.m.DB, ADMIN_CORREO: 'equipo@windoce.com' } as never,
      e.m.DB,
    );
    return { n, correos };
  };

  it.each(['web', 'app'] as const)(
    '%s: caso con su número a la vista, uno solo aunque insista, en la campana y en el resumen',
    async (canal) => {
      const e = await escenario();
      const u = await conductora(e);
      const antes = (await avisosSuperadmin(e.m.DB, null)).filter((a) => a.tipo === 'camila');
      const r = await toca(e, u.token, canal);
      const [caso, ...mas] = await abiertos(e, u.id);
      expect(mas).toHaveLength(0);
      expect(r.respuesta).toContain(numeroDeCaso(caso!.id));
      // Insistir no abre otro ni ensucia el suyo, y le repite el mismo número.
      expect((await toca(e, u.token, canal)).respuesta).toContain(numeroDeCaso(caso!.id));
      expect(await abiertos(e, u.id)).toEqual([caso]);
      const campana = (await avisosSuperadmin(e.m.DB, null)).filter((a) => a.tipo === 'camila');
      expect(campana).toHaveLength(antes.length + 1);
      const { n, correos } = await resumen(e);
      expect(n).toBe(1);
      expect(correos[0]?.asunto).toContain('1 persona(s) esperan a alguien del equipo');
      expect(correos[0]?.texto).toContain(numeroDeCaso(caso!.id));
      expect(correos[0]?.texto).not.toContain('Marina');
    },
  );

  it('con un caso abierto de otro tema abre el suyo: es nuevo para la campana, y el otro queda como estaba', async () => {
    const e = await escenario();
    const u = await conductora(e);
    await e.chat(u.token, SECRETA, 'app', {}, 'android');
    const [viejo] = await abiertos(e, u.id);
    await e.m.DB.prepare(
      "UPDATE camila_casos SET creado_en = datetime('now', '-3 days') WHERE id = ?",
    )
      .bind(viejo!.id)
      .run();
    const r = await toca(e, u.token, 'app');
    const [otro, nuevo, ...mas] = await abiertos(e, u.id);
    expect(mas).toHaveLength(0);
    expect(otro).toEqual(viejo);
    expect(nuevo).toMatchObject({ motivo: 'solo_personas' });
    expect(r.respuesta).toContain(numeroDeCaso(nuevo!.id));
    const [primero] = (await avisosSuperadmin(e.m.DB, null)).filter((a) => a.tipo === 'camila');
    expect(Date.now() - Date.parse(primero!.en)).toBeLessThan(3_600_000);
  });

  it('sale del resumen cuando el equipo le contesta, y vuelve si escribe otra vez', async () => {
    const e = await escenario();
    const u = await conductora(e);
    await toca(e, u.token, 'app');
    await e.m.DB.prepare(
      "UPDATE camila_mensajes SET creado_en = datetime('now', '-2 hours')",
    ).run();
    await e.m.DB.prepare(
      `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
        SELECT 'm-equipo', id, 'app', 'equipo', 'Hola, te ayudo', datetime('now', '-1 hour') FROM camila_personas WHERE usuario_id = ?`,
    )
      .bind(u.id)
      .run();
    expect((await resumen(e)).n).toBe(0);
    await desde(e, u.token, '¿Sigues ahí? Todavía no puedo');
    expect((await resumen(e)).n).toBe(1);
  });

  it('una cuenta de prueba no entra en el resumen', async () => {
    const e = await escenario();
    const u = await conductora(e);
    await toca(e, u.token, 'app');
    await e.m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(u.id).run();
    expect((await resumen(e)).n).toBe(0);
  });
});

describe('C-CAMILA-ANDROID-SIN-PERMISO: el equipo quita el «no» cuando la persona lo pide', () => {
  const preparar = async () => {
    const e = await escenario();
    const u = await conductora(e);
    const admin = await e.m.cuenta('admin');
    const ficha = (await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(u.id)
      .first<string>('id'))!;
    const ruta = `/datos/admin/camila/hilos/${ficha}`;
    const quitar = (token = admin.token) =>
      e.m.llamar('POST', `${ruta}/quitar-no`, undefined, token);
    const ve = async () =>
      (await e.m.llamar('GET', ruta, undefined, admin.token)).datos.persona.noEnLaApp;
    return { e, u, admin, ficha, quitar, ve };
  };
  const aviso = async (e: Escenario, id: string) =>
    e.m.DB.prepare(
      'SELECT acepto, texto_version FROM verificacion_permiso_ia WHERE conductor_id = ?',
    )
      .bind(id)
      .first<{ acepto: number; texto_version: string }>();

  it('el «no» del chat: vuelve a contestarle en Android, no abre lo de antes y no es un «sí»', async () => {
    const { e, u, admin, ficha, quitar, ve } = await preparar();
    await e.permiso(u.id, 0, null);
    await desde(e, u.token, SECRETA);
    expect(await ve()).toBe(true);
    expect((await quitar(u.token)).estado).toBe(403);
    expect((await quitar()).estado).toBe(200);
    expect(await ve()).toBe(false);
    expect((await e.guardado(u.id))?.permiso ?? null).toBeNull();
    // En el iPhone todavía falta su permiso: nada sale.
    await e.chat(u.token, PREGUNTA, 'app', {}, 'ios');
    expect(e.llamadas).toHaveLength(0);
    await desde(e, u.token, PREGUNTA);
    expect(e.llamadas).toHaveLength(1);
    expect(enviado(e.llamadas)).not.toContain('Topacio');
    const nota = await e.m.DB.prepare(
      "SELECT actor_id, objeto, antes_json, creado_en FROM auditoria_admin WHERE accion = 'camila_quitar_no_app'",
    ).all<{ actor_id: string; objeto: string; antes_json: string; creado_en: string }>();
    expect(nota.results).toHaveLength(1);
    expect(nota.results[0]).toMatchObject({ actor_id: admin.id, objeto: ficha });
    expect(JSON.parse(nota.results[0]!.antes_json)).toMatchObject({ chat: 0 });
    expect(nota.results[0]!.creado_en).toBeTruthy();
    // Sin un «no», no hay nada que quitar ni que anotar.
    expect((await quitar()).estado).toBe(409);
  });

  it('el «no» viejo del registro, que valía para todo: se quita del chat y sigue para sus fotos', async () => {
    const { e, u, quitar, ve } = await preparar();
    await e.m.DB.prepare(
      "INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?1, 0, 'aviso-2026-12-10/android/aviso') ON CONFLICT(conductor_id) DO UPDATE SET acepto = 0, texto_version = excluded.texto_version",
    )
      .bind(u.id)
      .run();
    expect(await ve()).toBe(true);
    await desde(e, u.token, PREGUNTA);
    expect(e.llamadas).toHaveLength(0);
    expect((await quitar()).estado).toBe(200);
    expect(await ve()).toBe(false);
    await desde(e, u.token, PREGUNTA);
    expect(e.llamadas).toHaveLength(1);
    expect(await aviso(e, u.id)).toEqual({
      acepto: 0,
      texto_version: `${VERSION_AVISO_IA_FOTOS}/equipo/chat`,
    });
  });

  it('un «no» que era solo de las fotos no se toca ni enseña el botón', async () => {
    const { e, u, quitar, ve } = await preparar();
    await e.m.DB.prepare(
      'INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?1, 0, ?2) ON CONFLICT(conductor_id) DO UPDATE SET acepto = 0, texto_version = excluded.texto_version',
    )
      .bind(u.id, `${VERSION_AVISO_IA_FOTOS}/android/aviso`)
      .run();
    expect(await ve()).toBe(false);
    expect((await quitar()).estado).toBe(409);
    expect((await aviso(e, u.id))?.texto_version).toBe(`${VERSION_AVISO_IA_FOTOS}/android/aviso`);
  });
});
