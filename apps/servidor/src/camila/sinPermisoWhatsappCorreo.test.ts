import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VERSION_AVISO_IA, VERSION_LINEA_IA, VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { usarTransporteCorreo } from '../correo';
import { darPermisoIa, mundo } from '../pruebas/ayuda';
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
 * WhatsApp y correo solo le sale al proveedor lo que escribe AHORA. Los datos de la cuenta salen por esos
 * canales solo con el permiso dado en la app: a quien nunca contestó (o venció) le van sus mensajes de
 * WhatsApp y correo, y lo de su cuenta lo contesta el código. Lo que la persona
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
/** Lo único que puede pedir el modelo sin permiso de datos: su resultado nunca vuelve a él. */
const SENALES = ['no_se', 'reportar_fallo', 'abrir_caso', 'dato_de_su_cuenta'];
const DEL_MODELO = 'Sí, avísale a tu conductor antes de salir.';

afterEach(() => {
  vi.unstubAllGlobals();
  usarModeloCamila(null);
  usarTransporteCorreo(null);
});

let escenarios = 0;
async function escenario(extra: Record<string, string> = {}) {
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
    ...extra,
  });
  // Cada escenario sale de su propia dirección: el tope de mensajes por minuto es por dirección.
  const ip = `10.77.0.${++escenarios}`;
  const { crudo } = m;
  m.crudo = (ruta, init) => {
    const headers = new Headers(init.headers);
    headers.set('cf-connecting-ip', ip);
    return crudo(ruta, { ...init, headers });
  };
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
      if (!p.herramientas?.some((h) => h.name === 'buscar_respuesta') || vueltas >= 5)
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
     * Nunca nada de la app ni de la cuenta. Con un «no», solo el mensaje de ahora. A quien nunca contestó
     * o venció, también sus mensajes anteriores de WhatsApp y correo.
     */
    const comprobar = (llamadas: Parameters<LlamadaModelo>[1][]) => {
      expect(enviado(llamadas)).not.toMatch(DE_LA_APP);
      expect(enviado(llamadas)).toContain('perro grande');
      expect(enviado(llamadas)).not.toMatch(
        /functionResponse|Ficha de la persona|F-UNO|en revisión|Marina|cuenta_verificada|"pais/,
      );
      const herramientas = llamadas.flatMap((l) => l.herramientas ?? []).map((h) => h.name);
      if (dijoQueNo) {
        expect(llamadas).toHaveLength(1);
        expect(llamadas[0]?.turnos).toHaveLength(1);
        expect(herramientas).toEqual(['dato_de_su_cuenta']);
        expect(enviado(llamadas)).not.toContain('ANTES-POR-WHATSAPP');
        return;
      }
      expect(enviado(llamadas)).toContain('ANTES-POR-WHATSAPP');
      expect(herramientas.filter((h) => !SENALES.includes(h))).toEqual([]);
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

  describe.each([
    ['con un «no» guardado', 0],
    ['sin haber contestado nunca', null],
  ])('%s, lo de su cuenta lo contesta el código', (_caso, valor) => {
    const conNo = async (rol: 'cliente' | 'repartidor') => {
      const e = await escenario();
      const u = await e.cuenta(rol, 'Marina Ejemplo');
      if (valor === 0) await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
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
      expect(enviado(e.llamadas)).not.toMatch(/Marina|Balance today|Saldo Divoox hoy/);
    });
  });

  describe.each([
    ['con un «no»', 0],
    ['sin haber contestado', null],
  ])('%s: ninguna pregunta por un dato de su cuenta queda en manos del modelo', (_caso, valor) => {
    const conRol = async (rol: 'cliente' | 'repartidor') => {
      const e = await escenario();
      const u = await e.cuenta(rol, 'Marina Ejemplo');
      if (valor === 0) await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
      return e;
    };

    it.each(['cliente', 'repartidor'] as const)(
      '%s: las frases conocidas ni siquiera le llegan',
      async (rol) => {
        const e = await conRol(rol);
        const alModelo: string[] = [];
        const sinEntender: string[] = [];
        for (const q of [
          '¿Cuánto dinero tengo?',
          '¿Cuánta plata me queda?',
          '¿Ya estoy aprobado?',
          '¿Ya me aprobaron?',
          '¿Por qué no me han aprobado?',
          '¿Cuándo me pagan?',
          '¿Dónde está mi pedido?',
          '¿Cuál es mi código de invitación?',
          '¿Cuántas personas tengo en mi equipo?',
          '¿Me llegó la recarga?',
          '¿Cómo va lo mío?',
          '¿Qué pasó con mi recarga?',
          '¿En qué va mi solicitud?',
          '¿Cuánto debo?',
          'How much money do I have?',
          'Am I approved yet?',
          'When do I get paid?',
          'Where is my order?',
          'Did you approve me?',
        ]) {
          await e.m.DB.prepare(
            "UPDATE camila_mensajes SET creado_en = datetime('now', '-2 days')",
          ).run();
          await e.m.DB.prepare('DELETE FROM camila_reportes_fallo').run();
          const antes = e.llamadas.length;
          await e.wa(q);
          if (e.llamadas.length > antes) alModelo.push(q);
          if (/no te entendí|did not quite get/i.test(e.whatsapps.at(-1) ?? ''))
            sinEntender.push(q);
        }
        expect(alModelo).toEqual([]);
        expect(sinEntender).toEqual([]);
        expect(e.whatsapps).toHaveLength(19);
        expect(e.whatsapps[0]).toMatch(
          rol === 'cliente' ? /Saldo Divoox hoy/ : /Tienes dos billeteras/,
        );
      },
    );

    // Lo que ninguna lista de frases reconoce: el modelo solo dice DE QUÉ dato se trata.
    const FRASE = 'Oye, échame una mano con lo que hablamos ayer en la oficina';
    it.each([
      ['saldo', /Saldo Divoox hoy/, 0],
      ['otro', /lo vea alguien del equipo/, 1],
      ['cuenta:clave_secreta', /lo vea alguien del equipo/, 1],
    ])(
      'el modelo marca «%s»: contesta el código y el dato no vuelve al modelo',
      async (tema, dice, casos) => {
        const e = await conRol('cliente');
        usarModeloCamila(async (_env, p) => {
          e.llamadas.push(structuredClone(p));
          return {
            partes: [
              { text: 'dato_de_su_cuenta' },
              { functionCall: { name: 'dato_de_su_cuenta', args: { tema } } },
            ],
            entrada: 1,
            salida: 1,
          };
        });
        await e.wa(FRASE);
        expect(e.llamadas).toHaveLength(1);
        expect(e.whatsapps).toHaveLength(1);
        expect(e.whatsapps[0]).toMatch(dice);
        expect(e.whatsapps[0]).not.toMatch(/dato_de_su_cuenta|clave_secreta/);
        expect(
          await e.m.DB.prepare(
            "SELECT COUNT(*) AS n FROM camila_casos WHERE estado = 'abierto'",
          ).first<number>('n'),
        ).toBe(casos);
        // Un mensaje después, el dato tampoco sale con el historial.
        await e.wa(PREGUNTA);
        expect(enviado(e.llamadas)).not.toMatch(/Saldo Divoox hoy|Marina/);
      },
    );

    it('la marca escrita como texto nunca se le enseña a la persona', async () => {
      const e = await conRol('cliente');
      usarModeloCamila(async (_env, p) => {
        e.llamadas.push(structuredClone(p));
        return { partes: [{ text: 'dato_de_su_cuenta: saldo' }], entrada: 1, salida: 1 };
      });
      await e.wa(FRASE);
      expect(e.whatsapps[0]).toMatch(/lo vea alguien del equipo/);
    });

    const contesta = (e: Awaited<ReturnType<typeof escenario>>, parte: object) =>
      usarModeloCamila(async (_env, p) => {
        e.llamadas.push(structuredClone(p));
        return { partes: [parte as { text: string }], entrada: 1, salida: 1 };
      });
    const marca = (tema?: string) => ({
      functionCall: { name: 'dato_de_su_cuenta', args: tema ? { tema } : {} },
    });

    it.each(['cuenta: saldo', 'Voy a revisarlo.\n[cuenta:estado]'])(
      'la señal corta escrita en su propio renglón tampoco se enseña: %s',
      async (texto) => {
        const e = await conRol('cliente');
        contesta(e, { text: texto });
        await e.wa(FRASE);
        expect(e.whatsapps[0]).toMatch(/lo vea alguien del equipo/);
      },
    );

    it.each([
      'Para crear tu cuenta: abre la app y toca Registrarme.',
      'Lo ves en tu cuenta: saldo, viajes y recibos están en el menú.',
      'Tu cuenta: estado y papeles se miran en Perfil.',
      'En el menú verás:\n- Cuenta: estado\n- Ayuda',
    ])('una respuesta normal con «cuenta:» se entrega y no abre un caso: %s', async (texto) => {
      const e = await conRol('cliente');
      contesta(e, { text: texto });
      await e.wa(FRASE);
      expect(e.whatsapps[0]).toContain(texto);
      expect(
        await e.m.DB.prepare('SELECT COUNT(*) AS n FROM camila_casos').first<number>('n'),
      ).toBe(0);
    });

    it('«me han…» solo es de su cuenta cuando pregunta por su aprobación o su pago', async () => {
      const e = await conRol('cliente');
      await e.wa('Me han dicho que ustedes llevan mascotas, ¿es cierto?');
      expect(e.llamadas).toHaveLength(1);
      expect(e.whatsapps[0]).toContain('avísale a tu conductor');
      for (const q of [
        '¿Por qué no me han aprobado?',
        '¿Ya me han activado?',
        'No me han depositado',
      ]) {
        await e.m.DB.prepare(
          "UPDATE camila_mensajes SET creado_en = datetime('now', '-2 days')",
        ).run();
        await e.wa(q);
      }
      expect(e.llamadas).toHaveLength(1);
    });

    describe('por un correo sin confirmar', () => {
      const sinConfirmar = async () => {
        const e = await conRol('cliente');
        const u = await e.m.DB.prepare(
          "SELECT p.id, u.correo FROM camila_personas p JOIN usuarios u ON u.id = p.usuario_id WHERE u.nombre = 'Marina Ejemplo'",
        ).first<{ id: string; correo: string }>();
        await e.m.DB.batch([
          e.m.DB.prepare('UPDATE usuarios SET correo_confirmado_en = NULL WHERE correo = ?').bind(
            u!.correo,
          ),
          e.m.DB.prepare(
            "INSERT INTO camila_fallos (id, huella, codigo, tipo, titulo) VALUES ('f1', 'h1', 'F-UNO', 'otro', 'x')",
          ),
          e.m.DB.prepare(
            "INSERT INTO camila_reportes_fallo (id, persona_id, fallo_id, tipo, estado, inicial, resumen, creado_en, completo_en) VALUES ('r2', ?, 'f1', 'otro', 'completo', 'x', 'x', datetime('now', '-2 days'), datetime('now', '-2 days'))",
          ).bind(u!.id),
        ]);
        return { e, correo: u!.correo };
      };

      it('no recibe el número ni el estado de un caso (C-CAMILA-CORREO-HILO)', async () => {
        const { e, correo } = await sinConfirmar();
        contesta(e, marca('caso'));
        await e.correo(correo, FRASE);
        expect(e.llamadas).toHaveLength(1);
        expect(e.correos.at(-1)?.texto).toContain('necesito saber que es la tuya');
        expect(enviado(e.correos)).not.toMatch(/F-UNO|equipo técnico lo está revisando/);
      });

      it.each([['cuenta:clave_secreta'], [undefined]])(
        'un tema que no está en la lista (%s) pasa al equipo, no se trata como un dato conocido',
        async (tema) => {
          const { e, correo } = await sinConfirmar();
          contesta(e, marca(tema));
          await e.correo(correo, FRASE);
          expect(e.llamadas).toHaveLength(1);
          expect(e.correos.some((x) => /lo vea alguien del equipo/.test(x.texto))).toBe(true);
          expect(enviado(e.correos)).not.toMatch(/necesito saber que es la tuya|clave_secreta/);
        },
      );
    });

    it('en chino: el dato que marcó el modelo sale del código y no pasa por la traducción', async () => {
      const e = await conRol('cliente');
      usarModeloCamila(async (_env, p) => {
        e.llamadas.push(structuredClone(p));
        return {
          partes: [{ functionCall: { name: 'dato_de_su_cuenta', args: { tema: 'saldo' } } }],
          entrada: 1,
          salida: 1,
        };
      });
      await e.wa('请帮我看一下昨天说的那件事');
      expect(e.llamadas).toHaveLength(1);
      expect(e.whatsapps[0]).toMatch(/Divoox Balance today/);
    });
  });

  it('la ficha que se enlaza a su cuenta en ESE mensaje ya trae el «no» de Driver, por WhatsApp y por correo', async () => {
    const porCanal = async (canal: 'wa' | 'correo') => {
      const e = await escenario();
      const buzon = 'zutano@ejemplo.com';
      const escribir = (t: string) => (canal === 'wa' ? e.wa(t) : e.correo(buzon, t));
      await escribir('Hola, quiero manejar con ustedes ZUTANO-SECRETO');
      const u = await e.m.cuenta('repartidor', 'Marina Ejemplo');
      await e.m.DB.prepare(
        'UPDATE usuarios SET correo = ?, correo_canonico = ?, telefono = ?, telefono_canonico = ? WHERE id = ?',
      )
        .bind(buzon, buzon, `+${CELULAR}`, CELULAR, u.id)
        .run();
      await e.m.confirmarCorreo(u.id);
      await darPermisoIa(e.m.DB, u.id, false);
      await e.m.DB.prepare('DELETE FROM camila_personas WHERE usuario_id = ?').bind(u.id).run();
      const antes = e.llamadas.length;
      await escribir(PREGUNTA);
      const nuevas = e.llamadas.slice(antes);
      expect(nuevas).toHaveLength(1);
      expect(nuevas[0]?.turnos).toHaveLength(1);
      expect(enviado(nuevas)).not.toMatch(/Marina|ZUTANO-SECRETO|Ficha de la persona/);
    };
    await porCanal('wa');
    await porCanal('correo');
  });

  it('por correo, una ficha suelta de una cuenta que tiene otra: el «no» de su cuenta también vale', async () => {
    const e = await escenario();
    const buzon = 'zutano@ejemplo.com';
    await e.correo(buzon, 'Hola, quiero manejar con ustedes ZUTANO-SECRETO');
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.m.DB.prepare('UPDATE usuarios SET correo = ?, correo_canonico = ? WHERE id = ?')
      .bind(buzon, buzon, u.id)
      .run();
    await darPermisoIa(e.m.DB, u.id, false);
    const antes = e.llamadas.length;
    await e.correo(buzon, PREGUNTA);
    expect(e.llamadas.length).toBe(antes + 1);
    expect(e.llamadas.at(-1)?.turnos).toHaveLength(1);
    expect(enviado(e.llamadas.slice(antes))).not.toMatch(/ZUTANO-SECRETO|Ficha de la persona/);
  });

  it('aceptó la línea de la web y dijo que no en Driver: por WhatsApp manda el «no»', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await darPermisoIa(e.m.DB, u.id, false);
    await e.permiso(u.id, 1, `${VERSION_LINEA_IA}/web`);
    await e.wa('ANTES-POR-WHATSAPP');
    const antes = e.llamadas.length;
    await e.wa(PREGUNTA);
    expect(e.llamadas.length).toBe(antes + 1);
    expect(e.llamadas.at(-1)?.turnos).toHaveLength(1);
    expect(enviado(e.llamadas.slice(antes))).not.toContain('ANTES-POR-WHATSAPP');
  });

  it('con un «no», lo que escribió en la app hace un momento no se junta con su WhatsApp', async () => {
    const { e, u } = await cuentaCon(0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
    await e.m.DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto) SELECT 'app1', id, 'app', 'persona', 'RECIEN-EN-LA-APP' FROM camila_personas WHERE usuario_id = ?",
    )
      .bind(u.id)
      .run();
    await e.wa(PREGUNTA);
    expect(e.llamadas).toHaveLength(1);
    expect(enviado(e.llamadas)).toContain('perro grande');
    expect(enviado(e.llamadas)).not.toContain('RECIEN-EN-LA-APP');
  });

  describe.each([
    ['con el permiso del chat', 'cliente'],
    ['Driver, con el interruptor de Perfil', 'repartidor'],
  ] as const)('retira su permiso en la app de iPhone (%s)', (_caso, rol) => {
    /** Dio el permiso en la app, escribió por los tres canales y Camila guardó su resumen. */
    const conPermiso = async (extra: Record<string, string> = {}) => {
      const e = await escenario(extra);
      const u = await e.cuenta(rol, 'Marina Ejemplo');
      const enLaApp = (ruta: string, cuerpo: object) =>
        e.m.crudo(ruta, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${u.token}`,
            'x-tumbite-app': `${rol}/0.1.174 ios`,
          },
          body: JSON.stringify(cuerpo),
        });
      const contesta = async (acepto: boolean) => {
        const r =
          rol === 'cliente'
            ? await enLaApp('/datos/camila/permiso-ia', {
                acepto,
                version: VERSION_PERMISO_IA_CHAT,
              })
            : await enLaApp('/datos/conductor/aviso-ia', {
                acepto,
                plataforma: 'ios',
                desde: 'perfil',
                aviso: VERSION_AVISO_IA,
              });
        expect(r.status).toBe(200);
      };
      await contesta(true);
      await enLaApp('/datos/camila/mensaje', {
        texto: `${PREGUNTA} ANTES-EN-LA-APP`,
        canal: 'app',
      });
      await e.wa(`${PREGUNTA} ANTES-POR-WHATSAPP`);
      await e.m.DB.prepare(
        "UPDATE camila_personas SET resumen = 'RESUMEN-DE-ANTES' WHERE usuario_id = ?",
      )
        .bind(u.id)
        .run();
      // Hace un rato: no son parte de la ráfaga de ahora.
      await e.m.DB.prepare(
        "UPDATE camila_mensajes SET creado_en = datetime('now', '-10 minutes')",
      ).run();
      // Con el permiso sí salían: así se ve que lo que los corta es el retiro.
      expect(enviado(e.llamadas)).toMatch(/Marina/);
      expect(enviado(e.llamadas)).toContain('ANTES-EN-LA-APP');
      e.llamadas.length = 0;
      return { e, u, enLaApp, contesta };
    };
    const NADA = /Marina|ANTES-|RESUMEN-DE-ANTES|Ficha de la persona/;

    it('lo siguiente que escribe en la app no va al proveedor, y por WhatsApp y correo sus datos dejan de salir', async () => {
      const { e, u, enLaApp, contesta } = await conPermiso();
      await contesta(false);
      await enLaApp('/datos/camila/mensaje', {
        texto: `${PREGUNTA} DESPUES-EN-LA-APP`,
        canal: 'app',
      });
      expect(e.llamadas).toHaveLength(0);
      await e.wa(PREGUNTA);
      await e.correo(u.correo, PREGUNTA);
      expect(e.llamadas).toHaveLength(2);
      expect(e.llamadas.every((l) => l.turnos.length === 1)).toBe(true);
      expect(enviado(e.llamadas)).not.toMatch(NADA);
      expect(enviado(e.llamadas)).not.toContain('DESPUES-EN-LA-APP');
    });

    it('un WhatsApp que ya esperaba su turno (ráfaga) sale con el permiso de ahora', async () => {
      const { e, contesta } = await conPermiso({ CAMILA_RAFAGA_MS: '400' });
      const enCola = e.wa(PREGUNTA);
      await new Promise((r) => setTimeout(r, 100));
      await contesta(false);
      await enCola;
      expect(e.llamadas).toHaveLength(1);
      expect(e.llamadas[0]?.turnos).toHaveLength(1);
      expect(enviado(e.llamadas)).not.toMatch(NADA);
    });

    it('un caso que esperaba la retoma ya no va al proveedor', async () => {
      const { e, u, contesta } = await conPermiso();
      await e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto) SELECT 'cola1', id, 'whatsapp', 'persona', ? FROM camila_personas WHERE usuario_id = ?",
      )
        .bind(PREGUNTA, u.id)
        .run();
      await e.m.DB.prepare(
        "INSERT INTO camila_casos (id, persona_id, resumen, motivo) SELECT 'k9', id, 'pregunta', 'no_supo' FROM camila_personas WHERE usuario_id = ?",
      )
        .bind(u.id)
        .run();
      await contesta(false);
      const env = {
        ...META,
        CAMILA_RAFAGA_MS: '0',
        DB: e.m.DB,
        DEEPSEEK_API_KEY: 'llave-de-prueba',
        SITIO_URL: 'https://divoox.com',
      } as unknown as Parameters<typeof retomarCasosDeCamila>[0];
      expect(await retomarCasosDeCamila(env, e.m.DB)).toMatchObject({ revisados: 1 });
      expect(e.llamadas).toHaveLength(0);
    });
  });

  const cuentaCon = async (valor: number | null, version: string | null) => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    if (valor !== null) await e.permiso(u.id, valor, version);
    return { e, u };
  };
  const conNo = () => cuentaCon(0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);

  it('con un «no», un reporte de fallo por correo sigue con las preguntas del código', async () => {
    const { e, u } = await conNo();
    await e.correo(u.correo, 'La app se cierra sola cuando abro el mapa');
    await e.correo(u.correo, 'En la pantalla de pedir');
    expect(
      e.correos.filter(
        (c) => c.para === u.correo && c.texto.includes('del equipo de soporte de Divoox'),
      ),
    ).toHaveLength(2);
    expect(e.llamadas).toHaveLength(0);
  });

  it('con un «no», dos preguntas seguidas: la segunda no lleva la primera', async () => {
    const { e } = await conNo();
    await e.wa(`${PREGUNTA} PRIMERA-PREGUNTA`);
    const antes = e.llamadas.length;
    await e.wa('¿Y puedo llevar una planta alta en el asiento?');
    expect(e.llamadas.length).toBeGreaterThan(antes);
    expect(enviado(e.llamadas.slice(antes))).toContain('planta alta');
    expect(enviado(e.llamadas.slice(antes))).not.toMatch(/PRIMERA-PREGUNTA|avísale/);
  });

  it('nunca contestó: la conversación sigue, sin datos de su cuenta ni respuestas que no consta que estén limpias', async () => {
    const { e, u } = await cuentaCon(null, null);
    await e.wa('hola');
    await e.wa(`${PREGUNTA} PRIMERA-PREGUNTA`);
    await e.wa('¿Cuánto saldo tengo?');
    expect(e.whatsapps.at(-1)).toMatch(/Saldo Divoox hoy/);
    await e.m.DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto) SELECT 'eq', id, 'whatsapp', 'equipo', 'NOTA-DEL-EQUIPO' FROM camila_personas WHERE usuario_id = ?",
    )
      .bind(u.id)
      .run();
    const antes = e.llamadas.length;
    await e.wa('¿Y con eso alcanza para la bicicleta plegable?');
    const ultima = enviado(e.llamadas.slice(antes));
    expect(ultima).toContain('PRIMERA-PREGUNTA');
    expect(ultima).toContain('avísale a tu conductor');
    expect(ultima).toContain('¿En qué te puedo ayudar?');
    expect(ultima).toContain('[respuesta omitida]');
    expect(ultima).not.toMatch(/Saldo Divoox hoy|NOTA-DEL-EQUIPO|Marina/);
  });

  it('un «sí» dado solo en la web no abre los datos de la cuenta por WhatsApp; el de la app, sí', async () => {
    const web = await cuentaCon(1, `${VERSION_LINEA_IA}/web`);
    conHerramientas(web.e.llamadas);
    await web.e.wa(PREGUNTA);
    expect(enviado(web.e.llamadas)).toContain('perro grande');
    expect(enviado(web.e.llamadas)).not.toMatch(/Marina|functionResponse|Ficha de la persona/);
    const app = await cuentaCon(1, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
    conHerramientas(app.e.llamadas);
    await app.e.wa(PREGUNTA);
    expect(enviado(app.e.llamadas)).toMatch(/Marina/);
    expect(enviado(app.e.llamadas)).toMatch(/pais[^a-z]+VE/);
    expect(enviado(app.e.llamadas)).toContain('functionResponse');
  });

  it('nunca contestó: el reporte de fallo por correo lo lleva el modelo, sin el nombre de la cuenta', async () => {
    const { e, u } = await cuentaCon(null, null);
    await e.correo(u.correo, 'La app se cierra sola cuando abro el mapa');
    await e.correo(u.correo, 'En la pantalla de pedir');
    expect(e.llamadas.length).toBeGreaterThan(1);
    expect(enviado(e.llamadas)).toContain('se cierra sola');
    expect(enviado(e.llamadas)).not.toMatch(/Marina|datos_de_su_cuenta[^a-z.,»]*(true|false)/);
    // La pregunta que hizo Camila en el reporte sí va: «En la pantalla de pedir» le contesta a ella.
    expect(enviado(e.llamadas.slice(-1))).toMatch(/quien[^a-z]+camila[^a-z]+texto[^a-z]+(?!\[)/);
    expect(enviado(e.llamadas.slice(-1))).not.toContain('[respuesta omitida]');
  });

  it('nunca contestó: si el modelo no sabe, pide otra forma y a la segunda pasa al equipo', async () => {
    const { e } = await cuentaCon(null, null);
    usarModeloCamila(async (_env, p) => {
      e.llamadas.push(structuredClone(p));
      return {
        partes: [{ functionCall: { name: 'no_se', args: { pregunta: 'x' } } }],
        entrada: 1,
        salida: 1,
      };
    });
    await e.wa(PREGUNTA);
    await e.wa(`${PREGUNTA} Es urgente`);
    expect(e.whatsapps[0]).toMatch(/¿Cuál necesitas\?/);
    expect(e.whatsapps[1]).toMatch(/lo vea alguien del equipo/);
    expect(enviado(e.llamadas)).not.toContain('functionResponse');
  });

  it('«quiero hablar con una persona» vale también mientras se piden sus documentos o en un formulario', async () => {
    const e = await escenario();
    await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.wa('quiero mandar mi cedula');
    expect(e.whatsapps.at(-1)).toMatch(/Mándame por aquí/);
    await e.wa('quiero hablar con una persona');
    expect(e.whatsapps.at(-1)).toMatch(/le pasé tu conversación a una persona/);
    expect(
      await e.m.DB.prepare(
        "SELECT COUNT(*) AS n FROM camila_casos WHERE motivo = 'pide_persona' AND estado = 'abierto'",
      ).first<number>('n'),
    ).toBe(1);
    expect(e.llamadas).toHaveLength(0);
  });

  it.each([
    ['con el permiso de la app, un fallo contado por correo lleva de qué trata', true],
    ['sin el permiso de la app, ningún caso suyo viaja', false],
  ])('en el chat de la web, %s', async (_caso, permisoApp) => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    if (permisoApp) await e.permiso(u.id, 1, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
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
    await e.chat(u.token, PREGUNTA, 'web', { avisoIa: `${VERSION_LINEA_IA}/web` });
    expect(enviado(e.llamadas).includes('CONTADO-POR-CORREO')).toBe(permisoApp);
    expect(enviado(e.llamadas).includes('Paula')).toBe(permisoApp);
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

  it.each([
    ['el caso es de WhatsApp: lo de la web se queda', 'whatsapp', false],
    ['el caso es de la web: lo de la web sí va', 'web', true],
  ])('al retomar, con la línea de la web y sin permiso de la app: %s', async (_c, ultimo, web) => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.permiso(u.id, 1, `${VERSION_LINEA_IA}/web`);
    const id = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(u.id)
      .first<string>('id');
    const mensaje = (m: string, canal: string, texto: string, hace: string) =>
      e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES (?, ?, ?, 'persona', ?, datetime('now', ?))",
      ).bind(m, id, canal, texto, hace);
    await e.m.DB.batch([
      e.m.DB.prepare('UPDATE camila_personas SET canal_ultimo = ? WHERE id = ?').bind(ultimo, id),
      mensaje('t1', 'web', `${PREGUNTA} ESCRITO-EN-LA-WEB`, '-59 minutes'),
      mensaje('t2', 'whatsapp', `${PREGUNTA} POR-WHATSAPP`, '-58 minutes'),
      // Lo que Camila dijo al pasar el caso queda de último: el texto retomado va como mensaje aparte.
      e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('t3', ?, ?, 'camila', 'Se lo paso al equipo.', datetime('now', '-57 minutes'))",
      ).bind(id, ultimo),
      e.m.DB.prepare(
        "INSERT INTO camila_casos (id, persona_id, resumen, motivo, creado_en) VALUES ('k9', ?, 'pregunta', 'no_supo', datetime('now', '-1 hours'))",
      ).bind(id),
    ]);
    const env = {
      ...META,
      CAMILA_RAFAGA_MS: '0',
      DB: e.m.DB,
      DEEPSEEK_API_KEY: 'llave-de-prueba',
      SITIO_URL: 'https://divoox.com',
    } as unknown as Parameters<typeof retomarCasosDeCamila>[0];
    expect(await retomarCasosDeCamila(env, e.m.DB)).toMatchObject({ revisados: 1 });
    expect(e.llamadas).toHaveLength(1);
    expect(enviado(e.llamadas)).toContain('POR-WHATSAPP');
    expect(enviado(e.llamadas).includes('ESCRITO-EN-LA-WEB')).toBe(web);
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
    expect(e.llamadas[0]?.herramientas.map((h) => h.name)).toEqual(['dato_de_su_cuenta']);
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
