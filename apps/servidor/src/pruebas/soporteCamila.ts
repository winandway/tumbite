import { createHmac } from 'node:crypto';
import { vi } from 'vitest';
import { type LlamadaModelo, usarModeloCamila } from '../camila/modelo';
import { usarTransporteCorreo } from '../correo';
import { mundo } from './ayuda';

/** El mismo soporte por WhatsApp, correo, web y app, con el modelo, Meta y el correo simulados. */
export const META = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  META_APP_SECRET: 'secreto-de-prueba-de-la-app',
  WHATSAPP_HUELLA_SECRETO: 'huella-de-prueba-'.repeat(3),
};
const SECRETO_CORREO = 's'.repeat(48);
export const CELULAR = '584121234567';
/** Una pregunta que las reglas no saben: solo la contesta el modelo. */
export const PREGUNTA = '¿Puedo viajar con mi perro grande y una bicicleta plegable?';
export const DEL_MODELO = 'Sí, avísale a tu conductor antes de salir.';

/** Otra dirección en cada petición: el límite por minuto se lleva en memoria y lo comparten las pruebas. */
let peticiones = 0;
export const otraIp = () => ({
  'cf-connecting-ip': `10.78.${Math.floor(++peticiones / 250)}.${peticiones % 250}`,
});

export async function escenario(extra: Record<string, string> = {}) {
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
  const cuenta = async (rol: 'cliente' | 'repartidor' | 'restaurante', nombre: string) => {
    const u = await m.cuenta(rol, nombre);
    await m.DB.prepare(
      "UPDATE usuarios SET idioma = 'es', telefono = ?, telefono_canonico = ?, telefono_verificado_en = datetime('now') WHERE id = ?",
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
  /** `otro`: un mensaje que no es de texto (una foto con su pie). */
  const wa = async (texto: string, desde = CELULAR, otro?: object) => {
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
                    ...(otro ?? { type: 'text', text: { body: texto } }),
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
  const correo = async (de: string, texto: string, asunto = 'Una pregunta', extra: object = {}) => {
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
        asunto,
        texto,
        messageId: `<c-${n}-${Math.random().toString(36).slice(2)}@buzon.test>`,
        autenticado: true,
        ...extra,
      }),
    });
  };
  /** Un mensaje del chat; `app` = la cabecera que manda la app instalada (`aparato`: su plataforma). */
  const chat = async (
    token: string,
    texto: string,
    canal: 'web' | 'app',
    extra: object = {},
    aparato = '',
  ) => {
    const r = await m.crudo('/datos/camila/mensaje', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        ...otraIp(),
        ...(canal === 'app' ? { 'x-tumbite-app': `repartidor/0.1.165 ${aparato}`.trim() } : {}),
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
export const enviado = (llamadas: unknown[]) => JSON.stringify(llamadas);
