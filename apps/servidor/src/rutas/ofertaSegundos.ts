import { Hono } from 'hono';
import { z } from 'zod';
import {
  SEGUNDOS_OFERTA_DE_FABRICA,
  SEGUNDOS_OFERTA_MAX,
  SEGUNDOS_OFERTA_MIN,
  esquemaSegundosOferta,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';
import {
  CLAVE_OFERTA_AVISO_NORMAL,
  avisoNormalDeValor,
  olvidarOfertaAvisoNormal,
  valorAvisoNormal,
} from '../ofertaAvisoNormal';
import { CLAVE_SEGUNDOS_OFERTA, ajustesDeValor, olvidarSegundosOferta } from '../tiempoOferta';

/**
 * C-OFERTA-SEGUNDOS-PANEL (16 dic 2026, Richard por Gerencia) — todos los países. «Segundos para
 * aceptar un viaje» en Configuración: el general y los ajustes por servicio o por servicio y país,
 * de 15 a 60. Cada cambio deja su renglón en `auditoria_admin` (quién, cuándo, antes y después) y
 * vale en la siguiente oferta, sin publicar ni compilar.
 */
export const ofertaSegundosRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

const ACCION = 'oferta_segundos.cambiar';

ofertaSegundosRutas.get('/admin/oferta-segundos', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const [fila, ultimo, paises] = await db.batch([
    db
      .prepare('SELECT valor, actualizado_en FROM config WHERE clave = ?')
      .bind(CLAVE_SEGUNDOS_OFERTA),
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
    ...ajustesDeValor(f?.valor),
    min: SEGUNDOS_OFERTA_MIN,
    max: SEGUNDOS_OFERTA_MAX,
    deFabrica: SEGUNDOS_OFERTA_DE_FABRICA,
    actualizadoEn: f?.actualizado_en ?? null,
    actualizadoPor: f ? (quien?.nombre ?? null) : null,
    paises: ((paises?.results ?? []) as { pais: string }[]).map((p) => p.pais),
  });
});

ofertaSegundosRutas.put('/admin/oferta-segundos', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const nuevo = await leerCuerpo(c, esquemaSegundosOferta);
  const antes = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_SEGUNDOS_OFERTA)
    .first<{ valor: string }>();
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_SEGUNDOS_OFERTA, JSON.stringify(nuevo)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        ACCION,
        `config:${CLAVE_SEGUNDOS_OFERTA}`,
        JSON.stringify(ajustesDeValor(antes?.valor)),
        JSON.stringify(nuevo),
      ),
  ]);
  olvidarSegundosOferta(db);
  return c.json(nuevo);
});

// C-OFERTA-AVISO-NORMAL: la vuelta atrás de emergencia (ver ofertaAvisoNormal.ts). Sin pantalla.
const leerAvisoNormal = (db: D1Database) =>
  db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_OFERTA_AVISO_NORMAL)
    .first<{ valor: string }>()
    .then((f) => avisoNormalDeValor(f?.valor));

ofertaSegundosRutas.get('/admin/oferta-aviso-normal', async (c) => {
  exigir(c, 'admin');
  return c.json({ encendido: await leerAvisoNormal(base(c)) });
});

ofertaSegundosRutas.put('/admin/oferta-aviso-normal', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const { encendido } = await leerCuerpo(c, z.object({ encendido: z.boolean() }));
  const antes = await leerAvisoNormal(db);
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_OFERTA_AVISO_NORMAL, valorAvisoNormal(encendido)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        'oferta_aviso_normal.cambiar',
        `config:${CLAVE_OFERTA_AVISO_NORMAL}`,
        JSON.stringify({ encendido: antes }),
        JSON.stringify({ encendido }),
      ),
  ]);
  olvidarOfertaAvisoNormal(db);
  return c.json({ encendido });
});
