import { Hono } from 'hono';
import { z } from 'zod';
import {
  almacenDeCopias,
  anotarErrorCopia,
  esCarpetaDeCopia,
  CLAVE_COPIA_RELOJ,
  PRESUPUESTO_LLAMADA_COPIA,
  avanzarCopia,
  resumenCopia,
} from './copiaBase';
import { esHostDePruebasInternas } from './vistaPrevia';
import { avanzarVuelta } from './vueltaCopia';
import type { Env } from './env';
import { type Variables, base, exigir } from './sesion';
import { ErrorDatos, leerCuerpo } from './validar';

/**
 * Copia de seguridad diaria de la base: cada tabla se vuelca a JSON en el almacén del sitio
 * (`respaldos/AAAA-MM-DD/<tabla>.json`; una tabla grande, en partes `<tabla>.p2.json`, …) con la
 * marca `_copia.json`. Una copia a pedido en un día que ya tiene la suya va a
 * `respaldos/AAAA-MM-DD-HHMMSS/`: nunca se borra una copia buena antes de tener otra. Desde C-COPIA-A-SU-HORA la hace el reloj de cada minuto a las 08:00 UTC, por
 * partes (copiaBase.ts); GitHub la pide en cada vuelta de respaldo. Se guardan los últimos 30 días.
 */
export const respaldo = new Hono<{ Bindings: Env; Variables: Variables }>();

export { DIAS_QUE_SE_GUARDAN } from './copiaBase';
export { restaurarDesdeRespaldo } from './vueltaCopia';

export let ultimoRespaldo: { cuando: string; tablas: number; filas: number } | null = null;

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
  // Sin almacén la salud ya lo muestra («pendiente»): no hay copia que anotar.
  if (!almacen) throw new ErrorDatos('El almacén no está disponible.', undefined, 503);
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
    if ('saltada' in r) {
      // C-VUELTA-POR-PARTES: mientras se restaura la base no se copia. A pedido, se dice claro.
      if (r.saltada === 'restaurando' && !siHaceFalta)
        return c.json(
          {
            ok: false,
            restaurando: true,
            error: 'Se está restaurando la base. Pide la copia cuando termine.',
          },
          409,
        );
      return c.json({ ok: true, omitido: true });
    }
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
    // La carpeta de la copia: el día, o el día y la hora si hoy ya había una (para restaurarla).
    return c.json({ ok: true, dia: r.terminada.dia, ...ultimoRespaldo });
  } catch (e) {
    console.error('respaldo:', e);
    // En la base, para que la salud lo vea igual desde cualquier instancia (lo borra el paso bueno).
    await anotarErrorCopia(base(c), e).catch((x: unknown) =>
      console.error('respaldo: no se pudo anotar el fallo', x),
    );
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
  // La carpeta de la copia: el día, o el día y la hora (una copia a pedido en un día que ya tenía).
  if (!esCarpetaDeCopia(dia))
    return c.json({ error: 'Falta la copia (AAAA-MM-DD o AAAA-MM-DD-HHMMSS).' }, 400);
  // C-VUELTA-POR-PARTES: un paso por llamada; quien la pide repite mientras diga «enCurso».
  const r = await avanzarVuelta(base(c), almacen, dia, {
    desdeCero: c.req.query('desdeCero') === '1',
  });
  return c.json({ ok: true, ...r });
});
