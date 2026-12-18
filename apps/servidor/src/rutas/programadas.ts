import { Hono } from 'hono';
import {
  AJUSTES_PROGRAMADAS_FABRICA,
  RANGOS_PROGRAMADAS,
  SERVICIOS_PROGRAMADA_ANTICIPADA,
  esquemaAjustesProgramadas,
  sinPlusCode,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { sectoresParaApp } from '../sectorPunto';
import {
  type FilaProgramada,
  SELECT_PROGRAMADA,
  accesoProgramadas,
  deSql,
  leerAjustesProgramadas,
  rechazarOfertaProgramada,
  soltarProgramada,
  tomarProgramada,
} from '../programadasAnticipadas';
import {
  CLAVE_AJUSTES_PROGRAMADAS,
  ajustesProgramadasDeValor,
  olvidarAjustesProgramadas,
} from '../programadasAjustes';
import { comisionConductor } from '../finanzas/conductor';
import { conComisionFlota } from '../flotaComision';

/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026, Richard) — todos los países, Moto y Carro. La pestaña
 * «Programadas» de Driver (las disponibles de su ciudad y las suyas), tomar, rechazar y soltar; la
 * foto del conductor para el cliente; y «Carreras programadas» en Configuración del superadmin.
 * La lógica vive en programadasAnticipadas.ts.
 */
export const programadasRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

const ACCION = 'programadas_ajustes.cambiar';
const SERVICIOS_SQL = SERVICIOS_PROGRAMADA_ANTICIPADA.map((s) => `'${s}'`).join(', ');
/** Lo más que muestra la pestaña de una vez (las más próximas primero). */
export const DISPONIBLES_MAXIMO = 30;

const paraMostrar = (x: unknown) => sinPlusCode(String(x ?? '')) || String(x ?? '');

/** Lo que Driver ve de una programada (nunca el teléfono ni el nombre completo del cliente). */
async function paraDriver(
  db: D1Database,
  p: FilaProgramada,
  conductorId: string,
  extra: Record<string, unknown> = {},
) {
  const valor = Number(p.total) - Number(p.tarifa_servicio ?? 0);
  const comision = Math.max(
    0,
    (
      await conComisionFlota(
        db,
        conductorId,
        valor,
        await comisionConductor(db, {
          servicio: p.servicio_id === 'carro' ? 'car' : 'ride',
          pais: p.pais,
          ciudad: p.zona_id,
          moneda: p.moneda,
          valor,
        }).catch(() => null),
      ).catch(() => null)
    )?.monto ?? 0,
  );
  const sectores = await sectoresParaApp(db, {
    sectores_json: null,
    zona_id: p.zona_id,
    origen_lat: p.origen_lat,
    origen_lng: p.origen_lng,
    destino_lat: p.destino_lat,
    destino_lng: p.destino_lng,
  });
  return {
    id: p.id,
    servicio: p.servicio_id,
    categoria: p.categoria ?? 'estandar',
    programadoPara: deSql(p.programado_para).toISOString(),
    zonaHoraria: p.zona_horaria ?? 'UTC',
    origen: paraMostrar(p.origen_direccion),
    destino: paraMostrar(p.destino_direccion),
    origenSector: sectores.origenSector,
    destinoSector: sectores.destinoSector,
    precio: Number(p.total),
    comisionDivoox: comision,
    ganancia: Math.max(0, Number(p.total) - comision),
    moneda: p.moneda,
    metodoPago: p.metodo_pago,
    distanciaM: p.distancia_m == null ? null : Number(p.distancia_m),
    duracionS: p.duracion_s == null ? null : Number(p.duracion_s),
    menor: p.menor_nombre != null,
    ...extra,
  };
}

/** La pestaña «Programadas»: si tiene acceso, sus carreras tomadas y las disponibles de su ciudad. */
programadasRutas.get('/conductor/programadas', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const ajustes = await leerAjustesProgramadas(db);
  const [acceso, mias, libres] = await Promise.all([
    accesoProgramadas(db, u.id, ajustes),
    db
      .prepare(
        `${SELECT_PROGRAMADA} JOIN reservas_programadas rp ON rp.programado_id = p.id
          WHERE rp.conductor_id = ? AND rp.estado = 'activa' ORDER BY p.programado_para LIMIT 20`,
      )
      .bind(u.id)
      .all<FilaProgramada>(),
    ajustes.encendido
      ? db
          .prepare(
            `${SELECT_PROGRAMADA}
              WHERE p.zona_id IN (SELECT zona_id FROM repartidores WHERE usuario_id = ?1 AND zona_id IS NOT NULL
                                  UNION SELECT zona_base_id FROM repartidores WHERE usuario_id = ?1 AND zona_base_id IS NOT NULL)
                AND p.estado = 'programado' AND p.conductor_preferido_id IS NULL AND p.cliente_id <> ?1
                AND p.servicio_id IN (${SERVICIOS_SQL})
                AND p.servicio_id IN (SELECT servicio_id FROM preferencias_servicio WHERE conductor_id = ?1 AND activa = 1)
                AND p.programado_para > datetime('now', ?2)
                AND NOT EXISTS (SELECT 1 FROM ofertas_programadas o WHERE o.programado_id = p.id
                                  AND o.conductor_id = ?1 AND o.estado = 'rechazada')
              ORDER BY p.programado_para LIMIT ${DISPONIBLES_MAXIMO}`,
          )
          .bind(u.id, `+${ajustes.minutosCierre} minutes`)
          .all<FilaProgramada>()
      : Promise.resolve({ results: [] as FilaProgramada[] }),
  ]);
  const ahora = Date.now();
  return c.json({
    encendido: ajustes.encendido,
    acceso,
    topeDia: ajustes.topeDia,
    horasSoltarSinFalta: ajustes.horasSoltarSinFalta,
    minutosSinConexion: ajustes.minutosSinConexion,
    mias: await Promise.all(
      mias.results.map((p) =>
        paraDriver(db, p, u.id, {
          // Soltarla desde ahora cuenta como falta (lo dice la confirmación antes de tocar).
          soltarEsFalta:
            deSql(p.programado_para).getTime() - ahora < ajustes.horasSoltarSinFalta * 3_600_000,
        }),
      ),
    ),
    disponibles: acceso.ok
      ? await Promise.all(libres.results.map((p) => paraDriver(db, p, u.id)))
      : [],
  });
});

programadasRutas.post('/conductor/programadas/:id/aceptar', async (c) => {
  const u = exigir(c, 'repartidor');
  const r = await tomarProgramada(c.env, base(c), {
    programadoId: c.req.param('id'),
    conductorId: u.id,
    desde: c.req.query('desde') === 'oferta' ? 'oferta' : 'pestana',
  });
  return c.json({ ok: true, ...r });
});

programadasRutas.post('/conductor/programadas/:id/rechazar', async (c) => {
  const u = exigir(c, 'repartidor');
  await rechazarOfertaProgramada(base(c), c.req.param('id'), u.id);
  return c.json({ ok: true });
});

programadasRutas.post('/conductor/programadas/:id/soltar', async (c) => {
  const u = exigir(c, 'repartidor');
  const r = await soltarProgramada(c.env, base(c), {
    programadoId: c.req.param('id'),
    conductorId: u.id,
  });
  return c.json({ ok: true, ...r });
});

/**
 * La foto del conductor que tomó la programada del cliente: solo la miniatura aprobada
 * (C-FOTO-CONDUCTOR-MINIATURA) y solo para el dueño de la reserva.
 */
programadasRutas.get('/viajes/programados/:id/conductor/foto', async (c) => {
  const u = exigir(c, 'cliente');
  const f = await base(c)
    .prepare(
      `SELECT ky.selfie_miniatura FROM viajes_programados p
         JOIN reservas_programadas r ON r.programado_id = p.id AND r.estado = 'activa'
         JOIN kyc ky ON ky.usuario_id = r.conductor_id AND ky.estado = 'aprobado'
        WHERE p.id = ? AND p.cliente_id = ?`,
    )
    .bind(c.req.param('id'), u.id)
    .first<{ selfie_miniatura: string | null }>();
  const obj =
    f?.selfie_miniatura && c.env.BUCKET ? await c.env.BUCKET.get(f.selfie_miniatura) : null;
  if (!obj) throw new ErrorDatos('No hay foto para mostrar.', undefined, 404);
  return new Response(obj.body, {
    headers: {
      'content-type': 'image/webp',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
});

// ======================================================================= Configuración

programadasRutas.get('/admin/programadas-ajustes', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const [fila, ultimo, uso] = await db.batch([
    db
      .prepare('SELECT valor, actualizado_en FROM config WHERE clave = ?')
      .bind(CLAVE_AJUSTES_PROGRAMADAS),
    db
      .prepare(
        `SELECT u.nombre FROM auditoria_admin a LEFT JOIN usuarios u ON u.id = a.actor_id
          WHERE a.accion = ? ORDER BY a.id DESC LIMIT 1`,
      )
      .bind(ACCION),
    // Lo de los últimos 7 días, para saber si funciona: tomadas, cumplidas y faltas.
    db.prepare(
      `SELECT COUNT(*) AS tomadas,
              COUNT(CASE WHEN estado = 'cumplida' THEN 1 END) AS cumplidas,
              COUNT(CASE WHEN estado = 'falta' THEN 1 END) AS faltas,
              COUNT(CASE WHEN estado = 'activa' THEN 1 END) AS activas
         FROM reservas_programadas WHERE creada_en > datetime('now', '-7 days')`,
    ),
  ]);
  const f = fila?.results?.[0] as { valor: string; actualizado_en: string } | undefined;
  const quien = ultimo?.results?.[0] as { nombre: string | null } | undefined;
  const u7 = (uso?.results?.[0] ?? {}) as Record<string, number>;
  return c.json({
    ...ajustesProgramadasDeValor(f?.valor),
    rangos: RANGOS_PROGRAMADAS,
    deFabrica: AJUSTES_PROGRAMADAS_FABRICA,
    actualizadoEn: f?.actualizado_en ?? null,
    actualizadoPor: f ? (quien?.nombre ?? null) : null,
    semana: {
      tomadas: Number(u7.tomadas ?? 0),
      cumplidas: Number(u7.cumplidas ?? 0),
      faltas: Number(u7.faltas ?? 0),
      activas: Number(u7.activas ?? 0),
    },
  });
});

programadasRutas.put('/admin/programadas-ajustes', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const nuevo = await leerCuerpo(c, esquemaAjustesProgramadas);
  const antes = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_AJUSTES_PROGRAMADAS)
    .first<{ valor: string }>();
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_AJUSTES_PROGRAMADAS, JSON.stringify(nuevo)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        ACCION,
        `config:${CLAVE_AJUSTES_PROGRAMADAS}`,
        JSON.stringify(ajustesProgramadasDeValor(antes?.valor)),
        JSON.stringify(nuevo),
      ),
  ]);
  olvidarAjustesProgramadas(db);
  return c.json(nuevo);
});
