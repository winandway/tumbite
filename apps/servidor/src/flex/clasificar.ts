import { Hono } from 'hono';
import { z } from 'zod';
import {
  clasificarLote,
  codigoClasificacion,
  frasePaquete,
  MAX_POR_GRUPO,
  POR_SUBGRUPO,
  RADIO_KM_CLASIFICAR,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { actorDeEmpresa, exigirPermiso, nuevoIdFlex, sentenciaAuditoria } from './autorizacion';

/**
 * C-FLEX-CLASIFICAR (30 nov 2026, roadmap punto 3) — todos los países. La clasificación manual del
 * lote en el almacén, guiada por el panel (pantalla «Clasificar»), como el «stow» por ruta de Amazon
 * y la etiqueta PAL de UPS:
 *
 * 1. «Clasificar» arma los grupos (corredores por dirección dentro de un radio desde el centro) y
 *    los subgrupos (tramos seguidos de la ruta de cada grupo). Se puede rehacer mientras ninguna
 *    bolsa esté cerrada.
 * 2. «Recibir»: se escanea cada paquete (cámara o pistola) y el servidor dice a qué grupo, bolsa y
 *    posición va.
 * 3. «Cerrar bolsa»: con todo recibido, nace la ruta del subgrupo con sus paradas EN ORDEN, lista
 *    para asignar a un conductor. Una bolsa cerrada no se toca más.
 */
export const flexClasificar = new Hono<{ Bindings: Env; Variables: Variables }>();

const esquemaClasificar = z.object({
  radioKm: z.number().min(1).max(200).optional(),
  porSubgrupo: z.number().int().min(1).max(150).optional(),
  maxPorGrupo: z.number().int().min(1).max(1000).optional(),
});
const esquemaRecibir = z.object({ codigo: z.string().trim().min(3).max(200) });
const esquemaCerrar = z.object({ sinLosFaltantes: z.boolean().optional() });

type FilaLote = { id: string; nombre: string; centro_id: string | null };

async function loteDe(db: D1Database, empresaId: string, loteId: string): Promise<FilaLote> {
  const f = await db
    .prepare('SELECT id, nombre, centro_id FROM lotes WHERE id = ? AND empresa_id = ?')
    .bind(loteId, empresaId)
    .first<FilaLote>();
  if (!f) throw new ErrorDatos('Ese lote no existe.', undefined, 404);
  return f;
}

/** Lo que sale del código escaneado: el QR de la etiqueta trae una dirección; vale el último trozo. */
export function codigoEscaneado(texto: string): string {
  const limpio = texto.trim();
  const trozo =
    limpio
      .split(/[/?#=]/)
      .filter(Boolean)
      .pop() ?? limpio;
  return trozo.trim();
}

flexClasificar.post('/empresas/:id/lotes/:loteId/clasificar', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'lotes.gestionar');
  const d = await leerCuerpo(c, esquemaClasificar);
  const db = base(c);
  const lote = await loteDe(db, actor.empresaId, c.req.param('loteId'));
  if (!lote.centro_id)
    throw new ErrorDatos(
      'Elige el centro de carga del lote: los grupos se arman desde su punto en el mapa.',
      'centroId',
      409,
    );
  const centro = await db
    .prepare('SELECT lat, lng FROM empresa_centros WHERE id = ? AND empresa_id = ?')
    .bind(lote.centro_id, actor.empresaId)
    .first<{ lat: number | null; lng: number | null }>();
  if (typeof centro?.lat !== 'number' || typeof centro.lng !== 'number')
    throw new ErrorDatos(
      'El centro de carga no tiene su punto en el mapa. Fíjalo en Centros y vuelve a clasificar.',
      'centroId',
      409,
    );
  const cerradas = await db
    .prepare("SELECT COUNT(*) AS n FROM clasif_subgrupos WHERE lote_id = ? AND estado = 'cerrado'")
    .bind(lote.id)
    .first<{ n: number }>();
  if ((cerradas?.n ?? 0) > 0)
    throw new ErrorDatos(
      'Ya cerraste bolsas de este lote: su clasificación no se puede rehacer.',
      undefined,
      409,
    );

  const { results: paquetes } = await db
    .prepare(
      `SELECT p.id, p.envio_id, e.lat, e.lng, e.entrega_tipo,
              (SELECT cp.recibido_en FROM clasif_paquetes cp WHERE cp.paquete_id = p.id) AS recibido_en,
              (SELECT cp.recibido_por FROM clasif_paquetes cp WHERE cp.paquete_id = p.id) AS recibido_por
       FROM lote_paquetes lp JOIN paquetes p ON p.id = lp.paquete_id JOIN envios e ON e.id = p.envio_id
       WHERE lp.lote_id = ? ORDER BY p.id`,
    )
    .bind(lote.id)
    .all<{
      id: string;
      envio_id: string;
      lat: number | null;
      lng: number | null;
      entrega_tipo: string | null;
      recibido_en: string | null;
      recibido_por: string | null;
    }>();
  if (!paquetes.length) throw new ErrorDatos('El lote no tiene paquetes.', undefined, 409);

  // Se clasifica por ENVÍO (una parada): los paquetes de un mismo envío van juntos.
  const aDomicilio = paquetes.filter((p) => p.entrega_tipo !== 'punto');
  const envios = new Map<string, { id: string; lat: number | null; lng: number | null }>();
  for (const p of aDomicilio) envios.set(p.envio_id, { id: p.envio_id, lat: p.lat, lng: p.lng });
  const opciones = {
    radioKm: d.radioKm ?? RADIO_KM_CLASIFICAR,
    porSubgrupo: d.porSubgrupo ?? POR_SUBGRUPO,
    maxPorGrupo: d.maxPorGrupo ?? MAX_POR_GRUPO,
  };
  const r = clasificarLote([...envios.values()], { lat: centro.lat, lng: centro.lng }, opciones);

  const lugar = new Map<
    string,
    {
      situacion: string;
      grupoId: string | null;
      subgrupoId: string | null;
      posicion: number | null;
    }
  >();
  const sentencias: D1PreparedStatement[] = [
    db.prepare('DELETE FROM clasif_paquetes WHERE lote_id = ?').bind(lote.id),
    db.prepare('DELETE FROM clasif_subgrupos WHERE lote_id = ?').bind(lote.id),
    db.prepare('DELETE FROM clasif_grupos WHERE lote_id = ?').bind(lote.id),
    db.prepare('DELETE FROM clasif_lotes WHERE lote_id = ?').bind(lote.id),
    db
      .prepare(
        `INSERT INTO clasif_lotes (lote_id, empresa_id, radio_km, por_subgrupo, max_por_grupo, centro_lat, centro_lng, clasificado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        lote.id,
        actor.empresaId,
        opciones.radioKm,
        opciones.porSubgrupo,
        opciones.maxPorGrupo,
        centro.lat,
        centro.lng,
        actor.actorId,
      ),
  ];
  for (const g of r.grupos) {
    const grupoId = nuevoIdFlex();
    sentencias.push(
      db
        .prepare(
          'INSERT INTO clasif_grupos (id, lote_id, empresa_id, numero, color, rumbo) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(grupoId, lote.id, actor.empresaId, g.numero, g.color, g.rumboGrados),
    );
    for (const s of g.subgrupos) {
      const subgrupoId = nuevoIdFlex();
      sentencias.push(
        db
          .prepare(
            'INSERT INTO clasif_subgrupos (id, grupo_id, lote_id, empresa_id, letra) VALUES (?, ?, ?, ?, ?)',
          )
          .bind(subgrupoId, grupoId, lote.id, actor.empresaId, s.letra),
      );
      s.paqueteIds.forEach((envioId, i) =>
        lugar.set(envioId, { situacion: 'grupo', grupoId, subgrupoId, posicion: i + 1 }),
      );
    }
  }
  for (const id of r.fueraDeZona)
    lugar.set(id, { situacion: 'fuera_de_zona', grupoId: null, subgrupoId: null, posicion: null });
  for (const id of r.sinUbicacion)
    lugar.set(id, { situacion: 'sin_ubicacion', grupoId: null, subgrupoId: null, posicion: null });
  for (const p of paquetes) {
    const l =
      p.entrega_tipo === 'punto'
        ? { situacion: 'retiro', grupoId: null, subgrupoId: null, posicion: null }
        : lugar.get(p.envio_id)!;
    sentencias.push(
      db
        .prepare(
          `INSERT INTO clasif_paquetes (paquete_id, lote_id, empresa_id, situacion, grupo_id, subgrupo_id, posicion, recibido_en, recibido_por)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          p.id,
          lote.id,
          actor.empresaId,
          l.situacion,
          l.grupoId,
          l.subgrupoId,
          l.posicion,
          p.recibido_en,
          p.recibido_por,
        ),
    );
  }
  sentencias.push(
    sentenciaAuditoria(db, actor, 'lote.clasificar', lote.id, {
      grupos: r.grupos.length,
      fueraDeZona: r.fueraDeZona.length,
      sinUbicacion: r.sinUbicacion.length,
      ...opciones,
    }),
  );
  await db.batch(sentencias);
  return c.json(await clasificacionDe(db, actor.empresaId, lote.id), 201);
});

type FilaPaqueteClasif = {
  paquete_id: string;
  situacion: string;
  grupo_id: string | null;
  subgrupo_id: string | null;
  posicion: number | null;
  recibido_en: string | null;
  codigo_etiqueta: string;
  codigo_seguimiento: string;
  destinatario_nombre: string;
  direccion: string;
  envio_id: string;
};

/** La clasificación completa del lote, lista para pintar la pantalla y las etiquetas. */
export async function clasificacionDe(db: D1Database, empresaId: string, loteId: string) {
  const lote = await loteDe(db, empresaId, loteId);
  const config = await db
    .prepare('SELECT * FROM clasif_lotes WHERE lote_id = ?')
    .bind(loteId)
    .first<Record<string, unknown>>();
  const [grupos, subgrupos, paquetes] = await Promise.all([
    db
      .prepare('SELECT * FROM clasif_grupos WHERE lote_id = ? ORDER BY numero')
      .bind(loteId)
      .all<{ id: string; numero: number; nombre: string; color: string }>(),
    db.prepare('SELECT * FROM clasif_subgrupos WHERE lote_id = ? ORDER BY letra').bind(loteId).all<{
      id: string;
      grupo_id: string;
      letra: string;
      estado: string;
      ruta_id: string | null;
    }>(),
    db
      .prepare(
        `SELECT cp.*, p.codigo_etiqueta, p.codigo_seguimiento, e.destinatario_nombre, e.direccion, e.id AS envio_id
         FROM clasif_paquetes cp JOIN paquetes p ON p.id = cp.paquete_id JOIN envios e ON e.id = p.envio_id
         WHERE cp.lote_id = ? ORDER BY cp.posicion, p.id`,
      )
      .bind(loteId)
      .all<FilaPaqueteClasif>(),
  ]);
  const paquete = (p: FilaPaqueteClasif) => ({
    paqueteId: p.paquete_id,
    envioId: p.envio_id,
    codigoEtiqueta: p.codigo_etiqueta,
    codigoSeguimiento: p.codigo_seguimiento,
    destinatario: p.destinatario_nombre,
    direccion: p.direccion,
    posicion: p.posicion,
    recibido: !!p.recibido_en,
  });
  const fuera = (situacion: string) =>
    paquetes.results.filter((p) => p.situacion === situacion).map(paquete);
  return {
    lote: { id: lote.id, nombre: lote.nombre },
    clasificado: !!config,
    config: config
      ? {
          radioKm: config.radio_km,
          porSubgrupo: config.por_subgrupo,
          maxPorGrupo: config.max_por_grupo,
          clasificadoEn: config.clasificado_en,
        }
      : null,
    grupos: grupos.results.map((g) => ({
      id: g.id,
      numero: g.numero,
      codigo: `G${g.numero}`,
      nombre: g.nombre,
      color: g.color,
      subgrupos: subgrupos.results
        .filter((s) => s.grupo_id === g.id)
        .map((s) => {
          const suyos = paquetes.results.filter((p) => p.subgrupo_id === s.id).map(paquete);
          return {
            id: s.id,
            letra: s.letra,
            codigo: `G${g.numero}-${s.letra}`,
            estado: s.estado,
            rutaId: s.ruta_id,
            total: suyos.length,
            recibidos: suyos.filter((p) => p.recibido).length,
            paquetes: suyos.map((p) => ({
              ...p,
              codigoGrande: codigoClasificacion(g.numero, s.letra, p.posicion ?? 0),
            })),
          };
        }),
    })),
    fueraDeZona: fuera('fuera_de_zona'),
    sinUbicacion: fuera('sin_ubicacion'),
    retiro: fuera('retiro'),
    aparte: fuera('aparte'),
  };
}

flexClasificar.get('/empresas/:id/lotes/:loteId/clasificacion', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'envios.ver');
  return c.json(await clasificacionDe(base(c), actor.empresaId, c.req.param('loteId')));
});

flexClasificar.post('/empresas/:id/lotes/:loteId/recibir', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'lotes.gestionar');
  const d = await leerCuerpo(c, esquemaRecibir);
  const db = base(c);
  const lote = await loteDe(db, actor.empresaId, c.req.param('loteId'));
  const codigo = codigoEscaneado(d.codigo);
  const p = await db
    .prepare(
      `SELECT p.id, p.codigo_etiqueta, cp.lote_id, cp.situacion, cp.posicion, cp.recibido_en, cp.subgrupo_id,
              g.numero, g.color, g.nombre AS grupo_nombre, s.letra, s.estado AS subgrupo_estado,
              e.destinatario_nombre, e.direccion
       FROM paquetes p JOIN envios e ON e.id = p.envio_id
       LEFT JOIN clasif_paquetes cp ON cp.paquete_id = p.id
       LEFT JOIN clasif_grupos g ON g.id = cp.grupo_id
       LEFT JOIN clasif_subgrupos s ON s.id = cp.subgrupo_id
       WHERE p.empresa_id = ? AND (p.codigo_etiqueta = ? OR p.codigo_seguimiento = ?)`,
    )
    .bind(actor.empresaId, codigo, codigo)
    .first<{
      id: string;
      codigo_etiqueta: string;
      lote_id: string | null;
      situacion: string | null;
      posicion: number | null;
      recibido_en: string | null;
      subgrupo_id: string | null;
      numero: number | null;
      color: string | null;
      grupo_nombre: string | null;
      letra: string | null;
      subgrupo_estado: string | null;
      destinatario_nombre: string;
      direccion: string;
    }>();
  if (!p)
    throw new ErrorDatos(
      'Ese código no es de ningún paquete de tu empresa. Revisa la etiqueta.',
      'codigo',
      404,
    );
  if (p.lote_id !== lote.id)
    throw new ErrorDatos(
      'Ese paquete no es de este lote. Apártalo y revisa a qué lote pertenece.',
      'codigo',
      409,
    );
  const yaRecibido = !!p.recibido_en;
  if (!yaRecibido)
    await db
      .prepare(
        "UPDATE clasif_paquetes SET recibido_en = datetime('now'), recibido_por = ? WHERE paquete_id = ? AND recibido_en IS NULL",
      )
      .bind(actor.actorId, p.id)
      .run();
  const base_ = {
    paqueteId: p.id,
    codigoEtiqueta: p.codigo_etiqueta,
    destinatario: p.destinatario_nombre,
    direccion: p.direccion,
    yaRecibido,
    situacion: p.situacion,
  };
  if (p.situacion !== 'grupo' || p.numero === null || !p.letra || p.posicion === null) {
    const motivo = {
      fuera_de_zona: {
        es: 'Fuera de zona. Apártalo.',
        en: 'Out of zone. Set it aside.',
      },
      sin_ubicacion: {
        es: 'Sin ubicación. Apártalo para confirmar la dirección.',
        en: 'No location. Set it aside to confirm the address.',
      },
      retiro: {
        es: 'Se retira en el punto. Va al estante de retiro.',
        en: 'Pickup at the point. It goes to the pickup shelf.',
      },
      aparte: { es: 'Quedó aparte. Apártalo.', en: 'Set aside.' },
    } as const;
    const m = motivo[p.situacion as keyof typeof motivo] ?? motivo.aparte;
    return c.json({ ...base_, destino: null, frase: m });
  }
  const pendientes = await db
    .prepare(
      'SELECT COUNT(*) AS n FROM clasif_paquetes WHERE subgrupo_id = ? AND recibido_en IS NULL',
    )
    .bind(p.subgrupo_id)
    .first<{ n: number }>();
  const destino = {
    grupo: p.numero,
    grupoNombre: p.grupo_nombre ?? '',
    color: p.color ?? '#101010',
    letra: p.letra,
    posicion: p.posicion,
    codigoGrande: codigoClasificacion(p.numero, p.letra, p.posicion),
    bolsaCerrada: p.subgrupo_estado === 'cerrado',
    faltanEnLaBolsa: pendientes?.n ?? 0,
  };
  return c.json({
    ...base_,
    destino,
    frase: {
      es: frasePaquete({ ...destino, grupo: destino.grupo }, 'es'),
      en: frasePaquete({ ...destino, grupo: destino.grupo }, 'en'),
    },
  });
});

flexClasificar.post('/empresas/:id/subgrupos/:subgrupoId/cerrar', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'lotes.gestionar');
  const d = await leerCuerpo(c, esquemaCerrar);
  const db = base(c);
  const s = await db
    .prepare(
      `SELECT s.id, s.letra, s.estado, s.lote_id, g.numero, l.nombre AS lote_nombre, l.centro_id
       FROM clasif_subgrupos s JOIN clasif_grupos g ON g.id = s.grupo_id JOIN lotes l ON l.id = s.lote_id
       WHERE s.id = ? AND s.empresa_id = ?`,
    )
    .bind(c.req.param('subgrupoId'), actor.empresaId)
    .first<{
      id: string;
      letra: string;
      estado: string;
      lote_id: string;
      numero: number;
      lote_nombre: string;
      centro_id: string | null;
    }>();
  if (!s) throw new ErrorDatos('Esa bolsa no existe.', undefined, 404);
  if (s.estado === 'cerrado')
    throw new ErrorDatos('Esa bolsa ya está cerrada y tiene su ruta.', undefined, 409);
  const { results } = await db
    .prepare(
      `SELECT cp.paquete_id, cp.posicion, cp.recibido_en, p.envio_id, p.codigo_etiqueta
       FROM clasif_paquetes cp JOIN paquetes p ON p.id = cp.paquete_id
       WHERE cp.subgrupo_id = ? ORDER BY cp.posicion, p.id`,
    )
    .bind(s.id)
    .all<{
      paquete_id: string;
      posicion: number;
      recibido_en: string | null;
      envio_id: string;
      codigo_etiqueta: string;
    }>();
  const faltan = results.filter((r) => !r.recibido_en);
  if (faltan.length && !d.sinLosFaltantes)
    throw new ErrorDatos(
      actor.idioma === 'en'
        ? `${faltan.length} packages in this bag haven’t been received. Scan them or close it without them.`
        : `Faltan ${faltan.length} paquetes por recibir en esta bolsa. Escanéalos o ciérrala sin ellos.`,
      'faltantes',
      409,
    );
  // Un envío va en la ruta solo si TODOS sus paquetes llegaron (no se reparte un pedido a medias).
  const enviosFaltantes = new Set(faltan.map((f) => f.envio_id));
  const orden: string[] = [];
  for (const r of results)
    if (!enviosFaltantes.has(r.envio_id) && !orden.includes(r.envio_id)) orden.push(r.envio_id);
  if (!orden.length)
    throw new ErrorDatos('La bolsa no tiene ningún paquete recibido.', 'faltantes', 409);
  const rutaId = nuevoIdFlex();
  const nombre = `${s.lote_nombre} · G${s.numero}-${s.letra}`.slice(0, 80);
  const apartados = results.filter((r) => enviosFaltantes.has(r.envio_id));
  await db.batch([
    db
      .prepare(
        'INSERT INTO rutas_flex (id, empresa_id, centro_id, lote_id, nombre) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(rutaId, actor.empresaId, s.centro_id, s.lote_id, nombre),
    ...orden.map((envioId, i) =>
      db
        .prepare('INSERT INTO ruta_paradas (id, ruta_id, orden, envio_id) VALUES (?, ?, ?, ?)')
        .bind(nuevoIdFlex(), rutaId, i + 1, envioId),
    ),
    ...apartados.map((a) =>
      db
        .prepare(
          "UPDATE clasif_paquetes SET situacion = 'aparte', subgrupo_id = NULL, posicion = NULL WHERE paquete_id = ?",
        )
        .bind(a.paquete_id),
    ),
    db
      .prepare(
        "UPDATE clasif_subgrupos SET estado = 'cerrado', ruta_id = ?, cerrado_en = datetime('now'), cerrado_por = ? WHERE id = ? AND estado = 'abierto'",
      )
      .bind(rutaId, actor.actorId, s.id),
    sentenciaAuditoria(db, actor, 'bolsa.cerrar', s.id, {
      rutaId,
      paradas: orden.length,
      apartados: apartados.length,
    }),
  ]);
  const { results: paradas } = await db
    .prepare(
      `SELECT rp.orden, e.id AS envio_id, e.destinatario_nombre, e.direccion
       FROM ruta_paradas rp JOIN envios e ON e.id = rp.envio_id WHERE rp.ruta_id = ? ORDER BY rp.orden`,
    )
    .bind(rutaId)
    .all<{ orden: number; envio_id: string; destinatario_nombre: string; direccion: string }>();
  return c.json(
    {
      rutaId,
      nombre,
      paradas: paradas.map((p) => ({
        orden: p.orden,
        envioId: p.envio_id,
        destinatario: p.destinatario_nombre,
        direccion: p.direccion,
      })),
      apartados: apartados.map((a) => a.codigo_etiqueta),
    },
    201,
  );
});

const esquemaMover = z.object({ subgrupoId: z.string().min(1).max(64) });

/**
 * Mover a mano un paquete (y los demás de su mismo envío) a una bolsa abierta: lo que quedó fuera de
 * zona o sin ubicación y el despachador sabe dónde va, o un corredor que el ángulo no ve (un río, una
 * autopista). Entra al final de la bolsa. Nada sale de una bolsa cerrada.
 */
flexClasificar.post('/empresas/:id/lotes/:loteId/paquetes/:paqueteId/mover', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'lotes.gestionar');
  const d = await leerCuerpo(c, esquemaMover);
  const db = base(c);
  const lote = await loteDe(db, actor.empresaId, c.req.param('loteId'));
  const origen = await db
    .prepare(
      `SELECT cp.paquete_id, cp.situacion, p.envio_id, e.entrega_tipo, s.estado AS estado_bolsa
       FROM clasif_paquetes cp JOIN paquetes p ON p.id = cp.paquete_id JOIN envios e ON e.id = p.envio_id
       LEFT JOIN clasif_subgrupos s ON s.id = cp.subgrupo_id
       WHERE cp.paquete_id = ? AND cp.lote_id = ?`,
    )
    .bind(c.req.param('paqueteId'), lote.id)
    .first<{
      paquete_id: string;
      situacion: string;
      envio_id: string;
      entrega_tipo: string | null;
      estado_bolsa: string | null;
    }>();
  if (!origen) throw new ErrorDatos('Ese paquete no es de este lote.', undefined, 404);
  if (origen.estado_bolsa === 'cerrado')
    throw new ErrorDatos('Ese paquete ya va en una bolsa cerrada con su ruta.', undefined, 409);
  if (origen.entrega_tipo === 'punto')
    throw new ErrorDatos('Se retira en un punto: no va en una ruta a domicilio.', undefined, 409);
  const destino = await db
    .prepare('SELECT id, grupo_id, estado FROM clasif_subgrupos WHERE id = ? AND lote_id = ?')
    .bind(d.subgrupoId, lote.id)
    .first<{ id: string; grupo_id: string; estado: string }>();
  if (!destino) throw new ErrorDatos('Esa bolsa no es de este lote.', 'subgrupoId', 404);
  if (destino.estado === 'cerrado')
    throw new ErrorDatos('Esa bolsa ya está cerrada.', 'subgrupoId', 409);
  const ultima = await db
    .prepare('SELECT COALESCE(MAX(posicion), 0) AS n FROM clasif_paquetes WHERE subgrupo_id = ?')
    .bind(destino.id)
    .first<{ n: number }>();
  await db.batch([
    db
      .prepare(
        `UPDATE clasif_paquetes SET situacion = 'grupo', grupo_id = ?, subgrupo_id = ?, posicion = ?
         WHERE lote_id = ? AND paquete_id IN (SELECT id FROM paquetes WHERE envio_id = ?)`,
      )
      .bind(destino.grupo_id, destino.id, (ultima?.n ?? 0) + 1, lote.id, origen.envio_id),
    sentenciaAuditoria(db, actor, 'paquete.mover_bolsa', origen.paquete_id, {
      subgrupoId: destino.id,
      antes: origen.situacion,
    }),
  ]);
  return c.json(await clasificacionDe(db, actor.empresaId, lote.id));
});
