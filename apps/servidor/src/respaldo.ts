import { Hono } from 'hono';
import { z } from 'zod';
import {
  almacenDeCopias,
  CLAVE_COPIA_RELOJ,
  MARCA_COPIA,
  NO_SE_RESPALDAN,
  PRESUPUESTO_LLAMADA_COPIA,
  avanzarCopia,
  resumenCopia,
} from './copiaBase';
import { esHostDePruebasInternas } from './vistaPrevia';
import type { Env } from './env';
import { type Variables, base, exigir } from './sesion';
import { ErrorDatos, leerCuerpo } from './validar';

/**
 * Copia de seguridad diaria de la base: cada tabla se vuelca a JSON en el almacén del sitio
 * (`respaldos/AAAA-MM-DD/<tabla>.json`; una tabla grande, en partes `<tabla>.p2.json`, …) con la
 * marca `_copia.json`. Desde C-COPIA-A-SU-HORA la hace el reloj de cada minuto a las 08:00 UTC, por
 * partes (copiaBase.ts); GitHub la pide en cada vuelta de respaldo. Se guardan los últimos 30 días.
 */
export const respaldo = new Hono<{ Bindings: Env; Variables: Variables }>();

export { DIAS_QUE_SE_GUARDAN } from './copiaBase';

export let ultimoRespaldo: { cuando: string; tablas: number; filas: number } | null = null;
export let ultimoErrorRespaldo: { cuando: string; motivo: string } | null = null;

/** Lo anota la copia del reloj: un fallo se ve en la salud como el de una copia pedida por GitHub. */
export function anotarResultadoCopia(error: unknown | null) {
  ultimoErrorRespaldo = error ? { cuando: new Date().toISOString(), motivo: String(error) } : null;
}

async function igualesSeguro(a: string, b: string): Promise<boolean> {
  const h = async (x: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)));
  const [ha, hb] = await Promise.all([h(a), h(b)]);
  return ha.every((v, i) => v === hb.at(i));
}

respaldo.post('/respaldo', async (c) => {
  const secreto = c.env.RELOJ_SECRETO;
  const dado = c.req.header('x-reloj-secreto') ?? '';
  if (!secreto || dado.length !== secreto.length || !(await igualesSeguro(dado, secreto)))
    throw new ErrorDatos('No encontrado.', undefined, 404);
  const almacen = almacenDeCopias(c.env);
  if (!almacen) {
    ultimoErrorRespaldo = { cuando: new Date().toISOString(), motivo: 'Sin almacén (BUCKET).' };
    throw new ErrorDatos('El almacén no está disponible.', undefined, 503);
  }
  // C-COPIA-A-SU-HORA: con ?siHaceFalta=1 (el reloj de GitHub, en cada vuelta) sigue la copia que va
  // en curso o la hace si desde las 08:00 UTC no empezó ninguna completa. Sin él (a pedido, antes de
  // publicar): una copia nueva y entera, aunque hoy ya haya otra.
  const siHaceFalta = Boolean(c.req.query('siHaceFalta'));
  try {
    const r = await avanzarCopia(
      base(c),
      almacen,
      siHaceFalta ? 'si_hace_falta' : 'nueva',
      PRESUPUESTO_LLAMADA_COPIA,
    );
    if ('saltada' in r) return c.json({ ok: true, omitido: true });
    if ('ocupada' in r) {
      if (siHaceFalta) return c.json({ ok: true, omitido: true, enCurso: true });
      return c.json(
        {
          ok: false,
          enCurso: true,
          error: 'Ya hay una copia en curso. Pídela otra vez en un minuto.',
        },
        409,
      );
    }
    if ('avanza' in r) return c.json({ ok: true, enCurso: true, ...r.avanza });
    ultimoRespaldo = {
      cuando: r.terminada.terminada,
      tablas: r.terminada.tablas ?? 0,
      filas: r.terminada.filas ?? 0,
    };
    ultimoErrorRespaldo = null;
    return c.json({ ok: true, ...ultimoRespaldo });
  } catch (e) {
    ultimoErrorRespaldo = { cuando: new Date().toISOString(), motivo: String(e) };
    console.error('respaldo:', e);
    throw new ErrorDatos('No se pudo hacer la copia de seguridad.', undefined, 503);
  }
});

/** Una copia completa ahora mismo, en una sola llamada (la usan las pruebas de restaurar). */
export async function respaldarBase(db: D1Database, almacen: R2Bucket) {
  const r = await avanzarCopia(db, almacen, 'nueva', PRESUPUESTO_LLAMADA_COPIA);
  if (!('terminada' in r)) throw new Error(`respaldo: la copia no terminó (${JSON.stringify(r)})`);
  return { tablas: r.terminada.tablas ?? 0, filas: r.terminada.filas ?? 0 };
}

// ---------------------------------------------------------------- el interruptor (Configuración)

respaldo.get('/admin/copia-base', async (c) => {
  exigir(c, 'admin');
  return c.json(await resumenCopia(base(c), almacenDeCopias(c.env)));
});

respaldo.put('/admin/copia-base', async (c) => {
  const admin = exigir(c, 'admin');
  const { porReloj } = await leerCuerpo(c, z.object({ porReloj: z.boolean() }));
  const db = base(c);
  const antes = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_COPIA_RELOJ)
    .first<{ valor: string }>();
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_COPIA_RELOJ, porReloj ? '1' : '0'),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        'copia_base.cambiar',
        `config:${CLAVE_COPIA_RELOJ}`,
        JSON.stringify({ porReloj: antes?.valor !== '0' }),
        JSON.stringify({ porReloj }),
      ),
  ]);
  return c.json(await resumenCopia(db, almacenDeCopias(c.env)));
});

// ---------------------------------------------------------------- restaurar (solo pruebas)

const HOSTS_PRUEBAS = new Set([
  'staging.tumbite.com',
  'tumbite-pruebas.sitios.dev',
  'localhost',
  '127.0.0.1',
]);

/** `tabla.json` es la parte 1; `tabla.p2.json`, la 2; la marca `_copia.json` no es una tabla. */
const ARCHIVO_TABLA = /^([a-z][a-z_]*)\.json$/;
const ARCHIVO_PARTE = /^([a-z][a-z_]*)\.p([0-9]+)\.json$/;
function tablaYParte(archivo: string): { tabla: string; parte: number } | null {
  const entera = ARCHIVO_TABLA.exec(archivo);
  if (entera?.[1]) return { tabla: entera[1], parte: 1 };
  const parte = ARCHIVO_PARTE.exec(archivo);
  return parte?.[1] ? { tabla: parte[1], parte: Number(parte[2]) } : null;
}

/**
 * Restaurar un respaldo (punto 28): vuelve a dejar cada tabla como estaba ese día. SOLO en el sitio
 * de pruebas (doble cerrojo: host de pruebas + secreto del reloj): es la prueba de que los respaldos
 * sirven. En producción nunca; si hiciera falta, se hace a mano con la copia y el equipo delante.
 * Una tabla grande viene en partes: se juntan en orden (C-COPIA-A-SU-HORA).
 */
export async function restaurarDesdeRespaldo(db: D1Database, almacen: R2Bucket, dia: string) {
  // Una copia a medias (en curso o cortada) nunca se restaura: dejaría la base mezclada.
  const marca = await almacen.get(`respaldos/${dia}/${MARCA_COPIA}`);
  if (marca) {
    const m = JSON.parse(await new Response(marca.body).text()) as { estado?: string };
    if (m.estado !== 'completa') throw new ErrorDatos('Esa copia no está completa.', 'dia', 409);
  }
  const partesPorTabla = new Map<string, { parte: number; clave: string }[]>();
  let cursor: string | undefined;
  do {
    const lista = await almacen.list({ prefix: `respaldos/${dia}/`, cursor });
    for (const o of lista.objects) {
      const archivo = o.key.split('/')[2] ?? '';
      if (archivo === MARCA_COPIA) continue;
      const tp = tablaYParte(archivo);
      if (!tp || NO_SE_RESPALDAN.has(tp.tabla)) continue;
      const delaTabla = partesPorTabla.get(tp.tabla) ?? [];
      delaTabla.push({ parte: tp.parte, clave: o.key });
      partesPorTabla.set(tp.tabla, delaTabla);
    }
    cursor = lista.truncated ? lista.cursor : undefined;
  } while (cursor);

  const borrados: D1PreparedStatement[] = [];
  const insertados: D1PreparedStatement[] = [];
  let tablas = 0;
  let filas = 0;
  for (const [tabla, partes] of partesPorTabla) {
    const datos: Record<string, unknown>[] = [];
    for (const p of partes.sort((a, b) => a.parte - b.parte)) {
      const obj = await almacen.get(p.clave);
      // Nunca a medias: una parte que falta frena la restauración entera.
      if (!obj) throw new Error(`respaldo: falta ${p.clave}`);
      // `body` es un stream tanto en R2 real como en el almacén de pruebas.
      datos.push(...(JSON.parse(await new Response(obj.body).text()) as Record<string, unknown>[]));
    }
    const existe = await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
      .bind(tabla)
      .first();
    if (!existe) continue;
    borrados.push(db.prepare(`DELETE FROM "${tabla}"`));
    if (datos.length) {
      const columnas = Object.keys(datos[0]!).filter((k) => /^[a-z_0-9]+$/.test(k));
      const sql = `INSERT INTO "${tabla}" (${columnas.map((k) => `"${k}"`).join(',')}) VALUES (${columnas.map(() => '?').join(',')})`;
      // Un Map por fila (no uno por columna): con volumen real, armarlo por columna multiplicaba el
      // trabajo por el número de columnas.
      for (const f of datos) {
        const valores = new Map(Object.entries(f));
        insertados.push(db.prepare(sql).bind(...columnas.map((k) => valores.get(k) ?? null)));
      }
    }
    tablas++;
    filas += datos.length;
  }
  if (!tablas) return { tablas, filas };
  // Los disparadores de negocio (transiciones de pedidos, servicios) no aplican a una copia fiel:
  // se quitan durante la carga y se vuelven a crear con su mismo SQL al terminar.
  const { results: disparadores } = await db
    .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND sql IS NOT NULL")
    .all<{ name: string; sql: string }>();
  // Las llaves foráneas se revisan al final: primero se vacían todas las tablas y después se
  // vuelven a llenar, en una sola transacción (D1 difiere las comprobaciones; en local se apagan).
  await db
    .prepare('PRAGMA foreign_keys = OFF')
    .run()
    .catch(() => undefined);
  try {
    await db.batch([
      db.prepare('PRAGMA defer_foreign_keys = ON'),
      ...disparadores.map((d) => db.prepare(`DROP TRIGGER IF EXISTS "${d.name}"`)),
      ...borrados,
      ...insertados,
      ...disparadores.map((d) => db.prepare(d.sql)),
    ]);
  } finally {
    await db
      .prepare('PRAGMA foreign_keys = ON')
      .run()
      .catch(() => undefined);
  }
  return { tablas, filas };
}

respaldo.post('/respaldo/restaurar', async (c) => {
  const host = new URL(c.req.url).hostname;
  if (!esHostDePruebasInternas(HOSTS_PRUEBAS, host))
    return c.json({ error: 'Solo en el sitio de pruebas.' }, 403);
  const secreto = c.env.RELOJ_SECRETO;
  if (!secreto || c.req.header('x-reloj-secreto') !== secreto)
    return c.json({ error: 'no autorizado' }, 401);
  const almacen = almacenDeCopias(c.env);
  if (!almacen) return c.json({ error: 'Sin almacén (BUCKET).' }, 503);
  const dia = String(c.req.query('dia') ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return c.json({ error: 'Falta el día (AAAA-MM-DD).' }, 400);
  const r = await restaurarDesdeRespaldo(base(c), almacen, dia);
  return c.json({ ok: true, ...r });
});
