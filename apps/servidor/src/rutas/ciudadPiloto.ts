import { Hono } from 'hono';
import { z } from 'zod';
import { accesoDe, dentroDelAlcance } from '../accesoInterno';
import type { Env } from '../env';
import { politicaDesdeConfig } from '../plazoPapeles';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * C-CIUDAD-PILOTO (29 nov 2026, prueba piloto de Richard) — todos los países, por ciudad.
 *
 * «Modo piloto» de una ciudad: mientras está encendido, el conductor dentro de su plazo de papeles se
 * aprueba con la cédula, la cara y la moto con su placa; el título y la póliza quedan para el plazo.
 * Lo hacen cumplir, con la MISMA condición, el disparador `vehiculos_aprobar_exige_documentos`,
 * `papelesParaAprobar` (servidor) y `tituloOpcionalEn` (el alta del equipo). Al vencer el plazo rige
 * lo de siempre (C-PLAZO-PAPELES pide los papeles y la vista deja de ofrecerle viajes).
 *
 * Solo tiene efecto en un país con plazo de papeles (`tituloOpcional`); en uno sin plazo la ciudad
 * puede quedar marcada, pero no cambia nada y el panel lo dice.
 *
 * Qué NO tocar: el motivo obligatorio y la línea de auditoría (quién lo encendió, cuándo y por qué).
 */
export const ciudadPiloto = new Hono<{ Bindings: Env; Variables: Variables }>();

type FilaPiloto = {
  zona_id: string;
  nombre: string;
  pais: string;
  desde: string;
  motivo: string;
  por_nombre: string | null;
  cfg: string | null;
};

/** Las ciudades en modo piloto (pocas filas: una por ciudad). */
export async function ciudadesEnPiloto(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT cp.zona_id, z.nombre, z.pais, cp.desde, cp.motivo, u.nombre AS por_nombre,
              (SELECT valor FROM config WHERE clave = 'pais:' || z.pais) AS cfg
         FROM ciudades_piloto cp
         JOIN zonas z ON z.id = cp.zona_id
         LEFT JOIN usuarios u ON u.id = cp.por
        ORDER BY z.pais, z.nombre LIMIT 500`,
    )
    .all<FilaPiloto>();
  return results.map((f) => ({
    zonaId: f.zona_id,
    nombre: f.nombre,
    pais: f.pais,
    desde: f.desde,
    motivo: f.motivo,
    por: f.por_nombre ?? '',
    /** Su país tiene plazo de papeles: el título y la póliza quedan para el plazo. */
    tituloOpcional: politicaDesdeConfig(f.pais.toUpperCase(), f.cfg).dias > 0,
  }));
}

ciudadPiloto.get('/admin/ciudades/piloto', async (c) => {
  exigir(c, 'admin');
  return c.json({ ciudades: await ciudadesEnPiloto(base(c)) });
});

ciudadPiloto.put('/admin/viajes/ciudades/:id/piloto', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({
      activo: z.boolean(),
      motivo: z
        .string()
        .trim()
        .min(3, { error: 'Escribe el motivo (por ejemplo: prueba piloto con el equipo).' })
        .max(200),
    }),
  );
  const zona = await db
    .prepare('SELECT id, pais, nombre FROM zonas WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ id: string; pais: string; nombre: string }>();
  if (!zona || !dentroDelAlcance(accesoDe(c), { zona: zona.id, pais: zona.pais, servicio: null }))
    throw new ErrorDatos('No encontramos esa ciudad.', undefined, 404);
  const antes = await db
    .prepare('SELECT desde, motivo, por FROM ciudades_piloto WHERE zona_id = ?')
    .bind(zona.id)
    .first<{ desde: string; motivo: string; por: string }>();
  await db.batch([
    d.activo
      ? db
          .prepare(
            `INSERT INTO ciudades_piloto (zona_id, motivo, por) VALUES (?, ?, ?)
             ON CONFLICT(zona_id) DO UPDATE SET motivo = excluded.motivo, por = excluded.por`,
          )
          .bind(zona.id, d.motivo, admin.id)
      : db.prepare('DELETE FROM ciudades_piloto WHERE zona_id = ?').bind(zona.id),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        d.activo ? 'ciudad.piloto_encender' : 'ciudad.piloto_apagar',
        `zona:${zona.id}`,
        JSON.stringify(antes ?? null),
        JSON.stringify({ activo: d.activo, motivo: d.motivo }),
      ),
  ]);
  const fila = (await ciudadesEnPiloto(db)).find((f) => f.zonaId === zona.id) ?? null;
  return c.json({ zonaId: zona.id, activo: d.activo, piloto: fila });
});
