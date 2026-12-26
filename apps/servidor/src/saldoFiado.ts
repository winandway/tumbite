import { formatearMonto, numeroRecibo } from '@tumbite/compartido';
import { sha256 } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { cuentaDeConductor, fiadoMaximoDe } from './saldoConductores';
import {
  type ClaseRecibo,
  deudaFiado,
  reciboDe,
  sentenciaRecibo,
  sqlDeudaFiado,
} from './saldoFiadoSql';
import { ErrorDatos } from './validar';

/**
 * C-FIADO-RECIBO (26 dic 2026, Richard, caso C-6) — todos los países. La deuda del fiado de un
 * conductor: cuánto debe, sus pagos (con captura obligatoria), las anulaciones (con motivo y autor,
 * conservando la fila) y el paso de una carga manual vieja a fiado. Cada movimiento deja su recibo en
 * el mismo lote y un aviso a la persona.
 *
 * Lo que NO hace, a propósito: no toca el libro ni las ganancias, no cobra solo, no convierte monedas
 * y no cambia lo que se puede retirar (`retirable.ts` queda igual: el prepago nunca se retira).
 */

const debeTexto = (debe: number, moneda: string, i: 'es' | 'en') =>
  debe > 0
    ? i === 'en'
      ? `You now owe ${formatearMonto(debe, moneda, 'en')}.`
      : `Ahora debes ${formatearMonto(debe, moneda, 'es')}.`
    : i === 'en'
      ? 'You owe nothing.'
      : 'No debes nada.';

type QueAviso = 'fiado' | 'pago' | 'anulacion_fiado' | 'anulacion_pago';
const TEXTOS_AVISO = new Map<
  QueAviso,
  { titulo: { es: string; en: string }; frase: (m: string, i: 'es' | 'en') => string }
>([
  [
    'fiado',
    {
      titulo: { es: 'Saldo fiado', en: 'Balance on credit' },
      frase: (m, i) =>
        i === 'en'
          ? `Divoox gave you ${m} of balance on credit. It is never charged automatically: you pay it to the team.`
          : `Divoox te fió ${m} de saldo. No se descuenta solo: lo pagas con el equipo.`,
    },
  ],
  [
    'pago',
    {
      titulo: { es: 'Recibimos tu pago', en: 'We got your payment' },
      frase: (m, i) =>
        i === 'en' ? `We recorded your payment of ${m}.` : `Anotamos tu pago de ${m}.`,
    },
  ],
  [
    'anulacion_fiado',
    {
      titulo: { es: 'Fiado anulado', en: 'Credit voided' },
      frase: (m, i) =>
        i === 'en'
          ? `The team voided a credit of ${m}: you no longer owe it.`
          : `El equipo anuló un fiado de ${m}: ya no lo debes.`,
    },
  ],
  [
    'anulacion_pago',
    {
      titulo: { es: 'Pago de fiado anulado', en: 'Credit payment voided' },
      frase: (m, i) =>
        i === 'en'
          ? `The team voided a payment of ${m} that was recorded by mistake.`
          : `El equipo anuló un pago de ${m} que se había anotado por error.`,
    },
  ],
]);

/** El aviso a la persona en cada fiado, pago o anulación (queda en su campana con lo que debe). */
export async function avisarFiado(
  env: Env | undefined,
  db: D1Database,
  conductorId: string,
  que: QueAviso,
  monto: number,
  moneda: string,
  debe: number,
) {
  if (!env) return;
  const t = TEXTOS_AVISO.get(que);
  if (!t) return;
  const cuerpo = (i: 'es' | 'en') =>
    `${t.frase(formatearMonto(monto, moneda, i), i)} ${debeTexto(debe, moneda, i)}`;
  const titulos = t.titulo;
  try {
    await notificar(env, db, { id: conductorId, app: 'repartidor' }, (i) => ({
      titulo: i === 'en' ? titulos.en : titulos.es,
      cuerpo: cuerpo(i === 'en' ? 'en' : 'es'),
      datos: { tipo: 'fiado' },
      canal: 'dinero',
    }));
  } catch (e) {
    console.error('fiado: no salió el aviso', String(e));
  }
}

const hechoCon = async (
  db: D1Database,
  clase: ClaseRecibo,
  referencia: string,
  moneda: string,
  conductorId: string,
) => ({
  id: referencia,
  moneda,
  debe: await deudaFiado(db, conductorId, moneda),
  recibo: await reciboDe(db, clase, referencia),
});

/** La clave de la captura en el almacén privado. */
export const claveCapturaFiado = (conductorId: string, archivo: string) =>
  `fiado-pago/${conductorId}/${archivo}`;

/**
 * Registrar un pago del fiado. Captura obligatoria; nunca más de lo que debe (se le dice cuánto debe);
 * el mismo pedido dos veces es un solo pago; una referencia ya usada avisa antes de guardar.
 */
export async function registrarPagoFiado(
  env: Env | undefined,
  db: D1Database,
  p: {
    conductorId: string;
    monto: number;
    captura: string;
    referencia: string;
    clave: string;
    autorId: string;
    confirmarReferencia?: boolean;
  },
) {
  if (!Number.isSafeInteger(p.monto) || p.monto <= 0)
    throw new ErrorDatos('El monto no es válido.', 'monto', 400);
  if (!p.captura) throw new ErrorDatos('Sube la captura del pago.', 'captura', 422);
  const cuenta = await cuentaDeConductor(db, p.conductorId);
  const id = (await sha256(`pago-fiado:${p.conductorId}:${p.clave}`)).slice(0, 32);
  const yaEsta = () => db.prepare('SELECT 1 AS si FROM pagos_fiado WHERE id = ?').bind(id).first();
  const guardado = await db
    .prepare('SELECT monto, captura FROM pagos_fiado WHERE id = ?')
    .bind(id)
    .first<{ monto: number; captura: string }>();
  if (guardado) {
    // El mismo pedido otra vez devuelve lo hecho; con otros datos NO contesta éxito.
    if (Number(guardado.monto) !== p.monto || guardado.captura !== p.captura)
      throw new ErrorDatos(
        `Ese pago ya se guardó por ${formatearMonto(Number(guardado.monto), cuenta.moneda, 'es')}. Para anotar otro, cierra este formulario y ábrelo de nuevo.`,
        'clave',
        409,
      );
    return hechoCon(db, 'pago_fiado', id, cuenta.moneda, p.conductorId);
  }
  // Una captura es de UN pago (la carpeta es de la persona: basta mirar los suyos).
  const capturaUsada = () =>
    db
      .prepare('SELECT 1 AS si FROM pagos_fiado WHERE conductor_id = ? AND captura = ? LIMIT 1')
      .bind(p.conductorId, p.captura)
      .first();
  const errorCaptura = () =>
    new ErrorDatos(
      'Esa captura ya se usó en otro pago. Sube la captura de este pago.',
      'captura',
      409,
    );
  if (await capturaUsada()) throw errorCaptura();
  const debe = await deudaFiado(db, p.conductorId, cuenta.moneda);
  if (debe <= 0) throw new ErrorDatos('Esta persona no debe nada de fiado.', 'monto', 409);
  const deMas = () =>
    new ErrorDatos(
      `Esta persona debe ${formatearMonto(debe, cuenta.moneda, 'es')}. El pago no puede ser mayor que lo que debe.`,
      'monto',
      422,
    );
  if (p.monto > debe) throw deMas();
  const referencia = p.referencia.trim().slice(0, 60);
  if (referencia && !p.confirmarReferencia) {
    const usada = await db
      .prepare(
        `SELECT 1 AS si FROM pagos_fiado WHERE referencia = ? AND anulado_en IS NULL LIMIT 1`,
      )
      .bind(referencia)
      .first();
    if (usada)
      throw new ErrorDatos(
        'Esa referencia ya se usó en otro pago de fiado. Revísala; si es correcta, confirma y guarda.',
        'referencia_usada',
        409,
      );
  }
  const comun = {
    conductorId: p.conductorId,
    zonaId: cuenta.zonaId,
    pais: cuenta.pais,
    moneda: cuenta.moneda,
    monto: p.monto,
    autorId: p.autorId,
  };
  const res = await db.batch([
    db
      .prepare(
        // Una sola orden: el pago entra SOLO si la deuda de ese momento lo cubre.
        `INSERT OR IGNORE INTO pagos_fiado (id, conductor_id, zona_id, pais, moneda, monto, captura, referencia, autor_id)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9 WHERE ${sqlDeudaFiado('?2', '?5')} >= ?6
            AND NOT EXISTS (SELECT 1 FROM pagos_fiado otro WHERE otro.conductor_id = ?2 AND otro.captura = ?7)`,
      )
      .bind(
        id,
        p.conductorId,
        cuenta.zonaId,
        cuenta.pais,
        cuenta.moneda,
        p.monto,
        p.captura,
        referencia,
        p.autorId,
      ),
    sentenciaRecibo(db, { ...comun, clase: 'pago_fiado', referencia: id, motivo: 'pago_fiado' }),
  ]);
  if (!Number(res[0]?.meta?.changes ?? 0) && !(await yaEsta()))
    // No entró: o otro pago se llevó la captura en el mismo instante, o la deuda ya no lo cubre.
    throw (await capturaUsada()) ? errorCaptura() : deMas();
  const hecho = await hechoCon(db, 'pago_fiado', id, cuenta.moneda, p.conductorId);
  await avisarFiado(env, db, p.conductorId, 'pago', p.monto, cuenta.moneda, hecho.debe);
  return hecho;
}

const motivoObligatorio = (motivo: string) => {
  const m = motivo.trim().slice(0, 200);
  if (m.length < 5) throw new ErrorDatos('Escribe por qué se anula.', 'motivo', 422);
  return m;
};

type Fila = {
  id: string;
  conductor_id: string;
  zona_id: string | null;
  pais: string;
  moneda: string;
  monto: number;
  anulado_en: string | null;
};

/**
 * Anular un fiado (se anotó por error o Divoox lo perdona). La fila se conserva con quién y por qué.
 * Solo si lo que la persona debe todavía cubre ese fiado: lo ya pagado no se borra anulando.
 */
export async function anularFiado(
  env: Env | undefined,
  db: D1Database,
  p: { fiadoId: string; motivo: string; autorId: string },
) {
  const motivo = motivoObligatorio(p.motivo);
  const f = await db
    .prepare('SELECT * FROM fiados_conductor WHERE id = ?')
    .bind(p.fiadoId)
    .first<Fila>();
  if (!f) throw new ErrorDatos('Ese fiado no existe.', undefined, 404);
  if (f.anulado_en) throw new ErrorDatos('Ese fiado ya estaba anulado.', undefined, 409);
  const res = await db.batch([
    db
      .prepare(
        `UPDATE fiados_conductor SET anulado_en = datetime('now'), anulado_por = ?2, anulado_motivo = ?3
          WHERE id = ?1 AND anulado_en IS NULL AND ${sqlDeudaFiado('fiados_conductor.conductor_id', 'fiados_conductor.moneda')} >= monto`,
      )
      .bind(f.id, p.autorId, motivo),
    sentenciaRecibo(db, {
      clase: 'anulacion_fiado',
      referencia: f.id,
      conductorId: f.conductor_id,
      zonaId: f.zona_id,
      pais: f.pais,
      moneda: f.moneda,
      monto: Number(f.monto),
      motivo: 'anulacion_fiado',
      autorId: p.autorId,
    }),
  ]);
  if (!Number(res[0]?.meta?.changes ?? 0))
    throw new ErrorDatos(
      'Ese fiado ya está pagado en parte: lo que debe es menos que el fiado. Anula primero el pago que esté mal.',
      undefined,
      409,
    );
  const hecho = await hechoCon(db, 'anulacion_fiado', f.id, f.moneda, f.conductor_id);
  await avisarFiado(
    env,
    db,
    f.conductor_id,
    'anulacion_fiado',
    Number(f.monto),
    f.moneda,
    hecho.debe,
  );
  return hecho;
}

/** Anular un pago anotado por error: la deuda vuelve a subir. La fila se conserva. */
export async function anularPagoFiado(
  env: Env | undefined,
  db: D1Database,
  p: { pagoId: string; motivo: string; autorId: string },
) {
  const motivo = motivoObligatorio(p.motivo);
  const f = await db.prepare('SELECT * FROM pagos_fiado WHERE id = ?').bind(p.pagoId).first<Fila>();
  if (!f) throw new ErrorDatos('Ese pago no existe.', undefined, 404);
  if (f.anulado_en) throw new ErrorDatos('Ese pago ya estaba anulado.', undefined, 409);
  const res = await db.batch([
    db
      .prepare(
        `UPDATE pagos_fiado SET anulado_en = datetime('now'), anulado_por = ?2, anulado_motivo = ?3
          WHERE id = ?1 AND anulado_en IS NULL`,
      )
      .bind(f.id, p.autorId, motivo),
    sentenciaRecibo(db, {
      clase: 'anulacion_pago',
      referencia: f.id,
      conductorId: f.conductor_id,
      zonaId: f.zona_id,
      pais: f.pais,
      moneda: f.moneda,
      monto: Number(f.monto),
      motivo: 'anulacion_pago',
      autorId: p.autorId,
    }),
  ]);
  if (!Number(res[0]?.meta?.changes ?? 0))
    throw new ErrorDatos('Ese pago ya estaba anulado.', undefined, 409);
  const hecho = await hechoCon(db, 'anulacion_pago', f.id, f.moneda, f.conductor_id);
  await avisarFiado(
    env,
    db,
    f.conductor_id,
    'anulacion_pago',
    Number(f.monto),
    f.moneda,
    hecho.debe,
  );
  return hecho;
}

/**
 * Pasar a fiado una carga manual que ya se hizo (se cargó como otra cosa y era un fiado). Solo cargas
 * `manual`, una sola vez (el fiado toma el id de la carga), con motivo y autor, y sin pasar el tope.
 */
export async function pasarCargaAFiado(
  env: Env | undefined,
  db: D1Database,
  p: { cargaId: string; motivo: string; autorId: string },
) {
  const motivo = p.motivo.trim().slice(0, 200);
  if (motivo.length < 5) throw new ErrorDatos('Escribe por qué pasa a fiado.', 'motivo', 422);
  const c = await db
    .prepare(
      'SELECT id, conductor_id, zona_id, pais, moneda, monto, tipo FROM cargas_saldo_conductor WHERE id = ?',
    )
    .bind(p.cargaId)
    .first<Fila & { tipo: string }>();
  if (!c) throw new ErrorDatos('Esa carga no existe.', undefined, 404);
  if (c.tipo !== 'manual')
    throw new ErrorDatos(
      'Un regalo no se puede pasar a fiado: solo una carga del equipo.',
      undefined,
      409,
    );
  if (await db.prepare('SELECT 1 AS si FROM fiados_conductor WHERE id = ?').bind(c.id).first())
    throw new ErrorDatos('Esa carga ya es un fiado.', undefined, 409);
  const tope = fiadoMaximoDe(c.moneda);
  const res = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO fiados_conductor (id, conductor_id, zona_id, pais, moneda, monto, origen, nota, autor_id)
         SELECT x.id, x.conductor_id, x.zona_id, x.pais, x.moneda, x.monto, 'paso', ?2, ?3
           FROM cargas_saldo_conductor x
          WHERE x.id = ?1 AND x.tipo = 'manual'
            AND ${sqlDeudaFiado('x.conductor_id', 'x.moneda')} + x.monto <= ?4`,
      )
      .bind(c.id, motivo, p.autorId, tope),
    sentenciaRecibo(db, {
      clase: 'paso_a_fiado',
      referencia: c.id,
      conductorId: c.conductor_id,
      zonaId: c.zona_id,
      pais: c.pais,
      moneda: c.moneda,
      monto: Number(c.monto),
      motivo: 'paso_a_fiado',
      autorId: p.autorId,
    }),
  ]);
  if (!Number(res[0]?.meta?.changes ?? 0)) {
    const debe = await deudaFiado(db, c.conductor_id, c.moneda);
    throw new ErrorDatos(
      `Esta persona ya debe ${formatearMonto(debe, c.moneda, 'es')} de fiado. Con esta carga pasaría el máximo de ${formatearMonto(tope, c.moneda, 'es')} que se le puede fiar.`,
      undefined,
      422,
    );
  }
  const hecho = await hechoCon(db, 'paso_a_fiado', c.id, c.moneda, c.conductor_id);
  await avisarFiado(env, db, c.conductor_id, 'fiado', Number(c.monto), c.moneda, hecho.debe);
  return hecho;
}

const nombreLimpio = (n: unknown) => String(n ?? '').replace('Tumbite', 'Divoox');

/** La cuenta del fiado de una persona: lo que debe y cada movimiento con la deuda corrida. */
export async function fiadoDeConductor(db: D1Database, conductorId: string) {
  const cuenta = await cuentaDeConductor(db, conductorId);
  const [fiados, pagos, recibos, cargas] = await Promise.all([
    db
      .prepare(
        `SELECT f.*, a.nombre AS autor, b.nombre AS anulador FROM fiados_conductor f
           LEFT JOIN usuarios a ON a.id = f.autor_id LEFT JOIN usuarios b ON b.id = f.anulado_por
          WHERE f.conductor_id = ? ORDER BY f.creado_en LIMIT 500`,
      )
      .bind(conductorId)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT g.*, a.nombre AS autor, b.nombre AS anulador FROM pagos_fiado g
           LEFT JOIN usuarios a ON a.id = g.autor_id LEFT JOIN usuarios b ON b.id = g.anulado_por
          WHERE g.conductor_id = ? ORDER BY g.creado_en LIMIT 500`,
      )
      .bind(conductorId)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT r.id, r.numero, r.clase, r.referencia, r.monto, r.moneda, r.motivo, r.creado_en FROM recibos_saldo r
          WHERE r.conductor_id = ? ORDER BY r.numero DESC LIMIT 200`,
      )
      .bind(conductorId)
      .all<Record<string, unknown>>(),
    // Las cargas del equipo que todavía se pueden pasar a fiado.
    db
      .prepare(
        `SELECT c.id, c.monto, c.moneda, c.motivo, c.creado_en FROM cargas_saldo_conductor c
          WHERE c.conductor_id = ? AND c.tipo = 'manual'
            AND NOT EXISTS (SELECT 1 FROM fiados_conductor f WHERE f.id = c.id)
          ORDER BY c.creado_en DESC LIMIT 30`,
      )
      .bind(conductorId)
      .all<Record<string, unknown>>(),
  ]);
  const numeroDe = new Map(
    recibos.results.map((r) => [`${String(r.clase)}:${String(r.referencia)}`, r] as const),
  );
  const recibo = (clase: ClaseRecibo, ref: string) => {
    const r = numeroDe.get(`${clase}:${ref}`);
    return r ? { id: String(r.id), numero: numeroRecibo(Number(r.numero)) } : null;
  };
  type Mov = {
    cuando: string;
    que: 'fiado' | 'pago' | 'anulacion_fiado' | 'anulacion_pago';
    id: string;
    monto: number;
    moneda: string;
    cambio: number;
    autor: string;
    nota: string;
    captura: string | null;
    referencia: string;
    anulado: boolean;
    recibo: { id: string; numero: string } | null;
    debe: number;
  };
  const movs: Mov[] = [];
  for (const f of fiados.results) {
    const b = {
      id: String(f.id),
      monto: Number(f.monto),
      moneda: String(f.moneda),
      captura: null,
      referencia: '',
      anulado: f.anulado_en != null,
      debe: 0,
    };
    movs.push({
      ...b,
      cuando: String(f.creado_en),
      que: 'fiado',
      cambio: b.monto,
      autor: nombreLimpio(f.autor),
      nota: String(f.nota ?? ''),
      recibo: recibo(f.origen === 'paso' ? 'paso_a_fiado' : 'carga', b.id) ?? recibo('carga', b.id),
    });
    if (f.anulado_en != null)
      movs.push({
        ...b,
        cuando: String(f.anulado_en),
        que: 'anulacion_fiado',
        cambio: -b.monto,
        autor: nombreLimpio(f.anulador),
        nota: String(f.anulado_motivo ?? ''),
        recibo: recibo('anulacion_fiado', b.id),
      });
  }
  for (const g of pagos.results) {
    const b = {
      id: String(g.id),
      monto: Number(g.monto),
      moneda: String(g.moneda),
      captura: String(g.captura),
      referencia: String(g.referencia ?? ''),
      anulado: g.anulado_en != null,
      debe: 0,
    };
    movs.push({
      ...b,
      cuando: String(g.creado_en),
      que: 'pago',
      cambio: -b.monto,
      autor: nombreLimpio(g.autor),
      nota: '',
      recibo: recibo('pago_fiado', b.id),
    });
    if (g.anulado_en != null)
      movs.push({
        ...b,
        cuando: String(g.anulado_en),
        que: 'anulacion_pago',
        cambio: b.monto,
        autor: nombreLimpio(g.anulador),
        nota: String(g.anulado_motivo ?? ''),
        recibo: recibo('anulacion_pago', b.id),
      });
  }
  movs.sort((a, b) => a.cuando.localeCompare(b.cuando));
  const corrida = new Map<string, number>();
  for (const m of movs) {
    const d = (corrida.get(m.moneda) ?? 0) + m.cambio;
    corrida.set(m.moneda, d);
    m.debe = d;
  }
  return {
    moneda: cuenta.moneda,
    debe: await deudaFiado(db, conductorId, cuenta.moneda),
    tope: fiadoMaximoDe(cuenta.moneda),
    // Lo más nuevo arriba.
    movimientos: movs.reverse(),
    recibos: recibos.results.map((r) => ({
      id: String(r.id),
      numero: numeroRecibo(Number(r.numero)),
      clase: String(r.clase),
      motivo: String(r.motivo),
      monto: Number(r.monto),
      moneda: String(r.moneda),
      creadoEn: String(r.creado_en),
    })),
    cargasParaPasar: cargas.results.map((c) => ({
      id: String(c.id),
      monto: Number(c.monto),
      moneda: String(c.moneda),
      motivo: String(c.motivo),
      creadoEn: String(c.creado_en),
    })),
  };
}

/** Un recibo con todo (para el equipo) y su versión pública (lo mínimo, para compartir). */
export async function leerRecibo(db: D1Database, por: { id: string } | { llave: string }) {
  const f = await db
    .prepare(
      `SELECT r.*, u.nombre AS conductor, a.nombre AS autor, z.nombre AS ciudad,
              -- El recibo de una carga solo se anula con el fiado que nació CON ella; el de «pasó a
              -- fiado», con el fiado que nació de pasarla. Anular ese fiado no anula la carga.
              CASE WHEN r.clase IN ('carga', 'paso_a_fiado')
                     THEN (SELECT x.anulado_en FROM fiados_conductor x WHERE x.id = r.referencia
                            AND x.origen = CASE r.clase WHEN 'carga' THEN 'carga' ELSE 'paso' END)
                   WHEN r.clase = 'pago_fiado'
                     THEN (SELECT x.anulado_en FROM pagos_fiado x WHERE x.id = r.referencia)
              END AS anulado_en
         FROM recibos_saldo r JOIN usuarios u ON u.id = r.conductor_id
         LEFT JOIN usuarios a ON a.id = r.autor_id LEFT JOIN zonas z ON z.id = r.zona_id
        WHERE ${'id' in por ? 'r.id' : 'r.llave'} = ?`,
    )
    .bind('id' in por ? por.id : por.llave)
    .first<Record<string, unknown>>();
  if (!f) return null;
  const publico = {
    numero: numeroRecibo(Number(f.numero)),
    // Solo el nombre de pila: el recibo se comparte por WhatsApp.
    nombre: String(f.conductor).trim().split(/\s+/)[0] ?? '',
    monto: Number(f.monto),
    moneda: String(f.moneda),
    motivo: String(f.motivo),
    fecha: String(f.creado_en),
    estado: f.anulado_en == null ? ('vigente' as const) : ('anulado' as const),
  };
  return {
    publico,
    interno: {
      ...publico,
      id: String(f.id),
      llave: String(f.llave),
      clase: String(f.clase),
      conductorId: String(f.conductor_id),
      conductor: String(f.conductor),
      ciudad: f.ciudad == null ? null : String(f.ciudad),
      autor: f.autor == null ? null : nombreLimpio(f.autor),
      debeDespues: f.debe_despues == null ? null : Number(f.debe_despues),
    },
  };
}

/** Quién debe fiado, por ciudad (o en todas): para las tarjetas «quién debe». */
export async function deudoresFiado(db: D1Database, zonaId: string | null) {
  const { results } = await db
    .prepare(
      `SELECT * FROM (
         SELECT f.conductor_id AS id, f.moneda, u.nombre, u.telefono, z.nombre AS ciudad, MAX(f.zona_id) AS zona_id,
                ${sqlDeudaFiado('f.conductor_id', 'f.moneda')} AS debe, MIN(f.creado_en) AS desde
           FROM fiados_conductor f JOIN usuarios u ON u.id = f.conductor_id
           LEFT JOIN zonas z ON z.id = f.zona_id
          WHERE f.anulado_en IS NULL AND (?1 IS NULL OR f.zona_id = ?1)
          GROUP BY f.conductor_id, f.moneda
       ) WHERE debe > 0 ORDER BY debe DESC LIMIT 500`,
    )
    .bind(zonaId)
    .all<Record<string, unknown>>();
  return results.map((r) => ({
    id: String(r.id),
    nombre: String(r.nombre),
    celular: r.telefono == null ? '' : String(r.telefono),
    ciudad: r.ciudad == null ? null : String(r.ciudad),
    zonaId: r.zona_id == null ? null : String(r.zona_id),
    moneda: String(r.moneda),
    debe: Number(r.debe),
    desde: String(r.desde),
  }));
}
