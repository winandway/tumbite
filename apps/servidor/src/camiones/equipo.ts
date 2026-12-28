import { Hono } from 'hono';
import { z } from 'zod';
import {
  CARROCERIAS_CAMION,
  CONFIG_CAMIONES_FABRICA,
  FOTOS_POR_CAMION,
  PAISES_CAMIONES,
  SERVICIO_CAMIONES,
  configCamiones,
} from '@tumbite/compartido';
import type { Env } from '../env';
import {
  cambiarServicioEnZona,
  encenderServicioEnZona,
  olvidarCatalogos,
} from '../rutas/servicios';
import { olvidarQuienLoTome } from '../servicioSinOferta';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { avisarA } from './avisos';
import { cancelarAcuerdo, trasCancelar } from './cliente';
import {
  CLAVE_CONFIG,
  MOTIVO_CIERRE_SOLO,
  SQL_APARTADA,
  acuerdoPorId,
  leerConfig,
  zonaDe,
} from './comun';
import { acuerdoALaVista } from './lugarALaVista';
import {
  agregarFoto,
  fotosDe,
  idDeFoto,
  leerImagen,
  quitarFoto,
  revisionDeFotos,
  servirFoto,
} from './fotos';
import { anularComision, cobrarSinTumbar, estadoDeComision } from './trato';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela. Lo del equipo
 * (Países y servicios → Camiones): el interruptor por ciudad, los topes y los interruptores de la
 * función, y los acuerdos cerrados. Nace apagado en todas las ciudades.
 */
export const camionesEquipo = new Hono<{ Bindings: Env; Variables: Variables }>();

const LISTA = CARROCERIAS_CAMION.map((c) => `'${c}'`).join(', ');

camionesEquipo.get('/admin/camiones', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const marcas = PAISES_CAMIONES.map(() => '?').join(', ');
  const [config, { results: zonas }, { results: acuerdos }, totales] = await Promise.all([
    leerConfig(db),
    db
      .prepare(
        `SELECT z.id, z.nombre, z.pais, COALESCE(sz.estado, 'proximamente') AS estado,
                COALESCE(m.camiones, 0) AS camiones,
                COALESCE(m.noSeVen, '{"cuenta":0,"identidad":0,"escondido":0}') AS noSeVen,
                (SELECT COUNT(*) FROM camiones_cargas g WHERE g.zona_id = z.id AND g.estado = 'abierta') AS cargasAbiertas
           FROM zonas z
           LEFT JOIN servicios_zona sz ON sz.zona_id = z.id AND sz.servicio_id = 'camiones'
           -- Los camiones aprobados se leen UNA vez y se agrupan; contados ciudad por ciudad se leían enteros en cada una.
           -- «noSeVen»: los que el cliente NO ve y por qué, cada uno en un solo motivo (SQL_CAMION los deja fuera).
           LEFT JOIN (
             SELECT x.zona_id, COUNT(*) AS camiones,
                    json_object('cuenta', COALESCE(SUM(x.motivo = 'cuenta'), 0),
                                'identidad', COALESCE(SUM(x.motivo = 'identidad'), 0),
                                'escondido', COALESCE(SUM(x.motivo = 'escondido'), 0)) AS noSeVen
               FROM (SELECT d.zona_id, CASE WHEN u.activo != 1 THEN 'cuenta'
                                            WHEN COALESCE(k.estado, '') != 'aprobado' THEN 'identidad'
                                            WHEN COALESCE(f.visible, 1) != 1 THEN 'escondido' END AS motivo
                       FROM vehiculos v CROSS JOIN repartidores d ON d.usuario_id = v.conductor_id
                       JOIN usuarios u ON u.id = v.conductor_id
                       LEFT JOIN kyc k ON k.usuario_id = u.id
                       LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
                      WHERE v.estado = 'aprobado' AND v.tipo = 'carro' AND v.carroceria IN (${LISTA})) x
              GROUP BY x.zona_id
           ) m ON m.zona_id = z.id
          WHERE z.activa = 1 AND z.pais IN (${marcas}) ORDER BY z.nombre LIMIT 300`,
      )
      .bind(...PAISES_CAMIONES)
      .all<Record<string, unknown> & { noSeVen: string }>(),
    db
      .prepare(
        `SELECT a.id, a.estado, a.paso, a.precio, a.moneda, a.que_lleva AS queLleva, a.recoger, a.entregar, a.dia,
                (SELECT g.hora FROM camiones_cargas g WHERE g.id = a.carga_id) AS hora,
                a.comision_prevista AS comisionPrevista, a.comision_cobrada AS comisionCobrada,
                a.comision_cobrada, a.comision_anulada_en, ${SQL_APARTADA} AS comision_apartada, a.aceptado_en AS aceptadoEn, a.creado_en AS creadoEn,
                a.cuando_paga AS cuandoPaga, a.pago_carga_avisado_en AS pagoCargaAvisadoEn, a.pago_carga_en AS pagoCargaEn,
                a.pago_avisado_en AS pagoAvisadoEn, a.pagado_en AS pagadoEn,
                a.en_disputa AS enDisputa, (a.comision_anulada_en IS NOT NULL) AS comisionAnulada,
                (SELECT p.texto FROM camiones_problemas p WHERE p.acuerdo_id = a.id AND p.resuelto_en IS NULL
                  ORDER BY p.creado_en DESC, p.rowid DESC LIMIT 1) AS problema,
                (a.estado = 'cancelado' AND a.cancelado_por = 'equipo' AND a.cancelado_motivo = ?1) AS cerradoSolo,
                (SELECT COUNT(*) FROM camiones_acuerdos s WHERE s.conductor_id = a.conductor_id AND s.estado = 'cancelado'
                    AND s.cancelado_por = 'equipo' AND s.cancelado_motivo = ?1) AS cerradosSolos,
                z.nombre AS ciudad, z.id AS zonaId, cl.nombre AS cliente, co.nombre AS conductor
           FROM camiones_acuerdos a
           JOIN zonas z ON z.id = a.zona_id
           JOIN usuarios cl ON cl.id = a.cliente_id
           JOIN usuarios co ON co.id = a.conductor_id
          WHERE a.estado IN ('aceptado', 'cancelado')
          -- Primero lo que espera al equipo: con un problema sin resolver o en disputa.
          -- Después, lo que el cliente ya pagó al cargar y no se ha entregado pasados tres días de su fecha.
          -- Después, lo recogido hace más de una semana sin marcar la entrega: su comisión sigue apartada.
          ORDER BY (a.en_disputa = 1 OR problema IS NOT NULL) DESC,
                   (a.sin_entrega_avisado_en IS NOT NULL AND a.estado = 'aceptado' AND a.paso IN ('recogida', 'en_viaje')) DESC,
                   (a.estado = 'aceptado' AND a.paso IN ('recogida', 'en_viaje') AND a.dia < date('now', '-7 days')) DESC,
                   -- Y lo que se cerró solo en las últimas dos semanas: puede que el flete sí se hiciera.
                   (cerradoSolo = 1 AND a.cancelado_en > datetime('now', '-14 days')) DESC,
                   a.actualizado_en DESC LIMIT 200`,
      )
      .bind(MOTIVO_CIERRE_SOLO)
      .all<
        Record<string, unknown> & {
          enDisputa: number;
          comisionAnulada: number;
          cerradoSolo: number;
        } & Parameters<typeof estadoDeComision>[0]
      >(),
    db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM camiones_cargas WHERE creado_en > datetime('now', '-7 days')) AS cargas7,
                (SELECT COUNT(*) FROM camiones_respuestas WHERE estado = 'enviada' AND creado_en > datetime('now', '-7 days')) AS respuestas7,
                (SELECT COUNT(*) FROM camiones_acuerdos WHERE estado = 'aceptado' AND aceptado_en > datetime('now', '-7 days')) AS acuerdos7,
                (SELECT COUNT(*) FROM camiones_avisos WHERE canal = 'sms' AND creado_en > datetime('now', '-1 day')) AS smsHoy,
                (SELECT COUNT(*) FROM camiones_mensajes WHERE aviso_celular = 1 AND creado_en > datetime('now', '-7 days')) AS avisosCelular7`,
      )
      .first(),
  ]);
  return c.json({
    config,
    fabrica: CONFIG_CAMIONES_FABRICA,
    zonas: zonas.map((z) => ({ ...z, noSeVen: JSON.parse(z.noSeVen) as Record<string, number> })),
    acuerdos: acuerdos.map(
      ({ comision_apartada, comision_cobrada, comision_anulada_en, ...a }) => ({
        ...a,
        comisionEstado: estadoDeComision({
          estado: a.estado,
          comision_apartada,
          comision_cobrada,
          comision_anulada_en,
        }),
        enDisputa: a.enDisputa === 1,
        comisionAnulada: a.comisionAnulada === 1,
        cerradoSolo: a.cerradoSolo === 1,
      }),
    ),
    totales,
  });
});

/** Encender o apagar Camiones en una ciudad. Solo en los países donde el servicio existe. */
camionesEquipo.put('/admin/camiones/zonas/:zona', async (c) => {
  const admin = exigir(c, 'admin');
  const { activo } = await leerCuerpo(c, z.object({ activo: z.boolean() }).strict());
  const zona = await zonaDe(base(c), c.req.param('zona'));
  if (!zona) throw new ErrorDatos('Esa zona no existe.', undefined, 404);
  if (activo && !PAISES_CAMIONES.includes(zona.pais))
    throw new ErrorDatos('Camiones todavía no se abre en ese país.', undefined, 422);
  const motivo = activo
    ? 'Camiones encendido desde Países y servicios'
    : 'Camiones apagado desde Países y servicios';
  const estado = activo
    ? await encenderServicioEnZona(c, admin.id, SERVICIO_CAMIONES, zona.id, motivo)
    : String(
        (
          (await cambiarServicioEnZona(c, admin.id, SERVICIO_CAMIONES, zona.id, {
            estado: 'suspendido',
            motivo,
          })) as { estado?: string } | null
        )?.estado ?? 'suspendido',
      );
  olvidarCatalogos();
  olvidarQuienLoTome(base(c));
  return c.json({ zona: zona.id, estado });
});

const CuerpoConfig = z
  .object({
    diasAbierta: z.number().int(),
    smsPorCamionDia: z.number().int(),
    smsPorClienteDia: z.number().int(),
    smsPorCiudadDia: z.number().int(),
    smsActivo: z.boolean(),
    silencioDesde: z.number().int(),
    silencioHasta: z.number().int(),
    cargasPorClienteDia: z.number().int(),
    cargasAbiertasPorCliente: z.number().int(),
    cambiosDePrecio: z.number().int(),
    radioCercaKm: z.number().int(),
    avisarDestino: z.boolean(),
    taparCelular: z.boolean(),
    calificacionDiasCiega: z.number().int(),
    bannerInicio: z.boolean(),
    precioReferencia: z.boolean(),
    refDesde: z.number().int(),
    refHasta: z.number().int(),
  })
  .partial()
  .strict();

/** Cambia los topes y los interruptores. Cada número queda dentro de su rango y el cambio se anota. */
camionesEquipo.put('/admin/camiones/config', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoConfig);
  const antes = await leerConfig(db);
  const despues = configCamiones({ ...antes, ...d });
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?1, ?2)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_CONFIG, JSON.stringify(despues)),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'camiones.config', 'config:camiones', ?, ?)`,
      )
      .bind(admin.id, JSON.stringify(antes), JSON.stringify(despues)),
  ]);
  return c.json({ config: despues });
});

/**
 * El equipo cancela un flete (el caso que llega a soporte con la carga ya recogida). El motivo les
 * llega a los dos. Entregado o pagado, tampoco el equipo lo cancela.
 */
camionesEquipo.post('/admin/camiones/acuerdos/:id/cancelar', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const { motivo } = await leerCuerpo(
    c,
    z.object({ motivo: z.string().trim().min(3, 'Escribe el motivo.').max(200) }).strict(),
  );
  const a = await acuerdoPorId(db, c.req.param('id'));
  if (!a) throw new ErrorDatos('No encontramos ese acuerdo.', undefined, 404);
  if (!(await cancelarAcuerdo(db, a, 'equipo', motivo))) return c.json({ ok: true });
  await trasCancelar(c.env, db, a);
  await db
    .prepare(
      `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
       VALUES (?, 'camiones.cancelar', ?, ?, ?)`,
    )
    .bind(
      admin.id,
      `camiones_acuerdo:${a.id}`,
      JSON.stringify({ estado: a.estado, paso: a.paso }),
      JSON.stringify({ estado: 'cancelado', motivo }),
    )
    .run();
  // Lo que ya se pagó al cargar fue entre ellos: se dice de frente y no se promete una devolución.
  const pago = a.pago_carga_en || a.pago_carga_avisado_en;
  const directo = {
    es: pago ? '. El pago al cargar fue directo entre ustedes: Divoox no lo recibió.' : '',
    en: pago ? '. The pickup payment went directly between you: Divoox did not receive it.' : '',
  };
  for (const destino of [
    { id: a.cliente_id, app: 'cliente' },
    { id: a.conductor_id, app: 'repartidor' },
  ] as const) {
    // Al conductor, sin la dirección: el flete ya no es suyo (C-CAMIONES-SOLO-SECTOR).
    const [es, en] =
      destino.app === 'cliente' ? [a, a] : [acuerdoALaVista(a, 'es'), acuerdoALaVista(a, 'en')];
    await avisarA(
      c.env,
      db,
      destino,
      {
        titulo: 'El equipo de Divoox canceló el flete',
        cuerpo: `${es.recoger} a ${es.entregar}, ${a.dia}. Motivo: ${motivo}${directo.es}`,
      },
      {
        titulo: 'The Divoox team canceled the haul',
        cuerpo: `${en.recoger} to ${en.entregar}, ${a.dia}. Reason: ${motivo}${directo.en}`,
      },
      { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
      { cerrado: true },
    );
  }
  return c.json({ ok: true });
});

const auditar = (
  db: D1Database,
  a: { actor: string; accion: string; acuerdo: string; antes: object; despues: object },
) =>
  db
    .prepare(
      `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(
      a.actor,
      a.accion,
      `camiones_acuerdo:${a.acuerdo}`,
      JSON.stringify(a.antes),
      JSON.stringify(a.despues),
    );

/**
 * Marca o quita «en disputa» en un flete contratado. Mientras esté así no lo cancelan ni el cliente ni el
 * conductor, no le llega nada automático y no se da por cerrado. El motivo queda en la auditoría.
 */
camionesEquipo.post('/admin/camiones/acuerdos/:id/disputa', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const { enDisputa, motivo } = await leerCuerpo(
    c,
    z
      .object({
        enDisputa: z.boolean(),
        motivo: z.string().trim().min(3, 'Escribe el motivo.').max(200),
      })
      .strict(),
  );
  const a = await acuerdoPorId(db, c.req.param('id'));
  if (!a) throw new ErrorDatos('No encontramos ese acuerdo.', undefined, 404);
  if (a.estado !== 'aceptado') throw new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
  if ((a.en_disputa === 1) !== enDisputa)
    await db.batch([
      db
        .prepare(
          "UPDATE camiones_acuerdos SET en_disputa = ?, actualizado_en = datetime('now') WHERE id = ?",
        )
        .bind(enDisputa ? 1 : 0, a.id),
      auditar(db, {
        actor: admin.id,
        accion: 'camiones.disputa',
        acuerdo: a.id,
        antes: { enDisputa: !enDisputa },
        despues: { enDisputa, motivo },
      }),
    ]);
  // Resuelto y ya entregado: la comisión que esperaba apartada se cobra ahora.
  if (!enDisputa) await cobrarSinTumbar(db, a.id);
  return c.json({ ok: true, enDisputa });
});

/** El equipo ya resolvió lo que contaron de ese flete: deja de estar abierto para los dos. */
camionesEquipo.post('/admin/camiones/acuerdos/:id/problema-resuelto', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const { nota } = await leerCuerpo(
    c,
    z.object({ nota: z.string().trim().min(3, 'Escribe cómo se resolvió.').max(300) }).strict(),
  );
  const a = await acuerdoPorId(db, c.req.param('id'));
  if (!a) throw new ErrorDatos('No encontramos ese acuerdo.', undefined, 404);
  if (a.problema)
    await db.batch([
      db
        .prepare(
          "UPDATE camiones_problemas SET resuelto_en = datetime('now') WHERE acuerdo_id = ? AND resuelto_en IS NULL",
        )
        .bind(a.id),
      auditar(db, {
        actor: admin.id,
        accion: 'camiones.problema-resuelto',
        acuerdo: a.id,
        antes: { problema: a.problema },
        despues: { nota },
      }),
    ]);
  await cobrarSinTumbar(db, a.id);
  return c.json({ ok: true });
});

/**
 * «Resolver sin cobrar la comisión»: el equipo concluye que ese flete no la lleva (la entrega no
 * ocurrió). Lo apartado vuelve al conductor. Una ya cobrada no se devuelve aquí.
 */
camionesEquipo.post('/admin/camiones/acuerdos/:id/sin-comision', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const { motivo } = await leerCuerpo(
    c,
    z.object({ motivo: z.string().trim().min(3, 'Escribe el motivo.').max(200) }).strict(),
  );
  const a = await acuerdoPorId(db, c.req.param('id'));
  if (!a) throw new ErrorDatos('No encontramos ese acuerdo.', undefined, 404);
  await anularComision(db, a, admin.id, motivo);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- las fotos del aviso de un camión

/** El camión, si es de los que salen en Camiones. El alcance por zona lo pone la ruta (rutasAdmin). */
async function camionDelEquipo(db: D1Database, vehiculoId: string) {
  const v = await db
    .prepare(
      `SELECT id, conductor_id AS conductorId FROM vehiculos
        WHERE id = ? AND tipo = 'carro' AND estado != 'retirado' AND carroceria IN (${LISTA})`,
    )
    .bind(vehiculoId)
    .first<{ id: string; conductorId: string }>();
  if (!v) throw new ErrorDatos('Ese vehículo no sale en Camiones.', undefined, 404);
  return v;
}

const auditarFoto = (
  db: D1Database,
  actor: string,
  accion: string,
  vehiculo: string,
  foto: string,
) =>
  db
    .prepare(
      `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, 'null', ?)`,
    )
    .bind(actor, accion, `vehiculo:${vehiculo}`, JSON.stringify({ foto }))
    .run();

camionesEquipo.get('/admin/vehiculos/:id/galeria', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const v = await camionDelEquipo(db, c.req.param('id'));
  c.header('cache-control', 'private, no-store');
  const revision = await revisionDeFotos(db, v.conductorId);
  return c.json({
    maximo: FOTOS_POR_CAMION,
    fotos: (await fotosDe(db, v.id)).map((k) => ({
      id: idDeFoto(k),
      url: `/datos/admin/vehiculos/${encodeURIComponent(v.id)}/galeria/${idDeFoto(k)}`,
      estado: revision.get(k)?.estado ?? 'pendiente',
    })),
  });
});

/** El equipo sube una foto en nombre del conductor. Queda quién, en qué camión y cuándo. */
camionesEquipo.post('/admin/vehiculos/:id/galeria', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const v = await camionDelEquipo(db, c.req.param('id'));
  const r = await agregarFoto(
    db,
    {
      vehiculoId: v.id,
      conductorId: v.conductorId,
      subida: c.req.query('subida'),
      aprueba: admin.id,
    },
    await leerImagen(c),
  );
  if (r.nueva) await auditarFoto(db, admin.id, 'camiones.foto_agregada', v.id, r.id);
  return c.json({ ok: true, id: r.id }, r.nueva ? 201 : 200);
});

camionesEquipo.get('/admin/vehiculos/:id/galeria/:foto', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const v = await camionDelEquipo(db, c.req.param('id'));
  return servirFoto(c.env, await fotosDe(db, v.id), c.req.param('foto'), false);
});

camionesEquipo.delete('/admin/vehiculos/:id/galeria/:foto', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const v = await camionDelEquipo(db, c.req.param('id'));
  const foto = c.req.param('foto');
  if (await quitarFoto(c.env, db, v.id, foto))
    await auditarFoto(db, admin.id, 'camiones.foto_quitada', v.id, foto);
  return c.json({ ok: true });
});
