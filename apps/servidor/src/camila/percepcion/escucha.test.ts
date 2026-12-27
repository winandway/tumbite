import { describe, expect, it } from 'vitest';
// Va primero: carga el servidor entero en el orden que evita el ciclo de sus rutas.
import {
  ENCENDIDO,
  dijo,
  escenario,
  loQueLeyo,
  modelo,
  motor,
  simularMeta,
} from './pruebas/escenario';
import { formatoDeChat } from '../formatoChat';
import { ESTADOS_BAJADOS, REGLAS_DE_MEDIOS, RESPUESTA_AUDIO, entender } from './escucha';
import { audioDePrueba, conDuracion } from './pruebas/audios';
import {
  GLOSARIO,
  MAX_AUDIO_MS,
  MOTOR_DE_FABRICA,
  MOTORES_ESCUCHA,
  TOPE_ESCUCHA_DIARIO_MICRO,
  costoEscuchaMicro,
  motorEncendido,
  tramosDeFichas,
  transcribir,
  usarMotorEscucha,
} from './transcriptor';
import type { Env } from '../../env';

/**
 * C-CAMILA-ESCUCHA (26 dic 2026, encargo de Richard, sección 4) — todos los países.
 * El recorrido de la nota de voz de WhatsApp, de punta a punta, con cada fallo distinguido. Meta y el
 * motor de transcripción van SIMULADOS: ninguna prueba le habla a un proveedor, y los audios son sintéticos.
 */
const nota = (id: string, media: string | null = 'media-voz') => ({
  id,
  type: 'audio',
  audio: { ...(media ? { id: media } : {}), mime_type: 'audio/ogg; codecs=opus', voice: true },
});
const VOZ = { 'media-voz': { bytes: audioDePrueba('es-no-me-cae-la-carrera') } };

describe('C-CAMILA-ESCUCHA: una nota de voz se entiende y se contesta', () => {
  it('ENTENDIDA: lo que dijo entra al hilo como su mensaje y Camila lo contesta, sin pedirle que lo escriba', async () => {
    const s = await escenario(ENCENDIDO);
    const meta = simularMeta(VOZ);
    const oido = motor(() => dijo('Estoy conectado desde la mañana y no me cae la carrera.'));
    const leido = modelo('Revisemos por qué no te llegan carreras.');
    await s.entra([nota('wamid.voz')]);

    const h = await s.hilo();
    expect(h[0]).toMatchObject({
      autor: 'persona',
      texto: 'Estoy conectado desde la mañana y no me cae la carrera.',
    });
    // El modelo leyó lo que dijo, no la marca de «mandó un audio».
    expect(loQueLeyo(leido.at(-1))).toContain('no me cae la carrera');
    expect(loQueLeyo(leido.at(-1))).not.toContain('mandó un audio');
    // Y lleva la regla de preguntar solo por lo que se oyó mal y de no inventar lo que no abrió.
    expect(leido.at(-1)!.sistema).toContain(REGLAS_DE_MEDIOS);
    expect(REGLAS_DE_MEDIOS).toContain('pregunta SOLO por ese dato');
    expect(REGLAS_DE_MEDIOS).toContain('NUNCA confirma que el dinero llegó');
    expect(meta.salidas.join('\n')).not.toMatch(/no podemos escuchar|escribes tu pregunta/);
    expect(meta.salidas.at(-1)).toContain('Revisemos por qué no te llegan carreras.');

    // El motor recibió el OGG tal cual y el glosario de Divoox en su idioma.
    expect(oido).toHaveLength(1);
    expect(oido[0]).toMatchObject({ formato: 'ogg-opus', idioma: 'es' });
    expect(oido[0]!.bytes.byteLength).toBe(VOZ['media-voz'].bytes.byteLength);
    expect(GLOSARIO.es).toContain('No me cae la carrera');

    // Su fila: recibido, bajado, medido, transcrito, con su costo.
    const [fila] = await s.medios();
    expect(fila).toMatchObject({
      tipo: 'audio',
      estado: 'transcrito',
      idioma: 'es',
      motor: 'transcribe-principal',
      bytes: VOZ['media-voz'].bytes.byteLength,
      dudosos: 0,
    });
    expect(fila!.duracion_ms).toBeGreaterThan(6_000);
    expect(fila!.microdolares).toBe(
      costoEscuchaMicro(MOTORES_ESCUCHA['transcribe-principal'], fila!.duracion_ms!),
    );
    expect(fila!.microdolares).toBeGreaterThan(0);
    // El equipo sigue pudiendo abrir el audio original desde el panel.
    expect(
      await s.m.DB.prepare(
        "SELECT COUNT(*) AS n FROM soporte_medios_wa WHERE tipo = 'audio'",
      ).first('n'),
    ).toBe(1);
  });

  it('EN INGLÉS: el audio de alguien que habla inglés se transcribe y se contesta en inglés', async () => {
    const s = await escenario(ENCENDIDO);
    await s.m.DB.prepare("UPDATE camila_personas SET idioma = 'en' WHERE usuario_id = ?")
      .bind(s.rep.id)
      .run();
    simularMeta({ 'media-voz': { bytes: audioDePrueba('en-cannot-go-online') } });
    const oido = motor(() =>
      dijo('The Driver app does not let me go online and I am not getting any trips.', 'english'),
    );
    const leido = modelo('Let us check why you cannot go online.');
    await s.entra([nota('wamid.en')]);
    expect(oido[0]).toMatchObject({ idioma: 'en' });
    expect(loQueLeyo(leido.at(-1))).toContain('does not let me go online');
    expect((await s.medios())[0]).toMatchObject({ estado: 'transcrito', idioma: 'en' });
  });

  it('JUNTO: el audio y el texto del mismo momento son UNA consulta con UNA respuesta', async () => {
    const s = await escenario({ ...ENCENDIDO, CAMILA_RAFAGA_MS: '250' });
    const meta = simularMeta(VOZ);
    motor(() => dijo('La aplicación se me queda en blanco cuando abro el mapa.'));
    const leido = modelo('Lo reviso contigo.');
    await Promise.all([
      s.entra([nota('wamid.voz')]),
      new Promise((r) => setTimeout(r, 60)).then(() =>
        s.entra([
          { id: 'wamid.txt', type: 'text', text: { body: 'es un Samsung y pasa desde ayer' } },
        ]),
      ),
    ]);
    const deCamila = (await s.hilo()).filter((x) => x.autor === 'camila');
    expect(deCamila).toHaveLength(1);
    expect(meta.salidas).toHaveLength(1);
    const ultimo = loQueLeyo(leido.at(-1));
    expect(ultimo).toContain('se me queda en blanco cuando abro el mapa');
    expect(ultimo).toContain('es un Samsung y pasa desde ayer');
  });

  it('DUDOSO: lo que se oyó mal va marcado y lo demás se usa (no se le pide repetir todo)', async () => {
    const s = await escenario(ENCENDIDO);
    simularMeta(VOZ);
    motor(() => ({
      texto: '',
      idioma: 'spanish',
      duracionMs: 6_700,
      segmentos: [
        {
          texto: ' Ya recargué y no me aparece el saldo.',
          logprob: -0.25,
          sinVoz: 0.02,
          compresion: 1.1,
        },
        { texto: ' fueron como veinte mil', logprob: -1.4, sinVoz: 0.2, compresion: 1.0 },
      ],
    }));
    const leido = modelo('¿De cuánto fue la recarga?');
    await s.entra([nota('wamid.voz')]);
    const h = await s.hilo();
    expect(h[0]!.texto).toBe('Ya recargué y no me aparece el saldo. [¿fueron como veinte mil?]');
    expect((await s.medios())[0]).toMatchObject({ estado: 'transcrito', dudosos: 1 });
    // Camila contestó a lo que sí se entendió (por sus reglas o por el modelo), no pidió repetir todo.
    expect(h.at(-1)).toMatchObject({ autor: 'camila' });
    expect(h.at(-1)!.texto).not.toMatch(/no podemos escuchar|mucho ruido|otra vez/);
    expect(leido.length).toBeLessThanOrEqual(1);
  });
});

describe('C-CAMILA-ESCUCHA: cada fallo se distingue y se le dice a la persona', () => {
  const unaRespuesta = async (s: Awaited<ReturnType<typeof escenario>>) =>
    (await s.hilo()).filter((x) => x.autor === 'camila').map((x) => x.texto);

  it('EL MOTOR ELEGIDO: con solo su nombre en el ajuste escucha con el proveedor del texto y su misma llave', async () => {
    const s = await escenario({ CAMILA_ESCUCHA_MOTOR: MOTOR_DE_FABRICA });
    simularMeta(VOZ);
    const usados: string[] = [];
    usarMotorEscucha(async (_env, m) => {
      usados.push(m.url);
      // Este motor solo devuelve el texto: sin tramos ni confianza.
      return {
        texto: 'No me cae la carrera desde ayer.',
        idioma: null,
        duracionMs: 6_700,
        segmentos: [],
      };
    });
    modelo('Vamos a revisarlo.');
    await s.entra([nota('wamid.voz')]);
    expect(usados).toEqual([MOTORES_ESCUCHA[MOTOR_DE_FABRICA].url]);
    expect(MOTORES_ESCUCHA[MOTOR_DE_FABRICA].llave).toBe('DEEPSEEK_API_KEY');
    expect((await s.hilo())[0]!.texto).toBe('No me cae la carrera desde ayer.');
    const [fila] = await s.medios();
    expect(fila).toMatchObject({ estado: 'transcrito', motor: MOTOR_DE_FABRICA, dudosos: 0 });
    // Precio de lista por minuto, hacia arriba: nunca cero.
    expect(fila!.microdolares).toBeGreaterThan(150);
    expect(fila!.microdolares).toBeLessThan(400);
  });

  it('EL MOTOR ELEGIDO: lo que ese motor no recibe (más de dos minutos) no se le manda', async () => {
    const s = await escenario({ CAMILA_ESCUCHA_MOTOR: MOTOR_DE_FABRICA });
    simularMeta({ 'media-largo': { bytes: conDuracion(VOZ['media-voz'].bytes, 150) } });
    const oido = motor(() => dijo('no'));
    await s.entra([nota('wamid.b', 'media-largo')]);
    expect(oido).toHaveLength(0);
    expect((await s.medios())[0]).toMatchObject({ estado: 'muy_largo' });
  });

  it('APAGADO (sin ajuste, aunque esté la llave del texto): el audio se baja y se mide igual, no se transcribe y se dice la verdad', async () => {
    const s = await escenario();
    const meta = simularMeta(VOZ);
    const oido = motor(() => dijo('no debería llegar aquí'));
    await s.entra([nota('wamid.voz')]);
    expect(oido).toHaveLength(0);
    expect(meta.bajados).toEqual(['media-voz']);
    const [fila] = await s.medios();
    expect(fila).toMatchObject({
      estado: 'apagado',
      motor: null,
      microdolares: 0,
      detalle: 'ogg-opus',
    });
    expect(fila!.duracion_ms).toBeGreaterThan(6_000);
    expect((await s.hilo())[0]!.texto).toBe('(mandó un audio)');
    expect(await unaRespuesta(s)).toEqual([formatoDeChat(RESPUESTA_AUDIO.apagado.es)]);
  });

  it('SOLO EL AUTORIZADO: otro motor de la lista no corre aunque tenga su ajuste y su llave', () => {
    usarMotorEscucha(null);
    const con = (id: string) =>
      motorEncendido({
        DEEPSEEK_API_KEY: 'llave-de-prueba',
        CAMILA_ESCUCHA_LLAVE: 'llave-de-prueba',
        CAMILA_ESCUCHA_MOTOR: id,
      } as Env)?.id ?? null;
    expect(Object.keys(MOTORES_ESCUCHA).filter(con)).toEqual(['voz-del-texto']);
  });

  it('un motor que no está en la lista cerrada es lo mismo que apagado', async () => {
    const s = await escenario({ ...ENCENDIDO, CAMILA_ESCUCHA_MOTOR: 'otro-motor-cualquiera' });
    simularMeta(VOZ);
    const oido = motor(() => dijo('no'));
    await s.entra([nota('wamid.voz')]);
    expect(oido).toHaveLength(0);
    expect((await s.medios())[0]).toMatchObject({ estado: 'apagado' });
    await expect(
      transcribir(
        {} as Env,
        { ...MOTORES_ESCUCHA['whisper-turbo-economico'], url: 'https://otro.example/v1' },
        {
          bytes: new Uint8Array(1),
          formato: 'ogg-opus',
          idioma: 'es',
        },
      ),
    ).rejects.toThrow(/no está permitido/);
  });

  it('NO LLEGÓ: el aviso vino sin archivo', async () => {
    const s = await escenario(ENCENDIDO);
    const meta = simularMeta(VOZ);
    await s.entra([nota('wamid.voz', null)]);
    expect(meta.bajados).toHaveLength(0);
    expect((await s.medios())[0]).toMatchObject({ estado: 'sin_archivo', bytes: null });
    expect(await unaRespuesta(s)).toEqual([formatoDeChat(RESPUESTA_AUDIO.sin_archivo.es)]);
  });

  it('NO SE DESCARGÓ: Meta ya no lo tiene, o Meta está caído; se anota cuál de las dos', async () => {
    const s = await escenario(ENCENDIDO);
    simularMeta({
      'media-caido': { estadoInfo: 503 },
      'media-a-medias': { bytes: VOZ['media-voz'].bytes, estadoArchivo: 500 },
    });
    const oido = motor(() => dijo('no'));
    await s.entra([nota('wamid.a', 'media-borrado')]);
    await s.entra([nota('wamid.b', 'media-caido')]);
    await s.entra([nota('wamid.c', 'media-a-medias')]);
    expect(oido).toHaveLength(0);
    expect((await s.medios()).map((f) => [f.estado, f.detalle])).toEqual([
      ['no_descargo', 'no_disponible'],
      ['no_descargo', 'temporal'],
      ['no_descargo', 'temporal'],
    ]);
    expect((await unaRespuesta(s))[0]).toBe(formatoDeChat(RESPUESTA_AUDIO.no_descargo.es));
  });

  it('NO SE TRANSCRIBIÓ: el motor falló; queda anotado con su motivo y se le pide mandarlo otra vez', async () => {
    const s = await escenario(ENCENDIDO);
    simularMeta(VOZ);
    motor(() => {
      throw new Error('el motor de escucha respondió 500');
    });
    await s.entra([nota('wamid.voz')]);
    expect((await s.medios())[0]).toMatchObject({
      estado: 'no_transcribio',
      detalle: 'el motor de escucha respondió 500',
      motor: 'transcribe-principal',
    });
    expect(await unaRespuesta(s)).toEqual([formatoDeChat(RESPUESTA_AUDIO.no_transcribio.es)]);
  });

  it('SE TRANSCRIBIÓ MAL: casi todo dudoso por el ruido; no se usa como cierto y se le pide repetir', async () => {
    const s = await escenario(ENCENDIDO);
    simularMeta({ 'media-voz': { bytes: audioDePrueba('es-recargue-con-ruido') } });
    motor(() => ({
      texto: '',
      idioma: 'spanish',
      duracionMs: 5_000,
      segmentos: [
        { texto: ' ya regalé un oso parece', logprob: -1.6, sinVoz: 0.3, compresion: 1.0 },
        { texto: ' hola', logprob: -0.3, sinVoz: 0.1, compresion: 1.0 },
      ],
    }));
    const leido = modelo();
    await s.entra([nota('wamid.voz')]);
    const [fila] = await s.medios();
    // Lo mal oído queda guardado para revisarlo, pero NO entra al hilo como si lo hubiera dicho.
    expect(fila).toMatchObject({ estado: 'entendido_mal', dudosos: 1 });
    expect(fila!.texto).toContain('[¿ya regalé un oso parece?]');
    expect((await s.hilo())[0]!.texto).toBe('(mandó un audio)');
    expect(leido).toHaveLength(0);
    expect(await unaRespuesta(s)).toEqual([formatoDeChat(RESPUESTA_AUDIO.entendido_mal.es)]);
  });

  it('SIN VOZ: silencio; la frase de relleno que inventa el motor no cuenta como dicha', async () => {
    const s = await escenario(ENCENDIDO);
    simularMeta({ 'media-voz': { bytes: audioDePrueba('silencio') } });
    motor(() => dijo('Subtítulos realizados por la comunidad de Amara.org'));
    await s.entra([nota('wamid.voz')]);
    expect((await s.medios())[0]).toMatchObject({ estado: 'sin_voz', texto: null });
    expect(await unaRespuesta(s)).toEqual([formatoDeChat(RESPUESTA_AUDIO.sin_voz.es)]);
    // Tampoco cuenta el glosario repetido ni un segmento marcado como sin voz.
    expect(
      entender(
        dijo(
          'Soporte de Divoox. Divoox Driver, Motodriver, Autodriver, Divoox Flex. No me cae la carrera. No me deja ponerme en línea.',
        ),
      ).estado,
    ).toBe('sin_voz');
    // Pero la misma frase dicha por una persona sí cuenta.
    expect(entender(dijo('Ya recargué y no me aparece.'))).toMatchObject({
      estado: 'transcrito',
      texto: 'Ya recargué y no me aparece.',
    });
    expect(
      entender({
        texto: '',
        idioma: null,
        duracionMs: 1,
        segmentos: [{ texto: 'gracias', logprob: -1.3, sinVoz: 0.9, compresion: 1 }],
      }).estado,
    ).toBe('sin_voz');
  });

  it('FORMATO y DURACIÓN: lo que no es audio, o dura más del tope, no se manda al motor', async () => {
    const s = await escenario(ENCENDIDO);
    simularMeta({
      'media-raro': { bytes: new TextEncoder().encode('<html>esto no es un audio</html>') },
      'media-largo': { bytes: conDuracion(VOZ['media-voz'].bytes, MAX_AUDIO_MS / 1000 + 30) },
      'media-pesado': { bytes: VOZ['media-voz'].bytes, pesa: 9 * 1024 * 1024 },
    });
    const oido = motor(() => dijo('no'));
    await s.entra([nota('wamid.a', 'media-raro')]);
    await s.entra([nota('wamid.b', 'media-largo')]);
    await s.entra([nota('wamid.c', 'media-pesado')]);
    expect(oido).toHaveLength(0);
    expect((await s.medios()).map((f) => f.estado)).toEqual(['formato', 'muy_largo', 'grande']);
    expect(await unaRespuesta(s)).toEqual([
      formatoDeChat(RESPUESTA_AUDIO.formato.es),
      formatoDeChat(RESPUESTA_AUDIO.muy_largo.es),
      formatoDeChat(RESPUESTA_AUDIO.grande.es),
    ]);
  });

  it('TOPE EN CÓDIGO: con el gasto del día en su tope no se llama al motor', async () => {
    const s = await escenario(ENCENDIDO);
    simularMeta(VOZ);
    const oido = motor(() => dijo('no'));
    await s.m.DB.prepare(
      "INSERT INTO camila_medios (id, persona_id, canal, tipo, estado, microdolares) VALUES ('viejo', 'otra-persona', 'whatsapp', 'audio', 'transcrito', ?)",
    )
      .bind(TOPE_ESCUCHA_DIARIO_MICRO)
      .run();
    await s.entra([nota('wamid.voz')]);
    expect(oido).toHaveLength(0);
    expect((await s.medios()).at(-1)).toMatchObject({ estado: 'tope', microdolares: 0 });
    expect(await unaRespuesta(s)).toEqual([formatoDeChat(RESPUESTA_AUDIO.tope.es)]);
    // El tope del día es de centavos: aun con el motor más caro de la lista, alcanza para más de una hora.
    expect(TOPE_ESCUCHA_DIARIO_MICRO).toBeLessThanOrEqual(1_000_000);
  });

  it('SOLO PERSONAS: quien pidió que no se usen sus datos con IA no tiene su audio en ningún motor', async () => {
    const s = await escenario(ENCENDIDO);
    await s.m.DB.prepare(
      "UPDATE camila_personas SET humano_hasta = '9999-12-31' WHERE usuario_id = ?",
    )
      .bind(s.rep.id)
      .run();
    const meta = simularMeta(VOZ);
    const oido = motor(() => dijo('no'));
    await s.entra([nota('wamid.voz')]);
    expect(meta.bajados).toHaveLength(0);
    expect(oido).toHaveLength(0);
    expect((await s.medios())[0]).toMatchObject({ estado: 'solo_personas' });
  });

  it('un audio bien oído que nombra una página o dice «gracias por ver» en una frase larga NO se descarta', () => {
    const uno = (texto: string) => entender({ texto, idioma: null, duracionMs: 1, segmentos: [] });
    expect(
      uno('Me registré en divoox.com con mi correo marina@ejemplo.com y no me llega el código.'),
    ).toMatchObject({ estado: 'transcrito' });
    expect(
      uno(
        'Gracias por ver mi caso, lo que pasa es que el conductor nunca llegó y me cobraron igual.',
      ),
    ).toMatchObject({ estado: 'transcrito' });
    expect(uno('How do I subscribe to Plus?')).toMatchObject({ estado: 'transcrito' });
    expect(uno('Gracias por ver mi caso, no me llega el código.')).toMatchObject({
      estado: 'transcrito',
    });
    // El relleno corto que un motor inventa sobre silencio sí se descarta.
    expect(uno('Gracias por ver el video.')).toMatchObject({ estado: 'sin_voz' });
  });

  it('SOLO PERSONAS en OTRA ficha suya (la de su correo): su audio tampoco sale al motor', async () => {
    const s = await escenario(ENCENDIDO);
    await s.m.DB.prepare('UPDATE camila_personas SET correo = NULL WHERE usuario_id = ?')
      .bind(s.rep.id)
      .run();
    // La ficha del correo es suya porque su cuenta confirmó ese correo.
    await s.m.DB.prepare(
      "UPDATE usuarios SET correo_canonico = 'marina.audio@ejemplo.test', correo_confirmado_en = datetime('now') WHERE id = ?",
    )
      .bind(s.rep.id)
      .run();
    await s.m.DB.prepare(
      "INSERT INTO camila_personas (id, correo, humano_hasta) VALUES ('ficha-de-su-correo', 'marina.audio@ejemplo.test', '9999-12-31')",
    ).run();
    const meta = simularMeta(VOZ);
    const oido = motor(() => dijo('no'));
    await s.entra([nota('wamid.voz')]);
    expect(oido).toHaveLength(0);
    expect(meta.bajados).toHaveLength(0);
    expect((await s.medios())[0]).toMatchObject({ estado: 'solo_personas' });
  });

  it('LA BASE FALLA al anotar: el mensaje entra igual al hilo y el motor no se llama (no se paga sin contar)', async () => {
    const s = await escenario(ENCENDIDO);
    await s.m.DB.prepare('DROP TABLE camila_medios').run();
    simularMeta(VOZ);
    const oido = motor(() => dijo('no debería llegar aquí'));
    modelo();
    const r = await s.entra([nota('wamid.voz')]);
    expect(r.status).toBe(200);
    expect(oido).toHaveLength(0);
    expect((await s.hilo())[0]).toMatchObject({ autor: 'persona', texto: '(mandó un audio)' });
  });

  it('IA APAGADA en el panel: la escucha también queda apagada y no se llama al motor', async () => {
    const s = await escenario(ENCENDIDO);
    await s.m.DB.prepare(
      "INSERT INTO config (clave, valor) VALUES ('camila', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor",
    )
      .bind(JSON.stringify({ ia: false }))
      .run();
    simularMeta(VOZ);
    const oido = motor(() => dijo('no'));
    await s.entra([nota('wamid.voz')]);
    expect(oido).toHaveLength(0);
    expect((await s.medios())[0]).toMatchObject({ estado: 'apagado', microdolares: 0 });
  });

  it('EL GASTO SE ANOTA ANTES de llamar al motor: mientras transcribe, la fila ya cuenta para el tope', async () => {
    const s = await escenario(ENCENDIDO);
    simularMeta(VOZ);
    let enCurso: { estado: string; microdolares: number; motor: string | null }[] = [];
    usarMotorEscucha(async () => {
      enCurso = await s.medios();
      return dijo('Hola, necesito ayuda con mi cuenta.');
    });
    modelo();
    await s.entra([nota('wamid.voz')]);
    expect(enCurso).toHaveLength(1);
    expect(enCurso[0]).toMatchObject({ estado: 'no_transcribio', motor: 'transcribe-principal' });
    expect(enCurso[0]!.microdolares).toBeGreaterThan(0);
    const fin = await s.medios();
    expect(fin).toHaveLength(1);
    expect(fin[0]).toMatchObject({ estado: 'transcrito' });
  });

  it('el motor que da la confianza por ficha: el tramo dudoso queda marcado, el seguro no', () => {
    const tramos = tramosDeFichas([
      { token: 'Ya', logprob: -0.05 },
      { token: ' recargué', logprob: -0.2 },
      { token: ' ayer,', logprob: -0.1 },
      { token: ' fueron', logprob: -1.9 },
      { token: ' veinte', logprob: -2.4 },
      { token: ' mil.', logprob: -1.1 },
    ]);
    expect(tramos.map((t) => t.texto)).toEqual(['Ya recargué ayer,', ' fueron veinte mil.']);
    expect(entender({ texto: '', idioma: 'es', duracionMs: 1, segmentos: tramos })).toMatchObject({
      estado: 'transcrito',
      texto: 'Ya recargué ayer, [¿fueron veinte mil.?]',
      dudosos: 1,
    });
  });

  it('PANEL: recibidos, descargados, transcritos y errores por causa, con su evidencia y su corrección', async () => {
    const s = await escenario(ENCENDIDO);
    simularMeta({ ...VOZ, 'media-caido': { estadoInfo: 503 } });
    let vuelta = 0;
    motor(() => {
      vuelta += 1;
      if (vuelta === 2) throw new Error('el motor de escucha respondió 500');
      return dijo('La aplicación se me queda en blanco cuando abro el mapa.');
    });
    modelo();
    await s.entra([nota('wamid.1')]);
    await s.entra([nota('wamid.2')]);
    await s.entra([nota('wamid.3', 'media-caido')]);
    await s.entra([nota('wamid.4', null)]);

    const admin = (await s.m.cuenta('admin')).token;
    const cliente = (await s.m.cuenta('cliente')).token;
    const r = await s.m.llamar('GET', '/datos/admin/camila/percepcion', undefined, admin);
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({
      encendido: true,
      motor: 'transcribe-principal',
      audios: {
        recibidos: 4,
        descargados: 2,
        transcritos: 1,
        errores: { no_transcribio: 1, no_descargo: 1, sin_archivo: 1 },
      },
    });
    expect(r.datos.audios.microdolares).toBeGreaterThan(0);
    expect(r.datos.audios.segundos).toBeGreaterThanOrEqual(12);
    expect(r.datos.porDia[0]).toMatchObject({ recibidos: 4, descargados: 2, transcritos: 1 });
    // Solo el equipo.
    expect(
      (await s.m.llamar('GET', '/datos/admin/camila/percepcion', undefined, cliente)).estado,
    ).toBe(403);

    // La evidencia de cada número, sin nombre ni celular; y la corrección queda junto al original.
    const lista = await s.m.llamar(
      'GET',
      '/datos/admin/camila/percepcion/audios?estado=transcrito',
      undefined,
      admin,
    );
    expect(lista.datos.audios).toHaveLength(1);
    expect(JSON.stringify(lista.datos)).not.toMatch(/Marina|584121234567/);
    const id = lista.datos.audios[0].id as string;
    const corrige = await s.m.llamar(
      'POST',
      `/datos/admin/camila/percepcion/audios/${id}/correccion`,
      { texto: 'La aplicación se me queda en blanco cuando abro el mapa de calor.' },
      admin,
    );
    expect(corrige.estado).toBe(200);
    const fila = await s.m.DB.prepare('SELECT texto, correccion FROM camila_medios WHERE id = ?')
      .bind(id)
      .first<{ texto: string; correccion: string }>();
    expect(fila!.texto).toBe('La aplicación se me queda en blanco cuando abro el mapa.');
    expect(fila!.correccion).toContain('mapa de calor');
    expect(
      (await s.m.llamar('GET', '/datos/admin/camila/percepcion', undefined, admin)).datos.audios
        .corregidos,
    ).toBe(1);
  });

  it('los estados que cuentan como «descargado» son los que pasaron por los bytes', () => {
    expect(ESTADOS_BAJADOS).not.toContain('no_descargo');
    expect(ESTADOS_BAJADOS).not.toContain('sin_archivo');
    expect(ESTADOS_BAJADOS).toContain('apagado');
  });
});
