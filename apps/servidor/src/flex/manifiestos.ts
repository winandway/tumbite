import { Hono } from 'hono';
import { z } from 'zod';
import { codigoPlus, contenidoQrEtiqueta } from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { actorDeEmpresa, exigirPermiso, nuevoIdFlex, sentenciaAuditoria } from './autorizacion';
import { codigoEscaneado } from './clasificar';
import { moverPaquetes } from './rutasComun';
import { despues } from './avisosFlex';
import { pedirUbicacionAlLlegar } from './ubicacionLote';

/**
 * C-FLEX-MANIFIESTO y C-FLEX-TRONCAL (21 dic 2026, importadora de China) — todos los países.
 *
 * - El manifiesto (pre-alerta) es la lista de carga de un embarque: 'origen' cuando la empresa manda
 *   desde afuera (China) a un centro, 'troncal' cuando Divoox traslada de un centro a otro (de Caracas
 *   a cada estado). Se descarga en PDF y CSV para la empresa de carga.
 * - Recibir: en el centro de destino se escanea cada paquete contra el manifiesto: queda la hora, el
 *   paquete pasa a «en el centro» y su envío cambia de centro. Lo que no venía queda como sobrante.
 *   Al cerrar se sabe qué llegó y qué falta.
 * - Un paquete está en UN manifiesto abierto o en camino a la vez; mientras su traslado va en camino
 *   no sale a ruta (C-FLEX-TRONCAL, ver `enTrasladoSql`).
 * - Las etiquetas de un lote, una importación o un manifiesto se leen de a 500 (`/etiquetas-lote`),
 *   para armar el PDF en la computadora sin el diálogo de impresión.
 */
export const flexManifiestos = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Paquetes con un traslado entre centros en camino: no se ofrecen ni se asignan a una ruta. */
export const enTrasladoSql = (columnaPaquete: string) =>
  `EXISTS (SELECT 1 FROM flex_manifiesto_paquetes mp JOIN flex_manifiestos m ON m.id = mp.manifiesto_id
     WHERE mp.paquete_id = ${columnaPaquete} AND m.tipo = 'troncal' AND m.estado = 'en_camino' AND mp.recibido_en IS NULL)`;

/** Envíos con algún paquete en un traslado en camino: no entran a una ruta hasta que lleguen. */
export const envioEnTrasladoSql = (columnaEnvio: string) =>
  `EXISTS (SELECT 1 FROM paquetes px WHERE px.envio_id = ${columnaEnvio} AND ${enTrasladoSql('px.id')})`;

const POR_PAGINA = 500;
const MAX_POR_MANIFIESTO = 10_000;

const esquemaManifiesto = z
  .object({
    nombre: z.string().trim().min(1).max(120),
    tipo: z.enum(['origen', 'troncal']).default('origen'),
    centroOrigenId: z.string().trim().max(64).nullable().optional(),
    centroDestinoId: z.string().trim().min(1).max(64),
    referenciaCarga: z.string().trim().max(120).default(''),
    transportista: z.string().trim().max(120).default(''),
    bultos: z.number().int().min(0).max(100_000).default(0),
  })
  .refine((d) => d.tipo === 'origen' || Boolean(d.centroOrigenId), {
    message: 'Un traslado entre centros necesita el centro de salida.',
    path: ['centroOrigenId'],
  })
  .refine((d) => d.centroOrigenId !== d.centroDestinoId, {
    message: 'El centro de salida y el de llegada no pueden ser el mismo.',
    path: ['centroDestinoId'],
  });
const esquemaAgregar = z
  .object({
    importacionId: z.string().trim().max(64).optional(),
    loteId: z.string().trim().max(64).optional(),
    paqueteIds: z.array(z.string().trim().max(64)).max(2_000).optional(),
    codigos: z.array(z.string().trim().max(120)).max(2_000).optional(),
    bulto: z.string().trim().max(40).default(''),
  })
  .refine((d) => d.importacionId || d.loteId || d.paqueteIds?.length || d.codigos?.length, {
    message: 'Elige qué paquetes van en el manifiesto.',
  });
const esquemaEscaneo = z.object({ codigo: z.string().trim().min(3).max(200) });

type FilaManifiesto = {
  id: string;
  empresa_id: string;
  tipo: 'origen' | 'troncal';
  centro_origen_id: string | null;
  centro_destino_id: string;
  nombre: string;
  referencia_carga: string;
  transportista: string;
  bultos: number;
  estado: 'abierto' | 'en_camino' | 'recibido';
  enviado_en: string | null;
  recibido_en: string | null;
  creado_en: string;
};

async function manifiestoDe(db: D1Database, empresaId: string, id: string) {
  const f = await db
    .prepare('SELECT * FROM flex_manifiestos WHERE id = ? AND empresa_id = ?')
    .bind(id, empresaId)
    .first<FilaManifiesto>();
  if (!f) throw new ErrorDatos('Ese manifiesto no existe.', undefined, 404);
  return f;
}

async function centroDe(db: D1Database, empresaId: string, id: string, campo: string) {
  const f = await db
    .prepare(
      "SELECT id, nombre, ciudad FROM empresa_centros WHERE id = ? AND empresa_id = ? AND estado = 'activo'",
    )
    .bind(id, empresaId)
    .first<{ id: string; nombre: string; ciudad: string }>();
  if (!f) throw new ErrorDatos('Ese centro no existe en tu empresa.', campo, 404);
  return f;
}

async function conteo(db: D1Database, id: string) {
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(recibido_en IS NOT NULL), 0) AS recibidos,
         (SELECT COUNT(*) FROM flex_manifiesto_sobrantes WHERE manifiesto_id = ?1) AS sobrantes
       FROM flex_manifiesto_paquetes WHERE manifiesto_id = ?1`,
    )
    .bind(id)
    .first<{ total: number; recibidos: number; sobrantes: number }>();
  const total = Number(f?.total ?? 0);
  const recibidos = Number(f?.recibidos ?? 0);
  return { total, recibidos, faltan: total - recibidos, sobrantes: Number(f?.sobrantes ?? 0) };
}

const filaPublica = (
  f: FilaManifiesto & { origen?: string | null; destino?: string | null },
  c: Awaited<ReturnType<typeof conteo>>,
) => ({
  id: f.id,
  tipo: f.tipo,
  nombre: f.nombre,
  centroOrigenId: f.centro_origen_id,
  centroDestinoId: f.centro_destino_id,
  centroOrigen: f.origen ?? null,
  centroDestino: f.destino ?? null,
  referenciaCarga: f.referencia_carga,
  transportista: f.transportista,
  bultos: f.bultos,
  estado: f.estado,
  enviadoEn: f.enviado_en,
  recibidoEn: f.recibido_en,
  creadoEn: f.creado_en,
  ...c,
});

flexManifiestos.post('/empresas/:id/manifiestos', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'lotes.gestionar');
  const d = await leerCuerpo(c, esquemaManifiesto);
  const db = base(c);
  await centroDe(db, actor.empresaId, d.centroDestinoId, 'centroDestinoId');
  if (d.centroOrigenId) await centroDe(db, actor.empresaId, d.centroOrigenId, 'centroOrigenId');
  const id = nuevoIdFlex();
  await db.batch([
    db
      .prepare(
        `INSERT INTO flex_manifiestos (id, empresa_id, tipo, centro_origen_id, centro_destino_id, nombre,
           referencia_carga, transportista, bultos, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        actor.empresaId,
        d.tipo,
        d.tipo === 'troncal' ? (d.centroOrigenId ?? null) : null,
        d.centroDestinoId,
        d.nombre,
        d.referenciaCarga,
        d.transportista,
        d.bultos,
        actor.actorId,
      ),
    sentenciaAuditoria(db, actor, 'manifiesto.crear', id, { tipo: d.tipo, nombre: d.nombre }),
  ]);
  const f = await manifiestoDe(db, actor.empresaId, id);
  return c.json({ manifiesto: filaPublica(f, await conteo(db, id)) }, 201);
});

flexManifiestos.get('/empresas/:id/manifiestos', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'envios.ver');
  const { results } = await base(c)
    .prepare(
      `SELECT m.*, co.nombre AS origen, cd.nombre AS destino,
         (SELECT COUNT(*) FROM flex_manifiesto_paquetes mp WHERE mp.manifiesto_id = m.id) AS total,
         (SELECT COUNT(*) FROM flex_manifiesto_paquetes mp WHERE mp.manifiesto_id = m.id AND mp.recibido_en IS NOT NULL) AS recibidos,
         (SELECT COUNT(*) FROM flex_manifiesto_sobrantes s WHERE s.manifiesto_id = m.id) AS sobrantes
       FROM flex_manifiestos m
       LEFT JOIN empresa_centros co ON co.id = m.centro_origen_id
       LEFT JOIN empresa_centros cd ON cd.id = m.centro_destino_id
       WHERE m.empresa_id = ? ORDER BY m.creado_en DESC LIMIT 100`,
    )
    .bind(actor.empresaId)
    .all<
      FilaManifiesto & {
        origen: string;
        destino: string;
        total: number;
        recibidos: number;
        sobrantes: number;
      }
    >();
  return c.json({
    manifiestos: results.map((f) =>
      filaPublica(f, {
        total: f.total,
        recibidos: f.recibidos,
        faltan: f.total - f.recibidos,
        sobrantes: f.sobrantes,
      }),
    ),
  });
});

flexManifiestos.get('/empresas/:id/manifiestos/:mid', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'envios.ver');
  const db = base(c);
  const f = await manifiestoDe(db, actor.empresaId, c.req.param('mid'));
  const nombres = await db
    .prepare(
      'SELECT (SELECT nombre FROM empresa_centros WHERE id = ?) AS origen, (SELECT nombre FROM empresa_centros WHERE id = ?) AS destino',
    )
    .bind(f.centro_origen_id, f.centro_destino_id)
    .first<{ origen: string | null; destino: string | null }>();
  const [faltan, sobrantes] = await Promise.all([
    db
      .prepare(
        `SELECT p.codigo_seguimiento, p.codigo_etiqueta, mp.bulto, e.destinatario_nombre, e.referencia_externa
         FROM flex_manifiesto_paquetes mp JOIN paquetes p ON p.id = mp.paquete_id JOIN envios e ON e.id = p.envio_id
         WHERE mp.manifiesto_id = ? AND mp.recibido_en IS NULL ORDER BY mp.rowid LIMIT 200`,
      )
      .bind(f.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        'SELECT codigo, paquete_id, escaneado_en FROM flex_manifiesto_sobrantes WHERE manifiesto_id = ? ORDER BY escaneado_en LIMIT 200',
      )
      .bind(f.id)
      .all<{ codigo: string; paquete_id: string | null; escaneado_en: string }>(),
  ]);
  return c.json({
    manifiesto: filaPublica({ ...f, ...(nombres ?? {}) }, await conteo(db, f.id)),
    faltan: faltan.results.map((r) => ({
      codigoSeguimiento: r.codigo_seguimiento,
      codigoEtiqueta: r.codigo_etiqueta,
      bulto: r.bulto,
      destinatario: r.destinatario_nombre,
      referenciaExterna: r.referencia_externa,
    })),
    sobrantes: sobrantes.results.map((s) => ({
      codigo: s.codigo,
      paqueteId: s.paquete_id,
      escaneadoEn: s.escaneado_en,
    })),
  });
});

/** Los paquetes del manifiesto (de a 500), para el PDF y el CSV dla empresa de carga. */
flexManifiestos.get('/empresas/:id/manifiestos/:mid/paquetes', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'envios.ver');
  const db = base(c);
  const f = await manifiestoDe(db, actor.empresaId, c.req.param('mid'));
  const despues = Math.max(0, Number(c.req.query('despues') ?? 0) || 0);
  const { results } = await db
    .prepare(
      `SELECT mp.rowid AS rid, mp.bulto, mp.recibido_en, p.codigo_seguimiento, p.codigo_etiqueta, p.descripcion,
         p.peso_g, p.estado, e.referencia_externa, e.destinatario_nombre, e.destinatario_documento,
         e.destinatario_telefono, e.direccion, e.cobro_monto, e.cobro_moneda
       FROM flex_manifiesto_paquetes mp JOIN paquetes p ON p.id = mp.paquete_id JOIN envios e ON e.id = p.envio_id
       WHERE mp.manifiesto_id = ? AND mp.rowid > ? ORDER BY mp.rowid LIMIT ?`,
    )
    .bind(f.id, despues, POR_PAGINA)
    .all<Record<string, unknown>>();
  const ultimo = results[results.length - 1];
  return c.json({
    paquetes: results.map((r) => ({
      codigoSeguimiento: r.codigo_seguimiento,
      codigoEtiqueta: r.codigo_etiqueta,
      bulto: r.bulto,
      referenciaExterna: r.referencia_externa,
      destinatario: r.destinatario_nombre,
      documento: r.destinatario_documento ?? '',
      telefono: r.destinatario_telefono ?? '',
      direccion: r.direccion,
      descripcion: r.descripcion,
      pesoG: r.peso_g,
      cobro: r.cobro_monto ? { monto: r.cobro_monto, moneda: r.cobro_moneda } : null,
      estado: r.estado,
      recibidoEn: r.recibido_en,
    })),
    siguiente: results.length === POR_PAGINA && ultimo ? Number(ultimo.rid) : null,
  });
});

/**
 * Agregar paquetes: de una importación, de un lote, por id o por código escaneado. Solo los que
 * todavía no salieron (y, en un traslado, los que están en el centro de salida) y no van ya en otro
 * manifiesto abierto o en camino.
 */
flexManifiestos.post('/empresas/:id/manifiestos/:mid/paquetes', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'lotes.gestionar');
  const d = await leerCuerpo(c, esquemaAgregar);
  const db = base(c);
  const f = await manifiestoDe(db, actor.empresaId, c.req.param('mid'));
  if (f.estado !== 'abierto')
    throw new ErrorDatos('Ese manifiesto ya salió: crea otro para lo que falte.', undefined, 409);
  const codigos = (d.codigos ?? []).map((x) =>
    codigoEscaneado(x).replace(/^dvx:/i, '').toUpperCase(),
  );
  const fuente = d.importacionId
    ? {
        sql: 'SELECT p.id FROM importacion_filas f JOIN paquetes p ON p.envio_id = f.envio_id WHERE f.importacion_id = ?',
        bind: [d.importacionId] as unknown[],
      }
    : d.loteId
      ? { sql: 'SELECT paquete_id FROM lote_paquetes WHERE lote_id = ?', bind: [d.loteId] }
      : d.paqueteIds?.length
        ? { sql: 'SELECT value FROM json_each(?)', bind: [JSON.stringify(d.paqueteIds)] }
        : {
            sql: `SELECT p.id FROM paquetes p, json_each(?) j
                  WHERE p.empresa_id = ? AND (p.codigo_etiqueta = j.value OR p.codigo_seguimiento = j.value)`,
            bind: [JSON.stringify(codigos), actor.empresaId],
          };
  const ya = await conteo(db, f.id);
  const cabe = MAX_POR_MANIFIESTO - ya.total;
  if (cabe <= 0)
    throw new ErrorDatos(
      `Un manifiesto lleva hasta ${MAX_POR_MANIFIESTO} paquetes. Crea otro.`,
      undefined,
      409,
    );
  const estados =
    f.tipo === 'troncal'
      ? "p.estado = 'registrado_centro'"
      : "p.estado IN ('creado', 'registrado_centro', 'preparado')";
  const delOrigen = f.tipo === 'troncal' ? 'AND e.centro_id = ?' : '';
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO flex_manifiesto_paquetes (manifiesto_id, paquete_id, empresa_id, bulto)
       SELECT ?, p.id, p.empresa_id, ? FROM paquetes p JOIN envios e ON e.id = p.envio_id
       WHERE p.id IN (${fuente.sql}) AND p.empresa_id = ? AND ${estados} ${delOrigen}
         AND NOT EXISTS (SELECT 1 FROM flex_manifiesto_paquetes mp JOIN flex_manifiestos m ON m.id = mp.manifiesto_id
                          WHERE mp.paquete_id = p.id AND m.estado IN ('abierto', 'en_camino') AND m.id <> ?)
       LIMIT ?`,
    )
    .bind(
      f.id,
      d.bulto,
      ...fuente.bind,
      actor.empresaId,
      ...(f.tipo === 'troncal' ? [f.centro_origen_id] : []),
      f.id,
      cabe,
    )
    .run();
  const agregados = r.meta.changes ?? 0;
  await sentenciaAuditoria(db, actor, 'manifiesto.agregar', f.id, {
    agregados,
    bulto: d.bulto,
  }).run();
  return c.json({ agregados, ...(await conteo(db, f.id)) });
});

flexManifiestos.delete('/empresas/:id/manifiestos/:mid/paquetes/:codigo', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'lotes.gestionar');
  const db = base(c);
  const f = await manifiestoDe(db, actor.empresaId, c.req.param('mid'));
  if (f.estado !== 'abierto')
    throw new ErrorDatos('Ese manifiesto ya salió: no se le quitan paquetes.', undefined, 409);
  const codigo = c.req.param('codigo').replace(/^dvx:/i, '').toUpperCase();
  const r = await db
    .prepare(
      `DELETE FROM flex_manifiesto_paquetes WHERE manifiesto_id = ? AND paquete_id IN (
         SELECT id FROM paquetes WHERE empresa_id = ? AND (codigo_etiqueta = ? OR codigo_seguimiento = ? OR id = ?))`,
    )
    .bind(f.id, actor.empresaId, codigo, codigo, c.req.param('codigo'))
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos('Ese paquete no está en el manifiesto.', undefined, 404);
  return c.json({ ok: true, ...(await conteo(db, f.id)) });
});

/** Salió el embarque: el manifiesto queda «en camino» y cada paquete deja su evento. */
flexManifiestos.post('/empresas/:id/manifiestos/:mid/enviar', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'lotes.gestionar');
  const db = base(c);
  const f = await manifiestoDe(db, actor.empresaId, c.req.param('mid'));
  if (f.estado !== 'abierto') throw new ErrorDatos('Ese manifiesto ya salió.', undefined, 409);
  const n = await conteo(db, f.id);
  if (!n.total) throw new ErrorDatos('El manifiesto no tiene paquetes.', undefined, 409);
  const tipo = f.tipo === 'troncal' ? 'traslado_salida' : 'manifiesto_salida';
  await db.batch([
    db
      .prepare(
        "UPDATE flex_manifiestos SET estado = 'en_camino', enviado_en = datetime('now'), actualizado_en = datetime('now') WHERE id = ? AND estado = 'abierto'",
      )
      .bind(f.id),
    db
      .prepare(
        `INSERT OR IGNORE INTO paquete_eventos (paquete_id, empresa_id, tipo, actor_id, actor_tipo, operacion_ref, idempotencia, metadatos_json)
         SELECT mp.paquete_id, mp.empresa_id, ?, ?, ?, ?, ? || mp.paquete_id, ?
         FROM flex_manifiesto_paquetes mp WHERE mp.manifiesto_id = ?`,
      )
      .bind(
        tipo,
        actor.actorId,
        actor.actorTipo,
        f.id,
        `manifiesto-salida:${f.id}:`,
        JSON.stringify({ manifiesto: f.nombre, destino: f.centro_destino_id }),
        f.id,
      ),
    sentenciaAuditoria(db, actor, 'manifiesto.enviar', f.id, n),
  ]);
  const g = await manifiestoDe(db, actor.empresaId, f.id);
  return c.json({ manifiesto: filaPublica(g, n) });
});

/**
 * Recibir en el centro de destino: un escaneo por paquete. Lo del manifiesto queda recibido (una vez),
 * pasa a «en el centro» si todavía no estaba y su envío queda en el centro de destino. Lo que no venía
 * en el manifiesto se anota como sobrante.
 */
flexManifiestos.post('/empresas/:id/manifiestos/:mid/recibir', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'lotes.gestionar');
  const d = await leerCuerpo(c, esquemaEscaneo);
  const db = base(c);
  const f = await manifiestoDe(db, actor.empresaId, c.req.param('mid'));
  if (f.estado === 'recibido')
    throw new ErrorDatos('Ese manifiesto ya se cerró como recibido.', undefined, 409);
  const codigo = codigoEscaneado(d.codigo).replace(/^dvx:/i, '').toUpperCase();
  const p = await db
    .prepare(
      `SELECT p.id, p.envio_id, p.codigo_seguimiento, p.estado, e.destinatario_nombre, e.direccion,
         mp.recibido_en, mp.bulto, (mp.paquete_id IS NOT NULL) AS en_manifiesto
       FROM paquetes p JOIN envios e ON e.id = p.envio_id
       LEFT JOIN flex_manifiesto_paquetes mp ON mp.paquete_id = p.id AND mp.manifiesto_id = ?
       WHERE p.empresa_id = ? AND (p.codigo_etiqueta = ? OR p.codigo_seguimiento = ?)`,
    )
    .bind(f.id, actor.empresaId, codigo, codigo)
    .first<{
      id: string;
      envio_id: string;
      codigo_seguimiento: string;
      estado: string;
      destinatario_nombre: string;
      direccion: string;
      recibido_en: string | null;
      bulto: string | null;
      en_manifiesto: number;
    }>();
  if (!p || !Number(p.en_manifiesto)) {
    await db
      .prepare(
        'INSERT OR IGNORE INTO flex_manifiesto_sobrantes (manifiesto_id, codigo, paquete_id, escaneado_por) VALUES (?, ?, ?, ?)',
      )
      .bind(f.id, codigo, p?.id ?? null, actor.actorId)
      .run();
    return c.json({
      resultado: p ? 'sobrante' : 'desconocido',
      codigo,
      paquete: p
        ? { codigoSeguimiento: p.codigo_seguimiento, destinatario: p.destinatario_nombre }
        : null,
      ...(await conteo(db, f.id)),
    });
  }
  if (p.recibido_en)
    return c.json({
      resultado: 'ya_recibido',
      codigo,
      paquete: { codigoSeguimiento: p.codigo_seguimiento, destinatario: p.destinatario_nombre },
      ...(await conteo(db, f.id)),
    });
  await db.batch([
    db
      .prepare(
        "UPDATE flex_manifiesto_paquetes SET recibido_en = datetime('now'), recibido_por = ? WHERE manifiesto_id = ? AND paquete_id = ? AND recibido_en IS NULL",
      )
      .bind(actor.actorId, f.id, p.id),
    ...moverPaquetes(db, {
      ids: [p.id],
      empresaId: actor.empresaId,
      desde: ['creado'],
      hacia: 'registrado_centro',
      actorId: actor.actorId,
      actorTipo: actor.actorTipo,
      rutaId: f.id,
      prefijo: `manifiesto-recibir:${f.id}`,
      meta: { manifiesto: f.nombre, centro: f.centro_destino_id },
    }),
    // C-FLEX-TRONCAL: el envío queda en el centro de destino (el paquete cambió de centro).
    db
      .prepare(
        "UPDATE envios SET centro_id = ?, actualizado_en = datetime('now') WHERE id = ? AND empresa_id = ?",
      )
      .bind(f.centro_destino_id, p.envio_id, actor.empresaId),
    db
      .prepare(
        `INSERT OR IGNORE INTO paquete_eventos (paquete_id, empresa_id, tipo, actor_id, actor_tipo, operacion_ref, idempotencia, metadatos_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        p.id,
        actor.empresaId,
        f.tipo === 'troncal' ? 'traslado_llegada' : 'manifiesto_llegada',
        actor.actorId,
        actor.actorTipo,
        f.id,
        `manifiesto-llegada:${f.id}:${p.id}`,
        JSON.stringify({ manifiesto: f.nombre, centro: f.centro_destino_id }),
      ),
  ]);
  // C-FLEX-UBICACION-LOTE: al llegar al centro del país (no al crear la guía) se le pide a quien
  // recibe que confirme dónde recibe, si la empresa lo tiene encendido (REA, ficha del 21 dic 2026).
  if (f.tipo === 'origen')
    await despues(c, () =>
      pedirUbicacionAlLlegar(c.env, db, actor.empresaId, [p.envio_id], new URL(c.req.url).origin),
    );
  return c.json({
    resultado: 'recibido',
    codigo,
    paquete: {
      codigoSeguimiento: p.codigo_seguimiento,
      destinatario: p.destinatario_nombre,
      direccion: p.direccion,
      bulto: p.bulto ?? '',
    },
    ...(await conteo(db, f.id)),
  });
});

/** Cerrar la recepción: queda «recibido» con lo que llegó, lo que falta y lo que sobró. */
flexManifiestos.post('/empresas/:id/manifiestos/:mid/cerrar', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'lotes.gestionar');
  const db = base(c);
  const f = await manifiestoDe(db, actor.empresaId, c.req.param('mid'));
  if (f.estado === 'recibido') throw new ErrorDatos('Ese manifiesto ya se cerró.', undefined, 409);
  const n = await conteo(db, f.id);
  await db.batch([
    db
      .prepare(
        "UPDATE flex_manifiestos SET estado = 'recibido', recibido_en = datetime('now'), enviado_en = COALESCE(enviado_en, datetime('now')), actualizado_en = datetime('now') WHERE id = ?",
      )
      .bind(f.id),
    sentenciaAuditoria(db, actor, 'manifiesto.cerrar', f.id, n),
  ]);
  const g = await manifiestoDe(db, actor.empresaId, f.id);
  return c.json({ manifiesto: filaPublica(g, n) });
});

// ───────────────────────────── Etiquetas en bloque ─────────────────────────────

/**
 * Etiquetas de una importación, un lote, un manifiesto o una lista de paquetes, de a 500 (con
 * `despues` para la página siguiente). Mismos datos que la etiqueta de un paquete, sin la ruta
 * (se imprimen antes de embarcar, cuando todavía no hay ruta).
 */
flexManifiestos.get('/empresas/:id/etiquetas-lote', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'envios.ver');
  const db = base(c);
  const q = (k: string) => (c.req.query(k) ?? '').trim();
  const despues = Math.max(0, Number(q('despues')) || 0);
  const ids = q('paquetes').split(',').filter(Boolean).slice(0, POR_PAGINA);
  const fuente = q('importacion')
    ? {
        sql: 'SELECT p2.id FROM importacion_filas f JOIN paquetes p2 ON p2.envio_id = f.envio_id WHERE f.importacion_id = ?',
        bind: q('importacion'),
      }
    : q('lote')
      ? { sql: 'SELECT paquete_id FROM lote_paquetes WHERE lote_id = ?', bind: q('lote') }
      : q('manifiesto')
        ? {
            sql: 'SELECT paquete_id FROM flex_manifiesto_paquetes WHERE manifiesto_id = ?',
            bind: q('manifiesto'),
          }
        : ids.length
          ? { sql: 'SELECT value FROM json_each(?)', bind: JSON.stringify(ids) }
          : null;
  if (!fuente)
    throw new ErrorDatos(
      'Elige la importación, el lote, el manifiesto o los paquetes.',
      undefined,
      400,
    );
  const { results } = await db
    .prepare(
      `SELECT p.rowid AS rid, p.id, p.codigo_etiqueta, p.codigo_seguimiento, p.descripcion, p.peso_g,
         p.largo_cm, p.ancho_cm, p.alto_cm,
         e.referencia_externa, e.destinatario_nombre, e.direccion, e.instrucciones, e.referencias,
         e.lat, e.lng, e.ubicacion_estado, e.cobro_monto, e.cobro_moneda,
         (SELECT nombre FROM empresa_centros WHERE id = e.centro_id) AS centro,
         (SELECT ciudad FROM empresa_centros WHERE id = e.centro_id) AS ciudad_centro,
         (SELECT nombre FROM empresas WHERE id = e.empresa_id) AS empresa,
         (SELECT COUNT(*) FROM paquetes x WHERE x.envio_id = p.envio_id) AS total,
         (SELECT COUNT(*) FROM paquetes x WHERE x.envio_id = p.envio_id
            AND x.rowid <= p.rowid) AS pieza
       FROM paquetes p JOIN envios e ON e.id = p.envio_id
       WHERE p.id IN (${fuente.sql}) AND p.empresa_id = ? AND p.rowid > ?
       ORDER BY p.rowid LIMIT ?`,
    )
    .bind(fuente.bind, actor.empresaId, despues, POR_PAGINA)
    .all<Record<string, unknown>>();
  const ultimo = results[results.length - 1];
  return c.json({
    etiquetas: results.map((f) => ({
      paqueteId: f.id,
      codigoEtiqueta: f.codigo_etiqueta,
      codigoSeguimiento: f.codigo_seguimiento,
      qr: contenidoQrEtiqueta(String(f.codigo_etiqueta)),
      referenciaExterna: f.referencia_externa ?? null,
      destinatarioNombre: f.destinatario_nombre,
      direccion: f.direccion,
      instrucciones: f.instrucciones ?? '',
      referencias: f.referencias ?? '',
      codigoPlus: f.lat != null && f.lng != null ? codigoPlus(Number(f.lat), Number(f.lng)) : null,
      ubicacionConfirmada: f.ubicacion_estado === 'confirmada',
      cobro: f.cobro_monto
        ? { monto: f.cobro_monto as number, moneda: f.cobro_moneda as string }
        : null,
      centro: f.centro ?? null,
      ciudadCentro: f.ciudad_centro ?? null,
      empresa: f.empresa,
      pieza: Number(f.pieza ?? 1),
      total: Number(f.total ?? 1),
      descripcion: f.descripcion,
      pesoG: f.peso_g,
      largoCm: f.largo_cm ?? null,
      anchoCm: f.ancho_cm ?? null,
      altoCm: f.alto_cm ?? null,
      ruta: null,
    })),
    siguiente: results.length === POR_PAGINA && ultimo ? Number(ultimo.rid) : null,
  });
});
