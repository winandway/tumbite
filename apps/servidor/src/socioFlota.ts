import { telefonoCanonico } from '@tumbite/compartido';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { COMISION_FLOTA_PB } from './flotaComision';
import { entrarAlUnicoGerente } from './equipoAutomatico';
import {
  PARTICIPACION_SOCIO_PB,
  type ViaAlta,
  cobroSemanalEncendido,
  cuentasDeSemana,
  pasarARegimenFlota,
  quitarDeFlota,
  semanaFlota,
} from './flotaRegimen';
import { grupoFlotaSql } from './flotaVerificaciones';
import type { buscarEnSuperadmin } from './rutas/buscadorInterno';
import { ErrorDatos } from './validar';

/**
 * C-SOCIO-FLOTA (16 dic 2026, orden escrita de Richard por Gerencia: «Lo que necesitamos para él urgente
 * es el código QR, para que ya todas las personas que él inscriba vayan apareciéndole a él en su
 * equipo… le vamos a dejar libre que registre todos los que él quiera… moto carga, moto, de todo») —
 * todos los países (arranca en Venezuela, El Vigía).
 *
 * El Socio de Flota tiene su código, su enlace /join/<código> y su QR (la MISMA tubería de los códigos
 * de invitación). Quien se registra con ese código:
 * - queda en SU flota (`flota_socio`), para siempre y sin tope de cantidad, sea cual sea su vehículo;
 * - Y sigue siendo del Gerente de Zona de su ciudad, igual que hoy (`entrarAlUnicoGerente`, por la
 *   ciudad). No se le quita nada al Gerente: es una excepción escrita al «la ciudad es el código», no
 *   una línea con jefe (`LINEAS_CON_JEFE_ACTIVAS` sigue apagada).
 * - No es un referido: no da premio de invitación.
 *
 * El socio solo MIRA su flota: no aprueba verificaciones, no saca a nadie y no ve a nadie que no venga
 * de su código. Su participación (el 3 %) y el crédito semanal son la Fase 2 y no están aquí.
 */

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** El código se escribe como sea: se compara en mayúsculas y sin espacios ni signos. */
export const normalizarCodigo = (escrito: string) =>
  escrito
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

function codigoNuevo(nombre: string) {
  const base = nombre
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 6);
  const azar = Array.from(
    crypto.getRandomValues(new Uint8Array(4)),
    (b) => LETRAS[b % LETRAS.length],
  ).join('');
  return `${base || 'FLOTA'}${azar}`;
}

export type SocioDeCodigo = {
  id: string;
  codigo: string;
  nombre: string;
  zonaId: string;
  ciudad: string | null;
  usuarioId: string | null;
};

/** El socio dueño de un código (activo), o null. */
export async function socioDeCodigo(
  db: D1Database,
  escrito: string,
): Promise<SocioDeCodigo | null> {
  const codigo = normalizarCodigo(escrito);
  if (codigo.length < 4) return null;
  const s = await db
    .prepare(
      `SELECT s.id, s.codigo, s.nombre, s.zona_id, s.usuario_id, z.nombre AS ciudad
         FROM socios_flota s LEFT JOIN zonas z ON z.id = s.zona_id
        WHERE s.codigo = ? AND s.activo = 1`,
    )
    .bind(codigo)
    .first<{
      id: string;
      codigo: string;
      nombre: string;
      zona_id: string;
      usuario_id: string | null;
      ciudad: string | null;
    }>();
  return s
    ? {
        id: s.id,
        codigo: s.codigo,
        nombre: s.nombre,
        zonaId: s.zona_id,
        ciudad: s.ciudad,
        usuarioId: s.usuario_id,
      }
    : null;
}

async function auditar(
  db: D1Database,
  actorId: string,
  accion: string,
  objeto: string,
  despues: unknown,
) {
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, ?, ?, ?)',
    )
    .bind(actorId, accion, objeto, JSON.stringify(despues))
    .run();
}

/** El superadmin crea un Socio de Flota (persona y ciudad): nace con su código único. */
export async function crearSocioFlota(
  db: D1Database,
  p: { nombre: string; zonaId: string; autorId: string },
) {
  const zona = await db.prepare('SELECT id FROM zonas WHERE id = ?').bind(p.zonaId).first();
  if (!zona) throw new ErrorDatos('Esa ciudad no existe.', 'zonaId', 422);
  for (let i = 0; i < 6; i++) {
    const codigo = codigoNuevo(p.nombre);
    // El código no puede chocar con el de un equipo ni con el código personal de alguien.
    const choca = await db
      .prepare(
        `SELECT 1 FROM equipos WHERE codigo = ?1
         UNION ALL SELECT 1 FROM codigos_referido WHERE codigo = ?1 LIMIT 1`,
      )
      .bind(codigo)
      .first();
    if (choca) continue;
    const id = nuevoId();
    const r = await db
      .prepare(
        'INSERT OR IGNORE INTO socios_flota (id, nombre, zona_id, codigo, creado_por) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(id, p.nombre.trim(), p.zonaId, codigo, p.autorId)
      .run();
    if (r.meta.changes) {
      await auditar(db, p.autorId, 'socio_flota.crear', `socio_flota:${id}`, {
        nombre: p.nombre.trim(),
        zonaId: p.zonaId,
        codigo,
      });
      return { id, codigo };
    }
  }
  throw new ErrorDatos('No pudimos crear el código. Intenta de nuevo.', undefined, 503);
}

/** Une la cuenta de Divoox del socio (por su correo o su celular) para que entre a «Mi flota». */
export async function unirCuentaSocio(
  db: D1Database,
  p: { id: string; cuenta: string; autorId: string },
) {
  const socio = await db
    .prepare('SELECT id FROM socios_flota WHERE id = ?')
    .bind(p.id)
    .first<{ id: string }>();
  if (!socio) throw new ErrorDatos('Ese Fleet Partner ya no existe.', undefined, 404);
  const tel = telefonoCanonico(p.cuenta);
  const u = await db
    .prepare(
      `SELECT id, nombre FROM usuarios
        WHERE rol <> 'admin' AND activo = 1
          AND (correo = ?1 COLLATE NOCASE OR (?2 <> '' AND telefono_canonico = ?2))
        LIMIT 1`,
    )
    .bind(p.cuenta.trim(), tel ?? '')
    .first<{ id: string; nombre: string }>();
  if (!u)
    throw new ErrorDatos(
      'No encontramos esa cuenta. Tiene que estar registrada en Divoox con ese correo o celular.',
      'cuenta',
      404,
    );
  await db
    .prepare('UPDATE socios_flota SET usuario_id = ? WHERE id = ?')
    .bind(u.id, socio.id)
    .run();
  await auditar(db, p.autorId, 'socio_flota.cuenta', `socio_flota:${socio.id}`, {
    usuarioId: u.id,
  });
  return { usuarioId: u.id, nombre: u.nombre };
}

/** Los socios con su ciudad, su cuenta y cuántos conductores trajeron. */
export async function listarSocios(db: D1Database, sitio: string) {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.nombre, s.codigo, s.zona_id, s.activo, s.creado_en, s.usuario_id,
         z.nombre AS ciudad, u.nombre AS cuenta,
         (SELECT COUNT(*) FROM flota_socio f WHERE f.socio_id = s.id) AS conductores
         FROM socios_flota s LEFT JOIN zonas z ON z.id = s.zona_id
         LEFT JOIN usuarios u ON u.id = s.usuario_id
        ORDER BY s.creado_en DESC LIMIT 200`,
    )
    .all<Record<string, unknown>>();
  return results.map((r) => ({
    id: String(r.id),
    nombre: String(r.nombre),
    codigo: String(r.codigo),
    zonaId: String(r.zona_id),
    ciudad: String(r.ciudad ?? r.zona_id),
    activo: Number(r.activo) === 1,
    creadoEn: String(r.creado_en),
    cuenta: r.cuenta == null ? null : String(r.cuenta),
    conductores: Number(r.conductores),
    enlace: `${sitio}/join/${String(r.codigo)}`,
  }));
}

/** C-FLOTA-DUENO-MANEJA: lo que lee el dueño que escribe su propio código en Driver. */
export const MENSAJE_DUENO_CON_SU_CODIGO =
  'No puedes entrar a tu propia flota con tu código. Escríbele al equipo de Divoox para que te agregue.';

/**
 * Un conductor entra con el código de un socio: queda en su flota y, como siempre, con el Gerente de
 * Zona de su ciudad. La ciudad del socio es la suya mientras no tenga una ubicación real ni haya
 * elegido ciudad (como en las invitaciones de equipo).
 */
export async function entrarAFlota(
  env: Env | null,
  db: D1Database,
  usuarioId: string,
  socio: SocioDeCodigo,
  /** C-FLOTA-REGIMEN: por dónde entró (su código o el equipo desde el superadmin) y quién lo hizo. */
  alta: { via: ViaAlta; autorId: string | null } = { via: 'codigo', autorId: usuarioId },
) {
  // C-FLOTA-DUENO-MANEJA (26 dic 2026, Richard por Gerencia) — todos los países: el dueño de la flota
  // puede manejar dentro de ella, pero solo si lo agrega el equipo desde el superadmin (queda el autor
  // y la auditoría). Con su propio código no: se daría a sí mismo el crédito de la flota.
  const ya = await db
    .prepare('SELECT socio_id FROM flota_socio WHERE usuario_id = ?')
    .bind(usuarioId)
    .first<{ socio_id: string }>();
  // Si el equipo ya lo agregó, repetir su código no es un error: ya está dentro (y no cambia nada).
  if (socio.usuarioId === usuarioId && alta.via !== 'admin' && ya?.socio_id !== socio.id)
    throw new ErrorDatos(MENSAJE_DUENO_CON_SU_CODIGO, 'codigo', 409);
  if (ya && ya.socio_id !== socio.id)
    throw new ErrorDatos('Ya estás en la flota de otro socio.', 'codigo', 409);
  const [, , entro] = await db.batch([
    db
      .prepare('UPDATE usuarios SET zona_id = ? WHERE id = ? AND zona_id IS NULL')
      .bind(socio.zonaId, usuarioId),
    db
      .prepare(
        `INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)
         ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id
          WHERE repartidores.ubicacion_en IS NULL AND repartidores.ciudad_elegida_en IS NULL`,
      )
      .bind(usuarioId, socio.zonaId),
    db
      .prepare('INSERT OR IGNORE INTO flota_socio (usuario_id, socio_id) VALUES (?, ?)')
      .bind(usuarioId, socio.id),
  ]);
  // No se le quita nada al Gerente: entra a su equipo por la ciudad, igual que sin código.
  await entrarAlUnicoGerente(env, db, usuarioId).catch((e: unknown) =>
    console.error('socio de flota: equipo del Gerente', String(e)),
  );
  // C-FLOTA-REGIMEN: solo la primera vez que entra (repetir el código no vuelve a tocar su saldo).
  const regimen = entro?.meta.changes
    ? await pasarARegimenFlota(env, db, {
        conductorId: usuarioId,
        socio: { id: socio.id, nombre: socio.nombre },
        via: alta.via,
        autorId: alta.autorId,
      })
    : null;
  return { ...socio, regimen };
}

/**
 * C-FLOTA-REGIMEN: el equipo agrega a la flota a un conductor que ya estaba registrado (la lista que
 * pasa el socio). No mueve a quien ya está en otra flota ni repite un alta.
 */
export async function agregarAFlota(
  env: Env | null,
  db: D1Database,
  p: { socioId: string; usuarioId: string; autorId: string },
) {
  const socio = await db
    .prepare(
      `SELECT s.id, s.codigo, s.nombre, s.zona_id, s.usuario_id, z.nombre AS ciudad
         FROM socios_flota s LEFT JOIN zonas z ON z.id = s.zona_id WHERE s.id = ? AND s.activo = 1`,
    )
    .bind(p.socioId)
    .first<{
      id: string;
      codigo: string;
      nombre: string;
      zona_id: string;
      usuario_id: string | null;
      ciudad: string | null;
    }>();
  if (!socio) throw new ErrorDatos('Ese Fleet Partner ya no existe.', undefined, 404);
  const u = await db
    .prepare(
      `SELECT u.id, (SELECT s.nombre FROM flota_socio f JOIN socios_flota s ON s.id = f.socio_id
                      WHERE f.usuario_id = u.id) AS flota
         FROM usuarios u WHERE u.id = ? AND u.rol = 'repartidor' AND u.activo = 1`,
    )
    .bind(p.usuarioId)
    .first<{ id: string; flota: string | null }>();
  if (!u)
    throw new ErrorDatos('Ese conductor no existe o su cuenta no está activa.', undefined, 404);
  if (u.flota)
    throw new ErrorDatos(
      u.flota === socio.nombre
        ? 'Ya está en esta flota.'
        : `Ya está en la flota de ${u.flota}. Primero hay que quitarlo de esa flota.`,
      undefined,
      409,
    );
  const r = await entrarAFlota(
    env,
    db,
    p.usuarioId,
    {
      id: socio.id,
      codigo: socio.codigo,
      nombre: socio.nombre,
      zonaId: socio.zona_id,
      ciudad: socio.ciudad,
      usuarioId: socio.usuario_id,
    },
    { via: 'admin', autorId: p.autorId },
  );
  await auditar(db, p.autorId, 'socio_flota.agregar', `socio_flota:${socio.id}`, {
    usuarioId: p.usuarioId,
    promoBorrado: r.regimen?.promoBorrado ?? 0,
  });
  return {
    promoBorrado: r.regimen?.promoBorrado ?? 0,
    saldoPropio: r.regimen?.saldoPropio ?? 0,
  };
}

/** C-FLEET-PARTNER-VISIBLE: tope de personas por carga en bloque (la lista del Fleet Partner se parte). */
export const TOPE_LOTE_FLOTA = 100;

/**
 * C-FLEET-PARTNER-VISIBLE (17 dic 2026): la lista que pasa el Fleet Partner, cargada de una vez. Cada
 * persona se agrega con la misma pieza de siempre (`agregarAFlota`: regalo a cero, su dinero a su favor,
 * alta con quién y cuándo); a quien no se puede (ya está en una flota, no existe, cuenta inactiva) se le
 * anota el motivo y los demás siguen. Uno por uno, sin paralelo: cada alta toca la billetera.
 */
export async function agregarLoteAFlota(
  env: Env | null,
  db: D1Database,
  p: { socioId: string; usuarioIds: string[]; autorId: string },
) {
  const vistos = new Set<string>();
  const resultados: { usuarioId: string; ok: boolean; motivo: string | null }[] = [];
  for (const usuarioId of p.usuarioIds) {
    if (vistos.has(usuarioId)) continue;
    vistos.add(usuarioId);
    try {
      await agregarAFlota(env, db, { socioId: p.socioId, usuarioId, autorId: p.autorId });
      resultados.push({ usuarioId, ok: true, motivo: null });
    } catch (e) {
      // Un Fleet Partner que no existe frena todo el lote; lo de una sola persona, no.
      if (!(e instanceof ErrorDatos)) throw e;
      if (e.estado === 404 && /Fleet Partner/.test(e.message)) throw e;
      resultados.push({ usuarioId, ok: false, motivo: e.message });
    }
  }
  return { agregados: resultados.filter((r) => r.ok).length, resultados };
}

/** C-FLEET-PARTNER-VISIBLE: la flota a la que pertenece un conductor (para Driver y para su ficha). */
export async function flotaDe(db: D1Database, usuarioId: string) {
  const f = await db
    .prepare(
      `SELECT s.id, s.nombre FROM flota_socio f JOIN socios_flota s ON s.id = f.socio_id
        WHERE f.usuario_id = ? AND s.activo = 1`,
    )
    .bind(usuarioId)
    .first<{ id: string; nombre: string }>();
  return f ? { id: f.id, nombre: f.nombre } : null;
}

/** C-FLOTA-REGIMEN: el equipo saca a alguien de la flota (su deuda queda a su nombre). */
export async function sacarDeFlota(
  db: D1Database,
  p: { socioId: string; usuarioId: string; autorId: string },
) {
  const ok = await quitarDeFlota(db, {
    conductorId: p.usuarioId,
    socioId: p.socioId,
    autorId: p.autorId,
  });
  if (!ok) throw new ErrorDatos('Ese conductor no está en esta flota.', undefined, 404);
  await auditar(db, p.autorId, 'socio_flota.quitar', `socio_flota:${p.socioId}`, {
    usuarioId: p.usuarioId,
  });
}

/** Solo los dígitos y las letras, en mayúscula: «V-12.345.678» → «V12345678». */
const plano = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * C-FLOTA-REGIMEN: buscar conductores para agregarlos a la flota, por nombre, celular, cédula o placa.
 * Usa el buscador del superadmin (sus índices y el alcance de quien busca) y le suma la cédula leída
 * del documento. Cada resultado dice su ciudad, su placa y si ya está en una flota. Solo lee.
 */
export async function buscarParaFlota(
  db: D1Database,
  quien: Parameters<typeof buscarEnSuperadmin>[1],
  q: string,
  acceso: Parameters<typeof buscarEnSuperadmin>[3],
) {
  const texto = q.trim().slice(0, 80);
  if (texto.length < 2) return [];
  // Al vuelo: el buscador arrastra medio servidor y este módulo lo usa el registro.
  const { buscarEnSuperadmin: buscar, contactoVisible } = await import('./rutas/buscadorInterno');
  const r = await buscar(db, quien, texto, acceso);
  const ids = new Set<string>();
  for (const g of r.grupos) {
    if (g.tipo === 'repartidores') for (const x of g.resultados) ids.add(x.id);
    if (g.tipo === 'vehiculos')
      for (const x of g.resultados) {
        const id = /^\/drivers\/(.+)$/.exec(x.enlace)?.[1];
        if (id) ids.add(id);
      }
  }
  // La cédula (con o sin «V-», puntos o guiones): la leída del documento al verificar la identidad.
  const digitos = plano(texto).replace(/^[VEJP]/, '');
  if (/^\d{6,10}$/.test(digitos)) {
    const { results } = await db
      .prepare(
        `SELECT usuario_id AS id FROM datos_documento
          WHERE ltrim(replace(replace(replace(upper(numero), '.', ''), '-', ''), ' ', ''), 'VEJP') = ?
          LIMIT 10`,
      )
      .bind(digitos)
      .all<{ id: string }>();
    for (const x of results) ids.add(x.id);
  }
  // La placa del registro viejo (repartidor_datos), que el buscador mira solo con su forma de placa.
  const placa = plano(texto);
  if (/^[A-Z0-9]{3,10}$/.test(placa) && /\d/.test(placa) && /[A-Z]/.test(placa)) {
    const { results } = await db
      .prepare(
        "SELECT usuario_id AS id FROM repartidor_datos WHERE placa != '' AND upper(placa) >= ? AND upper(placa) < ? LIMIT 10",
      )
      .bind(placa, `${placa}￿`)
      .all<{ id: string }>();
    for (const x of results) ids.add(x.id);
  }
  if (!ids.size) return [];
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, u.telefono, z.nombre AS ciudad,
              COALESCE((SELECT upper(v.placa) FROM vehiculos v WHERE v.conductor_id = u.id AND v.placa != ''
                         ORDER BY v.actualizado_en DESC LIMIT 1), NULLIF(upper(rd.placa), '')) AS placa,
              (SELECT s.nombre FROM flota_socio f JOIN socios_flota s ON s.id = f.socio_id
                WHERE f.usuario_id = u.id) AS flota,
              EXISTS (SELECT 1 FROM habilitaciones h WHERE h.conductor_id = u.id AND h.estado = 'aprobada') AS aprobado
         FROM json_each(?) j JOIN usuarios u ON u.id = j.value
         LEFT JOIN repartidores d ON d.usuario_id = u.id LEFT JOIN zonas z ON z.id = d.zona_id
         LEFT JOIN repartidor_datos rd ON rd.usuario_id = u.id
        WHERE u.rol = 'repartidor' AND u.activo = 1
        LIMIT 20`,
    )
    .bind(JSON.stringify([...ids]))
    .all<Record<string, unknown>>();
  return results.map((f) => ({
    id: String(f.id),
    nombre: String(f.nombre),
    // El celular se ve enmascarado, como en el buscador (los últimos dígitos bastan para elegir).
    celular: f.telefono ? contactoVisible(quien, 'telefono', f.telefono) : null,
    ciudad: f.ciudad == null ? null : String(f.ciudad),
    placa: f.placa == null ? null : String(f.placa),
    flota: f.flota == null ? null : String(f.flota),
    aprobado: Number(f.aprobado) === 1,
  }));
}

/** C-FLOTA-REGIMEN: el historial de altas y bajas de una flota (las últimas 200). Solo lee. */
export async function historialFlota(db: D1Database, socioId: string) {
  const { results } = await db
    .prepare(
      `SELECT a.accion, a.via, a.creado_en, a.promo_borrado, a.saldo_propio, a.moneda,
              u.nombre AS conductor, x.nombre AS autor
         FROM flota_altas a LEFT JOIN usuarios u ON u.id = a.usuario_id
         LEFT JOIN usuarios x ON x.id = a.autor_id
        WHERE a.socio_id = ? ORDER BY a.creado_en DESC, a.rowid DESC LIMIT 200`,
    )
    .bind(socioId)
    .all<Record<string, unknown>>();
  return results.map((f) => ({
    accion: String(f.accion) as 'alta' | 'baja',
    via: String(f.via) as ViaAlta,
    cuando: String(f.creado_en),
    conductor: String(f.conductor ?? ''),
    autor: f.autor == null ? null : String(f.autor),
    promoBorrado: Number(f.promo_borrado ?? 0),
    saldoPropio: Number(f.saldo_propio ?? 0),
    moneda: f.moneda == null ? null : String(f.moneda),
  }));
}

export type EstadoEnFlota = 'registrado' | 'en_verificacion' | 'aprobado';

/** «Mi flota»: el socio de la sesión y SOLO los conductores que vinieron de su código. */
export async function miFlota(db: D1Database, usuarioId: string, sitio: string) {
  const socio = await db
    .prepare(
      `SELECT s.id, s.nombre, s.codigo, z.nombre AS ciudad FROM socios_flota s
         LEFT JOIN zonas z ON z.id = s.zona_id
        WHERE s.usuario_id = ? AND s.activo = 1 ORDER BY s.creado_en LIMIT 1`,
    )
    .bind(usuarioId)
    .first<{ id: string; nombre: string; codigo: string; ciudad: string | null }>();
  if (!socio) return null;
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, f.creado_en AS desde,
         COALESCE(d.conectado, 0) AS conectado,
         (SELECT ${grupoFlotaSql('v')} FROM vehiculos v WHERE v.conductor_id = u.id AND v.estado <> 'retirado'
            ORDER BY v.actualizado_en DESC LIMIT 1) AS vehiculo,
         EXISTS (SELECT 1 FROM habilitaciones h WHERE h.conductor_id = u.id AND h.estado = 'aprobada') AS aprobado,
         (EXISTS (SELECT 1 FROM kyc k WHERE k.usuario_id = u.id AND k.estado = 'pendiente')
           OR EXISTS (SELECT 1 FROM vehiculos v WHERE v.conductor_id = u.id AND v.estado = 'en_revision')) AS revisando
         FROM flota_socio f JOIN usuarios u ON u.id = f.usuario_id
         LEFT JOIN repartidores d ON d.usuario_id = u.id
        WHERE f.socio_id = ?
        ORDER BY f.creado_en DESC LIMIT 500`,
    )
    .bind(socio.id)
    .all<Record<string, unknown>>();
  const conductores = results.map((r) => {
    const estado: EstadoEnFlota =
      Number(r.aprobado) === 1
        ? 'aprobado'
        : Number(r.revisando) === 1
          ? 'en_verificacion'
          : 'registrado';
    return {
      id: String(r.id),
      nombre: String(r.nombre),
      desde: String(r.desde),
      vehiculo: r.vehiculo == null ? null : String(r.vehiculo),
      estado,
      conectado: Number(r.conectado) === 1,
    };
  });
  // C-FLOTA-REGIMEN: lo que trabajó cada uno esta semana, lo que debe y su estado (pocas lecturas).
  const semana = semanaFlota();
  const cuentas = await cuentasDeSemana(
    db,
    conductores.map((c) => c.id),
    semana,
  );
  // C-FLOTA-DUENO-MANEJA: `tu` marca al propio dueño cuando maneja en su flota.
  const conCuenta = conductores.map((c) => ({
    ...c,
    tu: c.id === usuarioId,
    cuenta: cuentas.get(c.id) ?? null,
  }));
  const suma = (f: (x: NonNullable<(typeof conCuenta)[number]['cuenta']>) => number) =>
    conCuenta.reduce((s, c) => s + (c.cuenta ? f(c.cuenta) : 0), 0);
  const generado = suma((x) => x.generado);
  // C-FLOTA-DUENO-MANEJA: su 3 % es por la flota que trae; lo que él mismo maneja no se lo paga.
  const comision = conCuenta.reduce(
    (t, c) => t + (c.cuenta && c.id !== usuarioId ? c.cuenta.comision : 0),
    0,
  );
  const encendido = await cobroSemanalEncendido(db);
  return {
    socio: {
      nombre: socio.nombre,
      codigo: socio.codigo,
      ciudad: socio.ciudad,
      enlace: `${sitio}/join/${socio.codigo}`,
    },
    resumen: {
      total: conductores.length,
      conectados: conductores.filter((c) => c.conectado).length,
      aprobados: conductores.filter((c) => c.estado === 'aprobado').length,
      enVerificacion: conductores.filter((c) => c.estado === 'en_verificacion').length,
      generado,
      viajes: suma((x) => x.viajes),
      deuda: suma((x) => x.deuda),
      bloqueados: conCuenta.filter(
        (c) => c.cuenta?.estado === 'tope' || c.cuenta?.estado === 'pausado',
      ).length,
      moneda: conCuenta.find((c) => c.cuenta)?.cuenta?.moneda ?? 'USD',
    },
    semana: { semana: semana.semana, diaPago: semana.diaPago, vence: semana.vence },
    cobroSemanal: encendido,
    // Su 3 % (2 % ganancia, 1 % publicidad), con el cobro semanal encendido. Decisión de Richard
    // (16 dic 2026): se le paga cada jueves como saldo, solo sobre lo que su flota pagó: 3 de los 15
    // puntos de la comisión (relojFlota). Aquí, lo que va de esta semana si todos pagan.
    participacion: encendido
      ? {
          ganancia: Math.floor((comision * PARTICIPACION_SOCIO_PB.ganancia) / COMISION_FLOTA_PB),
          publicidad: Math.floor(
            (comision * PARTICIPACION_SOCIO_PB.publicidad) / COMISION_FLOTA_PB,
          ),
        }
      : null,
    conductores: conCuenta,
  };
}
