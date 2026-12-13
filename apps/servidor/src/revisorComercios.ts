import type { Env } from './env';
import { repetidosDeComercios } from './comercioRepetido';
import { avisarPorWhatsapp } from './avisosWhatsapp';
import { correoComercioFalta, correoEstadoRestaurante } from './avisos';
import { avisarComidaAbierta } from './servicioSinOferta';
import { darRegaloComercioNuevo } from './regaloComercio';
import { AVISO } from './whatsappPlantillasAvisos';
import { zonaPara } from './rutas/zonas';
import { sha256 } from './cripto';

/**
 * C-COMERCIOS-REVISOR (2 dic 2026, Richard por Gerencia: «los comercios están como abandonados…
 * que el bot revise los comercios y si todo está bien, que lo acepte… Si le falta algo, se lo pide
 * al comercio») — todos los países. Un comercio de Guayana esperó días sin que nadie lo viera.
 *
 * El revisor mira un comercio EN REVISIÓN cada vez que se registra o cambia algo (y el reloj, cada
 * hora, a los que quedaron atrás):
 * - Todo en orden → lo aprueba solo, con los mismos efectos que el botón del equipo (correo al
 *   dueño, Comida en Driver si es el primero de la zona, el regalo de comercio nuevo).
 * - Le falta algo que el comercio puede completar → se lo pide, diciendo exactamente qué, por el
 *   WhatsApp de Divoox (si dio su permiso y la plantilla está aprobada) y por correo. Una vez por
 *   cada lista distinta; si en 3 días no lo completa, pasa a una persona.
 * - Algo dudoso (documento por revisar, fuera de cobertura, teléfono de otro comercio) → lo ve una
 *   persona: número en el menú y alarma del panel.
 * Una máquina NUNCA rechaza ni pausa: solo aprueba o pide.
 */

export const ROBOT_REVISOR = 'robot-revisor-comercios';
/** Días que un comercio puede tardar en completar lo que se le pidió antes de pasar a una persona. */
export const DIAS_SIN_RESPUESTA = 3;
/** Horas que lo que necesita a una persona puede esperar antes de volverse urgente (rojo). */
export const HORAS_COMERCIO_URGENTE = 24;
export const LOTE_REVISOR = 25;

export type Falta =
  'nombre' | 'telefono' | 'direccion' | 'punto' | 'foto' | 'horario' | 'documento';
export type Duda =
  | 'documento_por_revisar'
  | 'fuera_de_cobertura'
  | 'telefono_repetido'
  | 'nombre_repetido'
  | 'sin_respuesta';
export type Resultado = 'aprobado' | 'falta' | 'persona';

export const TEXTO_FALTA: Record<Falta, { es: string; en: string }> = {
  nombre: { es: 'el nombre del comercio', en: 'your business name' },
  telefono: { es: 'un teléfono de contacto', en: 'a contact phone number' },
  direccion: { es: 'la dirección del local', en: 'your store address' },
  punto: {
    es: 'la ubicación del local en el mapa (elige tu dirección de la lista)',
    en: 'your store location on the map (pick your address from the list)',
  },
  foto: { es: 'la foto de portada del comercio', en: 'your cover photo' },
  horario: { es: 'el horario de atención', en: 'your opening hours' },
  documento: {
    es: 'las fotos de tu documento y de tu local en «Verificación»',
    en: 'the photos of your ID and your store in “Verification”',
  },
};

export const TEXTO_DUDA: Record<Duda | 'sin_revisar', { es: string; en: string }> = {
  documento_por_revisar: {
    es: 'Documento enviado: lo revisa una persona',
    en: 'ID sent: a person reviews it',
  },
  fuera_de_cobertura: {
    es: 'El local está fuera de las ciudades abiertas',
    en: 'The store is outside open cities',
  },
  telefono_repetido: {
    es: 'El teléfono ya es de otro comercio',
    en: 'The phone belongs to another business',
  },
  nombre_repetido: {
    es: 'Ya hay otro comercio con el mismo nombre en la ciudad',
    en: 'Another business in the city has the same name',
  },
  sin_respuesta: {
    es: `Se le pidió lo que falta y no respondió en ${DIAS_SIN_RESPUESTA} días`,
    en: `Asked for what is missing; no answer in ${DIAS_SIN_RESPUESTA} days`,
  },
  sin_revisar: { es: 'Todavía sin revisar', en: 'Not reviewed yet' },
};

type Fila = {
  id: string;
  dueno_id: string;
  nombre: string;
  telefono: string;
  direccion: string;
  lat: number | null;
  lng: number | null;
  imagen: string | null;
  estado: string;
  zona_id: string;
  turnos: number;
  kyc: string | null;
  repetido: number;
  /** C-COMERCIO-PARECE-REPETIDO: otros comercios con el mismo nombre en su ciudad. */
  nombre_repetido?: number;
};

export type Revision = { resultado: Resultado; faltan: Falta[]; dudas: Duda[] };

/** La parte pura: con los datos del comercio, qué le falta y qué es dudoso. */
export function decidir(
  f: Omit<Fila, 'id' | 'dueno_id' | 'estado' | 'zona_id'>,
  opciones: { kycObligatorio: boolean; dentroDeCobertura: boolean },
): Revision {
  const faltan: Falta[] = [];
  const dudas: Duda[] = [];
  if (String(f.nombre ?? '').trim().length < 2) faltan.push('nombre');
  if (String(f.telefono ?? '').replace(/\D/g, '').length < 7) faltan.push('telefono');
  if (!String(f.direccion ?? '').trim()) faltan.push('direccion');
  if (f.lat == null || f.lng == null) faltan.push('punto');
  if (!String(f.imagen ?? '').trim()) faltan.push('foto');
  if (!Number(f.turnos)) faltan.push('horario');
  if (opciones.kycObligatorio) {
    if (f.kyc === 'pendiente') dudas.push('documento_por_revisar');
    else if (f.kyc !== 'aprobado') faltan.push('documento');
  }
  if (f.lat != null && f.lng != null && !opciones.dentroDeCobertura)
    dudas.push('fuera_de_cobertura');
  if (Number(f.repetido) > 0) dudas.push('telefono_repetido');
  if (Number(f.nombre_repetido ?? 0) > 0) dudas.push('nombre_repetido');
  const resultado: Resultado = dudas.length ? 'persona' : faltan.length ? 'falta' : 'aprobado';
  return { resultado, faltan, dudas };
}

async function asegurarCuentaRevisor(db: D1Database) {
  await db
    .prepare(
      `INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, activo, es_prueba)
       VALUES (?, 'robot.revisor@divoox.invalid', 'Divoox (revisor de comercios)', 'admin', '-', 0, 0)`,
    )
    .bind(ROBOT_REVISOR)
    .run();
}

async function leer(db: D1Database, id: string): Promise<Fila | null> {
  return db
    .prepare(
      `SELECT r.id, r.dueno_id, r.nombre, r.telefono, r.direccion, r.lat, r.lng, r.imagen, r.estado, r.zona_id,
        (SELECT COUNT(*) FROM horarios_restaurante h WHERE h.restaurante_id = r.id) AS turnos,
        (SELECT k.estado FROM kyc k WHERE k.usuario_id = r.dueno_id) AS kyc,
        (SELECT COUNT(*) FROM restaurantes o WHERE o.id <> r.id AND o.estado IN ('aprobado', 'pendiente', 'pausado')
           AND length(r.telefono) >= 7 AND o.telefono = r.telefono) AS repetido
       FROM restaurantes r WHERE r.id = ?`,
    )
    .bind(id)
    .first<Fila>();
}

/**
 * Revisa UN comercio. Solo actúa si está «pendiente». Nunca lanza: lo que falla queda en el registro
 * y el reloj lo vuelve a intentar.
 */
export async function revisarComercio(
  env: Env | undefined,
  db: D1Database,
  restauranteId: string,
): Promise<Revision | null> {
  try {
    const leido = await leer(db, restauranteId);
    if (!leido || leido.estado !== 'pendiente') return null;
    // C-COMERCIO-PARECE-REPETIDO (13 dic 2026, Gerencia por «El Gocho»): el que comparte celular (en su
    // forma única, el del dueño o el del negocio) o tiene el mismo nombre en su ciudad va a una persona.
    const parecidos = (await repetidosDeComercios(db, [leido.id])).get(leido.id) ?? [];
    const f: Fila = {
      ...leido,
      repetido: Math.max(
        Number(leido.repetido),
        parecidos.filter((o) => o.motivo === 'celular').length,
      ),
      nombre_repetido: parecidos.filter((o) => o.motivo === 'nombre').length,
    };
    const dentro =
      f.lat != null && f.lng != null ? Boolean(await zonaPara(db, f.lat, f.lng, true)) : false;
    let r = decidir(f, {
      kycObligatorio: env?.KYC_OBLIGATORIO === '1',
      dentroDeCobertura: dentro,
    });
    const firma = r.faltan.join(',');
    const previa = await db
      .prepare(
        `SELECT firma, resultado, dudas_json, desde <= datetime('now', '-${DIAS_SIN_RESPUESTA} days') AS vencida
           FROM revision_comercios WHERE restaurante_id = ?`,
      )
      .bind(f.id)
      .first<{ firma: string; resultado: string; dudas_json: string; vencida: number }>();
    // Se le pidió lo mismo hace más de DIAS_SIN_RESPUESTA días y no lo completó: pasa a una persona (y
    // se queda ahí mientras siga faltando lo mismo).
    const sinRespuesta =
      r.resultado === 'falta' &&
      previa?.firma === firma &&
      ((previa.resultado === 'falta' && Number(previa.vencida) === 1) ||
        (previa.resultado === 'persona' && previa.dudas_json.includes('sin_respuesta')));
    if (sinRespuesta) r = { ...r, resultado: 'persona', dudas: [...r.dudas, 'sin_respuesta'] };
    // C-COMERCIOS-REVISOR-SIN-ESCRIBIR (Gerencia, 2 dic 2026: «que no escriba nada por mirar»): si
    // el resultado es el MISMO de la última revisión, no se escribe nada (ni la hora de revisión).
    if (
      r.resultado !== 'aprobado' &&
      previa?.resultado === r.resultado &&
      previa.firma === firma &&
      previa.dudas_json === JSON.stringify(r.dudas)
    )
      return r;
    await asegurarCuentaRevisor(db);
    if (r.resultado === 'aprobado') {
      // Solo si sigue en revisión (otra persona pudo decidir en el medio).
      const cambio = await db
        .prepare(
          "UPDATE restaurantes SET estado = 'aprobado', aprobado_en = COALESCE(aprobado_en, datetime('now')) WHERE id = ? AND estado = 'pendiente'",
        )
        .bind(f.id)
        .run();
      if (!cambio.meta.changes) return null;
      await db.batch([guardar(db, f.id, r, ''), auditar(db, f.id, 'comercio.aprobado_solo', r)]);
      await efectosDeAprobar(env, db, f);
      return r;
    }
    await db.batch([guardar(db, f.id, r, firma), auditar(db, f.id, `comercio.${r.resultado}`, r)]);
    // Se le pide al comercio lo que falta, una vez por cada lista distinta (aunque además haya dudas).
    if (r.faltan.length && (!previa || previa.firma !== firma))
      await pedirAlComercio(env, db, f, r.faltan, firma);
    return r;
  } catch (e) {
    console.error('revisor de comercios', restauranteId, e);
    return null;
  }
}

function guardar(db: D1Database, id: string, r: Revision, firma: string) {
  // `desde` es cuándo empezó a esperar por ESTA lista: si la lista cambia, vuelve a contar.
  return db
    .prepare(
      `INSERT INTO revision_comercios (restaurante_id, resultado, faltan_json, dudas_json, firma, revisado_en, desde)
       VALUES (?1, ?2, ?3, ?4, ?5, datetime('now'), datetime('now'))
       ON CONFLICT(restaurante_id) DO UPDATE SET resultado = ?2, faltan_json = ?3, dudas_json = ?4,
         revisado_en = datetime('now'),
         desde = CASE WHEN revision_comercios.firma = ?5 AND revision_comercios.resultado = ?2
                      THEN revision_comercios.desde ELSE datetime('now') END,
         firma = ?5`,
    )
    .bind(id, r.resultado, JSON.stringify(r.faltan), JSON.stringify(r.dudas), firma);
}

function auditar(db: D1Database, id: string, accion: string, r: Revision) {
  return db
    .prepare(
      `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, NULL, ?)`,
    )
    .bind(ROBOT_REVISOR, accion, `restaurante:${id}`, JSON.stringify(r));
}

async function efectosDeAprobar(env: Env | undefined, db: D1Database, f: Fila) {
  if (!env) return;
  await avisarComidaAbierta(env, db, f.zona_id).catch((e: unknown) =>
    console.error('revisor: aviso de comida abierta', e),
  );
  await darRegaloComercioNuevo(env, db, f.id).catch((e: unknown) =>
    console.error('revisor: regalo de comercio nuevo', e),
  );
  const dueno = await db
    .prepare('SELECT nombre, correo, idioma FROM usuarios WHERE id = ?')
    .bind(f.dueno_id)
    .first<{ nombre: string; correo: string; idioma: string }>();
  if (dueno)
    await correoEstadoRestaurante(env, {
      correo: dueno.correo,
      nombre: dueno.nombre,
      idioma: dueno.idioma === 'en' ? 'en' : 'es',
      restaurante: f.nombre,
      estado: 'aprobado',
    }).catch((e: unknown) => console.error('revisor: correo de aprobado', e));
}

/** La lista de lo que falta, en palabras («A, B y C» / «A, B and C»). */
export function listaFaltan(faltan: readonly Falta[], idioma: 'es' | 'en'): string {
  const textos = new Map(Object.entries(TEXTO_FALTA));
  const xs = faltan.map((k) => (idioma === 'en' ? textos.get(k)?.en : textos.get(k)?.es) ?? k);
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} ${idioma === 'en' ? 'and' : 'y'} ${xs.at(-1)}`;
}

async function pedirAlComercio(
  env: Env | undefined,
  db: D1Database,
  f: Fila,
  faltan: Falta[],
  firma: string,
) {
  if (!env) return;
  const dueno = await db
    .prepare('SELECT nombre, correo, idioma FROM usuarios WHERE id = ?')
    .bind(f.dueno_id)
    .first<{ nombre: string; correo: string; idioma: string }>();
  if (!dueno) return;
  const idioma: 'es' | 'en' = dueno.idioma === 'en' ? 'en' : 'es';
  const huella = (await sha256(firma)).slice(0, 12);
  const [wa] = await Promise.all([
    avisarPorWhatsapp(env, db, {
      usuarioId: f.dueno_id,
      aviso: AVISO.comercioFalta,
      evento: `comercio-falta:${f.id}:${huella}`,
      zonaId: f.zona_id,
      valores: (i) => [
        String(dueno.nombre ?? '').split(' ')[0] || f.nombre,
        f.nombre,
        listaFaltan(faltan, i),
      ],
    }),
    correoComercioFalta(env, {
      correo: dueno.correo,
      nombre: dueno.nombre,
      idioma,
      restaurante: f.nombre,
      faltan: listaFaltan(faltan, idioma),
    }).catch((e: unknown) => console.error('revisor: correo de lo que falta', e)),
  ]);
  await db
    .prepare(
      "UPDATE revision_comercios SET avisado_en = datetime('now'), avisos = avisos + 1, canal = ? WHERE restaurante_id = ?",
    )
    .bind(wa === 'enviado' ? 'whatsapp+correo' : 'correo', f.id)
    .run();
}

/**
 * El reloj (cada hora): los comercios en revisión, primero los que nadie revisó. Así un cambio que no
 * pasó por el revisor (un documento aprobado, una zona que se abrió) se ve igual. Solo LEE: escribe
 * únicamente si el resultado de un comercio cambió.
 */
export async function revisarComerciosPendientes(env: Env, db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT r.id FROM restaurantes r LEFT JOIN revision_comercios rc ON rc.restaurante_id = r.id
        WHERE r.estado = 'pendiente'
        ORDER BY rc.restaurante_id IS NOT NULL, r.creado_en DESC LIMIT ${LOTE_REVISOR}`,
    )
    .all<{ id: string }>();
  let n = 0;
  for (const r of results) if (await revisarComercio(env, db, r.id)) n++;
  return n;
}

/**
 * Los comercios en revisión que necesitan a una PERSONA: lo dudoso (incluido lo que se le pidió y no
 * completó en DIAS_SIN_RESPUESTA días; también si el reloj todavía no lo pasó a «persona») y lo que
 * nunca se revisó. Es la misma condición del número del menú y de la lista del panel.
 */
export const SQL_COMERCIO_PARA_PERSONA = `r.estado = 'pendiente' AND (
    NOT EXISTS (SELECT 1 FROM revision_comercios x WHERE x.restaurante_id = r.id)
    OR EXISTS (SELECT 1 FROM revision_comercios x WHERE x.restaurante_id = r.id AND (x.resultado = 'persona'
      OR (x.resultado = 'falta' AND x.desde <= datetime('now', '-${DIAS_SIN_RESPUESTA} days')))))`;
