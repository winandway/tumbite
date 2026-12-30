import { type Context, Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { limiteIntentos, redDeLaPeticion } from '../seguridad';
import { leerCuerpo } from '../validar';
import {
  CLAVE_CERCA,
  ajustesCercaDeValor,
  cercaAntesDePedir,
  esquemaAjustesCerca,
  olvidarAjustesCerca,
} from '../cercaAntesDePedir';
import { zonaParaCuenta } from './zonas';

/**
 * C-CERCA-ANTES-DE-PEDIR (30 dic 2026) — todos los países. `GET /datos/viajes/cerca?lat&lng`: las motos
 * y los carros libres cerca de un punto. Sin sesión, solo cuántos y en cuántos minutos; los puntos del
 * mapa, solo con sesión. `cotizaciones`: las que la app tiene en pantalla (la comisión de ese viaje).
 * Solo lee. Sin punto, sin cobertura o apagado responde `{ activo: false }` y la app queda como siempre:
 * nunca un error que estorbe a quien va a pedir.
 */
export const cercaRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

const esquemaPunto = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

/**
 * El tope por minuto es de la CUENTA (no de la sesión: entrar otra vez no da otro tanto). Sin sesión, de
 * la red, más holgado: muchos celulares de Venezuela comparten la dirección de su operador.
 */
type Quien = Context<{ Variables: Variables }>;
const porCuenta = limiteIntentos(30, 60_000, (c) => `cuenta-${(c as Quien).get('usuario')?.id}`);
const porRedSinSesion = limiteIntentos(120, 60_000, (c) => `sin-sesion-${redDeLaPeticion(c)}`);
cercaRutas.use('/viajes/cerca', (c, next) =>
  (c.get('usuario') ? porCuenta : porRedSinSesion)(c, next),
);

const ID_COTIZACION = /^[\w-]{8,64}$/;

cercaRutas.get('/viajes/cerca', async (c) => {
  c.header('cache-control', 'no-store');
  const { lat, lng } = c.req.query();
  const q = lat && lng ? esquemaPunto.safeParse({ lat, lng }) : null;
  if (!q?.success) return c.json({ activo: false });
  const db = base(c);
  const usuarioId = c.get('usuario')?.id ?? null;
  const zona = await zonaParaCuenta(db, usuarioId, q.data.lat, q.data.lng);
  if (!zona) return c.json({ activo: false });
  const cotizaciones = (c.req.query('cotizaciones') ?? '')
    .split(',')
    .filter((x) => ID_COTIZACION.test(x))
    .slice(0, 2);
  return c.json(await cercaAntesDePedir(db, { zona, ...q.data, usuarioId, cotizaciones }));
});

// ---------------------------------------------------------------- interruptor (equipo)

const ACCION = 'cerca_antes_de_pedir.cambiar';

cercaRutas.get('/admin/cerca-antes-de-pedir', async (c) => {
  exigir(c, 'admin');
  const [fila, zonas] = await base(c).batch([
    base(c).prepare('SELECT valor FROM config WHERE clave = ?').bind(CLAVE_CERCA),
    base(c).prepare('SELECT id, nombre, pais FROM zonas WHERE activa = 1 ORDER BY pais, nombre'),
  ]);
  return c.json({
    ...ajustesCercaDeValor((fila?.results?.[0] as { valor: string } | undefined)?.valor),
    zonas: zonas?.results ?? [],
  });
});

cercaRutas.put('/admin/cerca-antes-de-pedir', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const nuevo = await leerCuerpo(c, esquemaAjustesCerca);
  const antes = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CERCA)
    .first<{ valor: string }>();
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_CERCA, JSON.stringify(nuevo)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        ACCION,
        `config:${CLAVE_CERCA}`,
        JSON.stringify(ajustesCercaDeValor(antes?.valor)),
        JSON.stringify(nuevo),
      ),
  ]);
  olvidarAjustesCerca(db);
  return c.json(nuevo);
});
