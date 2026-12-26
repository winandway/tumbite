import { Hono } from 'hono';
import { z } from 'zod';
import {
  CARROCERIAS_CAMION,
  type ConfigCamiones,
  LARGO_LUGAR,
  LARGO_QUE_LLEVA,
  type PasoCamion,
  capacidadDeCamion,
  cargaVigente,
  esDia,
  nombreDeCamion,
  primerNombre,
  repartoDeAcuerdo,
} from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { MAX_FOTO_BYTES, tipoReal } from '../rutas/fotos';
import { bloqueo, bloqueoEntre } from '../rutas/moderacion';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { avisarA } from './avisos';
import { CuerpoCalificar, CuerpoMensaje, calificar, cancelarAcuerdo, leerMotivo } from './cliente';
import {
  type FilaAcuerdo,
  SQL_ACUERDO,
  SQL_ACUERDO_A_LA_VISTA,
  SQL_CAPACIDAD_KG,
  abiertoEn,
  acuerdoDelHilo,
  acuerdoPorId,
  acuerdoPublico,
  camionDelConductor,
  exigirAbierto,
  idiomaDe,
  leerConfig,
  relojDe,
  sqlMensajeALaVista,
  sqlSinBloqueo,
  zonaDe,
} from './comun';
import {
  type FilaCarga,
  alcanzaParaComision,
  bloquearEnHilo,
  cargaPorId,
  cobrarComision,
  comisionDe,
  comisionesPendientes,
  dejarComisionPendiente,
  escribirEnHilo,
  exigirSinCelular,
  hayHilo,
  leerHilo,
} from './trato';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela. Lo que hace el
 * conductor desde Driver: su aviso (foto, capacidad, nota), las cargas de su ciudad, contestar con su
 * precio, el chat, la tarjeta de acuerdo y los pasos de la franja. La comisión de Divoox sale de su
 * saldo prepago al entregar; el flete se lo paga el cliente a él, directo.
 */
export const camionesConductor = new Hono<{ Bindings: Env; Variables: Variables }>();

const LISTA = CARROCERIAS_CAMION.map((c) => `'${c}'`).join(', ');
const sinCache = (c: { header: (n: string, v: string) => void }) =>
  c.header('cache-control', 'private, no-store');
const aMs = (sql: string) => Date.parse(`${sql.replace(' ', 'T')}Z`);

async function zonaDelConductor(db: D1Database, conductorId: string) {
  const f = await db
    .prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
    .bind(conductorId)
    .first<{ zona_id: string }>();
  return f ? zonaDe(db, f.zona_id) : null;
}

// ---------------------------------------------------------------- su aviso

camionesConductor.get('/conductor/camiones/ficha', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const idioma = idiomaDe(c);
  const zona = await zonaDelConductor(db, u.id);
  const { results } = await db
    .prepare(
      `SELECT v.id AS vehiculoId, v.estado, v.carroceria, v.marca, v.modelo, v.placa,
              COALESCE(f.capacidad_kg, 0) AS capacidadKg, COALESCE(f.nota, '') AS nota,
              COALESCE(f.visible, 1) AS visible, COALESCE(f.foto, '') AS foto, f.actualizado_en AS actualizado
         FROM vehiculos v LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
        WHERE v.conductor_id = ? AND v.tipo = 'carro' AND v.estado != 'retirado' AND v.carroceria IN (${LISTA})
        ORDER BY v.creado_en LIMIT 10`,
    )
    .bind(u.id)
    .all<{
      vehiculoId: string;
      estado: string;
      carroceria: string;
      marca: string;
      modelo: string;
      placa: string;
      capacidadKg: number;
      nota: string;
      visible: number;
      foto: string;
      actualizado: string | null;
    }>();
  const vivo = await db
    .prepare(
      `SELECT 1 FROM camiones_acuerdos
        WHERE conductor_id = ? AND estado = 'aceptado' AND paso != 'pagado' LIMIT 1`,
    )
    .bind(u.id)
    .first();
  sinCache(c);
  return c.json({
    zona: zona ? { id: zona.id, nombre: zona.nombre } : null,
    abierto: zona ? await abiertoEn(db, zona.id, u.id) : false,
    // Un flete contratado se termina aunque la ciudad se apague: con esto Driver no le esconde la entrada.
    fletesVivos: Boolean(vivo),
    camiones: results.map((r) => ({
      vehiculoId: r.vehiculoId,
      estado: r.estado,
      carroceria: r.carroceria,
      nombre: nombreDeCamion(r.carroceria, idioma),
      vehiculo: [r.marca, r.modelo].filter(Boolean).join(' '),
      placa: r.placa,
      capacidadKg: Number(r.capacidadKg),
      capacidad: capacidadDeCamion(r.carroceria, r.capacidadKg, idioma),
      nota: r.nota,
      visible: r.visible === 1,
      foto: r.foto
        ? `/datos/camiones/${r.vehiculoId}/foto?v=${encodeURIComponent(r.actualizado ?? '')}`
        : '',
    })),
  });
});

async function camionPropio(db: D1Database, vehiculoId: string, conductorId: string) {
  const v = await db
    .prepare(
      `SELECT id FROM vehiculos WHERE id = ? AND conductor_id = ? AND tipo = 'carro'
          AND estado != 'retirado' AND carroceria IN (${LISTA})`,
    )
    .bind(vehiculoId, conductorId)
    .first<{ id: string }>();
  if (!v) throw new ErrorDatos('No encontramos ese camión entre tus vehículos.', undefined, 404);
  return v.id;
}

const CuerpoFicha = z
  .object({
    vehiculoId: z.string().trim().min(1).max(64),
    capacidadKg: z.number().int().min(0).max(60_000).default(0),
    nota: z.string().trim().max(160).default(''),
    visible: z.boolean().default(true),
  })
  .strict();

camionesConductor.put('/conductor/camiones/ficha', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoFicha);
  const id = await camionPropio(db, d.vehiculoId, u.id);
  exigirSinCelular({ nota: d.nota });
  await db
    .prepare(
      `INSERT INTO camiones_fichas (vehiculo_id, conductor_id, capacidad_kg, nota, visible)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(vehiculo_id) DO UPDATE SET capacidad_kg = excluded.capacidad_kg, nota = excluded.nota,
         visible = excluded.visible, actualizado_en = datetime('now')`,
    )
    .bind(id, u.id, d.capacidadKg, d.nota, d.visible ? 1 : 0)
    .run();
  return c.json({ ok: true });
});

async function leerImagen(c: { env: Env; req: { arrayBuffer: () => Promise<ArrayBuffer> } }) {
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0)
    throw new ErrorDatos('Falta la foto. Tómala y vuelve a intentar.', 'foto', 400);
  if (bytes.byteLength > MAX_FOTO_BYTES)
    throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'foto', 413);
  const tipo = tipoReal(bytes);
  if (!tipo) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'foto', 415);
  return { bytes, tipo, bucket: c.env.BUCKET };
}

/** La foto del aviso: la que el conductor quiere mostrar de su camión (la del registro no se publica). */
camionesConductor.post('/conductor/camiones/ficha/foto', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const id = await camionPropio(db, String(c.req.query('vehiculo') ?? ''), u.id);
  const foto = await leerImagen(c);
  const clave = `camiones/${u.id}/aviso-${nuevoId()}`;
  await foto.bucket.put(clave, foto.bytes, { httpMetadata: { contentType: foto.tipo } });
  const anterior = await db
    .prepare('SELECT foto FROM camiones_fichas WHERE vehiculo_id = ?')
    .bind(id)
    .first<{ foto: string }>();
  await db
    .prepare(
      `INSERT INTO camiones_fichas (vehiculo_id, conductor_id, foto) VALUES (?, ?, ?)
       ON CONFLICT(vehiculo_id) DO UPDATE SET foto = excluded.foto, actualizado_en = datetime('now')`,
    )
    .bind(id, u.id, clave)
    .run();
  // La foto anterior no se deja suelta en el almacén.
  if (anterior?.foto && anterior.foto !== clave)
    await foto.bucket
      .delete(anterior.foto)
      .catch((e: unknown) => console.error('camiones: borrar la foto anterior', String(e)));
  return c.json({ ok: true }, 201);
});

// ---------------------------------------------------------------- las cargas de su ciudad

type FilaLista = FilaCarga & {
  ciudad: string;
  zonaHoraria: string;
  pais: string;
  moneda: string;
  cliente: string;
  miPrecio: number | null;
  miEstado: string | null;
  sinLeer: number;
};

camionesConductor.get('/conductor/camiones/cargas', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const idioma = idiomaDe(c);
  const cfg = await leerConfig(db);
  const [zona, camion] = await Promise.all([
    zonaDelConductor(db, u.id),
    camionDelConductor(db, u.id, cfg, idioma),
  ]);
  sinCache(c);
  if (!zona || !camion || !(await abiertoEn(db, zona.id, u.id)))
    return c.json({ abierto: false, camion, cargas: [] });
  const { results } = await db
    .prepare(
      `SELECT g.*, z.nombre AS ciudad, z.zona_horaria AS zonaHoraria, z.pais, z.moneda, cl.nombre AS cliente,
              r.precio AS miPrecio, r.estado AS miEstado,
              (SELECT COUNT(*) FROM camiones_mensajes m WHERE m.carga_id = g.id AND m.conductor_id = ?1
                  AND m.de = 'cliente' AND m.leido_en IS NULL
                  AND ${sqlMensajeALaVista('m')}) AS sinLeer
         FROM camiones_cargas g
         JOIN zonas z ON z.id = g.zona_id
         JOIN usuarios cl ON cl.id = g.cliente_id
         LEFT JOIN camiones_respuestas r ON r.carga_id = g.id AND r.conductor_id = ?1
        WHERE g.estado = 'abierta' AND g.cliente_id != ?1
          AND g.zona_id = ?2 AND ${sqlSinBloqueo('g.cliente_id', '?1')}
          AND (g.camion_id IS NULL OR g.camion_id IN (SELECT id FROM vehiculos WHERE conductor_id = ?1))
          AND COALESCE(r.estado, '') != 'no_interesa'
          -- Solo las que alguno de sus camiones puede llevar (la que ya contestó no se le esconde).
          AND (g.peso_kg IS NULL OR r.estado = 'enviada' OR EXISTS (
            SELECT 1 FROM vehiculos v LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
             WHERE v.conductor_id = ?1 AND v.tipo = 'carro' AND v.estado = 'aprobado'
               AND COALESCE(f.visible, 1) = 1 AND ${SQL_CAPACIDAD_KG} >= g.peso_kg))
          AND g.creado_en > datetime('now', ?3)
        ORDER BY g.creado_en DESC, g.rowid DESC LIMIT 60`,
    )
    .bind(u.id, zona.id, `-${cfg.diasAbierta} days`)
    .all<FilaLista>();
  const ahora = Date.now();
  const cargas = [];
  for (const g of results) {
    const { hoy } = relojDe(g.zonaHoraria);
    if (!cargaVigente({ dia: g.dia, creadaMs: aMs(g.creado_en) }, ahora, hoy, cfg)) continue;
    const enviado = g.miEstado === 'enviada' && g.miPrecio ? g.miPrecio : null;
    cargas.push({
      id: g.id,
      queLleva: g.que_lleva,
      recoger: g.recoger,
      entregar: g.entregar,
      dia: g.dia,
      pesoKg: g.peso_kg,
      ciudad: g.ciudad,
      cliente: primerNombre(g.cliente),
      paraMi: g.camion_id !== null,
      moneda: g.moneda,
      creadaEn: g.creado_en,
      sinLeer: Number(g.sinLeer),
      // Lo que ya contestó, con su ganancia y la comisión de Divoox aparte.
      miRespuesta: enviado
        ? repartoDeAcuerdo(
            enviado,
            await comisionDe(db, {
              conductorId: u.id,
              pais: g.pais,
              zonaId: g.zona_id,
              moneda: g.moneda,
              precio: enviado,
            }),
          )
        : null,
    });
  }
  return c.json({ abierto: true, camion, cargas });
});

/**
 * Con cuál de sus camiones atiende esa carga: el que él indica; si no, el de la respuesta que ya mandó,
 * el que el cliente escogió, o el primero que registró.
 */
async function camionParaLaCarga(
  db: D1Database,
  g: FilaCarga,
  conductorId: string,
  cfg: ConfigCamiones,
  vehiculoId: string | undefined,
) {
  const suyo = (id: string | null, pesoKg = g.peso_kg) =>
    camionDelConductor(db, conductorId, cfg, 'es', id, pesoKg);
  // Tiene camión, pero ninguno (o no el que pidió) puede con esa carga.
  const noPuede = async (id: string | null) => {
    if (g.peso_kg && (await suyo(id, null)))
      throw new ErrorDatos('Ese camión no puede con el peso de esta carga.', 'vehiculoId', 422);
  };
  if (vehiculoId) {
    const pedido = await suyo(vehiculoId);
    if (!pedido) await noPuede(vehiculoId);
    if (!pedido)
      throw new ErrorDatos('No encontramos ese camión entre tus vehículos.', 'vehiculoId', 404);
    return pedido;
  }
  const antes = await db
    .prepare(
      "SELECT vehiculo_id FROM camiones_respuestas WHERE carga_id = ? AND conductor_id = ? AND estado = 'enviada'",
    )
    .bind(g.id, conductorId)
    .first<{ vehiculo_id: string }>();
  // Si ese camión ya no está a la vista (lo escondió o perdió su aprobación), el siguiente. El cliente
  // ve siempre en la respuesta y en el acuerdo cuál es.
  for (const id of [antes?.vehiculo_id, g.camion_id])
    if (id) {
      const camion = await suyo(id);
      if (camion) return camion;
    }
  const cualquiera = await suyo(null);
  if (!cualquiera) await noPuede(null);
  return cualquiera;
}

/** La carga, si ese conductor la puede atender: abierta, vigente, de su ciudad y con su camión aprobado. */
async function cargaParaContestar(
  db: D1Database,
  cargaId: string,
  conductorId: string,
  vehiculoId?: string,
) {
  const g = await cargaPorId(db, cargaId);
  if (!g || g.cliente_id === conductorId)
    throw new ErrorDatos('No encontramos esa carga.', undefined, 404);
  const cfg = await leerConfig(db);
  const [zona, camion] = await Promise.all([
    zonaDe(db, g.zona_id),
    camionParaLaCarga(db, g, conductorId, cfg, vehiculoId),
  ]);
  if (!zona) throw new ErrorDatos('No encontramos esa carga.', undefined, 404);
  await exigirAbierto(db, zona.id, conductorId);
  if (!camion)
    throw new ErrorDatos(
      'Para contestar cargas necesitas un camión aprobado en tu cuenta.',
      undefined,
      403,
    );
  const vigente = cargaVigente(
    { dia: g.dia, creadaMs: aMs(g.creado_en) },
    Date.now(),
    relojDe(zona.zonaHoraria).hoy,
    cfg,
  );
  if (g.estado !== 'abierta' || !vigente)
    throw new ErrorDatos('Esa carga ya no está abierta.', undefined, 409);
  if (g.camion_id && g.camion_id !== camion.id) {
    const suyo = await db
      .prepare('SELECT 1 FROM vehiculos WHERE id = ? AND conductor_id = ?')
      .bind(g.camion_id, conductorId)
      .first();
    if (!suyo) throw new ErrorDatos('No encontramos esa carga.', undefined, 404);
  }
  return { g, zona, camion, cfg };
}

/** Con cuál de sus camiones (opcional): tiene que ser suyo y estar aprobado. */
const vehiculoId = z.string().trim().min(1).max(64).optional();
const precio = z.number().int().positive('Escribe tu precio.').max(100_000_000);

/** Cuánto le queda al conductor con ese precio (mientras lo escribe). No guarda nada. */
camionesConductor.get('/conductor/camiones/cargas/:id/reparto', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const g = await cargaPorId(db, c.req.param('id'));
  const zona = g ? await zonaDe(db, g.zona_id) : null;
  const valor = Math.round(Number(c.req.query('precio')));
  if (!g || !zona || g.cliente_id === u.id || !(valor > 0))
    throw new ErrorDatos('No encontramos esa carga.', undefined, 404);
  sinCache(c);
  return c.json({
    moneda: zona.moneda,
    ...repartoDeAcuerdo(
      valor,
      await comisionDe(db, {
        conductorId: u.id,
        pais: zona.pais,
        zonaId: zona.id,
        moneda: zona.moneda,
        precio: valor,
      }),
    ),
  });
});

camionesConductor.put('/conductor/camiones/cargas/:id/respuesta', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const d = await leerCuerpo(c, z.object({ precio, vehiculoId }).strict());
  const { g, zona, camion } = await cargaParaContestar(db, c.req.param('id'), u.id, d.vehiculoId);
  // Con un bloqueo entre los dos no llega; el mensaje no dice por qué (nadie sabe que lo bloquearon).
  if (await bloqueoEntre(db, g.cliente_id, u.id))
    throw new ErrorDatos('No pudimos enviar tu respuesta a esta carga.', undefined, 409);
  const antes = await db
    .prepare('SELECT estado FROM camiones_respuestas WHERE carga_id = ? AND conductor_id = ?')
    .bind(g.id, u.id)
    .first<{ estado: string }>();
  await db
    .prepare(
      `INSERT INTO camiones_respuestas (carga_id, conductor_id, vehiculo_id, precio, moneda, estado)
       VALUES (?, ?, ?, ?, ?, 'enviada')
       ON CONFLICT(carga_id, conductor_id) DO UPDATE SET vehiculo_id = excluded.vehiculo_id,
         precio = excluded.precio, moneda = excluded.moneda, estado = 'enviada', actualizado_en = datetime('now')`,
    )
    .bind(g.id, u.id, camion.id, d.precio, zona.moneda)
    .run();
  // Un aviso por camión y carga: cambiar el precio no le suena otra vez al cliente.
  if (antes?.estado !== 'enviada')
    await avisarA(
      c.env,
      db,
      { id: g.cliente_id, app: 'cliente' },
      {
        titulo: `${primerNombre(u.nombre)} te contestó con su precio`,
        cuerpo: `${camion.nombre} para tu carga: ${g.que_lleva}. Ábrelo para ver el precio y escribirle.`,
      },
      {
        titulo: `${primerNombre(u.nombre)} sent you a price`,
        cuerpo: `${camion.nombre} for your load: ${g.que_lleva}. Open it to see the price and message them.`,
      },
      { tipo: 'camiones_respuesta', cargaId: g.id },
    );
  return c.json({
    moneda: zona.moneda,
    ...repartoDeAcuerdo(
      d.precio,
      await comisionDe(db, {
        conductorId: u.id,
        pais: zona.pais,
        zonaId: zona.id,
        moneda: zona.moneda,
        precio: d.precio,
      }),
    ),
  });
});

camionesConductor.delete('/conductor/camiones/cargas/:id/respuesta', async (c) => {
  const u = exigir(c, 'repartidor');
  await base(c)
    .prepare(
      `UPDATE camiones_respuestas SET estado = 'retirada', actualizado_en = datetime('now')
        WHERE carga_id = ? AND conductor_id = ? AND estado = 'enviada'`,
    )
    .bind(c.req.param('id'), u.id)
    .run();
  return c.json({ ok: true });
});

/** «No me interesa»: esa carga no le vuelve a salir. */
camionesConductor.post('/conductor/camiones/cargas/:id/no-interesa', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const { g, zona, camion } = await cargaParaContestar(db, c.req.param('id'), u.id);
  await db
    .prepare(
      `INSERT INTO camiones_respuestas (carga_id, conductor_id, vehiculo_id, precio, moneda, estado)
       VALUES (?, ?, ?, 0, ?, 'no_interesa')
       ON CONFLICT(carga_id, conductor_id) DO UPDATE SET estado = 'no_interesa', actualizado_en = datetime('now')`,
    )
    .bind(g.id, u.id, camion.id, zona.moneda)
    .run();
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- chat

async function hiloDelConductor(db: D1Database, cargaId: string, conductorId: string) {
  const g = await cargaPorId(db, cargaId);
  if (!g || g.cliente_id === conductorId || !(await hayHilo(db, g, conductorId)))
    throw new ErrorDatos(
      'Contesta la carga con tu precio y podrás escribirle al cliente.',
      undefined,
      403,
    );
  return g;
}

camionesConductor.get('/conductor/camiones/cargas/:id/chat', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const g = await hiloDelConductor(db, c.req.param('id'), u.id);
  const [mensajes, acuerdo, bloqueaste, cliente] = await Promise.all([
    leerHilo(db, g, u.id, 'conductor'),
    acuerdoDelHilo(db, g.id, u.id),
    // Quien bloqueó lo ve en su chat; el bloqueado nunca se entera.
    bloqueo(db, u.id, g.cliente_id),
    db.prepare('SELECT nombre FROM usuarios WHERE id = ?').bind(g.cliente_id).first<{
      nombre: string;
    }>(),
  ]);
  sinCache(c);
  return c.json({
    carga: {
      id: g.id,
      queLleva: g.que_lleva,
      recoger: g.recoger,
      entregar: g.entregar,
      dia: g.dia,
      estado: g.estado,
    },
    cliente: primerNombre(cliente?.nombre),
    bloqueaste,
    mensajes,
    acuerdo: acuerdo ? paraConductor(acuerdo, idiomaDe(c)) : null,
  });
});

camionesConductor.post('/conductor/camiones/cargas/:id/chat', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const { texto } = await leerCuerpo(c, CuerpoMensaje);
  const g = await hiloDelConductor(db, c.req.param('id'), u.id);
  const mensaje = await escribirEnHilo(db, await leerConfig(db), g, u.id, 'conductor', texto);
  // Si el cliente lo bloqueó, no recibe el aviso (y quien escribe no se entera).
  if (!(await bloqueo(db, g.cliente_id, u.id)))
    await avisarA(
      c.env,
      db,
      { id: g.cliente_id, app: 'cliente' },
      { titulo: `${primerNombre(u.nombre)} te escribió`, cuerpo: mensaje.texto },
      { titulo: `${primerNombre(u.nombre)} sent you a message`, cuerpo: mensaje.texto },
      { tipo: 'camiones_mensaje', cargaId: g.id, conductorId: u.id },
    );
  return c.json({ mensaje }, 201);
});

/** Bloquear al cliente de este hilo: el mismo bloqueo de la cuenta («Personas bloqueadas»). */
camionesConductor.post(
  '/conductor/camiones/cargas/:id/chat/bloquear',
  limiteIntentos(30, 60_000),
  async (c) => {
    const u = exigir(c, 'repartidor');
    const db = base(c);
    const g = await hiloDelConductor(db, c.req.param('id'), u.id);
    await bloquearEnHilo(db, u.id, g.cliente_id);
    return c.json({ ok: true }, 201);
  },
);

// ---------------------------------------------------------------- acuerdo

/** El acuerdo como lo ve el conductor: con su ganancia y la comisión de Divoox aparte. */
function paraConductor(a: FilaAcuerdo, idioma: 'es' | 'en') {
  const comision = a.comision_estado === 'cobrada' ? a.comision_cobrada : a.comision_prevista;
  return {
    ...acuerdoPublico(a, idioma),
    ...repartoDeAcuerdo(a.precio, comision),
    comisionEstado: a.comision_estado,
    cambio: a.estado === 'cambio_pedido' ? { precio: a.cambio_precio, nota: a.cambio_nota } : null,
  };
}

const CuerpoAcuerdo = z
  .object({
    queLleva: z.string().trim().min(3, 'Cuéntanos qué vas a llevar.').max(LARGO_QUE_LLEVA),
    recoger: z.string().trim().min(3, 'Escribe dónde se recoge la carga.').max(LARGO_LUGAR),
    entregar: z.string().trim().min(3, 'Escribe dónde se entrega la carga.').max(LARGO_LUGAR),
    dia: z.string().trim().max(10),
    precio,
    adelanto: z.number().int().min(0).max(100_000_000).default(0),
    vehiculoId,
  })
  .strict();

/**
 * El conductor llena la tarjeta de acuerdo. Antes de mandarla se comprueba que pueda pagar la
 * comisión: si no le alcanza, la tarjeta no sale y el cliente sigue con sus demás respuestas.
 */
camionesConductor.post('/conductor/camiones/cargas/:id/acuerdo', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoAcuerdo);
  const { g, zona, camion } = await cargaParaContestar(db, c.req.param('id'), u.id, d.vehiculoId);
  if (!(await hayHilo(db, g, u.id)))
    throw new ErrorDatos(
      'Contesta la carga con tu precio y podrás escribirle al cliente.',
      undefined,
      403,
    );
  if (await bloqueoEntre(db, g.cliente_id, u.id))
    throw new ErrorDatos('No pudimos enviar tu acuerdo para esta carga.', undefined, 409);
  if (!esDia(d.dia) || d.dia < relojDe(zona.zonaHoraria).hoy)
    throw new ErrorDatos('Elige el día del viaje: hoy o más adelante.', 'dia', 422);
  exigirSinCelular({ queLleva: d.queLleva, recoger: d.recoger, entregar: d.entregar });
  if (d.adelanto > d.precio)
    throw new ErrorDatos('El adelanto no puede ser mayor que el precio.', 'adelanto', 422);
  // Una comisión que quedó sin cobrar de un flete anterior se cobra primero.
  for (const pendiente of await comisionesPendientes(db, u.id)) {
    if ((await cobrarComision(db, pendiente)).estado === 'pendiente')
      throw new ErrorDatos(
        'Tienes pendiente la comisión de un flete anterior. Recarga tu saldo y vuelve a enviar el acuerdo.',
        undefined,
        409,
      );
  }
  const comision = await comisionDe(db, {
    conductorId: u.id,
    pais: zona.pais,
    zonaId: zona.id,
    moneda: zona.moneda,
    precio: d.precio,
  });
  const saldo = await alcanzaParaComision(db, {
    conductorId: u.id,
    pais: zona.pais,
    moneda: zona.moneda,
    monto: comision,
  });
  if (!saldo.alcanza)
    throw new ErrorDatos(
      'Tu saldo no alcanza para la comisión de este flete. Recarga y vuelve a enviar el acuerdo.',
      'saldo',
      409,
    );
  const id = nuevoId();
  await db.batch([
    db
      .prepare(
        `UPDATE camiones_acuerdos SET estado = 'retirado', actualizado_en = datetime('now')
          WHERE carga_id = ? AND conductor_id = ? AND estado IN ('propuesto', 'cambio_pedido')`,
      )
      .bind(g.id, u.id),
    db
      .prepare(
        `INSERT INTO camiones_acuerdos (id, carga_id, cliente_id, conductor_id, vehiculo_id, zona_id, zona_entrega_id,
           carroceria, que_lleva, recoger, entregar, dia, precio, moneda, pais, adelanto, comision_prevista)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        g.id,
        g.cliente_id,
        u.id,
        camion.id,
        zona.id,
        g.zona_entrega_id,
        camion.carroceria,
        d.queLleva,
        d.recoger,
        d.entregar,
        d.dia,
        d.precio,
        zona.moneda,
        zona.pais,
        d.adelanto,
        comision,
      ),
  ]);
  await avisarA(
    c.env,
    db,
    { id: g.cliente_id, app: 'cliente' },
    {
      titulo: `${primerNombre(u.nombre)} te mandó el acuerdo`,
      cuerpo: 'Revisa la carga, la ruta, el día y el precio. Si está bien, acéptalo.',
    },
    {
      titulo: `${primerNombre(u.nombre)} sent you the deal`,
      cuerpo: 'Check the load, route, day and price. If it looks right, accept it.',
    },
    { tipo: 'camiones_acuerdo', cargaId: g.id, acuerdoId: id, conductorId: u.id },
  );
  const nuevo = await acuerdoPorId(db, id);
  return c.json({ acuerdo: nuevo ? paraConductor(nuevo, idiomaDe(c)) : null }, 201);
});

async function acuerdoDelConductor(db: D1Database, id: string, conductorId: string) {
  const a = await acuerdoPorId(db, id);
  if (!a || a.conductor_id !== conductorId)
    throw new ErrorDatos('No encontramos ese acuerdo.', undefined, 404);
  return a;
}

const COLUMNA_DE_PASO: Record<Exclude<PasoCamion, 'contratado'>, string> = {
  recogida: 'recogida_en',
  en_viaje: 'en_viaje_en',
  entregado: 'entregado_en',
  pagado: 'pagado_en',
};

const AVISO_DE_PASO: Record<
  Exclude<PasoCamion, 'contratado'>,
  { es: [string, string]; en: [string, string] }
> = {
  recogida: {
    es: ['Tu carga ya fue recogida', 'El camión ya la tiene. Te avisamos cuando salga.'],
    en: ['Your load was picked up', 'The truck has it. We will let you know when it leaves.'],
  },
  en_viaje: {
    es: ['Tu carga va en camino', 'El camión ya salió hacia la entrega.'],
    en: ['Your load is on the way', 'The truck is heading to the drop-off.'],
  },
  entregado: {
    es: [
      'Tu carga fue entregada',
      'Págale al conductor por pago móvil. Sus datos están en tu flete.',
    ],
    en: [
      'Your load was delivered',
      'Pay the driver directly. Their payment details are in your haul.',
    ],
  },
  pagado: {
    es: ['Pago confirmado', 'El conductor confirmó tu pago. Cuéntanos cómo te fue.'],
    en: ['Payment confirmed', 'The driver confirmed your payment. Tell us how it went.'],
  },
};

/** Avanza la franja un paso, en orden. Tocar dos veces el mismo botón no hace nada raro. */
async function avanzar(
  c: { env: Env },
  db: D1Database,
  a: FilaAcuerdo,
  de: PasoCamion,
  a_: Exclude<PasoCamion, 'contratado'>,
) {
  if (a.estado !== 'aceptado') throw new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
  if (a.paso === a_) return a;
  if (a.paso !== de)
    throw new ErrorDatos('Ese paso todavía no toca. Sigue el orden del flete.', undefined, 409);
  // eslint-disable-next-line security/detect-object-injection -- `a_` es uno de cuatro pasos fijos.
  const columna = COLUMNA_DE_PASO[a_];
  const r = await db
    .prepare(
      `UPDATE camiones_acuerdos SET paso = ?, ${columna} = datetime('now'), actualizado_en = datetime('now')
        WHERE id = ? AND estado = 'aceptado' AND paso = ?`,
    )
    .bind(a_, a.id, de)
    .run();
  if (Number(r.meta.changes) > 0) {
    // eslint-disable-next-line security/detect-object-injection -- `a_` es uno de cuatro pasos fijos.
    const t = AVISO_DE_PASO[a_];
    await avisarA(
      c.env,
      db,
      { id: a.cliente_id, app: 'cliente' },
      { titulo: t.es[0], cuerpo: t.es[1] },
      { titulo: t.en[0], cuerpo: t.en[1] },
      { tipo: 'camiones_paso', cargaId: a.carga_id, acuerdoId: a.id, paso: a_ },
    );
  }
  const nuevo = (await acuerdoPorId(db, a.id)) ?? a;
  // Lo cancelaron mientras tocaba el botón: no avanza (y al entregar, no se cobra comisión).
  if (nuevo.estado !== 'aceptado')
    throw new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
  return nuevo;
}

camionesConductor.post('/conductor/camiones/acuerdos/:id/recogida', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const a = await avanzar(
    c,
    db,
    await acuerdoDelConductor(db, c.req.param('id'), u.id),
    'contratado',
    'recogida',
  );
  return c.json({ acuerdo: paraConductor(a, idiomaDe(c)) });
});

/** La foto de la carga al recogerla (opcional): queda en el flete para los dos. */
camionesConductor.post('/conductor/camiones/acuerdos/:id/foto-recogida', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const a = await acuerdoDelConductor(db, c.req.param('id'), u.id);
  if (a.estado !== 'aceptado') throw new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
  const foto = await leerImagen(c);
  const clave = `camiones/${u.id}/recogida-${a.id}`;
  await foto.bucket.put(clave, foto.bytes, { httpMetadata: { contentType: foto.tipo } });
  await db
    .prepare(
      "UPDATE camiones_acuerdos SET foto_recogida = ?, actualizado_en = datetime('now') WHERE id = ?",
    )
    .bind(clave, a.id)
    .run();
  return c.json({ ok: true }, 201);
});

/** La foto de la recogida, solo para los dos del flete. */
camionesConductor.get('/camiones/acuerdos/:id/foto-recogida', async (c) => {
  const u = exigir(c);
  const a = await acuerdoPorId(base(c), c.req.param('id'));
  const archivo =
    a && (a.cliente_id === u.id || a.conductor_id === u.id) && a.foto_recogida && c.env.BUCKET
      ? await c.env.BUCKET.get(a.foto_recogida)
      : null;
  if (!archivo) throw new ErrorDatos('Esa foto ya no está disponible.', undefined, 404);
  return new Response(archivo.body, {
    headers: {
      'content-type': archivo.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
});

camionesConductor.post('/conductor/camiones/acuerdos/:id/en-viaje', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const a = await avanzar(
    c,
    db,
    await acuerdoDelConductor(db, c.req.param('id'), u.id),
    'recogida',
    'en_viaje',
  );
  return c.json({ acuerdo: paraConductor(a, idiomaDe(c)) });
});

/**
 * Entregado: aquí Divoox cobra su comisión del saldo prepago, una sola vez. Si no alcanza queda
 * pendiente y se cobra antes de su próximo acuerdo; el flete del cliente sigue su curso igual.
 */
camionesConductor.post('/conductor/camiones/acuerdos/:id/entregado', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const a = await avanzar(
    c,
    db,
    await acuerdoDelConductor(db, c.req.param('id'), u.id),
    'en_viaje',
    'entregado',
  );
  if (a.comision_estado !== 'cobrada')
    await cobrarComision(db, a).catch(async (e: unknown) => {
      console.error('camiones: cobrar la comisión al entregar', a.id, String(e));
      await dejarComisionPendiente(db, a.id).catch((e2: unknown) =>
        console.error('camiones: dejar pendiente la comisión', a.id, String(e2)),
      );
    });
  const nuevo = (await acuerdoPorId(db, a.id)) ?? a;
  return c.json({ acuerdo: paraConductor(nuevo, idiomaDe(c)) });
});

camionesConductor.post('/conductor/camiones/acuerdos/:id/pago-recibido', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const a = await avanzar(
    c,
    db,
    await acuerdoDelConductor(db, c.req.param('id'), u.id),
    'entregado',
    'pagado',
  );
  return c.json({ acuerdo: paraConductor(a, idiomaDe(c)) });
});

camionesConductor.post('/conductor/camiones/acuerdos/:id/cancelar', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const motivo = await leerMotivo(c);
  const a = await acuerdoDelConductor(db, c.req.param('id'), u.id);
  const eraContrato = a.estado === 'aceptado';
  const cancelado = await cancelarAcuerdo(db, a, 'conductor', motivo);
  if (cancelado && eraContrato)
    await avisarA(
      c.env,
      db,
      { id: a.cliente_id, app: 'cliente' },
      {
        titulo: 'El conductor canceló el flete',
        cuerpo:
          'Tu carga sigue publicada con las demás respuestas. Escoge otro camión cuando quieras.',
      },
      {
        titulo: 'The driver cancelled the haul',
        cuerpo: 'Your load is still posted with the other replies. Pick another truck any time.',
      },
      { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
    );
  return c.json({ ok: true });
});

camionesConductor.post('/conductor/camiones/acuerdos/:id/calificar', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoCalificar);
  await calificar(db, await acuerdoDelConductor(db, c.req.param('id'), u.id), 'conductor', d);
  return c.json({ ok: true }, 201);
});

/** Sus fletes: los que están en curso y los últimos terminados. */
camionesConductor.get('/conductor/camiones/contratos', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const idioma = idiomaDe(c);
  const { results } = await db
    .prepare(
      `${SQL_ACUERDO} WHERE a.conductor_id = ? AND a.estado IN ('propuesto', 'cambio_pedido', 'aceptado')
         AND ${SQL_ACUERDO_A_LA_VISTA}
       ORDER BY (a.paso IS NULL OR a.paso != 'pagado') DESC, a.actualizado_en DESC LIMIT 30`,
    )
    .bind(u.id)
    .all<FilaAcuerdo>();
  const { results: mias } = await db
    .prepare(
      "SELECT acuerdo_id FROM camiones_calificaciones WHERE autor_id = ? AND de = 'conductor' LIMIT 200",
    )
    .bind(u.id)
    .all<{ acuerdo_id: string }>();
  const calificados = new Set(mias.map((m) => m.acuerdo_id));
  sinCache(c);
  return c.json({
    contratos: results.map((a) => ({
      ...paraConductor(a, idioma),
      calificado: calificados.has(a.id),
    })),
  });
});
