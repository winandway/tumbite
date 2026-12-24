import { VERSION_AVISO_IA, VERSION_LINEA_IA, VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { correoCanonico, telefonoCanonico } from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import { paisConLugarSql } from '../cuentaPais';
import { TOPE_DIARIO_CENTAVOS, TOPE_MAXIMO_CENTAVOS } from './modelo';
import type { IdiomaCamila } from './identidad';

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
   * valga (no contestó, o contestó un texto anterior).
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
const VERSIONES_WEB = `${VERSIONES_APP}, '${versionExplicita(VERSION_PERMISO_IA_CHAT, 'web')}', 'explicito-${VERSION_PERMISO_IA_CHAT}', '${VERSION_LINEA_IA}/web'`;
/** El permiso que vale hoy: un «no» vale siempre; un «sí», solo con el texto de hoy y de ese sitio. */
const permisoSql = (versiones: string) =>
  'CASE WHEN permiso_ia = 0 THEN 0 ' +
  `WHEN permiso_ia = 1 AND permiso_ia_version IN (${versiones}) THEN 1 ` +
  'ELSE (SELECT CASE WHEN v.acepto = 0 THEN 0 ' +
  `WHEN v.acepto = 1 AND v.texto_version LIKE '${VERSION_AVISO_IA}/%' THEN 1 END ` +
  'FROM verificacion_permiso_ia v WHERE v.conductor_id = camila_personas.usuario_id) END';

const COLUMNAS =
  'id, usuario_id, correo, telefono, nombre, idioma, pais, zona_id, resumen, canal_ultimo, mensajes, humano_hasta, humano_id, aviso_ia_dado, contacto_correo, contacto_telefono, ' +
  // C-AVISO-IA-UNICO: el conductor contesta el aviso de IA una vez (fotos y chat). Si su persona del
  // chat todavía no tiene respuesta propia, vale la del aviso.
  // C-PERMISO-DEL-TEXTO-DE-HOY: un «no» vale siempre; un «sí», solo con el texto de hoy (el del chat,
  // la línea de la web o el aviso de Driver). Las versiones son constantes del código.
  // C-CAMILA-IA-SIN-PREGUNTAR: el de las apps va aparte (un «sí» de la web no vale dentro de ellas).
  `${permisoSql(VERSIONES_WEB)} AS permiso_ia, ${permisoSql(VERSIONES_APP)} AS permiso_app, ` +
  'COALESCE(permiso_ia, (SELECT v.acepto FROM verificacion_permiso_ia v WHERE v.conductor_id = camila_personas.usuario_id)) AS permiso_ia_respondido';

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

/** La persona de un correo entrante (el correo que llega por el buzón ya viene de su dueño). */
export async function personaDeCorreo(db: D1Database, correoCrudo: string, nombre = '') {
  const correo = correoCanonico(correoCrudo);
  const ya = await db
    .prepare(`SELECT ${COLUMNAS} FROM camila_personas WHERE correo = ?`)
    .bind(correo)
    .first<Persona>();
  if (ya?.usuario_id) return ya;
  // Una cuenta de Divoox con ese correo: es esa persona.
  const u = await db
    .prepare('SELECT id FROM usuarios WHERE correo = ? OR correo_canonico = ? LIMIT 1')
    .bind(correoCrudo, correo)
    .first<{ id: string }>();
  if (ya && !u) return ya;
  if (u) {
    // Escribía antes de tener cuenta: la ficha pasa a ser la de su cuenta. Si la cuenta ya tenía otra,
    // sigue en su hilo de siempre, pero el «no» de la cuenta también vale aquí.
    const p = await personaDeUsuario(db, u.id);
    if (ya && p.id !== ya.id) return dijoQueNo(p) ? { ...ya, permiso_ia: 0, permiso_app: 0 } : ya;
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
 * La persona de un teléfono (SMS y WhatsApp). Primero la ficha que ya tiene ese número; si no, la cuenta
 * con ese celular canónico (C-WHATSAPP-ENTRANTE: conductor primero, después cualquier cuenta activa); si
 * no hay ninguna, una ficha nueva SIN cuenta (solo el número).
 */
export async function personaDeTelefono(db: D1Database, telefono: string) {
  const ya = await db
    .prepare(`SELECT ${COLUMNAS} FROM camila_personas WHERE telefono = ?`)
    .bind(telefono)
    .first<Persona>();
  if (ya?.usuario_id) return ya;
  // C-WHATSAPP-CUENTA (30 nov 2026): el celular canónico de la cuenta se guarda SOLO con dígitos
  // («584121234567») y el número de Meta llega con «+». Se busca de las dos formas; antes nunca se
  // encontraba la cuenta y todo el que escribía por WhatsApp quedaba como visitante.
  const canonico = telefonoCanonico(telefono) ?? telefono.replace(/\D/g, '');
  const u = await db
    .prepare(
      "SELECT id FROM usuarios WHERE telefono_canonico IN (?1, ?2) AND activo = 1 AND rol <> 'admin' ORDER BY rol = 'repartidor' DESC, creado_en DESC LIMIT 1",
    )
    .bind(canonico, telefono)
    .first<{ id: string }>();
  if (u) {
    // La ficha sin cuenta que ya escribía por WhatsApp pasa a ser la de su cuenta (si no tenía una).
    if (ya) {
      const deCuenta = await db
        .prepare('SELECT 1 FROM camila_personas WHERE usuario_id = ?')
        .bind(u.id)
        .first();
      if (!deCuenta) {
        await db
          .prepare(
            "UPDATE camila_personas SET usuario_id = ?, actualizado_en = datetime('now') WHERE id = ?",
          )
          .bind(u.id, ya.id)
          .run();
        // Se vuelve a leer: con la cuenta puesta cambian sus permisos (el «no» del aviso de Driver).
        return (await personaPorId(db, ya.id)) as Persona;
      }
    }
    return personaDeUsuario(db, u.id);
  }
  if (ya) return ya;
  return crear(db, { telefono });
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
    // C-CAMILA-IA-SIN-PREGUNTAR: su «no» de visitante va con ella: vale en el chat de la web y de las
    // apps (perderlo mandaría al modelo lo que escriba o escribió ahí).
    db
      .prepare(
        `UPDATE camila_personas SET permiso_ia = 0, permiso_ia_en = datetime('now')
          WHERE id = ?1 AND EXISTS (SELECT 1 FROM camila_personas a WHERE a.id = ?2 AND a.permiso_ia = 0)`,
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

export type MensajeHilo = {
  id: string;
  canal: Canal;
  autor: 'persona' | 'camila' | 'equipo';
  texto: string;
  creado_en: string;
  herramienta?: string | null;
};

/**
 * ¿Tiene un «no» guardado (el del chat de la web o de la app, o el del aviso de Driver)? Por WhatsApp,
 * por correo y en la web del navegador se le contesta, pero al proveedor le va solo lo que escribe ahora.
 */
export const dijoQueNo = (p: Persona) =>
  Number(p.permiso_ia ?? -1) === 0 || Number(p.permiso_app ?? -1) === 0;

/**
 * ¿Hay que callar los datos de su cuenta al proveedor por WhatsApp, correo y la web? Sí, si tiene cuenta y no hay
 * un permiso VIGENTE dado en la app (nunca contestó, venció, o el «sí» fue solo en la web).
 */
export const sinPermisoDeDatos = (p: Persona) =>
  Boolean(p.usuario_id) && Number(p.permiso_app ?? -1) !== 1;
/** Los canales que no pasan por una pantalla nuestra. */
export const CANALES_DE_FUERA: Canal[] = ['whatsapp', 'correo', 'sms'];
/** La marca de una respuesta de Camila que consta que no lleva datos de la cuenta. */
export const SIN_DATOS = 'sin_datos';

/**
 * C-CAMILA-IA-SIN-PREGUNTAR (23 dic 2026): de qué canales puede salir al proveedor de IA lo que está en
 * el hilo de esta persona. WhatsApp, correo y mensajes de texto, siempre (con un «no» guardado no se usa: ver
 * `dijoQueNo`);
 * la web y las apps, solo con el permiso que vale en cada una. El hilo es uno solo: sin esto, contestar por WhatsApp mandaría al
 * proveedor lo que la persona escribió dentro de la app sin dar su permiso.
 */
export function canalesParaElModelo(p: Persona): Canal[] {
  const canales = [...CANALES_DE_FUERA];
  if (Number(p.permiso_ia ?? -1) === 1) canales.push('web');
  if (Number(p.permiso_app ?? -1) === 1) canales.push('app');
  return canales;
}

/**
 * De qué canales puede salir el hilo cuando se contesta por `canal`. Sin el permiso vigente de la app, por
 * WhatsApp y correo van solo los de fuera; en el chat de la web, también lo escrito en la web.
 */
export const canalesDelHilo = (p: Persona, canal: Canal): Canal[] =>
  canal !== 'web' && sinPermisoDeDatos(p) ? CANALES_DE_FUERA : canalesParaElModelo(p);

/**
 * La marca de una respuesta de Camila que puede repetir lo que la persona escribió en otro canal (el
 * cierre de un reporte empezado en la app y terminado por correo). Sin permiso en la web y en las apps,
 * esa respuesta tampoco va al proveedor.
 */
export const CITA_OTRO_CANAL = 'cita_otro_canal';
/** También el formulario: «Quedó guardado: …» puede repetir lo que llenó en la app y terminó por WhatsApp. */
const REPITEN_OTRO_CANAL = `'${CITA_OTRO_CANAL}', 'formulario', 'ficha_lista', 'documentos_listos'`;

export async function ultimosMensajes(
  db: D1Database,
  personaId: string,
  n = HISTORIAL_AL_MODELO,
  canales?: Canal[],
  /** Trae también las respuestas que repiten otro canal (quien llama las omite por su marca). */
  op: { conCitas?: boolean } = {},
) {
  const sinCitas = !op.conCitas && canales && !(canales.includes('web') && canales.includes('app'));
  const { results } = await db
    .prepare(
      `SELECT id, canal, autor, texto, creado_en, herramienta FROM camila_mensajes
        WHERE persona_id = ? ${canales ? 'AND canal IN (SELECT value FROM json_each(?))' : ''}
          ${sinCitas ? `AND COALESCE(herramienta, '') NOT IN (${REPITEN_OTRO_CANAL})` : ''}
        ORDER BY creado_en DESC, rowid DESC LIMIT ?`,
    )
    .bind(personaId, ...(canales ? [JSON.stringify(canales)] : []), n)
    .all<MensajeHilo>();
  // C-CAMILA-COMPRUEBA: lo que se le contó de sus viajes o su dinero no va al proveedor, ni con permiso.
  return results
    .reverse()
    .map((m) =>
      m.autor !== 'persona' && m.herramienta?.startsWith('comprobado:')
        ? { ...m, texto: '[respuesta omitida]' }
        : m,
    );
}

/**
 * ¿El hilo tiene mensajes de la persona en un canal que no puede salir al proveedor? Con `reporteId`, solo
 * los de ese reporte de fallo (desde el mensaje que lo abrió, que se guarda un instante antes).
 */
export async function escribioEnOtroCanal(
  db: D1Database,
  personaId: string,
  canales: Canal[],
  reporteId: string | null = null,
) {
  const r = await db
    .prepare(
      `SELECT 1 FROM camila_mensajes WHERE persona_id = ?1 AND autor = 'persona'
          AND canal NOT IN (SELECT value FROM json_each(?2))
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
