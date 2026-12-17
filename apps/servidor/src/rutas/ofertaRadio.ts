import { Hono } from 'hono';
import {
  RADIO_OFERTA_DE_FABRICA,
  RADIO_OFERTA_TECHO_MAX_KM,
  esquemaRadioOferta,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';
import { CLAVE_RADIO_OFERTA, olvidarRadioOferta, radioDeValor } from '../radioOferta';

/**
 * C-RADIO-OFERTA-PRECIO (17 dic 2026, Richard por Gerencia) — todos los países. «Distancia máxima
 * hasta la recogida» en Configuración: los cuatro números de la regla del radio de la oferta por
 * servicio, o por servicio y país. Cada cambio deja su renglón en `auditoria_admin` (quién, cuándo,
 * antes y después) y vale en la siguiente oferta, sin publicar ni compilar.
 */
export const ofertaRadioRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

const ACCION = 'oferta_radio.cambiar';

ofertaRadioRutas.get('/admin/oferta-radio', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const [fila, ultimo, paises] = await db.batch([
    db.prepare('SELECT valor, actualizado_en FROM config WHERE clave = ?').bind(CLAVE_RADIO_OFERTA),
    db
      .prepare(
        `SELECT u.nombre FROM auditoria_admin a LEFT JOIN usuarios u ON u.id = a.actor_id
          WHERE a.accion = ? ORDER BY a.id DESC LIMIT 1`,
      )
      .bind(ACCION),
    db.prepare('SELECT DISTINCT pais FROM zonas ORDER BY pais'),
  ]);
  const f = fila?.results?.[0] as { valor: string; actualizado_en: string } | undefined;
  const quien = ultimo?.results?.[0] as { nombre: string | null } | undefined;
  return c.json({
    ...radioDeValor(f?.valor),
    deFabrica: RADIO_OFERTA_DE_FABRICA,
    techoMaximo: RADIO_OFERTA_TECHO_MAX_KM,
    actualizadoEn: f?.actualizado_en ?? null,
    actualizadoPor: f ? (quien?.nombre ?? null) : null,
    paises: ((paises?.results ?? []) as { pais: string }[]).map((p) => p.pais),
  });
});

ofertaRadioRutas.put('/admin/oferta-radio', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const nuevo = await leerCuerpo(c, esquemaRadioOferta);
  const antes = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_RADIO_OFERTA)
    .first<{ valor: string }>();
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_RADIO_OFERTA, JSON.stringify(nuevo)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        ACCION,
        `config:${CLAVE_RADIO_OFERTA}`,
        JSON.stringify(radioDeValor(antes?.valor)),
        JSON.stringify(nuevo),
      ),
  ]);
  olvidarRadioOferta(db);
  return c.json(nuevo);
});
