import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import {
  AVISO_DESDE,
  CLAVE_TOPES_MEDIDOR,
  TOPE_MAXIMO,
  type TopesMedidor,
  leerMedidor,
  leerTopes,
} from '../medidorBases';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';

/**
 * C-MEDIDOR-BASES (fase cero F0-4): lo que ve el equipo en el Resumen («Capacidad de las bases») y
 * los topes que cambia en Configuración («Topes del medidor»). Mirar mide en vivo y no escribe.
 */
export const medidorRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

medidorRutas.get('/admin/medidor', async (c) => {
  exigir(c, 'admin');
  return c.json(await leerMedidor(c.env, base(c)));
});

async function topesGuardados(db: D1Database) {
  const f = await db
    .prepare('SELECT valor, actualizado_en FROM config WHERE clave = ?')
    .bind(CLAVE_TOPES_MEDIDOR)
    .first<{ valor: string; actualizado_en: string | null }>();
  return { topes: leerTopes(f?.valor), actualizadoEn: f?.actualizado_en ?? null };
}

medidorRutas.get('/admin/medidor/topes', async (c) => {
  exigir(c, 'admin');
  return c.json({ ...(await topesGuardados(base(c))), avisoDesde: AVISO_DESDE });
});

/** Un tope: un número mayor que cero, o null para contar sin avisar. */
const entero = (maximo: number) => z.number().int().positive().max(maximo).nullable();
const CUERPO_TOPES = z.object({
  conductores: entero(TOPE_MAXIMO.conductores),
  viajesHora: entero(TOPE_MAXIMO.viajesHora),
  cuentas: entero(TOPE_MAXIMO.cuentas),
  // En GB, con un decimal: desde 0,1 GB.
  tamanoGb: z.number().min(0.1).max(TOPE_MAXIMO.tamanoGb).nullable(),
});

medidorRutas.put('/admin/medidor/topes', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const leidos = await leerCuerpo(c, CUERPO_TOPES);
  const nuevos: TopesMedidor = {
    ...leidos,
    tamanoGb: leidos.tamanoGb === null ? null : Math.round(leidos.tamanoGb * 10) / 10,
  };
  const { topes: antes } = await topesGuardados(db);
  // El cambio y su huella en la auditoría del equipo, juntos o ninguno.
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_TOPES_MEDIDOR, JSON.stringify(nuevos)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        'medidor.topes',
        `config:${CLAVE_TOPES_MEDIDOR}`,
        JSON.stringify(antes),
        JSON.stringify(nuevos),
      ),
  ]);
  return c.json({ ...(await topesGuardados(db)), avisoDesde: AVISO_DESDE });
});
