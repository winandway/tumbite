import { type Context, Hono, type Next } from 'hono';
import { z } from 'zod';
import { esHostDePruebasInternas } from '../vistaPrevia';
import { CIUDAD_PRUEBAS_EL_VIGIA, VERSION_TERMINOS } from '@tumbite/compartido';
import { hashClave, nuevoToken, sha256 } from '../cripto';
import type { Env } from '../env';
import type { ComisionCongelada } from '../internacional/pagoComida';
import { type Variables, base } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * Comida · Venezuela — C-COMIDA-VE-PUNTA-A-PUNTA (13 nov 2026). El guion
 * scripts/staging/probar-comida-venezuela.mjs hace el pedido de comida en El Vigía por la API, como
 * las apps y el panel. Estas rutas solo existen en el sitio de pruebas o en local, con el secreto
 * del reloj, y hacen solo lo que una persona no hace con la app: pases de sesión de 30 minutos para
 * cuentas FIJAS que se reutilizan en cada vuelta (cliente, restaurante, repartidor con saldo,
 * repartidor sin saldo y equipo). El saldo, los pedidos y el libro no se borran nunca: borrar dinero
 * a mano descuadra la conciliación.
 */
export const COMIDA_VE = {
  cliente: 'zz-cmve-c',
  restaurante: 'zz-cmve-r',
  repartidor: 'zz-cmve-k',
  sinSaldo: 'zz-cmve-s',
  equipo: 'zz-cmve-a',
} as const;

/**
 * C-CUPON-COMIDA-GERENTE (26 dic 2026) — todos los países. Las cuentas fijas del guion
 * scripts/staging/probar-cupon-gerente.mjs: el recorrido entero del cupón que genera un Gerente. Son
 * otras que las de Comida para que un guion no le estorbe al otro.
 */
export const CUPON_GERENTE = {
  cliente: 'zz-cupg-c',
  comercio: 'zz-cupg-r',
  otroComercio: 'zz-cupg-o',
  repartidor: 'zz-cupg-k',
  equipo: 'zz-cupg-a',
  /** Su panel (tabla `agentes`): entra con su correo, su contraseña y el código, como en la pantalla. */
  gerente: 'zz-cupg-g',
} as const;

const HOSTS_PRUEBAS = new Set([
  'staging.tumbite.com',
  'tumbite-pruebas.sitios.dev',
  'localhost',
  '127.0.0.1',
]);

async function iguales(a: string, b: string): Promise<boolean> {
  const h = async (x: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)));
  const [ha, hb] = await Promise.all([h(a), h(b)]);
  return a.length === b.length && ha.every((v, i) => v === hb.at(i));
}

export const pruebasComidaVe = new Hono<{ Bindings: Env; Variables: Variables }>();

type C = Context<{ Bindings: Env; Variables: Variables }>;

/** Solo en el sitio de pruebas, una vista previa o en local, y con el secreto del reloj. */
async function soloPruebas(c: C, next: Next) {
  const secreto = c.env.RELOJ_SECRETO;
  if (
    !esHostDePruebasInternas(HOSTS_PRUEBAS, new URL(c.req.url).hostname) ||
    !secreto ||
    !(await iguales(c.req.header('x-reloj-secreto') ?? '', secreto))
  )
    throw new ErrorDatos('No encontrado.', undefined, 404);
  await next();
}
pruebasComidaVe.use('/interno/pruebas/comida-ve/*', soloPruebas);
pruebasComidaVe.use('/interno/pruebas/cupon-gerente/*', soloPruebas);

/** Una cuenta fija (se reutiliza en cada vuelta; solo cambia su contraseña). */
const usuarioFijo = (db: D1Database, hash: string, id: string, rol: string, nombre: string) =>
  db
    .prepare(
      `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, correo_confirmado_en)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET clave_hash = excluded.clave_hash`,
    )
    .bind(id, `${id}@prueba.invalid`, nombre, rol, hash);

/** Pases de sesión de 30 minutos, uno por cuenta y en su orden; los anteriores se borran. */
async function pasesDe(db: D1Database, ids: string[]) {
  const tokens = ids.map(() => nuevoToken());
  const huellas = await Promise.all(tokens.map((t) => sha256(t)));
  return {
    tokens,
    sentencias: [
      cerrarSesiones(db, ids),
      ...ids.map((id, i) =>
        db
          .prepare(
            "INSERT INTO sesiones (id, usuario_id, expira_en) VALUES (?, ?, datetime('now', '+30 minutes'))",
          )
          .bind(huellas.at(i) ?? '', id),
      ),
    ],
  };
}

const cerrarSesiones = (db: D1Database, ids: string[]) =>
  db
    .prepare(`DELETE FROM sesiones WHERE usuario_id IN (${ids.map(() => '?').join(', ')})`)
    .bind(...ids);

/** Lo que un repartidor necesita para conectarse y un guion no puede hacer con la cámara. */
const repartidorListo = (db: D1Database, id: string) => [
  db
    .prepare(
      `INSERT INTO repartidores (usuario_id, conectado, zona_id) VALUES (?, 0, ?)
       ON CONFLICT(usuario_id) DO NOTHING`,
    )
    .bind(id, CIUDAD_PRUEBAS_EL_VIGIA.id),
  // Lo que la app pide con la cámara y no tiene sentido en un guion: la foto de control del día.
  db
    .prepare(
      "UPDATE selfies_control SET tomada_en = datetime('now'), resultado = 'ok' WHERE usuario_id = ? AND tomada_en IS NULL",
    )
    .bind(id),
  db
    .prepare(
      "INSERT OR REPLACE INTO selfies_control (id, usuario_id, tomada_en, resultado) VALUES (?, ?, datetime('now'), 'ok')",
    )
    .bind(`zz-cmve-sc-${id}`, id),
  // C-VISTA-PREVIA-RAMA (26 nov 2026): en una base nueva el conductor nace dentro del plazo de papeles
  // y su país pide la foto de la cara para conectarse. En el sitio compartido la cuenta ya la tenía de
  // vueltas viejas; aquí se le deja una (sin tocar la que ya tenga).
  db
    .prepare(
      "INSERT INTO kyc (usuario_id, selfie) VALUES (?, 'kyc/guion-cara.jpg') ON CONFLICT(usuario_id) DO UPDATE SET selfie = COALESCE(kyc.selfie, excluded.selfie)",
    )
    .bind(id),
];

/**
 * C-COMIDA-VE-SIN-REGALO (30 nov 2026): en una base nueva, El Vigía nace al abrir Comida y nacería con
 * el regalo de arranque encendido (C-CIUDAD-NACE-CON-REGALOS), y el conductor «sin saldo» recibiría
 * 5 $ al conectarse. Se deja su regla creada y APAGADA (la fábrica no pisa una que ya existe).
 * Si otra vuelta (el guion de Moto, que abre la ciudad antes) ya la dejó encendida, se apaga: esta
 * herramienta solo existe en los sitios de pruebas.
 */
const sinRegalo = (db: D1Database, equipo: string) =>
  db
    .prepare(
      `INSERT INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, actualizado_por)
       VALUES (?, 500, 500, 0, ?)
       ON CONFLICT(zona_id) DO UPDATE SET activo = 0, actualizado_por = excluded.actualizado_por`,
    )
    .bind(CIUDAD_PRUEBAS_EL_VIGIA.id, equipo);

pruebasComidaVe.post('/interno/pruebas/comida-ve/armar', async (c) => {
  const db = base(c);
  const { cliente, restaurante, repartidor, sinSaldo, equipo } = COMIDA_VE;
  const clave = `Cv-${nuevoToken().slice(0, 16)}-9`;
  const hash = await hashClave(clave);
  const { tokens, sentencias } = await pasesDe(db, [
    cliente,
    restaurante,
    repartidor,
    sinSaldo,
    equipo,
  ]);
  await db.batch([
    usuarioFijo(db, hash, equipo, 'admin', 'Soporte de pruebas'),
    usuarioFijo(db, hash, cliente, 'cliente', 'Cliente de prueba'),
    usuarioFijo(db, hash, restaurante, 'restaurante', 'Restaurante de prueba'),
    usuarioFijo(db, hash, repartidor, 'repartidor', 'Repartidor de prueba'),
    usuarioFijo(db, hash, sinSaldo, 'repartidor', 'Repartidor sin saldo de prueba'),
    ...sentencias,
  ]);
  // Las fichas de repartidor van después de crear las cuentas (llave foránea).
  await db.batch([
    ...repartidorListo(db, repartidor),
    ...repartidorListo(db, sinSaldo),
    sinRegalo(db, equipo),
  ]);
  return c.json({
    ids: COMIDA_VE,
    clave,
    versionTerminos: VERSION_TERMINOS,
    tokens: {
      cliente: tokens.at(0),
      restaurante: tokens.at(1),
      repartidor: tokens.at(2),
      sinSaldo: tokens.at(3),
      equipo: tokens.at(4),
    },
  });
});

/** Al terminar: nadie conectado ni con sesión (los pedidos, el saldo y el libro se quedan). */
pruebasComidaVe.post('/interno/pruebas/comida-ve/limpiar', async (c) => {
  const db = base(c);
  const { cliente, restaurante, repartidor, sinSaldo, equipo } = COMIDA_VE;
  await db.batch([
    db
      .prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id IN (?, ?)')
      .bind(repartidor, sinSaldo),
    cerrarSesiones(db, [cliente, restaurante, repartidor, sinSaldo, equipo]),
  ]);
  return c.json({ ok: true });
});

// ─────────────── El cupón de comida del Gerente, de punta a punta (C-CUPON-COMIDA-GERENTE) ───────────────

/**
 * Las cuentas fijas del guion probar-cupon-gerente.mjs. El Gerente es una fila de `agentes` en El Vigía
 * SIN cargo en `gerentes_zona`: así no le quita el puesto al Gerente que el sitio de pruebas ya tenga
 * nombrado ahí. No se le da ninguna sesión ni ningún permiso: el guion entra como en la pantalla (correo,
 * contraseña y código) y el equipo le enciende el permiso por su ruta.
 */
pruebasComidaVe.post('/interno/pruebas/cupon-gerente/armar', async (c) => {
  const db = base(c);
  const { cliente, comercio, otroComercio, repartidor, equipo, gerente } = CUPON_GERENTE;
  const clave = `Cg-${nuevoToken().slice(0, 16)}-9`;
  const hash = await hashClave(clave);
  const correo = `${gerente}@prueba.invalid`;
  const { tokens, sentencias } = await pasesDe(db, [
    cliente,
    comercio,
    otroComercio,
    repartidor,
    equipo,
  ]);
  await db.batch([
    usuarioFijo(db, hash, equipo, 'admin', 'Soporte de pruebas'),
    usuarioFijo(db, hash, cliente, 'cliente', 'Cliente de ejemplo'),
    usuarioFijo(db, hash, comercio, 'restaurante', 'Comercio de ejemplo'),
    usuarioFijo(db, hash, otroComercio, 'restaurante', 'Otro comercio de ejemplo'),
    usuarioFijo(db, hash, repartidor, 'repartidor', 'Repartidor de ejemplo'),
    ...sentencias,
    db
      .prepare(
        `INSERT INTO agentes (id, nombre, correo, zona_id, clave_hash, estado, creado_por)
         VALUES (?, 'Gerente de ejemplo', ?, ?, ?, 'activo', ?)
         ON CONFLICT(id) DO UPDATE SET clave_hash = excluded.clave_hash, estado = 'activo',
           zona_id = excluded.zona_id, pin_hash = NULL, pin_fallidos = 0`,
      )
      .bind(gerente, correo, CIUDAD_PRUEBAS_EL_VIGIA.id, hash, equipo),
    db.prepare('DELETE FROM agentes_sesiones WHERE agente_id = ?').bind(gerente),
    // El sitio de pruebas corre muchas vueltas en un día con el mismo Gerente: los lotes de vueltas
    // anteriores cuentan como de ayer, para que el tope de cupones por día no frene el guion.
    db
      .prepare(
        "UPDATE lotes_cupon_comida SET creado_en = datetime(creado_en, '-1 day') WHERE agente_id = ? AND creado_en >= datetime('now', 'start of day')",
      )
      .bind(gerente),
  ]);
  await db.batch([...repartidorListo(db, repartidor), sinRegalo(db, equipo)]);
  return c.json({
    ids: CUPON_GERENTE,
    clave,
    versionTerminos: VERSION_TERMINOS,
    gerente: { correo, clave },
    tokens: {
      cliente: tokens.at(0),
      comercio: tokens.at(1),
      otroComercio: tokens.at(2),
      repartidor: tokens.at(3),
      equipo: tokens.at(4),
    },
  });
});

/** Quién confirmó el pago de la comida de un pedido del cliente de ESTE guion, y su comisión (ninguna pantalla lo dice). */
pruebasComidaVe.post('/interno/pruebas/cupon-gerente/pago', async (c) => {
  const { pedidoId } = await leerCuerpo(c, z.object({ pedidoId: z.string().min(1).max(64) }));
  const f = await base(c)
    .prepare(
      `SELECT estado, monto, confirmado_por AS confirmadoPor, comision_restaurante AS comision,
              comision_regla_json AS regla
         FROM pagos_comida WHERE pedido_id = ? AND cliente_id = ?`,
    )
    .bind(pedidoId, CUPON_GERENTE.cliente)
    .first<{
      estado: string;
      monto: number;
      confirmadoPor: string | null;
      comision: number;
      regla: string | null;
    }>();
  if (!f) throw new ErrorDatos('Ese pedido no existe.', undefined, 404);
  // La regla que se congeló al pedir: null, ese pago no lleva comisión; sin el dato, no sale.
  const regla = f.regla
    ? (JSON.parse(f.regla) as { congelada: ComisionCongelada }).congelada
    : undefined;
  return c.json({ ...f, regla });
});

/** Al terminar: el Gerente suspendido, nadie conectado ni con sesión y los comercios cerrados. */
pruebasComidaVe.post('/interno/pruebas/cupon-gerente/limpiar', async (c) => {
  const db = base(c);
  const { cliente, comercio, otroComercio, repartidor, equipo, gerente } = CUPON_GERENTE;
  await db.batch([
    db.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?').bind(repartidor),
    db
      .prepare('UPDATE restaurantes SET abierto = 0 WHERE dueno_id IN (?, ?)')
      .bind(comercio, otroComercio),
    db.prepare("UPDATE agentes SET estado = 'suspendido' WHERE id = ?").bind(gerente),
    db.prepare('DELETE FROM agentes_sesiones WHERE agente_id = ?').bind(gerente),
    cerrarSesiones(db, [cliente, comercio, otroComercio, repartidor, equipo]),
  ]);
  return c.json({ ok: true });
});
