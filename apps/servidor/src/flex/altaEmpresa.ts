import { patronLike } from '../limitesD1';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  ERRATA_CORREO,
  correoCanonico,
  correoSinErrata,
  enmascararCorreo,
  enmascararTelefono,
  telefonoCanonico,
} from '@tumbite/compartido';
import { enviarCorreo } from '../correo';
import { nuevoToken, sha256 } from '../cripto';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { type ActorFlex, actorDeEmpresa, nuevoIdFlex, sentenciaAuditoria } from './autorizacion';
import {
  DIAS_INVITACION,
  esquemaCentro,
  esquemaEmpresa,
  filaEmpresa,
  sitioFlex,
  soloPersona,
} from './empresas';

/**
 * C-FLEX-ALTA-POR-EQUIPO (21 dic 2026, orden de Richard para una importadora de China) — todos los países.
 *
 * El equipo de Divoox crea la cuenta de una empresa de un tercero (empresa, su primer centro y su
 * dueño) y le entrega la propiedad con una invitación por correo. El enlace sirve para poner la clave
 * (crear la cuenta) o para entrar con la que ya tiene, y deja a esa persona de dueño. El mismo camino
 * pasa la propiedad a otra persona (lo pide el equipo o el dueño de hoy).
 *
 * Reglas (las de C-FLEX-INVITACIONES, más una):
 * - Nadie del equipo queda de miembro de la empresa: mientras nadie acepta, `dueno_id` guarda a quien
 *   la creó (la columna no admite vacío), pero el acceso sigue siendo SOLO por `empresa_miembros`.
 * - Token aleatorio de 32 bytes que viaja solo por correo; en la base, su SHA-256. Vence en 7 días,
 *   sirve una vez, se revoca al mandar otro y al revocarla.
 * - Se acepta con sesión y con el MISMO correo (escrito de cualquier forma: se comparan canónicos).
 *   Abrir el enlace que llegó a ese buzón prueba que el correo es suyo: al aceptar, el correo queda
 *   confirmado. Así una empresa de afuera (China) entra sin código por SMS a su celular.
 * - Al pasar la propiedad, el dueño anterior queda en el equipo con el rol «operaciones».
 * - Todo queda en la auditoría de la empresa y en la del equipo.
 */

/** Rutas del equipo interno (se montan en /datos). */
export const flexAltaAdmin = new Hono<{ Bindings: Env; Variables: Variables }>();
/** Rutas de la invitación de dueño y del traspaso por el dueño (se montan en /datos/v1/flex). */
export const flexDueno = new Hono<{ Bindings: Env; Variables: Variables }>();

const ADMIN = '/admin/flex/empresas';

const ZONA_HORARIA: Record<string, string> = {
  VE: 'America/Caracas',
  CO: 'America/Bogota',
  MX: 'America/Mexico_City',
  US: 'America/New_York',
};

const esquemaDueno = z.object({
  nombre: z.string().trim().min(2).max(120),
  correo: z.email().max(254).refine(correoSinErrata, ERRATA_CORREO),
});
/**
 * C-FLEX-DUENO-CUENTA-EXISTENTE (22 dic 2026): el dueño puede ser una cuenta que ya existe. Llega solo
 * su id; el nombre y el correo los toma el servidor de la cuenta (nadie los copia a mano).
 */
const esquemaDuenoCuenta = z.object({ cuentaId: z.string().trim().min(6).max(64) });
const esquemaAlta = z.object({
  empresa: esquemaEmpresa,
  centro: esquemaCentro.omit({ pais: true, zonaHoraria: true }).extend({
    zonaHoraria: z.string().trim().min(3).max(64).optional(),
  }),
  dueno: z.union([esquemaDuenoCuenta, esquemaDueno]),
  /** El correo de la EMPRESA (avisos y soporte). Nunca es el de recuperación de la cuenta del dueño. */
  correoEmpresa: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.union([z.literal(''), z.email().max(254).refine(correoSinErrata, ERRATA_CORREO)]))
    .default(''),
  idioma: z.enum(['es', 'en']).default('es'),
});
const esquemaTraspaso = esquemaDueno.extend({ idioma: z.enum(['es', 'en']).default('es') });

type FilaInvitacionDueno = {
  id: string;
  empresa_id: string;
  correo: string;
  nombre: string;
  motivo: 'alta' | 'traspaso';
  idioma: string;
  estado: 'pendiente' | 'aceptada' | 'revocada';
  expira_en: string;
  empresa: string;
};

const ahoraSql = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const vencida = (f: { expira_en: string }) => f.expira_en < ahoraSql();

function auditoriaAdmin(
  db: D1Database,
  actorId: string,
  accion: string,
  objeto: string,
  despues: unknown,
): D1PreparedStatement {
  return db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, NULL, ?)',
    )
    .bind(actorId, accion, objeto, JSON.stringify(despues ?? null));
}

/** El correo con el enlace de dueño, en el idioma pedido. */
async function mandarInvitacionDueno(
  env: Env,
  p: {
    correo: string;
    nombre: string;
    empresa: string;
    token: string;
    idioma: 'es' | 'en';
    motivo: 'alta' | 'traspaso';
  },
) {
  const enlace = `${sitioFlex(env)}/panel/business/owner/${p.token}`;
  const en = p.idioma === 'en';
  const saludo = p.nombre.split(/\s+/)[0] ?? '';
  const asunto = en
    ? p.motivo === 'alta'
      ? `Your ${p.empresa} account on Divoox Flex is ready`
      : `You are now invited to own ${p.empresa} on Divoox Flex`
    : p.motivo === 'alta'
      ? `La cuenta de ${p.empresa} en Divoox Flex está lista`
      : `Te invitan a ser dueño de ${p.empresa} en Divoox Flex`;
  const texto = en
    ? `Hi ${saludo},\n\nThe Divoox team set up the ${p.empresa} account on Divoox Flex and named you its owner. Open this link to set your password (or sign in with the one you already have) and take over the account. It works once and expires in ${DIAS_INVITACION} days:\n\n${enlace}\n\nFrom there you can upload your shipments, print the labels and follow every package to the door.\n\nIf you weren't expecting this, you can ignore this email.`
    : `Hola, ${saludo}.\n\nEl equipo de Divoox creó la cuenta de ${p.empresa} en Divoox Flex y te nombró su dueño. Abre este enlace para poner tu clave (o entra con la que ya tienes) y quedarte con la cuenta. Sirve una sola vez y vence en ${DIAS_INVITACION} días:\n\n${enlace}\n\nDesde ahí cargas tus envíos, imprimes las etiquetas y sigues cada paquete hasta la puerta.\n\nSi no esperabas este correo, puedes ignorarlo.`;
  return enviarCorreo(env, { de: 'hola', para: p.correo, idioma: p.idioma, asunto, texto });
}

/**
 * Crea (o renueva) la invitación de dueño de una empresa: revoca la pendiente, guarda la huella del
 * token nuevo y deja la auditoría. Devuelve las sentencias y el token (que solo viaja por correo).
 */
async function sentenciasInvitacionDueno(
  db: D1Database,
  p: {
    empresaId: string;
    correo: string;
    nombre: string;
    motivo: 'alta' | 'traspaso';
    idioma: 'es' | 'en';
    emisorId: string;
  },
) {
  const token = nuevoToken();
  const id = nuevoIdFlex();
  const sentencias = [
    db
      .prepare(
        "UPDATE empresa_invitaciones_dueno SET estado = 'revocada', revocada_en = datetime('now') WHERE empresa_id = ? AND estado = 'pendiente'",
      )
      .bind(p.empresaId),
    db
      .prepare(
        `INSERT INTO empresa_invitaciones_dueno (id, empresa_id, correo, nombre, motivo, idioma, token_hash, expira_en, emisor_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', '+${DIAS_INVITACION} days'), ?)`,
      )
      .bind(
        id,
        p.empresaId,
        p.correo,
        p.nombre,
        p.motivo,
        p.idioma,
        await sha256(token),
        p.emisorId,
      ),
    sentenciaAuditoria(
      db,
      { empresaId: p.empresaId, actorId: p.emisorId, actorTipo: 'usuario' },
      'dueno.invitar',
      id,
      { correo: p.correo, motivo: p.motivo },
    ),
  ];
  return { id, token, sentencias };
}

/** La cuenta que el equipo eligió como dueño: tiene que existir y estar activa. */
async function cuentaParaDueno(db: D1Database, cuentaId: string) {
  const u = await db
    .prepare('SELECT id, nombre, correo, activo FROM usuarios WHERE id = ?')
    .bind(cuentaId)
    .first<{ id: string; nombre: string; correo: string; activo: number }>();
  if (!u) throw new ErrorDatos('Esa cuenta de Divoox no existe.', 'dueno', 404);
  if (!u.activo)
    throw new ErrorDatos('Esa cuenta de Divoox está apagada. Elige otra.', 'dueno', 409);
  return u;
}

async function empresaParaAdmin(db: D1Database, id: string) {
  const e = await db
    .prepare('SELECT * FROM empresas WHERE id = ?')
    .bind(id)
    .first<Record<string, unknown>>();
  if (!e) throw new ErrorDatos('Esa empresa no existe.', undefined, 404);
  return e;
}

// ───────────────────────────── Equipo interno ─────────────────────────────

/**
 * C-FLEX-DUENO-CUENTA-EXISTENTE: buscar la cuenta que será dueña, por su correo, su celular o su
 * nombre. Devuelve pocas, con el correo y el celular enmascarados: el equipo la reconoce y la elige,
 * sin ver ni copiar sus datos.
 */
flexAltaAdmin.get(`${ADMIN}/cuentas`, async (c) => {
  exigir(c, 'admin');
  const q = (c.req.query('q') ?? '').trim();
  if (q.length < 3) return c.json({ cuentas: [] });
  const db = base(c);
  const tel = /^[+\d\s().-]+$/.test(q) ? telefonoCanonico(q) : null;
  const filas = q.includes('@')
    ? await db
        .prepare(
          `SELECT id, nombre, correo, telefono, rol FROM usuarios
           WHERE activo = 1 AND (correo = ? COLLATE NOCASE OR correo_canonico = ?) LIMIT 5`,
        )
        .bind(q, correoCanonico(q))
        .all<FilaCuenta>()
    : tel
      ? await db
          .prepare(
            `SELECT id, nombre, correo, telefono, rol FROM usuarios
             WHERE activo = 1 AND telefono_canonico = ? LIMIT 5`,
          )
          .bind(tel)
          .all<FilaCuenta>()
      : await cuentasPorNombre(db, q);
  return c.json({
    cuentas: filas.results.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      correo: enmascararCorreo(f.correo),
      telefono: enmascararTelefono(f.telefono),
      rol: f.rol,
    })),
  });
});
type FilaCuenta = {
  id: string;
  nombre: string;
  correo: string;
  telefono: string | null;
  rol: string;
};

/** Sin acentos ni mayúsculas, para comparar nombres («JOSE» encuentra a «José»). */
const sinAcentos = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * Por nombre: la base no compara acentos, así que cada palabra va con sus vocales y letras con tilde
 * como comodín de una letra («_»), y después se filtra aquí sin acentos. Todas las palabras cuentan.
 */
async function cuentasPorNombre(db: D1Database, q: string) {
  const palabras = sinAcentos(q)
    .replace(/[%_\\]/g, '')
    .split(/\s+/)
    .filter((p) => p.length >= 2)
    .slice(0, 4);
  if (!palabras.length) return { results: [] as FilaCuenta[] };
  const patrones = palabras.map((p) =>
    patronLike(p.replace(/[aeiouñn]/g, '_'), 'contiene', { escapar: false }),
  );
  const r = await db
    .prepare(
      `SELECT id, nombre, correo, telefono, rol FROM usuarios
       WHERE activo = 1 AND ${patrones.map(() => 'nombre LIKE ?').join(' AND ')} LIMIT 40`,
    )
    .bind(...patrones)
    .all<FilaCuenta>();
  const results = r.results
    .filter((f) => palabras.every((p) => sinAcentos(f.nombre).includes(p)))
    .sort((x, y) => x.nombre.localeCompare(y.nombre))
    .slice(0, 8);
  return { results };
}

/** Las empresas de Flex, con su dueño de hoy y la invitación de dueño pendiente. */
flexAltaAdmin.get(ADMIN, async (c) => {
  exigir(c, 'admin');
  const q = (c.req.query('q') ?? '').trim().slice(0, 80);
  const db = base(c);
  const { results } = await db
    .prepare(
      `SELECT e.id, e.nombre, e.razon_social, e.pais, e.estado, e.numero_fiscal, e.creado_en,
         (SELECT u.nombre FROM empresa_miembros m JOIN usuarios u ON u.id = m.usuario_id
           WHERE m.empresa_id = e.id AND m.rol = 'dueno' AND m.estado = 'activo' LIMIT 1) AS dueno,
         (SELECT u.correo FROM empresa_miembros m JOIN usuarios u ON u.id = m.usuario_id
           WHERE m.empresa_id = e.id AND m.rol = 'dueno' AND m.estado = 'activo' LIMIT 1) AS dueno_correo,
         (SELECT i.correo FROM empresa_invitaciones_dueno i
           WHERE i.empresa_id = e.id AND i.estado = 'pendiente' ORDER BY i.creado_en DESC LIMIT 1) AS invitado,
         (SELECT i.expira_en FROM empresa_invitaciones_dueno i
           WHERE i.empresa_id = e.id AND i.estado = 'pendiente' ORDER BY i.creado_en DESC LIMIT 1) AS invitado_vence,
         (SELECT COUNT(*) FROM empresa_centros ce WHERE ce.empresa_id = e.id AND ce.estado = 'activo') AS centros,
         (SELECT ce.ciudad FROM empresa_centros ce WHERE ce.empresa_id = e.id AND ce.estado = 'activo'
           ORDER BY ce.creado_en LIMIT 1) AS ciudad
       FROM empresas e
       WHERE (?1 = '' OR e.nombre LIKE ?2 OR e.razon_social LIKE ?2 OR e.numero_fiscal LIKE ?2)
       ORDER BY e.creado_en DESC LIMIT 200`,
    )
    // C-LIMITES-D1: el patrón LIKE sale medido (D1 rechaza más de 50 bytes).
    .bind(q, q ? patronLike(q.replace(/[%_]/g, ''), 'contiene', { escapar: false }) : '')
    .all<Record<string, unknown>>();
  return c.json({
    empresas: results.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      razonSocial: f.razon_social,
      pais: f.pais,
      estado: f.estado,
      numeroFiscal: f.numero_fiscal ?? '',
      creadoEn: f.creado_en,
      dueno: f.dueno ? { nombre: f.dueno, correo: f.dueno_correo } : null,
      invitacion: f.invitado
        ? {
            correo: f.invitado,
            venceEn: f.invitado_vence,
            vencida: vencida({ expira_en: String(f.invitado_vence) }),
          }
        : null,
      centros: Number(f.centros ?? 0),
      ciudad: f.ciudad ?? null,
    })),
  });
});

/** Ficha de una empresa para el equipo: datos, centros, equipo y el historial de invitaciones de dueño. */
flexAltaAdmin.get(`${ADMIN}/:eid`, async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const e = await empresaParaAdmin(db, c.req.param('eid'));
  const [centros, miembros, invitaciones] = await Promise.all([
    db
      .prepare(
        'SELECT id, nombre, direccion, ciudad, lat, lng, estado FROM empresa_centros WHERE empresa_id = ? ORDER BY creado_en',
      )
      .bind(e.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT m.usuario_id, m.rol, m.estado, u.nombre, u.correo FROM empresa_miembros m
         JOIN usuarios u ON u.id = m.usuario_id WHERE m.empresa_id = ? ORDER BY m.desde`,
      )
      .bind(e.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        // C-FLEX-DUENO-CUENTA-EXISTENTE: si el correo invitado ya tiene cuenta en Divoox (la ficha no
        // dice «cuenta nueva» de quien ya la tiene; al aceptar entra con su sesión de siempre).
        `SELECT i.id, i.correo, i.nombre, i.motivo, i.estado, i.expira_en, i.aceptada_en, i.creado_en,
                EXISTS (SELECT 1 FROM usuarios u WHERE u.correo = i.correo COLLATE NOCASE) AS cuenta_existe
         FROM empresa_invitaciones_dueno i WHERE i.empresa_id = ? ORDER BY i.creado_en DESC LIMIT 20`,
      )
      .bind(e.id)
      .all<Record<string, unknown>>(),
  ]);
  return c.json({
    // C-FLEX-DUENO-CUENTA-EXISTENTE: el equipo ve también el correo de la empresa.
    empresa: { ...filaEmpresa(e), correoEmpresa: String(e.correo ?? '') },
    centros: centros.results,
    miembros: miembros.results.map((m) => ({
      usuarioId: m.usuario_id,
      nombre: m.nombre,
      correo: m.correo,
      rol: m.rol,
      estado: m.estado,
    })),
    invitaciones: invitaciones.results.map((i) => ({
      id: i.id,
      correo: i.correo,
      nombre: i.nombre,
      motivo: i.motivo,
      cuentaExiste: Boolean(i.cuenta_existe),
      estado:
        i.estado === 'pendiente' && vencida({ expira_en: String(i.expira_en) })
          ? 'vencida'
          : i.estado,
      venceEn: i.expira_en,
      aceptadaEn: i.aceptada_en,
      creadoEn: i.creado_en,
    })),
  });
});

/** Crear la empresa de un tercero: empresa + primer centro + invitación de dueño, en un solo lote. */
flexAltaAdmin.post(ADMIN, async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaAlta);
  const db = base(c);
  // C-FLEX-DUENO-CUENTA-EXISTENTE: con una cuenta elegida, su nombre y su correo salen de la cuenta.
  const cuenta = 'cuentaId' in d.dueno ? await cuentaParaDueno(db, d.dueno.cuentaId) : null;
  const correo = cuenta ? cuenta.correo : 'correo' in d.dueno ? d.dueno.correo.trim() : '';
  const nombreDueno = cuenta ? cuenta.nombre : 'nombre' in d.dueno ? d.dueno.nombre : '';
  // Una misma empresa no se crea dos veces por doble toque: el mismo número fiscal y país ya existe.
  const fiscal = d.empresa.numeroFiscal.replace(/\s/g, '').toUpperCase();
  if (fiscal) {
    const ya = await db
      .prepare(
        "SELECT id, nombre FROM empresas WHERE pais = ? AND numero_fiscal = ? AND estado <> 'cerrada'",
      )
      .bind(d.empresa.pais, fiscal)
      .first<{ id: string; nombre: string }>();
    if (ya)
      throw new ErrorDatos(
        `Ya existe una empresa con ese número fiscal: ${ya.nombre}. Ábrela y pásale la propiedad desde su ficha.`,
        'numeroFiscal',
        409,
        'empresa_ya_existe',
      );
  }
  const id = nuevoIdFlex();
  const centroId = nuevoIdFlex();
  const inv = await sentenciasInvitacionDueno(db, {
    empresaId: id,
    correo,
    nombre: nombreDueno,
    motivo: 'alta',
    idioma: d.idioma,
    emisorId: u.id,
  });
  const actor = { empresaId: id, actorId: u.id, actorTipo: 'usuario' as const };
  await db.batch([
    db
      .prepare(
        `INSERT INTO empresas (id, nombre, razon_social, pais, moneda, dueno_id,
           numero_fiscal, direccion_fiscal, representante, telefono, correo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        d.empresa.nombre,
        d.empresa.razonSocial,
        d.empresa.pais,
        d.empresa.moneda,
        u.id,
        fiscal,
        d.empresa.direccionFiscal,
        d.empresa.representante,
        d.empresa.telefono,
        d.correoEmpresa,
      ),
    db
      .prepare(
        `INSERT INTO empresa_centros (id, empresa_id, nombre, direccion, pais, ciudad, lat, lng, zona_horaria)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        centroId,
        id,
        d.centro.nombre,
        d.centro.direccion,
        d.empresa.pais,
        d.centro.ciudad,
        d.centro.lat ?? null,
        d.centro.lng ?? null,
        d.centro.zonaHoraria ?? ZONA_HORARIA[d.empresa.pais] ?? 'America/New_York',
      ),
    sentenciaAuditoria(db, actor, 'empresa.crear_por_equipo', id, {
      nombre: d.empresa.nombre,
      pais: d.empresa.pais,
    }),
    sentenciaAuditoria(db, actor, 'centro.crear', centroId, { nombre: d.centro.nombre }),
    ...inv.sentencias,
    auditoriaAdmin(db, u.id, 'flex.empresa.crear', id, {
      nombre: d.empresa.nombre,
      pais: d.empresa.pais,
      // Con una cuenta elegida, en la auditoría queda su id (no su correo).
      dueno: cuenta ? { cuentaId: cuenta.id } : correo,
    }),
  ]);
  const envio = await mandarInvitacionDueno(c.env, {
    correo,
    nombre: nombreDueno,
    empresa: d.empresa.nombre,
    token: inv.token,
    idioma: d.idioma,
    motivo: 'alta',
  });
  return c.json(
    {
      empresa: { id, nombre: d.empresa.nombre },
      centroId,
      invitacionId: inv.id,
      correoEnviado: envio.ok,
    },
    201,
  );
});

/** Pasar la propiedad (o mandar de nuevo la invitación de dueño, con un enlace nuevo). */
flexAltaAdmin.post(`${ADMIN}/:eid/dueno`, async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaTraspaso);
  const db = base(c);
  const e = await empresaParaAdmin(db, c.req.param('eid'));
  if (e.estado === 'cerrada') throw new ErrorDatos('Esa empresa está cerrada.', undefined, 409);
  const tieneDueno = await db
    .prepare(
      "SELECT 1 FROM empresa_miembros WHERE empresa_id = ? AND rol = 'dueno' AND estado = 'activo'",
    )
    .bind(e.id)
    .first();
  const motivo = tieneDueno ? 'traspaso' : 'alta';
  const inv = await sentenciasInvitacionDueno(db, {
    empresaId: String(e.id),
    correo: d.correo,
    nombre: d.nombre,
    motivo,
    idioma: d.idioma,
    emisorId: u.id,
  });
  await db.batch([
    ...inv.sentencias,
    auditoriaAdmin(db, u.id, 'flex.empresa.invitar_dueno', String(e.id), {
      correo: d.correo,
      motivo,
    }),
  ]);
  const envio = await mandarInvitacionDueno(c.env, {
    correo: d.correo,
    nombre: d.nombre,
    empresa: String(e.nombre),
    token: inv.token,
    idioma: d.idioma,
    motivo,
  });
  return c.json({ invitacionId: inv.id, motivo, correoEnviado: envio.ok }, 201);
});

/**
 * Mandar de nuevo la invitación de dueño pendiente (o vencida), con un enlace nuevo, a la misma
 * persona. El panel no ve el correo completo (va enmascarado): por eso el servidor lo toma de la
 * invitación guardada y nadie tiene que volver a escribirlo.
 */
flexAltaAdmin.post(`${ADMIN}/:eid/dueno/reenviar`, async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ idioma: z.enum(['es', 'en']).optional() }));
  const db = base(c);
  const e = await empresaParaAdmin(db, c.req.param('eid'));
  if (e.estado === 'cerrada') throw new ErrorDatos('Esa empresa está cerrada.', undefined, 409);
  const previa = await db
    .prepare(
      `SELECT correo, nombre, motivo, idioma FROM empresa_invitaciones_dueno
       WHERE empresa_id = ? AND estado = 'pendiente' ORDER BY creado_en DESC LIMIT 1`,
    )
    .bind(e.id)
    .first<{ correo: string; nombre: string; motivo: 'alta' | 'traspaso'; idioma: string }>();
  if (!previa)
    throw new ErrorDatos(
      'Esta empresa no tiene una invitación de dueño pendiente. Usa «Pasar la propiedad».',
      undefined,
      404,
    );
  const idioma = d.idioma ?? (previa.idioma === 'en' ? 'en' : 'es');
  const inv = await sentenciasInvitacionDueno(db, {
    empresaId: String(e.id),
    correo: previa.correo,
    nombre: previa.nombre,
    motivo: previa.motivo,
    idioma,
    emisorId: u.id,
  });
  await db.batch([
    ...inv.sentencias,
    auditoriaAdmin(db, u.id, 'flex.empresa.reenviar_dueno', String(e.id), {
      correo: previa.correo,
      motivo: previa.motivo,
    }),
  ]);
  const envio = await mandarInvitacionDueno(c.env, {
    correo: previa.correo,
    nombre: previa.nombre,
    empresa: String(e.nombre),
    token: inv.token,
    idioma,
    motivo: previa.motivo,
  });
  return c.json({ invitacionId: inv.id, motivo: previa.motivo, correoEnviado: envio.ok }, 201);
});

/** Revocar la invitación de dueño pendiente. */
flexAltaAdmin.delete(`${ADMIN}/:eid/dueno`, async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const e = await empresaParaAdmin(db, c.req.param('eid'));
  const r = await db
    .prepare(
      "UPDATE empresa_invitaciones_dueno SET estado = 'revocada', revocada_en = datetime('now') WHERE empresa_id = ? AND estado = 'pendiente'",
    )
    .bind(e.id)
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos('No hay una invitación de dueño pendiente.', undefined, 404);
  await db.batch([
    sentenciaAuditoria(
      db,
      { empresaId: String(e.id), actorId: u.id, actorTipo: 'usuario' },
      'dueno.revocar',
      String(e.id),
    ),
    auditoriaAdmin(db, u.id, 'flex.empresa.revocar_dueno', String(e.id), null),
  ]);
  return c.json({ ok: true });
});

// ───────────────────────────── La persona invitada ─────────────────────────────

async function invitacionDueno(db: D1Database, token: string): Promise<FilaInvitacionDueno> {
  const f = await db
    .prepare(
      `SELECT i.id, i.empresa_id, i.correo, i.nombre, i.motivo, i.idioma, i.estado, i.expira_en, e.nombre AS empresa
       FROM empresa_invitaciones_dueno i JOIN empresas e ON e.id = i.empresa_id WHERE i.token_hash = ?`,
    )
    .bind(await sha256(token))
    .first<FilaInvitacionDueno>();
  if (!f) throw new ErrorDatos('Esta invitación no existe o ya no sirve.', undefined, 404);
  return f;
}

/**
 * Qué dice la invitación. Sin sesión: el token solo lo tiene quien recibió el correo, así que se le
 * dice su correo y si ya tiene cuenta (para mostrarle «pon tu clave» o «entra»).
 */
flexDueno.get('/invitacion-dueno/:token', async (c) => {
  const db = base(c);
  const f = await invitacionDueno(db, c.req.param('token'));
  const u = c.get('usuario');
  const cuenta = await db
    .prepare('SELECT 1 FROM usuarios WHERE correo = ? OR correo_canonico = ? LIMIT 1')
    .bind(f.correo, correoCanonico(f.correo))
    .first();
  return c.json({
    invitacion: {
      empresa: f.empresa,
      correo: f.correo,
      nombre: f.nombre,
      motivo: f.motivo,
      idioma: f.idioma,
      estado: f.estado === 'pendiente' && vencida(f) ? 'vencida' : f.estado,
      cuentaExiste: Boolean(cuenta),
      correoCoincide: u ? correoCanonico(u.correo) === correoCanonico(f.correo) : null,
    },
  });
});

/** Aceptar: sesión + mismo correo + pendiente + sin vencer. Uso único, en un solo lote. */
flexDueno.post('/invitacion-dueno/:token/aceptar', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const f = await invitacionDueno(db, c.req.param('token'));
  if (f.estado !== 'pendiente')
    throw new ErrorDatos('Esta invitación ya se usó o fue revocada.', undefined, 410);
  if (vencida(f))
    throw new ErrorDatos('Esta invitación venció. Pide al equipo de Divoox otra.', undefined, 410);
  if (correoCanonico(u.correo) !== correoCanonico(f.correo))
    throw new ErrorDatos(
      `Esta invitación es para ${f.correo}. Entra con esa cuenta.`,
      undefined,
      403,
    );
  // Cada paso del lote solo corre si ESTA persona acaba de tomar la invitación (uso único).
  const tomada =
    "EXISTS (SELECT 1 FROM empresa_invitaciones_dueno WHERE id = ? AND estado = 'aceptada' AND aceptada_por = ?)";
  const actor = { empresaId: f.empresa_id, actorId: u.id, actorTipo: 'usuario' as const };
  const r = await db.batch([
    db
      .prepare(
        "UPDATE empresa_invitaciones_dueno SET estado = 'aceptada', aceptada_por = ?, aceptada_en = datetime('now') WHERE id = ? AND estado = 'pendiente'",
      )
      .bind(u.id, f.id),
    // El enlace llegó a este buzón: el correo queda confirmado (sin código por SMS).
    db
      .prepare(
        `UPDATE usuarios SET correo_confirmado_en = COALESCE(correo_confirmado_en, datetime('now'))
         WHERE id = ? AND ${tomada}`,
      )
      .bind(u.id, f.id, u.id),
    // El dueño anterior sigue en el equipo, como operaciones.
    db
      .prepare(
        `UPDATE empresa_miembros SET rol = 'operaciones', actualizado_en = datetime('now')
         WHERE empresa_id = ? AND rol = 'dueno' AND usuario_id <> ? AND ${tomada}`,
      )
      .bind(f.empresa_id, u.id, f.id, u.id),
    db
      .prepare(
        `INSERT INTO empresa_miembros (empresa_id, usuario_id, rol) SELECT ?, ?, 'dueno' WHERE ${tomada}
         ON CONFLICT(empresa_id, usuario_id) DO UPDATE SET rol = 'dueno', estado = 'activo', actualizado_en = datetime('now')`,
      )
      .bind(f.empresa_id, u.id, f.id, u.id),
    db
      .prepare(
        `UPDATE empresas SET dueno_id = ?, actualizado_en = datetime('now') WHERE id = ? AND ${tomada}`,
      )
      .bind(u.id, f.empresa_id, f.id, u.id),
    sentenciaAuditoria(db, actor, 'dueno.aceptar', f.id, { motivo: f.motivo }),
  ]);
  if (!r[0]?.meta.changes) throw new ErrorDatos('Esta invitación ya se usó.', undefined, 410);
  return c.json({ ok: true, empresaId: f.empresa_id, rol: 'dueno' });
});

/** El dueño de hoy pasa la propiedad a otra persona (le llega la misma invitación de dueño). */
flexDueno.post('/empresas/:id/dueno', async (c) => {
  const actor: ActorFlex = await actorDeEmpresa(c, c.req.param('id'));
  soloPersona(actor);
  if (actor.rol !== 'dueno')
    throw new ErrorDatos('Solo el dueño puede pasar la propiedad de la empresa.', undefined, 403);
  const d = await leerCuerpo(c, esquemaTraspaso);
  const db = base(c);
  if (correoCanonico(d.correo) === correoCanonico(exigir(c).correo))
    throw new ErrorDatos('Ya eres el dueño de esta empresa.', 'correo', 409);
  const e = await empresaParaAdmin(db, actor.empresaId);
  const inv = await sentenciasInvitacionDueno(db, {
    empresaId: actor.empresaId,
    correo: d.correo,
    nombre: d.nombre,
    motivo: 'traspaso',
    idioma: d.idioma,
    emisorId: actor.actorId,
  });
  await db.batch(inv.sentencias);
  const envio = await mandarInvitacionDueno(c.env, {
    correo: d.correo,
    nombre: d.nombre,
    empresa: String(e.nombre),
    token: inv.token,
    idioma: d.idioma,
    motivo: 'traspaso',
  });
  return c.json({ invitacionId: inv.id, correoEnviado: envio.ok }, 201);
});
