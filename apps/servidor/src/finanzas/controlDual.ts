import { Hono } from 'hono';
import { z } from 'zod';
import { verificarClave } from '../cripto';
import type { Env } from '../env';
import { type ClaseCarga, PLANTILLAS_SISTEMA } from '@tumbite/compartido';
import { accesoDe, tienePermiso } from '../accesoInterno';
import { type Ctx, type Variables, base, exigir } from '../sesion';
import { crearStripe } from '../stripe';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * C-CONTROL-DUAL (SIG-4, 2 nov 2026): el dinero hecho a mano por encima de un monto lo aprueba
 * OTRA persona del equipo, como el «maker-checker» de los bancos y la separación de funciones que
 * pide la ley SOX [DOC]. Lo interno de DoorDash y Uber es [NV].
 *
 * - Movimientos manuales: devolución de un pedido, reembolso de una recarga, ajuste de la billetera
 *   de una empresa, fondo de un punto de venta, confirmación a mano de un cobro y la resolución de
 *   una autorización de tarjeta vencida (volver a cobrar o cerrar sin cobro).
 * - Si el monto (en valor absoluto) pasa el umbral de su moneda, el movimiento NO se hace: queda
 *   «pendiente» en `aprobaciones_dinero` y la respuesta es 202 con el aviso en palabras.
 * - Lo aprueba una cuenta con perfil Total o Finanzas que NO sea quien lo pidió, con su contraseña.
 *   Al aprobar se ejecuta con la misma pieza que usa la ruta (una sola forma de mover el dinero).
 * - Si no hay otra persona que pueda aprobar, se dice en la respuesta y en la bandeja; nunca se
 *   queda trabado en silencio.
 * - Mientras está pendiente no toca el libro: el equilibrio y la conciliación no cambian.
 */
export const TIPOS_DUAL = [
  'devolucion_pedido',
  'reembolso_recarga',
  'ajuste_billetera',
  'fondo_punto',
  'confirmar_liquidacion',
  // SIG-4x: «excedente devuelto» de la bandeja de casos (libro del repartidor) y subir un límite.
  'excedente_devuelto',
  'umbral',
  // ETP-3: excusar un día de la conciliación que no cuadró (lo pide uno, lo aprueba otro).
  'excusa_conciliacion',
  // Flex Fase 7 (C-FLEX-RECARGA-LOCAL): acreditar una recarga de empresa pagada fuera de Stripe.
  'recarga_local',
  // C-AUTORIZACION-VENCIDA (16 nov 2026): volver a cobrar con la tarjeta guardada una entrega cuya
  // autorización venció, o cerrarla sin cobro (Divoox asume el monto). Las dos por encima del límite.
  'autorizacion_cobrar',
  'autorizacion_sin_cobro',
  // C-SALDO-CONDUCTOR (17 nov 2026): cargarle saldo prepago a mano a un conductor.
  'saldo_conductor',
  // C-SALDO-RESTAURANTE (22 nov 2026): cargarle saldo prepago a mano a un restaurante y acreditar la
  // recarga que el restaurante declaró (referencia + comprobante).
  'saldo_restaurante',
  'recarga_restaurante',
] as const;
export type TipoDual = (typeof TIPOS_DUAL)[number];

/**
 * Umbral inicial por moneda, en su unidad menor: unos 100 dólares en cada una [INF]. Lo cambia una
 * cuenta Total en la bandeja «Para aprobar». Una moneda sin umbral pide aprobación siempre.
 */
export const UMBRALES_INICIALES: Readonly<Record<string, number>> = {
  USD: 10_000,
  MXN: 200_000,
  COP: 400_000,
  VES: 4_000_000,
  // C-PERFIL-PERU: unos 100 dólares en soles.
  PEN: 36_000,
};
const CLAVE_CONFIG = 'control_dual_umbrales';
/** C-PERMISOS-FINOS: las plantillas de fábrica que aprueban dinero (con segunda firma). */
const PLANTILLAS_APRUEBAN = PLANTILLAS_SISTEMA.filter((p) =>
  p.permisos.includes('dinero.aprobar'),
).map((p) => p.id);

export async function leerUmbrales(db: D1Database): Promise<Record<string, number>> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CONFIG)
    .first<{ valor: string }>();
  let guardado: Record<string, number> = {};
  if (f) {
    try {
      guardado = z.record(z.string(), z.number().int().min(0)).parse(JSON.parse(f.valor));
    } catch (e) {
      // Un valor dañado no apaga el control: vuelven los iniciales y queda en el registro.
      console.error('control dual: umbrales guardados no válidos, se usan los iniciales', e);
    }
  }
  return { ...UMBRALES_INICIALES, ...guardado };
}

/** ¿Este monto necesita la firma de otra persona? `>` el umbral: «por encima de un monto». */
export function pasaUmbral(umbrales: Record<string, number>, moneda: string, monto: number) {
  const u = new Map(Object.entries(umbrales)).get(moneda) ?? 0;
  return Math.abs(monto) > u;
}

/**
 * Cuántas OTRAS cuentas activas del equipo pueden aprobar. C-PERMISOS-FINOS: las que tienen el
 * permiso `dinero.aprobar` por sus plantillas o como extra; las cuentas sin plantillas nuevas, por su
 * perfil viejo (sin perfil = Total). Suspendidas, retiradas o con el permiso quitado no cuentan.
 */
async function aprobadoresAparte(db: D1Database, usuarioId: string) {
  const fabrica = PLANTILLAS_APRUEBAN.map(() => '?').join(', ');
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM usuarios u
         LEFT JOIN perfiles_internos p ON p.usuario_id = u.id
         LEFT JOIN equipo_cuentas ec ON ec.usuario_id = u.id
        WHERE u.rol = 'admin' AND u.activo = 1 AND u.id <> ? AND COALESCE(ec.estado, 'activo') = 'activo'
          AND NOT EXISTS (SELECT 1 FROM permisos_persona q WHERE q.usuario_id = u.id AND q.permiso = 'dinero.aprobar' AND q.tipo = 'quitado')
          AND (
            (NOT EXISTS (SELECT 1 FROM asignaciones_internas a WHERE a.usuario_id = u.id)
              AND COALESCE(p.perfil, 'total') IN ('total', 'finanzas'))
            OR EXISTS (SELECT 1 FROM permisos_persona q WHERE q.usuario_id = u.id AND q.permiso = 'dinero.aprobar' AND q.tipo = 'extra')
            OR EXISTS (SELECT 1 FROM asignaciones_internas a LEFT JOIN plantillas_internas t ON t.id = a.plantilla_id
                        WHERE a.usuario_id = u.id AND (a.vence_en IS NULL OR a.vence_en > datetime('now'))
                          AND (a.plantilla_id = 'total'
                               OR (t.id IS NOT NULL AND t.permisos_json LIKE '%"dinero.aprobar"%')
                               OR (t.id IS NULL AND a.plantilla_id IN (${fabrica})))))`,
    )
    .bind(usuarioId, ...PLANTILLAS_APRUEBAN)
    .first<{ n: number }>();
  return Number(f?.n ?? 0);
}

type Datos = Record<string, unknown>;
const texto = (d: Datos, k: string) => String(new Map(Object.entries(d)).get(k) ?? '');
const numero = (d: Datos, k: string) => Number(new Map(Object.entries(d)).get(k) ?? 0);

/** «Confirmar a mano» un cobro en revisión: solo si Stripe lo tiene capturado (nunca se inventa). */
export async function confirmarLiquidacion(env: Env, db: D1Database, pedidoId: string) {
  const f = await db
    .prepare('SELECT pi, monto, estado FROM liquidaciones WHERE pedido_id = ?')
    .bind(pedidoId)
    .first<{ pi: string | null; monto: number; estado: string }>();
  if (!f) throw new ErrorDatos('Esa liquidación no existe o ya se cobró.', undefined, 404);
  if (f.estado === 'capturada') return { estado: 'capturada' };
  const stripe = crearStripe(env.STRIPE_SECRET_KEY);
  if (!stripe || !f.pi)
    throw new ErrorDatos('Stripe no muestra ese cobro como capturado.', undefined, 409);
  const pi = await stripe
    .get<{ status?: string; amount_received?: number }>(`/payment_intents/${f.pi}`)
    .catch(() => null);
  if (pi?.status !== 'succeeded')
    throw new ErrorDatos('Stripe no muestra ese cobro como capturado.', undefined, 409);
  const { liquidarDesdeAviso } = await import('../liquidaciones');
  await liquidarDesdeAviso(db, pedidoId, Number(pi.amount_received ?? f.monto));
  return { estado: 'capturada' };
}

/** La única forma de hacer cada movimiento: la usa la ruta (bajo el umbral) y la aprobación. */
export async function ejecutarDual(
  env: Env,
  db: D1Database,
  tipo: TipoDual,
  d: Datos,
  actorId: string,
  aprobadorId?: string,
): Promise<Datos> {
  // Importadas al usarse: así este módulo no entra en el ciclo de importaciones del dinero.
  const [{ devolverParcial }, { reembolsarRecarga, ajusteManual }, { fondearPunto }] =
    await Promise.all([
      import('../devoluciones'),
      import('./billetera'),
      import('../internacional/recargas'),
    ]);
  switch (tipo) {
    case 'devolucion_pedido': {
      const cargarA = texto(d, 'cargarA');
      const r = await devolverParcial(env, db, {
        pedidoId: texto(d, 'pedidoId'),
        monto: numero(d, 'monto'),
        motivo: texto(d, 'motivo'),
        cargarA: cargarA === 'restaurante' || cargarA === 'repartidor' ? cargarA : 'tumbite',
        actorId,
      });
      return { ok: true, ...r };
    }
    case 'reembolso_recarga':
      return reembolsarRecarga(env, db, {
        recargaId: texto(d, 'recargaId'),
        monto: numero(d, 'monto'),
        motivo: texto(d, 'motivo'),
        actorId,
      });
    case 'ajuste_billetera':
      return {
        saldo: await ajusteManual(db, {
          empresaId: texto(d, 'empresaId'),
          monto: numero(d, 'monto'),
          motivo: texto(d, 'motivo'),
          actorId,
        }),
      };
    case 'saldo_conductor': {
      const { cargarSaldoConductor } = await import('../saldoConductores');
      const hecho = await cargarSaldoConductor(db, {
        conductorId: texto(d, 'conductorId'),
        monto: numero(d, 'monto'),
        motivo: texto(d, 'motivo'),
        comprobante: texto(d, 'comprobante'),
        autorId: aprobadorId ?? actorId,
        // C-FIADO-RECIBO: el motivo de lista fija, la nota y la clave contra el doble toque.
        clase: texto(d, 'clase') as ClaseCarga | '',
        nota: texto(d, 'nota'),
        clave: texto(d, 'clave') || undefined,
      });
      if (hecho.fiado) {
        const { avisarFiado } = await import('../saldoFiado');
        await avisarFiado(
          env,
          db,
          texto(d, 'conductorId'),
          'fiado',
          numero(d, 'monto'),
          hecho.moneda,
          hecho.debe,
        );
      }
      // Tramo 1 (orden de Richard): la carga manual del equipo también le llega como aviso.
      const { avisarSaldoRecargado } = await import('../avisoSaldo');
      await avisarSaldoRecargado(
        env,
        db,
        texto(d, 'conductorId'),
        numero(d, 'monto'),
        String((hecho as { moneda?: unknown }).moneda ?? ''),
      );
      return hecho;
    }
    case 'saldo_restaurante': {
      const { cargarSaldoRestaurante } = await import('../internacional/saldoRestaurante');
      return cargarSaldoRestaurante(db, {
        rid: texto(d, 'restauranteId'),
        monto: numero(d, 'monto'),
        motivo: texto(d, 'motivo'),
        comprobante: texto(d, 'comprobante'),
        autorId: aprobadorId ?? actorId,
      });
    }
    case 'recarga_restaurante': {
      const { acreditarRecargaRestaurante } = await import('../internacional/saldoRestaurante');
      return acreditarRecargaRestaurante(db, texto(d, 'recargaId'), aprobadorId ?? actorId);
    }
    case 'fondo_punto':
      return {
        fondo: await fondearPunto(db, {
          puntoId: texto(d, 'puntoId'),
          monto: numero(d, 'monto'),
          comprobante: texto(d, 'comprobante'),
          autorId: actorId,
        }),
      };
    case 'confirmar_liquidacion':
      return confirmarLiquidacion(env, db, texto(d, 'pedidoId'));
    case 'excedente_devuelto': {
      const { accionCaso } = await import('../internacional/bandeja');
      return accionCaso(db, {
        clave: texto(d, 'clave'),
        accion: 'excedente_devuelto',
        nota: texto(d, 'nota'),
        idempotencia: texto(d, 'idempotencia'),
        autorId: actorId,
      });
    }
    case 'excusa_conciliacion': {
      const { excusarDia } = await import('../rutas/excepcionesConciliacion');
      return excusarDia(db, d, actorId, aprobadorId);
    }
    case 'recarga_local': {
      const { acreditarRecargaLocal } = await import('../flex/recargasLocales');
      return acreditarRecargaLocal(db, texto(d, 'recargaId'), aprobadorId ?? actorId);
    }
    case 'autorizacion_cobrar':
    case 'autorizacion_sin_cobro': {
      const { volverACobrar, cerrarSinCobro } = await import('../autorizacionVencida');
      const decision = {
        pedidoId: texto(d, 'pedidoId'),
        nota: texto(d, 'nota'),
        actorId,
        aprobadorId: aprobadorId ?? null,
      };
      return tipo === 'autorizacion_cobrar'
        ? volverACobrar(env, db, decision)
        : cerrarSinCobro(env, db, decision);
    }
    case 'umbral': {
      const pedidos = z
        .record(z.string(), z.number().int().min(0))
        .parse(new Map(Object.entries(d)).get('umbrales') ?? {});
      return { umbrales: await guardarUmbrales(db, pedidos) };
    }
  }
}

async function guardarUmbrales(db: D1Database, cambios: Record<string, number>) {
  const nuevos = { ...(await leerUmbrales(db)), ...cambios };
  await db
    .prepare(
      "INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')",
    )
    .bind(CLAVE_CONFIG, JSON.stringify(nuevos))
    .run();
  return nuevos;
}

/** Moneda (y, para un cobro, el monto) del objeto. `null` = no existe: lo dirá la ejecución. */
async function monedaYMonto(
  db: D1Database,
  tipo: TipoDual,
  objeto: string,
  monto: number,
): Promise<{ moneda: string; monto: number } | null> {
  const una = async (sql: string) =>
    db.prepare(sql).bind(objeto).first<{ moneda: string | null; monto?: number }>();
  if (tipo === 'excedente_devuelto') {
    // Lo que el repartidor todavía debe devolver: eso es lo que mueve la acción en su libro.
    const { casoPorClave } = await import('../internacional/bandeja');
    const caso = await casoPorClave(db, objeto);
    if (!caso) return null;
    return { moneda: caso.moneda || 'USD', monto: Number(caso.montos.porDevolver ?? 0) };
  }
  if (tipo === 'autorizacion_cobrar' || tipo === 'autorizacion_sin_cobro') {
    // Lo que se cobra (o se deja de cobrar) es el monto de la entrega en revisión, no uno escrito.
    const l = await db
      .prepare(
        "SELECT p.moneda, l.monto FROM liquidaciones l JOIN pedidos p ON p.id = l.pedido_id WHERE l.pedido_id = ? AND l.estado = 'revision'",
      )
      .bind(objeto)
      .first<{ moneda: string | null; monto: number }>();
    return l ? { moneda: l.moneda || 'USD', monto: Number(l.monto) } : null;
  }
  const f =
    tipo === 'devolucion_pedido'
      ? await una('SELECT moneda FROM pedidos WHERE id = ?')
      : tipo === 'reembolso_recarga'
        ? await una('SELECT moneda FROM recargas_empresa WHERE id = ?')
        : tipo === 'recarga_local'
          ? await una('SELECT moneda FROM recargas_locales_empresa WHERE id = ?')
          : tipo === 'ajuste_billetera'
            ? await una('SELECT moneda FROM empresas WHERE id = ?')
            : tipo === 'fondo_punto'
              ? await una('SELECT moneda FROM puntos_venta WHERE id = ?')
              : tipo === 'recarga_restaurante'
                ? await una('SELECT moneda FROM recargas_restaurante WHERE id = ?')
                : tipo === 'saldo_restaurante'
                  ? await una(
                      'SELECT z.moneda FROM restaurantes r JOIN zonas z ON z.id = r.zona_id WHERE r.id = ?',
                    )
                  : tipo === 'saldo_conductor'
                    ? await una(
                        "SELECT z.moneda FROM usuarios u JOIN repartidores r ON r.usuario_id = u.id JOIN zonas z ON z.id = r.zona_id WHERE u.id = ? AND u.rol = 'repartidor'",
                      )
                    : await una(
                        "SELECT p.moneda, l.monto FROM liquidaciones l JOIN pedidos p ON p.id = l.pedido_id WHERE l.pedido_id = ? AND l.estado <> 'capturada'",
                      );
  if (!f) return null;
  return {
    moneda: f.moneda || 'USD',
    monto: tipo === 'confirmar_liquidacion' ? Number(f.monto) : monto,
  };
}

export type Solicitud = {
  tipo: TipoDual;
  objeto: string;
  monto: number;
  motivo: string;
  datos: Datos;
};

/**
 * Lo que llama cada ruta: bajo el umbral ejecuta y devuelve su resultado (200); por encima deja la
 * solicitud pendiente y responde 202 con el aviso. El mismo pedido dos veces no se duplica.
 */
export async function hacerOPedirAprobacion(c: Ctx, s: Solicitud) {
  const u = exigir(c, 'admin');
  const db = base(c);
  const mm = await monedaYMonto(db, s.tipo, s.objeto, s.monto);
  if (!mm) return c.json(await ejecutarDual(c.env, db, s.tipo, s.datos, u.id));
  // C-PERMISOS-FINOS: el tope de la persona (por sus plantillas). Por encima, segunda firma aunque
  // el monto esté bajo el umbral general. Sin tope (perfiles viejos, Finanzas): solo el umbral.
  const topes = accesoDe(c)?.topes ?? null;
  if (topes && Math.abs(mm.monto) > (new Map(Object.entries(topes)).get(mm.moneda) ?? 0))
    return pedirAprobacion(c, u.id, s, mm);
  // SIG-4x: fraccionar no salta el control. Se suma lo que esta persona movió a mano en esta moneda
  // en las últimas 24 h, y lo movido sobre el mismo objeto (por cualquiera), como el límite
  // acumulado de los bancos. Lo aprobado con segunda firma no cuenta: ya lo revisó otra persona.
  // SIG-4y: la suma y el apartado son UNA sola orden (INSERT … SELECT con la condición): dos
  // pedidos a la vez no pueden leer los dos «cero acumulado»; si el movimiento falla, se devuelve.
  const apartado = await apartarManual(db, u.id, s, mm, await leerUmbrales(db));
  if (apartado) {
    try {
      return c.json(await ejecutarDual(c.env, db, s.tipo, s.datos, u.id));
    } catch (e) {
      await db.prepare('DELETE FROM dinero_manual WHERE id = ?').bind(apartado).run();
      throw e;
    }
  }
  return pedirAprobacion(c, u.id, s, mm);
}

/**
 * Aparta el monto en `dinero_manual` SOLO si con él no se pasa el límite (lo de la persona y lo del
 * objeto en 24 h, en esa moneda). Devuelve el id apartado, o null si hace falta la segunda firma.
 */
export async function apartarManual(
  db: D1Database,
  usuarioId: string,
  s: Pick<Solicitud, 'tipo' | 'objeto'>,
  mm: { moneda: string; monto: number },
  umbrales: Record<string, number>,
): Promise<string | null> {
  const limite = new Map(Object.entries(umbrales)).get(mm.moneda) ?? 0;
  const monto = Math.abs(mm.monto);
  if (monto > limite) return null;
  const id = crypto.randomUUID();
  const r = await db
    .prepare(
      `INSERT INTO dinero_manual (id, usuario_id, tipo, objeto, moneda, monto)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6
        WHERE (SELECT COALESCE(SUM(monto), 0) FROM dinero_manual
                WHERE usuario_id = ?2 AND moneda = ?5 AND creado_en >= datetime('now', '-24 hours')) + ?6 <= ?7
          AND (SELECT COALESCE(SUM(monto), 0) FROM dinero_manual
                WHERE objeto = ?4 AND moneda = ?5 AND creado_en >= datetime('now', '-24 hours')) + ?6 <= ?7`,
    )
    .bind(id, usuarioId, s.tipo, s.objeto, mm.moneda, monto, limite)
    .run();
  return r.meta.changes ? id : null;
}

/** La clase de lista fija de una solicitud (solo la traen las cargas de saldo de conductores). */
const claseDe = (datos: unknown) => {
  const c = (datos as { clase?: unknown } | null)?.clase;
  return typeof c === 'string' ? c : '';
};

/** Deja la solicitud pendiente (sin duplicarla) y responde 202 con el aviso en palabras. */
export async function pedirAprobacion(
  c: Ctx,
  usuarioId: string,
  s: Solicitud,
  mm: { moneda: string; monto: number },
) {
  const u = { id: usuarioId };
  const db = base(c);
  const ya = await db
    .prepare(
      // C-FIADO-RECIBO: la misma solicitud es la de la misma CLASE de la lista fija. Un «Abono» esperando
      // no se traga el «Fiado» del mismo monto a la misma persona (sin esto se cargaba sin deuda). El
      // motivo escrito no cuenta: reescribirlo no crea una segunda solicitud del mismo dinero, y los
      // tipos sin clase (restaurantes, reembolsos, ajustes) siguen como siempre.
      "SELECT id FROM aprobaciones_dinero WHERE tipo = ? AND objeto = ? AND monto = ? AND pedido_por = ? AND COALESCE(json_extract(datos, '$.clase'), '') = ? AND estado = 'pendiente'",
    )
    .bind(s.tipo, s.objeto, mm.monto, u.id, claseDe(s.datos))
    .first<{ id: string }>();
  const id = ya?.id ?? crypto.randomUUID();
  if (!ya)
    await db
      .prepare(
        `INSERT INTO aprobaciones_dinero (id, tipo, objeto, monto, moneda, motivo, datos, pedido_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        s.tipo,
        s.objeto,
        mm.monto,
        mm.moneda,
        s.motivo.slice(0, 500),
        JSON.stringify(s.datos),
        u.id,
      )
      .run();
  const aprobadores = await aprobadoresAparte(db, u.id);
  return c.json(
    {
      pendiente: true,
      aprobacion: { id, tipo: s.tipo, monto: mm.monto, moneda: mm.moneda },
      aprobadores,
      mensaje:
        s.tipo === 'umbral'
          ? 'Subir el límite del control dual lo aprueba otra cuenta con perfil Total: quedó esperando en «Para aprobar». Mientras tanto sigue el límite de antes.'
          : s.tipo === 'excusa_conciliacion'
            ? 'Excusar un día de la conciliación lo aprueba otra cuenta con perfil Total o Finanzas: quedó esperando en «Para aprobar». Mientras tanto el canario de dinero sigue en rojo.'
            : aprobadores
              ? 'Este monto pasa el límite del control dual: quedó esperando que otra persona del equipo (Total o Finanzas) lo apruebe en «Para aprobar».'
              : 'Este monto pasa el límite del control dual y no hay otra cuenta con perfil Total o Finanzas que lo pueda aprobar. Quedó guardado en «Para aprobar»: asigna ese perfil a otra persona en «Equipo interno».',
    },
    202,
  );
}

export const controlDual = new Hono<{ Bindings: Env; Variables: Variables }>();

type Fila = {
  id: string;
  tipo: TipoDual;
  objeto: string;
  monto: number;
  moneda: string;
  motivo: string;
  datos: string;
  pedido_por: string;
  estado: string;
};

controlDual.get('/admin/aprobaciones-dinero', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const sel = `SELECT a.id, a.tipo, a.objeto, a.monto, a.moneda, a.motivo, a.estado, a.nota, a.error,
                      CASE WHEN a.tipo = 'excusa_conciliacion' THEN a.datos END AS datos,
                      a.pedido_por AS pedidoPor, pp.nombre AS pedidoPorNombre, a.creado_en AS creadoEn,
                      a.revisado_por AS revisadoPor, rv.nombre AS revisadoPorNombre, a.revisado_en AS revisadoEn
                 FROM aprobaciones_dinero a
                 LEFT JOIN usuarios pp ON pp.id = a.pedido_por
                 LEFT JOIN usuarios rv ON rv.id = a.revisado_por`;
  // C-PERMISOS-FINOS: quien no ve el dinero ni aprueba (Soporte nivel 2) ve solo lo que pidió.
  const veTodo = tienePermiso(c, 'dinero.ver') || tienePermiso(c, 'dinero.aprobar');
  const solo = veTodo ? '' : ' AND a.pedido_por = ?';
  const quien = veTodo ? [] : [u.id];
  const [pend, rec] = await Promise.all([
    db
      .prepare(`${sel} WHERE a.estado = 'pendiente'${solo} ORDER BY a.creado_en LIMIT 200`)
      .bind(...quien)
      .all(),
    db
      .prepare(`${sel} WHERE a.estado <> 'pendiente'${solo} ORDER BY a.revisado_en DESC LIMIT 50`)
      .bind(...quien)
      .all(),
  ]);
  const puedoAprobar = tienePermiso(c, 'dinero.aprobar');
  return c.json({
    pendientes: pend.results,
    recientes: rec.results,
    umbrales: await leerUmbrales(db),
    miPerfil: tienePermiso(c, 'dinero.limites') ? 'total' : puedoAprobar ? 'finanzas' : 'soporte',
    puedoAprobar,
    aprobadoresAparte: await aprobadoresAparte(db, u.id),
  });
});

async function revisor(c: Ctx, clave: string | null) {
  const u = exigir(c, 'admin');
  const db = base(c);
  if (clave !== null) {
    const f = await db
      .prepare('SELECT clave_hash FROM usuarios WHERE id = ?')
      .bind(u.id)
      .first<{ clave_hash: string }>();
    if (!f || !(await verificarClave(clave, f.clave_hash)))
      throw new ErrorDatos('La contraseña no es correcta.', 'clave', 403);
  }
  const fila = await db
    .prepare('SELECT * FROM aprobaciones_dinero WHERE id = ?')
    .bind(c.req.param('id'))
    .first<Fila>();
  if (!fila) throw new ErrorDatos('Esa solicitud no existe.', undefined, 404);
  if (fila.estado !== 'pendiente')
    throw new ErrorDatos('Esa solicitud ya la revisó otra persona.', undefined, 409);
  return {
    u,
    db,
    fila,
    aprueba: tienePermiso(c, 'dinero.aprobar'),
    limites: tienePermiso(c, 'dinero.limites'),
  };
}

controlDual.post('/admin/aprobaciones-dinero/:id/aprobar', async (c) => {
  const { clave } = await leerCuerpo(c, z.object({ clave: z.string().min(1).max(200) }));
  const { u, db, fila, aprueba, limites } = await revisor(c, clave);
  if (!aprueba)
    throw new ErrorDatos(
      'Solo una cuenta con perfil Total o Finanzas aprueba dinero.',
      undefined,
      403,
    );
  if (fila.tipo === 'umbral' && !limites)
    throw new ErrorDatos(
      'Subir el límite del control dual lo aprueba otra cuenta con perfil Total.',
      undefined,
      403,
    );
  if (fila.pedido_por === u.id)
    throw new ErrorDatos(
      'No puedes aprobar lo que tú pediste. Lo aprueba otra persona del equipo.',
      undefined,
      409,
    );
  // Se reclama primero: dos personas aprobando a la vez no lo ejecutan dos veces.
  const r = await db
    .prepare(
      "UPDATE aprobaciones_dinero SET estado = 'ejecutando', revisado_por = ?, revisado_en = datetime('now') WHERE id = ? AND estado = 'pendiente'",
    )
    .bind(u.id, fila.id)
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos('Esa solicitud ya la revisó otra persona.', undefined, 409);
  let resultado: Datos;
  try {
    resultado = await ejecutarDual(
      c.env,
      db,
      fila.tipo,
      JSON.parse(fila.datos) as Datos,
      fila.pedido_por,
      u.id,
    );
  } catch (e) {
    // Si el movimiento ya no se puede hacer (saldo, Stripe), queda «fallida» con el motivo visible.
    await db
      .prepare("UPDATE aprobaciones_dinero SET estado = 'fallida', error = ? WHERE id = ?")
      .bind((e instanceof Error ? e.message : String(e)).slice(0, 500), fila.id)
      .run();
    throw e;
  }
  await db
    .prepare("UPDATE aprobaciones_dinero SET estado = 'aprobada', resultado = ? WHERE id = ?")
    .bind(JSON.stringify(resultado).slice(0, 4000), fila.id)
    .run();
  return c.json({ estado: 'aprobada', resultado });
});

controlDual.post('/admin/aprobaciones-dinero/:id/rechazar', async (c) => {
  const { nota } = await leerCuerpo(
    c,
    z.object({ nota: z.string().trim().min(3, { error: 'Escribe el motivo.' }).max(500) }),
  );
  const { u, db, fila, aprueba } = await revisor(c, null);
  // Quien lo pidió puede retirarlo; para rechazar lo de otro hace falta el permiso de aprobar.
  if (fila.pedido_por !== u.id && !aprueba)
    throw new ErrorDatos(
      'Solo una cuenta con perfil Total o Finanzas rechaza dinero.',
      undefined,
      403,
    );
  const r = await db
    .prepare(
      "UPDATE aprobaciones_dinero SET estado = 'rechazada', nota = ?, revisado_por = ?, revisado_en = datetime('now') WHERE id = ? AND estado = 'pendiente'",
    )
    .bind(nota, u.id, fila.id)
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos('Esa solicitud ya la revisó otra persona.', undefined, 409);
  return c.json({ estado: 'rechazada' });
});

controlDual.put('/admin/aprobaciones-dinero/umbrales', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  if (!tienePermiso(c, 'dinero.limites'))
    throw new ErrorDatos(
      'Solo una cuenta con perfil Total cambia el límite del control dual.',
      undefined,
      403,
    );
  const { umbrales } = await leerCuerpo(
    c,
    z.object({
      umbrales: z.record(
        z.string().regex(/^[A-Z]{3}$/, { error: 'Moneda no válida.' }),
        z.number().int().min(0).max(1_000_000_000_000),
      ),
    }),
  );
  // SIG-4x: bajar un límite (más control) se hace de una; SUBIRLO lo aprueba otra cuenta Total,
  // así una sola persona no puede subirlo, mover sola y bajarlo otra vez.
  const actuales = new Map(Object.entries(await leerUmbrales(db)));
  const entradas = Object.entries(umbrales);
  const suben = entradas.filter(([m, v]) => v > (actuales.get(m) ?? 0));
  const bajan = entradas.filter(([m, v]) => v <= (actuales.get(m) ?? 0));
  const nuevos = bajan.length
    ? await guardarUmbrales(db, Object.fromEntries(bajan))
    : await leerUmbrales(db);
  if (!suben.length) return c.json({ umbrales: nuevos });
  const [moneda, monto] = suben[0] as [string, number];
  return pedirAprobacion(
    c,
    u.id,
    {
      tipo: 'umbral',
      objeto: `umbrales:${suben.map(([m]) => m).join(',')}`,
      monto,
      motivo: `Subir el límite: ${suben.map(([m, v]) => `${m} ${v}`).join(', ')}`,
      datos: { umbrales: Object.fromEntries(suben) },
    },
    { moneda, monto },
  );
});
