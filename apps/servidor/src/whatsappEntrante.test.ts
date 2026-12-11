import { VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { FOTO_PRUEBA, mundo } from './pruebas/ayuda';
import { createHash } from 'node:crypto';
import type { Env } from './env';
import { correrRezagados } from './rezagados';
import { ENLACES_RICHARD, enlacesPedidos } from './camila/enlacesRichard';
import { RUTAS_CORTAS_ADMIN, llevaABaseAdmin } from '@tumbite/compartido';
import {
  ENTRANTES_POR_NUMERO_DIA,
  MAX_INTENTOS_ENTRANTE,
  esBaja,
  saludWhatsappEntrante,
} from './whatsappEntrante';

/**
 * C-WHATSAPP-ENTRANTE (25 nov 2026) — todos los países. Lo que nos escriben por WhatsApp entra a la
 * bandeja de soporte (el hilo de Camila, canal «WhatsApp»), con la firma de Meta comprobada, una sola
 * vez por id de mensaje, con la baja respetada y sin datos para un número desconocido. Meta va
 * SIMULADO: ninguna prueba le habla a Meta de verdad.
 */
const SECRETO = 'secreto-de-la-app-de-prueba';
const META = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  META_APP_SECRET: SECRETO,
  DEEPSEEK_API_KEY: undefined,
  WHATSAPP_HUELLA_SECRETO: 'huella-de-prueba-'.repeat(3),
};

type Salida = { para: string; tipo: string; texto: string };
function simularMeta() {
  const salidas: Salida[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('graph.facebook.com') && init?.method === 'POST') {
      const b = JSON.parse(String(init.body)) as {
        to: string;
        type: string;
        text?: { body: string };
      };
      salidas.push({ para: b.to, tipo: b.type, texto: b.text?.body ?? '' });
      return new Response(JSON.stringify({ messages: [{ id: `wamid.sale${salidas.length}` }] }), {
        status: 200,
      });
    }
    return new Response('{}', { status: 200 });
  });
  return salidas;
}
afterEach(() => vi.unstubAllGlobals());

async function escenario(extra: Record<string, unknown> = {}) {
  const m = mundo({ ...META, ...extra });
  const rep = await m.cuenta('repartidor', 'Marina Ejemplo');
  await m.DB.prepare(
    // El registro guarda el celular canónico SOLO con dígitos (C-WHATSAPP-CUENTA).
    "UPDATE usuarios SET idioma = 'es', telefono = '+584121234567', telefono_canonico = '584121234567' WHERE id = ?",
  )
    .bind(rep.id)
    .run();
  // Su ficha de Camila (la bienvenida ya la creó) en español, como su cuenta.
  await m.DB.prepare("UPDATE camila_personas SET idioma = 'es' WHERE usuario_id = ?")
    .bind(rep.id)
    .run();
  const entra = (
    mensajes: Record<string, unknown>[],
    o: { firma?: string; desde?: string } = {},
  ) => {
    const cuerpo = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                contacts: [{ profile: { name: 'Marina' }, wa_id: o.desde ?? '584121234567' }],
                messages: mensajes.map((x) => ({
                  from: o.desde ?? '584121234567',
                  timestamp: '1764100000',
                  ...x,
                })),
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
        'x-hub-signature-256':
          o.firma ?? `sha256=${createHmac('sha256', SECRETO).update(cuerpo).digest('hex')}`,
      },
      body: cuerpo,
    });
  };
  const hilo = async (usuarioId = rep.id) =>
    (
      await m.DB.prepare(
        `SELECT mm.autor, mm.canal, mm.texto FROM camila_mensajes mm JOIN camila_personas p ON p.id = mm.persona_id
          WHERE p.usuario_id = ? AND mm.canal = 'whatsapp' ORDER BY mm.creado_en, mm.rowid`,
      )
        .bind(usuarioId)
        .all<{ autor: string; canal: string; texto: string }>()
    ).results;
  const contar = async (tabla: string) =>
    Number(
      (await m.DB.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).first<{ n: number }>())?.n ?? 0,
    );
  return { m, rep, entra, hilo, contar };
}

describe('C-WHATSAPP-ENTRANTE', () => {
  it('FIRMA: una firma inválida da 401 y no guarda nada', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    const r = await s.entra([{ id: 'wamid.uno', type: 'text', text: { body: 'Hola' } }], {
      firma: 'sha256=0000',
    });
    expect(r.status).toBe(401);
    expect(await s.contar('whatsapp_entrantes')).toBe(0);
    expect(await s.contar("camila_mensajes WHERE canal = 'whatsapp'")).toBe(0);
    expect(salidas).toHaveLength(0);
  });

  it('BANDEJA: el mensaje entra al hilo del conductor con canal WhatsApp; sin permiso de IA queda para el equipo con un aviso fijo', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    const r = await s.entra([
      { id: 'wamid.uno', type: 'text', text: { body: '¿Cómo envío mi moto?' } },
    ]);
    expect(r.status).toBe(200);
    const h = await s.hilo();
    expect(h[0]).toEqual({ autor: 'persona', canal: 'whatsapp', texto: '¿Cómo envío mi moto?' });
    expect(await s.contar("camila_casos WHERE estado = 'abierto'")).toBe(1);
    // El aviso fijo sale por WhatsApp como mensaje de sesión (sin plantilla) y sin la palabra prohibida.
    expect(salidas).toHaveLength(1);
    expect(salidas[0]).toMatchObject({ para: '584121234567', tipo: 'text' });
    expect(salidas[0]!.texto).not.toMatch(/asistente virtual/i);
  });

  it('con su permiso de IA, Camila le contesta por el mismo canal', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    await s.m.DB.prepare(
      'UPDATE camila_personas SET permiso_ia = 1, permiso_ia_version = ? WHERE usuario_id = ?',
    )
      .bind(`explicito-${VERSION_PERMISO_IA_CHAT}`, s.rep.id)
      .run();
    await s.entra([
      { id: 'wamid.uno', type: 'text', text: { body: '¿Cómo envío mi moto a revisión?' } },
    ]);
    const h = await s.hilo();
    expect(h.map((x) => x.autor)).toEqual(['persona', 'camila']);
    expect(salidas).toHaveLength(1);
    expect(salidas[0]!.texto).toBe(h[1]!.texto);
    expect(salidas[0]!.texto).not.toMatch(/asistente virtual/i);
  });

  it('REINTENTO: Meta manda el mismo mensaje dos veces y entra una sola', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    const msg = [{ id: 'wamid.uno', type: 'text', text: { body: 'Hola' } }];
    await s.entra(msg);
    await s.entra(msg);
    expect((await s.hilo()).filter((x) => x.autor === 'persona')).toHaveLength(1);
    expect(await s.contar('whatsapp_entrantes')).toBe(1);
    expect(salidas).toHaveLength(1);
  });

  it('FOTO o AUDIO: se anota qué mandó, sin descargar nada', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    await s.entra([
      { id: 'wamid.foto', type: 'image', image: { id: 'media-1', mime_type: 'image/jpeg' } },
      { id: 'wamid.audio', type: 'audio', audio: { id: 'media-2', mime_type: 'audio/ogg' } },
    ]);
    const textos = (await s.hilo()).filter((x) => x.autor === 'persona').map((x) => x.texto);
    expect(textos).toEqual(['(mandó una foto)', '(mandó un audio)']);
    // Ninguna llamada para bajar el archivo (solo el aviso fijo que sale una vez).
    expect(salidas.every((x) => x.tipo === 'text')).toBe(true);
  });

  it('BAJA: «BAJA» lo da de baja de los avisos (la misma baja del correo) y se le confirma', async () => {
    expect(esBaja('BAJA')).toBe(true);
    expect(esBaja('Stop')).toBe(true);
    expect(esBaja('no más!')).toBe(true);
    expect(esBaja('no más preguntas sobre mi moto')).toBe(false);
    const s = await escenario();
    const salidas = simularMeta();
    await s.entra([{ id: 'wamid.baja', type: 'text', text: { body: 'No más' } }]);
    const b = await s.m.DB.prepare('SELECT canal FROM rezagados_bajas WHERE usuario_id = ?')
      .bind(s.rep.id)
      .first<{ canal: string }>();
    expect(b?.canal).toBe('whatsapp');
    expect(salidas).toHaveLength(1);
    expect(salidas[0]!.texto).toMatch(/no te enviaremos más avisos/);
    // No abre un caso ni pasa por la IA.
    expect(await s.contar('camila_casos')).toBe(0);
  });

  it('NÚMERO DESCONOCIDO: deja su caso sin cuenta y no se le responde con datos', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    await s.entra([{ id: 'wamid.x', type: 'text', text: { body: '¿Cuál es mi saldo?' } }], {
      desde: '584149990000',
    });
    const p = await s.m.DB.prepare(
      "SELECT id, usuario_id FROM camila_personas WHERE telefono = '+584149990000'",
    ).first<{ id: string; usuario_id: string | null }>();
    expect(p?.usuario_id).toBeNull();
    expect(await s.contar(`camila_casos WHERE persona_id = '${p!.id}'`)).toBe(1);
    expect(salidas).toHaveLength(1);
    expect(salidas[0]!.texto).not.toMatch(/Marina|saldo|\d/);
  });

  it('VENTANA: el equipo responde dentro de las 24 h; fuera, no sale y lo dice', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    const admin = await s.m.cuenta('admin', 'Soporte Divoox');
    await s.entra([{ id: 'wamid.uno', type: 'text', text: { body: 'Hola' } }]);
    const p = await s.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(s.rep.id)
      .first<{ id: string }>();
    const dentro = await s.m.llamar(
      'POST',
      `/datos/admin/camila/hilos/${p!.id}/responder`,
      { texto: 'Hola, te ayudo con tu moto.' },
      admin.token,
    );
    expect(dentro.datos.enviado).toBe(true);
    expect(salidas.at(-1)!.texto).toContain('Hola, te ayudo con tu moto.');
    await s.m.DB.prepare(
      "UPDATE camila_mensajes SET creado_en = datetime('now', '-25 hours') WHERE autor = 'persona'",
    ).run();
    const fuera = await s.m.llamar(
      'POST',
      `/datos/admin/camila/hilos/${p!.id}/responder`,
      { texto: 'Seguimos aquí.' },
      admin.token,
    );
    expect(fuera.datos).toMatchObject({ enviado: false, motivo: 'fuera_de_ventana' });
    expect(salidas.some((x) => x.texto.includes('Seguimos aquí.'))).toBe(false);
  });

  it('HUELLA: es un HMAC con el secreto del servidor (nunca sha256 a secas); sin secreto no se guarda y el canario avisa', async () => {
    const s = await escenario();
    simularMeta();
    await s.entra([{ id: 'wamid.uno', type: 'text', text: { body: 'Hola' } }]);
    const f = await s.m.DB.prepare('SELECT numero_hash FROM whatsapp_entrantes').first<{
      numero_hash: string | null;
    }>();
    const hmac = createHmac('sha256', META.WHATSAPP_HUELLA_SECRETO)
      .update('whatsapp:+584121234567')
      .digest('hex');
    expect(f?.numero_hash).toBe(hmac);
    expect(f?.numero_hash).not.toBe(
      createHash('sha256').update('whatsapp:+584121234567').digest('hex'),
    );
    expect(saludWhatsappEntrante({ ...META } as unknown as Env)).toBe('ok');
    const sin = await escenario({ WHATSAPP_HUELLA_SECRETO: undefined });
    simularMeta();
    await sin.entra([{ id: 'wamid.dos', type: 'text', text: { body: 'Hola' } }]);
    const g = await sin.m.DB.prepare('SELECT numero_hash FROM whatsapp_entrantes').first<{
      numero_hash: string | null;
    }>();
    expect(g?.numero_hash).toBeNull();
    expect(
      saludWhatsappEntrante({ ...META, WHATSAPP_HUELLA_SECRETO: 'corto' } as unknown as Env),
    ).toBe('atrasado');
  });

  it('TOPE: 30 al día por número; el 31.º no se procesa', async () => {
    const s = await escenario();
    simularMeta();
    await s.entra(
      Array.from({ length: ENTRANTES_POR_NUMERO_DIA + 1 }, (_, i) => ({
        id: `wamid.t${i}`,
        type: 'text',
        text: { body: `Mensaje ${i}` },
      })),
    );
    const persona = (await s.hilo()).filter((x) => x.autor === 'persona');
    expect(persona).toHaveLength(ENTRANTES_POR_NUMERO_DIA);
    expect(persona.some((x) => x.texto === `Mensaje ${ENTRANTES_POR_NUMERO_DIA}`)).toBe(false);
  });

  it('FALLOS: un mensaje que siempre falla se intenta como mucho 3 veces, queda en errores y sus intentos cuentan para el tope', async () => {
    const s = await escenario();
    simularMeta();
    // Algo dentro falla siempre (abrir el caso para el equipo).
    await s.m.DB.prepare(
      "CREATE TRIGGER sin_casos BEFORE INSERT ON camila_casos BEGIN SELECT RAISE(ABORT, 'casos caídos'); END",
    ).run();
    const msg = [{ id: 'wamid.malo', type: 'text', text: { body: 'Hola' } }];
    const estados: number[] = [];
    for (let i = 0; i < 5; i++) estados.push((await s.entra(msg)).status);
    expect(estados).toEqual([500, 500, 200, 200, 200]);
    const f = await s.m.DB.prepare(
      "SELECT intentos, estado FROM whatsapp_entrantes WHERE wamid = 'wamid.malo'",
    ).first<{ intentos: number; estado: string }>();
    expect(f).toEqual({ intentos: MAX_INTENTOS_ENTRANTE, estado: 'fallido' });
    const e = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM errores_servidor WHERE ruta = 'whatsapp/entrante'",
    ).first<{ n: number }>();
    expect(Number(e?.n)).toBe(1);
    // Los intentos cuentan: con 28 más llega al tope (3 + 27 = 30) y el siguiente ya no entra.
    await s.m.DB.prepare('DROP TRIGGER sin_casos').run();
    await s.entra(
      Array.from({ length: 28 }, (_, i) => ({
        id: `wamid.u${i}`,
        type: 'text',
        text: { body: `Otro ${i}` },
      })),
    );
    const ultimos = (await s.hilo()).filter((x) => x.texto.startsWith('Otro '));
    expect(ultimos).toHaveLength(27);
  });

  it('LIMPIEZA: lo de más de 7 días se borra solo en la vuelta del vigilante; lo nuevo se queda', async () => {
    const s = await escenario();
    simularMeta();
    await s.m.DB.batch([
      s.m.DB.prepare(
        "INSERT INTO whatsapp_entrantes (wamid, numero_hash, creado_en) VALUES ('wamid.viejo', 'x', datetime('now', '-8 days'))",
      ),
      s.m.DB.prepare(
        "INSERT INTO whatsapp_entrantes (wamid, numero_hash, creado_en) VALUES ('wamid.nuevo', 'x', datetime('now', '-1 day'))",
      ),
    ]);
    await correrRezagados({ DB: s.m.DB, ...s.m.extra } as unknown as Env, s.m.DB);
    const quedan = await s.m.DB.prepare('SELECT wamid FROM whatsapp_entrantes').all<{
      wamid: string;
    }>();
    expect(quedan.results.map((r) => r.wamid)).toEqual(['wamid.nuevo']);
  });
});

/**
 * C-WHATSAPP-CUENTA (30 nov 2026) — todos los países. Comprobado en ROJO: con la búsqueda vieja (el
 * número con «+» contra el canónico guardado solo con dígitos) la cuenta nunca se encontraba y quien
 * escribía quedaba como visitante.
 */
describe('C-WHATSAPP-CUENTA', () => {
  it('quien escribe por WhatsApp con su celular de la cuenta es atendido como su cuenta', async () => {
    const s = await escenario();
    simularMeta();
    await s.entra([{ id: 'wamid.cuenta', type: 'text', text: { body: 'Hola' } }]);
    const h = await s.hilo();
    expect(h[0]).toMatchObject({ autor: 'persona', texto: 'Hola' });
  });

  it('la ficha sin cuenta que ya escribía pasa a ser la de su cuenta', async () => {
    const s = await escenario();
    simularMeta();
    // Se borra la ficha de la cuenta y queda una vieja sin cuenta con su número (como en producción).
    await s.m.DB.prepare('DELETE FROM camila_personas WHERE usuario_id = ?').bind(s.rep.id).run();
    await s.m.DB.prepare(
      "INSERT INTO camila_personas (id, telefono, nombre, idioma) VALUES ('p-vieja', '+584121234567', '', 'es')",
    ).run();
    await s.entra([{ id: 'wamid.vieja', type: 'text', text: { body: 'Hola otra vez' } }]);
    const p = await s.m.DB.prepare(
      "SELECT usuario_id FROM camila_personas WHERE id = 'p-vieja'",
    ).first<{ usuario_id: string | null }>();
    expect(p?.usuario_id).toBe(s.rep.id);
  });
});

/**
 * C-CAMILA-ENLACES-RICHARD (30 nov 2026, pedido de Richard por Gerencia) — todos los países. Richard pide
 * por WhatsApp un enlace del panel y Camila se lo pasa completo, con https; a otro número, nunca.
 * Comprobado en ROJO: sin la comprobación del número del dueño, el otro número recibía el enlace.
 */
describe('C-CAMILA-ENLACES-RICHARD', () => {
  const SEMILLA = 'semilla-de-prueba-del-superadmin';
  async function conRichard() {
    const s = await escenario({
      ADMIN_CORREOS: 'dueno@ejemplo.com',
      ADMIN_SEMILLA: SEMILLA,
      SITIO_URL: 'https://divoox.com',
    });
    const richard = await s.m.cuenta('admin', 'Richard Ejemplo');
    await s.m.DB.prepare(
      "UPDATE usuarios SET correo = 'dueno@ejemplo.com', telefono = '+12485550123', telefono_canonico = '12485550123' WHERE id = ?",
    )
      .bind(richard.id)
      .run();
    return { ...s, richard };
  }

  it('entiende el pedido con cualquier palabra', () => {
    const claves = (t: string) => enlacesPedidos(t).map((e) => e.clave);
    expect(claves('pásame el link de las ciudades')).toEqual([
      'agregar-ciudad',
      'abrir-servicio',
      'ciudades',
    ]);
    expect(claves('¿Dónde agrego una ciudad?')).toContain('agregar-ciudad');
    expect(claves('mándame el enlace de verificaciones')).toEqual(['verificaciones']);
    expect(claves('link de los agentes y su caja')).toEqual(['agentes']);
    expect(claves('el link de los gerentes de zona')).toEqual(['gerentes']);
    expect(claves('pasame el link del progreso')).toEqual(['progreso']);
    expect(claves('mis enlaces')).toHaveLength(ENLACES_RICHARD.length);
    // Una pregunta que no pide un enlace sigue a Camila.
    expect(claves('¿cuántas ciudades tenemos abiertas?')).toEqual([]);
    expect(claves('hola')).toEqual([]);
  });

  it('cada enlace del panel es una dirección corta que pide entrar y lleva a la pantalla privada', () => {
    for (const e of ENLACES_RICHARD.filter((x) => x.panel)) {
      expect(RUTAS_CORTAS_ADMIN).toContain(e.panel!.slice(1));
      expect(llevaABaseAdmin(`/panel${e.panel}`)).toBe(true);
    }
    expect(llevaABaseAdmin('/panel/control-abc/zones')).toBe(false);
  });

  it('el número de Richard recibe el enlace de ciudades completo, con https y sin IA', async () => {
    const s = await conRichard();
    const salidas = simularMeta();
    await s.entra(
      [{ id: 'wamid.ciudades', type: 'text', text: { body: 'Pásame el link de las ciudades' } }],
      { desde: '12485550123' },
    );
    expect(salidas).toHaveLength(1);
    expect(salidas[0]!.para).toBe('12485550123');
    expect(salidas[0]!.texto).toContain('https://divoox.com/panel/zones');
    expect(salidas[0]!.texto).toContain('https://divoox.com/panel/moto');
    expect(salidas[0]!.texto).toContain('https://divoox.com/panel/cities');
    // La dirección privada del superadmin nunca viaja por WhatsApp.
    expect(salidas[0]!.texto).not.toContain('control-');
    expect(await s.contar('camila_casos')).toBe(0);
  });

  it('otro número que pide lo mismo NO recibe ningún enlace del panel', async () => {
    const s = await conRichard();
    const salidas = simularMeta();
    await s.entra(
      [{ id: 'wamid.otro', type: 'text', text: { body: 'Pásame el link de las ciudades' } }],
      { desde: '584121234567' },
    );
    expect(salidas.length).toBeLessThanOrEqual(1);
    for (const x of salidas) {
      expect(x.texto).not.toContain('/panel/');
    }
    const h = await s.hilo();
    expect(h.every((x) => !x.texto.includes('/panel/'))).toBe(true);
  });

  it('una cuenta del equipo que NO es el dueño tampoco recibe el enlace', async () => {
    const s = await conRichard();
    const salidas = simularMeta();
    const otro = await s.m.cuenta('admin', 'Soporte Ejemplo');
    await s.m.DB.prepare(
      "UPDATE usuarios SET telefono = '+12485550999', telefono_canonico = '12485550999' WHERE id = ?",
    )
      .bind(otro.id)
      .run();
    await s.entra([{ id: 'wamid.equipo', type: 'text', text: { body: 'mis enlaces' } }], {
      desde: '12485550999',
    });
    for (const x of salidas) expect(x.texto).not.toContain('/panel/');
  });
});

/**
 * C-CAMILA-DOCUMENTOS (1 dic 2026, Richard por Gerencia) — todos los países. Por WhatsApp, Camila pide la
 * foto de la cédula y las del vehículo una por una; la foto que llega entra a SU verificación con la
 * misma función de la app. Una foto que Camila no pidió no se baja. Comprobado en ROJO: sin el turno de
 * la foto en la entrada de WhatsApp, la cédula nunca llegaba a la verificación.
 */
describe('C-CAMILA-DOCUMENTOS', () => {
  function conMedia() {
    const salidas: { texto: string }[] = [];
    const bajadas: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('graph.facebook.com') && init?.method === 'POST') {
        const b = JSON.parse(String(init.body)) as { text?: { body: string } };
        salidas.push({ texto: b.text?.body ?? '' });
        return new Response(JSON.stringify({ messages: [{ id: `wamid.s${salidas.length}` }] }), {
          status: 200,
        });
      }
      if (u.includes('graph.facebook.com') && u.includes('/media-')) {
        bajadas.push(u);
        return new Response(
          JSON.stringify({
            url: 'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1',
            mime_type: 'image/jpeg',
            file_size: FOTO_PRUEBA.byteLength,
          }),
          { status: 200 },
        );
      }
      if (u.startsWith('https://lookaside.fbsbx.com/'))
        return new Response(FOTO_PRUEBA, {
          status: 200,
          headers: { 'content-type': 'image/jpeg' },
        });
      return new Response('{}', { status: 200 });
    });
    return { salidas, bajadas };
  }

  it('pide la cédula, la foto que llega entra a su verificación y sigue con la del vehículo', async () => {
    const s = await escenario();
    const { salidas, bajadas } = conMedia();
    await s.m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado) VALUES ('veh-camila', ?, 'moto', 'Yamaha', 'YBR', 'Rojo', 'AB123CD', 'VE')",
    )
      .bind(s.rep.id)
      .run();
    await s.entra([{ id: 'wamid.d1', type: 'text', text: { body: 'quiero mandar mi cédula' } }]);
    expect(salidas.at(-1)?.texto).toMatch(/frente de tu cédula/);
    await s.entra([
      { id: 'wamid.d2', type: 'image', image: { id: 'media-1', mime_type: 'image/jpeg' } },
    ]);
    expect(bajadas).toHaveLength(1);
    const k = await s.m.DB.prepare('SELECT doc_frente FROM kyc WHERE usuario_id = ?')
      .bind(s.rep.id)
      .first<{ doc_frente: string | null }>();
    expect(k?.doc_frente?.startsWith(`kyc/${s.rep.id}/doc_frente-`)).toBe(true);
    expect(salidas.at(-1)?.texto).toMatch(/Recibida/);
    expect(salidas.at(-1)?.texto).toMatch(/vehículo de frente/);
    await s.entra([
      { id: 'wamid.d3', type: 'image', image: { id: 'media-2', mime_type: 'image/jpeg' } },
    ]);
    const fotos = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM vehiculo_documentos WHERE vehiculo_id = 'veh-camila' AND tipo = 'foto_frente'",
    ).first<{ n: number }>();
    expect(fotos?.n).toBe(1);
    expect(salidas.at(-1)?.texto).toMatch(/placa/);
    // La última: cierra diciendo que ya tiene todas las fotos y le habla a la persona («tu», no «su»).
    await s.entra([
      { id: 'wamid.d4', type: 'image', image: { id: 'media-3', mime_type: 'image/jpeg' } },
    ]);
    expect(salidas.at(-1)?.texto).toMatch(/Ya tengo todas las fotos que se pueden mandar por aquí/);
    expect(salidas.at(-1)?.texto).not.toMatch(/^• .*\bsus?\b/im);
  });

  it('una foto que Camila no pidió no se baja', async () => {
    const s = await escenario();
    const { bajadas } = conMedia();
    await s.entra([
      { id: 'wamid.d9', type: 'image', image: { id: 'media-9', mime_type: 'image/jpeg' } },
    ]);
    expect(bajadas).toHaveLength(0);
  });
});
