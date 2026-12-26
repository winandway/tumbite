import { exigirAppSinCritica } from '../appVieja';
import { Hono } from 'hono';
import { z } from 'zod';
import { distanciaKm } from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { liberarCobroRuta, reservarCobroRuta } from '../finanzas/cobrosRuta';
import { avisarEmpresa, despues } from './avisosFlex';
import {
  type ActorFlex,
  CABECERA_CLAVE,
  actorDeEmpresa,
  conIdempotencia,
  exigirPermiso,
  sentenciaAuditoria,
} from './autorizacion';
import { ACTUALIZAR_ENVIOS_DE_RUTA } from './envios';
import { detalleRuta, moverPaquetes, rutaPorId, validarBloque } from './rutasComun';
import { paquetesDelBorrador, reservarPaquetes, rutaLista, traducirError } from './rutasEmpresa';

/**
 * C-FLEX-BLOQUES-ABIERTOS (21 dic 2026, carga de China a todos los estados) — todos los países.
 *
 * Como en Amazon Flex [DOC/OBS, ficha 2026-10-30-amazon-flex-capturas]: la empresa publica una ruta
 * lista como «bloque abierto» (hora de inicio y fin, de 1 h 30 min a 5 h, y lo que paga) y los
 * conductores de moto de Divoox que están cerca del centro de carga lo ven en Driver y lo toman. El
 * primero que lo toma se lo queda (la toma es una sola sentencia condicional: dos a la vez no ganan
 * los dos) y la ruta pasa directo a «aceptada» con ese conductor, que queda ocupado como siempre
 * (C-FLEX-OCUPACION, C-FLEX-EXCLUSIVO).
 *
 * Interruptor por empresa (`flex_bloques_abiertos:<empresa>` en `config`), apagado de fábrica: lo
 * enciende la empresa en «Rutas». El pago del bloque al conductor por la billetera de Divoox es aparte
 * (C-FLEX-PAGO-BLOQUE-BILLETERA) y sigue apagado hasta que Richard lo decida.
 */
export const flexBloquesAbiertos = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Hasta dónde ve un conductor los bloques: kilómetros desde el centro de carga. */
export const RADIO_BLOQUES_KM = 40;
/** La ubicación del conductor sirve si es de las últimas 48 horas. */
const UBICACION_VIGENTE = "datetime('now', '-48 hours')";
const ahora = "datetime('now')";
const claveAjuste = (empresaId: string) => `flex_bloques_abiertos:${empresaId}`;

const fecha = z
  .string()
  // eslint-disable-next-line security/detect-unsafe-regex -- longitud acotada, sin repeticiones anidadas
  .regex(/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$/, 'Fecha con el formato 2026-10-28T09:00');
const aSql = (x: string) => x.replace('T', ' ').slice(0, 19);

const esquemaPublicar = z.object({
  bloqueDesde: fecha,
  bloqueHasta: fecha,
  /** Lo que paga la empresa por el bloque, en centavos de su moneda. */
  pagoBloque: z.number().int().min(1).max(1_000_000),
});

export async function bloquesAbiertosEncendidos(db: D1Database, empresaId: string) {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(claveAjuste(empresaId))
    .first<{ valor: string }>();
  return f?.valor === '1';
}

// ───────────────────────────── La empresa ─────────────────────────────

flexBloquesAbiertos.get('/empresas/:id/bloques-abiertos/ajuste', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'envios.ver');
  return c.json({ encendido: await bloquesAbiertosEncendidos(base(c), actor.empresaId) });
});

flexBloquesAbiertos.put('/empresas/:id/bloques-abiertos/ajuste', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'empresa.editar');
  const d = await leerCuerpo(c, z.object({ encendido: z.boolean() }));
  const db = base(c);
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      )
      .bind(claveAjuste(actor.empresaId), d.encendido ? '1' : '0'),
    sentenciaAuditoria(db, actor, 'empresa.bloques_abiertos', actor.empresaId, {
      encendido: d.encendido,
    }),
  ]);
  return c.json({ encendido: d.encendido });
});

/** El bloque abierto de una ruta (o null si nunca se publicó). */
flexBloquesAbiertos.get('/empresas/:id/rutas/:rutaId/bloque-abierto', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'envios.ver');
  const db = base(c);
  const r = await rutaPorId(db, c.req.param('rutaId'), actor.empresaId);
  const b = await db
    .prepare(
      `SELECT b.estado, b.publicado_en, b.tomado_en, u.nombre AS conductor
         FROM flex_bloques_abiertos b LEFT JOIN usuarios u ON u.id = b.conductor_id
        WHERE b.ruta_id = ? AND b.empresa_id = ?`,
    )
    .bind(r.id, actor.empresaId)
    .first<{
      estado: string;
      publicado_en: string;
      tomado_en: string | null;
      conductor: string | null;
    }>();
  return c.json({
    bloque: b
      ? {
          estado: b.estado,
          publicadoEn: b.publicado_en,
          tomadoEn: b.tomado_en,
          conductor: b.conductor,
          bloqueDesde: r.bloque_desde,
          bloqueHasta: r.bloque_hasta,
          pagoBloque: r.pago_bloque ?? null,
        }
      : null,
  });
});

/** Publicar una ruta en borrador como bloque abierto. */
flexBloquesAbiertos.post('/empresas/:id/rutas/:rutaId/bloque-abierto', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'lotes.gestionar');
  const d = await leerCuerpo(c, esquemaPublicar);
  const db = base(c);
  if (!(await bloquesAbiertosEncendidos(db, actor.empresaId)))
    throw new ErrorDatos(
      'Enciende «Bloques abiertos para conductores Divoox» antes de publicar un bloque.',
      undefined,
      409,
    );
  const r = await rutaPorId(db, c.req.param('rutaId'), actor.empresaId);
  if (r.estado !== 'borrador')
    throw new ErrorDatos('Solo se publica una ruta en borrador.', undefined, 409);
  if (!r.centro_id)
    throw new ErrorDatos(
      'Elige el centro de carga de la ruta: los conductores ven los bloques cerca de su centro.',
      'centroId',
      409,
    );
  await rutaLista(db, r);
  const desde = aSql(d.bloqueDesde);
  const hasta = aSql(d.bloqueHasta);
  validarBloque(desde, hasta);
  if (Date.parse(`${desde.replace(' ', 'T')}Z`) <= Date.now())
    throw new ErrorDatos('El bloque tiene que empezar más adelante.', 'bloqueDesde', 400);
  await db.batch([
    db
      .prepare(
        `UPDATE rutas_flex SET bloque_desde = ?, bloque_hasta = ?, pago_bloque = ?, actualizado_en = ${ahora}
          WHERE id = ? AND empresa_id = ? AND estado = 'borrador'`,
      )
      .bind(desde, hasta, d.pagoBloque, r.id, actor.empresaId),
    db
      .prepare(
        `INSERT INTO flex_bloques_abiertos (ruta_id, empresa_id, centro_id, estado, publicado_por)
         VALUES (?1, ?2, ?3, 'abierto', ?4)
         ON CONFLICT(ruta_id) DO UPDATE SET estado = 'abierto', conductor_id = NULL, tomado_en = NULL,
           publicado_por = ?4, publicado_en = ${ahora}`,
      )
      .bind(r.id, actor.empresaId, r.centro_id, actor.actorId),
    sentenciaAuditoria(db, actor, 'ruta.publicar_bloque', r.id, {
      desde,
      hasta,
      pago: d.pagoBloque,
    }),
  ]);
  return c.json({ rutaId: r.id, estado: 'abierto', bloqueDesde: desde, bloqueHasta: hasta }, 201);
});

/** Retirar el bloque (vuelve a ser una ruta en borrador que solo ve la empresa). */
flexBloquesAbiertos.delete('/empresas/:id/rutas/:rutaId/bloque-abierto', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'lotes.gestionar');
  const db = base(c);
  const r = await rutaPorId(db, c.req.param('rutaId'), actor.empresaId);
  const res = await db
    .prepare(
      `UPDATE flex_bloques_abiertos SET estado = 'retirado'
        WHERE ruta_id = ? AND empresa_id = ? AND estado = 'abierto'`,
    )
    .bind(r.id, actor.empresaId)
    .run();
  if (!res.meta.changes) throw new ErrorDatos('Ese bloque ya no está publicado.', undefined, 409);
  await sentenciaAuditoria(db, actor, 'ruta.retirar_bloque', r.id, {}).run();
  return c.json({ rutaId: r.id, estado: 'retirado' });
});

// ───────────────────────────── El conductor ─────────────────────────────

type Conductor = { id: string; idioma: 'es' | 'en' };
function conductor(c: Parameters<typeof base>[0]): Conductor {
  if (c.req.header(CABECERA_CLAVE))
    throw new ErrorDatos('Una clave de API no puede actuar como conductor.', undefined, 403);
  const u = exigir(c, 'repartidor');
  return { id: u.id, idioma: u.idioma === 'es' ? 'es' : 'en' };
}

/** Moto aprobada y ubicación reciente: lo que hace falta para ver bloques. */
async function perfilConductor(db: D1Database, conductorId: string) {
  return db
    .prepare(
      `SELECT r.lat, r.lng,
              (SELECT v.id FROM vehiculos v WHERE v.conductor_id = ?1 AND v.tipo = 'moto'
                 AND v.estado = 'aprobado' ORDER BY v.aprobado_en DESC LIMIT 1) AS moto_id
         FROM repartidores r JOIN usuarios u ON u.id = r.usuario_id
        WHERE r.usuario_id = ?1 AND u.activo = 1
          AND r.ubicacion_en IS NOT NULL AND r.ubicacion_en > ${UBICACION_VIGENTE}`,
    )
    .bind(conductorId)
    .first<{ lat: number | null; lng: number | null; moto_id: string | null }>();
}

type FilaBloque = {
  ruta_id: string;
  empresa: string;
  moneda: string | null;
  pais: string | null;
  nombre: string;
  bloque_desde: string;
  bloque_hasta: string;
  pago_bloque: number;
  centro: string;
  ciudad: string;
  direccion: string | null;
  lat: number | null;
  lng: number | null;
  paradas: number;
  paquetes: number;
};

/** Los bloques abiertos cerca del conductor, de los que todavía no empiezan. */
flexBloquesAbiertos.get('/conductor/bloques', async (c) => {
  const u = conductor(c);
  const db = base(c);
  const p = await perfilConductor(db, u.id);
  if (!p?.moto_id || p.lat == null || p.lng == null)
    return c.json({ bloques: [], motivo: p?.moto_id ? 'sin_ubicacion' : 'sin_moto' });
  const { results } = await db
    .prepare(
      `SELECT b.ruta_id, e.nombre AS empresa, e.moneda, e.pais, r.nombre, r.bloque_desde, r.bloque_hasta,
              r.pago_bloque, ce.nombre AS centro, ce.ciudad, ce.direccion, ce.lat, ce.lng,
              (SELECT COUNT(*) FROM ruta_paradas rp WHERE rp.ruta_id = r.id) AS paradas,
              (SELECT COUNT(*) FROM ruta_paradas rp JOIN paquetes pq ON pq.envio_id = rp.envio_id
                WHERE rp.ruta_id = r.id AND pq.estado IN ('creado', 'registrado_centro', 'preparado')) AS paquetes
         FROM flex_bloques_abiertos b
         JOIN rutas_flex r ON r.id = b.ruta_id AND r.estado = 'borrador'
         JOIN empresas e ON e.id = b.empresa_id AND e.estado = 'activa'
         JOIN empresa_centros ce ON ce.id = b.centro_id
        WHERE b.estado = 'abierto' AND r.bloque_desde > ${ahora}
          AND ce.lat IS NOT NULL AND ce.lng IS NOT NULL
        ORDER BY r.bloque_desde LIMIT 300`,
    )
    .all<FilaBloque>();
  const bloques = results
    .map((b) => ({
      b,
      km: distanciaKm({ lat: p.lat!, lng: p.lng! }, { lat: b.lat!, lng: b.lng! }),
    }))
    .filter((x) => x.km <= RADIO_BLOQUES_KM)
    .slice(0, 50)
    .map(({ b, km }) => ({
      rutaId: b.ruta_id,
      empresa: b.empresa,
      nombre: b.nombre,
      bloqueDesde: b.bloque_desde,
      bloqueHasta: b.bloque_hasta,
      pagoBloque: b.pago_bloque,
      moneda: b.moneda ?? 'USD',
      pais: b.pais ?? null,
      centro: b.centro,
      ciudad: b.ciudad,
      direccion: b.direccion,
      km: Math.round(km * 10) / 10,
      paradas: Number(b.paradas),
      paquetes: Number(b.paquetes),
    }));
  return c.json({ bloques, motivo: null });
});

/** Tomar un bloque: el primero que llega se lo queda y la ruta queda aceptada con su moto. */
flexBloquesAbiertos.post('/conductor/bloques/:rutaId/tomar', async (c) => {
  const u = conductor(c);
  const db = base(c);
  const rutaId = c.req.param('rutaId');
  const actor: ActorFlex = {
    empresaId: `conductor:${u.id}`,
    permisos: [],
    actorId: u.id,
    actorTipo: 'usuario',
    rol: null,
    idioma: u.idioma,
  };
  return conIdempotencia(c, actor, { rutaId, accion: 'tomar_bloque' }, async () => {
    const b = await db
      .prepare('SELECT * FROM flex_bloques_abiertos WHERE ruta_id = ?')
      .bind(rutaId)
      .first<{
        empresa_id: string;
        estado: string;
        conductor_id: string | null;
        centro_id: string;
      }>();
    if (!b) throw new ErrorDatos('Ese bloque no existe.', undefined, 404);
    if (b.estado === 'tomado' && b.conductor_id === u.id)
      return {
        estado: 200,
        datos: await detalleRuta(db, await rutaPorId(db, rutaId), { paraConductor: true }),
      };
    if (b.estado !== 'abierto')
      throw new ErrorDatos('Otro conductor tomó este bloque.', undefined, 409);
    await exigirAppSinCritica(db, c.env, c.req.header('x-tumbite-app'));
    const p = await perfilConductor(db, u.id);
    if (!p?.moto_id)
      throw new ErrorDatos(
        'Para tomar bloques necesitas una moto aprobada en tu cuenta de Driver.',
        undefined,
        403,
      );
    const centro = await db
      .prepare('SELECT lat, lng FROM empresa_centros WHERE id = ?')
      .bind(b.centro_id)
      .first<{ lat: number | null; lng: number | null }>();
    if (
      p.lat == null ||
      p.lng == null ||
      centro?.lat == null ||
      centro.lng == null ||
      distanciaKm({ lat: p.lat, lng: p.lng }, { lat: centro.lat, lng: centro.lng }) >
        RADIO_BLOQUES_KM
    )
      throw new ErrorDatos('Este bloque está lejos de donde estás.', undefined, 403);
    const r = await rutaPorId(db, rutaId, b.empresa_id);
    if (
      r.estado !== 'borrador' ||
      !r.bloque_desde ||
      r.bloque_desde <= aSql(new Date().toISOString())
    )
      throw new ErrorDatos('Este bloque ya no está disponible.', undefined, 409);
    await rutaLista(db, r);
    // C-FIN-RESERVAS: la comisión de la empresa se aparta antes, como al ofrecer.
    const cobro = await reservarCobroRuta(db, r, await paquetesDelBorrador(db, r.id));
    const soltar = async () => {
      if (cobro?.nuevo) await liberarCobroRuta(db, r.id, 'no_salio');
    };
    const clave = `bloque:${r.id}:${crypto.randomUUID()}`;
    const res = await db
      .batch([
        // La toma: una sola fila pasa de «abierto» a «tomado». Si otro llegó antes, no cambia nada
        // y todo lo de abajo queda sin efecto (cada sentencia mira esta clave).
        db
          .prepare(
            `UPDATE flex_bloques_abiertos SET estado = 'tomado', conductor_id = ?, tomado_en = ${ahora}, clave = ?
              WHERE ruta_id = ? AND estado = 'abierto'`,
          )
          .bind(u.id, clave, r.id),
        db
          .prepare(
            `UPDATE rutas_flex SET estado = 'ofrecida', conductor_id = ?1, vehiculo_id = ?2, modalidad = 'oferta',
               oferta_vence_en = NULL, ultima_clave = ?3, actualizado_en = ${ahora}
             WHERE id = ?4 AND estado = 'borrador'
               AND EXISTS (SELECT 1 FROM flex_bloques_abiertos WHERE ruta_id = ?4 AND clave = ?3)`,
          )
          .bind(u.id, p.moto_id, clave, r.id),
        reservarPaquetes(db, r, clave),
        db
          .prepare(
            `UPDATE rutas_flex SET estado = 'aceptada', aceptada_en = ${ahora}, actualizado_en = ${ahora}
              WHERE id = ? AND estado = 'ofrecida' AND ultima_clave = ?`,
          )
          .bind(r.id, clave),
        ...moverPaquetes(db, {
          ids: { deRuta: r.id },
          empresaId: r.empresa_id,
          desde: ['creado', 'registrado_centro', 'preparado'],
          hacia: 'asignado',
          actorId: u.id,
          actorTipo: 'usuario',
          rutaId: r.id,
          prefijo: clave,
          guardaClave: clave,
        }),
        db
          .prepare(
            `INSERT INTO ruta_asignaciones (ruta_id, conductor_id, clave)
             SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM rutas_flex WHERE id = ?1 AND ultima_clave = ?3)`,
          )
          .bind(r.id, u.id, clave),
        db.prepare(ACTUALIZAR_ENVIOS_DE_RUTA).bind(r.id),
      ])
      .catch(async (e: unknown) => {
        await soltar();
        return traducirError(e);
      });
    if (!res[0]?.meta.changes) {
      await soltar();
      throw new ErrorDatos('Otro conductor tomó este bloque.', undefined, 409);
    }
    await sentenciaAuditoria(db, { ...actor, empresaId: r.empresa_id }, 'ruta.tomar_bloque', r.id, {
      conductorId: u.id,
    }).run();
    await despues(c, () =>
      avisarEmpresa(c.env, db, { tipo: 'ruta_aceptada', rutaId: r.id, ocasion: clave }),
    );
    return {
      estado: 200,
      datos: await detalleRuta(db, await rutaPorId(db, r.id), { paraConductor: true }),
    };
  });
});
