import { VERSION_AVISO_IA_FOTOS, marcaLineaIa } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../env';
import { PREGUNTA, enviado, escenario } from '../pruebas/soporteCamila';
import { type Persona, canalesParaElModelo, mensajePermitido } from './memoria';
import { usarModeloCamila } from './modelo';
import { retomarCasosDeCamila } from './retomarCasos';

/**
 * C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026, orden de Richard; condiciones del auditor de tiendas) — todos los
 * países. En Android el chat de Driver no pide permiso: una línea dice qué pasa al enviar, y su marca viaja con
 * CADA mensaje. Sin marca o en el iPhone rige lo de siempre; un «no» guardado de antes ya no frena a Android.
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

  it('la regla por mensaje: sin un «sí», de la app pasa solo el que lleva la marca', () => {
    const pasa = (permiso_app: number | null, herramienta: string | null, canal = 'app') =>
      mensajePermitido(canalesParaElModelo({ permiso_app } as Persona), { canal, herramienta });
    expect(pasa(null, MARCA)).toBe(true);
    expect(pasa(null, null)).toBe(false);
    expect(pasa(null, 'sin_respuesta')).toBe(false);
    expect(pasa(0, MARCA)).toBe(true);
    expect(pasa(0, null)).toBe(false);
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

describe('C-CAMILA-ANDROID-SIN-PERMISO: un «no» guardado de antes no deja a la persona sin respuesta en Android', () => {
  const NO: [string, (e: Escenario, id: string) => Promise<unknown>][] = [
    ['el «no» del chat', (e, id) => e.permiso(id, 0, null)],
    [
      'el «no» del aviso viejo del registro, que valía para todo',
      (e, id) =>
        e.m.DB.prepare(
          "INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?1, 0, 'aviso-2026-12-10/android/aviso') ON CONFLICT(conductor_id) DO UPDATE SET acepto = 0, texto_version = excluded.texto_version",
        )
          .bind(id)
          .run(),
    ],
  ];
  const constancia = async (e: Escenario, id: string) => [
    await e.guardado(id),
    await e.m.DB.prepare(
      'SELECT acepto, texto_version FROM verificacion_permiso_ia WHERE conductor_id = ?',
    )
      .bind(id)
      .first(),
  ];

  it.each(NO)('%s: con la línea a la vista contesta, y lo de antes no sale', async (_, decirNo) => {
    const e = await escenario();
    const u = await conductora(e);
    await decirNo(e, u.id);
    const guardado = await constancia(e, u.id);
    // Lo que escribió sin la línea sigue cerrado, también después.
    await desde(e, u.token, SECRETA, {});
    expect(e.llamadas).toHaveLength(0);
    await desde(e, u.token, PREGUNTA);
    expect(e.llamadas).toHaveLength(1);
    expect(enviado(e.llamadas)).toContain('Marina');
    expect(enviado(e.llamadas)).not.toContain('Topacio');
    expect(await marcas(e, u.id)).toEqual([null, MARCA]);
    // No se toca lo que tenía guardado: ni pasa a «sí» ni se borra. Las fotos siguen como las eligió.
    expect(await constancia(e, u.id)).toEqual(guardado);
  });

  it.each(NO)('%s: en el iPhone sigue cortando, aunque llegue una marca', async (_, decirNo) => {
    const e = await escenario();
    const u = await conductora(e);
    await decirNo(e, u.id);
    for (const extra of [{}, CON_LINEA]) await e.chat(u.token, SECRETA, 'app', extra, 'ios');
    expect(e.llamadas).toHaveLength(0);
    expect(await casos(e, u.id)).toEqual([{ motivo: 'sin_permiso_ia', estado: 'abierto' }]);
    // Ni sale después, cuando escribe desde Android con la línea.
    await desde(e, u.token, PREGUNTA);
    expect(e.llamadas).toHaveLength(1);
    expect(enviado(e.llamadas)).not.toContain('Topacio');
  });
});

describe('C-CAMILA-ANDROID-SIN-PERMISO: pedir una persona es con palabras, como antes', () => {
  it.each(['web', 'app'] as const)(
    'en %s: abre su caso y Camila sigue contestando lo demás; una marca de botón no cambia nada',
    async (canal) => {
      const e = await escenario();
      const u = await conductora(e);
      const extra = canal === 'app' ? CON_LINEA : {};
      await e.chat(
        u.token,
        'Quiero hablar con una persona',
        canal,
        { ...extra, soloPersonas: true },
        'android',
      );
      expect((await casos(e, u.id)).map((k) => k.motivo)).toEqual(['pide_persona']);
      const antes = e.llamadas.length;
      await e.chat(u.token, PREGUNTA, canal, extra, 'android');
      expect(e.llamadas.length).toBe(antes + 1);
    },
  );

  it('quien pide con sus palabras que no usen sus datos con IA sigue solo con personas, también con la línea', async () => {
    const e = await escenario();
    const u = await conductora(e);
    await desde(e, u.token, 'No quiero que usen mis datos con IA');
    await desde(e, u.token, PREGUNTA);
    expect(e.llamadas).toHaveLength(0);
    expect(await casos(e, u.id)).toEqual([{ motivo: 'solo_personas', estado: 'abierto' }]);
  });
});
