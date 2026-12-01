import { ErrorDatos } from './validar';

/**
 * C-MERCHANT-POR-FOTO y C-MERCHANT-PESTANA (29 nov 2026, Richard; caso Villa Recarga) — todos los países.
 *
 * Lo que pasó: Yuswaldo Silva registró su negocio «VILLA RECARGA» desde la web («Registrar mi
 * restaurante», con su cuenta de conductor). La cuenta del negocio nació sin zona (no heredaba la de
 * su dueño) y sin ficha de tienda todavía. Mandó documento, cara y foto del local; el equipo lo aprobó
 * de un solo golpe con «Aprobar», sin un botón por foto (todas decían «a mano») y sin zona.
 *
 * La regla ahora: un negocio se verifica como una tienda de verdad, en su propia pestaña «Divoox
 * Merchant». Cada foto (documento del dueño, reverso, cara y local) lleva «Aprobar» o «Pedir de nuevo»;
 * la zona es obligatoria; la verificación queda aprobada sola cuando todas las fotos están aprobadas
 * y tiene zona. Después se aprueba la tienda (menú y datos) con su propio paso.
 */

export const PIEZAS_NEGOCIO = ['doc_frente', 'doc_reverso', 'selfie', 'local'] as const;
export type PiezaNegocio = (typeof PIEZAS_NEGOCIO)[number];
export type EstadoPieza = 'aprobado' | 'repetir' | 'revision' | 'falta';

type FilaNegocio = {
  id: string;
  nombre: string;
  rol: string;
  idioma: string;
  zona_id: string | null;
  zona: string | null;
  estado: string | null;
  motivo: string | null;
  doc_tipo: string | null;
  doc_frente: string | null;
  doc_reverso: string | null;
  selfie: string | null;
  local: string | null;
  local_lat: number | null;
  local_lng: number | null;
  local_distancia_m: number | null;
  enviado_en: string | null;
  revisado_en: string | null;
  revisado_por: string | null;
  revisor: string | null;
  restaurante_id: string | null;
  restaurante: string | null;
  restaurante_estado: string | null;
  direccion: string | null;
  tipo_comercio: string | null;
  dueno_id: string | null;
  dueno: string | null;
  dueno_telefono: string | null;
  dueno_kyc: string | null;
  /** C-CELULAR-VERIFICADO: el celular del dueño verificado por código (1/0). */
  dueno_tel_ok?: number | null;
};

/** La zona del negocio: la de su tienda si ya tiene, si no la de su cuenta. Solo si existe de verdad. */
const ZONA_NEGOCIO_SQL = 'COALESCE(rs.zona_id, n.zona_id)';

async function leerNegocio(db: D1Database, id: string) {
  const f = await db
    .prepare(
      `SELECT n.id, n.nombre, n.rol, n.idioma, z.id AS zona_id, z.nombre AS zona,
              k.estado, k.motivo, k.doc_tipo, k.doc_frente, k.doc_reverso, k.selfie, k.local, k.local_lat,
              k.local_lng, k.local_distancia_m, k.enviado_en, k.revisado_en, k.revisado_por,
              rv.nombre AS revisor,
              rs.id AS restaurante_id, rs.nombre AS restaurante, rs.estado AS restaurante_estado,
              rs.direccion, rs.tipo_comercio,
              p.id AS dueno_id, p.nombre AS dueno, p.telefono AS dueno_telefono, p.telefono_verificado_en IS NOT NULL AS dueno_tel_ok, kp.estado AS dueno_kyc
         FROM usuarios n
         LEFT JOIN kyc k ON k.usuario_id = n.id
         LEFT JOIN usuarios rv ON rv.id = k.revisado_por
         LEFT JOIN restaurantes rs ON rs.dueno_id = n.id
         LEFT JOIN zonas z ON z.id = ${ZONA_NEGOCIO_SQL}
         LEFT JOIN duenos_negocio d ON d.negocio_id = n.id
         LEFT JOIN usuarios p ON p.id = d.persona_id
         LEFT JOIN kyc kp ON kp.usuario_id = p.id
        WHERE n.id = ?`,
    )
    .bind(id)
    .first<FilaNegocio>();
  if (!f || f.rol !== 'restaurante')
    throw new ErrorDatos('No encontramos ese negocio.', undefined, 404);
  return f;
}

async function decisiones(db: D1Database, id: string) {
  const { results } = await db
    .prepare('SELECT pieza, estado, motivo, decidido_en FROM kyc_piezas WHERE usuario_id = ?')
    .bind(id)
    .all<{ pieza: string; estado: 'aprobado' | 'repetir'; motivo: string; decidido_en: string }>();
  return new Map(results.map((r) => [r.pieza, r]));
}

/** Las fotos que este negocio debe tener: el reverso no se pide con pasaporte. */
function piezasQueSePiden(f: Pick<FilaNegocio, 'doc_tipo' | 'doc_reverso'>): PiezaNegocio[] {
  return PIEZAS_NEGOCIO.filter(
    (p) => p !== 'doc_reverso' || f.doc_tipo !== 'pasaporte' || Boolean(f.doc_reverso),
  );
}

/** La foto guardada de esa pieza (sin indexar con una clave suelta). */
function fotoDe(f: Pick<FilaNegocio, PiezaNegocio>, pieza: PiezaNegocio): string | null {
  switch (pieza) {
    case 'doc_frente':
      return f.doc_frente;
    case 'doc_reverso':
      return f.doc_reverso;
    case 'selfie':
      return f.selfie;
    case 'local':
      return f.local;
  }
}

export function estadoDePieza(
  pieza: PiezaNegocio,
  f: Pick<FilaNegocio, PiezaNegocio | 'estado'>,
  decision: { estado: 'aprobado' | 'repetir' } | undefined,
): EstadoPieza {
  const foto = fotoDe(f, pieza);
  if (decision?.estado === 'repetir' && !foto) return 'repetir';
  if (!foto) return 'falta';
  if (decision?.estado === 'aprobado') return 'aprobado';
  // Antes del 29 nov una verificación aprobada de un golpe aprobaba todas sus fotos.
  if (f.estado === 'aprobado') return 'aprobado';
  return 'revision';
}

export type FichaNegocio = Awaited<ReturnType<typeof fichaNegocio>>;

/** La ficha de verificación de un negocio: zona, cada foto con su estado y los pasos para aceptarlo. */
export async function fichaNegocio(db: D1Database, id: string) {
  const f = await leerNegocio(db, id);
  const dec = await decisiones(db, id);
  const piezas = piezasQueSePiden(f).map((p) => {
    const d = dec.get(p);
    return {
      pieza: p,
      estado: estadoDePieza(p, f, d),
      motivo: d?.estado === 'repetir' ? d.motivo : '',
      decididoEn: d?.decidido_en ?? null,
    };
  });
  const fotosAprobadas = piezas.every((p) => p.estado === 'aprobado');
  const verificado = f.estado === 'aprobado';
  const pasos = [
    { clave: 'zona', hecho: Boolean(f.zona_id), quien: 'equipo' },
    {
      clave: 'fotos_enviadas',
      hecho: Boolean(f.enviado_en) && f.estado !== 'rechazado',
      quien: 'negocio',
    },
    { clave: 'fotos_aprobadas', hecho: fotosAprobadas, quien: 'equipo' },
    { clave: 'tienda', hecho: Boolean(f.restaurante_id), quien: 'negocio' },
    { clave: 'tienda_aprobada', hecho: f.restaurante_estado === 'aprobado', quien: 'equipo' },
  ] as const;
  return {
    negocio: {
      id: f.id,
      nombre: f.restaurante ?? f.nombre,
      idioma: f.idioma === 'en' ? 'en' : 'es',
      zona: f.zona_id ? { id: f.zona_id, nombre: f.zona ?? f.zona_id } : null,
      tipoComercio: f.tipo_comercio ?? 'restaurante',
      tienda: f.restaurante_id
        ? {
            id: f.restaurante_id,
            estado: f.restaurante_estado ?? 'pendiente',
            direccion: f.direccion ?? '',
          }
        : null,
      dueno: f.dueno_id
        ? {
            id: f.dueno_id,
            nombre: f.dueno ?? '',
            telefono: f.dueno_telefono ?? '',
            verificado: f.dueno_kyc === 'aprobado',
            // C-CELULAR-VERIFICADO: chulito verde o «Sin verificar» junto a su celular.
            telefonoVerificado: Number(f.dueno_tel_ok) === 1,
          }
        : null,
    },
    verificacion: {
      estado: f.estado ?? 'sin_enviar',
      motivo: f.motivo ?? '',
      enviado: f.enviado_en,
      revisado: f.revisado_en,
      revisadoPor: f.revisor ?? (f.revisado_por ? 'sistema' : null),
      distanciaLocalM: f.local_distancia_m,
      localConUbicacion: f.local_lat != null && f.local_lng != null,
      verificado,
    },
    piezas,
    pasos: pasos.map((p) => ({ ...p })),
    /** La verificación se puede cerrar sola en el próximo «Aprobar» (todo aprobado y con zona). */
    listo: Boolean(f.zona_id) && fotosAprobadas && f.estado === 'pendiente',
  };
}

/** C-MERCHANT-POR-FOTO: sin zona o con una foto sin aprobar, el negocio no se aprueba. */
export async function exigirNegocioCompleto(db: D1Database, id: string) {
  const ficha = await fichaNegocio(db, id);
  if (!ficha.negocio.zona)
    throw new ErrorDatos(
      'Ponle la zona al negocio antes de aprobarlo.',
      'zona',
      409,
      'negocio_sin_zona',
    );
  if (ficha.piezas.some((p) => p.estado !== 'aprobado'))
    throw new ErrorDatos(
      'Aprueba cada foto con su botón antes de aprobar el negocio.',
      undefined,
      409,
      'negocio_fotos_sin_aprobar',
    );
}

/** Guarda la decisión del equipo sobre una foto (y, al pedirla de nuevo, se la devuelve al negocio). */
export async function guardarDecisionPieza(
  db: D1Database,
  adminId: string,
  id: string,
  d: { pieza: PiezaNegocio; decision: 'aprobado' | 'repetir'; motivo: string },
) {
  const f = await leerNegocio(db, id);
  if (!fotoDe(f, d.pieza))
    throw new ErrorDatos('Esa foto todavía no llegó.', 'pieza', 409, 'pieza_sin_foto');
  const lote = [
    db
      .prepare(
        `INSERT INTO kyc_piezas (usuario_id, pieza, estado, motivo, decidido_por) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(usuario_id, pieza) DO UPDATE SET estado = excluded.estado, motivo = excluded.motivo,
           decidido_por = excluded.decidido_por, decidido_en = datetime('now')`,
      )
      .bind(id, d.pieza, d.decision, d.decision === 'repetir' ? d.motivo : '', adminId),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        adminId,
        d.decision === 'aprobado' ? 'negocio.foto_aprobada' : 'negocio.foto_pedida_de_nuevo',
        `usuario:${id}`,
        '{}',
        JSON.stringify(d),
      ),
  ];
  // Una verificación aprobada de un golpe (antes del 29 nov): sus otras fotos quedan aprobadas por quien
  // la aprobó, para que pedir UNA de nuevo no devuelva todas a revisión.
  if (f.estado === 'aprobado')
    for (const p of PIEZAS_NEGOCIO)
      if (p !== d.pieza && fotoDe(f, p))
        lote.push(
          db
            .prepare(
              "INSERT OR IGNORE INTO kyc_piezas (usuario_id, pieza, estado, decidido_por) VALUES (?, ?, 'aprobado', ?)",
            )
            .bind(id, p, f.revisado_por ?? adminId),
        );
  if (d.decision === 'repetir')
    // La foto vuelve a tomarse: se quita de la verificación y la verificación vuelve al negocio con el
    // motivo (como un rechazo), aunque ya estuviera aprobada.
    lote.push(
      db
        .prepare(
          `UPDATE kyc SET ${d.pieza} = NULL, estado = 'rechazado', motivo = ?, revisado_en = datetime('now'),
             revisado_por = ?, proxima_revision = NULL WHERE usuario_id = ?`,
        )
        .bind(d.motivo, adminId, id),
    );
  await db.batch(lote);
}

/** La zona de un negocio, puesta por el equipo (con su motivo en el registro). */
export async function fijarZonaNegocio(
  db: D1Database,
  adminId: string,
  id: string,
  zonaId: string,
  motivo: string,
) {
  const f = await leerNegocio(db, id);
  const z = await db
    .prepare('SELECT id, nombre FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ id: string; nombre: string }>();
  if (!z) throw new ErrorDatos('Esa zona no existe.', 'zona', 422);
  await db.batch([
    db.prepare('UPDATE usuarios SET zona_id = ?, lugar_espera = NULL WHERE id = ?').bind(z.id, id),
    db.prepare('UPDATE restaurantes SET zona_id = ? WHERE dueno_id = ?').bind(z.id, id),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        adminId,
        'negocio.zona',
        `usuario:${id}`,
        JSON.stringify({ zona: f.zona_id }),
        JSON.stringify({ zona: z.id, motivo }),
      ),
  ]);
  return z;
}
