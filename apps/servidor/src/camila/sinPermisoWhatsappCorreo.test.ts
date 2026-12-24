import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VERSION_AVISO_IA, VERSION_LINEA_IA, VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { usarTransporteCorreo } from '../correo';
import { mundo } from '../pruebas/ayuda';
import { pideHumano } from './identidad';
import { type LlamadaModelo, hoy, usarModeloCamila } from './modelo';
import { personaPorId, unirConCorreo } from './memoria';
import { retomarCasosDeCamila } from './retomarCasos';

/**
 * C-CAMILA-IA-SIN-PREGUNTAR (23 dic 2026, orden de Richard: «no tenemos necesidad de estarle
 * preguntando a nadie si firmó… todo el que nos pregunte cosas le vamos a responder con la IA»; y el
 * mismo día: «No hay nadie que no le respondamos. A todo el que sea le vamos a responder») — todos los
 * países. Por WhatsApp y por correo Camila contesta con el modelo a todos, también a quien tiene un «no»
 * guardado. Ese «no» no se toca y vale dentro de las apps y en el chat de la web; y a quien lo tiene, por
 * WhatsApp y correo solo le sale al proveedor lo que escribe AHORA: nada de su cuenta, del resumen, de sus
 * reportes ni de lo anterior, y lo de su cuenta lo contesta el código. Lo que la persona
 * escribió en la app sin su permiso nunca sale al proveedor desde otro canal.
 */
const META = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  META_APP_SECRET: 'secreto-de-prueba-de-la-app',
  WHATSAPP_HUELLA_SECRETO: 'huella-de-prueba-'.repeat(3),
};
const SECRETO_CORREO = 's'.repeat(48);
const CELULAR = '584121234567';
/** Una pregunta que las reglas no saben: solo la contesta el modelo. */
const PREGUNTA = '¿Puedo viajar con mi perro grande y una bicicleta plegable?';
const DEL_MODELO = 'Sí, avísale a tu conductor antes de salir.';

afterEach(() => {
  vi.unstubAllGlobals();
  usarModeloCamila(null);
  usarTransporteCorreo(null);
});

async function escenario() {
  const llamadas: Parameters<LlamadaModelo>[1][] = [];
  usarModeloCamila(async (_env, p) => {
    llamadas.push(p);
    return { partes: [{ text: DEL_MODELO }], entrada: 900, salida: 60 };
  });
  const correos: { para: string; texto: string }[] = [];
  usarTransporteCorreo(
    async (_u, init) => {
      const c = JSON.parse(String(init.body)) as {
        to?: { address: string }[];
        para?: string;
        text?: string;
        texto?: string;
      };
      correos.push({ para: c.para ?? c.to?.[0]?.address ?? '', texto: c.texto ?? c.text ?? '' });
      return new Response(JSON.stringify({ ok: true, success: true, id: 'h1', message_id: 'm1' }));
    },
    { omitirDePrueba: false },
  );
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
    GERENTE_SECRETO: SECRETO_CORREO,
    SITIO_URL: 'https://divoox.com',
    CORREO_HILO_URL: 'https://hilo.ejemplo.com',
  });
  const cuenta = async (rol: 'cliente' | 'repartidor', nombre: string) => {
    const u = await m.cuenta(rol, nombre);
    await m.DB.prepare(
      "UPDATE usuarios SET idioma = 'es', telefono = ?, telefono_canonico = ? WHERE id = ?",
    )
      .bind(`+${CELULAR}`, CELULAR, u.id)
      .run();
    // Su ficha del chat, en español y sin haber contestado el permiso.
    await m.DB.prepare(
      "INSERT OR IGNORE INTO camila_personas (id, usuario_id, nombre) VALUES ('p-' || ?1, ?1, ?2)",
    )
      .bind(u.id, nombre)
      .run();
    await m.DB.prepare("UPDATE camila_personas SET idioma = 'es', pais = 'VE' WHERE usuario_id = ?")
      .bind(u.id)
      .run();
    const correo = (await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(u.id)
      .first<{ correo: string }>())!.correo;
    await m.confirmarCorreo(u.id);
    return { ...u, correo };
  };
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
  const correo = (de: string, texto: string) => {
    n++;
    return m.crudo('/datos/gerente/camila/correo', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${SECRETO_CORREO}`,
        'content-type': 'application/json',
        'cf-connecting-ip': `10.77.${Math.floor(Math.random() * 250)}.${n}`,
      },
      body: JSON.stringify({
        de,
        asunto: 'Una pregunta',
        texto,
        messageId: `<c-${n}-${Math.random().toString(36).slice(2)}@buzon.test>`,
        autenticado: true,
      }),
    });
  };
  /** Un mensaje del chat; `app` = la cabecera que manda la app instalada. */
  const chat = async (token: string, texto: string, canal: 'web' | 'app', extra: object = {}) => {
    const r = await m.crudo('/datos/camila/mensaje', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        ...(canal === 'app' ? { 'x-tumbite-app': 'repartidor/0.1.165' } : {}),
      },
      body: JSON.stringify({ texto, canal, ...extra }),
    });
    return (await r.json()) as { respuesta: string | null; permisoIa: boolean | null };
  };
  const permiso = (id: string, valor: number | null, version: string | null) =>
    m.DB.prepare(
      'UPDATE camila_personas SET permiso_ia = ?, permiso_ia_version = ? WHERE usuario_id = ?',
    )
      .bind(valor, version, id)
      .run();
  const guardado = (id: string) =>
    m.DB.prepare(
      'SELECT permiso_ia AS permiso, permiso_ia_version AS version FROM camila_personas WHERE usuario_id = ?',
    )
      .bind(id)
      .first<{ permiso: number | null; version: string | null }>();
  return { m, llamadas, correos, whatsapps, cuenta, wa, correo, chat, permiso, guardado };
}
const enviado = (llamadas: unknown[]) => JSON.stringify(llamadas);

describe('C-CAMILA-IA-SIN-PREGUNTAR: WhatsApp y correo contestan con el modelo sin pedir permiso', () => {
  it('WhatsApp: quien nunca contestó recibe la respuesta del modelo, sin aviso, sin pregunta y sin guardar un «sí»', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    expect((await e.wa(PREGUNTA)).status).toBe(200);
    expect(e.llamadas.length).toBeGreaterThan(0);
    expect(e.whatsapps).toHaveLength(1);
    expect(e.whatsapps[0]).toContain('avísale a tu conductor');
    expect(e.whatsapps[0]).not.toMatch(/permiso|inteligencia artificial|asistente virtual/i);
    // WhatsApp no necesita permiso: por eso tampoco lo escribe.
    expect(await e.guardado(u.id)).toEqual({ permiso: null, version: null });
  });

  it('WhatsApp: un «sí» que venció con el texto viejo cuenta como «nunca contestó», y un número sin cuenta también se contesta', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    await e.permiso(u.id, 1, 'explicito-2026-11-21');
    await e.wa(PREGUNTA);
    expect(e.llamadas.length).toBeGreaterThan(0);
    const antes = e.llamadas.length;
    await e.wa(PREGUNTA, '584149990000');
    expect(e.llamadas.length).toBeGreaterThan(antes);
    expect(e.whatsapps).toHaveLength(2);
  });

  it('correo: quien nunca contestó recibe la respuesta del modelo', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    await e.correo(u.correo, PREGUNTA);
    expect(e.llamadas.length).toBeGreaterThan(0);
    expect(e.correos.some((c) => c.texto.includes('avísale a tu conductor'))).toBe(true);
    expect(await e.guardado(u.id)).toEqual({ permiso: null, version: null });
  });

  it('WhatsApp: con un «no» guardado también contesta el modelo, el «no» queda igual y dentro de Driver sigue sin modelo', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    const no = { permiso: 0, version: `explicito-${VERSION_PERMISO_IA_CHAT}/app` };
    await e.permiso(u.id, no.permiso, no.version);
    await e.wa(PREGUNTA);
    expect(e.llamadas.length).toBeGreaterThan(0);
    expect(e.whatsapps).toHaveLength(1);
    expect(e.whatsapps[0]).toContain('avísale a tu conductor');
    expect(e.whatsapps[0]).not.toMatch(/permiso|inteligencia artificial|asistente virtual/i);
    expect(await e.guardado(u.id)).toEqual(no);
    // La misma persona, dentro de la app: su «no» vale.
    const antes = e.llamadas.length;
    const r = await e.chat(u.token, '¿Y con dos perros?', 'app');
    expect(e.llamadas).toHaveLength(antes);
    expect(r.permisoIa).toBe(false);
    expect(r.respuesta).toMatch(/una persona de nuestro equipo/i);
  });

  it('correo: con un «no» guardado también contesta el modelo, el «no» queda igual y el chat de la app sigue sin modelo', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    const no = { permiso: 0, version: `explicito-${VERSION_PERMISO_IA_CHAT}/web` };
    await e.permiso(u.id, no.permiso, no.version);
    await e.correo(u.correo, PREGUNTA);
    expect(e.llamadas.length).toBeGreaterThan(0);
    expect(e.correos.some((c) => c.texto.includes('avísale a tu conductor'))).toBe(true);
    expect(await e.guardado(u.id)).toEqual(no);
    const antes = e.llamadas.length;
    await e.chat(u.token, '¿Y con dos perros?', 'app');
    expect(e.llamadas).toHaveLength(antes);
    expect(await e.guardado(u.id)).toEqual(no);
  });

  it('el «no» del aviso de Driver: contesta el modelo por WhatsApp y por correo, no se cambia, y su chat de Driver sigue sin modelo', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.m.DB.prepare(
      'INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, 0, ?)',
    )
      .bind(u.id, `${VERSION_AVISO_IA}/android/registro`)
      .run();
    await e.wa(PREGUNTA);
    const porWhatsapp = e.llamadas.length;
    expect(porWhatsapp).toBeGreaterThan(0);
    await e.correo(u.correo, PREGUNTA);
    const antes = e.llamadas.length;
    expect(antes).toBeGreaterThan(porWhatsapp);
    await e.chat(u.token, '¿Y con dos perros?', 'app');
    expect(e.llamadas).toHaveLength(antes);
    expect(await e.guardado(u.id)).toEqual({ permiso: null, version: null });
    expect(
      await e.m.DB.prepare('SELECT acepto FROM verificacion_permiso_ia WHERE conductor_id = ?')
        .bind(u.id)
        .first<number>('acepto'),
    ).toBe(0);
  });

  it('con un «no» guardado, quien pide una persona por WhatsApp o por correo pasa al equipo, sin modelo', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/web`);
    const casos = () =>
      e.m.DB.prepare(
        "SELECT COUNT(*) AS n FROM camila_casos WHERE motivo = 'pide_persona' AND estado = 'abierto'",
      ).first<number>('n');
    await e.wa('quiero hablar con una persona');
    expect(await casos()).toBe(1);
    await e.m.DB.prepare("UPDATE camila_casos SET estado = 'cerrado'").run();
    await e.correo(u.correo, 'quiero hablar con una persona');
    expect(await casos()).toBe(1);
    expect(e.llamadas).toHaveLength(0);
  });

  it('el tope del día alcanzado: sigue contestando sin IA y el equipo recibe el aviso una vez', async () => {
    const e = await escenario();
    await e.cuenta('cliente', 'Paula Persona');
    await e.m.DB.prepare(
      'INSERT INTO camila_gasto (dia, microdolares, llamadas) VALUES (?, 99000000, 1)',
    )
      .bind(hoy())
      .run();
    await e.wa('¿Cómo pido un viaje en moto?');
    await e.wa(PREGUNTA);
    expect(e.llamadas).toHaveLength(0);
    expect(e.whatsapps).toHaveLength(2);
    expect(e.correos.filter((c) => c.para === 'equipo@windoce.com')).toHaveLength(1);
  });

  it.each([
    ['nunca contestó', null, 1],
    ['con un «no»: lo escrito antes no sale y el caso sigue para el equipo', 0, 0],
  ])('el caso que quedó abierto se retoma una sola vez: %s', async (_caso, valor, contestados) => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    if (valor === 0) await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
    const p = `p-${u.id}`;
    const { results } = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(u.id)
      .all<{ id: string }>();
    const id = results[0]?.id ?? p;
    await e.m.DB.prepare("UPDATE camila_personas SET canal_ultimo = 'whatsapp' WHERE id = ?")
      .bind(id)
      .run();
    await e.m.DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('m1', ?, 'whatsapp', 'persona', ?, datetime('now', '-1 hours'))",
    )
      .bind(id, PREGUNTA)
      .run();
    await e.m.DB.prepare(
      "INSERT INTO camila_casos (id, persona_id, resumen, motivo, creado_en) VALUES ('k1', ?, 'pregunta', 'sin_permiso_ia', datetime('now', '-1 hours'))",
    )
      .bind(id)
      .run();
    const env = {
      ...META,
      CAMILA_RAFAGA_MS: '0',
      DB: e.m.DB,
      DEEPSEEK_API_KEY: 'llave-de-prueba',
      SITIO_URL: 'https://divoox.com',
    } as unknown as Parameters<typeof retomarCasosDeCamila>[0];
    expect(await retomarCasosDeCamila(env, e.m.DB)).toMatchObject({ revisados: 1, contestados });
    expect(e.whatsapps).toHaveLength(contestados);
    expect(e.llamadas.length > 0).toBe(contestados === 1);
    expect(await retomarCasosDeCamila(env, e.m.DB)).toMatchObject({ revisados: 0 });
    expect(e.whatsapps).toHaveLength(contestados);
  });
});

describe('C-CAMILA-IA-SIN-PREGUNTAR: lo de dentro de las apps no se mezcla', () => {
  const EN_LA_APP = 'SECRETO-DE-LA-APP mi clave del portón es azul';

  it.each([
    ['nunca contestó', null],
    ['dijo que no', 0],
  ])(
    'lo que escribió en la app sin su permiso (%s) no sale al proveedor desde WhatsApp ni desde el correo',
    async (_caso, valor) => {
      const e = await escenario();
      const u = await e.cuenta('repartidor', 'Marina Ejemplo');
      if (valor === 0) await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
      await e.chat(u.token, EN_LA_APP, 'app');
      await e.m.DB.prepare('UPDATE camila_personas SET resumen = ? WHERE usuario_id = ?')
        .bind(EN_LA_APP, u.id)
        .run();
      expect(e.llamadas).toHaveLength(0);
      await e.wa(PREGUNTA);
      await e.correo(u.correo, PREGUNTA);
      expect(e.llamadas.length).toBeGreaterThan(1);
      expect(enviado(e.llamadas)).toContain('perro grande');
      expect(enviado(e.llamadas)).not.toContain('SECRETO-DE-LA-APP');
    },
  );

  /**
   * Todo lo que la persona dejó escrito dentro de la app, por cada puerta por la que podría llegar al
   * proveedor: el hilo, el resumen, un fallo ya reportado, uno a medias, la respuesta que lo repite y el
   * formulario terminado por WhatsApp. Cada texto lleva su marca.
   */
  const DE_LA_APP = /DE-LA-APP/;
  async function conRastroDeLaApp(e: Awaited<ReturnType<typeof escenario>>, usuarioId: string) {
    const id = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(usuarioId)
      .first<string>('id');
    const mensaje = (m: string, canal: string, autor: string, texto: string, h: string | null) =>
      e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, herramienta, creado_en) VALUES (?, ?, ?, ?, ?, ?, datetime('now', '-5 minutes'))",
      ).bind(m, id, canal, autor, texto, h);
    await e.m.DB.batch([
      mensaje('a1', 'app', 'persona', 'HILO-DE-LA-APP', null),
      mensaje('a2', 'app', 'camila', 'RESPUESTA-DE-LA-APP', null),
      mensaje('a3', 'whatsapp', 'camila', 'Quedó guardado: FICHA-DE-LA-APP', 'ficha_lista'),
      e.m.DB.prepare('UPDATE camila_personas SET resumen = ? WHERE id = ?').bind(
        'RESUMEN-DE-LA-APP',
        id,
      ),
      e.m.DB.prepare(
        "INSERT INTO camila_fallos (id, huella, codigo, tipo, titulo) VALUES ('f1', 'h1', 'F-UNO', 'otro', 'x')",
      ),
      e.m.DB.prepare(
        "INSERT INTO camila_reportes_fallo (id, persona_id, fallo_id, tipo, estado, inicial, resumen, creado_en, completo_en) VALUES ('r2', ?, 'f1', 'otro', 'completo', 'x', 'CASO-DE-LA-APP', datetime('now', '-5 minutes'), datetime('now', '-4 minutes'))",
      ).bind(id),
      e.m.DB.prepare(
        "INSERT INTO camila_reportes_fallo (id, persona_id, tipo, inicial, campos_json, captura_lectura, contexto_json, turnos, creado_en) VALUES ('r1', ?, 'otro', 'INICIAL-DE-LA-APP', ?, 'CAPTURA-DE-LA-APP', ?, 1, datetime('now', '-5 minutes'))",
      ).bind(
        id,
        JSON.stringify({
          que_paso: 'CAMPO-DE-LA-APP',
          entendido: 'ENTENDIDO-DE-LA-APP',
          ultimo: 'donde',
        }),
        JSON.stringify({ aparato: 'CONTEXTO-DE-LA-APP' }),
      ),
    ]);
  }
  /** El proveedor simulado pide todas las herramientas de lectura antes de contestar. */
  const conHerramientas = (llamadas: Parameters<LlamadaModelo>[1][]) => {
    const pedir = (...nombres: string[]) => ({
      partes: nombres.map((name) => ({ functionCall: { name, args: { tema: 'saldo' } } })),
      entrada: 1,
      salida: 1,
    });
    usarModeloCamila(async (_env, p) => {
      // Una copia: el cerebro sigue agregando turnos a la misma lista.
      llamadas.push(structuredClone(p));
      const vueltas = JSON.stringify(p.turnos).split('functionResponse').length - 1;
      if (!p.herramientas?.length || vueltas >= 5)
        return { partes: [{ text: DEL_MODELO }], entrada: 1, salida: 1 };
      return vueltas === 0
        ? pedir('estado_cuenta', 'explicar_saldo', 'buscar_respuesta')
        : pedir('mi_equipo', 'mi_saldo_divoox');
    });
  };

  describe.each([
    ['nunca contestado', null],
    ['vencido por versión', 'vencido'],
    ['negado', 'no'],
    ['retirado', 'retiro'],
  ])('contenido completo de lo que se envía, con el permiso de la app %s', (_caso, permiso) => {
    async function preparar() {
      const e = await escenario();
      const u = await e.cuenta('repartidor', 'Marina Ejemplo');
      const contestar = (acepto: boolean) =>
        e.m.llamar(
          'POST',
          '/datos/camila/permiso-ia',
          { acepto, version: VERSION_PERMISO_IA_CHAT },
          u.token,
          { 'x-tumbite-app': 'repartidor/0.1.165' },
        );
      if (permiso === 'retiro') await contestar(true);
      await conRastroDeLaApp(e, u.id);
      await e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) SELECT 'w0', id, 'whatsapp', 'persona', 'ANTES-POR-WHATSAPP', datetime('now', '-6 minutes') FROM camila_personas WHERE usuario_id = ?",
      )
        .bind(u.id)
        .run();
      if (permiso === 'vencido') await e.permiso(u.id, 1, 'explicito-2026-11-21');
      else if (permiso) await contestar(false);
      conHerramientas(e.llamadas);
      return { e, u };
    }
    const dijoQueNo = permiso === 'no' || permiso === 'retiro';
    /**
     * Nunca nada de la app. Con un «no», solo el mensaje de ahora. Sin un «no», también el número y el
     * estado del caso, lo hablado por WhatsApp y los datos de la cuenta.
     */
    const comprobar = (llamadas: Parameters<LlamadaModelo>[1][]) => {
      expect(enviado(llamadas)).not.toMatch(DE_LA_APP);
      expect(enviado(llamadas)).toContain('perro grande');
      if (dijoQueNo) {
        expect(llamadas).toHaveLength(1);
        expect(llamadas[0]?.turnos).toHaveLength(1);
        expect(llamadas[0]?.herramientas).toEqual([]);
        expect(enviado(llamadas)).not.toMatch(
          /functionResponse|Ficha de la persona|F-UNO|en revisión|Marina|ANTES-POR-WHATSAPP|cuenta_verificada/,
        );
        return;
      }
      expect(enviado(llamadas)).toContain('ANTES-POR-WHATSAPP');
      expect(enviado(llamadas)).toContain('functionResponse');
      expect(enviado(llamadas)).toContain('F-UNO');
      expect(enviado(llamadas)).toContain('en revisión');
      expect(enviado(llamadas)).toContain('Marina Ejemplo');
      expect(enviado(llamadas)).toMatch(/pais[^a-z]+VE/);
    };

    it('por WhatsApp', async () => {
      const { e } = await preparar();
      await e.wa(PREGUNTA);
      comprobar(e.llamadas);
    });

    it('por correo, con el reporte a medias de la app que sigue ahí y después otra pregunta', async () => {
      const { e, u } = await preparar();
      // Sigue con las preguntas del código y se cierra: el cierre repite lo de la app, y no sale.
      await e.correo(u.correo, 'En la pantalla de recargar');
      expect(e.llamadas).toHaveLength(0);
      expect(e.correos.some((c) => c.texto.includes('ENTENDIDO-DE-LA-APP'))).toBe(true);
      await e.correo(u.correo, PREGUNTA);
      comprobar(e.llamadas);
    });
  });

  describe('con un «no» guardado, lo de su cuenta lo contesta el código', () => {
    const conNo = async (rol: 'cliente' | 'repartidor') => {
      const e = await escenario();
      const u = await e.cuenta(rol, 'Marina Ejemplo');
      await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
      return { e, u };
    };

    it.each([
      ['cliente', '¿Cuánto saldo tengo?', /Saldo Divoox hoy/],
      ['repartidor', '¿Cuánto saldo tengo?', /saldo para comisiones/i],
      ['repartidor', '¿Cuál es el estado de mi cuenta?', /./],
      ['repartidor', '¿Cómo va mi equipo?', /equipo/i],
      ['repartidor', '¿Cuándo puedo hacer mi retiro?', /./],
      ['repartidor', '¿Cómo retiro mis ganancias a mi pago móvil?', /withdraw-to-mobile-payment/],
      ['cliente', 'Quiero retirar lo que tengo ahí', /./],
    ] as const)(
      '%s: «%s» recibe respuesta por los dos canales, sin modelo',
      async (rol, q, dice) => {
        const { e, u } = await conNo(rol);
        await e.wa(q);
        await e.correo(u.correo, q);
        expect(e.whatsapps).toHaveLength(1);
        expect(e.whatsapps[0]).toMatch(dice);
        expect(e.whatsapps[0]).not.toMatch(/no te entendí/i);
        const respuestas = e.correos.filter(
          (c) => c.para === u.correo && c.texto.includes('del equipo de soporte de Divoox'),
        );
        expect(respuestas).toHaveLength(1);
        expect(respuestas[0]?.texto).toMatch(dice);
        expect(e.llamadas).toHaveLength(0);
      },
    );

    it('en chino: el saldo no sale ni para traducirlo; la respuesta del modelo sí se traduce', async () => {
      const { e } = await conNo('cliente');
      await e.wa('我的账户 saldo balance 是多少？');
      expect(e.whatsapps).toHaveLength(1);
      expect(e.llamadas).toHaveLength(0);
      await e.wa('我可以带一只大狗和一辆折叠自行车吗？');
      expect(e.llamadas.length).toBeGreaterThan(1);
      expect(enviado(e.llamadas)).not.toMatch(/Marina|balance/i);
    });

    it('un reporte de fallo por correo sigue con las preguntas del código', async () => {
      const { e, u } = await conNo('cliente');
      await e.correo(u.correo, 'La app se cierra sola cuando abro el mapa');
      await e.correo(u.correo, 'En la pantalla de pedir');
      expect(
        e.correos.filter(
          (c) => c.para === u.correo && c.texto.includes('del equipo de soporte de Divoox'),
        ),
      ).toHaveLength(2);
      expect(e.llamadas).toHaveLength(0);
    });

    it('dos preguntas seguidas: la segunda no lleva la primera', async () => {
      const { e } = await conNo('cliente');
      await e.wa(`${PREGUNTA} PRIMERA-PREGUNTA`);
      const antes = e.llamadas.length;
      await e.wa('¿Y puedo llevar una planta alta en el asiento?');
      expect(e.llamadas.length).toBeGreaterThan(antes);
      expect(enviado(e.llamadas.slice(antes))).toContain('planta alta');
      expect(enviado(e.llamadas.slice(antes))).not.toMatch(/PRIMERA-PREGUNTA|avísale/);
    });
  });

  it('un fallo contado por correo sí lleva de qué trata: consta que nació en un canal permitido', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    const id = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(u.id)
      .first<string>('id');
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('c1', ?, 'correo', 'persona', 'no carga', datetime('now', '-1 hours'))",
      ).bind(id),
      e.m.DB.prepare(
        "INSERT INTO camila_fallos (id, huella, codigo, tipo, titulo) VALUES ('f1', 'h1', 'F-UNO', 'otro', 'x')",
      ),
      e.m.DB.prepare(
        "INSERT INTO camila_reportes_fallo (id, persona_id, fallo_id, tipo, estado, inicial, resumen, creado_en, completo_en) VALUES ('r2', ?, 'f1', 'otro', 'completo', 'x', 'CONTADO-POR-CORREO', datetime('now', '-1 hours'), datetime('now', '-1 hours'))",
      ).bind(id),
    ]);
    await e.wa(PREGUNTA);
    expect(enviado(e.llamadas)).toContain('CONTADO-POR-CORREO');
  });

  it.each(['iPhone; CPU iPhone OS 18_0', 'iPad; CPU OS 18_0', 'Macintosh; Intel Mac OS X 10_15_7'])(
    'la página abierta dentro de la app (%s) sin su «sí»: ninguna llamada, y lo escrito ahí no sale después',
    async (equipo) => {
      for (const valor of [null, 0]) {
        const e = await escenario();
        const u = await e.cuenta('cliente', 'Paula Persona');
        if (valor === 0) await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
        const r = await e.m.crudo('/datos/camila/mensaje', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${u.token}`,
            'user-agent': `Mozilla/5.0 (${equipo}) DivooxApp`,
          },
          body: JSON.stringify({
            texto: 'No me carga la app, PAGINA-DE-LA-APP',
            canal: 'web',
            avisoIa: `${VERSION_LINEA_IA}/web`,
          }),
        });
        expect(r.status).toBe(200);
        expect(e.llamadas).toHaveLength(0);
        await e.wa(PREGUNTA);
        await e.correo(u.correo, PREGUNTA);
        expect(e.llamadas.length).toBeGreaterThan(1);
        expect(enviado(e.llamadas)).not.toMatch(DE_LA_APP);
      }
    },
  );

  it('tampoco sale al juntar mensajes seguidos ni al retomar un caso', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    const id = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(u.id)
      .first<string>('id');
    const enLaApp = (m: string, hace: string) =>
      e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES (?, ?, 'app', 'persona', ?, datetime('now', ?))",
      )
        .bind(m, id, EN_LA_APP, hace)
        .run();
    // Dos mensajes seguidos: uno en la app y otro por WhatsApp.
    await enLaApp('a1', '-1 minutes');
    await e.wa(PREGUNTA);
    expect(e.llamadas.length).toBeGreaterThan(0);
    // Y una repregunta corta después de haber escrito en la app.
    await enLaApp('a2', '-20 seconds');
    await e.wa('¿y eso?');
    expect(enviado(e.llamadas)).not.toContain('SECRETO-DE-LA-APP');
    // Un caso viejo con lo de la app y lo de WhatsApp.
    await e.m.DB.batch([
      e.m.DB.prepare('DELETE FROM camila_mensajes WHERE persona_id = ?').bind(id),
      e.m.DB.prepare("UPDATE camila_personas SET canal_ultimo = 'whatsapp' WHERE id = ?").bind(id),
      e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('w1', ?, 'whatsapp', 'persona', ?, datetime('now', '-1 hours'))",
      ).bind(id, PREGUNTA),
      e.m.DB.prepare(
        "INSERT INTO camila_casos (id, persona_id, resumen, motivo, creado_en) VALUES ('k9', ?, 'pregunta', 'no_supo', datetime('now', '-1 hours'))",
      ).bind(id),
    ]);
    await enLaApp('a3', '-59 minutes');
    const antes = e.llamadas.length;
    await retomarCasosDeCamila(
      {
        ...META,
        CAMILA_RAFAGA_MS: '0',
        DB: e.m.DB,
        DEEPSEEK_API_KEY: 'llave-de-prueba',
        SITIO_URL: 'https://divoox.com',
      } as unknown as Parameters<typeof retomarCasosDeCamila>[0],
      e.m.DB,
    );
    expect(e.llamadas.length).toBeGreaterThan(antes);
    expect(enviado(e.llamadas)).not.toContain('SECRETO-DE-LA-APP');
  });

  it('el «no» de un visitante de la web va con él al confirmar su correo: vale en la app, y por WhatsApp contesta el modelo', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    await e.m.DB.prepare(
      "INSERT INTO camila_personas (id, visitante_hash, permiso_ia, permiso_ia_version) VALUES ('anon', 'h', 0, ?)",
    )
      .bind(`explicito-${VERSION_PERMISO_IA_CHAT}/web`)
      .run();
    const anonima = (await personaPorId(e.m.DB, 'anon'))!;
    expect(Number((await unirConCorreo(e.m.DB, anonima, u.correo)).permiso_ia)).toBe(0);
    await e.chat(u.token, PREGUNTA, 'app');
    expect(e.llamadas).toHaveLength(0);
    await e.wa(PREGUNTA);
    expect(e.llamadas.length).toBeGreaterThan(0);
    expect(e.whatsapps).toHaveLength(1);
    expect((await e.guardado(u.id))?.permiso).toBe(0);
  });

  it('un «sí» de la web (la línea o el explícito) no abre la IA en el chat de Driver', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.permiso(u.id, 1, `${VERSION_LINEA_IA}/web`);
    const r = await e.chat(u.token, PREGUNTA, 'app');
    expect(e.llamadas).toHaveLength(0);
    expect(r.respuesta).toMatch(/una persona de nuestro equipo/i);
    // El explícito contestado en la página web queda como de la web.
    await e.permiso(u.id, null, null);
    await e.m.llamar(
      'POST',
      '/datos/camila/permiso-ia',
      { acepto: true, version: VERSION_PERMISO_IA_CHAT },
      u.token,
    );
    expect((await e.guardado(u.id))?.version).toBe(`explicito-${VERSION_PERMISO_IA_CHAT}/web`);
    await e.chat(u.token, 'Otra pregunta distinta', 'app');
    // Una app que dijera «web» en el mensaje sigue siendo la app.
    await e.m.crudo('/datos/camila/mensaje', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${u.token}`,
        'x-tumbite-app': 'repartidor/0.1.165',
      },
      body: JSON.stringify({ texto: 'Y otra más', canal: 'web' }),
    });
    expect(e.llamadas).toHaveLength(0);
  });

  it('el chat de una página abierta dentro del iPhone pide el permiso de la app; en Android vale la línea', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    const desde = (agente: string, texto: string) =>
      e.m.crudo('/datos/camila/mensaje', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${u.token}`,
          'user-agent': agente,
        },
        body: JSON.stringify({ texto, canal: 'web', avisoIa: `${VERSION_LINEA_IA}/web` }),
      });
    for (const equipo of ['iPhone; CPU iPhone OS 18_0', 'Macintosh; Intel Mac OS X 10_15_7'])
      expect((await desde(`Mozilla/5.0 (${equipo}) DivooxApp`, PREGUNTA)).status).toBe(200);
    expect(e.llamadas).toHaveLength(0);
    expect(await e.guardado(u.id)).toEqual({ permiso: null, version: null });
    // Las apps ya instaladas abren las guías y el seguimiento con un visor sin marca: cuenta igual.
    await desde(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
      PREGUNTA,
    );
    expect(e.llamadas).toHaveLength(0);
    await desde('Mozilla/5.0 (Linux; Android 15) DivooxApp', '¿Y con dos perros?');
    expect(e.llamadas.length).toBeGreaterThan(0);
  });

  it('página dentro de la app de Android: un «no» vale ahí y se puede cambiar; en el navegador contesta el modelo', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    const ANDROID = 'Mozilla/5.0 (Linux; Android 15) DivooxApp';
    const pedir = async (ruta: string, agente: string, cuerpo?: object) => {
      const r = await e.m.crudo(ruta, {
        method: cuerpo ? 'POST' : 'GET',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${u.token}`,
          'user-agent': agente,
        },
        ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
      });
      return (await r.json()) as { permisoIa: boolean | null; respuesta?: string };
    };
    const decir = (agente: string, texto: string) =>
      pedir('/datos/camila/mensaje', agente, {
        texto,
        canal: 'web',
        avisoIa: `${VERSION_LINEA_IA}/web`,
      });
    await e.permiso(u.id, 0, null);
    expect((await pedir('/datos/camila/hilo', ANDROID)).permisoIa).toBe(false);
    const r = await decir(ANDROID, PREGUNTA);
    await decir(
      'Mozilla/5.0 (Linux; Android 14; SM-A155M Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36',
      PREGUNTA,
    );
    expect(e.llamadas).toHaveLength(0);
    expect(r.respuesta).toMatch(/una persona de nuestro equipo/i);
    // En el navegador, a la misma persona le contesta el modelo, sin lo que escribió dentro de la app.
    await decir('Mozilla/5.0 (Macintosh) Safari/605', '¿Y con dos perros?');
    expect(e.llamadas.length).toBeGreaterThan(0);
    expect(JSON.stringify(e.llamadas)).not.toContain(PREGUNTA);
    expect((await e.guardado(u.id))?.permiso).toBe(0);
    // Da su permiso ahí mismo, al pie del chat: vale dentro de las apps.
    await pedir('/datos/camila/permiso-ia', ANDROID, {
      acepto: true,
      version: VERSION_PERMISO_IA_CHAT,
    });
    expect((await e.guardado(u.id))?.version).toBe(`explicito-${VERSION_PERMISO_IA_CHAT}/app`);
    const antes = e.llamadas.length;
    await decir(ANDROID, '¿Y con un gato?');
    expect(e.llamadas.length).toBeGreaterThan(antes);
  });

  it('en la web del navegador, con un «no»: al proveedor va solo el mensaje de ahora; lo de su cuenta lo contesta el código', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/web`);
    await e.m.DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('viejo', ?, 'web', 'persona', 'ANTES-EN-LA-WEB', datetime('now', '-6 minutes'))",
    )
      .bind(`p-${u.id}`)
      .run();
    const linea = { avisoIa: `${VERSION_LINEA_IA}/web` };
    const saldo = await e.chat(u.token, '¿Cuánto saldo tengo?', 'web', linea);
    expect(saldo.respuesta).toMatch(/saldo para comisiones/i);
    expect(e.llamadas).toHaveLength(0);
    await e.chat(u.token, '我的账户余额是多少？', 'web', linea);
    expect(e.llamadas).toHaveLength(0);
    await e.chat(u.token, PREGUNTA, 'web', linea);
    expect(e.llamadas).toHaveLength(1);
    expect(e.llamadas[0]?.turnos).toHaveLength(1);
    expect(e.llamadas[0]?.herramientas).toEqual([]);
    expect(enviado(e.llamadas)).toContain(PREGUNTA);
    expect(enviado(e.llamadas)).not.toMatch(
      /ANTES-EN-LA-WEB|Marina|Ficha de la persona|saldo tengo/,
    );
    expect((await e.guardado(u.id))?.permiso).toBe(0);
  });

  it('el permiso dado en la app y el aviso de Driver siguen abriendo el chat de Driver', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.m.crudo('/datos/camila/permiso-ia', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${u.token}`,
        'x-tumbite-app': 'repartidor/0.1.165',
      },
      body: JSON.stringify({ acepto: true, version: VERSION_PERMISO_IA_CHAT }),
    });
    await e.chat(u.token, PREGUNTA, 'app');
    const conExplicito = e.llamadas.length;
    expect(conExplicito).toBeGreaterThan(0);
    // Con la línea de la web guardada, vale el aviso de Driver.
    await e.permiso(u.id, 1, `${VERSION_LINEA_IA}/web`);
    await e.m.DB.prepare(
      'INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, 1, ?)',
    )
      .bind(u.id, `${VERSION_AVISO_IA}/android/registro`)
      .run();
    await e.chat(u.token, '¿Y con dos perros?', 'app');
    expect(e.llamadas.length).toBeGreaterThan(conExplicito);
  });

  it('un «sí» de la web no abre la IA en un caso abierto desde la app; en uno de la web, sí', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    await e.permiso(u.id, 1, `${VERSION_LINEA_IA}/web`);
    const texto = 'Buenas, vendo empanadas en el centro, me interesa lo de ustedes';
    const caso = (app: boolean) =>
      e.m.crudo('/datos/quejas', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${u.token}`,
          ...(app ? { 'x-tumbite-app': 'cliente/0.1.104' } : {}),
        },
        body: JSON.stringify({ texto }),
      });
    expect((await caso(true)).status).toBe(201);
    expect(e.llamadas).toHaveLength(0);
    expect((await caso(false)).status).toBe(201);
    expect(e.llamadas).toHaveLength(1);
  });

  it('«no quiero que me atienda la inteligencia artificial» es pedir una persona: abre su caso y se le dice', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    await e.wa('Hola, no quiero que me atienda la inteligencia artificial');
    expect(e.llamadas).toHaveLength(0);
    expect(e.whatsapps[0]).toMatch(/persona/);
    const caso = await e.m.DB.prepare(
      "SELECT motivo FROM camila_casos WHERE persona_id = ? AND estado = 'abierto'",
    )
      .bind(`p-${u.id}`)
      .first<{ motivo: string }>();
    expect(caso?.motivo).toBe('pide_persona');
    for (const x of [
      'No autorizo que la IA lea esto',
      'No quiero ninguna IA',
      'No quiero seguir hablando con la IA',
      'No quiero que me sigan contestando con inteligencia artificial',
      'No quiero que le manden mis mensajes a la inteligencia artificial',
      'No quiero que mis mensajes los lea una inteligencia artificial',
      'I do not want to be helped by AI',
      'I don’t want artificial intelligence',
      '我不想使用人工智能',
    ])
      expect(pideHumano(x), x).toBe(true);
    for (const x of [
      '¿Usan inteligencia artificial?',
      'No quiero ir a la Avenida Bolívar',
      'Me gusta la inteligencia artificial',
      'No me aparece la foto que tomé',
      'No quiero la foto con inteligencia artificial, quiero subir la original',
      'No acepto el viaje que me mandó la IA',
      'No autorizo el cobro que hizo la IA',
    ])
      expect(pideHumano(x), x).toBe(false);
  });
});
