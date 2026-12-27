import { SQL_QUIEN_VA } from './panicoQuienVa';
import type { Context } from 'hono';
import { z } from 'zod';
import { correosEquipo, smsEquipo } from './avisosEquipo';
import { enviarCorreo } from './correo';
import type { Env } from './env';
import { conRespaldo } from './emergenciaColumnas';
import {
  type Panico,
  TIPO_SMS_PANICO,
  avisarResponsableZona,
  panicoCorto,
  smsDePanicoPermitido,
  textoPanico,
} from './panicoZona';
import { correrSinMarca, enSegundoPlano, sacarAvisos } from './panicoSalida';
import { type Variables, base } from './sesion';
import {
  type LugarPanico,
  RECIENTE_S,
  edadDe,
  esSuya,
  horaDeLectura,
  sinLugar,
  textoLugar,
} from './ubicacionPanico';
import { ErrorDatos } from './validar';

type Fila = {
  actor: string;
  rol: Panico['rol'];
  zona: string | null;
  nombre: string;
  telefono: string | null;
  lat: number | null;
  ubicacion_en: string | null;
  creado_en: string;
  cerrada: string | null;
  /** Sin nada en curso y sin pedir ayuda: la ubicación se guarda, pero no sale otro aviso. */
  callada: number;
  referencia: string;
};

const SQL = {
  viaje: {
    leer: `SELECT e.actor_id AS actor, e.rol, o.zona_id AS zona, ${SQL_QUIEN_VA}, e.lat, e.ubicacion_en AS ubicacion_en,
                  e.creado_en, e.atendida_en AS cerrada,
                  COALESCE(e.en_curso, 1) = 0 AND COALESCE(e.respuesta, '') <> 'ayuda' AS callada
             FROM emergencias_viaje e JOIN operaciones o ON o.id = e.operacion_id
             JOIN usuarios u ON u.id = e.actor_id LEFT JOIN viajes v ON v.operacion_id = o.id
            WHERE e.id = ?1 AND e.actor_id = ?2 AND e.operacion_id = ?3`,
    guardar:
      'UPDATE emergencias_viaje SET lat = ?1, lng = ?2, ubicacion_en = ?3 WHERE id = ?4 AND ubicacion_en IS ?5',
  },
  repartidor: {
    leer: `SELECT i.repartidor_id AS actor, 'repartidor' AS rol, d.zona_id AS zona, u.nombre, u.telefono, i.lat,
                  i.ubicacion_en AS ubicacion_en, i.creado_en, i.atendida_en AS cerrada, COALESCE(i.en_curso, 1) = 0 AS callada,
                  CASE WHEN i.pedido_id IS NULL THEN '' ELSE 'Pedido ' || i.pedido_id END AS referencia
             FROM incidentes_repartidor i JOIN usuarios u ON u.id = i.repartidor_id
             LEFT JOIN repartidores d ON d.usuario_id = i.repartidor_id
            WHERE i.id = ?1 AND i.repartidor_id = ?2 AND i.tipo = 'emergencia' AND ?3 IS NULL`,
    guardar:
      'UPDATE incidentes_repartidor SET lat = ?1, lng = ?2, ubicacion_en = ?3 WHERE id = ?4 AND ubicacion_en IS ?5',
  },
};

const casillas = z.object({
  lat: z.number().min(-90).max(90).optional().catch(undefined),
  lng: z.number().min(-180).max(180).optional().catch(undefined),
  /** Segundos que tiene la lectura, contados por el teléfono. Las apps de antes no lo mandan. */
  edadS: z
    .number()
    .min(0)
    .max(366 * 86_400)
    .optional()
    .catch(undefined),
  pedidoId: z.string().max(80).optional().catch(undefined),
  /** La app nueva ya abrió la llamada al número del país (la abrió, no que llamó). */
  llamadaAbierta: z.boolean().optional().catch(undefined),
});

/**
 * C-EMERGENCIA-SIN-CUERPO (27 dic 2026) — todos los países. Lo que manda la app al tocar el botón de
 * emergencia. NUNCA responde un error: el botón del viaje de Driver manda la petición SIN cuerpo, el
 * servidor la rechazaba con un 400 que la app callaba, y nadie del equipo se enteraba. Cada casilla va
 * por su cuenta: un dato malo se descarta y los demás se conservan. Media ubicación no es ubicación.
 */
export async function leerEmergencia(c: Context): Promise<z.infer<typeof casillas>> {
  const cuerpo: unknown = await c.req.json().catch(() => null);
  const r = casillas.safeParse(cuerpo);
  if (!r.success) return {};
  const { lat, lng, edadS, ...resto } = r.data;
  return lat === undefined || lng === undefined ? resto : { lat, lng, edadS, ...resto };
}

/** Una alerta de hace más de una hora ya no cambia de sitio sola. */
const VENTANA_S = 3600;

/**
 * C-EMERGENCIA-UBICACION-CON-HORA (26 dic 2026) — todos los países. La ubicación fresca que llega
 * después del botón se guarda en la MISMA alerta: nunca crea otra. Quien recibió el primer aviso con
 * una ubicación vieja, sin hora o sin ninguna, recibe UNA vez la nueva por los mismos canales; si el
 * primero ya iba con una de ese momento, solo se guarda.
 */
export async function ubicacionNuevaDePanico(
  c: Context<{ Bindings: Env; Variables: Variables }>,
  p: {
    tipo: 'viaje' | 'repartidor';
    id: string;
    actorId: string;
    operacionId?: string;
    lugar: LugarPanico;
  },
): Promise<{ ok: true; actualizada: boolean }> {
  const db = base(c);
  const sql = p.tipo === 'viaje' ? SQL.viaje : SQL.repartidor;
  const f = await conRespaldo('la alerta de la ubicación nueva', sql.leer, (leer) =>
    db
      .prepare(leer)
      .bind(p.id, p.actorId, p.operacionId ?? null)
      .first<Fila>(),
  );
  if (!f) throw new ErrorDatos('No encontramos esa alerta.', undefined, 404);
  const { lugar } = p;
  const nada = { ok: true as const, actualizada: false };
  const desdeElBoton = edadDe(f.creado_en) ?? 0;
  if (lugar.lat == null || lugar.lng == null || !esSuya(lugar)) return nada;
  if (f.cerrada || desdeElBoton > VENTANA_S) return nada;
  const habia = f.lat != null;
  const en = horaDeLectura(lugar.edadS);
  // Nunca hacia atrás: una sin hora no pisa a una con hora, ni una más vieja a una más nueva.
  if (habia && f.ubicacion_en && (!en || en <= f.ubicacion_en)) return nada;
  const r = await db
    .prepare(sql.guardar)
    .bind(lugar.lat, lugar.lng, en, p.id, f.ubicacion_en)
    .run();
  if (!r.meta.changes) return nada;
  // ¿La que salió en el primer aviso era de ese momento?
  const edadAntes = edadDe(f.ubicacion_en);
  const primeroBien = habia && edadAntes != null && edadAntes - desdeElBoton <= RECIENTE_S;
  const mejora = !habia || (!primeroBien && lugar.edadS != null && lugar.edadS <= RECIENTE_S);
  if (mejora && !Number(f.callada)) {
    const avisos = avisarNueva(c.env, db, {
      usuarioId: f.actor,
      zonaId: f.zona,
      rol: f.rol,
      nombre: f.nombre,
      telefono: f.telefono,
      lugar,
      referencia: f.referencia,
      panicoId: p.id,
      smsEquipoHecho: true,
      ubicacionNueva: true,
    });
    await enSegundoPlano(c, avisos);
  }
  return { ok: true, actualizada: true };
}

async function avisarNueva(env: Env, db: D1Database, p: Panico): Promise<void> {
  const donde = p.rol === 'repartidor' ? 'un reparto' : 'un viaje';
  await sacarAvisos(
    [
      correrSinMarca('equipo_sms', async () =>
        (await smsDePanicoPermitido(db, p.usuarioId))
          ? smsEquipo(env, 'sistema', textoPanico(p, donde), TIPO_SMS_PANICO, panicoCorto(p, donde))
          : null,
      ),
      avisarResponsableZona(env, db, p),
    ],
    () =>
      correrSinMarca('correo', () =>
        correoPanicoEquipo(env, {
          asunto: `EMERGENCIA, ubicación nueva de la misma alerta: ${p.nombre}`,
          texto: `Llegó una ubicación nueva de ${p.nombre} (teléfono ${p.telefono ?? 'sin teléfono'}).\n\nDónde: ${textoLugar(p.lugar ?? sinLugar(p.rol))}\n${p.referencia}\n\nEs la misma alerta, no otra.`,
        }),
      ),
  );
}

/** El correo de una emergencia a cada persona del equipo, cada uno por su cuenta. Cuántos salieron. */
export async function correoPanicoEquipo(
  env: Env,
  c: { asunto: string; texto: string },
): Promise<number | null> {
  const destinos = await correosEquipo(env, 'sistema');
  if (!destinos.length) return null;
  const salieron = await Promise.all(
    destinos.map((para) =>
      // C-CORREO-CUPO: una emergencia nunca espera al cupo.
      enviarCorreo(env, { de: 'avisos', para, ...c, prioridad: 'indispensable' }).then(
        (r) => r.ok,
        (e: unknown) => {
          console.error('pánico: correo al equipo', e);
          return false;
        },
      ),
    ),
  );
  return salieron.filter(Boolean).length;
}
