import { Hono, type Context } from 'hono';
import { alcanceEsTotal } from '@tumbite/compartido';
import type { Env } from '../env';
import { accesoDe } from '../accesoInterno';
import {
  AJUSTES_AGENTE_DE_FABRICA,
  esquemaAjustesAgente,
  guardarAjustesAgente,
  leerAjustesAgente,
  resumenAgente,
} from '../agenteOferta';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * C-AGENTE-OFERTA (17 dic 2026): Configuración → «Agente de oferta». Interruptor general, por país y por
 * ciudad, y los topes. Encendido en Venezuela. Cada cambio queda en la auditoría.
 */
export const agenteOfertaRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

type Ctx = Context<{ Bindings: Env; Variables: Variables }>;
function exigirAlcanceTotal(c: Ctx) {
  const a = accesoDe(c);
  if (a && !alcanceEsTotal(a.alcance))
    throw new ErrorDatos(
      'Esto es de toda la empresa: lo hace alguien con alcance total.',
      'permiso',
      403,
    );
}

agenteOfertaRutas.get('/admin/agente-oferta', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const [ajustes, resumen, zonas] = await Promise.all([
    leerAjustesAgente(db),
    resumenAgente(db),
    db
      .prepare(
        'SELECT id, nombre, pais FROM zonas WHERE activa = 1 ORDER BY pais, nombre LIMIT 300',
      )
      .all<{ id: string; nombre: string; pais: string }>(),
  ]);
  return c.json({ ajustes, fabrica: AJUSTES_AGENTE_DE_FABRICA, resumen, zonas: zonas.results });
});

agenteOfertaRutas.put('/admin/agente-oferta', async (c) => {
  const yo = exigir(c, 'admin');
  exigirAlcanceTotal(c);
  const db = base(c);
  const d = await leerCuerpo(c, esquemaAjustesAgente);
  const antes = await leerAjustesAgente(db);
  await guardarAjustesAgente(db, d);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      yo.id,
      'agente_oferta_ajustes',
      'config:agente_oferta',
      JSON.stringify(antes),
      JSON.stringify(d),
    )
    .run();
  return c.json({ ajustes: d });
});
