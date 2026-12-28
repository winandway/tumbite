import { VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { FOTO_PRUEBA, mundo } from './pruebas/ayuda';
import { createHash } from 'node:crypto';
import type { Env } from './env';
import { correrRezagados } from './rezagados';
import { retomarCasosDeCamila } from './camila/retomarCasos';
import { NO_ENTENDI } from './camila/identidad';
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
    "UPDATE usuarios SET idioma = 'es', telefono = '+584121234567', telefono_canonico = '584121234567', telefono_verificado_en = datetime('now') WHERE id = ?",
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

  it('BANDEJA: el mensaje entra al hilo del conductor con canal WhatsApp; sin el proveedor de IA, Camila contesta sin IA (C-CAMILA-CONTESTA-TODO)', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    const r = await s.entra([
      { id: 'wamid.uno', type: 'text', text: { body: '¿Cómo envío mi moto?' } },
    ]);
    expect(r.status).toBe(200);
    const h = await s.hilo();
    expect(h[0]).toEqual({ autor: 'persona', canal: 'whatsapp', texto: '¿Cómo envío mi moto?' });
    // Ya no se pasa al equipo a la primera: Camila contesta (o pide que se lo cuente de otra forma).
    expect(await s.contar("camila_casos WHERE estado = 'abierto'")).toBe(0);
    expect(h[1]?.autor).toBe('camila');
    expect(h[1]?.texto).not.toMatch(/persona de nuestro equipo te responder/i);
    // La respuesta sale por WhatsApp como mensaje de sesión (sin plantilla) y sin la palabra prohibida.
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

  it('muestra la reacción y la ubicación sin el aviso genérico', async () => {
    const s = await escenario();
    simularMeta();
    await s.entra([
      { id: 'wamid.react', type: 'reaction', reaction: { emoji: '👍' } },
      { id: 'wamid.loc', type: 'location', location: { latitude: 0, longitude: -2.5 } },
    ]);
    const h = JSON.stringify(await s.hilo());
    expect(h).toContain('👍');
    expect(h).toContain('0, -2.5');
  });
  it('FOTO o AUDIO que no se pudo abrir: se anota qué mandó', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    await s.entra([
      { id: 'wamid.foto', type: 'image', image: { id: 'media-1', mime_type: 'image/jpeg' } },
      { id: 'wamid.audio', type: 'audio', audio: { id: 'media-2', mime_type: 'audio/ogg' } },
    ]);
    const textos = (await s.hilo()).filter((x) => x.autor === 'persona').map((x) => x.texto);
    expect(textos).toEqual(['(mandó una foto)', '(mandó un audio)']);
    expect(await s.contar('soporte_medios_wa')).toBe(2);
    // La foto no se baja; el audio se intenta bajar (C-CAMILA-ESCUCHA) y aquí Meta no lo entrega.
    expect(salidas.every((x) => x.tipo === 'text')).toBe(true);
  });

  it('el permiso técnico es explícito, no se duplica y no levanta una baja', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    await s.m.DB.prepare("UPDATE usuarios SET telefono_verificado_en=datetime('now') WHERE id=?")
      .bind(s.rep.id)
      .run();
    const msg = {
      id: 'wamid.opt',
      type: 'text',
      text: { body: 'Acepto avisos técnicos de Divoox Driver por WhatsApp' },
    };
    await s.entra([msg]);
    await s.entra([msg]);
    expect(salidas).toHaveLength(1);
    expect(salidas[0]?.texto).toContain('30 días');
    await s.entra([{ ...msg, id: 'wamid.fin', text: { body: 'STOP' } }]);
    await s.entra([{ ...msg, id: 'wamid.otro' }]);
    expect(salidas.at(-1)?.texto).toContain('baja sigue vigente');
    expect(
      await s.m.DB.prepare(
        "SELECT count(*) n FROM camila_mensajes WHERE herramienta GLOB 'permiso_driver_v1:*'",
      ).first('n'),
    ).toBe(1);
  });
  it('una ficha vieja no autoriza avisos al cambiar el teléfono', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    await s.m.DB.prepare("UPDATE camila_personas SET telefono='+584121234567' WHERE usuario_id=?")
      .bind(s.rep.id)
      .run();
    await s.m.DB.prepare(
      "UPDATE usuarios SET telefono_canonico='10000000000',telefono_verificado_en=datetime('now') WHERE id=?",
    )
      .bind(s.rep.id)
      .run();
    await s.entra([
      {
        id: 'wamid.anterior',
        type: 'text',
        text: { body: 'Acepto avisos técnicos de Divoox Driver por WhatsApp' },
      },
    ]);
    // Ese número ya no es el de su cuenta: se le contesta como a un visitante, sin autorizar nada ni nombrarla.
    expect(salidas).toHaveLength(1);
    expect(salidas[0]!.texto).not.toMatch(/Marina|autoriz|avisos técnicos/i);
    expect(
      await s.m.DB.prepare(
        "SELECT count(*) n FROM camila_mensajes WHERE herramienta GLOB 'permiso_driver_v1:*'",
      ).first('n'),
    ).toBe(0);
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

  it('NÚMERO DESCONOCIDO: se le contesta sin IA y sin datos de ninguna cuenta', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    await s.entra([{ id: 'wamid.x', type: 'text', text: { body: '¿Cuál es mi saldo?' } }], {
      desde: '584149990000',
    });
    const p = await s.m.DB.prepare(
      "SELECT id, usuario_id FROM camila_personas WHERE telefono = '+584149990000'",
    ).first<{ id: string; usuario_id: string | null }>();
    expect(p?.usuario_id).toBeNull();
    // Camila le contesta sin IA, pero nunca con datos de una cuenta (no tiene ninguna).
    expect(salidas).toHaveLength(1);
    expect(salidas[0]!.texto).not.toMatch(/Marina|persona de nuestro equipo te responder/);
  });

  // C-RESPUESTA-FUERA-DE-VENTANA (13 dic 2026): fuera de las 24 h el texto libre sigue sin salir por
  // WhatsApp (Meta no lo deja), pero la respuesta ya no se queda guardada en silencio: sale por los
  // respaldos (plantilla de respuesta, aviso al celular, correo de su cuenta) y dice por dónde.
  it('VENTANA: el equipo responde dentro de las 24 h; fuera, el texto libre no sale por WhatsApp y llega por los respaldos', async () => {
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
    expect(fuera.datos.por).not.toContain('canal');
    expect(fuera.datos.enviado).toBe(fuera.datos.por.length > 0);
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
    // Algo dentro falla siempre (guardar la respuesta de Camila).
    await s.m.DB.prepare(
      "CREATE TRIGGER sin_respuestas BEFORE INSERT ON camila_mensajes WHEN NEW.autor = 'camila' BEGIN SELECT RAISE(ABORT, 'respuestas caídas'); END",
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
    await s.m.DB.prepare('DROP TRIGGER sin_respuestas').run();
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

/**
 * C-CAMILA-CONTESTA-TODO, C-CAMILA-CIERRA-SOLA, C-CAMILA-AUDIO y C-CAMILA-RETOMA (12 dic 2026, Richard
 * vía Gerencia). Pasó en producción: por WhatsApp, «MUY buenos días cuando yo necesite un servicio como
 * puedo pedirlo» de un conductor sin permiso de IA recibió «Una persona de nuestro equipo te
 * responderá», y la bandeja llegó a 29 casos de preguntas que Camila sabía contestar.
 */
describe('C-CAMILA-CONTESTA-TODO: por WhatsApp, con el tope del día alcanzado Camila contesta lo que sabe sin proveedor', () => {
  const PREGUNTA = 'MUY buenos días cuando yo necesite un servicio como puedo pedirlo';
  /** Además de Meta, anota a quién más se llamó (el proveedor de IA no debe aparecer). */
  function conLlamadas() {
    const salidas = simularMeta();
    const meta = globalThis.fetch;
    const urls: string[] = [];
    vi.stubGlobal('fetch', (u: string, i?: RequestInit) => {
      urls.push(String(u));
      return meta(u, i);
    });
    return { salidas, alProveedor: () => urls.filter((u) => !u.includes('graph.facebook.com')) };
  }
  const casos = (s: Awaited<ReturnType<typeof escenario>>) =>
    s.m.DB.prepare('SELECT motivo, estado, cerrado_por FROM camila_casos ORDER BY creado_en').all<{
      motivo: string;
      estado: string;
      cerrado_por: string | null;
    }>();

  it('«¿cómo pido un servicio?» se contesta, no abre caso y nada sale al proveedor de IA', async () => {
    const s = await escenario({ DEEPSEEK_API_KEY: 'llave-de-prueba' });
    await s.m.DB.prepare(
      "INSERT INTO camila_gasto (dia, microdolares, llamadas) VALUES (date('now'), 99000000, 1)",
    ).run();
    const { salidas, alProveedor } = conLlamadas();
    await s.entra([{ id: 'wamid.p1', type: 'text', text: { body: PREGUNTA } }]);
    expect(salidas).toHaveLength(1);
    expect(salidas[0]!.texto).not.toMatch(/persona de nuestro equipo te responder/i);
    expect(salidas[0]!.texto).toContain('/docs/ordering/ride-moto');
    expect(salidas[0]!.texto).not.toContain(NO_ENTENDI.es.slice(0, 40));
    expect((await casos(s)).results).toHaveLength(0);
    expect(alProveedor()).toEqual([]);
  });

  it('lo de dinero sigue yendo al equipo, con su caso', async () => {
    const s = await escenario();
    const { salidas } = conLlamadas();
    await s.entra([
      {
        id: 'wamid.d1',
        type: 'text',
        text: { body: 'Me cobraron dos veces el viaje y quiero mi reembolso' },
      },
    ]);
    expect(salidas).toHaveLength(1);
    expect(salidas[0]!.texto).toMatch(/persona de nuestro equipo/i);
    expect((await casos(s)).results.map((c) => c.estado)).toEqual(['abierto']);
  });

  // C-CAMILA-ESCUCHA (26 dic 2026): el audio ahora se baja y se transcribe (camila/percepcion). Aquí Meta
  // no entrega el archivo: Camila dice que no lo pudo abrir, una vez. Regla cambiada por Gerencia (27 dic 2026):
  // quien insiste con otro que tampoco se abre ya no queda sin nada; no se repite la frase y se abre UN caso.
  it('C-CAMILA-AUDIO: un audio que no se pudo abrir recibe su aviso, una vez; si insiste, queda un caso', async () => {
    const s = await escenario();
    const { salidas } = conLlamadas();
    await s.entra([
      { id: 'wamid.a1', type: 'audio', audio: { id: 'm-1', mime_type: 'audio/ogg' } },
    ]);
    expect((await casos(s)).results).toHaveLength(0);
    await s.entra([
      { id: 'wamid.a2', type: 'audio', audio: { id: 'm-2', mime_type: 'audio/ogg' } },
    ]);
    expect(salidas).toHaveLength(1);
    expect(salidas[0]!.texto).toMatch(/no lo pude abrir/);
    expect((await casos(s)).results.map((c) => c.estado)).toEqual(['abierto']);
  });

  it('C-CAMILA-AUDIO-CON-CASO: contó un problema y su audio no se entendió: un caso, una sola frase', async () => {
    const s = await escenario();
    const { salidas } = conLlamadas();
    const audio = (id: string) => ({
      id: `wamid.${id}`,
      type: 'audio',
      audio: { id: `m-${id}`, mime_type: 'audio/ogg' },
    });
    // Lo contó hace un rato y Camila ya le había contestado.
    await s.m.DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) SELECT 'm-problema', id, 'whatsapp', 'persona', 'no me aparece mi vehículo en la aplicación', datetime('now', '-20 minutes') FROM camila_personas WHERE usuario_id = ?",
    )
      .bind(s.rep.id)
      .run();
    await s.entra([audio('b1')]);
    expect(salidas.map((x) => x.texto)).toEqual([expect.stringMatching(/no lo pude abrir/)]);
    const abiertos = () =>
      s.m.DB.prepare('SELECT motivo, estado, resumen FROM camila_casos').all<{
        motivo: string;
        estado: string;
        resumen: string;
      }>();
    expect((await abiertos()).results).toMatchObject([
      { motivo: 'ayuda', estado: 'abierto', resumen: expect.stringContaining('no me aparece') },
    ]);
    // Insiste: ni otra frase ni otro caso.
    await s.entra([audio('b2')]);
    expect(salidas).toHaveLength(1);
    expect((await abiertos()).results).toHaveLength(1);
  });

  it('C-CAMILA-CIERRA-SOLA: el caso que se abrió porque no podía se cierra cuando contesta; el de dinero no', async () => {
    const s = await escenario();
    conLlamadas();
    const persona = await s.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(s.rep.id)
      .first<{ id: string }>();
    await s.m.DB.prepare(
      "INSERT INTO camila_casos (id, persona_id, resumen, motivo) VALUES ('k-viejo', ?, 'pregunta vieja', 'sin_permiso_ia')",
    )
      .bind(persona!.id)
      .run();
    await s.entra([{ id: 'wamid.c1', type: 'text', text: { body: PREGUNTA } }]);
    expect((await casos(s)).results).toEqual([
      { motivo: 'sin_permiso_ia', estado: 'cerrado', cerrado_por: 'camila' },
    ]);
    // Un caso de dinero abierto no lo cierra una respuesta a otra cosa.
    await s.m.DB.prepare(
      "INSERT INTO camila_casos (id, persona_id, resumen, motivo) VALUES ('k-dinero', ?, 'cobro doble', 'dinero')",
    )
      .bind(persona!.id)
      .run();
    await s.entra([{ id: 'wamid.c2', type: 'text', text: { body: '¿Cómo pido un carro?' } }]);
    const r = (await casos(s)).results;
    expect(r.find((c) => c.motivo === 'dinero')?.estado).toBe('abierto');
  });
});

const envDe = (s: Awaited<ReturnType<typeof escenario>>) =>
  ({ ...s.m.extra, DB: s.m.DB }) as unknown as Env;

describe('C-CAMILA-RETOMA: la pasada sobre los casos viejos', () => {
  async function conCasoViejo(o: { horas: number; equipoRespondio?: boolean }) {
    const s = await escenario();
    const salidas = simularMeta();
    const p = await s.m.DB.prepare(
      "UPDATE camila_personas SET canal_ultimo = 'whatsapp', telefono = '+584121234567' WHERE usuario_id = ? RETURNING id",
    )
      .bind(s.rep.id)
      .first<{ id: string }>();
    const hace = (min: number) => `datetime('now', '-${o.horas * 60 - min} minutes')`;
    await s.m.DB.batch([
      s.m.DB.prepare(
        `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES
          ('m1', ?1, 'whatsapp', 'persona', 'MUY buenos días cuando yo necesite un servicio como puedo pedirlo', ${hace(0)}),
          ('m2', ?1, 'whatsapp', 'camila', 'Recibimos tu mensaje. Una persona de nuestro equipo te responderá aquí mismo.', ${hace(1)}),
          ('m3', ?1, 'whatsapp', 'persona', 'gracias', ${hace(2)})`,
      ).bind(p!.id),
      s.m.DB.prepare(
        `INSERT INTO camila_casos (id, persona_id, resumen, motivo, creado_en) VALUES ('k1', ?, 'pregunta', 'sin_permiso_ia', ${hace(1)})`,
      ).bind(p!.id),
      ...(o.equipoRespondio
        ? [
            s.m.DB.prepare(
              `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('m4', ?, 'whatsapp', 'equipo', 'Hola, te ayudo', ${hace(3)})`,
            ).bind(p!.id),
          ]
        : []),
    ]);
    const estado = async () =>
      (
        await s.m.DB.prepare("SELECT estado FROM camila_casos WHERE id = 'k1'").first<{
          estado: string;
        }>()
      )?.estado;
    return { s, salidas, estado };
  }

  it('dentro de la ventana: contesta UNA vez la pregunta y cierra el caso', async () => {
    const { s, salidas, estado } = await conCasoViejo({ horas: 3 });
    const r = await retomarCasosDeCamila(envDe(s), s.m.DB);
    expect(r).toMatchObject({ revisados: 1, contestados: 1 });
    expect(salidas).toHaveLength(1);
    expect(salidas[0]!.texto).toContain('/docs/ordering/ride-moto');
    expect(salidas[0]!.texto).not.toMatch(/persona de nuestro equipo/i);
    expect(await estado()).toBe('cerrado');
    // La segunda vuelta no repite nada.
    await retomarCasosDeCamila(envDe(s), s.m.DB);
    expect(salidas).toHaveLength(1);
  });

  it('fuera de las 24 horas de WhatsApp no se manda nada y el caso sigue', async () => {
    const { s, salidas, estado } = await conCasoViejo({ horas: 30 });
    expect((await retomarCasosDeCamila(envDe(s), s.m.DB)).contestados).toBe(0);
    expect(salidas).toHaveLength(0);
    expect(await estado()).toBe('abierto');
  });

  it('lo ya resuelto se cierra sin mandar nada, aunque esté fuera de la ventana', async () => {
    // El equipo contestó y la persona solo dijo «gracias».
    const a = await conCasoViejo({ horas: 30, equipoRespondio: true });
    const p = await a.s.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(a.s.rep.id)
      .first<{ id: string }>();
    await a.s.m.DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('m5', ?, 'whatsapp', 'persona', 'Gracias', datetime('now', '-29 hours'))",
    )
      .bind(p!.id)
      .run();
    expect(await retomarCasosDeCamila(envDe(a.s), a.s.m.DB)).toMatchObject({ resueltos: 1 });
    expect(a.salidas).toHaveLength(0);
    expect(await a.estado()).toBe('cerrado');
  });

  it('un caso sin ninguna pregunta (respuesta automática de otro negocio) se cierra; un «hola» suelto no', async () => {
    for (const [texto, queda] of [
      ['Gracias por comunicarte con Ejemplo Limpieza. ¿Cómo podemos ayudarte?', 'cerrado'],
      ['Hola', 'abierto'],
    ] as const) {
      const s = await escenario();
      const salidas = simularMeta();
      const p = await s.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
        .bind(s.rep.id)
        .first<{ id: string }>();
      await s.m.DB.batch([
        s.m.DB.prepare(
          "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('m1', ?, 'whatsapp', 'persona', ?, datetime('now', '-40 hours'))",
        ).bind(p!.id, texto),
        s.m.DB.prepare(
          "INSERT INTO camila_casos (id, persona_id, resumen, motivo, creado_en) VALUES ('k1', ?, 'x', 'sin_permiso_ia', datetime('now', '-40 hours'))",
        ).bind(p!.id),
      ]);
      await retomarCasosDeCamila(envDe(s), s.m.DB);
      const k = await s.m.DB.prepare(
        "SELECT estado, cerrado_por FROM camila_casos WHERE id = 'k1'",
      ).first<{ estado: string; cerrado_por: string | null }>();
      expect(k?.estado, texto).toBe(queda);
      // El del contestador queda anotado como tal, para que el equipo lo vea.
      expect(k?.cerrado_por, texto).toBe(queda === 'cerrado' ? 'respuesta_automatica' : null);
      expect(salidas).toHaveLength(0);
    }
  });

  it('si una persona del equipo ya le escribió, Camila no se mete', async () => {
    const { s, salidas, estado } = await conCasoViejo({ horas: 3, equipoRespondio: true });
    expect((await retomarCasosDeCamila(envDe(s), s.m.DB)).contestados).toBe(0);
    expect(salidas).toHaveLength(0);
    expect(await estado()).toBe('abierto');
  });
});

/**
 * C-CAMILA-AUTOMATICO-CIERRA (12 dic 2026, Richard: «Camila debe saber que ese WhatsApp envió un mensaje
 * automático… lo lee y lo cierra»). Pasó en producción: al llegar el código de verificación, el
 * contestador del negocio de la persona («Gracias por comunicarte con…») dejaba un caso «Esperando
 * soporte» que nadie tenía que contestar.
 */
describe('C-CAMILA-AUTOMATICO-CIERRA: el contestador de un negocio cierra su caso sin respuesta', () => {
  async function conCaso(primero: string) {
    const s = await escenario();
    const salidas = simularMeta();
    const p = await s.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(s.rep.id)
      .first<{ id: string }>();
    await s.m.DB.batch([
      s.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('m0', ?, 'whatsapp', 'persona', ?, datetime('now', '-2 minutes'))",
      ).bind(p!.id, primero),
      s.m.DB.prepare(
        "INSERT INTO camila_casos (id, persona_id, resumen, motivo, creado_en) VALUES ('k1', ?, 'x', 'sin_permiso_ia', datetime('now', '-2 minutes'))",
      ).bind(p!.id),
    ]);
    const caso = () =>
      s.m.DB.prepare("SELECT estado, cerrado_por FROM camila_casos WHERE id = 'k1'").first<{
        estado: string;
        cerrado_por: string | null;
      }>();
    return { s, salidas, caso };
  }
  const CONTESTADOR =
    'Gracias por comunicarte con Ejemplo Repuestos. ¿Cómo podemos ayudarte? Horario de lunes a sábado.';

  it('llega el contestador: el caso se cierra como «respuesta automática» y no se le contesta', async () => {
    const { s, salidas, caso } = await conCaso('Mi código Divoox: 00000');
    await s.entra([{ id: 'wamid.a1', type: 'text', text: { body: CONTESTADOR } }]);
    expect(await caso()).toEqual({ estado: 'cerrado', cerrado_por: 'respuesta_automatica' });
    expect(salidas).toHaveLength(0);
  });

  it('si la persona había preguntado algo propio, el contestador NO cierra su caso', async () => {
    const { s, salidas, caso } = await conCaso('¿Por qué no me deja recargar mi saldo?');
    await s.entra([{ id: 'wamid.a2', type: 'text', text: { body: CONTESTADOR } }]);
    expect(await caso()).toEqual({ estado: 'abierto', cerrado_por: null });
    expect(salidas).toHaveLength(0);
  });

  it('después del contestador, lo que escribe la persona se atiende como siempre', async () => {
    const { s, salidas } = await conCaso('Mi código Divoox: 00000');
    await s.entra([{ id: 'wamid.a3', type: 'text', text: { body: CONTESTADOR } }]);
    expect(salidas).toHaveLength(0);
    await s.entra([
      { id: 'wamid.a4', type: 'text', text: { body: '¿Cómo hago para trabajar con mi moto?' } },
    ]);
    expect(salidas).toHaveLength(1);
  });
});

describe('C-CAMILA-CIERRE-TRAS-EQUIPO: si la persona vuelve a escribir, su caso se reabre', () => {
  it('el caso cerrado tras la respuesta del equipo se reabre, el mismo y con su historial', async () => {
    const s = await escenario();
    simularMeta();
    const p = await s.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(s.rep.id)
      .first<{ id: string }>();
    await s.m.DB.prepare(
      "INSERT INTO camila_casos (id, persona_id, resumen, motivo, estado, cerrado_en, cerrado_por) VALUES ('k1', ?, 'x', 'pide_persona', 'cerrado', datetime('now', '-2 hours'), 'robot_tras_equipo')",
    )
      .bind(p!.id)
      .run();
    await s.entra([
      {
        id: 'wamid.r1',
        type: 'text',
        text: { body: 'Me quedó una duda con mi cuenta, no entiendo lo que me explicaron' },
      },
    ]);
    const k = await s.m.DB.prepare(
      "SELECT estado, cerrado_por FROM camila_casos WHERE id = 'k1'",
    ).first();
    expect(k).toEqual({ estado: 'abierto', cerrado_por: null });
    expect(await s.contar(`camila_casos WHERE persona_id = '${p!.id}'`)).toBe(1);
  });
});
