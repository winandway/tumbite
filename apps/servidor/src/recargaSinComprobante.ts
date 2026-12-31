import { dolaresDeLocal, usaPagoMovil } from '@tumbite/compartido';
import { type Agente, ciudadAgentes, dolaresEnPalabras, loTieneDelante } from './agentes';
import type { Env } from './env';
import {
  HORAS_VENTA_PARECIDA,
  mismoPago,
  reglasSinComprobante,
  sinCeros,
  ventaDirectaParecida,
} from './recargaDelGerente';
import {
  type FilaRecarga,
  PREFIJO_CAPTURA,
  aprobarRecarga,
  filaRecarga,
  limitesDe,
  normalizarReferencia,
  responsableDe,
} from './recargasPagoMovil';
import { tasaVigente } from './rutas/tasasReferencia';
import { ErrorDatos } from './validar';
import { rechazarSinVenta } from './ventaDeRecarga';

/**
 * C-RECARGA-SIN-COMPROBANTE (30 dic 2026, Richard: «Sí, con candados») — países con pago móvil.
 * «Un conductor me pagó y no aparece aquí»: el conductor pagó al pago móvil del Gerente y su
 * comprobante nunca llegó. El Gerente escribe lo que ve en su banco (bolívares y referencia), adjunta
 * la captura y confirma con su PIN.
 *
 * No hay un camino nuevo del dinero: se guarda la recarga que el conductor no envió (`origen` =
 * 'gerente') y se acredita con `aprobarRecarga`, el mismo «Sí llegó»: su saldo para vender, sus topes,
 * la tasa fijada y una sola venta por recarga. Todo lo que puede impedirlo va en la MISMA sentencia que
 * la guarda, así dos toques o dos teléfonos a la vez no pasan.
 */

/** La carpeta es la del conductor: se borra con su cuenta. La marca dice que la subió su Gerente. */
export const prefijoCapturaGerente = (conductorId: string) =>
  `${PREFIJO_CAPTURA}${conductorId}/gerente-`;

type Panel = Agente & { operador?: { id: string } | null };

/** Lo que necesita la pantalla. Null = el botón no aparece. Solo lee. */
export async function opcionSinComprobante(db: D1Database, a: Panel) {
  if (a.operador || a.bloqueado_en) return null;
  const ciudad = await ciudadAgentes(db, a.zona_id);
  if (!ciudad.activo || !usaPagoMovil(ciudad.pais)) return null;
  const reglas = await reglasSinComprobante(db, ciudad.pais);
  if (!reglas.activa || (await responsableDe(db, a.zona_id))?.id !== a.id) return null;
  const [l, t] = await Promise.all([limitesDe(db, a), tasaVigente(db, ciudad.pais)]);
  return {
    minimo: l.minimo,
    maximo: Math.min(l.maximo, reglas.maximo),
    tasa: t ? { tasa: t.tasa, fecha: t.fecha } : null,
  };
}

async function exigirPermiso(db: D1Database, a: Panel) {
  if (a.operador)
    throw new ErrorDatos('Esto solo lo puede hacer el Gerente de Zona.', undefined, 403);
  const ciudad = await ciudadAgentes(db, a.zona_id);
  const reglas = await reglasSinComprobante(db, ciudad.pais);
  if (!usaPagoMovil(ciudad.pais) || !reglas.activa)
    throw new ErrorDatos(
      'Registrar un pago sin el comprobante del conductor está apagado. No se acreditó nada.',
      undefined,
      409,
    );
  if ((await responsableDe(db, a.zona_id))?.id !== a.id)
    throw new ErrorDatos('Las recargas de esa ciudad las confirma otra persona.', undefined, 403);
  return { ciudad, reglas };
}

/** Antes de subir la captura: con el permiso puesto y el conductor recién buscado. */
export async function exigirCapturaSinComprobante(db: D1Database, a: Panel, conductorId: string) {
  await exigirPermiso(db, a);
  if (!(await loTieneDelante(db, a.id, conductorId)))
    throw new ErrorDatos('Busca de nuevo al conductor.', 'conductor', 409);
}

export type PagoSinComprobante = {
  /** Una llave por intento: repetir el toque termina el mismo, no hace otro. */
  idem: string;
  conductorId: string;
  /** Lo que llegó a su banco, en céntimos de bolívar. */
  bs: number;
  /** La tasa con la que la pantalla le mostró el saldo. */
  tasaVista: number;
  referencia: string;
  captura: string;
  /** Ya le vendió ese monto en efectivo hace poco y el Gerente dijo que este es otro pago. */
  esOtroPago?: boolean;
};

export async function acreditarSinComprobante(
  env: Env,
  db: D1Database,
  a: Panel,
  p: PagoSinComprobante,
  o: { autorId: string; ip?: string },
) {
  const { ciudad, reglas } = await exigirPermiso(db, a);
  const referencia = normalizarReferencia(p.referencia);
  if (sinCeros(referencia).length < 6 || referencia.length > 30)
    throw new ErrorDatos(
      'Escribe la referencia completa, como sale en tu banco: al menos seis cifras.',
      'referencia',
      422,
    );
  if (!p.captura.startsWith(prefijoCapturaGerente(p.conductorId)))
    throw new ErrorDatos('Adjunta la captura del pago.', 'captura', 422);
  const id = `rpm-${p.idem.toLowerCase()}`;
  const terminar = () =>
    aprobarRecarga(env, db, a, id, { autorId: o.autorId, ip: o.ip, recibido: p.bs });
  // El mismo intento otra vez (se cayó la red después de guardar): se termina el que ya está.
  const mismo = (r: FilaRecarga) =>
    r.agente_id === a.id &&
    r.origen === 'gerente' &&
    r.conductor_id === p.conductorId &&
    r.referencia === referencia &&
    Number(r.bs) === p.bs;
  const ya = await filaRecarga(db, id);
  if (ya) {
    if (!mismo(ya)) throw otroIntento();
    return terminar();
  }
  // Antes que el saldo o los topes: si ya la acreditó, eso es lo que hay que decirle.
  if (await yaAcreditada(db, a, { ...p, referencia })) throw yaRegistrada();
  if (!(await loTieneDelante(db, a.id, p.conductorId)))
    throw new ErrorDatos('Busca de nuevo al conductor.', 'conductor', 409);
  const t = await tasaVigente(db, ciudad.pais);
  if (!t)
    throw new ErrorDatos(
      'Todavía no hay tasa del día. Intenta de nuevo en unos minutos.',
      undefined,
      409,
    );
  if (Math.abs(p.tasaVista - t.tasa) > 1e-9)
    throw new ErrorDatos(
      'La tasa BCV cambió mientras escribías. Revisa el saldo y confirma de nuevo.',
      'tasa',
      409,
    );
  const monto = dolaresDeLocal(p.bs, t.tasa);
  const l = await limitesDe(db, a);
  if (monto < l.minimo)
    throw new ErrorDatos(
      `Lo que llegó alcanza para ${dolaresEnPalabras(monto)} de saldo y la recarga mínima en tu ciudad es de ${dolaresEnPalabras(l.minimo)}. No se acreditó nada.`,
      'bs',
      409,
    );
  if (monto > reglas.maximo)
    throw new ErrorDatos(
      `Sin el comprobante del conductor, lo más que puedes acreditar de una vez es ${dolaresEnPalabras(reglas.maximo)} y este pago es de ${dolaresEnPalabras(monto)}. No se acreditó nada: escríbele a Divoox.`,
      'bs',
      409,
    );
  if (l.saldo !== null && monto > l.saldo)
    throw new ErrorDatos(
      `Tu saldo para vender es de ${dolaresEnPalabras(l.saldo)} y este pago es de ${dolaresEnPalabras(monto)}. No se acreditó nada: pídele a Divoox que te lo recargue.`,
      'saldo',
      409,
    );
  let guardada = false;
  try {
    const u = await db
      .prepare(
        `INSERT INTO recargas_pago_movil (id, conductor_id, zona_id, agente_id, monto, pagado_en, tasa, tasa_fecha, bs, referencia, banco_origen, captura, origen)
         SELECT ?1, ?2, ?3, ?4, ?5, 'VES', ?6, ?7, ?8, ?9, '', ?10, 'gerente'
          WHERE NOT EXISTS (${mismoPago({ ref: '?11', conductor: '?2', agente: '?4', pais: '?12', bs: '?8' })})
            AND NOT EXISTS (${ventaDirectaParecida({ conductor: '?2', monto: '?5' })})
            AND (?14 = 1 OR NOT EXISTS (${ventaDirectaParecida({ conductor: '?2', monto: '?5', enEfectivo: true })}))
            AND NOT EXISTS (${PENDIENTE})
            AND NOT EXISTS (${CAPTURA_USADA})
            AND (${EN_EL_DIA}) + ?5 <= ?13`,
      )
      .bind(
        id,
        p.conductorId,
        a.zona_id,
        a.id,
        monto,
        t.tasa,
        t.fecha,
        p.bs,
        referencia,
        p.captura,
        sinCeros(referencia),
        ciudad.pais,
        reglas.maximoDia,
        p.esOtroPago ? 1 : 0,
      )
      .run();
    guardada = Boolean(u.meta.changes);
  } catch (e) {
    if (!/UNIQUE/i.test(String(e))) throw e;
  }
  if (!guardada) {
    // Dos toques a la vez: el otro lo guardó primero.
    const otra = await filaRecarga(db, id);
    if (otra && mismo(otra)) return terminar();
    throw await porQueNo(db, a, { ...p, monto, referencia, pais: ciudad.pais, reglas });
  }
  try {
    return await terminar();
  } catch (e) {
    // Rechazo claro (tope, saldo, cuenta): no queda nada esperando y la referencia se libera. Si fue una
    // caída, se queda como está: el mismo toque la termina.
    if (e instanceof ErrorDatos)
      await rechazarSinVenta(db, (await filaRecarga(db, id))!, {
        // Sin cifras: el motivo lo leen también su Gerente de Operaciones y el equipo. A él ya se lo dice el error.
        motivo: 'No se acreditó: la venta no pasó en ese momento.',
        autorId: o.autorId,
      });
    throw e;
  }
}

const PENDIENTE =
  "SELECT 1 FROM recargas_pago_movil w WHERE w.conductor_id = ?2 AND w.estado = 'pendiente'";
const CAPTURA_USADA =
  "SELECT 1 FROM recargas_pago_movil k WHERE k.conductor_id = ?2 AND k.captura = ?10 AND k.estado <> 'rechazada'";
const EN_EL_DIA = `SELECT COALESCE(SUM(d.monto), 0) AS usado FROM recargas_pago_movil d
   WHERE d.agente_id = ?4 AND d.origen = 'gerente' AND d.estado <> 'rechazada' AND d.creado_en > datetime('now', '-1 day')`;

const otroIntento = () =>
  new ErrorDatos('Ese pago ya quedó registrado. Empieza uno nuevo.', undefined, 409);

/** Se cayó la red, canceló y lo escribió de nuevo: ¿ya quedó acreditada en OTRO intento? */
const yaAcreditada = (
  db: D1Database,
  a: Agente,
  p: { idem: string; conductorId: string; bs: number; referencia: string },
) =>
  db
    .prepare(
      `SELECT 1 FROM recargas_pago_movil WHERE agente_id = ? AND conductor_id = ? AND bs = ? AND origen = 'gerente'
          AND estado = 'aprobada' AND LTRIM(referencia, '0') = ? AND id <> ?`,
    )
    .bind(a.id, p.conductorId, p.bs, sinCeros(p.referencia), `rpm-${p.idem.toLowerCase()}`)
    .first();
const yaRegistrada = () =>
  new ErrorDatos(
    'Ese pago ya lo registraste y el saldo ya está en la cuenta del conductor. No hace falta hacer nada más.',
    'referencia',
    409,
  );

/** Por qué no se guardó, en palabras: se mira en el mismo orden de la sentencia. */
async function porQueNo(
  db: D1Database,
  a: Agente,
  p: PagoSinComprobante & {
    monto: number;
    referencia: string;
    pais: string;
    reglas: { maximoDia: number };
  },
) {
  const repetida = await db
    .prepare(mismoPago({ ref: '?1', conductor: '?2', agente: '?3', pais: '?4', bs: '?5' }))
    .bind(sinCeros(p.referencia), p.conductorId, a.id, p.pais, p.bs)
    .first();
  if (repetida && (await yaAcreditada(db, a, p))) return yaRegistrada();
  if (repetida)
    return new ErrorDatos(
      'Esa referencia ya se usó en otra recarga. No se acreditó nada. Revisa el número en tu banco.',
      'referencia',
      409,
    );
  const pendiente = await db
    .prepare(
      "SELECT 1 FROM recargas_pago_movil WHERE conductor_id = ? AND estado = 'pendiente' LIMIT 1",
    )
    .bind(p.conductorId)
    .first();
  if (pendiente)
    return new ErrorDatos(
      'Ese conductor ya tiene un pago esperando en «Pagos reportados». Atiende primero esa tarjeta.',
      'pendiente',
      409,
    );
  const directa = await db
    .prepare(ventaDirectaParecida({ conductor: '?1', monto: '?2' }))
    .bind(p.conductorId, p.monto)
    .first();
  if (directa)
    return new ErrorDatos(
      `En las últimas ${HORAS_VENTA_PARECIDA} horas ya le vendiste ese mismo monto a este conductor en «Vender saldo». No se acreditó otra vez. Si es otro pago, pídele que lo envíe desde su app.`,
      'conductor',
      409,
    );
  const enEfectivo = p.esOtroPago
    ? null
    : await db
        .prepare(ventaDirectaParecida({ conductor: '?1', monto: '?2', enEfectivo: true }))
        .bind(p.conductorId, p.monto)
        .first();
  if (enEfectivo)
    return new ErrorDatos(
      `En las últimas ${HORAS_VENTA_PARECIDA} horas ya le vendiste ese mismo monto a este conductor, anotado en efectivo. No se acreditó otra vez. Si este es otro pago, confírmalo con tu PIN.`,
      'efectivo',
      409,
    );
  const dia = await db.prepare(EN_EL_DIA.replace('?4', '?1')).bind(a.id).first<{ usado: number }>();
  const usado = Number(dia?.usado ?? 0);
  if (usado + p.monto > p.reglas.maximoDia)
    return new ErrorDatos(
      `Sin el comprobante del conductor puedes acreditar hasta ${dolaresEnPalabras(p.reglas.maximoDia)} en 24 horas y ya llevas ${dolaresEnPalabras(usado)}. No se acreditó nada.`,
      'bs',
      409,
    );
  return new ErrorDatos('Adjunta la captura de este pago: esa ya se usó.', 'captura', 409);
}
