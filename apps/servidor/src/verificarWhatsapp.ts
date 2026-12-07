import type { Env } from './env';
import { sha256 } from './cripto';
import { telefonoE164 } from './sms';
import { ErrorDatos } from './validar';
import { numeroOficialWhatsapp } from './whatsapp';
import {
  errorNumeroEnOtraCuenta,
  numeroConfirmadoEnOtraCuenta,
  puertaTelefono,
} from './telefonoVuelta';

/**
 * C-CODIGO-LLEGA (6 dic 2026, urgente de Richard) — todos los países.
 *
 * «Verificar por WhatsApp»: el celular se confirma SIN depender de que nuestro código le llegue. La
 * pantalla de confirmar (las tres apps y la web) pide aquí un código corto y abre WhatsApp hacia el
 * número oficial de Divoox con el texto ya escrito: «Mi código Divoox: 48213». Cuando ese mensaje ENTRA
 * por el aviso de Meta (firma ya comprobada) desde el MISMO número de la cuenta y con el código
 * vigente, el celular queda confirmado. WhatsApp ya comprobó quién manda el mensaje: el factor de
 * seguridad es el número que escribe, no el secreto del código (por eso bastan cinco números).
 *
 * - El código es distinto del de SMS (cinco números, no seis), se guarda con hash en la MISMA fila de
 *   `codigos_telefono` (columnas `wa_*`) y vence a los MINUTOS_WHATSAPP minutos.
 * - «Un número, una cuenta»: si ese número ya confirmó otra cuenta del mismo tipo, no se confirma.
 * - El bot contesta por sesión (la persona escribió primero; no hace falta plantilla). Si no se puede
 *   confirmar, contesta corto qué hacer, sin decir nunca de quién es la cuenta.
 * - Topes: WA_MAX_DIA códigos por cuenta al día, WA_MAX_INTENTOS fallos por código y
 *   WA_FALLOS_POR_NUMERO_DIA fallos por número al día (tabla `verificar_whatsapp_fallos`, solo la
 *   huella del número). Además rige el tope general de mensajes entrantes por número.
 *
 * Qué NO tocar: que el número que escribe sea el de la cuenta (E.164), el vencimiento, los topes y que
 * la respuesta nunca revele la cuenta.
 */
export const MINUTOS_WHATSAPP = 30;
export const WA_MAX_DIA = 8;
export const WA_MAX_INTENTOS = 5;
export const WA_FALLOS_POR_NUMERO_DIA = 10;

function codigoCorto() {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  // Cinco números, sin cero adelante (así nunca se confunde con el de seis del SMS).
  return String(10_000 + (n[0]! % 90_000));
}

const huellaCodigo = (usuarioId: string, codigo: string) => sha256(`wa:${usuarioId}:${codigo}`);

/** El texto que la persona manda (y que el servidor reconoce). */
export function textoVerificar(codigo: string, idioma: 'es' | 'en') {
  return idioma === 'en' ? `My Divoox code: ${codigo}` : `Mi código Divoox: ${codigo}`;
}

/**
 * Si el mensaje es el de «Verificar por WhatsApp», su código; si no, null (sigue a Camila). Acepta el
 * texto con o sin acentos, mayúsculas o espacios de más, pero tiene que nombrar a Divoox y el código,
 * y traer UN solo número de 4 a 6 cifras.
 */
export function codigoDelMensaje(texto: string): string | null {
  if (!texto || texto.length > 120) return null;
  const t = texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (!t.includes('divoox') || !/\b(codigo|code)\b/.test(t)) return null;
  const numeros = t.match(/\d+/g) ?? [];
  if (numeros.length !== 1 || !/^\d{4,6}$/.test(numeros[0]!)) return null;
  return numeros[0]!;
}

/** El idioma de un mensaje que llega sin cuenta conocida («My Divoox code» = inglés). */
export const idiomaDelMensaje = (texto: string): 'es' | 'en' =>
  /\bcode\b/i.test(texto) && !/c[oó]digo/i.test(texto) ? 'en' : 'es';

export type CodigoWhatsapp = {
  codigo: string;
  /** El número oficial, solo dígitos. */
  numero: string;
  texto: string;
  /** El enlace que abre WhatsApp con el mensaje ya escrito. */
  enlace: string;
  venceEnMinutos: number;
};

/** ¿Se puede ofrecer «Verificar por WhatsApp» hoy? (el aviso de Meta firmado y el número oficial). */
export const whatsappEntranteDisponible = async (env: Env) =>
  Boolean(env.META_APP_SECRET) && Boolean(await numeroOficialWhatsapp(env));

/** Crea el código corto de la cuenta y el enlace de WhatsApp. */
export async function pedirCodigoWhatsapp(
  env: Env,
  db: D1Database,
  usuarioId: string,
  idioma: 'es' | 'en',
  aparato: string | null,
): Promise<CodigoWhatsapp> {
  const puerta = await puertaTelefono(env, db, usuarioId);
  if (!puerta) throw new ErrorDatos('No hace falta confirmar tu teléfono ahora.', undefined, 409);
  if (!puerta.ultimos)
    throw new ErrorDatos('Escribe tu número de celular para mandarte el código.', 'telefono', 422);
  const numero = env.META_APP_SECRET ? await numeroOficialWhatsapp(env) : null;
  if (!numero)
    throw new ErrorDatos(
      'Ahora no se puede verificar por WhatsApp. Pide el código por SMS o escribe a soporte.',
      'telefono',
      503,
    );
  const u = await db
    .prepare('SELECT telefono FROM usuarios WHERE id = ?')
    .bind(usuarioId)
    .first<{ telefono: string | null }>();
  const para = telefonoE164(u?.telefono);
  if (!para)
    throw new ErrorDatos('Escribe tu número de celular para mandarte el código.', 'telefono', 422);
  if (await numeroConfirmadoEnOtraCuenta(db, usuarioId)) throw errorNumeroEnOtraCuenta();
  const codigo = codigoCorto();
  const hash = await huellaCodigo(usuarioId, codigo);
  // Una sola escritura que mira el tope del día: dos toques a la vez no pasan el tope.
  const r = await db
    .prepare(
      `INSERT INTO codigos_telefono (usuario_id, telefono, codigo_hash, intentos, enviados_hoy, creado_en,
           wa_codigo_hash, wa_telefono, wa_creado_en, wa_intentos, wa_generados_hoy, wa_dia, wa_aparato)
       VALUES (?1, ?2, '-', 0, 0, datetime('now', '-1 day'), ?3, ?2, datetime('now'), 0, 1, date('now'), ?4)
       ON CONFLICT(usuario_id) DO UPDATE SET wa_codigo_hash = ?3, wa_telefono = ?2,
         wa_creado_en = datetime('now'), wa_intentos = 0, wa_aparato = ?4,
         wa_generados_hoy = CASE WHEN wa_dia = date('now') THEN COALESCE(wa_generados_hoy, 0) + 1 ELSE 1 END,
         wa_dia = date('now')
       WHERE wa_dia IS NULL OR wa_dia <> date('now') OR COALESCE(wa_generados_hoy, 0) < ?5`,
    )
    .bind(usuarioId, para, hash, aparato, WA_MAX_DIA)
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos(
      'Pediste demasiados códigos hoy. Inténtalo mañana o escribe a soporte.',
      'telefono',
      429,
    );
  const texto = textoVerificar(codigo, idioma);
  return {
    codigo,
    numero,
    texto,
    enlace: `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`,
    venceEnMinutos: MINUTOS_WHATSAPP,
  };
}

export type ResultadoVerificar =
  'verificado' | 'ya_verificado' | 'otra_cuenta' | 'no_valido' | 'tope';

type Candidata = {
  usuario_id: string;
  rol: string;
  idioma: string | null;
  telefono: string | null;
  wa_codigo_hash: string | null;
  wa_intentos: number | null;
  wa_aparato: string | null;
  vigente: number;
  verificado: string | null;
  reciente: number;
};

/**
 * Llegó «Mi código Divoox: X» desde `para` (E.164, el número que WhatsApp dice que escribe). Confirma
 * el celular si hay una cuenta con ese MISMO número, ese código y vigente. Devuelve qué pasó, y el
 * idioma de la cuenta solo para contestar en su idioma (nunca se le dice a nadie de quién es).
 */
export async function verificarDesdeWhatsapp(
  env: Env,
  db: D1Database,
  para: string,
  codigo: string,
): Promise<{ resultado: ResultadoVerificar; idioma: 'es' | 'en' | null; usuarioId?: string }> {
  const huellaNumero = await sha256(`verificar-whatsapp:${para}`);
  const fallos = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM verificar_whatsapp_fallos WHERE numero_hash = ? AND creado_en >= datetime('now', '-1 day')",
    )
    .bind(huellaNumero)
    .first<{ n: number }>();
  if (Number(fallos?.n ?? 0) >= WA_FALLOS_POR_NUMERO_DIA)
    return { resultado: 'tope', idioma: null };
  const { results } = await db
    .prepare(
      `SELECT k.usuario_id, u.rol, u.idioma, u.telefono, k.wa_codigo_hash, k.wa_intentos, k.wa_aparato,
              k.wa_creado_en > datetime('now', '-${MINUTOS_WHATSAPP} minutes') AS vigente,
              u.telefono_verificado_en AS verificado,
              (u.telefono_verificado_en > datetime('now', '-1 day')) AS reciente
         FROM codigos_telefono k JOIN usuarios u ON u.id = k.usuario_id
        WHERE k.wa_telefono = ? AND u.activo = 1
        LIMIT 10`,
    )
    .bind(para)
    .all<Candidata>();
  // Solo cuentan las cuentas cuyo celular de HOY es este número (si lo cambió, el código no sirve).
  const mias = results.filter((f) => telefonoE164(f.telefono) === para);
  for (const f of mias) {
    const idioma = f.idioma === 'en' ? 'en' : 'es';
    if (!f.wa_codigo_hash || f.wa_codigo_hash === '-') continue;
    if ((await huellaCodigo(f.usuario_id, codigo)) !== f.wa_codigo_hash) continue;
    if (f.verificado) return { resultado: 'ya_verificado', idioma, usuarioId: f.usuario_id };
    if (!Number(f.vigente) || Number(f.wa_intentos ?? 0) >= WA_MAX_INTENTOS) break;
    if (await numeroConfirmadoEnOtraCuenta(db, f.usuario_id)) {
      await db
        .prepare("UPDATE codigos_telefono SET wa_codigo_hash = '-' WHERE usuario_id = ?")
        .bind(f.usuario_id)
        .run();
      return { resultado: 'otra_cuenta', idioma, usuarioId: f.usuario_id };
    }
    // La misma confirmación que /telefono/verificar. canal = 'whatsapp': la persona nos escribió por
    // WhatsApp desde ese número (vale como el consentimiento del canal, igual que el código por WhatsApp).
    const hecho = await db.batch([
      db
        .prepare(
          "UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = ? AND telefono_verificado_en IS NULL",
        )
        .bind(f.usuario_id),
      db
        .prepare(
          `UPDATE codigos_telefono SET wa_codigo_hash = '-', codigo_hash = '-', canal = 'whatsapp',
             referencia = NULL, sin_canal_en = NULL WHERE usuario_id = ?`,
        )
        .bind(f.usuario_id),
    ]);
    if (!hecho[0]?.meta.changes)
      return { resultado: 'ya_verificado', idioma, usuarioId: f.usuario_id };
    // C-SALDO-BIENVENIDA: el cliente nuevo recibe su bienvenida, igual que al confirmar con el código.
    if (f.rol === 'cliente') {
      const { alConfirmarCelular } = await import('./saldoRegalos');
      await alConfirmarCelular(env, db, f.usuario_id, f.wa_aparato ?? null);
    }
    return { resultado: 'verificado', idioma, usuarioId: f.usuario_id };
  }
  // El mismo mensaje dos veces (o el reenvío tras confirmar): ya está confirmado, se le dice que sí.
  const yaHecha = mias.find((f) => f.verificado && Number(f.reciente) === 1);
  if (yaHecha)
    return {
      resultado: 'ya_verificado',
      idioma: yaHecha.idioma === 'en' ? 'en' : 'es',
      usuarioId: yaHecha.usuario_id,
    };
  // No sirvió: cuenta el fallo del número y de los códigos de ese número.
  await db.batch([
    db.prepare('INSERT INTO verificar_whatsapp_fallos (numero_hash) VALUES (?)').bind(huellaNumero),
    db
      .prepare(
        'UPDATE codigos_telefono SET wa_intentos = COALESCE(wa_intentos, 0) + 1 WHERE wa_telefono = ?',
      )
      .bind(para),
  ]);
  const idioma = mias[0] ? (mias[0].idioma === 'en' ? 'en' : 'es') : null;
  return { resultado: 'no_valido', idioma };
}

/** Borra los fallos de más de dos días (lo llama el vigilante de los mensajes entrantes). */
export async function limpiarFallosVerificar(db: D1Database) {
  await db
    .prepare(
      `DELETE FROM verificar_whatsapp_fallos WHERE rowid IN (
         SELECT rowid FROM verificar_whatsapp_fallos WHERE creado_en < datetime('now', '-2 days') LIMIT 200)`,
    )
    .run();
}

/** Lo que contesta el bot. Nunca dice de quién es una cuenta. */
export const RESPUESTAS_VERIFICAR: Record<ResultadoVerificar, { es: string; en: string }> = {
  verificado: {
    es: '¡Listo, tu celular quedó verificado! Ya puedes volver a la app de Divoox.',
    en: 'Done, your phone number is verified! You can go back to the Divoox app.',
  },
  ya_verificado: {
    es: '¡Listo, tu celular quedó verificado! Ya puedes volver a la app de Divoox.',
    en: 'Done, your phone number is verified! You can go back to the Divoox app.',
  },
  otra_cuenta: {
    es: 'Este número ya está confirmado en otra cuenta de Divoox. Entra con esa cuenta o escribe a Soporte.',
    en: 'This number is already confirmed on another Divoox account. Sign in with that account or contact Support.',
  },
  no_valido: {
    es: 'No pudimos verificar tu celular con este mensaje. El código vence a los 30 minutos y tiene que salir del WhatsApp del mismo número que registraste. Abre Divoox, toca «Verificar por WhatsApp» otra vez y envía el mensaje sin cambiarlo.',
    en: 'We couldn’t verify your phone with this message. The code expires after 30 minutes and must be sent from the WhatsApp of the same number you signed up with. Open Divoox, tap “Verify with WhatsApp” again and send the message without changing it.',
  },
  tope: {
    es: 'Hiciste demasiados intentos hoy. Inténtalo mañana o escribe a Soporte.',
    en: 'Too many attempts today. Try again tomorrow or contact Support.',
  },
};
