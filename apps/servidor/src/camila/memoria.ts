import {
  VERSION_AVISO_IA,
  VERSION_AVISO_IA_FOTOS,
  VERSION_LINEA_IA,
  VERSION_PERMISO_IA_CHAT,
  VERSIONES_LINEA_IA_ANTERIORES,
} from '@tumbite/compartido';
import { correoCanonico, telefonoCanonico } from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import { paisConLugarSql } from '../cuentaPais';
import { TOPE_DIARIO_CENTAVOS, TOPE_MAXIMO_CENTAVOS } from './modelo';
import type { IdiomaCamila } from './identidad';
import { marcarSoloPersonas, soloPersonas } from './atencionPersonas';

/**
 * C-CAMILA-MEMORIA (17 nov 2026) — todos los países. UNA persona, UNA memoria, venga por donde venga.
 *
 * La persona se encuentra por (en este orden) su cuenta de Divoox, su correo verificado, su teléfono
 * verificado o, en el chat de la web sin cuenta, la ficha anónima del navegador. Cuando el chat
 * anónimo verifica su correo con el código, las dos fichas se UNEN (los mensajes pasan a la del
 * correo). El historial vive en la base; al modelo solo le llegan los últimos mensajes y un resumen.
 *
 * Presupuesto de filas por mensaje (C-CAMILA-PRESUPUESTO): leer la persona, sus últimos
 * HISTORIAL_AL_MODELO mensajes y lo aprobado; escribir el mensaje, la respuesta, la persona y el
 * gasto. La prueba lo mide.
 */
export const HISTORIAL_AL_MODELO = 12;
export const PRESUPUESTO_MENSAJE = { leidas: 400, escritas: 16 } as const;

export type Canal = 'web' | 'app' | 'correo' | 'sms' | 'whatsapp';
export type Persona = {
  id: string;
  usuario_id: string | null;
  correo: string | null;
  telefono: string | null;
  nombre: string;
  /** C-CAMILA-CHINO: 'zh' si escribe en chino (los textos fijos salen en inglés y se pasan al chino). */
  idioma: IdiomaCamila | 'zh';
  pais: string;
  zona_id: string | null;
  resumen: string;
  canal_ultimo: Canal;
  mensajes: number;
  humano_hasta: string | null;
  humano_id: string | null;
  aviso_ia_dado: number;
  /**
   * C-PERMISO-IA-CHAT: 1 = permiso con el texto de HOY; 0 = dijo que no; null = no hay permiso que
   * valga (no contestó, o contestó un texto anterior). C-CAMILA-SOPORTE-SIN-PERMISO: no condiciona el
   * soporte por WhatsApp, web ni correo; dentro de las apps manda `permiso_app`.
   */
  permiso_ia?: number | null;
  /**
   * C-CAMILA-IA-SIN-PREGUNTAR: el permiso que vale DENTRO de las apps: el explícito dado en la app o el
   * aviso de Driver. Un «sí» de la web no vale aquí. 1, 0 o null, como `permiso_ia`.
   */
  permiso_app?: number | null;
  /** Lo que contestó alguna vez, para no repetirle la pregunta a una app que trae el texto viejo. */
  permiso_ia_respondido?: number | null;
  /** El contacto que la persona DIJO en el chat para que le avisen (sin verificar). */
  contacto_correo: string | null;
  contacto_telefono: string | null;
};

/** Con qué versión queda guardado un «sí» o un «no» explícito, según dónde se contestó. */
export const versionExplicita = (version: string, origen: 'app' | 'web') =>
  `explicito-${version}/${origen}`;
const VERSIONES_APP = `'${versionExplicita(VERSION_PERMISO_IA_CHAT, 'app')}'`;
const VERSIONES_WEB = `${VERSIONES_APP}, '${versionExplicita(VERSION_PERMISO_IA_CHAT, 'web')}', 'explicito-${VERSION_PERMISO_IA_CHAT}', ${[VERSION_LINEA_IA, ...VERSIONES_LINEA_IA_ANTERIORES].map((v) => `'${v}/web'`).join(', ')}`;
/** Lo contestado con el aviso que solo habla de las fotos de los papeles: del chat no dice nada, ni sí ni no. */
const SOLO_FOTOS = `COALESCE(v.texto_version, '') LIKE '${VERSION_AVISO_IA_FOTOS}/%'`;
/** El permiso que vale hoy: un «no» vale siempre; un «sí», solo con el texto de hoy y de ese sitio. */
const permisoSql = (versiones: string, de = 'camila_personas') =>
  `CASE WHEN ${de}.permiso_ia = 0 THEN 0 ` +
  `WHEN ${de}.permiso_ia = 1 AND ${de}.permiso_ia_version IN (${versiones}) THEN 1 ` +
  `ELSE (SELECT CASE WHEN ${SOLO_FOTOS} THEN NULL WHEN v.acepto = 0 THEN 0 ` +
  `WHEN v.acepto = 1 AND v.texto_version LIKE '${VERSION_AVISO_IA}/%' THEN 1 END ` +
  `FROM verificacion_permiso_ia v WHERE v.conductor_id = ${de}.usuario_id) END`;
/** En SQL: ¿lo que la persona (alias de `camila_personas`) escribió DENTRO de una app tiene su permiso? */
export const conPermisoDeLaAppSql = (de: string) => `(${permisoSql(VERSIONES_APP, de)}) IS 1`;

const COLUMNAS =
  'id, usuario_id, correo, telefono, nombre, idioma, pais, zona_id, resumen, canal_ultimo, mensajes, humano_hasta, humano_id, aviso_ia_dado, contacto_correo, contacto_telefono, ' +
  // C-AVISO-IA-UNICO: el conductor contesta el aviso de IA una vez (fotos y chat). Si su persona del
  // chat todavía no tiene respuesta propia, vale la del aviso.
  // C-PERMISO-DEL-TEXTO-DE-HOY: un «no» vale siempre; un «sí», solo con el texto de hoy (el del chat,
  // la línea de la web o el aviso de Driver). Las versiones son constantes del código.
  // C-CAMILA-IA-SIN-PREGUNTAR: el de las apps va aparte (un «sí» de la web no vale dentro de ellas).
  `${permisoSql(VERSIONES_WEB)} AS permiso_ia, ${permisoSql(VERSIONES_APP)} AS permiso_app, ` +
  `COALESCE(permiso_ia, (SELECT v.acepto FROM verificacion_permiso_ia v WHERE v.conductor_id = camila_personas.usuario_id AND NOT ${SOLO_FOTOS})) AS permiso_ia_respondido`;

export async function personaPorId(db: D1Database, id: string) {
  return db
    .prepare(`SELECT ${COLUMNAS} FROM camila_personas WHERE id = ?`)
    .bind(id)
    .first<Persona>();
}

async function crear(db: D1Database, campos: Partial<Persona> & { visitante_hash?: string }) {
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO camila_personas (id, usuario_id, correo, telefono, visitante_hash, nombre, idioma, pais, zona_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      campos.usuario_id ?? null,
      campos.correo ?? null,
      campos.telefono ?? null,
      campos.visitante_hash ?? null,
      campos.nombre ?? '',
      campos.idioma ?? 'es',
      campos.pais ?? '',
      campos.zona_id ?? null,
    )
    .run();
  return (await personaPorId(db, id)) as Persona;
}

/** La ficha del chat de una cuenta, si ya tiene una. Solo lee. */
export async function fichaDeUsuario(db: D1Database, usuarioId: string) {
  return db
    .prepare(`SELECT ${COLUMNAS} FROM camila_personas WHERE usuario_id = ?`)
    .bind(usuarioId)
    .first<Persona>();
}

/** La persona de una cuenta de Divoox (y, si ya escribía por correo, se le une esa ficha). */
export async function personaDeUsuario(db: D1Database, usuarioId: string) {
  const ya = await fichaDeUsuario(db, usuarioId);
  if (ya) return ya;
  const u = await db
    .prepare(
      // C-REGISTRO-TODO-EL-PAIS: quien espera su ciudad (sin zona real) es del país donde vive.
      `SELECT u.nombre, u.correo, u.idioma, u.telefono_canonico, u.correo_confirmado_en,
              ${paisConLugarSql('z', 'r', 'u')} AS pais, z.id AS zona_id
         FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = COALESCE(r.zona_id, u.zona_id) WHERE u.id = ?`,
    )
    .bind(usuarioId)
    .first<{
      nombre: string;
      correo: string;
      idioma: string;
      telefono_canonico: string | null;
      correo_confirmado_en: string | null;
      pais: string | null;
      zona_id: string | null;
    }>();
  if (!u) throw new Error('Camila: la cuenta no existe.');
  const correo = correoCanonico(u.correo);
  // Ya escribía por correo (antes de entrar con su cuenta): esa ficha pasa a ser la de su cuenta.
  const porCorreo = await db
    .prepare(`SELECT ${COLUMNAS} FROM camila_personas WHERE correo = ? AND usuario_id IS NULL`)
    .bind(correo)
    .first<Persona>();
  if (porCorreo) {
    await db
      .prepare(
        "UPDATE camila_personas SET usuario_id = ?, nombre = ?, actualizado_en = datetime('now') WHERE id = ?",
      )
      .bind(usuarioId, u.nombre, porCorreo.id)
      .run();
    // Se vuelve a leer: con la cuenta puesta cambian sus permisos (el «no» del aviso de Driver).
    return (await personaPorId(db, porCorreo.id)) as Persona;
  }
  const tieneCorreo = await db
    .prepare('SELECT 1 FROM camila_personas WHERE correo = ?')
    .bind(correo)
    .first();
  return crear(db, {
    usuario_id: usuarioId,
    correo: tieneCorreo ? null : correo,
    nombre: u.nombre,
    idioma: u.idioma === 'en' ? 'en' : 'es',
    pais: u.pais ?? '',
    zona_id: u.zona_id,
  });
}

/**
 * La ficha de un correo escrito en un formulario sin sesión: nadie probó todavía que sea suyo. Sirve solo para
 * dejar la marca de «solo personas» y su caso: no une ese correo a ninguna cuenta. Si es el correo CONFIRMADO de
 * una cuenta, la ficha es la de esa cuenta (la marca solo restringe, no enseña nada).
 */
export async function fichaDeCorreoDicho(
  db: D1Database,
  correoCrudo: string,
  nombre: string,
  idioma: string,
) {
  const correo = correoCanonico(correoCrudo);
  const cuenta = await db
    .prepare(
      'SELECT id FROM usuarios WHERE correo_canonico = ? AND correo_confirmado_en IS NOT NULL LIMIT 1',
    )
    .bind(correo)
    .first<string>('id');
  if (cuenta) return personaDeUsuario(db, cuenta);
  const ya = await db
    .prepare(`SELECT ${COLUMNAS} FROM camila_personas WHERE correo = ?`)
    .bind(correo)
    .first<Persona>();
  if (ya && !(await soltarCorreoViejo(db, ya, correo))) return ya;
  return crear(db, {
    correo,
    nombre: nombre.slice(0, 80),
    idioma: idioma === 'en' ? 'en' : 'es',
  });
}

/**
 * La ficha guarda el correo con el que se unió. Si la cuenta ya cambió de correo, el viejo no abre nada de ella
 * (puede ser hoy de otra persona): se suelta, y quien escribe desde ahí empieza su propio hilo.
 */
async function soltarCorreoViejo(db: D1Database, ficha: Persona, correo: string) {
  if (!ficha.usuario_id) return false;
  const suyo = await db
    .prepare('SELECT correo FROM usuarios WHERE id = ?')
    .bind(ficha.usuario_id)
    .first<string>('correo');
  if (suyo && correoCanonico(suyo) === correo) return false;
  await db
    .prepare(
      "UPDATE camila_personas SET correo = NULL, actualizado_en = datetime('now') WHERE id = ?",
    )
    .bind(ficha.id)
    .run();
  return true;
}

/** La persona de un correo entrante (el correo que llega por el buzón ya viene de su dueño). */
export async function personaDeCorreo(db: D1Database, correoCrudo: string, nombre = '') {
  const correo = correoCanonico(correoCrudo);
  let ya = await db
    .prepare(`SELECT ${COLUMNAS} FROM camila_personas WHERE correo = ?`)
    .bind(correo)
    .first<Persona>();
  if (ya?.usuario_id) {
    if (!(await soltarCorreoViejo(db, ya, correo))) return ya;
    ya = null;
  }
  // Una cuenta de Divoox con ese correo: es esa persona.
  const u = await db
    .prepare('SELECT id FROM usuarios WHERE correo = ? OR correo_canonico = ? LIMIT 1')
    .bind(correoCrudo, correo)
    .first<{ id: string }>();
  if (ya && !u) return ya;
  if (u) {
    // Escribía antes de tener cuenta: la ficha pasa a ser la de su cuenta. Si la cuenta ya tenía otra,
    // sigue en su hilo de siempre, pero el «no» de la cuenta también vale para lo escrito en las apps.
    const p = await personaDeUsuario(db, u.id);
    if (ya && p.id !== ya.id) {
      // Si pidió que solo la atiendan personas, vale también en este hilo.
      if (soloPersonas(p) && !soloPersonas(ya)) await marcarSoloPersonas(db, ya);
      const hilo = soloPersonas(p) ? { ...ya, humano_hasta: p.humano_hasta } : ya;
      return Number(p.permiso_app ?? -1) === 0 ? { ...hilo, permiso_app: 0 } : hilo;
    }
    if (!p.correo) {
      await db
        .prepare('UPDATE camila_personas SET correo = ? WHERE id = ?')
        .bind(correo, p.id)
        .run();
      return { ...p, correo };
    }
    return p;
  }
  return crear(db, { correo, nombre: nombre.slice(0, 80) });
}

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO (26 dic 2026) — todos los países. De quién es HOY un número: la cuenta
 * activa que lo tiene CONFIRMADO (`telefono_verificado_en`). Un celular sin confirmar no es de nadie:
 * cualquiera pudo escribirlo en su cuenta. Con dos cuentas confirmadas (la misma persona con dos papeles)
 * gana la confirmación MÁS RECIENTE; con la misma fecha exacta no se adivina: ninguna.
 *
 * C-WHATSAPP-CUENTA (30 nov 2026): el celular canónico de la cuenta se guarda SOLO con dígitos
 * («584121234567») y el número de Meta llega con «+». Se busca de las dos formas.
 */
async function cuentaDelCelular(db: D1Database, telefono: string): Promise<string | null> {
  const canonico = telefonoCanonico(telefono) ?? telefono.replace(/\D/g, '');
  const { results } = await db
    .prepare(
      "SELECT id, telefono_verificado_en AS en FROM usuarios WHERE telefono_canonico IN (?1, ?2) AND telefono_verificado_en IS NOT NULL AND activo = 1 AND rol <> 'admin' ORDER BY telefono_verificado_en DESC LIMIT 2",
    )
    .bind(canonico, telefono)
    .all<{ id: string; en: string }>();
  const [reciente, otra] = results;
  return !reciente || reciente.en === otra?.en ? null : reciente.id;
}

/**
 * La OTRA cuenta que confirmó el mismo celular (la misma persona con dos papeles). Solo se llega a ella
 * pidiéndola, y lo suyo lo escribe el código. Con más de dos no se adivina: ninguna.
 */
export async function otraCuentaDelCelular(db: D1Database, usuarioId: string) {
  const { results } = await db
    .prepare(
      `SELECT o.id, o.rol FROM usuarios u JOIN usuarios o
           ON o.telefono_canonico IN (u.telefono_canonico, '+' || u.telefono_canonico) AND o.id <> u.id
        WHERE u.id = ? AND u.telefono_verificado_en IS NOT NULL AND o.telefono_verificado_en IS NOT NULL
          AND o.activo = 1 AND o.rol <> 'admin' LIMIT 2`,
    )
    .bind(usuarioId)
    .all<{ id: string; rol: string }>();
  return results.length === 1 ? (results[0] ?? null) : null;
}

/**
 * ¿El WhatsApp de esta ficha sigue siendo de su cuenta? Para quien contesta más tarde (la pasada del reloj):
 * entre el mensaje y la respuesta el celular pudo cambiar de dueño. Una ficha sin cuenta no tiene qué cuidar.
 */
export async function sigueSiendoSuCelular(db: D1Database, p: Persona): Promise<boolean> {
  if (!p.usuario_id) return true;
  const numero =
    p.telefono ??
    (await db
      .prepare('SELECT telefono_canonico FROM usuarios WHERE id = ?')
      .bind(p.usuario_id)
      .first<string>('telefono_canonico'));
  return Boolean(numero) && (await cuentaDelCelular(db, numero ?? '')) === p.usuario_id;
}

/**
 * La persona de un teléfono (WhatsApp y SMS), comprobada en CADA mensaje: si el número es el celular
 * confirmado de una cuenta, la ficha de esa cuenta; si no, una ficha SIN cuenta (solo el número). Un
 * enlace viejo no vale: si la ficha del número es de una cuenta que ya no lo tiene confirmado, el número
 * sale de esa ficha, y lo que escriba quien lo tiene ahora va a un hilo aparte.
 */
export async function personaDeTelefono(db: D1Database, telefono: string) {
  const [ya, dueno] = await Promise.all([
    db
      .prepare(`SELECT ${COLUMNAS} FROM camila_personas WHERE telefono = ?`)
      .bind(telefono)
      .first<Persona>(),
    cuentaDelCelular(db, telefono),
  ]);
  if (ya && ya.usuario_id === dueno) return ya;
  const soltar = (id: string) =>
    db
      .prepare(
        "UPDATE camila_personas SET telefono = NULL, actualizado_en = datetime('now') WHERE id = ?",
      )
      .bind(id)
      .run();
  if (ya?.usuario_id) await soltar(ya.id);
  if (!dueno) return crear(db, { telefono });
  // La ficha sin cuenta que ya escribía por WhatsApp pasa a ser la de su cuenta (si no tenía una).
  if (ya && !ya.usuario_id && !(await fichaDeUsuario(db, dueno))) {
    await db
      .prepare(
        "UPDATE camila_personas SET usuario_id = ?, actualizado_en = datetime('now') WHERE id = ?",
      )
      .bind(dueno, ya.id)
      .run();
    // Se vuelve a leer: con la cuenta puesta cambian sus permisos de las apps.
    return (await personaPorId(db, ya.id)) as Persona;
  }
  let p = await personaDeUsuario(db, dueno);
  // Desde este número ya pidió que solo la atiendan personas: vale también para su cuenta.
  if (ya && !ya.usuario_id && soloPersonas(ya) && !soloPersonas(p)) {
    await marcarSoloPersonas(db, p);
    p = { ...p, humano_hasta: ya.humano_hasta };
  }
  // Cambió de celular: su ficha guardaba el número viejo, y la respuesta saldría a ese.
  if (p.telefono && p.telefono !== telefono) {
    await soltar(p.id);
    return { ...p, telefono: null };
  }
  return p;
}

/** La ficha anónima del chat de la web (sin cuenta), por la huella de su navegador. */
export async function personaDeVisitante(
  db: D1Database,
  visitanteHash: string,
  idioma: IdiomaCamila,
) {
  const ya = await db
    .prepare(`SELECT ${COLUMNAS} FROM camila_personas WHERE visitante_hash = ?`)
    .bind(visitanteHash)
    .first<Persona>();
  if (ya) return ya;
  return crear(db, { visitante_hash: visitanteHash, idioma });
}

/**
 * El chat anónimo verificó su correo: se une a la persona de ese correo (si existía), con todos sus
 * mensajes. Devuelve la persona que queda.
 */
export async function unirConCorreo(db: D1Database, anonima: Persona, correoCrudo: string) {
  const destino = await personaDeCorreo(db, correoCrudo);
  if (destino.id === anonima.id) return destino;
  const anon = await db
    .prepare('SELECT visitante_hash, mensajes FROM camila_personas WHERE id = ?')
    .bind(anonima.id)
    .first<{ visitante_hash: string | null; mensajes: number }>();
  await db.batch([
    db
      .prepare('UPDATE camila_mensajes SET persona_id = ? WHERE persona_id = ?')
      .bind(destino.id, anonima.id),
    db
      .prepare('UPDATE camila_casos SET persona_id = ? WHERE persona_id = ?')
      .bind(destino.id, anonima.id),
    db
      .prepare('UPDATE camila_sin_respuesta SET persona_id = ? WHERE persona_id = ?')
      .bind(destino.id, anonima.id),
    // C-CAMILA-FALLOS: sus reportes de fallo (y sus capturas) pasan con ella; si las dos fichas tenían
    // uno abierto, el de la ficha anónima se cancela (como mucho uno abierto por persona).
    db
      .prepare(
        `UPDATE camila_reportes_fallo SET estado = 'cancelado' WHERE persona_id = ?2 AND estado IN ('preguntando', 'captura')
           AND EXISTS (SELECT 1 FROM camila_reportes_fallo x WHERE x.persona_id = ?1 AND x.estado IN ('preguntando', 'captura'))`,
      )
      .bind(destino.id, anonima.id),
    db
      .prepare('UPDATE camila_reportes_fallo SET persona_id = ? WHERE persona_id = ?')
      .bind(destino.id, anonima.id),
    db
      .prepare('UPDATE camila_adjuntos SET persona_id = ? WHERE persona_id = ?')
      .bind(destino.id, anonima.id),
    db
      .prepare('UPDATE camila_correos SET persona_id = ? WHERE persona_id = ?')
      .bind(destino.id, anonima.id),
    // C-CAMILA-IA-SIN-PREGUNTAR: su «no» de visitante va con ella: vale en el chat de las apps
    // (perderlo mandaría al modelo lo que escriba o escribió ahí).
    db
      .prepare(
        `UPDATE camila_personas SET permiso_ia = 0, permiso_ia_en = datetime('now')
          WHERE id = ?1 AND EXISTS (SELECT 1 FROM camila_personas a WHERE a.id = ?2 AND a.permiso_ia = 0)`,
      )
      .bind(destino.id, anonima.id),
    // Si en el chat ya pidió que solo la atiendan personas, eso también va con ella.
    db
      .prepare(
        `UPDATE camila_personas SET humano_hasta = (SELECT a.humano_hasta FROM camila_personas a WHERE a.id = ?2)
          WHERE id = ?1 AND EXISTS (SELECT 1 FROM camila_personas a WHERE a.id = ?2 AND a.humano_hasta >= '9999')`,
      )
      .bind(destino.id, anonima.id),
    db.prepare('DELETE FROM camila_personas WHERE id = ?').bind(anonima.id),
    // El navegador queda unido a la persona del correo: la próxima vez entra directo a su hilo.
    db
      .prepare(
        "UPDATE camila_personas SET visitante_hash = ?, mensajes = mensajes + ?, actualizado_en = datetime('now') WHERE id = ?",
      )
      .bind(anon?.visitante_hash ?? null, Number(anon?.mensajes ?? 0), destino.id),
  ]);
  return (await personaPorId(db, destino.id)) as Persona;
}

/** ¿Dijo «no» al chat dentro de la app? Es de su cuenta: sin cuenta no hay nada que quitar. */
export const dijoNoEnLaApp = (p: Persona) =>
  Boolean(p.usuario_id) && Number(p.permiso_app ?? -1) === 0;

/**
 * C-CAMILA-ANDROID-SIN-PERMISO: el equipo quita ese «no» cuando la persona lo pide. Queda como quien no ha
 * contestado: NO es un «sí». En Android vale la línea para lo que envíe desde ahora; en el iPhone hace falta su
 * permiso; lo escrito antes no se abre. Lo de las fotos de sus papeles no cambia: un «no» viejo, que valía para
 * las dos cosas, queda solo para las fotos. Quién y cuándo, en `auditoria_admin`, en el mismo paso.
 */
export async function quitarNoDeLaApp(db: D1Database, p: Persona, porQuien: string) {
  await db.batch([
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         SELECT ?1, 'camila_quitar_no_app', ?2, json_object('chat', c.permiso_ia, 'chat_version', c.permiso_ia_version,
           'aviso', v.acepto, 'aviso_version', v.texto_version), json_object('chat', NULL)
           FROM camila_personas c LEFT JOIN verificacion_permiso_ia v ON v.conductor_id = c.usuario_id WHERE c.id = ?2`,
      )
      .bind(porQuien, p.id),
    db
      .prepare(
        "UPDATE camila_personas SET permiso_ia = NULL, permiso_ia_version = NULL, permiso_ia_en = datetime('now') WHERE id = ? AND permiso_ia = 0",
      )
      .bind(p.id),
    db
      .prepare(
        `UPDATE verificacion_permiso_ia AS v SET texto_version = '${VERSION_AVISO_IA_FOTOS}/equipo/chat'
          WHERE v.conductor_id = ? AND v.acepto = 0 AND NOT ${SOLO_FOTOS}`,
      )
      .bind(p.usuario_id),
  ]);
}

export type MensajeHilo = {
  id: string;
  canal: Canal;
  autor: 'persona' | 'camila' | 'equipo';
  texto: string;
  creado_en: string;
  herramienta?: string | null;
};

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO (26 dic 2026, orden de Richard) — todos los países: de qué canales puede salir
 * al proveedor de IA lo que está en el hilo de esta persona. WhatsApp, correo, mensajes de texto y el chat
 * de la web, siempre y para todos: el soporte no depende de ningún permiso. Lo escrito DENTRO de una
 * app, solo con el permiso de la app (lo que piden las tiendas). El hilo es uno solo: sin esto, contestar
 * por WhatsApp mandaría al proveedor lo que la persona escribió dentro de la app sin dar su permiso.
 * C-CAMILA-ANDROID-SIN-PERMISO: a quien no ha contestado nada (ni sí ni no) le sale además lo que envió desde
 * Android con la línea a la vista, mensaje por mensaje (`APP_CON_LINEA`): ni lo de antes ni lo del iPhone.
 */
export function canalesParaElModelo(p: Persona): CanalPermitido[] {
  // Pidió que no se usen sus datos con IA: nada suyo sale, de ningún canal.
  if (soloPersonas(p)) return [];
  const canales: CanalPermitido[] = ['whatsapp', 'correo', 'sms', 'web'];
  if (Number(p.permiso_app ?? -1) === 1) canales.push('app');
  else if (p.permiso_app == null) canales.push(APP_CON_LINEA);
  return canales;
}

/** No es un canal: dice que de la app sale solo lo que se envió con la línea a la vista. */
export const APP_CON_LINEA = 'app_linea';
export type CanalPermitido = Canal | typeof APP_CON_LINEA;
/** En SQL: ¿este mensaje de la persona salió de la app con la línea a la vista? Lleva su marca (`herramienta`). */
const conLineaSql = (m: string) => `COALESCE(${m}.herramienta, '') LIKE 'linea-%'`;
/**
 * En SQL, para un mensaje `m` de la app de quien no dio su permiso. De la persona, el que lleva la marca. De
 * Camila, la respuesta a uno de esos. Del equipo, solo si en la app no hay nada sin marca: su respuesta pudo
 * citar lo que escribió antes.
 */
const loDeLaLineaSql = (m: string) => `CASE ${m}.autor WHEN 'persona' THEN ${conLineaSql(m)}
    WHEN 'camila' THEN COALESCE((SELECT ${conLineaSql('la')} FROM camila_mensajes la WHERE la.persona_id = ${m}.persona_id
      AND la.autor = 'persona' AND (la.creado_en, la.rowid) < (${m}.creado_en, ${m}.rowid)
      ORDER BY la.creado_en DESC, la.rowid DESC LIMIT 1), 0)
    ELSE NOT EXISTS (SELECT 1 FROM camila_mensajes la WHERE la.persona_id = ${m}.persona_id AND la.canal = 'app'
      AND la.autor = 'persona' AND NOT ${conLineaSql('la')}) END`;
/** En SQL: ¿el mensaje `m` está entre los permitidos (`lista`: el SELECT de la lista de `canalesParaElModelo`)? */
export const permitidoSql = (m: string, lista: string) =>
  `(${m}.canal IN ${lista} OR (${m}.canal = 'app' AND '${APP_CON_LINEA}' IN ${lista} AND ${loDeLaLineaSql(m)}))`;
/** Lo mismo cuando se mira a muchas personas a la vez: `p`, su ficha. Un «no» suyo manda sobre la marca. */
export const enviadoConLineaSql = (m: string, p: string) =>
  `(${m}.canal = 'app' AND (${permisoSql(VERSIONES_APP, p)}) IS NULL AND ${loDeLaLineaSql(m)})`;
/** Y para un mensaje ya leído (`herramienta`: su marca). */
export const mensajePermitido = (
  canales: readonly CanalPermitido[],
  m: { canal: string; herramienta?: string | null },
) =>
  canales.some((c) => c === m.canal) ||
  (m.canal === 'app' &&
    canales.includes(APP_CON_LINEA) &&
    Boolean(m.herramienta?.startsWith('linea-')));

/**
 * La marca de una respuesta de Camila que puede repetir lo que la persona escribió en otro canal (el
 * cierre de un reporte empezado en la app y terminado por correo). Sin permiso en las apps, esa respuesta
 * tampoco va al proveedor.
 */
export const CITA_OTRO_CANAL = 'cita_otro_canal';
/** También el formulario: «Quedó guardado: …» puede repetir lo que llenó en la app y terminó por WhatsApp. */
export const CITAS = `'${CITA_OTRO_CANAL}', 'formulario', 'ficha_lista', 'documentos_listos'`;
/**
 * C-CAMILA-SOPORTE-SIN-PERMISO: la marca de una respuesta que escribió el código con un dato de la cuenta
 * que NO va al proveedor (dónde va su viaje, su documento pedido de nuevo, por qué está en pausa).
 */
export const DATO_POR_CODIGO = 'dato_por_codigo';
/** Cómo ve el modelo esa respuesta en el hilo. */
export const RESPUESTA_OMITIDA = '[respuesta omitida]';
/** Lo que un análisis del hilo no puede mandar al proveedor. */
export const REPITEN_OTRO_CANAL = `${CITAS}, '${DATO_POR_CODIGO}'`;

/** Los últimos mensajes del hilo, listos para el modelo (el dato que escribió el código va omitido). */
export async function ultimosMensajes(
  db: D1Database,
  personaId: string,
  n = HISTORIAL_AL_MODELO,
  canales?: CanalPermitido[],
) {
  const sinCitas = canales && !canales.includes('app');
  const { results } = await db
    .prepare(
      `SELECT id, canal, autor, texto, creado_en, herramienta FROM camila_mensajes m
        WHERE persona_id = ?1 ${canales ? `AND ${permitidoSql('m', '(SELECT value FROM json_each(?3))')}` : ''}
          ${sinCitas ? `AND COALESCE(herramienta, '') NOT IN (${CITAS})` : ''}
        ORDER BY creado_en DESC, rowid DESC LIMIT ?2`,
    )
    .bind(personaId, n, ...(canales ? [JSON.stringify(canales)] : []))
    .all<MensajeHilo>();
  return results
    .reverse()
    .map((m) => (m.herramienta === DATO_POR_CODIGO ? { ...m, texto: RESPUESTA_OMITIDA } : m));
}

/**
 * ¿El hilo tiene mensajes de la persona en un canal que no puede salir al proveedor? Con `reporteId`, solo
 * los de ese reporte de fallo (desde el mensaje que lo abrió, que se guarda un instante antes).
 */
export async function escribioEnOtroCanal(
  db: D1Database,
  personaId: string,
  canales: CanalPermitido[],
  reporteId: string | null = null,
) {
  const r = await db
    .prepare(
      `SELECT 1 FROM camila_mensajes m WHERE persona_id = ?1 AND autor = 'persona'
          AND NOT ${permitidoSql('m', '(SELECT value FROM json_each(?2))')}
          AND (?3 IS NULL OR creado_en >=
            (SELECT datetime(creado_en, '-1 minutes') FROM camila_reportes_fallo WHERE id = ?3))
        LIMIT 1`,
    )
    .bind(personaId, JSON.stringify(canales), reporteId)
    .first();
  return Boolean(r);
}

export function sentenciaMensaje(
  db: D1Database,
  m: {
    personaId: string;
    canal: Canal;
    autor: MensajeHilo['autor'];
    texto: string;
    autorId?: string | null;
    herramienta?: string | null;
    /** El id del mensaje, si quien lo guarda lo necesita (para unirle su imagen adjunta). */
    id?: string;
  },
) {
  return db
    .prepare(
      'INSERT INTO camila_mensajes (id, persona_id, canal, autor, autor_id, texto, herramienta) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(
      m.id ?? nuevoId(),
      m.personaId,
      m.canal,
      m.autor,
      m.autorId ?? null,
      m.texto.slice(0, 4000),
      m.herramienta ?? null,
    );
}

// ------------------------------------------------------------------ ajustes

export type AjustesCamila = {
  /** Encendida o apagada del todo la IA (sin IA sigue contestando con Docs y lo aprobado). */
  ia: boolean;
  /** Tope diario de gasto de IA, en centavos de dólar (máximo TOPE_MAXIMO_CENTAVOS). */
  topeDiarioCentavos: number;
  /** Cuántos regalos de arranque puede dar Camila al día como mucho (además del presupuesto). */
  regalosPorDia: number;
  /**
   * C-FIRMA-EQUIPO (Richard, 26 nov 2026): el nombre de atención con el que firma lo que escribe una
   * PERSONA del equipo desde el panel («Samira, de Soporte Divoox»). Lo de la IA sigue firmado por
   * Camila. Vacío: firma solo «Soporte Divoox».
   */
  nombreFirmaEquipo: string;
  /**
   * C-CAMILA-REPORTA-CON-CASO (26 dic 2026): si una respuesta promete reportar o pasar algo al equipo,
   * se abre su caso y se da el número. Apagado, todo queda como antes de ese día.
   */
  reportaConCaso: boolean;
};

/** El nombre de firma, limpio: letras, espacios y apóstrofos, hasta 40. Lo demás no vale. */
export const NOMBRE_FIRMA_MAXIMO = 40;
export function limpiarNombreFirma(v: unknown): string {
  const s = String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NOMBRE_FIRMA_MAXIMO);
  return /^[\p{L}][\p{L} .'’-]*$/u.test(s) ? s : '';
}

/**
 * C-CAMILA-SIN-AVISO (18 nov 2026, regla de Richard para todo Divoox): Camila NUNCA dice por su cuenta
 * que es una asistente virtual, en ningún país y en ningún canal. No hay aviso de primer mensaje ni
 * interruptor para encenderlo. Si se lo preguntan, dice la verdad (identidad.ts, VERDAD).
 */
export const AJUSTES_CAMILA_INICIALES: AjustesCamila = {
  ia: true,
  topeDiarioCentavos: TOPE_DIARIO_CENTAVOS,
  regalosPorDia: 20,
  nombreFirmaEquipo: 'Samira',
  reportaConCaso: true,
};

export const REGALOS_POR_DIA_MAXIMO = 50;

export async function leerAjustes(db: D1Database): Promise<AjustesCamila> {
  const f = await db
    .prepare("SELECT valor FROM config WHERE clave = 'camila'")
    .first<{ valor: string }>()
    .catch(() => null);
  if (!f) return AJUSTES_CAMILA_INICIALES;
  try {
    const v = JSON.parse(f.valor) as Partial<AjustesCamila>;
    return {
      ia: v.ia !== false,
      topeDiarioCentavos: Math.min(
        Math.max(0, Number(v.topeDiarioCentavos ?? TOPE_DIARIO_CENTAVOS)),
        TOPE_MAXIMO_CENTAVOS,
      ),
      regalosPorDia: Math.min(Math.max(0, Number(v.regalosPorDia ?? 20)), REGALOS_POR_DIA_MAXIMO),
      nombreFirmaEquipo:
        v.nombreFirmaEquipo === undefined
          ? AJUSTES_CAMILA_INICIALES.nombreFirmaEquipo
          : limpiarNombreFirma(v.nombreFirmaEquipo),
      reportaConCaso: v.reportaConCaso !== false,
    };
  } catch (e) {
    console.error('camila: ajustes ilegibles, van los de fábrica', e);
    return AJUSTES_CAMILA_INICIALES;
  }
}

export async function guardarAjustes(db: D1Database, a: AjustesCamila) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES ('camila', ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
    )
    .bind(
      JSON.stringify({
        ia: a.ia,
        topeDiarioCentavos: a.topeDiarioCentavos,
        regalosPorDia: a.regalosPorDia,
        nombreFirmaEquipo: limpiarNombreFirma(a.nombreFirmaEquipo),
        reportaConCaso: a.reportaConCaso !== false,
      }),
    )
    .run();
}

/** ¿Hay una persona del equipo atendiendo este hilo ahora? Camila no le pisa la conversación. */
export const humanoActivo = (p: Persona, ahora = new Date()) =>
  Boolean(p.humano_hasta && new Date(`${p.humano_hasta.replace(' ', 'T')}Z`) > ahora);

/**
 * C-CAMILA-BORRADO: al borrar una cuenta se borra TODO lo de Camila de esa persona (por su cuenta y
 * por su correo): mensajes, casos, preguntas anotadas, códigos, el aviso a su líder y su ficha con
 * nombre, correo y resumen. Van dentro del lote de `borrarCuenta`.
 */
export function sentenciasBorrarDeCamila(
  db: D1Database,
  usuarioId: string,
  correo: string,
  telefono: string | null = null,
) {
  const canonico = correoCanonico(correo);
  // También la ficha que solo tenga su teléfono (SMS y WhatsApp, cuando se enciendan).
  const tel = telefono ?? '-';
  const mias =
    'SELECT id FROM camila_personas WHERE usuario_id = ?1 OR correo = ?2 OR correo = ?3 OR telefono = ?4';
  const de = (tabla: string, columna = 'persona_id') =>
    db
      .prepare(`DELETE FROM ${tabla} WHERE ${columna} IN (${mias})`)
      .bind(usuarioId, correo, canonico, tel);
  return [
    // Elimina las referencias privadas también en bases que no ejecuten la cascada.
    db
      .prepare(
        `DELETE FROM soporte_medios_wa WHERE mensaje_id IN (SELECT id FROM camila_mensajes WHERE persona_id IN (${mias}))`,
      )
      .bind(usuarioId, correo, canonico, tel),
    de('camila_mensajes'),
    // C-CAMILA-CIERRE-ROBOT: la marca de aviso y cierre de sus casos (antes que los casos).
    db
      .prepare(
        `DELETE FROM camila_casos_cierre WHERE caso_id IN (SELECT id FROM camila_casos WHERE persona_id IN (${mias}))`,
      )
      .bind(usuarioId, correo, canonico, tel),
    // C-CAMILA-RETOMA: la marca de la pasada del reloj sobre sus casos (antes que los casos).
    db
      .prepare(
        `DELETE FROM camila_casos_retomados WHERE caso_id IN (SELECT id FROM camila_casos WHERE persona_id IN (${mias}))`,
      )
      .bind(usuarioId, correo, canonico, tel),
    de('camila_casos'),
    de('camila_sin_respuesta'),
    // C-CAMILA-FALLOS: sus reportes de fallo (las capturas se borran del almacén aparte).
    de('camila_reportes_fallo'),
    de('camila_adjuntos'),
    // C-CAMILA-CORREO-HILO: las cabeceras de sus correos (con su dirección y sus asuntos).
    de('camila_correos'),
    de('camila_codigos'),
    // C-CAMILA-FORMULARIO: el formulario que tenía a medias.
    de('camila_formularios'),
    db
      .prepare('DELETE FROM camila_codigos WHERE correo = ?1 OR correo = ?2')
      .bind(correo, canonico),
    db
      .prepare('DELETE FROM camila_codigos_dia WHERE correo = ?1 OR correo = ?2')
      .bind(correo, canonico),
    db.prepare('DELETE FROM camila_avisos_lider WHERE conductor_id = ?').bind(usuarioId),
    de('camila_personas', 'id'),
  ];
}

/** El país de la petición (cabecera de Cloudflare), si la ficha todavía no tiene país. */
export async function anotarPais(db: D1Database, p: Persona, pais: string | undefined) {
  const codigo = (pais ?? '').toUpperCase();
  if (p.pais || !/^[A-Z]{2}$/.test(codigo) || codigo === 'XX' || codigo === 'T1') return p;
  await db
    .prepare("UPDATE camila_personas SET pais = ? WHERE id = ? AND pais = ''")
    .bind(codigo, p.id)
    .run();
  return { ...p, pais: codigo };
}

/** Las capturas de pantalla de los reportes de fallo de una persona, para borrarlas del almacén. */
export async function capturasDeCamila(
  db: D1Database,
  usuarioId: string,
  correo: string,
  telefono: string | null,
) {
  const { results } = await db
    .prepare(
      `SELECT captura_clave FROM camila_reportes_fallo WHERE captura_clave IS NOT NULL AND persona_id IN (
         SELECT id FROM camila_personas WHERE usuario_id = ?1 OR correo = ?2 OR correo = ?3 OR telefono = ?4)
       UNION SELECT clave FROM camila_adjuntos WHERE persona_id IN (
         SELECT id FROM camila_personas WHERE usuario_id = ?1 OR correo = ?2 OR correo = ?3 OR telefono = ?4)`,
    )
    .bind(usuarioId, correo, correoCanonico(correo), telefono ?? '-')
    .all<{ captura_clave: string }>();
  return results.map((r) => r.captura_clave);
}
