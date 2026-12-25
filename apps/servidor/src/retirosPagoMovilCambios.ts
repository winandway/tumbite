import { bancoVenezuela, formatearMonto } from '@tumbite/compartido';
import { nuevoId } from './cripto';
import type { Env } from './env';
import type { QuienOpera } from './gerentesOperaciones';
import { notificar } from './notificaciones';
import {
  anularRetiroPagoMovil,
  correosRevisorExtra,
  datosPagoMovil,
  retiroDeZona,
  sqlDeRevision,
} from './retirosPagoMovil';
import { ErrorDatos } from './validar';

/**
 * C-RETIRO-CORREGIR-DATOS (25 dic 2026, Gerencia; caso real de Valencia: una cédula con una cifra de
 * más) — Venezuela y todo país donde el Gerente paga el retiro. Un retiro POR PAGAR con los datos mal
 * escritos se arregla sin llamar a Divoox:
 * - el Gerente de SU zona (o su Gerente de Operaciones) corrige banco, cédula o celular, o lo devuelve
 *   con un motivo;
 * - el conductor corrige los suyos.
 * Nunca cambia el monto, el conductor ni la zona. Cada cambio deja su fila en
 * `retiros_pago_movil_cambios` (quién, cuándo, lo de antes y lo nuevo) en la MISMA tanda que cambia el
 * retiro, y las dos sentencias exigen que siga por pagar: contra «Marcar como pagado» gana uno solo.
 */
export type DatosPagoMovil = { banco: string; cedula: string; telefono: string };
type QuienCambia =
  | { por: 'gerente' | 'operaciones'; agenteId: string; operadorId: string | null }
  | { por: 'conductor' };

export const quienDelPanel = (a: QuienOpera): QuienCambia => ({
  por: a.operador ? 'operaciones' : 'gerente',
  agenteId: a.id,
  operadorId: a.operador?.id ?? null,
});

const YA_CERRADO = 'Ese retiro ya no está por pagar. No se cambió nada.';

const estadoDe = (db: D1Database, id: string) =>
  db
    .prepare('SELECT estado, banco, cedula, telefono FROM retiros_pago_movil WHERE id = ?')
    .bind(id)
    .first<DatosPagoMovil & { estado: string }>();

/** La corrección, ya sabiendo que quien la pide puede tocar ESE retiro. Lo nuevo, o null si no cambió. */
async function corregir(
  db: D1Database,
  f: { id: string; pais: string; estado: string; conductor_id: string; zona_id: string },
  p: DatosPagoMovil,
  quien: QuienCambia,
) {
  if (f.estado !== 'pendiente') throw new ErrorDatos(YA_CERRADO, undefined, 409);
  const d = datosPagoMovil(f.pais, p);
  const donde = `id = ?1 AND conductor_id = ?2 AND zona_id = ?3 AND estado = 'pendiente'
          AND (banco <> ?4 OR cedula <> ?5 OR telefono <> ?6)`;
  const llaves = [f.id, f.conductor_id, f.zona_id, d.banco, d.cedula, d.telefono];
  const r = await db.batch([
    db
      .prepare(
        `INSERT INTO retiros_pago_movil_cambios (id, retiro_id, conductor_id, accion, hecho_por, agente_id,
                operador_id, banco_antes, cedula_antes, telefono_antes, banco, cedula, telefono)
         SELECT ?7, id, conductor_id, 'corregido', ?8, ?9, ?10, banco, cedula, telefono, ?4, ?5, ?6
           FROM retiros_pago_movil WHERE ${donde}`,
      )
      .bind(
        ...llaves,
        nuevoId(),
        quien.por,
        quien.por === 'conductor' ? null : quien.agenteId,
        quien.por === 'conductor' ? null : quien.operadorId,
      ),
    db
      .prepare(
        `UPDATE retiros_pago_movil SET banco = ?4, cedula = ?5, telefono = ?6 WHERE ${donde}`,
      )
      .bind(...llaves),
  ]);
  if (r[1]?.meta.changes) return d;
  // Sin cambio: o ya tenía esos mismos datos (un toque repetido) o se cerró mientras tanto.
  if ((await estadoDe(db, f.id))?.estado === 'pendiente') return null;
  throw new ErrorDatos(YA_CERRADO, undefined, 409);
}

// Cédula y celular van tapados en los avisos: se leen en la pantalla bloqueada de un teléfono.
const fin = (x: string) => `···${x.replace(/\D/g, '').slice(-3)}`;
const loQueCambio = (pais: string, antes: DatosPagoMovil, d: DatosPagoMovil, i: 'es' | 'en') =>
  [
    antes.banco !== d.banco &&
      `${i === 'es' ? 'banco' : 'bank'}: ${conNombre(pais, antes.banco)} → ${conNombre(pais, d.banco)}`,
    antes.cedula !== d.cedula &&
      `${i === 'es' ? 'cédula' : 'ID number'}: ${fin(antes.cedula)} → ${fin(d.cedula)}`,
    antes.telefono !== d.telefono &&
      `${i === 'es' ? 'celular' : 'phone'}: ${fin(antes.telefono)} → ${fin(d.telefono)}`,
  ]
    .filter(Boolean)
    .join('; ');

/**
 * Condición del tesorero (25 dic 2026): cuando el cambio lo hace el Gerente de Operaciones, el Gerente
 * de Zona lo sabe en el momento (el mismo aviso de las recargas, que abre su pestaña «Retiros»): quién,
 * qué retiro y qué cambió. Si lo hace el propio Gerente no se le avisa a sí mismo.
 */
async function avisarAlGerente(
  env: Env,
  db: D1Database,
  a: QuienOpera,
  f: { conductor_id: string; monto: number; moneda: string },
  accion: 'corregido' | 'devuelto',
  detalle: (i: 'es' | 'en') => string,
) {
  if (!a.operador || !a.usuario_id) return;
  const operador = a.operador.nombre;
  const persona = await db
    .prepare('SELECT nombre FROM usuarios WHERE id = ?')
    .bind(f.conductor_id)
    .first<{ nombre: string }>();
  const conductor = persona?.nombre ?? '';
  await notificar(env, db, a.usuario_id, (i) => {
    const monto = formatearMonto(Number(f.monto), f.moneda, i);
    const datos = { tipo: 'retiro_pago_movil', ruta: '/es/gerente?vista=retiros' };
    return i === 'es'
      ? {
          titulo: accion === 'corregido' ? 'Corrigieron un retiro' : 'Devolvieron un retiro',
          cuerpo: `${operador}, tu Gerente de Operaciones, ${accion === 'corregido' ? 'corrigió' : 'devolvió'} el retiro de ${monto} de ${conductor}. ${detalle(i)}`,
          canal: 'dinero',
          datos,
        }
      : {
          titulo: accion === 'corregido' ? 'A payout was corrected' : 'A payout was returned',
          cuerpo: `${operador}, your Operations Manager, ${accion === 'corregido' ? 'corrected' : 'returned'} ${conductor}’s ${monto} payout. ${detalle(i)}`,
          canal: 'dinero',
          datos,
        };
  }).catch((e: unknown) => console.error('retiro pago móvil: aviso al Gerente', e));
}

/** El Gerente de la zona (o su Gerente de Operaciones) corrige los datos y el conductor se entera. */
export async function corregirRetiroDeZona(
  env: Env,
  db: D1Database,
  a: QuienOpera,
  id: string,
  p: DatosPagoMovil,
) {
  const f = await retiroDeZona(db, a, id, correosRevisorExtra(env));
  const d = await corregir(db, f, p, quienDelPanel(a));
  if (!d) return;
  await avisarAlGerente(env, db, a, f, 'corregido', (i) =>
    i === 'es'
      ? `Cambió ${loQueCambio(f.pais, f, d, i)}.`
      : `Changed ${loQueCambio(f.pais, f, d, i)}.`,
  );
  await notificar(env, db, { id: f.conductor_id, app: 'repartidor' }, (i) =>
    i === 'es'
      ? {
          titulo: 'Corregimos los datos de tu retiro',
          cuerpo:
            'Tu Gerente de Zona corrigió el pago móvil de tu retiro en proceso. Abre tu billetera y comprueba que esté bien.',
          canal: 'dinero',
        }
      : {
          titulo: 'Your withdrawal details were corrected',
          cuerpo:
            'Your Zone Manager corrected the payment details of your withdrawal. Open your wallet and check them.',
          canal: 'dinero',
        },
  ).catch((e: unknown) => console.error('retiro pago móvil: aviso de corrección', e));
}

/** El conductor corrige SU retiro por pagar. El de otra persona no existe para él (404). */
export async function corregirMiRetiro(
  db: D1Database,
  conductorId: string,
  id: string,
  p: DatosPagoMovil,
) {
  const f = await db
    .prepare(
      'SELECT id, pais, estado, conductor_id, zona_id FROM retiros_pago_movil WHERE id = ? AND conductor_id = ?',
    )
    .bind(id, conductorId)
    .first<{ id: string; pais: string; estado: string; conductor_id: string; zona_id: string }>();
  if (!f) throw new ErrorDatos('No encontramos ese retiro.', undefined, 404);
  await corregir(db, f, p, { por: 'conductor' });
}

/** «Devolver al conductor»: se anula con su motivo y el monto vuelve a sus ganancias, una sola vez. */
export async function devolverRetiroDeZona(
  env: Env,
  db: D1Database,
  a: QuienOpera,
  id: string,
  motivo: string,
) {
  const extra = correosRevisorExtra(env);
  const f = await retiroDeZona(db, a, id, extra);
  const limpio = motivo.replace(/\s+/g, ' ').trim().slice(0, 200);
  const quien = quienDelPanel(a);
  // El registro va delante en la misma tanda y con la misma condición: hay fila si, y solo si, se anula.
  await anularRetiroPagoMovil(db, id, limpio, {
    zonaId: a.zona_id,
    antes: db
      .prepare(
        `INSERT INTO retiros_pago_movil_cambios (id, retiro_id, conductor_id, accion, hecho_por, agente_id,
                operador_id, motivo, banco_antes, cedula_antes, telefono_antes, banco, cedula, telefono)
         SELECT ?1, r.id, r.conductor_id, 'devuelto', ?2, ?3, ?4, ?5, r.banco, r.cedula, r.telefono,
                r.banco, r.cedula, r.telefono
           FROM retiros_pago_movil r JOIN usuarios u ON u.id = r.conductor_id
          WHERE r.id = ?6 AND r.zona_id = ?7 AND r.estado = 'pendiente' AND NOT ${sqlDeRevision('u', '?8')}`,
      )
      .bind(nuevoId(), quien.por, a.id, a.operador?.id ?? null, limpio, id, a.zona_id, extra),
  });
  // El motivo lo escribe una persona: si puso la cédula o el celular, en el aviso salen tapados.
  const tapado = limpio.replace(/\d[\d.\s-]{4,}\d/g, fin);
  await avisarAlGerente(env, db, a, f, 'devuelto', (i) =>
    i === 'es' ? `Motivo: ${tapado}.` : `Reason: ${tapado}.`,
  );
  const usd = (Number(f.monto) / 100).toFixed(2);
  await notificar(env, db, { id: f.conductor_id, app: 'repartidor' }, (i) =>
    i === 'es'
      ? {
          titulo: 'Tu retiro fue devuelto',
          cuerpo: `Tus $${usd} volvieron a tus ganancias. Motivo: ${limpio}. Revisa tus datos y pídelo otra vez.`,
          canal: 'dinero',
        }
      : {
          titulo: 'Your withdrawal was returned',
          cuerpo: `Your $${usd} went back to your earnings. Reason: ${limpio}. Check your details and request it again.`,
          canal: 'dinero',
        },
  ).catch((e: unknown) => console.error('retiro pago móvil: aviso de devolución', e));
}

const conNombre = (pais: string, banco: string) =>
  pais === 'VE' ? (bancoVenezuela(banco)?.nombre ?? banco) : banco;

/** Los cambios de una lista de retiros, el más nuevo primero, para el panel del Gerente y el equipo. */
export async function cambiosDeRetiros(db: D1Database, ids: readonly string[]) {
  const porRetiro = new Map<string, CambioRetiro[]>();
  if (!ids.length) return porRetiro;
  const { results } = await db
    .prepare(
      `SELECT c.retiro_id, c.accion, c.hecho_por, c.motivo, c.creado_en, c.banco_antes, c.cedula_antes,
              c.telefono_antes, c.banco, c.cedula, c.telefono, r.pais,
              CASE c.hecho_por WHEN 'conductor' THEN u.nombre WHEN 'operaciones' THEN o.nombre ELSE g.nombre END AS nombre
         FROM retiros_pago_movil_cambios c JOIN retiros_pago_movil r ON r.id = c.retiro_id
         LEFT JOIN usuarios u ON u.id = c.conductor_id
         LEFT JOIN agentes g ON g.id = c.agente_id
         LEFT JOIN gerentes_operaciones o ON o.id = c.operador_id
        WHERE c.retiro_id IN (SELECT value FROM json_each(?))
        ORDER BY c.creado_en DESC, c.rowid DESC`,
    )
    .bind(JSON.stringify(ids))
    .all<{
      retiro_id: string;
      accion: string;
      hecho_por: string;
      motivo: string;
      creado_en: string;
      banco_antes: string;
      cedula_antes: string;
      telefono_antes: string;
      banco: string;
      cedula: string;
      telefono: string;
      pais: string;
      nombre: string | null;
    }>();
  for (const c of results)
    porRetiro.set(c.retiro_id, [
      ...(porRetiro.get(c.retiro_id) ?? []),
      {
        accion: c.accion as CambioRetiro['accion'],
        por: c.hecho_por as CambioRetiro['por'],
        nombre: c.nombre ?? '',
        motivo: c.motivo,
        cuando: c.creado_en,
        antes: {
          banco: conNombre(c.pais, c.banco_antes),
          cedula: c.cedula_antes,
          telefono: c.telefono_antes,
        },
        despues: { banco: conNombre(c.pais, c.banco), cedula: c.cedula, telefono: c.telefono },
      },
    ]);
  return porRetiro;
}
export type CambioRetiro = {
  accion: 'corregido' | 'devuelto';
  por: 'gerente' | 'operaciones' | 'conductor';
  nombre: string;
  motivo: string;
  cuando: string;
  antes: DatosPagoMovil;
  despues: DatosPagoMovil;
};
