import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { mundo } from '../pruebas/ayuda';
import { DINERO_LO_VE_EL_EQUIPO } from './dinero';
import { TEXTOS_FALLO } from './fallos';
import { esRespuestaAutomatica } from './frecuentes';
import type { Contexto } from './herramientas';
import { ENTIENDO_TU_MOLESTIA, LO_VE_EL_EQUIPO, PASO_A_PERSONA } from './identidad';
import { AJUSTES_CAMILA_INICIALES, PRESUPUESTO_MENSAJE, type Persona } from './memoria';
import { usarModeloCamila } from './modelo';
import { retomarCasosDeCamila } from './retomarCasos';
import {
  conNumeroDeCaso,
  NO_SE_PUDO_PASAR,
  estadoDeSusCasos,
  numeroDeCaso,
  prometeReportar,
  quitarPromesa,
  reportarConCaso,
  sinNumeroDeCaso,
  traeNumero,
} from './reportaConCaso';

/**
 * C-CAMILA-REPORTA-CON-CASO (26 dic 2026) — todos los países. Si Camila dice que reporta, pasa o escala
 * algo al equipo, en ese mismo paso hay un caso abierto y ella da su número. Si no se pudo abrir, no lo
 * promete. Origen: auditoría del 26 dic (un conductor de Valencia recibió cuatro veces «lo reporto al
 * equipo técnico» sin que se abriera nada).
 */
const META = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  META_APP_SECRET: 'secreto-de-prueba-de-la-app',
  WHATSAPP_HUELLA_SECRETO: 'huella-de-prueba-'.repeat(3),
};
const CELULAR = '584121230000';
/** La frase real de la auditoría. */
const PROMESA =
  'Entiendo. Lo reporto al equipo técnico para que revisen por qué no te deja conectarte.';
const SIN_PROMESA =
  'Abre Divoox Driver, toca «Conectarme» y revisa que tengas saldo para comisiones.';
const PREGUNTA = 'No puedo conectarme para trabajar en la aplicacion desde esta tarde';

const PERSONA_DE_PRUEBA: Persona = {
  id: 'p-auto',
  usuario_id: null,
  correo: null,
  telefono: null,
  nombre: '',
  idioma: 'es',
  pais: '',
  zona_id: null,
  resumen: '',
  canal_ultimo: 'whatsapp',
  mensajes: 0,
  humano_hasta: null,
  humano_id: null,
  aviso_ia_dado: 0,
  contacto_correo: null,
  contacto_telefono: null,
};

afterEach(() => {
  vi.unstubAllGlobals();
  usarModeloCamila(null);
  usarTransporteCorreo(null);
});

async function escenario(delModelo: string) {
  usarModeloCamila(async () => ({ partes: [{ text: delModelo }], entrada: 900, salida: 60 }));
  usarTransporteCorreo(async () => new Response(JSON.stringify({ ok: true, success: true })), {
    omitirDePrueba: false,
  });
  const whatsapps: string[] = [];
  vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
    if (String(u).includes('graph.facebook.com')) {
      const b = JSON.parse(String(init?.body)) as { text?: { body: string } };
      whatsapps.push(b.text?.body ?? '');
      return new Response(JSON.stringify({ messages: [{ id: `wamid.s${whatsapps.length}` }] }));
    }
    return new Response('{}');
  });
  const m = mundo({
    ...META,
    YAD_TOKEN: 'tok_prueba',
    ADMIN_CORREOS: 'equipo@windoce.com',
    DEEPSEEK_API_KEY: 'llave-de-prueba',
    SITIO_URL: 'https://divoox.com',
  });
  let n = 0;
  const wa = (texto: string, desde = CELULAR) => {
    n++;
    const cuerpo = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                contacts: [{ profile: { name: 'Persona' }, wa_id: desde }],
                messages: [
                  {
                    from: desde,
                    timestamp: '1',
                    id: `wamid.${n}`,
                    type: 'text',
                    text: { body: texto },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    return m.crudo('/datos/whatsapp/aviso', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': `sha256=${createHmac('sha256', META.META_APP_SECRET).update(cuerpo).digest('hex')}`,
      },
      body: cuerpo,
    });
  };
  const casos = async () =>
    (
      await m.DB.prepare(
        'SELECT id, resumen, motivo, estado FROM camila_casos ORDER BY creado_en',
      ).all<{ id: string; resumen: string; motivo: string; estado: string }>()
    ).results;
  return { m, wa, whatsapps, casos };
}

describe('C-CAMILA-REPORTA-CON-CASO: qué cuenta como promesa', () => {
  it.each([
    'Lo reporto al equipo técnico.',
    'Entiendo, lo reporto al equipo técnico para que lo revisen.',
    'Voy a reportarlo ahora mismo.',
    'Ya lo reporté.',
    'Quedó reportado.',
    'Lo paso al equipo de soporte para que te ayuden.',
    'Lo escalo con el área técnica.',
    'Ya les pasé tu pregunta y te responden por aquí.',
    'Ya le pasé tu caso a una persona del equipo; te escribe por aquí.',
    'Listo, le pasé tu conversación a una persona del equipo de soporte.',
    'Abrí un caso para el equipo de soporte.',
    'Una persona de nuestro equipo te responderá aquí mismo.',
    'Esto lo revisa una persona de nuestro equipo.',
    'He notificado al equipo.',
    'Cuéntame si vuelve a pasar. Ya lo reporté al equipo técnico.',
    // Las formas que encontró la revisión del 26 dic.
    'Reporto el problema al equipo técnico.',
    'Lo estoy reportando al equipo.',
    'Estoy pasando tu caso al equipo.',
    'He enviado tu caso al equipo.',
    'Tu reporte fue enviado al equipo.',
    'Ya está reportado.',
    'Voy a escalar esto.',
    'El equipo técnico va a revisar tu cuenta.',
    'Te contactaremos pronto.',
    'Te voy a comunicar con un agente.',
    'Te va a escribir alguien del equipo.',
    'Te va a escribir por aquí mismo en cuanto pueda.',
    'I am escalating this now.',
    // Segunda revisión.
    'Sí, lo reporto al equipo.',
    'El equipo técnico lo revisará.',
    'Vamos a revisar tu caso y te avisamos.',
    'Tu caso será revisado por el equipo.',
    'Déjame reportarlo.',
    'Lo estaré reportando.',
    'He creado un reporte.',
    'Our team is reviewing your account.',
    'We will get back to you soon.',
    'I’ll report this to the technical team.',
    'I have escalated it.',
    'I passed them your question and they will reply here.',
    'Someone on our team will get back to you.',
    '我已上报给技术团队。',
  ])('promete: %s', (t) => expect(prometeReportar(t)).toBe(true));

  it.each([
    SIN_PROMESA,
    'Puedes reportar un problema desde Perfil, «Ayuda».',
    'En «Tus papeles» ves tu reporte y su estado.',
    'El conductor te avisa cuando llega.',
    'Si el pasajero no aparece, toca «No se presentó».',
    '¿Quieres que lo reporte?',
    // Negaciones: la persona canceló o no se abrió nada.
    TEXTOS_FALLO.cancelado.es,
    TEXTOS_FALLO.cancelado.en,
    TEXTOS_FALLO.sinEntender.es,
    TEXTOS_FALLO.sinEntender.en,
    'El equipo nunca te contactará para pedir dinero.',
    'Tu conductor te va a llamar cuando llegue.',
    'El pasajero reportó el problema desde su app.',
    // Segunda revisión: respuestas normales que no prometen nada.
    'El equipo va a revisar tus documentos antes de activarte.',
    'Tu cuenta ya está registrada, solo entra.',
    'Si tu placa ya está registrada, usa otra.',
    'Tu solicitud fue enviada.',
    'Tu mensaje fue enviado al conductor.',
    'Después de registrarte te contactaremos.',
    'Cuando tu zona abra te escribiremos.',
    'Estoy enviando el enlace.',
    '¿Te lo reporto?',
    '¿Voy a reportar esto por ti?',
    'Si no, lo reporto al equipo técnico.',
    'No tengo un caso abierto a tu nombre. Si algo te está fallando, cuéntame qué pasó y lo reporto.',
    'I do not have an open case in your name. If something is failing, tell me what happened and I will report it.',
    'Tu equipo aparece en la pestaña «Mi equipo».',
    'You can report a problem from Profile.',
    'Gracias por escribir.',
  ])('no promete: %s', (t) => expect(prometeReportar(t)).toBe(false));

  it('el número sale de la llave del caso, no se parece al de gerencias y es de seis', () => {
    const n = numeroDeCaso('4f2a1c9e-1111-2222-3333-444455556666');
    expect(n).toBe('S-4F2A1C');
    expect(n).not.toMatch(/^C-/);
    expect(n).not.toMatch(/^C-/);
    expect(traeNumero(`Tu número de caso es ${n}.`)).toBe(true);
    expect(traeNumero('Quedó reportado con el número de caso F-AB2CD.')).toBe(true);
    expect(traeNumero('Sin número')).toBe(false);
  });

  it('el renglón del número se agrega y se quita sin tocar el resto', () => {
    const con = conNumeroDeCaso(PROMESA, 'S-4F2A1C', 'es');
    expect(con).toBe(`${PROMESA}\n\nTu número de caso es S-4F2A1C.`);
    expect(sinNumeroDeCaso(con)).toBe(PROMESA);
    expect(conNumeroDeCaso('I passed it to the team.', 'S-4F2A1C', 'en')).toContain(
      'Your case number is S-4F2A1C.',
    );
    expect(conNumeroDeCaso('我已上报给技术团队。', 'S-4F2A1C', 'en')).toContain(
      '您的案件编号是 S-4F2A1C。',
    );
  });

  it('quitar la promesa deja lo útil y nunca una frase que promete', () => {
    const t = `${SIN_PROMESA} Lo reporto al equipo técnico.`;
    expect(quitarPromesa(t)).toBe(SIN_PROMESA);
    expect(quitarPromesa(PROMESA.split('. ')[1]!)).toBe('');
    expect(prometeReportar(quitarPromesa(`Hola. ${PROMESA}`))).toBe(false);
  });

  it('una persona de verdad nunca se toma por contestador automático', () => {
    // El detector es el mismo del aviso de WhatsApp y de la retoma (frecuentes.ts).
    expect(
      esRespuestaAutomatica(
        'Gracias por comunicarte con Repuestos El Sol. En este momento no podemos atenderte.',
      ),
    ).toBe(true);
    for (const real of [
      'No me llegan viajes, en este momento no puedo trabajar',
      'Estoy fuera de horario y la app no me deja conectar',
      'Quiero cancelar la suscripción',
      PREGUNTA,
    ])
      expect(esRespuestaAutomatica(real)).toBe(false);
  });

  it('un texto fijo que promete no se deja a medias: sin caso, no queda nada de él', () => {
    for (const fijo of [
      PASO_A_PERSONA,
      LO_VE_EL_EQUIPO,
      ENTIENDO_TU_MOLESTIA,
      DINERO_LO_VE_EL_EQUIPO,
    ])
      for (const t of [fijo.es, fijo.en]) {
        expect(prometeReportar(t)).toBe(true);
        expect(quitarPromesa(t)).toBe('');
      }
    for (const t of Object.values(NO_SE_PUDO_PASAR)) expect(prometeReportar(t)).toBe(false);
  });
});

describe('C-CAMILA-REPORTA-CON-CASO: por WhatsApp, con el modelo', () => {
  it('«lo reporto al equipo técnico» abre un caso en el mismo paso y da su número', async () => {
    const { wa, whatsapps, casos } = await escenario(PROMESA);
    await wa(PREGUNTA);
    const abiertos = await casos();
    expect(abiertos).toHaveLength(1);
    expect(abiertos[0]).toMatchObject({ estado: 'abierto', motivo: 'reporte' });
    expect(abiertos[0]!.resumen).toContain('No puedo conectarme');
    const numero = numeroDeCaso(abiertos[0]!.id);
    expect(whatsapps).toHaveLength(1);
    expect(whatsapps[0]).toContain('reporto al equipo técnico');
    expect(whatsapps[0]).toContain(`Tu número de caso es ${numero}.`);
  });

  it('una respuesta sin promesa no abre ningún caso ni lleva número', async () => {
    const { wa, whatsapps, casos } = await escenario(SIN_PROMESA);
    await wa(PREGUNTA);
    expect(await casos()).toHaveLength(0);
    expect(whatsapps).toHaveLength(1);
    expect(traeNumero(whatsapps[0]!)).toBe(false);
  });

  it('si el caso no se puede abrir, la promesa no sale', async () => {
    const { m, wa, whatsapps, casos } = await escenario(`${SIN_PROMESA} ${PROMESA}`);
    // La tabla de casos falla al escribir (como una base saturada).
    await m.DB.exec(
      "CREATE TRIGGER casos_caidos BEFORE INSERT ON camila_casos BEGIN SELECT RAISE(ABORT, 'base ocupada'); END;",
    );
    await wa(PREGUNTA);
    expect(await casos()).toHaveLength(0);
    expect(whatsapps).toHaveLength(1);
    expect(prometeReportar(whatsapps[0]!)).toBe(false);
    expect(traeNumero(whatsapps[0]!)).toBe(false);
    expect(whatsapps[0]).toContain('Conectarme');
  });

  it('si toda la respuesta era la promesa y no se pudo abrir, dice la verdad', async () => {
    const { m, wa, whatsapps } = await escenario('Lo reporto al equipo técnico.');
    await m.DB.exec(
      "CREATE TRIGGER casos_caidos BEFORE INSERT ON camila_casos BEGIN SELECT RAISE(ABORT, 'base ocupada'); END;",
    );
    await wa(PREGUNTA);
    expect(whatsapps).toHaveLength(1);
    expect(prometeReportar(whatsapps[0]!)).toBe(false);
    expect(whatsapps[0]).toContain('No pude dejar tu caso anotado');
  });

  it('a la respuesta automática de otro negocio no se le abre caso ni se le promete nada', async () => {
    // El aviso de WhatsApp ya aparta muchas; el guardián es la segunda red (correo y lo que se escape).
    const { m, casos } = await escenario(PROMESA);
    const persona: Persona = { ...PERSONA_DE_PRUEBA, canal_ultimo: 'correo' };
    const c = {
      env: { ADMIN_CORREOS: 'equipo@windoce.com' },
      db: m.DB,
      persona,
      idioma: 'es',
      ajustes: AJUSTES_CAMILA_INICIALES,
      pregunta: '',
    } as unknown as Contexto;
    const automatica =
      'Gracias por comunicarte con Repuestos El Sol. En este momento no podemos atenderte, te responderemos a la brevedad.';
    const r = await reportarConCaso(c, PROMESA, automatica);
    expect(r).toMatchObject({ numero: null, quitada: true });
    expect(prometeReportar(r.respuesta)).toBe(false);
    expect(await casos()).toHaveLength(0);
    // La misma promesa a una persona de verdad sí abre su caso.
    const real = await reportarConCaso(c, PROMESA, PREGUNTA);
    expect(real.numero).toMatch(/^S-[A-Z0-9]{6}$/);
    expect(await casos()).toHaveLength(1);
  });

  it('con un caso ya abierto, el problema nuevo queda a la vista del equipo y da ese número', async () => {
    const { m, wa, whatsapps, casos } = await escenario(PROMESA);
    await wa('Hola, necesito ayuda con algo de mi cuenta por favor');
    // Un caso anterior de la misma persona, de los que Camila cierra sola.
    const persona = await m.DB.prepare('SELECT id FROM camila_personas LIMIT 1').first<{
      id: string;
    }>();
    await m.DB.prepare(
      "UPDATE camila_casos SET motivo = 'no_supo', resumen = 'Otra cosa de antes' WHERE persona_id = ?",
    )
      .bind(persona!.id)
      .run();
    const antes = await casos();
    expect(antes).toHaveLength(1);
    await wa(PREGUNTA);
    const despues = await casos();
    expect(despues).toHaveLength(1);
    expect(despues[0]!.resumen).toContain('Otra cosa de antes');
    expect(despues[0]!.resumen).toContain('No puedo conectarme');
    // Ya no es de los que Camila cierra sola cuando contesta bien después.
    expect(despues[0]!.motivo).toBe('reporte');
    expect(whatsapps.at(-1)).toContain(`Tu número de caso es ${numeroDeCaso(despues[0]!.id)}.`);
  });

  it('«¿cómo va mi caso?» conoce el caso con número, abierto y cerrado, sin inventar avances', async () => {
    const { m, wa, casos } = await escenario(PROMESA);
    await wa(PREGUNTA);
    const [caso] = await casos();
    const persona = await m.DB.prepare('SELECT id FROM camila_personas LIMIT 1').first<{
      id: string;
    }>();
    const numero = numeroDeCaso(caso!.id);
    expect(await estadoDeSusCasos(m.DB, persona!.id, 'es')).toBe(
      `Caso ${numero}: está abierto y lo tiene el equipo. Te respondemos por aquí.`,
    );
    expect(await estadoDeSusCasos(m.DB, persona!.id, 'en')).toContain(`Case ${numero}: it is open`);
    await m.DB.prepare("UPDATE camila_casos SET estado = 'cerrado'").run();
    expect(await estadoDeSusCasos(m.DB, persona!.id, 'es')).toBe(
      `Caso ${numero}: ya está cerrado.`,
    );
    // Sin casos con número, la respuesta de siempre; y esa frase no abre un caso por sí sola.
    await m.DB.prepare('DELETE FROM camila_casos').run();
    const sin = await estadoDeSusCasos(m.DB, persona!.id, 'es');
    expect(sin).toContain('No tengo un caso abierto a tu nombre');
    expect(prometeReportar(sin)).toBe(false);
  });

  it('el peor turno (promesa, caso nuevo y número) cabe en el presupuesto de escrituras', async () => {
    const { m, wa } = await escenario(PROMESA);
    const filas = async () =>
      Number(
        (
          await m.DB.prepare(
            'SELECT (SELECT COUNT(*) FROM camila_mensajes) + (SELECT COUNT(*) FROM camila_casos) + (SELECT COUNT(*) FROM camila_sin_respuesta) AS n',
          ).first<{ n: number }>()
        )?.n ?? 0,
      );
    await wa('Hola, buenas tardes, tengo una consulta de mi cuenta');
    const antes = await filas();
    await wa(PREGUNTA);
    const gastadas = (await filas()) - antes;
    expect(gastadas).toBeGreaterThan(0);
    expect(gastadas).toBeLessThanOrEqual(PRESUPUESTO_MENSAJE.escritas);
    // El guardián suma como mucho una fila (el caso) a un turno normal: mensaje, respuesta y caso.
    expect(gastadas).toBeLessThanOrEqual(3);
  });

  it.each([
    'No me llegan viajes, en este momento no puedo trabajar',
    'Estoy fuera de horario y la app no me deja conectar',
    'Quiero cancelar la suscripción',
  ])('a un conductor real que escribe «%s» se le contesta y se le abre su caso', async (dicho) => {
    const { wa, whatsapps, casos } = await escenario('Lo reporto al equipo técnico.');
    await wa(dicho);
    const abiertos = await casos();
    expect(abiertos).toHaveLength(1);
    expect(whatsapps).toHaveLength(1);
    expect(whatsapps[0]).toContain(`Tu número de caso es ${numeroDeCaso(abiertos[0]!.id)}.`);
  });

  it('un número inventado por el modelo no apaga el guardián: sale el de verdad', async () => {
    const { wa, whatsapps, casos } = await escenario('Ya lo reporté, tu caso es S-999999.');
    await wa(PREGUNTA);
    const abiertos = await casos();
    expect(abiertos).toHaveLength(1);
    expect(whatsapps[0]).not.toContain('S-999999');
    // No queda una frase cortada («tu caso es.»).
    expect(whatsapps[0]).not.toMatch(/tu caso es\s*\./i);
    expect(whatsapps[0]).toContain(`Tu número de caso es ${numeroDeCaso(abiertos[0]!.id)}.`);
  });

  it('un número falso sin promesa tampoco sale: se dice lo que hay de verdad', async () => {
    const { wa, whatsapps, casos } = await escenario('Tu caso S-999999 sigue abierto.');
    await wa(PREGUNTA);
    expect(whatsapps).toHaveLength(1);
    expect(whatsapps[0]).not.toContain('S-999999');
    expect(whatsapps[0]).toContain('No tengo un caso abierto a tu nombre');
    expect(await casos()).toHaveLength(0);
  });

  it('la forma apenas cambiada de la frase original también abre su caso', async () => {
    const { wa, whatsapps, casos } = await escenario('Reporto el problema al equipo técnico.');
    await wa(PREGUNTA);
    expect(await casos()).toHaveLength(1);
    expect(traeNumero(whatsapps[0]!)).toBe(true);
  });

  it('con el resumen ya lleno, lo que se recorta es lo viejo: el problema nuevo queda a la vista', async () => {
    const { m, wa, casos } = await escenario(PROMESA);
    await wa('Hola, necesito ayuda con algo de mi cuenta por favor');
    await m.DB.prepare('UPDATE camila_casos SET resumen = ?').bind('viejo '.repeat(100)).run();
    await wa(PREGUNTA);
    const [caso] = await casos();
    expect(caso!.resumen.length).toBeLessThanOrEqual(600);
    expect(caso!.resumen).toContain('No puedo conectarme');
  });

  it.each(['no_supo', 'sin_permiso_ia'])(
    'el caso que el código abrió en este turno como «%s» sale con número y conserva su motivo',
    async (motivo) => {
      // Así siguen valiendo la retoma y los cierres de Camila (C-CAMILA-RETOMA, C-CAMILA-CIERRE-TRAS-EQUIPO).
      const { m, casos } = await escenario(PROMESA);
      const persona: Persona = { ...PERSONA_DE_PRUEBA, id: 'p-codigo' };
      await m.llamar('GET', '/datos/salud');
      await m.DB.prepare(
        "INSERT INTO camila_personas (id, nombre, idioma, canal_ultimo, mensajes, actualizado_en) VALUES ('p-codigo', '', 'es', 'whatsapp', 1, datetime('now'))",
      ).run();
      await m.DB.prepare(
        "INSERT INTO camila_casos (id, persona_id, resumen, motivo) VALUES ('aaaaaa11-0000-0000-0000-000000000000', 'p-codigo', 'Del código', ?)",
      )
        .bind(motivo)
        .run();
      const c = {
        env: { ADMIN_CORREOS: 'equipo@windoce.com' },
        db: m.DB,
        persona,
        idioma: 'es',
        ajustes: AJUSTES_CAMILA_INICIALES,
        pregunta: '',
        abrioCaso: true,
      } as unknown as Contexto;
      const r = await reportarConCaso(c, LO_VE_EL_EQUIPO.es, PREGUNTA);
      expect(r.numero).toBe('S-AAAAAA');
      expect((await casos())[0]!.motivo).toBe(motivo);
    },
  );

  it('el muro sin permiso le pasa al guardián el mismo contexto con el que abrió su caso', () => {
    const fuente = readFileSync(join(__dirname, 'cerebro.ts'), 'utf8');
    expect(fuente).toMatch(
      /await abrirCaso\(de, texto, 'sin_permiso_ia'\);[\s\S]{0,120}conCaso\(formatoDeChat\(segun\(LO_ATIENDE_UNA_PERSONA, idioma\)\), de\)/,
    );
  });

  it('«¿cómo va mi caso?» conoce todo caso cuyo número se entregó, sea del motivo que sea', async () => {
    const { m } = await escenario(PROMESA);
    await m.llamar('GET', '/datos/salud');
    await m.DB.prepare(
      "INSERT INTO camila_personas (id, nombre, idioma, canal_ultimo, mensajes, actualizado_en) VALUES ('p-dinero', '', 'es', 'whatsapp', 1, datetime('now'))",
    ).run();
    await m.DB.prepare(
      "INSERT INTO camila_casos (id, persona_id, resumen, motivo) VALUES ('4e128000-0000-0000-0000-000000000000', 'p-dinero', 'Pago', 'dinero'), ('bbbbbb00-0000-0000-0000-000000000000', 'p-dinero', 'Otro', 'ayuda')",
    ).run();
    await m.DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto) VALUES ('m-d1', 'p-dinero', 'whatsapp', 'camila', ?)",
    )
      .bind(conNumeroDeCaso(DINERO_LO_VE_EL_EQUIPO.es, 'S-4E1280', 'es'))
      .run();
    const texto = await estadoDeSusCasos(m.DB, 'p-dinero', 'es');
    expect(texto).toContain('Caso S-4E1280: está abierto');
    // El caso cuyo número nunca se le dio no se le nombra.
    expect(texto).not.toContain('S-BBBBBB');
  });

  it('en la pasada del reloj una promesa de reportar no sale ni cuenta como respuesta', async () => {
    const { m, wa, whatsapps } = await escenario(SIN_PROMESA);
    await wa(PREGUNTA);
    const persona = await m.DB.prepare('SELECT id FROM camila_personas LIMIT 1').first<{
      id: string;
    }>();
    // Queda como un caso viejo que Camila puede retomar: la última palabra es de la persona.
    await m.DB.batch([
      m.DB.prepare("DELETE FROM camila_mensajes WHERE autor = 'camila'"),
      m.DB.prepare("UPDATE camila_mensajes SET creado_en = datetime('now', '-180 minutes')"),
      m.DB.prepare(
        "INSERT INTO camila_casos (id, persona_id, resumen, motivo, creado_en) VALUES ('k-ret', ?, 'pregunta', 'no_supo', datetime('now', '-179 minutes'))",
      ).bind(persona!.id),
    ]);
    const env = { ...m.extra, DB: m.DB } as unknown as Parameters<typeof retomarCasosDeCamila>[0];
    const antes = whatsapps.length;
    // Sin promesa, la retoma contesta (esto prueba que el caso sí era de los que retoma).
    usarModeloCamila(async () => ({ partes: [{ text: PROMESA }], entrada: 900, salida: 60 }));
    const r = await retomarCasosDeCamila(env, m.DB);
    expect(r.revisados).toBe(1);
    expect(r.contestados).toBe(0);
    expect(whatsapps).toHaveLength(antes);
    const caso = await m.DB.prepare("SELECT estado FROM camila_casos WHERE id = 'k-ret'").first<{
      estado: string;
    }>();
    expect(caso?.estado).toBe('abierto');
  });

  it('con el interruptor apagado, todo queda como antes', async () => {
    const { m, wa, whatsapps, casos } = await escenario(PROMESA);
    await m.DB.prepare(
      "INSERT INTO config (clave, valor) VALUES ('camila', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor",
    )
      .bind(JSON.stringify({ reportaConCaso: false }))
      .run();
    await wa(PREGUNTA);
    expect(await casos()).toHaveLength(0);
    expect(whatsapps[0]).toContain('reporto al equipo técnico');
    expect(traeNumero(whatsapps[0]!)).toBe(false);
  });
});

describe('C-CAMILA-REPORTA-CON-CASO: ninguna salida de Camila se salta el guardián', () => {
  it('cada mensaje que recibirMensaje guarda como de Camila pasó antes por el guardián', () => {
    const fuente = readFileSync(join(__dirname, 'cerebro.ts'), 'utf8');
    const desde = fuente.indexOf('export async function recibirMensaje(');
    const hasta = fuente.indexOf('export async function cerrarLoQueCamilaResolvio(');
    const cuerpo = fuente.slice(desde, hasta);
    const salidas = cuerpo.split("autor: 'camila'").length - 1;
    const guardianes = cuerpo.split('await conCaso(').length - 1;
    expect(salidas).toBeGreaterThanOrEqual(5);
    expect(guardianes).toBe(salidas);
  });
});
