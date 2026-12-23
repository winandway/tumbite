import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import type { Env } from '../env';
import { mundo } from '../pruebas/ayuda';
import { instrucciones } from './cerebro';
import { cuentaProblema, senalaLaFoto, separarFoto } from './fotoWhatsapp';
import { esRespuestaAutomatica } from './frecuentes';
import { type LlamadaModelo, usarModeloCamila } from './modelo';
import { aceptaLaOferta, ofrecePasarlo, promesaDe, sinPromesas } from './promesas';
import { retomarCasosDeCamila } from './retomarCasos';

/**
 * C-CAMILA-FOTO-WHATSAPP, C-CAMILA-PROMESA-CON-CASO y C-CAMILA-CONTESTADORES (23 dic 2026, auditoría
 * de Camila, Gerencia) — todos los países. Meta y el modelo van SIMULADOS. Los textos son inventados.
 */
const SECRETO = 'secreto-de-la-app-de-prueba';
const DE = '584121234567';

afterEach(() => {
  vi.unstubAllGlobals();
  usarModeloCamila(null);
});

async function escenario(responde?: string | LlamadaModelo) {
  const env = {
    META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
    META_WHATSAPP_PHONE_ID: '1000000000000001',
    META_APP_SECRET: SECRETO,
    WHATSAPP_HUELLA_SECRETO: 'huella-de-prueba-'.repeat(3),
    DEEPSEEK_API_KEY: responde ? 'llave-de-prueba-de-gemini-1234' : undefined,
  };
  const m = mundo(env);
  const alModelo: string[] = [];
  if (responde)
    usarModeloCamila(async (env, p) => {
      alModelo.push(JSON.stringify(p));
      return typeof responde === 'string'
        ? { partes: [{ text: responde }], entrada: 10, salida: 10 }
        : responde(env, p);
    });
  const rep = await m.cuenta('repartidor', 'Marina Ejemplo');
  await m.DB.batch([
    m.DB.prepare(
      "UPDATE usuarios SET idioma = 'es', telefono = ?, telefono_canonico = ? WHERE id = ?",
    ).bind(`+${DE}`, DE, rep.id),
    // Conductora aprobada: no le falta ninguna foto de su registro.
    m.DB.prepare(
      `INSERT INTO kyc (usuario_id, estado, doc_frente) VALUES (?, 'aprobado', 'x')
         ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', doc_frente = 'x'`,
    ).bind(rep.id),
    m.DB.prepare(
      "UPDATE camila_personas SET idioma = 'es', permiso_ia = ?, permiso_ia_version = ? WHERE usuario_id = ?",
    ).bind(responde ? 1 : null, `explicito-${VERSION_PERMISO_IA_CHAT}`, rep.id),
  ]);
  const salidas: string[] = [];
  const bajadas: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('graph.facebook.com') && init?.method === 'POST') {
      salidas.push(
        (JSON.parse(String(init.body)) as { text?: { body: string } }).text?.body ?? '(plantilla)',
      );
      return new Response(JSON.stringify({ messages: [{ id: `wamid.s${salidas.length}` }] }));
    }
    if (String(url).includes('graph.facebook.com')) bajadas.push(String(url));
    return new Response('{}');
  });
  let n = 0;
  const entra = async (mensaje: Record<string, unknown>) => {
    const cuerpo = JSON.stringify({
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: { messages: [{ id: `wamid.${++n}`, from: DE, ...mensaje }] },
            },
          ],
        },
      ],
    });
    const antes = salidas.length;
    const r = await m.crudo('/datos/whatsapp/aviso', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': `sha256=${createHmac('sha256', SECRETO).update(cuerpo).digest('hex')}`,
      },
      body: cuerpo,
    });
    expect(r.status).toBe(200);
    return salidas.slice(antes).join('\n---\n');
  };
  const dice = (body: string) => entra({ type: 'text', text: { body } });
  const foto = (caption?: string) =>
    entra({ type: 'image', image: { id: `media-${n}`, mime_type: 'image/jpeg', caption } });
  const casos = async () =>
    (
      await m.DB.prepare(
        "SELECT motivo, resumen FROM camila_casos WHERE estado = 'abierto' ORDER BY creado_en",
      ).all<{ motivo: string; resumen: string }>()
    ).results;
  return { m, env, rep, entra, dice, foto, casos, bajadas, alModelo };
}

describe('C-CAMILA-FOTO-WHATSAPP: una foto que nadie pidió', () => {
  it('no recibe «Ya tengo tus documentos»: se le pregunta qué pasó y en qué pantalla, sin caso ni descarga', async () => {
    const e = await escenario('No debería llamarse');
    const r = await e.foto();
    expect(r).not.toContain('Ya tengo tus documentos');
    expect(r).toMatch(/qué pasó y en qué pantalla/);
    expect(await e.casos()).toHaveLength(0);
    expect(e.bajadas).toHaveLength(0);
    expect(e.alModelo).toHaveLength(0);
    // Otra foto seguida no repite la pregunta.
    expect(await e.foto()).toBe('');
  });

  it('si después cuenta un problema, su caso se abre con lo que contó (también sin permiso de IA)', async () => {
    const e = await escenario();
    await e.foto();
    const r = await e.dice('No quiere abrir desde hace varias semanas');
    expect(r).toMatch(/abrí tu caso/);
    expect(await e.casos()).toEqual([
      { motivo: 'ayuda', resumen: 'No quiere abrir desde hace varias semanas' },
    ]);
  });

  it('si ya lo había contado, la foto abre el caso sin volver a preguntar', async () => {
    const e = await escenario('¿Me dices en qué pantalla te pasa?');
    await e.dice('Estoy conectado pero no se ve el mapa');
    expect(await e.foto()).toMatch(/abrí tu caso/);
    expect((await e.casos())[0]?.resumen).toBe('Estoy conectado pero no se ve el mapa');
    expect(await e.foto()).toMatch(/queda en tu caso/);
    expect(await e.casos()).toHaveLength(1);
  });

  it('lo que escribe debajo de la foto cuenta, y con IA contesta Y abre el caso; la foto no va al modelo', async () => {
    const e = await escenario('Activa la ubicación «Todo el tiempo» en los ajustes.');
    const r = await e.foto('Me dice que no registra mi ubicación');
    expect(r).toContain('Todo el tiempo');
    expect(r).toMatch(/También abrí tu caso/);
    expect((await e.casos())[0]?.resumen).toBe('Me dice que no registra mi ubicación');
    expect(e.bajadas).toHaveLength(0);
    expect(e.alModelo.join('')).not.toMatch(/media-|inlineData/);
  });

  it('«así», después de la pregunta, abre el caso: la explicación es la foto', async () => {
    const e = await escenario('No debería llamarse');
    await e.foto();
    expect(await e.dice('Me aparece asi')).toMatch(/abrí tu caso/);
    expect(await e.casos()).toHaveLength(1);
    expect(e.alModelo).toHaveLength(0);
  });

  it('con IA, un problema corto con la foto también abre su caso (antes solo pedía aclarar)', async () => {
    for (const x of ['no me deja entrar', 'tengo un problema', 'no me funciona']) {
      const e = await escenario('Cierra la app y vuelve a abrirla.');
      await e.foto();
      const r = await e.dice(x);
      expect(r, x).toMatch(/abrí tu caso/);
      expect((await e.casos())[0]?.resumen, x).toContain(x);
    }
  });

  it('si la respuesta sale de su cuenta o de un texto fijo, el caso se abre igual', async () => {
    const e = await escenario('No debería llamarse');
    const r = await e.foto('No me llega el código, me da error');
    expect(r).toMatch(/WhatsApp/);
    expect(r).toMatch(/También abrí tu caso/);
    expect(await e.casos()).toHaveLength(1);
  });

  it('la marca de foto del servidor no decide el idioma', async () => {
    const e = await escenario();
    await e.m.DB.prepare("UPDATE camila_personas SET idioma = 'en' WHERE usuario_id = ?")
      .bind(e.rep.id)
      .run();
    expect(await e.foto('ok')).not.toMatch(/Recibí|Cuéntame|¿/);
    expect(
      await e.m.DB.prepare('SELECT idioma FROM camila_personas WHERE usuario_id = ?')
        .bind(e.rep.id)
        .first<string>('idioma'),
    ).toBe('en');
  });

  it('si Meta rechaza la respuesta a la foto, el fallo queda anotado', async () => {
    const e = await escenario();
    vi.stubGlobal('fetch', async () => {
      throw new Error('sin red');
    });
    await e.foto();
    const n = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM errores_servidor WHERE ruta = 'camila/foto'",
    ).first<number>('n');
    expect(n).toBe(1);
  });

  it('una pregunta normal con la foto se contesta y no abre caso', async () => {
    const e = await escenario('El mínimo es de 2 dólares.');
    await e.foto();
    expect(await e.dice('¿Cuánto es lo mínimo para recargar?')).toContain('2 dólares');
    expect(await e.casos()).toHaveLength(0);
  });

  it('si Camila SÍ estaba pidiendo un documento, el camino de documentos sigue igual', async () => {
    const e = await escenario();
    await e.m.DB.prepare(
      "UPDATE kyc SET estado = 'pendiente', doc_frente = NULL WHERE usuario_id = ?",
    )
      .bind(e.rep.id)
      .run();
    // Le falta su cédula: la foto suelta recibe la pregunta y la forma de mandar el documento.
    expect(await e.foto()).toContain('quiero mandar mis documentos');
    // La frase que enseña la guía pública (en plural) empieza a pedirlos.
    expect(await e.dice('Quiero mandar mis documentos')).toMatch(/foto del frente de tu cédula/);
    await e.foto();
    expect(e.bajadas).toHaveLength(1);
  });

  it('en medio de «mis datos», la foto no se guarda como respuesta', async () => {
    const e = await escenario();
    await e.m.DB.prepare(
      "INSERT INTO camila_formularios (persona_id, tipo, campo, datos_json) SELECT id, 'ficha', 'nombre', '{}' FROM camila_personas WHERE usuario_id = ?",
    )
      .bind(e.rep.id)
      .run();
    expect(await e.foto()).toMatch(/por escrito/);
    const u = await e.m.DB.prepare('SELECT nombre FROM usuarios WHERE id = ?')
      .bind(e.rep.id)
      .first<{ nombre: string }>();
    expect(u?.nombre).toBe('Marina Ejemplo');
  });

  it('las piezas: la marca se separa, qué es un problema y qué es señalar la foto', () => {
    expect(separarFoto('(mandó una foto)')).toEqual({ hay: true, texto: '' });
    expect(separarFoto('Hola\n(mandó una foto)\nno abre')).toEqual({
      hay: true,
      texto: 'Hola\nno abre',
    });
    expect(separarFoto('(sent a photo)\nIt crashes')).toEqual({ hay: true, texto: 'It crashes' });
    expect(separarFoto('Te mando una foto')).toEqual({ hay: false, texto: 'Te mando una foto' });
    for (const x of [
      'no me sale el botón',
      'se cierra sola',
      'me da error',
      'It won’t load',
      'Me aparece en blanco',
      'La pantalla se pone negra',
      'the map is blank',
      '地图打不开',
    ])
      expect(cuentaProblema(x), x).toBe(true);
    for (const x of [
      '¿cuánto cobran?',
      'mi moto es roja',
      'gracias',
      'no hay problema, gracias',
      'mi moto es negra',
      'no problem, thanks',
    ])
      expect(cuentaProblema(x), x).toBe(false);
    for (const x of ['Así', 'La viste', 'Lo viste?', 'Yo abro y a si se ve'])
      expect(senalaLaFoto(x), x).toBe(true);
    expect(senalaLaFoto('Así cobro yo mis carreras')).toBe(false);
  });

  it('el modelo sabe que por WhatsApp no ve fotos, y en el chat de la app no se le dice', () => {
    const wa = instrucciones('es', false, '', true, undefined, { sinFotos: true });
    expect(wa).toMatch(/NO puedes ver fotos/);
    expect(instrucciones('es')).not.toMatch(/NO puedes ver fotos/);
  });
});

describe('C-CAMILA-PROMESA-CON-CASO: lo que promete, lo abre', () => {
  const PROMETE = 'Eso hay que revisarlo.\n\nLe paso tu caso al equipo para que lo revisen.';

  it('«le paso tu caso al equipo» deja el caso abierto con lo que la persona contó', async () => {
    const e = await escenario(PROMETE);
    expect(await e.dice('Llevo cuatro días conectado y nada de nada')).toContain('Le paso tu caso');
    expect(await e.casos()).toEqual([
      { motivo: 'ayuda', resumen: 'Llevo cuatro días conectado y nada de nada' },
    ]);
  });

  it('si el caso no se puede abrir, la promesa no sale y el fallo queda anotado', async () => {
    const e = await escenario(PROMETE);
    await e.m.DB.prepare(
      "CREATE TRIGGER zz_sin_casos BEFORE INSERT ON camila_casos BEGIN SELECT RAISE(ABORT, 'no'); END",
    ).run();
    const r = await e.dice('Llevo cuatro días conectado y nada de nada');
    expect(r).toContain('Eso hay que revisarlo.');
    expect(r).not.toMatch(/caso|equipo/);
    const err = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM errores_servidor WHERE ruta = 'camila/promesa'",
    ).first<{ n: number }>();
    expect(err?.n).toBe(1);
  });

  it('un caso prometido no lo cierra su próxima respuesta, aunque naciera de «no supo»', async () => {
    const e = await escenario(PROMETE);
    await e.m.DB.prepare(
      "INSERT INTO camila_casos (id, persona_id, resumen, motivo) SELECT 'k1', id, 'x', 'no_supo' FROM camila_personas WHERE usuario_id = ?",
    )
      .bind(e.rep.id)
      .run();
    await e.dice('Llevo cuatro días conectado y nada de nada');
    expect((await e.casos()).map((k) => k.motivo)).toEqual(['ayuda']);
    usarModeloCamila(async () => ({
      partes: [{ text: 'El mínimo es de 2 dólares.' }],
      entrada: 1,
      salida: 1,
    }));
    await e.dice('¿Y cuánto es lo mínimo para recargar?');
    expect(await e.casos()).toHaveLength(1);
  });

  it('informar no abre nada: «eso lo confirma el equipo»', async () => {
    const e = await escenario('Las fechas de corte las confirma el equipo; yo no tengo ese dato.');
    await e.dice('¿Cada cuánto se hace el corte?');
    expect(await e.casos()).toHaveLength(0);
  });

  it('la oferta no abre nada hasta que dice que sí; y ese «sí» no depende del modelo', async () => {
    const e = await escenario('Eso lo tiene que ver el equipo.\n\n¿Te lo paso ahora al equipo?');
    await e.dice('Hace días que no me asignan ninguna carrera');
    expect(await e.casos()).toHaveLength(0);
    const llamadas = e.alModelo.length;
    expect(await e.dice('Ok')).toMatch(/le pasé tu conversación a una persona/);
    expect(e.alModelo).toHaveLength(llamadas);
    expect((await e.casos())[0]?.resumen).toBe('Hace días que no me asignan ninguna carrera · Ok');
  });

  it('la pasada del reloj no manda promesas: el caso sigue para el equipo', async () => {
    const e = await escenario(PROMETE);
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto) SELECT 'mm1', id, 'whatsapp', 'persona', 'Llevo cuatro días conectado y nada de nada' FROM camila_personas WHERE usuario_id = ?",
      ).bind(e.rep.id),
      e.m.DB.prepare(
        "INSERT INTO camila_casos (id, persona_id, resumen, motivo) SELECT 'k1', id, 'x', 'no_supo' FROM camila_personas WHERE usuario_id = ?",
      ).bind(e.rep.id),
      e.m.DB.prepare(
        "UPDATE camila_personas SET canal_ultimo = 'whatsapp' WHERE usuario_id = ?",
      ).bind(e.rep.id),
    ]);
    expect(await retomarCasosDeCamila(e.env as unknown as Env, e.m.DB)).toMatchObject({
      revisados: 1,
      contestados: 0,
      alEquipo: 1,
    });
    expect(await e.casos()).toHaveLength(1);
  });

  it('qué es promesa, qué es oferta y qué solo informa', () => {
    for (const x of [
      'Le paso tu caso al equipo para que lo revisen.',
      'Lo reporto con el equipo técnico.',
      'Ya lo dejo reportado.',
      'Ahora sí, paso tu caso del servicio que no quedó registrado al equipo.',
      'Eso lo dejo claro en el reporte.',
      'I’ll pass this to the team.',
      '我已将您的问题转交给客服团队。',
      '工作人员会联系您。',
      'Sí, ya le pasé tu caso al equipo.',
      'Sí, al equipo ya le paso tu caso.',
      'Ya le pasé tu caso al equipo, si quieres puedes seguir contándome.',
      'Ya he pasado tu caso al equipo.',
      'Acabo de pasar tu caso al equipo.',
      'He enviado tu caso a soporte.',
      'Lo voy a escalar al equipo.',
      'Ya informé al equipo.',
      'Ya avisé al equipo para que lo revise.',
      'Te lo paso al equipo ahora mismo.',
      'Le paso al equipo lo que me cuentas.',
      'I’ve let the team know.',
      'Voy a pasar tu caso a una persona de mi equipo para que lo revise.',
      'Ya lo reporté para que el equipo técnico lo revise.',
      'Le paso tu pedido al equipo de Divoox.',
      'Ya lo escalé.',
      'Reporté tu problema.',
      'Lo dejo en manos del equipo.',
      'I’ve forwarded your case to support.',
    ])
      expect(promesaDe(x), x).toBe('hace');
    for (const x of [
      'El caso queda con el equipo técnico, que te escribe por aquí.',
      'Eso ya está en el reporte del equipo técnico.',
      'Tu pregunta queda anotada para el equipo.',
      'El equipo te va a contactar pronto.',
      'El equipo de soporte se pondrá en contacto contigo.',
      'The team will get back to you.',
      'El equipo lo va a revisar y te avisa.',
      'El equipo te avisará por aquí.',
      'Ya está reportado.',
      'Someone from our team will reach out.',
    ])
      expect(promesaDe(x), x).toBe('ya_lo_tiene');
    for (const x of [
      'Eso lo confirma el equipo.',
      'El equipo revisa tus papeles y te aprueba.',
      'Cada paso se abre con un toque y el equipo revisa todo.',
      'Si sigue igual, dime y lo paso al equipo.',
      'Y si quieres, le paso tu caso al equipo.',
      '¿Te lo paso ahora al equipo?',
      'Escribe por este chat y el equipo te lo pasa.',
      'Quedó reportado al equipo técnico con el número de caso F-8WGCQ.',
      'Tu pedido está en revisión.',
      'En el siguiente paso eliges tu equipo.',
      'En el último paso tocas «Unirme al equipo».',
      'Te paso el enlace para que te unas al equipo: https://divoox.com/join',
      'Te lo paso para que puedas unirte al equipo.',
      'Envíe su documento a soporte@divoox.com.',
      'Reporte el problema al equipo desde «Ayuda».',
      'Le paso tu caso al equipo si quieres.',
      'Si ya le pasé tu caso al equipo, solo falta esperar.',
      'The team will review your documents.',
      'Después de registrarte, el equipo te va a contactar.',
      'En cuanto lo hagas, el equipo lo revisará y te notificará.',
      'Si necesitas una nueva, escríbeme por aquí y el equipo la revisará otra vez.',
      'El equipo te va a contactar solo si falta algún documento.',
    ])
      expect(promesaDe(x), x).toBeNull();
    expect(ofrecePasarlo('Lo ve el equipo.\n\n¿Te lo paso?')).toBe(true);
    expect(ofrecePasarlo('Te dejo el texto para el grupo.\n\n¿Te lo paso así?')).toBe(false);
    expect(ofrecePasarlo('¿Te ayudo con algo más?')).toBe(false);
    for (const x of ['Sí', 'ok', 'sí por favor', 'Dale']) expect(aceptaLaOferta(x), x).toBe(true);
    for (const x of ['Sí, gracias', 'Dale, gracias']) expect(aceptaLaOferta(x), x).toBe(true);
    for (const x of ['ok gracias', 'bueno ya lo resolví gracias', 'listo, ya quedó'])
      expect(aceptaLaOferta(x), x).toBe(false);
    for (const x of ['No', 'sí pero ya se arregló', 'sí tengo la app y no me sale nada de nada'])
      expect(aceptaLaOferta(x), x).toBe(false);
    expect(sinPromesas('Reinicia la app. Le paso tu caso al equipo.\n\n1. Abre Ajustes.')).toBe(
      'Reinicia la app.\n\n1. Abre Ajustes.',
    );
  });
});

describe('C-CAMILA-CONTESTADORES: el contestador de otro negocio', () => {
  const NEGOCIOS = [
    'Hola 🙋 te saluda *Ejemplo.Marketing*.\nEste mensaje✉️ es un mensaje✉️ en automático.',
    'Hola! 👋 Gracias por escribir a Snacks Ejemplo. Te presentamos nuestro producto.',
    'Gracias por comunicarte en breve te atendere ?',
    'Gracias por comunicarte 𝗰𝗼𝗻 𝘁𝘂 Ejemplo. ¿Cómo puedo ayudarte?😋',
    '¡Bienvenido/a a Ejemplo! 🍗 Gracias por escribirnos. ¿Deseas consultar nuestro menú?',
    'Buenos Dias/Tardes. En el Momento no Puedo Responder. A la brevedad lo Haré.',
    'En este momento no puedo responder, pero lo haré lo antes posible. 😉',
    'Gracias por tu mensaje. En breves momentos le Responderé.',
    'Mensaje automático. En este momento el local está cerrado.',
    'Hola, mi nombre es Ana Ejemplo, asesora. ¿Me indicas cuál es tu nombre y cómo puedo ayudarte?',
    '¡Hola! Te saluda el Lic. Ejemplo. En estos momentos no me encuentro disponible. Déjame tu nombre completo.',
    'Thank you for contacting Example Shop! We will get back to you as soon as possible.',
  ];
  const PERSONAS = [
    'Hola',
    'Hola, buenas tardes',
    'Gracias por la información',
    'Hola gracias por comunicarse conmigo, todavía no me llegan carreras',
    'Buenas tardes, gracias por su atención prestada',
    'Ok cuando pidan un viaje me pueden contactar cierto ?',
    'No tengo como comunicarme con el conductor',
    'Hola, mi nombre es Ana y no puedo entrar a mi cuenta',
    'En este momento no puedo conectarme, estoy de viaje',
    '¿Cuál es el horario para trabajar?',
    // Lo que el revisor de calidad encontró callado (23 dic): son personas con un problema.
    'En este momento no puedo entrar a la app, ayúdenme lo antes posible',
    'Por ahora no puedo recargar, ayúdenme lo antes posible por favor',
    'Buenas, le saluda Carlos Ejemplo, soy conductor y me sale que no estoy disponible',
    'Gracias por tu mensaje, pero pronto se me vence la promoción y no me cargan el saldo',
    'Gracias por escribirme. ¿Cómo puedo registrarme como conductor?',
    'Gracias por escribir, hemos recibido el pago pero el saldo no aparece',
    'Gracias por escribirnos',
    'Bienvenido a Divoox dice la pantalla y de ahí no pasa, como puedo hacer',
    'Thanks for contacting me, we will need help with my account',
    'Me cobraron 3$ y eran 2$, ayer también 5$',
    'No me deja guardar el horario de atención',
    'Estoy fuera de la oficina y no puedo abrir la app, ¿qué hago?',
    'Gracias por tu mensaje, no puedo recargar',
    'Gracias por tu mensaje, pronto te mando la captura',
    'Gracias por escribir. En un momento le paso mi cédula',
  ];
  it('se reconoce al negocio y no se confunde a una persona', () => {
    for (const x of NEGOCIOS) expect(esRespuestaAutomatica(x), x).toBe(true);
    for (const x of PERSONAS) expect(esRespuestaAutomatica(x), x).toBe(false);
  });
  it('no se le contesta ni abre caso; la persona que saluda después sí recibe respuesta', async () => {
    const e = await escenario();
    for (const x of NEGOCIOS.slice(0, 5)) expect(await e.dice(x), x).toBe('');
    expect(await e.casos()).toHaveLength(0);
    expect(await e.dice('Hola, buenas tardes')).not.toBe('');
  });
});
