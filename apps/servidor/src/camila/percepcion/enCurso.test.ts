import { describe, expect, it, vi } from 'vitest';
// Va primero: carga el servidor entero en el orden que evita el ciclo de sus rutas.
import { ENCENDIDO, dijo, escenario, modelo, motor, simularMeta } from './pruebas/escenario';
import { audioDePrueba } from './pruebas/audios';
import { formatoDeChat } from '../formatoChat';
import { usarModeloCamila } from '../modelo';
import { pendientesJuntos } from '../rafaga';
import type { Transcripcion } from './transcriptor';
import {
  NO_LLEGUE_A_CONTESTAR,
  SIGUE_MS,
  TOMAS_MAX,
  VUELTAS,
  apuntarAudio,
  atenderAudio,
  retomarAudios,
} from './enCurso';
import type { Env } from '../../env';

/**
 * C-CAMILA-AUDIO-SIN-ESPERA (27 dic 2026) — todos los países. El aviso de una nota de voz se contesta
 * enseguida; lo que se corta a la mitad se retoma, sin contestar dos veces ni pagar dos veces lo ya oído.
 */
const VOZ = { 'media-voz': { bytes: audioDePrueba('es-no-me-cae-la-carrera') } };
const nota = {
  id: 'wamid.voz',
  type: 'audio',
  audio: { id: 'media-voz', mime_type: 'audio/ogg; codecs=opus', voice: true },
};
const DICE = 'La aplicación se me queda en blanco cuando abro el mapa.';
const TEXTO = 'es un Samsung y pasa desde ayer';
const RESPONDE = 'Lo reviso contigo.';

async function armar(extra: Record<string, unknown> = {}) {
  const s = await escenario({ ...ENCENDIDO, ...extra });
  const meta = simularMeta(VOZ);
  modelo(RESPONDE);
  const env = { ...s.m.extra, DB: s.m.DB } as unknown as Env;
  const estado = async () =>
    (
      await s.m.DB.prepare(
        "SELECT estado FROM whatsapp_entrantes WHERE wamid = 'wamid.voz'",
      ).first<{ estado: string }>()
    )?.estado;
  /** Pasan cuatro minutos: la reserva del trabajo cortado ya venció. */
  const pasanMinutos = () =>
    s.m.DB.prepare(
      "UPDATE whatsapp_en_curso SET reservado_en = datetime('now', '-4 minutes'), creado_en = datetime('now', '-5 minutes')",
    ).run();
  const de = async (autor: string) => (await s.hilo()).filter((x) => x.autor === autor);
  const apuntado = async (tomas: number) => {
    const p = await s.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(s.rep.id)
      .first<{ id: string }>();
    await apuntarAudio(s.m.DB, {
      wamid: 'wamid.voz',
      personaId: p!.id,
      mediaId: 'media-voz',
      marca: '(mandó un audio)',
    });
    await s.m.DB.prepare('UPDATE whatsapp_en_curso SET tomas = ?').bind(tomas).run();
    await pasanMinutos();
  };
  /** El trabajo sigue aparte, como en producción: aquí queda lo que falta por terminar. */
  const aparte = () => {
    const trabajos: Promise<unknown>[] = [];
    s.m.usarContexto({
      waitUntil: (t: Promise<unknown>) => void trabajos.push(t),
      passThroughOnException: () => undefined,
    } as unknown as ExecutionContext);
    return trabajos;
  };
  return { ...s, meta, env, estado, pasanMinutos, de, apuntado, aparte };
}
/** Un motor que no contesta hasta que la prueba lo suelta; `llego` avisa que ya tiene el audio. */
function motorLento() {
  let soltar: (t: Transcripcion) => void = () => undefined;
  let avisar: () => void = () => undefined;
  const llego = new Promise<void>((r) => (avisar = r));
  const pedidos = motor(
    () =>
      new Promise<Transcripcion>((r) => {
        soltar = r;
        avisar();
      }),
  );
  return { pedidos, llego, soltar: (t: Transcripcion) => soltar(t) };
}

describe('C-CAMILA-AUDIO-SIN-ESPERA', () => {
  it('EL AVISO NO ESPERA: se contesta 200 mientras el motor oye, y el mensaje no queda «ok» hasta terminar', async () => {
    const s = await armar();
    const trabajos = s.aparte();
    const m = motorLento();
    expect((await s.entra([nota])).status).toBe(200);
    await m.llego;
    expect(s.meta.salidas).toHaveLength(0);
    expect(await s.estado()).toBe('en_curso');
    m.soltar(dijo(DICE));
    await Promise.all(trabajos);
    expect(s.meta.salidas).toHaveLength(1);
    expect(await s.estado()).toBe('ok');
    expect(await s.contar('whatsapp_en_curso')).toBe(0);
  });

  it('REINTENTO A LA VEZ: llega otra vez mientras se atiende, y el reloj pasa; se paga y se contesta una sola', async () => {
    const s = await armar();
    const trabajos = s.aparte();
    const m = motorLento();
    await s.entra([nota]);
    await m.llego;
    const intentos = async () =>
      (
        await s.m.DB.prepare('SELECT intentos FROM whatsapp_entrantes').first<{
          intentos: number;
        }>()
      )?.intentos;
    const antes = await intentos();
    expect((await s.entra([nota])).status).toBe(200);
    // Tres frenos, cada uno por su cuenta: el aviso no vuelve a entrar, el reloj no lo ve y la reserva no se toma.
    expect(await intentos()).toBe(antes);
    expect(await retomarAudios(s.env, s.m.DB)).toBe(0);
    expect(await atenderAudio(s.env, s.m.DB, 'wamid.voz')).toBe(false);
    m.soltar(dijo(DICE));
    await Promise.all(trabajos);
    expect(m.pedidos).toHaveLength(1);
    expect(s.meta.salidas).toHaveLength(1);
    expect(await s.de('persona')).toHaveLength(1);
  });

  it('C-CAMILA-AUDIO-CON-CASO: lo retoma el reloj y no se entiende: un caso con lo que contó, una sola frase', async () => {
    const s = await armar();
    await s.apuntado(1);
    await s.m.DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) SELECT 'm-problema', id, 'whatsapp', 'persona', 'no me aparece mi vehículo en la aplicación', datetime('now', '-20 minutes') FROM camila_personas WHERE usuario_id = ?",
    )
      .bind(s.rep.id)
      .run();
    motor(() => dijo(''));
    expect(await retomarAudios(s.env, s.m.DB)).toBe(1);
    expect(s.meta.salidas).toHaveLength(1);
    const { results } = await s.m.DB.prepare('SELECT motivo, resumen FROM camila_casos').all();
    expect(results).toMatchObject([
      { motivo: 'ayuda', resumen: expect.stringContaining('no me aparece') },
    ]);
  });

  it('CORTE A MITAD: el reloj lo retoma y contesta; el trabajo viejo perdió la reserva y no manda nada', async () => {
    const s = await armar();
    const trabajos = s.aparte();
    const viejo = motorLento();
    await s.entra([nota]);
    await viejo.llego;
    await s.pasanMinutos();
    motor(() => dijo(DICE));
    expect(await retomarAudios(s.env, s.m.DB)).toBe(1);
    expect(s.meta.salidas).toHaveLength(1);
    expect(await s.estado()).toBe('ok');
    viejo.soltar(dijo(DICE));
    await Promise.all(trabajos);
    expect(s.meta.salidas).toHaveLength(1);
    expect((await s.de('persona')).map((x) => x.texto)).toEqual([DICE]);
  });

  it('PIERDE LA RESERVA AL CONTESTAR: si otro lo tomó mientras pensaba, no guarda ni manda su respuesta', async () => {
    const s = await armar();
    motor(() => dijo(DICE));
    // Otro lo toma justo cuando su mensaje entra al hilo.
    await s.m.DB.prepare(
      "CREATE TRIGGER otro AFTER INSERT ON camila_mensajes WHEN NEW.autor = 'persona' BEGIN UPDATE whatsapp_en_curso SET reserva = 'otro'; END",
    ).run();
    await s.entra([nota]);
    expect(s.meta.salidas).toHaveLength(0);
    expect(await s.de('camila')).toHaveLength(0);
    expect(await s.contar('whatsapp_en_curso')).toBe(1);
  });

  it('FALLA TRAS TRANSCRIBIR: el reloj contesta con lo ya oído, sin pagar ni guardar otra vez', async () => {
    const s = await armar();
    const pedidos = motor(() => dijo(DICE));
    await s.m.DB.prepare(
      "CREATE TRIGGER corte BEFORE INSERT ON camila_mensajes WHEN NEW.autor = 'camila' BEGIN SELECT RAISE(ABORT, 'corte'); END",
    ).run();
    expect((await s.entra([nota])).status).toBe(200);
    expect(s.meta.salidas).toHaveLength(0);
    expect(await s.estado()).toBe('en_curso');
    await s.m.DB.prepare('DROP TRIGGER corte').run();
    expect(await retomarAudios(s.env, s.m.DB)).toBe(1);
    expect(pedidos).toHaveLength(1);
    expect((await s.de('persona')).map((x) => x.texto)).toEqual([DICE]);
    expect(s.meta.salidas).toHaveLength(1);
    expect(await s.estado()).toBe('ok');
  });

  it('TOPE DE INTENTOS: sin motor ni modelo, se le pide otra vez y queda UN caso para el equipo', async () => {
    const s = await armar();
    const pedidos = motor(() => dijo(DICE));
    const leido = modelo(RESPONDE);
    await s.apuntado(VUELTAS);
    expect(await retomarAudios(s.env, s.m.DB)).toBe(1);
    expect(pedidos).toHaveLength(0);
    expect(leido).toHaveLength(0);
    expect(s.meta.salidas).toEqual([formatoDeChat(NO_LLEGUE_A_CONTESTAR.es)]);
    expect(await s.contar('camila_casos')).toBe(1);
    // El equipo le contesta por donde escribió.
    expect(
      await s.m.DB.prepare('SELECT canal_ultimo FROM camila_personas WHERE usuario_id = ?')
        .bind(s.rep.id)
        .first(),
    ).toEqual({ canal_ultimo: 'whatsapp' });
    expect(await s.contar('whatsapp_en_curso')).toBe(0);
    expect(await retomarAudios(s.env, s.m.DB)).toBe(0);
    expect(s.meta.salidas).toHaveLength(1);
  });

  it('NI LA FRASE FIJA: el que agotó sus tomas se quita, queda en los errores y con su caso', async () => {
    const s = await armar();
    await s.apuntado(TOMAS_MAX);
    await retomarAudios(s.env, s.m.DB);
    expect(await s.contar('whatsapp_en_curso')).toBe(0);
    const e = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM errores_servidor WHERE ruta = 'whatsapp/audio'",
    ).first<{ n: number }>();
    expect(e!.n).toBe(1);
    expect(await s.contar('camila_casos')).toBe(1);
  });

  it('RESPUESTA GUARDADA Y CORTE: no se sabe si salió; no se manda otra vez y el equipo lo ve en un caso', async () => {
    const s = await armar();
    motor(() => dijo(DICE));
    await s.m.DB.prepare(
      "CREATE TRIGGER corte BEFORE DELETE ON whatsapp_en_curso BEGIN SELECT RAISE(ABORT, 'corte'); END",
    ).run();
    await s.entra([nota]);
    expect(s.meta.salidas).toHaveLength(1);
    await s.m.DB.prepare('DROP TRIGGER corte').run();
    expect(await retomarAudios(s.env, s.m.DB)).toBe(1);
    expect(s.meta.salidas).toHaveLength(1);
    expect(await s.contar('camila_casos')).toBe(1);
    expect(await s.contar('whatsapp_en_curso')).toBe(0);
  });

  it('OÍR TARDÓ: guarda lo oído, suelta la reserva sin gastar una vuelta y contesta el reloj', async () => {
    const s = await armar();
    const pedidos = motor(() => dijo(DICE));
    await s.apuntado(0);
    const horas = [0, SIGUE_MS + 1];
    expect(await atenderAudio(s.env, s.m.DB, 'wamid.voz', () => horas.shift() ?? 0)).toBe(true);
    expect(s.meta.salidas).toHaveLength(0);
    expect(
      await s.m.DB.prepare('SELECT oido, texto, tomas, reserva FROM whatsapp_en_curso').first(),
    ).toEqual({ oido: 1, texto: DICE, tomas: 0, reserva: null });
    expect(await retomarAudios(s.env, s.m.DB)).toBe(1);
    expect(pedidos).toHaveLength(1);
    expect(s.meta.salidas).toHaveLength(1);
  });

  it('AUDIO Y TEXTO A LA VEZ: escribe mientras se oye su audio; cada cosa recibe SU respuesta, una vez', async () => {
    const s = await armar();
    // Contesta distinto según lo que le llega: del audio (cuando ya se oyó) o solo del texto.
    usarModeloCamila(async (_env, p) => ({
      partes: [
        { text: JSON.stringify(p.turnos).includes(DICE) ? 'Sobre el mapa.' : 'Sobre el teléfono.' },
      ],
      entrada: 900,
      salida: 60,
    }));
    const trabajos = s.aparte();
    const m = motorLento();
    await s.entra([nota]);
    await m.llego;
    await s.entra([{ id: 'wamid.txt', type: 'text', text: { body: TEXTO } }]);
    expect(s.meta.salidas).toHaveLength(1);
    expect(s.meta.salidas[0]).toContain('Sobre el teléfono');
    m.soltar(dijo(DICE));
    await Promise.all(trabajos);
    expect(s.meta.salidas).toHaveLength(2);
    expect(s.meta.salidas[1]).toContain('Sobre el mapa');
    expect(await s.contar('whatsapp_en_curso')).toBe(0);
  });

  it('NUNCA LA MISMA DOS VECES: el reloj retoma el audio minutos después y no repite lo que ya le dijo', async () => {
    const s = await armar();
    motor(() => dijo(DICE));
    await s.entra([{ id: 'wamid.txt', type: 'text', text: { body: TEXTO } }]);
    expect(s.meta.salidas).toHaveLength(1);
    await s.m.DB.prepare(
      "UPDATE camila_mensajes SET creado_en = datetime('now', '-5 minutes')",
    ).run();
    await s.apuntado(1);
    expect(await retomarAudios(s.env, s.m.DB)).toBe(1);
    expect((await s.de('persona')).map((x) => x.texto)).toContain(DICE);
    expect(s.meta.salidas).toHaveLength(1);
    expect(await s.contar('whatsapp_en_curso')).toBe(0);
  });

  it('EL TEXTO QUE ESPERABA AL AUDIO: si el audio se cortó, al retomarlo se contesta también el texto', async () => {
    const s = await armar();
    motor(() => dijo(DICE));
    await s.apuntado(1);
    // El corte: el texto se calló porque entró el audio, y el audio (que no se pudo oír) no llegó a contestarse.
    await s.m.DB.prepare("UPDATE whatsapp_en_curso SET oido = 1, mensaje_id = 'm-audio'").run();
    for (const [id, texto] of [
      ['m-texto', TEXTO],
      ['m-audio', '(mandó un audio)'],
    ])
      await s.m.DB.prepare(
        `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
         SELECT ?, persona_id, 'whatsapp', 'persona', ?, datetime('now', '-5 minutes') FROM whatsapp_en_curso`,
      )
        .bind(id, texto)
        .run();
    const persona = (await s.m.DB.prepare('SELECT persona_id AS id FROM whatsapp_en_curso').first<{
      id: string;
    }>())!.id;
    // Un mensaje de texto sigue juntando solo lo de los últimos tres minutos.
    expect(await pendientesJuntos(s.m.DB, persona, 'whatsapp')).toBe('');
    const leido = modelo(RESPONDE);
    expect(await retomarAudios(s.env, s.m.DB)).toBe(1);
    expect(leido.length).toBeGreaterThan(0);
    expect(s.meta.salidas).toHaveLength(1);
    expect(s.meta.salidas[0]).toContain(RESPONDE);
  });

  it('NO SALE EL ENVÍO: la respuesta no llegó a WhatsApp y el equipo lo ve en un caso', async () => {
    const s = await armar();
    motor(() => dijo(DICE));
    const conMeta = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) =>
      String(url).includes('graph.facebook.com') && init?.method === 'POST'
        ? new Response(JSON.stringify({ error: { code: 131000, message: 'no salió' } }), {
            status: 400,
          })
        : conMeta(url, init),
    );
    await s.entra([nota]);
    expect(s.meta.salidas).toHaveLength(0);
    expect(await s.contar('camila_casos')).toBe(1);
    expect(await s.contar('whatsapp_en_curso')).toBe(0);
  });

  it('INSISTE Y NO SE ENTIENDE: la frase no se repite, se abre UN caso y el tercero se suma a ese', async () => {
    const s = await armar();
    motor(() => Promise.reject(new Error('el motor no contesta')));
    await s.entra([nota]);
    expect(s.meta.salidas).toHaveLength(1);
    expect(await s.contar('camila_casos')).toBe(0);
    await s.entra([{ ...nota, id: 'wamid.voz2' }]);
    expect(await s.contar('camila_casos')).toBe(1);
    await s.entra([{ ...nota, id: 'wamid.voz3' }]);
    expect(await s.contar('camila_casos')).toBe(1);
    expect(s.meta.salidas).toHaveLength(1);
  });

  it('YA TENÍA CASOS: el audio se suma al más nuevo, sin tapar que es de Flex, y Camila ya no lo cierra sola', async () => {
    const s = await armar();
    motor(() => Promise.reject(new Error('el motor no contesta')));
    await s.entra([nota]);
    for (const [id, resumen, hace] of [
      ['c-viejo', 'Pregunta por su saldo', '-2 hours'],
      ['c-nuevo', 'Flex · Pregunta por su paquete', '-1 hours'],
    ])
      await s.m.DB.prepare(
        "INSERT INTO camila_casos (id, persona_id, resumen, motivo, creado_en) SELECT ?, id, ?, 'no_supo', datetime('now', ?) FROM camila_personas WHERE usuario_id = ?",
      )
        .bind(id, resumen, hace, s.rep.id)
        .run();
    await s.entra([{ ...nota, id: 'wamid.voz2' }]);
    const { results } = await s.m.DB.prepare(
      'SELECT id, resumen, motivo FROM camila_casos ORDER BY creado_en',
    ).all();
    expect(results).toEqual([
      { id: 'c-viejo', resumen: 'Pregunta por su saldo', motivo: 'no_supo' },
      {
        id: 'c-nuevo',
        resumen: expect.stringMatching(/^Flex · Pregunta por su paquete · Audio sin contestar: /),
        motivo: 'ayuda',
      },
    ]);
  });

  it.each([
    ['cancelar', 'el formulario'],
    ['04121234567', 'el dato suelto'],
  ])('NO AVANZA DOS VECES: «%s» ya pasó por %s en la vuelta cortada', async (texto) => {
    const s = await armar();
    await s.apuntado(1);
    await s.m.DB.prepare(
      "INSERT INTO camila_formularios (persona_id, tipo, campo, datos_json) SELECT persona_id, 'postulacion', 'documento', '{\"_idioma\":\"es\"}' FROM whatsapp_en_curso",
    ).run();
    if (texto !== 'cancelar') await s.m.DB.prepare('DELETE FROM camila_formularios').run();
    await s.m.DB.prepare('UPDATE whatsapp_en_curso SET oido = 1, texto = ?').bind(texto).run();
    await s.m.DB.prepare(
      `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
       SELECT mensaje_id, persona_id, 'whatsapp', 'persona', texto, datetime('now', '-5 minutes') FROM whatsapp_en_curso`,
    ).run();
    expect(await retomarAudios(s.env, s.m.DB)).toBe(1);
    expect(await s.contar('camila_formularios')).toBe(texto === 'cancelar' ? 1 : 0);
    const dichas = await s.de('camila');
    expect(dichas).toHaveLength(1);
    expect(dichas[0]!.herramienta ?? '').not.toMatch(/^(dato_suelto|formulario)/);
  });

  it('NI CON LA FOTO DE AL LADO: «ahí está» tras una foto no vuelve a pasar por los documentos al retomarse', async () => {
    const s = await armar();
    await s.apuntado(1);
    await s.m.DB.prepare("UPDATE whatsapp_en_curso SET oido = 1, texto = 'ahí está'").run();
    for (const [id, texto] of [
      ['m-foto', '(mandó una foto)'],
      [null, 'ahí está'],
    ])
      await s.m.DB.prepare(
        `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
         SELECT COALESCE(?, mensaje_id), persona_id, 'whatsapp', 'persona', ?, datetime('now', '-5 minutes') FROM whatsapp_en_curso`,
      )
        .bind(id, texto)
        .run();
    expect(await retomarAudios(s.env, s.m.DB)).toBe(1);
    const dichas = await s.de('camila');
    expect(dichas).toHaveLength(1);
    expect(dichas[0]!.texto).toContain(RESPONDE);
  });

  it('VARIOS SEGUIDOS: el reloj retoma tres en una vuelta y la persona recibe una sola respuesta', async () => {
    const s = await armar();
    const oidos = ['Se queda en blanco.', 'Pasa con el mapa.', 'Desde ayer.'];
    let n = 0;
    motor(() => dijo(oidos[n++ % oidos.length]!));
    await s.apuntado(1);
    for (const otro of ['wamid.voz2', 'wamid.voz3'])
      await s.m.DB.prepare(
        `INSERT INTO whatsapp_en_curso (wamid, persona_id, media_id, mensaje_id, marca, tomas, reservado_en)
         SELECT ?1, persona_id, media_id, ?1, marca, tomas, reservado_en FROM whatsapp_en_curso WHERE wamid = 'wamid.voz'`,
      )
        .bind(otro)
        .run();
    expect(await retomarAudios(s.env, s.m.DB)).toBe(3);
    expect(await s.contar('whatsapp_en_curso')).toBe(0);
    expect((await s.de('persona')).map((x) => x.texto).sort()).toEqual([...oidos].sort());
    expect(s.meta.salidas).toHaveLength(1);
  });

  it('EL RELOJ lo retoma por su ruta, y sin nada pendiente no escribe', async () => {
    const s = await armar({ RELOJ_SECRETO: 'secreto-del-reloj-de-prueba' });
    motor(() => dijo(DICE));
    const cambios = async () =>
      (await s.m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>())!.n;
    const antes = await cambios();
    expect(await retomarAudios(s.env, s.m.DB)).toBe(0);
    expect(await cambios()).toBe(antes);
    await s.apuntado(0);
    const trabajos = s.aparte();
    await s.m.crudo('/datos/reloj', {
      method: 'POST',
      headers: { 'x-reloj-secreto': 'secreto-del-reloj-de-prueba' },
    });
    await Promise.all(trabajos);
    // Otra tarea del reloj también le puede escribir: se mira solo lo suyo.
    expect(s.meta.salidas.filter((x) => x.includes(RESPONDE))).toHaveLength(1);
    expect(await s.contar('whatsapp_en_curso')).toBe(0);
  });
});
