import { type Context, Hono } from 'hono';
import { z } from 'zod';
import { type DatosParaLaGuia, diaLegible, esDia, primerNombre } from '@tumbite/compartido';
import type { Env } from '../env';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { avisarA } from './avisos';
import {
  type FilaAcuerdo,
  acuerdoPorId,
  acuerdoPublico,
  idiomaDe,
  leerConfig,
  relojDe,
} from './comun';

/**
 * C-CAMIONES-PERMISOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela. Dos cosas que hacen falta
 * para sacar el permiso o la guía de un flete contratado: los datos del camión que pide la oficina, y mover
 * el día sin perder el acuerdo cuando la guía no sale a tiempo.
 */
export const camionesPermisos = new Hono<{ Bindings: Env; Variables: Variables }>();
type Ctx = Context<{ Bindings: Env; Variables: Variables }>;

const noEsta = () => new ErrorDatos('No encontramos ese acuerdo.', undefined, 404);

/** Quién lleva la carga, qué camión es y su placa: solo el cliente, y solo con el flete contratado. */
camionesPermisos.get('/camiones/acuerdos/:id/datos-guia', async (c) => {
  const u = exigir(c);
  const datos = await base(c)
    .prepare(
      `SELECT co.nombre AS conductor, trim(v.marca || ' ' || v.modelo) AS modelo, v.placa
         FROM camiones_acuerdos a JOIN usuarios co ON co.id = a.conductor_id JOIN vehiculos v ON v.id = a.vehiculo_id
        WHERE a.id = ? AND a.cliente_id = ? AND a.estado = 'aceptado' AND a.paso IN ('contratado', 'recogida', 'en_viaje')`,
    )
    .bind(c.req.param('id'), u.id)
    .first<DatosParaLaGuia>();
  if (!datos) throw noEsta();
  c.header('cache-control', 'private, no-store');
  return c.json(datos);
});

async function fleteDe(c: Ctx) {
  const u = exigir(c, 'cliente', 'repartidor');
  const db = base(c);
  const a = await acuerdoPorId(db, c.req.param('id') ?? '');
  if (!a || (u.id !== a.cliente_id && u.id !== a.conductor_id)) throw noEsta();
  const soy = u.id === a.cliente_id ? ('cliente' as const) : ('conductor' as const);
  return { u, db, a, soy };
}

const exigirMovible = (a: FilaAcuerdo) => {
  if (a.estado !== 'aceptado' || a.paso !== 'contratado')
    throw new ErrorDatos(
      'El día se mueve solo antes de que el conductor recoja la carga.',
      undefined,
      409,
    );
  if (a.en_disputa === 1)
    throw new ErrorDatos(
      'El equipo de Divoox está revisando este flete. El día no se mueve hasta que termine.',
      undefined,
      409,
    );
};
const hoyDe = (a: FilaAcuerdo) => relojDe(a.zona_horaria ?? 'America/Caracas').hoy;

async function responder(c: Ctx, db: D1Database, a: FilaAcuerdo, soy: 'cliente' | 'conductor') {
  const nuevo = (await acuerdoPorId(db, a.id)) ?? a;
  return c.json({ acuerdo: acuerdoPublico(nuevo, idiomaDe(c), soy, await leerConfig(db)) });
}

const alOtro = (
  c: Ctx,
  db: D1Database,
  a: FilaAcuerdo,
  soy: 'cliente' | 'conductor',
  es: { titulo: string; cuerpo: string },
  en: { titulo: string; cuerpo: string },
) =>
  avisarA(
    c.env,
    db,
    soy === 'cliente'
      ? { id: a.conductor_id, app: 'repartidor' }
      : { id: a.cliente_id, app: 'cliente' },
    es,
    en,
    { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
  );

const CuerpoDia = z.object({ dia: z.string().trim() }).strict();

/** Cualquiera de los dos propone otro día. El flete sigue como estaba hasta que el otro diga que sí. */
camionesPermisos.post('/camiones/acuerdos/:id/dia', limiteIntentos(10, 60_000), async (c) => {
  const { u, db, a, soy } = await fleteDe(c);
  const { dia } = await leerCuerpo(c, CuerpoDia);
  exigirMovible(a);
  if (!esDia(dia) || dia < hoyDe(a))
    throw new ErrorDatos('Elige el día del viaje: hoy o más adelante.', 'dia', 422);
  if (dia === a.dia) throw new ErrorDatos('Ese ya es el día del flete.', 'dia', 422);
  if (a.dia_propuesto === dia && a.dia_propuesto_por === soy) return responder(c, db, a, soy);
  const r = await db
    .prepare(
      `UPDATE camiones_acuerdos SET dia_propuesto = ?, dia_propuesto_por = ?, actualizado_en = datetime('now')
        WHERE id = ? AND estado = 'aceptado' AND paso = 'contratado'`,
    )
    .bind(dia, soy, a.id)
    .run();
  if (Number(r.meta.changes) > 0)
    await alOtro(
      c,
      db,
      a,
      soy,
      {
        titulo: `${primerNombre(u.nombre)} te propone mover el flete`,
        cuerpo: `Del ${diaLegible(a.dia, 'es')} al ${diaLegible(dia, 'es')}, con el mismo precio. Ábrelo y contéstale.`,
      },
      {
        titulo: `${primerNombre(u.nombre)} wants to move the haul`,
        cuerpo: `From ${diaLegible(a.dia, 'en')} to ${diaLegible(dia, 'en')}, at the same price. Open it and answer.`,
      },
    );
  return responder(c, db, a, soy);
});

const CuerpoRespuesta = z.object({ acepta: z.boolean(), dia: z.string().trim() }).strict();

/**
 * «Aceptar» mueve el día del flete y de su carga: precio, comisión apartada, documentos y chat quedan
 * igual. «No» lo deja en el de antes; quien lo propuso lo retira de la misma forma. Se contesta el día que
 * se vio en pantalla: si mientras tanto propusieron otro, no vale.
 */
camionesPermisos.post(
  '/camiones/acuerdos/:id/dia/respuesta',
  limiteIntentos(20, 60_000),
  async (c) => {
    const { u, db, a, soy } = await fleteDe(c);
    const { acepta, dia } = await leerCuerpo(c, CuerpoRespuesta);
    // Un doble toque: ya quedó así.
    if (acepta && !a.dia_propuesto && a.dia === dia) return responder(c, db, a, soy);
    if (!acepta && !a.dia_propuesto) return responder(c, db, a, soy);
    exigirMovible(a);
    const mia = a.dia_propuesto_por === soy;
    if (a.dia_propuesto !== dia || (acepta && mia))
      throw new ErrorDatos('Esa propuesta cambió. Mira el día nuevo.', undefined, 409);
    if (acepta && dia < hoyDe(a)) throw new ErrorDatos('Ese día ya pasó. Propón otro.', 'dia', 422);
    const sigue = `id = ?1 AND estado = 'aceptado' AND paso = 'contratado' AND dia_propuesto = ?2`;
    const limpia = `dia_propuesto = NULL, dia_propuesto_por = NULL, actualizado_en = datetime('now')`;
    // La carga va primero: su condición lee la propuesta que la segunda sentencia borra.
    const [r] = acepta
      ? (
          await db.batch([
            db
              .prepare(
                `UPDATE camiones_cargas SET dia = ?2, actualizado_en = datetime('now')
                  WHERE id = (SELECT carga_id FROM camiones_acuerdos WHERE ${sigue})`,
              )
              .bind(a.id, dia),
            // Los avisos de «¿llegó tu camión?» y del cierre se cuentan otra vez desde el día nuevo.
            db
              .prepare(
                `UPDATE camiones_acuerdos SET dia = ?2, atraso_avisado_en = NULL, cierre_avisado_en = NULL, ${limpia}
                  WHERE ${sigue}`,
              )
              .bind(a.id, dia),
          ])
        ).slice(1)
      : [
          await db
            .prepare(`UPDATE camiones_acuerdos SET ${limpia} WHERE ${sigue}`)
            .bind(a.id, dia)
            .run(),
        ];
    if (Number(r?.meta.changes ?? 0) > 0 && !mia) {
      const nombre = primerNombre(u.nombre);
      await alOtro(
        c,
        db,
        a,
        soy,
        acepta
          ? {
              titulo: `${nombre} aceptó el día nuevo`,
              cuerpo: `El flete queda para el ${diaLegible(dia, 'es')}, con el mismo precio.`,
            }
          : {
              titulo: `${nombre} no puede ese día`,
              cuerpo: `El flete sigue para el ${diaLegible(a.dia, 'es')}. Escríbele o propón otro día.`,
            },
        acepta
          ? {
              titulo: `${nombre} accepted the new day`,
              cuerpo: `The haul is set for ${diaLegible(dia, 'en')}, at the same price.`,
            }
          : {
              titulo: `${nombre} can’t do that day`,
              cuerpo: `The haul is still set for ${diaLegible(a.dia, 'en')}. Message them or suggest another day.`,
            },
      );
    }
    return responder(c, db, a, soy);
  },
);
