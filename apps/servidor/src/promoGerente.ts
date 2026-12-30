import { MONEDA_SALDO_DIVOOX, formatearMonto, telefonoCanonico } from '@tumbite/compartido';
import {
  type Agente,
  MINUTOS_BUSQUEDA,
  anotarAccion,
  buscarConductor,
  ciudadAgentes,
  exigirOperando,
  variantesTelefono,
} from './agentes';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { resolverCodigo } from './programaReferidos';
import { alerta } from './regalosDivoox';
import { cargarSaldoCliente } from './saldoCliente';
import { ErrorDatos } from './validar';

/**
 * C-PROMO-GERENTE (6 dic 2026, orden de Richard vía Gerencia) — todos los países.
 *
 * El «saldo promocional» del Gerente de Zona: Divoox se lo carga para premiar a quien ayuda a la marca
 * (un video, una carrera de prueba, publicidad en sus redes, un evento). Vive en su propio libro,
 * `promo_gerente_libro`, aparte de la venta de saldo:
 *
 * - Nunca entra en `ventas_saldo_agente` ni en `agente_libro`: no cuenta para la comisión del 10 % ni
 *   para lo que el Gerente entrega cada lunes.
 * - Al conductor le llega a su saldo para comisiones (bolsillo prepago, `carga_promocional`); al
 *   cliente, a su Saldo Divoox como regalo. Ninguno de los dos se retira en efectivo ni pasa a
 *   ganancias.
 * - Un Gerente no se lo puede dar a sí mismo (ni a otra cuenta con su mismo celular).
 * - Tope por persona y por día (configurable) y alerta al equipo si repite a la misma persona más de
 *   tres veces en siete días.
 */

export const CLAVE_TOPES_PROMO = 'promo_gerente_topes';
/** Lo más que una persona recibe en 24 horas sumando todos los Gerentes (centavos). */
export const PROMO_TOPE_PERSONA_DIA_INICIAL = 2_000;
export const PROMO_TOPE_PERSONA_DIA_MAXIMO = 50_000;
/** Lo más que el equipo carga o retira de una vez (centavos). */
export const PROMO_CARGA_MAXIMA = 500_000;
/** Más de estas entregas a la misma persona en siete días avisa al equipo. */
export const PROMO_REPETIDAS_7_DIAS = 3;
export const PROMO_MOTIVO_MINIMO = 10;

export type PersonaPromo = 'conductor' | 'cliente';

export async function leerTopesPromo(db: D1Database) {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_TOPES_PROMO)
    .first<{ valor: string }>();
  let n = NaN;
  try {
    n = Number((JSON.parse(f?.valor ?? '{}') as { topePersonaDia?: unknown }).topePersonaDia);
  } catch {
    console.error('saldo promocional: topes guardados dañados; se usa el inicial');
  }
  return {
    topePersonaDia:
      Number.isSafeInteger(n) && n > 0
        ? Math.min(n, PROMO_TOPE_PERSONA_DIA_MAXIMO)
        : PROMO_TOPE_PERSONA_DIA_INICIAL,
  };
}

export async function guardarTopesPromo(db: D1Database, topePersonaDia: number, autorId: string) {
  if (
    !Number.isSafeInteger(topePersonaDia) ||
    topePersonaDia < 100 ||
    topePersonaDia > PROMO_TOPE_PERSONA_DIA_MAXIMO
  )
    throw new ErrorDatos('El tope por persona y por día no es válido.', 'topePersonaDia', 422);
  const antes = await leerTopesPromo(db);
  const valor = JSON.stringify({ topePersonaDia });
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor, actualizado_en) VALUES (?, ?, datetime('now'))
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = excluded.actualizado_en`,
      )
      .bind(CLAVE_TOPES_PROMO, valor),
    db
      .prepare(
        "INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, 'promo_gerente.topes', 'config:promo_gerente_topes', ?, ?)",
      )
      .bind(autorId, JSON.stringify(antes), valor),
  ]);
  return leerTopesPromo(db);
}

/** Lo que le queda al Gerente para dar, en la moneda de su zona. */
export async function saldoPromo(db: D1Database, agenteId: string, moneda: string) {
  const f = await db
    .prepare(
      'SELECT COALESCE(SUM(monto), 0) AS s FROM promo_gerente_libro WHERE agente_id = ? AND moneda = ?',
    )
    .bind(agenteId, moneda)
    .first<{ s: number }>();
  return Number(f?.s ?? 0);
}

const SQL_DISPONIBLE =
  '(SELECT COALESCE(SUM(x.monto), 0) FROM promo_gerente_libro x WHERE x.agente_id = ?2 AND x.moneda = ?6)';

/**
 * El equipo carga saldo promocional a un Gerente, o le retira lo que no usó. Idempotente por `idem`
 * (un doble toque no carga dos veces). Retirar nunca deja el saldo en negativo.
 */
export async function moverPromoEquipo(
  db: D1Database,
  p: {
    agenteId: string;
    accion: 'cargar' | 'retirar';
    monto: number;
    motivo: string;
    autorId: string;
    idem: string;
  },
) {
  if (!Number.isSafeInteger(p.monto) || p.monto <= 0 || p.monto > PROMO_CARGA_MAXIMA)
    throw new ErrorDatos('El monto no es válido.', 'monto', 422);
  const motivo = p.motivo.trim();
  if (motivo.length < PROMO_MOTIVO_MINIMO)
    throw new ErrorDatos('Escribe el motivo (mínimo 10 letras).', 'motivo', 422);
  const ag = await db
    .prepare('SELECT id, zona_id FROM agentes WHERE id = ?')
    .bind(p.agenteId)
    .first<{ id: string; zona_id: string }>();
  if (!ag) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
  const ciudad = await ciudadAgentes(db, ag.zona_id);
  const concepto = p.accion === 'cargar' ? 'carga' : 'retiro';
  const referencia = `promo-equipo:${p.idem}`;
  const ya = await db
    .prepare('SELECT agente_id, concepto, monto FROM promo_gerente_libro WHERE referencia = ?')
    .bind(referencia)
    .first<{ agente_id: string; concepto: string; monto: number }>();
  if (ya) {
    if (ya.agente_id !== ag.id || ya.concepto !== concepto || Math.abs(ya.monto) !== p.monto)
      throw new ErrorDatos('Ese movimiento ya se registró con otros datos.', undefined, 409);
    return saldoPromo(db, ag.id, ciudad.moneda);
  }
  const id = nuevoId();
  const firmado = concepto === 'carga' ? p.monto : -p.monto;
  const r = await db
    .prepare(
      `INSERT INTO promo_gerente_libro (id, agente_id, concepto, monto, pais, moneda, motivo, autor_id, referencia)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
        WHERE ?4 > 0 OR ${SQL_DISPONIBLE} + ?4 >= 0`,
    )
    .bind(
      id,
      ag.id,
      concepto,
      firmado,
      ciudad.pais,
      ciudad.moneda,
      motivo.slice(0, 200),
      p.autorId,
      referencia,
    )
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos(
      'No puedes retirar más saldo promocional del que le queda sin usar.',
      'monto',
      409,
    );
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, ?, ?, ?)',
    )
    .bind(
      p.autorId,
      `promo_gerente.${concepto}`,
      `agente:${ag.id}`,
      JSON.stringify({ movimiento: id, monto: p.monto, moneda: ciudad.moneda, motivo }),
    )
    .run();
  return saldoPromo(db, ag.id, ciudad.moneda);
}

/** Los celulares (canónicos) del Gerente: el de su cuenta y el de su ficha. */
async function celularesDelGerente(db: D1Database, a: Agente) {
  const propios = new Set<string>();
  if (a.telefono) {
    const t = telefonoCanonico(a.telefono);
    if (t) propios.add(t);
  }
  if (a.usuario_id) {
    const u = await db
      .prepare('SELECT telefono_canonico FROM usuarios WHERE id = ?')
      .bind(a.usuario_id)
      .first<{ telefono_canonico: string | null }>();
    if (u?.telefono_canonico) propios.add(u.telefono_canonico);
  }
  return propios;
}

/** ¿Esa cuenta es del mismo Gerente? (su cuenta o cualquiera con su mismo celular). */
async function esElMismo(db: D1Database, a: Agente, personaId: string) {
  if (a.usuario_id && a.usuario_id === personaId) return true;
  const p = await db
    .prepare('SELECT telefono_canonico FROM usuarios WHERE id = ?')
    .bind(personaId)
    .first<{ telefono_canonico: string | null }>();
  if (!p?.telefono_canonico) return false;
  return (await celularesDelGerente(db, a)).has(p.telefono_canonico);
}

const finalDe = (t: string | null) => (t ? t.replace(/\D/g, '').slice(-4) : '');

/**
 * Buscar a quién dar saldo promocional: conductor de su zona (la misma búsqueda que para vender) o
 * cliente por su celular completo o su código. Solo devuelve nombre y el final del teléfono.
 */
export async function buscarPersonaPromo(
  db: D1Database,
  a: Agente,
  p: { tipo: PersonaPromo; telefono?: string; codigo?: string; ip?: string },
) {
  exigirOperando(a);
  if (p.tipo === 'conductor') {
    const c = await buscarConductor(db, a, p);
    return {
      id: c.id,
      tipo: 'conductor' as const,
      nombre: c.nombre,
      telefonoFinal: c.telefonoFinal,
      propio: await esElMismo(db, a, c.id),
    };
  }
  const ciudad = await ciudadAgentes(db, a.zona_id);
  let id: string | null = null;
  if (p.codigo?.trim()) {
    const r = await resolverCodigo(db, p.codigo);
    if (r && !r.equipoId) id = r.invitadorId;
  } else if (p.telefono) {
    const variantes = variantesTelefono(p.telefono, ciudad.pais);
    if (variantes.length) {
      const { results } = await db
        .prepare(
          `SELECT id FROM usuarios WHERE rol = 'cliente' AND activo = 1
              AND telefono_canonico IN (${variantes.map(() => '?').join(', ')}) LIMIT 2`,
        )
        .bind(...variantes)
        .all<{ id: string }>();
      if (results.length === 1) id = results[0]?.id ?? null;
    }
  }
  const f = id
    ? await db
        .prepare(
          "SELECT id, nombre, telefono FROM usuarios WHERE id = ? AND rol = 'cliente' AND activo = 1",
        )
        .bind(id)
        .first<{ id: string; nombre: string; telefono: string | null }>()
    : null;
  if (!f) {
    await anotarAccion(db, a.id, 'conductor_no_encontrado', '', 'cliente', p.ip);
    throw new ErrorDatos(
      'No encontramos a un cliente con ese dato. Revísalo con él.',
      'cliente',
      404,
    );
  }
  await anotarAccion(db, a.id, 'cliente_buscado', f.id, '', p.ip);
  return {
    id: f.id,
    tipo: 'cliente' as const,
    nombre: f.nombre,
    telefonoFinal: finalDe(f.telefono),
    propio: await esElMismo(db, a, f.id),
  };
}

async function laBusco(db: D1Database, agenteId: string, personaId: string) {
  const f = await db
    .prepare(
      `SELECT 1 FROM agente_acciones WHERE agente_id = ? AND objeto = ? AND accion IN ('conductor_buscado', 'cliente_buscado', 'codigo_visto')
          AND creado_en > datetime('now', ?) LIMIT 1`,
    )
    .bind(agenteId, personaId, `-${MINUTOS_BUSQUEDA} minutes`)
    .first();
  return Boolean(f);
}

type FilaPromo = {
  id: string;
  concepto: string;
  monto: number;
  moneda: string;
  persona_id: string | null;
  persona_tipo: PersonaPromo | null;
  motivo: string;
  prueba: string;
  creado_en: string;
};

const recibo = (f: FilaPromo, nombre: string) => ({
  id: f.id,
  personaId: f.persona_id,
  tipo: f.persona_tipo,
  nombre,
  monto: Math.abs(Number(f.monto)),
  moneda: f.moneda,
  motivo: f.motivo,
  conPrueba: Boolean(f.prueba),
  creadoEn: f.creado_en,
});

/** La prueba: un enlace https o una foto subida por el Gerente (`foto:<clave>`). */
export function pruebaValida(prueba: string, agenteId: string) {
  const t = prueba.trim();
  if (!t) return '';
  if (t.startsWith('foto:') && t.startsWith(`foto:promo-prueba/${agenteId}/`)) return t;
  try {
    const u = new URL(t);
    if (u.protocol === 'https:' && t.length <= 300) return t;
  } catch {
    // cae al error de abajo
  }
  throw new ErrorDatos('El enlace de prueba debe empezar por https://', 'prueba', 422);
}

/**
 * «Dar saldo promocional». Una sola sentencia anota la entrega con sus guardas (saldo disponible y
 * tope del día por persona); al conductor el disparador le acredita su saldo en esa misma sentencia.
 * Al cliente se le carga como regalo de Saldo Divoox; si eso falla, la entrega vuelve al Gerente.
 */
export async function darPromo(
  env: Env | undefined,
  db: D1Database,
  a: Agente,
  p: {
    personaId: string;
    tipo: PersonaPromo;
    monto: number;
    motivo: string;
    prueba?: string;
    idem: string;
    ip?: string;
  },
) {
  exigirOperando(a);
  if (!Number.isSafeInteger(p.monto) || p.monto <= 0)
    throw new ErrorDatos('El monto no es válido.', 'monto', 400);
  const motivo = p.motivo.trim().replace(/\s+/g, ' ');
  if (motivo.length < PROMO_MOTIVO_MINIMO)
    throw new ErrorDatos('Escribe el motivo (mínimo 10 letras).', 'motivo', 422);
  const prueba = pruebaValida(p.prueba ?? '', a.id);
  if (await esElMismo(db, a, p.personaId))
    throw new ErrorDatos('No puedes darte saldo promocional a ti mismo.', 'persona', 403);
  const ciudad = await ciudadAgentes(db, a.zona_id);
  // El Saldo Divoox del cliente anota quién lo cargó con su cuenta: el Gerente necesita la suya.
  if (p.tipo === 'cliente' && !a.usuario_id)
    throw new ErrorDatos(
      'En tu ciudad el saldo promocional solo se da a conductores.',
      'tipo',
      409,
    );
  if (p.tipo === 'cliente' && ciudad.moneda !== MONEDA_SALDO_DIVOOX)
    throw new ErrorDatos(
      'En tu ciudad el saldo promocional solo se da a conductores.',
      'tipo',
      409,
    );
  const id = `pg-${a.id.slice(0, 8)}-${p.idem}`;
  const ya = await db
    .prepare(
      `SELECT id, concepto, monto, moneda, persona_id, persona_tipo, motivo, prueba, creado_en
         FROM promo_gerente_libro WHERE id = ? AND agente_id = ?`,
    )
    .bind(id, a.id)
    .first<FilaPromo>();
  if (ya) {
    if (ya.persona_id !== p.personaId || Math.abs(ya.monto) !== p.monto)
      throw new ErrorDatos('Esa entrega ya quedó hecha. Empieza una nueva.', undefined, 409);
    return recibo(ya, await nombreDe(db, p.personaId));
  }
  if (!(await laBusco(db, a.id, p.personaId)))
    throw new ErrorDatos('Busca de nuevo a la persona antes de darle saldo.', 'persona', 409);
  const persona = await db
    .prepare(
      p.tipo === 'conductor'
        ? `SELECT u.id, u.nombre, u.idioma FROM usuarios u JOIN repartidores r ON r.usuario_id = u.id
            WHERE u.id = ? AND u.rol = 'repartidor' AND u.activo = 1 AND r.zona_id = ?`
        : "SELECT id, nombre, idioma FROM usuarios WHERE id = ? AND rol = 'cliente' AND activo = 1 AND ? IS NOT NULL",
    )
    .bind(p.personaId, a.zona_id)
    .first<{ id: string; nombre: string }>();
  if (!persona) throw new ErrorDatos('No encontramos a esa persona.', 'persona', 404);
  const { topePersonaDia } = await leerTopesPromo(db);
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO promo_gerente_libro (id, agente_id, concepto, monto, pais, moneda, persona_id, persona_tipo, motivo, prueba, autor_id, referencia)
       SELECT ?1, ?2, 'entrega', -?3, ?4, ?6, ?5, ?7, ?8, ?9, 'agente:' || ?2, 'promo-entrega:' || ?1
        WHERE EXISTS (SELECT 1 FROM agentes g WHERE g.id = ?2 AND g.estado = 'activo')
          AND ${SQL_DISPONIBLE} >= ?3
          AND (SELECT COALESCE(-SUM(y.monto), 0) FROM promo_gerente_libro y
                WHERE y.persona_id = ?5 AND y.concepto IN ('entrega', 'devolucion') AND y.moneda = ?6
                  AND y.creado_en > datetime('now', '-1 day')) + ?3 <= ?10`,
    )
    .bind(
      id,
      a.id,
      p.monto,
      ciudad.pais,
      p.personaId,
      ciudad.moneda,
      p.tipo,
      motivo.slice(0, 200),
      prueba,
      topePersonaDia,
    )
    .run();
  if (!r.meta.changes) {
    const otra = await db
      .prepare(
        `SELECT id, concepto, monto, moneda, persona_id, persona_tipo, motivo, prueba, creado_en
           FROM promo_gerente_libro WHERE id = ?`,
      )
      .bind(id)
      .first<FilaPromo>();
    if (otra) return recibo(otra, persona.nombre);
    await anotarAccion(db, a.id, 'promo_rechazada', p.personaId, String(p.monto), p.ip);
    if ((await saldoPromo(db, a.id, ciudad.moneda)) < p.monto)
      throw new ErrorDatos(
        'No te alcanza el saldo promocional. Pide a Divoox que te cargue más.',
        'monto',
        409,
      );
    throw new ErrorDatos('Esa persona ya llegó al tope de saldo promocional de hoy.', 'tope', 409);
  }
  if (p.tipo === 'cliente') {
    try {
      await cargarSaldoCliente(env, db, {
        clienteId: p.personaId,
        monto: p.monto,
        motivo: 'recarga_regalo',
        nota: `Saldo promocional · ${motivo}`.slice(0, 120),
        comprobante: '',
        autorId: a.usuario_id as string,
        idempotencia: `promo-${id}`,
        sinAviso: true,
      });
    } catch (e) {
      // No llegó al cliente: el saldo vuelve al Gerente, anotado, una sola vez.
      await db
        .prepare(
          `INSERT OR IGNORE INTO promo_gerente_libro (id, agente_id, concepto, monto, pais, moneda, persona_id, persona_tipo, motivo, autor_id, referencia)
           VALUES (?, ?, 'devolucion', ?, ?, ?, ?, 'cliente', ?, 'sistema', ?)`,
        )
        .bind(
          `${id}-dev`,
          a.id,
          p.monto,
          ciudad.pais,
          ciudad.moneda,
          p.personaId,
          'No se pudo cargar al cliente',
          `promo-devolucion:${id}`,
        )
        .run();
      throw e;
    }
  }
  await anotarAccion(db, a.id, 'promo_dada', p.personaId, String(p.monto), p.ip);
  await revisarRepetidas(db, a, p.personaId, p.tipo);
  await avisarPromo(env, db, p.personaId, p.tipo, p.monto, ciudad.moneda, motivo);
  const f = await db
    .prepare(
      `SELECT id, concepto, monto, moneda, persona_id, persona_tipo, motivo, prueba, creado_en
         FROM promo_gerente_libro WHERE id = ?`,
    )
    .bind(id)
    .first<FilaPromo>();
  return recibo(f as FilaPromo, persona.nombre);
}

async function nombreDe(db: D1Database, id: string) {
  return (
    (
      await db
        .prepare('SELECT nombre FROM usuarios WHERE id = ?')
        .bind(id)
        .first<{ nombre: string }>()
    )?.nombre ?? ''
  );
}

/** Más de tres entregas a la misma persona en siete días: alerta al equipo (una por día). */
async function revisarRepetidas(db: D1Database, a: Agente, personaId: string, tipo: PersonaPromo) {
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM promo_gerente_libro
        WHERE agente_id = ? AND persona_id = ? AND concepto = 'entrega' AND creado_en > datetime('now', '-7 days')`,
    )
    .bind(a.id, personaId)
    .first<{ n: number }>();
  const n = Number(f?.n ?? 0);
  if (n <= PROMO_REPETIDAS_7_DIAS) return;
  const hoy = await db
    .prepare(
      // C-LIMITES-D1: antes era `detalle LIKE '<agente> %<persona>%'`, un patrón de 75 bytes que D1
      // rechaza (acepta 50): con la alerta ya escrita, la quinta entrega respondía 500 con el saldo
      // entregado, y cada reintento volvía a entregar. Lo mismo sin patrón: empieza por el Gerente y
      // nombra a la persona.
      `SELECT 1 FROM alertas_regalo WHERE tipo = 'promo_gerente_repetido' AND instr(detalle, ?1) = 1 AND instr(detalle, ?2) > 0 AND creado_en > datetime('now', '-1 day') LIMIT 1`,
    )
    .bind(`${a.id} `, personaId)
    .first();
  if (hoy) return;
  try {
    await alerta(db, {
      tipo: 'promo_gerente_repetido',
      clienteId: tipo === 'cliente' ? personaId : null,
      conductorId: tipo === 'conductor' ? personaId : null,
      detalle: `${a.id} · ${a.nombre} le dio saldo promocional ${n} veces en 7 días a ${personaId}`,
    });
  } catch (e) {
    console.error('saldo promocional: no se anotó la alerta', String(e));
  }
}

/** «Recibiste X de saldo promocional de Divoox. Motivo: …» (nunca frena la entrega). */
async function avisarPromo(
  env: Env | undefined,
  db: D1Database,
  personaId: string,
  tipo: PersonaPromo,
  monto: number,
  moneda: string,
  motivo: string,
) {
  if (!env) return;
  try {
    await notificar(
      env,
      db,
      { id: personaId, app: tipo === 'conductor' ? 'repartidor' : 'cliente' },
      (i) => ({
        titulo: i === 'en' ? 'Divoox promotional balance' : 'Saldo promocional de Divoox',
        cuerpo:
          i === 'en'
            ? `You received ${formatearMonto(monto, moneda, 'en')} of Divoox promotional balance. Reason: ${motivo}`
            : `Recibiste ${formatearMonto(monto, moneda, 'es')} de saldo promocional de Divoox. Motivo: ${motivo}`,
        datos: { tipo: 'saldo_promocional' },
        canal: 'dinero',
        promocional: true,
      }),
    );
  } catch (e) {
    console.error('saldo promocional: no salió el aviso', String(e));
  }
}

/** Lo del Gerente: su saldo promocional y lo que dio. */
export async function promoDelGerente(db: D1Database, a: Agente) {
  const ciudad = await ciudadAgentes(db, a.zona_id);
  const { results } = await db
    .prepare(
      `SELECT p.id, p.concepto, p.monto, p.moneda, p.persona_id, p.persona_tipo, p.motivo, p.prueba, p.creado_en,
              COALESCE(u.nombre, '') AS nombre
         FROM promo_gerente_libro p LEFT JOIN usuarios u ON u.id = p.persona_id
        WHERE p.agente_id = ? ORDER BY p.creado_en DESC, p.rowid DESC LIMIT 60`,
    )
    .bind(a.id)
    .all<FilaPromo & { nombre: string }>();
  return {
    disponible: await saldoPromo(db, a.id, ciudad.moneda),
    moneda: ciudad.moneda,
    soloConductores: ciudad.moneda !== MONEDA_SALDO_DIVOOX,
    movimientos: results.map((f) => ({ ...recibo(f, f.nombre), concepto: f.concepto })),
  };
}

/** El reporte del equipo: por Gerente lo cargado, lo dado y lo que queda, con cada movimiento. */
export async function reportePromo(db: D1Database) {
  const { results: gerentes } = await db
    .prepare(
      `SELECT p.agente_id, g.nombre, p.moneda,
              SUM(CASE WHEN p.concepto = 'carga' THEN p.monto ELSE 0 END) AS cargado,
              -SUM(CASE WHEN p.concepto = 'retiro' THEN p.monto ELSE 0 END) AS retirado,
              -SUM(CASE WHEN p.concepto IN ('entrega', 'devolucion') THEN p.monto ELSE 0 END) AS dado,
              SUM(p.monto) AS disponible,
              SUM(CASE WHEN p.concepto = 'entrega' THEN 1 ELSE 0 END) AS entregas
         FROM promo_gerente_libro p LEFT JOIN agentes g ON g.id = p.agente_id
        GROUP BY p.agente_id, p.moneda ORDER BY g.nombre`,
    )
    .all<{
      agente_id: string;
      nombre: string | null;
      moneda: string;
      cargado: number;
      retirado: number;
      dado: number;
      disponible: number;
      entregas: number;
    }>();
  const { results: movimientos } = await db
    .prepare(
      `SELECT p.id, p.agente_id, g.nombre AS gerente, p.concepto, p.monto, p.moneda, p.persona_id, p.persona_tipo,
              COALESCE(u.nombre, '') AS persona, p.motivo, p.prueba, p.autor_id, p.creado_en
         FROM promo_gerente_libro p LEFT JOIN agentes g ON g.id = p.agente_id LEFT JOIN usuarios u ON u.id = p.persona_id
        ORDER BY p.creado_en DESC, p.rowid DESC LIMIT 300`,
    )
    .all<{
      id: string;
      agente_id: string;
      gerente: string | null;
      concepto: string;
      monto: number;
      moneda: string;
      persona_id: string | null;
      persona_tipo: string | null;
      persona: string;
      motivo: string;
      prueba: string;
      autor_id: string;
      creado_en: string;
    }>();
  const { results: alertas } = await db
    .prepare(
      `SELECT id, detalle, cliente_id, conductor_id, creado_en FROM alertas_regalo
        WHERE tipo = 'promo_gerente_repetido' ORDER BY creado_en DESC LIMIT 50`,
    )
    .all<{
      id: string;
      detalle: string;
      cliente_id: string | null;
      conductor_id: string | null;
      creado_en: string;
    }>();
  return {
    topes: await leerTopesPromo(db),
    gerentes: gerentes.map((g) => ({
      agenteId: g.agente_id,
      nombre: g.nombre ?? '',
      moneda: g.moneda,
      cargado: Number(g.cargado),
      retirado: Number(g.retirado),
      dado: Number(g.dado),
      disponible: Number(g.disponible),
      entregas: Number(g.entregas),
    })),
    movimientos: movimientos.map((m) => ({
      id: m.id,
      agenteId: m.agente_id,
      gerente: m.gerente ?? '',
      concepto: m.concepto,
      monto: Number(m.monto),
      moneda: m.moneda,
      personaId: m.persona_id,
      personaTipo: m.persona_tipo,
      persona: m.persona,
      motivo: m.motivo,
      prueba: m.prueba.startsWith('foto:') ? 'foto' : m.prueba,
      fotoClave: m.prueba.startsWith('foto:') ? m.prueba.slice(5) : null,
      autor: m.autor_id,
      creadoEn: m.creado_en,
    })),
    alertas: alertas.map((x) => ({
      id: x.id,
      detalle: x.detalle,
      personaId: x.cliente_id ?? x.conductor_id,
      creadoEn: x.creado_en,
    })),
  };
}
