import { Hono } from 'hono';
import { z } from 'zod';
import {
  bancoVenezuela,
  documentoVenezuela,
  leerTelefono,
  nombrePropio,
  normalizarGrupoWhatsapp,
  telefonoCanonico,
  usaPagoMovil,
} from '@tumbite/compartido';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { type Variables, base, exigir } from './sesion';
import { pagoMovilDeQuienAtiende } from './pagoMovilQuienAtiende';
import { ErrorDatos, leerCuerpo } from './validar';
import { gerenteOficialDe } from './equipoAutomatico';
import { flotaDe } from './socioFlota';
import { operacionesParaElEquipo } from './gerentesOperaciones';
import { decidirUbicacionLider, ubicacionLiderDe } from './permisoUbicacionEquipo';
import {
  gerenteDeLaZona,
  grupoDeZona,
  grupoPublicoDeZona,
  leerEnlaceGrupo,
  sentenciaGrupoPublico,
  sentenciaGrupoZona,
} from './grupoZona';

export { normalizarGrupoWhatsapp };

/**
 * C-GERENTE-CONTACTO (6 dic 2026, Richard por Gerencia: «Tu Gerente de Zona», borrador aprobado tal
 * cual: «quedan aprobadas. Está espectacular») — todos los países; el pago móvil, solo donde el país
 * lo usa (Venezuela).
 *
 * - El Gerente de Zona carga una vez, en su panel («Datos para mi equipo», /panel/team-details), su
 *   teléfono, su WhatsApp, el enlace del grupo de WhatsApp del equipo, dónde vende saldo (dirección
 *   con su punto y horario) y cómo se le paga (pago móvil en Venezuela; en los demás países, lo que
 *   acepta en persona).
 * - Cada conductor ve a SU Gerente en Driver (GET /repartidor/mi-gerente): el del equipo al que
 *   pertenece; si no tiene equipo, el Gerente de su zona (el oficial, o el único). Sin Gerente: Soporte
 *   Divoox, nunca una tarjeta vacía.
 * - EL GRUPO SOLO LO VEN LOS CONDUCTORES DE LA ZONA DEL GERENTE: un conductor de otra zona (aunque siga
 *   en el equipo) no lo recibe nunca. Se filtra aquí, en el servidor; la app no decide.
 * - El aviso único «Completa los datos para tu equipo» le llega una sola vez a cada Gerente con datos
 *   vacíos (campana y celular), con el botón a su pantalla; queda registrado en `aviso_completar_en`.
 */
export const gerenteContacto = new Hono<{ Bindings: Env; Variables: Variables }>();

export const RUTA_DATOS_EQUIPO = '/panel/team-details';
export const FORMAS_PAGO_EN_PERSONA = ['efectivo', 'tarjeta', 'transferencia'] as const;
/** Días en que el conductor nuevo ve la tarjeta arriba en el inicio. */
export const DIAS_CONDUCTOR_NUEVO = 14;

const ERROR_GRUPO =
  'Ese enlace abre un chat, no un grupo. Pega el enlace de invitación del grupo (empieza con chat.whatsapp.com).';

type FilaContacto = {
  usuario_id: string;
  telefono: string | null;
  whatsapp: string | null;
  grupo_url: string | null;
  venta_direccion: string | null;
  venta_lat: number | null;
  venta_lng: number | null;
  venta_horario: string | null;
  pm_banco: string | null;
  pm_telefono: string | null;
  pm_documento: string | null;
  formas_pago: string | null;
  actualizado_en: string | null;
  atiende_operador_id: string | null;
};

type CargoZona = { usuario_id: string; zona_id: string; equipo_id: string; pais: string };

const COLS_CARGO = `g.usuario_id, g.zona_id, g.equipo_id, z.pais`;

async function cargoActivoDe(db: D1Database, usuarioId: string): Promise<CargoZona | null> {
  return db
    .prepare(
      `SELECT ${COLS_CARGO} FROM gerentes_zona g JOIN zonas z ON z.id = g.zona_id
        WHERE g.usuario_id = ? AND g.fin_en IS NULL`,
    )
    .bind(usuarioId)
    .first<CargoZona>();
}

const formasDe = (texto: string | null): string[] => {
  try {
    const v = JSON.parse(texto ?? '[]') as unknown;
    return Array.isArray(v)
      ? v.filter((x): x is string => (FORMAS_PAGO_EN_PERSONA as readonly string[]).includes(x))
      : [];
  } catch {
    return [];
  }
};

/** Lo que el Gerente ve de lo suyo en el panel. */
function datosPropios(f: FilaContacto | null) {
  return {
    telefono: f?.telefono ?? null,
    whatsapp: f?.whatsapp ?? null,
    grupoUrl: f?.grupo_url ?? null,
    venta: f?.venta_direccion
      ? {
          direccion: f.venta_direccion,
          lat: f.venta_lat,
          lng: f.venta_lng,
          horario: f.venta_horario,
        }
      : null,
    pagoMovil: f?.pm_banco
      ? { banco: f.pm_banco, telefono: f.pm_telefono, documento: f.pm_documento }
      : null,
    formasPago: formasDe(f?.formas_pago ?? null),
    actualizadoEn: f?.actualizado_en ?? null,
  };
}

/** ¿Le falta algo de lo que su equipo necesita? (el mismo criterio que usa el aviso del reloj) */
export const datosIncompletos = (f: FilaContacto | null, pais: string) =>
  !f?.whatsapp ||
  !f.venta_direccion ||
  (usaPagoMovil(pais) ? !f.pm_banco : !formasDe(f.formas_pago).length);

const contactoDe = (db: D1Database, usuarioId: string) =>
  db
    .prepare('SELECT * FROM gerente_contacto WHERE usuario_id = ?')
    .bind(usuarioId)
    .first<FilaContacto>();

// ── El Gerente, en su panel ─────────────────────────────────────────────────────────────────────

const telefonoOpcional = z.string().trim().max(30).nullish();

const esquemaDatos = z.object({
  telefono: telefonoOpcional,
  whatsapp: telefonoOpcional,
  grupoUrl: z.string().trim().max(300).nullish(),
  // C-GRUPOS-POR-PUBLICO: sin dar = no se tocan; vacío o null = se quitan.
  grupoClientesUrl: z.string().trim().max(300).nullish(),
  grupoComerciosUrl: z.string().trim().max(300).nullish(),
  venta: z
    .object({
      direccion: z.string().trim().min(3).max(200),
      lat: z.number().min(-90).max(90).nullish(),
      lng: z.number().min(-180).max(180).nullish(),
      horario: z.string().trim().max(120).nullish(),
    })
    .nullish(),
  pagoMovil: z
    .object({
      banco: z.string().trim().max(10),
      telefono: z.string().trim().max(30),
      documento: z.string().trim().max(20),
    })
    .nullish(),
  formasPago: z.array(z.enum(FORMAS_PAGO_EN_PERSONA)).max(3).nullish(),
});

const vacio = (t: string | null | undefined) => (t && t.trim() ? t.trim() : null);

function telefonoValido(t: string | null, pais: string, campo: string): string | null {
  if (!t) return null;
  if (!leerTelefono(t, pais).ok)
    throw new ErrorDatos('Ese número no parece un teléfono válido.', campo, 400);
  return t;
}

async function exigirCargo(c: Parameters<typeof base>[0]) {
  const u = exigir(c);
  const cargo = await cargoActivoDe(base(c), u.id);
  if (!cargo)
    throw new ErrorDatos(
      'Solo un Gerente de Zona puede cargar los datos para su equipo.',
      undefined,
      403,
    );
  return cargo;
}

async function respuestaPanel(db: D1Database, cargo: CargoZona) {
  const [contacto, zona, n] = await Promise.all([
    contactoDe(db, cargo.usuario_id),
    db
      .prepare('SELECT id, nombre, pais FROM zonas WHERE id = ?')
      .bind(cargo.zona_id)
      .first<{ id: string; nombre: string; pais: string }>(),
    db
      .prepare('SELECT COUNT(*) AS n FROM miembros_equipo WHERE equipo_id = ?')
      .bind(cargo.equipo_id)
      .first<{ n: number }>(),
  ]);
  // C-BIENVENIDA-GRUPO-ZONA: el Gerente de la zona ve en su casilla el grupo de la zona tal como está
  // (si el superadmin lo cambió, ve el nuevo).
  const datos = datosPropios(contacto);
  // C-GRUPOS-POR-PUBLICO: los grupos de clientes y de comercios de su zona (solo el Gerente de la zona).
  let gruposPublico: { clientes: string | null; comercios: string | null } | null = null;
  if ((await gerenteDeLaZona(db, cargo.zona_id)) === cargo.usuario_id) {
    const [g, cli, com] = await Promise.all([
      grupoDeZona(db, cargo.zona_id),
      grupoPublicoDeZona(db, cargo.zona_id, 'clientes'),
      grupoPublicoDeZona(db, cargo.zona_id, 'comercios'),
    ]);
    datos.grupoUrl = g?.url ?? null;
    gruposPublico = { clientes: cli?.url ?? null, comercios: com?.url ?? null };
  }
  return {
    zona,
    pagoMovilDelPais: usaPagoMovil(cargo.pais),
    conductores: Number(n?.n ?? 0),
    datos,
    gruposPublico,
    incompleto: datosIncompletos(contacto, cargo.pais),
    // C-CONTACTO-DE-ATENCION: quién puede atender en su lugar y a quién eligió.
    operadores: await operadoresParaAtencion(db, cargo.usuario_id),
    atiendeOperadorId: contacto?.atiende_operador_id ?? null,
  };
}

/**
 * C-CONTACTO-DE-ATENCION (15 dic 2026, orden de Richard por Gerencia) — todos los países. Quién atiende a
 * los conductores de una zona: el propio Gerente de Zona o uno de sus Gerentes de Operaciones activos
 * (en Valencia, Loriana Ortega, mientras José Martínez sigue siendo el Gerente de Zona). La tarjeta de
 * Driver y la bienvenida de Camila usan el nombre y el WhatsApp de esa persona con su cargo correcto.
 * Si el elegido se pausa, se quita o ya no es de ese Gerente, la atención vuelve sola al Gerente de Zona:
 * nunca una tarjeta con alguien que ya no atiende.
 */
export type Atencion = {
  cargo: 'zona' | 'operaciones';
  nombre: string;
  telefono: string | null;
  waDigitos: string | null;
};

/** Los Gerentes de Operaciones activos de un Gerente de Zona (quién puede ser su contacto de atención). */
export async function operadoresParaAtencion(db: D1Database, gerenteUsuarioId: string) {
  const { results } = await db
    .prepare(
      `SELECT o.id, o.nombre, o.telefono FROM gerentes_operaciones o JOIN agentes a ON a.id = o.agente_id
        WHERE a.usuario_id = ? AND o.estado = 'activo' ORDER BY o.nombre`,
    )
    .bind(gerenteUsuarioId)
    .all<{ id: string; nombre: string; telefono: string }>();
  return results;
}

async function atencionDe(
  db: D1Database,
  cargo: CargoZona,
  contacto: FilaContacto | null,
  zona: { nombre: string; telefono: string | null; whatsapp: string | null },
): Promise<Atencion> {
  const delGerente: Atencion = {
    cargo: 'zona',
    nombre: zona.nombre,
    telefono: zona.telefono,
    waDigitos: telefonoCanonico(zona.whatsapp, cargo.pais),
  };
  if (!contacto?.atiende_operador_id) return delGerente;
  const op = (await operadoresParaAtencion(db, cargo.usuario_id)).find(
    (o) => o.id === contacto.atiende_operador_id,
  );
  if (!op) return delGerente;
  return {
    cargo: 'operaciones',
    nombre: nombrePropio(op.nombre),
    telefono: op.telefono,
    waDigitos: telefonoCanonico(op.telefono, cargo.pais),
  };
}

/**
 * Elegir quién atiende (null = el propio Gerente de Zona). Una sola pieza para su panel y para el panel
 * de control; deja el antes y el después en la bitácora, sin avisar a nadie.
 */
export async function ponerContactoAtencion(
  db: D1Database,
  actorId: string,
  gerenteUsuarioId: string,
  operadorId: string | null,
) {
  if (operadorId) {
    const op = (await operadoresParaAtencion(db, gerenteUsuarioId)).find(
      (o) => o.id === operadorId,
    );
    if (!op)
      throw new ErrorDatos(
        'Ese Gerente de Operaciones no está activo en tu equipo.',
        'operadorId',
        409,
      );
  }
  const antes = await contactoDe(db, gerenteUsuarioId);
  await db.batch([
    db
      .prepare(
        `INSERT INTO gerente_contacto (usuario_id, atiende_operador_id, actualizado_en)
         VALUES (?1, ?2, datetime('now'))
         ON CONFLICT (usuario_id) DO UPDATE SET atiende_operador_id = ?2, actualizado_en = datetime('now')`,
      )
      .bind(gerenteUsuarioId, operadorId),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'gerente.contacto_atencion', ?, ?, ?)`,
      )
      .bind(
        actorId,
        `gerente:${gerenteUsuarioId}`,
        JSON.stringify({ operadorId: antes?.atiende_operador_id ?? null }),
        JSON.stringify({ operadorId }),
      ),
  ]);
}

gerenteContacto.put('/gerente-zona/contacto-atencion', async (c) => {
  const u = exigir(c);
  const cargo = await exigirCargo(c);
  const d = await leerCuerpo(
    c,
    z.object({ operadorId: z.string().trim().min(1).max(64).nullable() }),
  );
  const db = base(c);
  await ponerContactoAtencion(db, u.id, cargo.usuario_id, d.operadorId);
  return c.json(await respuestaPanel(db, cargo));
});

/** El equipo de Divoox elige quién atiende en la zona de un Gerente (desde el panel de control). */
gerenteContacto.put('/admin/agentes/:id/atencion', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({ operadorId: z.string().trim().min(1).max(64).nullable() }),
  );
  const db = base(c);
  const g = await db
    .prepare('SELECT usuario_id FROM agentes WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ usuario_id: string | null }>();
  if (!g?.usuario_id) throw new ErrorDatos('Ese Gerente de Zona no existe.', undefined, 404);
  await ponerContactoAtencion(db, u.id, g.usuario_id, d.operadorId);
  return c.json({
    operadores: await operadoresParaAtencion(db, g.usuario_id),
    atiendeOperadorId: (await contactoDe(db, g.usuario_id))?.atiende_operador_id ?? null,
    operaciones: await operacionesParaElEquipo(db, c.req.param('id')),
  });
});

gerenteContacto.get('/gerente-zona/datos-equipo', async (c) => {
  const cargo = await exigirCargo(c);
  return c.json(await respuestaPanel(base(c), cargo));
});

gerenteContacto.put('/gerente-zona/datos-equipo', async (c) => {
  const cargo = await exigirCargo(c);
  const db = base(c);
  const d = await leerCuerpo(c, esquemaDatos);
  const pais = cargo.pais;
  const telefono = telefonoValido(vacio(d.telefono), pais, 'telefono');
  const whatsapp = telefonoValido(vacio(d.whatsapp), pais, 'whatsapp');
  let grupo: string | null = null;
  if (vacio(d.grupoUrl)) {
    grupo = normalizarGrupoWhatsapp(d.grupoUrl);
    if (!grupo) throw new ErrorDatos(ERROR_GRUPO, 'grupoUrl', 400);
  }
  let pm: { banco: string; telefono: string; documento: string } | null = null;
  if (usaPagoMovil(pais) && d.pagoMovil) {
    if (!bancoVenezuela(d.pagoMovil.banco))
      throw new ErrorDatos('Elige tu banco de la lista.', 'pagoMovil.banco', 400);
    const tel = telefonoValido(vacio(d.pagoMovil.telefono), pais, 'pagoMovil.telefono');
    if (!tel)
      throw new ErrorDatos('Ese número no parece un teléfono válido.', 'pagoMovil.telefono', 400);
    const documento = documentoVenezuela(d.pagoMovil.documento);
    if (!documento)
      throw new ErrorDatos(
        'Escribe la cédula o el RIF con su letra, por ejemplo V-12345678.',
        'pagoMovil.documento',
        400,
      );
    pm = { banco: d.pagoMovil.banco, telefono: tel, documento };
  }
  const formas = usaPagoMovil(pais) ? [] : [...new Set(d.formasPago ?? [])];
  // C-BIENVENIDA-GRUPO-ZONA: si es el Gerente de la zona y cambió el grupo, ese es el grupo de la zona
  // (la bienvenida de Driver, de la app Divoox y de la web). Si no lo tocó, no pisa lo del superadmin.
  const esDeLaZona = (await gerenteDeLaZona(db, cargo.zona_id)) === cargo.usuario_id;
  const grupoAntes = esDeLaZona ? ((await grupoDeZona(db, cargo.zona_id))?.url ?? null) : null;
  if (esDeLaZona && grupo !== grupoAntes)
    await sentenciaGrupoZona(db, cargo.zona_id, grupo, 'gerente', cargo.usuario_id).run();
  // C-GRUPOS-POR-PUBLICO: el grupo de clientes y el de comercios, cada uno aparte.
  const otros = [
    ['clientes', d.grupoClientesUrl, 'grupoClientesUrl'],
    ['comercios', d.grupoComerciosUrl, 'grupoComerciosUrl'],
  ] as const;
  for (const [publico, texto, campo] of otros) {
    if (texto === undefined) continue;
    if (!esDeLaZona)
      throw new ErrorDatos('Solo el Gerente de la zona carga sus grupos.', campo, 403);
    const url = leerEnlaceGrupo(texto, campo);
    const antes = (await grupoPublicoDeZona(db, cargo.zona_id, publico))?.url ?? null;
    if (url !== antes)
      await sentenciaGrupoPublico(
        db,
        cargo.zona_id,
        publico,
        url,
        'gerente',
        cargo.usuario_id,
      ).run();
  }
  await db
    .prepare(
      `INSERT INTO gerente_contacto (usuario_id, telefono, whatsapp, grupo_url, venta_direccion, venta_lat,
         venta_lng, venta_horario, pm_banco, pm_telefono, pm_documento, formas_pago, actualizado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT (usuario_id) DO UPDATE SET telefono = excluded.telefono, whatsapp = excluded.whatsapp,
         grupo_url = excluded.grupo_url, venta_direccion = excluded.venta_direccion,
         venta_lat = excluded.venta_lat, venta_lng = excluded.venta_lng,
         venta_horario = excluded.venta_horario, pm_banco = excluded.pm_banco,
         pm_telefono = excluded.pm_telefono, pm_documento = excluded.pm_documento,
         formas_pago = excluded.formas_pago, actualizado_en = excluded.actualizado_en`,
    )
    .bind(
      cargo.usuario_id,
      telefono,
      whatsapp,
      grupo,
      d.venta?.direccion ?? null,
      d.venta?.lat ?? null,
      d.venta?.lng ?? null,
      vacio(d.venta?.horario) ?? null,
      pm?.banco ?? null,
      pm?.telefono ?? null,
      pm?.documento ?? null,
      formas.length ? JSON.stringify(formas) : null,
    )
    .run();
  return c.json(await respuestaPanel(db, cargo));
});

// ── El conductor, en Driver ─────────────────────────────────────────────────────────────────────

/** El Gerente de un conductor: el de su equipo; si no, el de su zona (el oficial o el único). */
async function gerenteDelConductor(
  db: D1Database,
  usuarioId: string,
  zonaConductor: string | null,
): Promise<CargoZona | null> {
  const propio = await cargoActivoDe(db, usuarioId);
  if (propio) return propio;
  const delEquipo = await db
    .prepare(
      `SELECT ${COLS_CARGO} FROM miembros_equipo m
         JOIN gerentes_zona g ON g.equipo_id = m.equipo_id AND g.fin_en IS NULL
         JOIN zonas z ON z.id = g.zona_id
        WHERE m.usuario_id = ? LIMIT 1`,
    )
    .bind(usuarioId)
    .first<CargoZona>();
  if (delEquipo) return delEquipo;
  if (!zonaConductor) return null;
  const { results } = await db
    .prepare(
      `SELECT ${COLS_CARGO} FROM gerentes_zona g JOIN zonas z ON z.id = g.zona_id
        WHERE g.zona_id = ? AND g.fin_en IS NULL LIMIT 20`,
    )
    .bind(zonaConductor)
    .all<CargoZona>();
  if (results.length === 1) return results[0] ?? null;
  if (!results.length) return null;
  const oficial = await gerenteOficialDe(db, zonaConductor);
  return results.find((r) => r.usuario_id === oficial) ?? null;
}

const iniciales = (nombre: string) =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

/**
 * El Gerente de un conductor con lo que se le puede mostrar: lo usan «Tu Gerente de Zona» en Driver y
 * la bienvenida de Camila (C-CAMILA-BIENVENIDA-GERENTE). El grupo del equipo sale SOLO si el conductor
 * es de la zona del Gerente (C-GERENTE-CONTACTO); nunca se elige en otro lado.
 */
export async function gerenteParaConductor(db: D1Database, usuarioId: string) {
  const yo = await db
    .prepare(
      `SELECT COALESCE(r.zona_id, u.zona_id) AS zona,
              u.creado_en > datetime('now', ?) AS nuevo
         FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
    )
    .bind(`-${DIAS_CONDUCTOR_NUEVO} days`, usuarioId)
    .first<{ zona: string | null; nuevo: number }>();
  const zona = yo?.zona ?? null;
  const nuevo = Number(yo?.nuevo ?? 0) === 1;
  const cargo = await gerenteDelConductor(db, usuarioId, zona);
  if (!cargo) return { nuevo, cargo: null } as const;
  const [persona, contacto, n] = await Promise.all([
    db
      .prepare('SELECT nombre, telefono FROM usuarios WHERE id = ?')
      .bind(cargo.usuario_id)
      .first<{ nombre: string; telefono: string | null }>(),
    contactoDe(db, cargo.usuario_id),
    db
      .prepare('SELECT COUNT(*) AS n FROM miembros_equipo WHERE equipo_id = ?')
      .bind(cargo.equipo_id)
      .first<{ n: number }>(),
  ]);
  const nombre = nombrePropio(persona?.nombre ?? '');
  const telefono = contacto?.telefono ?? persona?.telefono ?? null;
  const whatsapp = contacto?.whatsapp ?? persona?.telefono ?? null;
  const waDigitos = telefonoCanonico(whatsapp, cargo.pais);
  // C-CONTACTO-DE-ATENCION: quien atiende (el Gerente de Zona u otro de su equipo).
  const atencion = await atencionDe(db, cargo, contacto, { nombre, telefono, whatsapp });
  // C-GERENTE-CONTACTO: el grupo del equipo, SOLO para los conductores de la zona del Gerente.
  const mismaZona = zona !== null && zona.toUpperCase() === cargo.zona_id.toUpperCase();
  return {
    nuevo,
    cargo,
    contacto,
    nombre,
    telefono,
    waDigitos,
    atencion,
    conductores: Number(n?.n ?? 0),
    // C-BIENVENIDA-GRUPO-ZONA: el grupo de la zona manda; si no hay, el que dejó su Gerente.
    grupoUrl: mismaZona
      ? ((await grupoDeZona(db, cargo.zona_id))?.url ?? contacto?.grupo_url ?? null)
      : null,
  } as const;
}

gerenteContacto.get('/repartidor/mi-gerente', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const g = await gerenteParaConductor(db, u.id);
  const { nuevo, cargo } = g;
  // C-GERENTE-VE-CON-PERMISO: quién puede verlo en el mapa y qué decidió.
  const ubicacionLider = await ubicacionLiderDe(db, u.id);
  // C-FLEET-PARTNER-VISIBLE: «Tu flota: …» en Cuenta. Solo el conductor la ve, nunca el pasajero.
  const flota = await flotaDe(db, u.id).then((f) => (f ? { nombre: f.nombre } : null));
  if (!cargo)
    return c.json({ tipo: 'soporte' as const, nuevo, gerente: null, ubicacionLider, flota });
  const { contacto, atencion } = g;
  const { nombre, telefono, waDigitos } = atencion;
  // C-PAGO-MOVIL-QUIEN-ATIENDE: el pago móvil de quien atiende; si no tiene, el del Gerente de Zona.
  const pm = usaPagoMovil(cargo.pais) ? await pagoMovilDeQuienAtiende(db, cargo.usuario_id) : null;
  return c.json({
    tipo: 'gerente' as const,
    nuevo,
    ubicacionLider,
    flota,
    gerente: {
      nombre,
      iniciales: iniciales(nombre),
      // C-CONTACTO-DE-ATENCION: el cargo de quien se muestra («zona» u «operaciones»).
      cargo: atencion.cargo,
      esUsted: cargo.usuario_id === u.id,
      conductores: g.conductores,
      pais: cargo.pais,
      telefono,
      telefonoUrl: telefono ? `tel:${telefonoCanonico(telefono, cargo.pais) ?? telefono}` : null,
      whatsappUrl: waDigitos ? `https://wa.me/${waDigitos}` : null,
      grupoUrl: g.grupoUrl,
      venta: contacto?.venta_direccion
        ? {
            direccion: contacto.venta_direccion,
            lat: contacto.venta_lat,
            lng: contacto.venta_lng,
            horario: contacto.venta_horario,
          }
        : null,
      pagoMovil: pm
        ? {
            banco: pm.banco,
            bancoNombre: bancoVenezuela(pm.banco)?.nombre ?? null,
            telefono: pm.telefono,
            documento: pm.documento,
          }
        : null,
      formasPago: usaPagoMovil(cargo.pais) ? [] : formasDe(contacto?.formas_pago ?? null),
    },
  });
});

gerenteContacto.put('/repartidor/mi-gerente/ubicacion', async (c) => {
  const u = exigir(c, 'repartidor');
  const cuerpo = (await c.req.json().catch(() => null)) as { permitir?: unknown } | null;
  if (typeof cuerpo?.permitir !== 'boolean')
    throw new ErrorDatos('Dinos si lo permites o no.', 'permitir', 400);
  return c.json(await decidirUbicacionLider(base(c), u.id, cuerpo.permitir));
});

// ── El aviso único del reloj ────────────────────────────────────────────────────────────────────

/**
 * Una vez por hora: a cada Gerente con datos vacíos que todavía no recibió el aviso, se le marca
 * `aviso_completar_en` (en la misma sentencia que decide, para que nunca salga dos veces) y se le
 * manda a la campana y al celular, con el botón a «Datos para mi equipo». Hasta 50 por vuelta.
 */
export async function avisarCompletarDatos(env: Env, db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT g.usuario_id, z.pais FROM gerentes_zona g
         JOIN zonas z ON z.id = g.zona_id
         LEFT JOIN gerente_contacto c ON c.usuario_id = g.usuario_id
        WHERE g.fin_en IS NULL AND c.aviso_completar_en IS NULL
          AND (c.usuario_id IS NULL OR c.whatsapp IS NULL OR c.venta_direccion IS NULL
               OR (z.pais = 'VE' AND c.pm_banco IS NULL)
               OR (z.pais <> 'VE' AND c.formas_pago IS NULL))
        LIMIT 50`,
    )
    .all<{ usuario_id: string; pais: string }>();
  let avisados = 0;
  for (const g of results) {
    const r = await db
      .prepare(
        `INSERT INTO gerente_contacto (usuario_id, aviso_completar_en) VALUES (?, datetime('now'))
         ON CONFLICT (usuario_id) DO UPDATE SET aviso_completar_en = excluded.aviso_completar_en
          WHERE gerente_contacto.aviso_completar_en IS NULL`,
      )
      .bind(g.usuario_id)
      .run();
    if (!r.meta.changes) continue;
    avisados++;
    const pm = usaPagoMovil(g.pais);
    await notificar(env, db, { id: g.usuario_id, app: 'repartidor' }, (i) => ({
      titulo: i === 'es' ? 'Tu equipo te está buscando' : 'Your team is looking for you',
      cuerpo:
        i === 'es'
          ? pm
            ? 'Completa los datos para tu equipo: pago móvil, WhatsApp y dónde vendes saldo.'
            : 'Completa los datos para tu equipo: cómo te pagan, WhatsApp y dónde vendes saldo.'
          : pm
            ? 'Complete the details for your team: Pago Móvil, WhatsApp and where you sell balance.'
            : 'Complete the details for your team: how they pay you, WhatsApp and where you sell balance.',
      datos: { tipo: 'gerente_completar_datos', ruta: RUTA_DATOS_EQUIPO },
    })).catch((e: unknown) => console.error('gerente: aviso de completar datos', String(e)));
  }
  return { avisados };
}

export const TAREA_COMPLETAR_DATOS_GERENTE = {
  nombre: 'gerente_completar_datos',
  critica: false,
  cada: 'hora' as const,
  escriturasEsperadas: 50,
  correr: (env: Env, db: D1Database) => avisarCompletarDatos(env, db),
};
