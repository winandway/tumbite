import { createHmac } from 'node:crypto';
import { afterEach, vi } from 'vitest';
import { mundo } from '../../../pruebas/ayuda';
import { usarModeloCamila, type PedidoModelo } from '../../modelo';
import { usarMotorEscucha, type PedidoEscucha, type Transcripcion } from '../transcriptor';

/**
 * El escenario de las pruebas de percepción: una conductora con su WhatsApp confirmado, Meta de mentira
 * (entrega o no los archivos), un motor de escucha de mentira y un modelo de mentira. Nada sale a un proveedor.
 */
export const SECRETO = 'secreto-de-la-app-de-prueba';
export const BASE = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  META_APP_SECRET: SECRETO,
  WHATSAPP_HUELLA_SECRETO: 'huella-de-prueba-'.repeat(3),
  DEEPSEEK_API_KEY: 'llave-de-prueba-del-modelo-1234',
  CAMILA_RAFAGA_MS: '0',
};
export const ENCENDIDO = {
  CAMILA_ESCUCHA_MOTOR: 'transcribe-principal',
  CAMILA_ESCUCHA_LLAVE: 'llave-de-prueba-del-motor-de-escucha',
};

type Archivo = { bytes?: Uint8Array; estadoInfo?: number; estadoArchivo?: number; pesa?: number };
/** Meta de mentira: guarda lo que sale y entrega (o no) los archivos que se le piden. */
export function simularMeta(archivos: Record<string, Archivo> = {}) {
  const salidas: string[] = [];
  const bajados: string[] = [];
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('graph.facebook.com') && init?.method === 'POST') {
      const b = JSON.parse(String(init.body)) as { text?: { body: string } };
      salidas.push(b.text?.body ?? '');
      return new Response(JSON.stringify({ messages: [{ id: `wamid.sale${salidas.length}` }] }));
    }
    const delArchivo = /lookaside\.fbsbx\.com\/(.+)$/.exec(u)?.[1];
    if (delArchivo) {
      const a = archivos[delArchivo];
      if (!a?.bytes || a.estadoArchivo)
        return new Response('', { status: a?.estadoArchivo ?? 404 });
      bajados.push(delArchivo);
      return new Response(a.bytes);
    }
    const id = /graph\.facebook\.com\/v[\d.]+\/([\w-]+)$/.exec(u)?.[1];
    if (id) {
      const a = archivos[id];
      if (!a || a.estadoInfo) return new Response('{}', { status: a?.estadoInfo ?? 404 });
      return new Response(
        JSON.stringify({
          url: `https://lookaside.fbsbx.com/${id}`,
          mime_type: 'audio/ogg; codecs=opus',
          file_size: a.pesa ?? a.bytes?.byteLength ?? 0,
        }),
      );
    }
    return new Response('{}');
  });
  return { salidas, bajados };
}

/** Un motor de mentira: cuenta lo que le llega y devuelve lo que se le diga. */
export function motor(responder: (p: PedidoEscucha) => Transcripcion | Promise<Transcripcion>) {
  const pedidos: PedidoEscucha[] = [];
  usarMotorEscucha(async (_env, _m, p) => {
    pedidos.push(p);
    return responder(p);
  });
  return pedidos;
}
export const dijo = (texto: string, idioma = 'spanish'): Transcripcion => ({
  texto,
  idioma,
  duracionMs: 6_700,
  segmentos: [{ texto, logprob: -0.2, sinVoz: 0.01, compresion: 1.2 }],
});
/** Un modelo de mentira que guarda lo que le preguntan. */
export function modelo(respuesta = 'Vamos a revisarlo juntos.') {
  const pedidos: PedidoModelo[] = [];
  usarModeloCamila(async (_env, p) => {
    pedidos.push(p);
    return { partes: [{ text: respuesta }], entrada: 900, salida: 60 };
  });
  return pedidos;
}
export const loQueLeyo = (p: PedidoModelo | undefined) => JSON.stringify(p?.turnos ?? []);

afterEach(() => {
  vi.unstubAllGlobals();
  usarMotorEscucha(null);
  usarModeloCamila(null);
});

/** `rol`: una conductora (por defecto) o una clienta, que no tiene papeles pendientes que pidan fotos. */
export async function escenario(
  extra: Record<string, unknown> = {},
  rol: 'repartidor' | 'cliente' = 'repartidor',
) {
  const m = mundo({ ...BASE, ...extra });
  const rep = await m.cuenta(rol, 'Marina Ejemplo');
  await m.DB.prepare(
    "UPDATE usuarios SET idioma = 'es', telefono = '+584121234567', telefono_canonico = '584121234567', telefono_verificado_en = datetime('now') WHERE id = ?",
  )
    .bind(rep.id)
    .run();
  await m.DB.prepare("UPDATE camila_personas SET idioma = 'es' WHERE usuario_id = ?")
    .bind(rep.id)
    .run();
  const entra = (mensajes: Record<string, unknown>[]) => {
    const cuerpo = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                contacts: [{ profile: { name: 'Marina' }, wa_id: '584121234567' }],
                messages: mensajes.map((x) => ({
                  from: '584121234567',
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
        'x-hub-signature-256': `sha256=${createHmac('sha256', SECRETO).update(cuerpo).digest('hex')}`,
      },
      body: cuerpo,
    });
  };
  const hilo = async () =>
    (
      await m.DB.prepare(
        `SELECT mm.autor, mm.texto, mm.herramienta FROM camila_mensajes mm JOIN camila_personas p ON p.id = mm.persona_id
          WHERE p.usuario_id = ? AND mm.canal = 'whatsapp' ORDER BY mm.creado_en, mm.rowid`,
      )
        .bind(rep.id)
        .all<{ autor: string; texto: string; herramienta: string | null }>()
    ).results;
  const medios = async () =>
    (
      await m.DB.prepare(
        'SELECT tipo, estado, detalle, bytes, duracion_ms, idioma, texto, dudosos, motor, microdolares FROM camila_medios ORDER BY creado_en, rowid',
      ).all<{
        tipo: string;
        estado: string;
        detalle: string | null;
        bytes: number | null;
        duracion_ms: number | null;
        idioma: string | null;
        texto: string | null;
        dudosos: number;
        motor: string | null;
        microdolares: number;
      }>()
    ).results;
  const contar = async (tabla: 'whatsapp_en_curso' | 'camila_casos' | 'camila_formularios') =>
    Number(
      (await m.DB.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).first<{ n: number }>())?.n ?? 0,
    );
  return { m, rep, entra, hilo, medios, contar };
}
