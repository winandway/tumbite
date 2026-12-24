import { VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { cuidarTono, instrucciones } from './cerebro';
import { esCasoDeDinero } from './dinero';
import {
  esRespuestaAutomatica,
  respuestaFrecuente,
  soloEmojis,
  temaConContexto,
  temaFrecuente,
} from './frecuentes';
import { guiasPara } from './herramientas';
import { pideHumano } from './identidad';

/**
 * C-CAMILA-FRECUENTES, C-CAMILA-RAFAGA, C-CAMILA-AUTOMATICOS y C-CAMILA-CONDUCTOR (10 dic 2026) —
 * todos los países. Todos los textos de aquí son inventados. Meta va simulado.
 */
const SECRETO = 'secreto-de-la-app-de-prueba';
const NUMERO = '584121112233';
const META = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  META_APP_SECRET: SECRETO,
  DEEPSEEK_API_KEY: undefined,
  WHATSAPP_HUELLA_SECRETO: 'huella-de-prueba-'.repeat(3),
};

function simularMeta() {
  const salidas: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('graph.facebook.com') && init?.method === 'POST') {
      salidas.push(JSON.parse(String(init.body)).text?.body ?? '');
      return new Response(JSON.stringify({ messages: [{ id: `wamid.sale${salidas.length}` }] }));
    }
    return new Response('{}');
  });
  return salidas;
}
afterEach(() => vi.unstubAllGlobals());

async function escenario({ permiso = true, extra = {} as Record<string, unknown> } = {}) {
  const m = mundo({ ...META, ...extra });
  const rep = await m.cuenta('repartidor', 'Persona Inventada');
  await m.DB.prepare(
    "UPDATE usuarios SET idioma = 'es', telefono = ?, telefono_canonico = ? WHERE id = ?",
  )
    .bind(`+${NUMERO}`, NUMERO, rep.id)
    .run();
  await m.DB.prepare(
    "UPDATE camila_personas SET idioma = 'es', pais = 'VE', permiso_ia = ?, permiso_ia_version = ? WHERE usuario_id = ?",
  )
    .bind(permiso ? 1 : null, `explicito-${VERSION_PERMISO_IA_CHAT}`, rep.id)
    .run();
  let n = 0;
  const escribe = (texto: string, tipo = 'text') => {
    n++;
    const cuerpo = JSON.stringify({
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                messages: [
                  {
                    id: `wamid.${n}`,
                    from: NUMERO,
                    timestamp: '1764100000',
                    type: tipo,
                    ...(tipo === 'text' ? { text: { body: texto } } : {}),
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
        'x-hub-signature-256': `sha256=${createHmac('sha256', SECRETO).update(cuerpo).digest('hex')}`,
      },
      body: cuerpo,
    });
  };
  const abiertos = async () =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COUNT(*) AS n FROM camila_casos WHERE estado = 'abierto'",
        ).first<{
          n: number;
        }>()
      )?.n,
    );
  return { m, escribe, abiertos };
}

describe('C-CAMILA-FRECUENTES: el tema por palabras', () => {
  it('prendas y distintivos de la marca', () => {
    expect(temaFrecuente('¿Ustedes tienen mochilas?')).toBe('identificacion');
    expect(temaFrecuente('Chaleco')).toBe('identificacion');
    expect(temaFrecuente('Algo q nos identifique')).toBe('identificacion');
    expect(temaFrecuente('¿Cuánto cuesta ir al casco urbano?')).toBeNull();
    expect(temaFrecuente('Se me quedó la gorra en la parada de la tarde')).toBeNull();
    expect(temaFrecuente('Ya subí el carnet de circulación')).toBeNull();
  });
  it('trabajar, carreras que no llegan, seguro y pedir', () => {
    expect(temaFrecuente('Cómo así como repartidor?')).toBe('trabajar');
    expect(temaFrecuente('Quiero ser conductor')).toBe('trabajar');
    expect(temaFrecuente('No me llegan pedidos', { papel: 'conductor' })).toBe('sin_carreras');
    expect(temaFrecuente('No me llegan pedidos', { papel: 'pasajero' })).toBeNull();
    expect(temaFrecuente('¿El RCV del pasajero es aparte?', { pais: 'VE' })).toBe('seguro');
    expect(temaFrecuente('¿El RCV del pasajero es aparte?', { pais: 'PE' })).toBeNull();
    expect(temaFrecuente('No sé cómo pedir')).toBe('pedir_viaje');
  });
  it('una repregunta corta se lee con lo anterior', () => {
    expect(temaConContexto('¿y eso?', '¿Ustedes tienen mochilas?')).toBe('identificacion');
    expect(temaConContexto('¿y eso?', null)).toBeNull();
  });
  it('automáticos, caritas, dinero y pedir por teléfono', () => {
    expect(esRespuestaAutomatica('Gracias por comunicarte con Tienda Inventada')).toBe(true);
    expect(esRespuestaAutomatica('Gracias por tu mensaje, ya entendí')).toBe(false);
    expect(soloEmojis('👍🏼')).toBe(true);
    expect(soloEmojis('ok 👍')).toBe(false);
    expect(esCasoDeDinero('Me aparece el monto pero no lo puedo pasar a mi cuenta')).toBe(true);
    expect(pideHumano('Quiero que sea vía telefónica')).toBe(true);
  });
});

describe('C-CAMILA-CONDUCTOR: al conductor no se le habla como pasajero', () => {
  const conductor = { rol: 'repartidor' as const, persona: { usuario_id: 'x' } as never };
  it('sin preguntar por pedir, ninguna guía de pasajero', () => {
    const rutas = guiasPara({ ...conductor, idioma: 'es' }, 'viaje en moto y su precio', 5).map(
      (g) => g.guia.ruta,
    );
    expect(rutas.filter((r) => r.startsWith('ordering/'))).toEqual([]);
  });
  it('el modelo no recibe el regalo de clientes cuando habla un conductor', () => {
    expect(instrucciones('es', false, '', true)).toContain('Con un conductor, «el regalo»');
    expect(instrucciones('es', false, '', true)).not.toContain('Regalo de bienvenida:');
  });
  it('lo que el modelo dice que hizo y no hizo se quita', () => {
    const op = { yaEmpezo: true, puedePasar: false };
    expect(cuidarTono('He notificado al equipo. Cierra la app y ábrela.', op)).toBe(
      'Cierra la app y ábrela.',
    );
    expect(cuidarTono('Te escribiré cuando te aprueben. Revisa «Tus papeles».', op)).toBe(
      'Revisa «Tus papeles».',
    );
  });
});

describe('C-CAMILA-RAFAGA y C-CAMILA-AUTOMATICOS por WhatsApp', () => {
  it('sin IA, la repregunta sobre prendas se contesta, no con el menú genérico', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    await s.escribe('¿Ustedes tienen mochilas?');
    expect(salidas).toHaveLength(1);
    // C-CAMILA-COMPRUEBA: el uniforme y el bolso ya tienen su respuesta fija; no se abre un caso.
    expect(salidas[0]).toContain('la app no te pide uniforme, bolso ni calcomanía');
    expect(await s.abiertos()).toBe(0);
  });

  it('varios mensajes seguidos reciben UNA sola respuesta', async () => {
    const s = await escenario({ extra: { CAMILA_RAFAGA_MS: '300' } });
    const salidas = simularMeta();
    const uno = s.escribe('¿Ustedes tienen mochilas?');
    await new Promise((r) => setTimeout(r, 60));
    const dos = s.escribe('Chaleco');
    await new Promise((r) => setTimeout(r, 60));
    await Promise.all([uno, dos, s.escribe('Y todo eso')]);
    expect(salidas).toHaveLength(1);
    // C-CAMILA-COMPRUEBA: la respuesta fija ya contesta; no queda un caso que nadie necesita.
    expect(await s.abiertos()).toBe(0);
  });

  it('el mismo texto no se manda dos veces', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    await s.escribe('Chaleco');
    await s.escribe('Gorra');
    await s.escribe('Sudadera');
    expect(salidas).toHaveLength(1);
  });

  it('respuesta automática de otro negocio, sticker y carita: silencio y sin caso', async () => {
    const s = await escenario({ permiso: false });
    const salidas = simularMeta();
    await s.escribe('Gracias por comunicarte con Tienda Inventada. ¿Cómo podemos ayudarte?');
    await s.escribe('', 'sticker');
    await s.escribe('👍');
    expect(salidas).toHaveLength(0);
    expect(await s.abiertos()).toBe(0);
  });

  it('sin permiso de IA, lo frecuente se contesta desde el código y sin caso', async () => {
    const s = await escenario({ permiso: false });
    const salidas = simularMeta();
    await s.escribe('Quiero ser conductor');
    expect(salidas[0]).toContain('Divoox Driver');
    expect(await s.abiertos()).toBe(0);
  });
});

describe('C-CAMILA-RAFAGA: sin IA, el traspaso no se repite', () => {
  it('después de pasarlo al equipo, otro mensaje que no entiende queda en silencio', async () => {
    const s = await escenario();
    const salidas = simularMeta();
    await s.escribe('zzqx primera duda rarísima');
    await s.escribe('zzqx segunda duda rarísima');
    await s.escribe('zzqx tercera duda rarísima');
    await s.escribe('zzqx cuarta duda rarísima');
    expect(salidas).toHaveLength(2);
    expect(salidas[1]).toContain('alguien del equipo');
  });
});

describe('C-CAMILA-AUTOMATICOS: más respuestas automáticas de otros negocios (12 dic 2026)', () => {
  it('vacaciones, fuera de la oficina y el saludo automático de un negocio no son una pregunta', () => {
    expect(
      esRespuestaAutomatica('Hola! Estoy de vacaciones y con acceso limitado al teléfono.'),
    ).toBe(true);
    expect(esRespuestaAutomatica('I am out of office until Monday')).toBe(true);
    expect(
      esRespuestaAutomatica(
        'Hola un gusto saludarte, mi nombre es Luis, de Repuestos Ejemplo. ¿En qué puedo ayudarte?',
      ),
    ).toBe(true);
    expect(
      esRespuestaAutomatica('Gracias por tu paciencia. En breve estaremos atendiendo tu solicitud'),
    ).toBe(true);
    // Sacados de los contestadores reales (con nombres inventados).
    for (const t of [
      'Hola somos Rifas Ejemplo. Que te gustaría saber sobre nuestra rifa',
      '¡Hola! Soy Ana, agente comercial. Me gustaría saber con quién tengo el gusto?',
      'No disponible, Domingos de Descanso. Horario de Lunes a Sábado de 6am a 7pm',
      'Gracias por comunicarte con Ejemplo. A la brevedad posible te estaremos respondiendo',
      'Full relleno 100 unidades 30$  50 unidades 16 $  Sencillos 100 unidades 22$',
    ])
      expect(esRespuestaAutomatica(t), t).toBe(true);
    // Una pregunta de verdad no.
    expect(esRespuestaAutomatica('¿En qué ciudad funciona Divoox?')).toBe(false);
    expect(esRespuestaAutomatica('Mi nombre es Ana y quiero ser conductora')).toBe(false);
    expect(esRespuestaAutomatica('Me cobraron 5$ y luego 5$ otra vez')).toBe(false);
    expect(esRespuestaAutomatica('¿Cuál es el horario de soporte?')).toBe(false);
  });
});

describe('C-CARTA-FACIL: Camila explica la carga rápida a un comercio', () => {
  it('en los dos idiomas, con los botones de Merchant y el enlace a la guía', () => {
    const es = respuestaFrecuente('comercio', 'es');
    expect(es).toContain('Crear cuenta de comercio');
    expect(es).toContain('Guardar y agregar otro');
    expect(es).toContain('Tomar foto de la carta');
    // C-ASISTENTE-COMERCIO: los pasos terminan en «Encender mi negocio»; si sale, sigue desde el inicio.
    expect(es).toContain('Encender mi negocio');
    expect(es).toContain('Seguir paso a paso');
    expect(es).toContain('https://divoox.com/es/docs/restaurants/quick-menu-upload');
    const en = respuestaFrecuente('comercio', 'en');
    expect(en).toContain('Create a business account');
    expect(en).toContain('Take a photo of the menu');
    expect(en).toContain('Turn on my business');
    expect(en).toContain('Continue step by step');
    expect(en).toContain('https://divoox.com/docs/restaurants/quick-menu-upload');
    for (const t of [es, en])
      expect(t.toLowerCase()).not.toMatch(
        /asistente virtual|deepseek|gemini|inteligencia artificial/,
      );
  });
});
