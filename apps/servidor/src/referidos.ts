import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from './env';
import { type Variables, base, exigir } from './sesion';
import { ErrorDatos, leerCuerpo } from './validar';
import { limiteIntentos } from './seguridad';
import { nuevoId } from './cripto';

/**
 * C-REFERIDOS (CLI-7, 2 nov 2026, como «Invita a un amigo» de DoorDash y Uber Eats): cada cliente
 * tiene un código personal para compartir. El amigo lo escribe antes de su primer pedido y recibe
 * su crédito al momento (se usa como saldo de regalo en el carrito); quien invitó recibe el suyo
 * cuando ese primer pedido se entrega. Una vez por amigo, nunca a uno mismo.
 *
 * Arranca APAGADO y con los montos en cero: el dinero lo fija Richard (es un descuento que paga
 * Divoox). No se enciende con montos en cero. Todos los países (el crédito va en la moneda del
 * saldo de regalo, en centavos).
 */
export const referidos = new Hono<{ Bindings: Env; Variables: Variables }>();

export type AjustesReferidos = {
  activos: boolean;
  /** Crédito para el amigo invitado, en centavos. */
  paraAmigo: number;
  /** Crédito para quien invitó, cuando el primer pedido del amigo se entrega. */
  paraQuienInvita: number;
};
export const REFERIDOS_INICIAL: AjustesReferidos = {
  activos: false,
  paraAmigo: 0,
  paraQuienInvita: 0,
};

export async function leerReferidos(db: D1Database): Promise<AjustesReferidos> {
  const f = await db
    .prepare("SELECT valor FROM config WHERE clave = 'referidos'")
    .first<{ valor: string }>();
  if (!f) return REFERIDOS_INICIAL;
  try {
    return { ...REFERIDOS_INICIAL, ...(JSON.parse(f.valor) as Partial<AjustesReferidos>) };
  } catch (e) {
    console.error('referidos: ajustes ilegibles, quedan apagados', e);
    return REFERIDOS_INICIAL;
  }
}

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function codigoNuevo(nombre: string): string {
  // El nombre de pila (sin tildes ni espacios) y cuatro letras al azar, como «ANA7KQ2».
  const base = (
    (nombre.trim().split(/\s+/)[0] ?? '')
      .normalize('NFD')
      .replace(/[^A-Za-z]/g, '')
      .toUpperCase() || 'DIVOOX'
  ).slice(0, 6);
  const azar = Array.from(
    crypto.getRandomValues(new Uint8Array(4)),
    (b) => LETRAS[b % LETRAS.length],
  ).join('');
  return `${base}${azar}`;
}

/** El código personal de la persona; se crea la primera vez que lo pide. */
export async function miCodigo(db: D1Database, usuarioId: string, nombre: string): Promise<string> {
  const f = await db
    .prepare('SELECT codigo FROM codigos_referido WHERE usuario_id = ?')
    .bind(usuarioId)
    .first<{ codigo: string }>();
  if (f) return f.codigo;
  for (let i = 0; i < 5; i++) {
    const codigo = codigoNuevo(nombre);
    const r = await db
      .prepare('INSERT OR IGNORE INTO codigos_referido (usuario_id, codigo) VALUES (?, ?)')
      .bind(usuarioId, codigo)
      .run();
    if (r.meta.changes) return codigo;
    const otra = await db
      .prepare('SELECT codigo FROM codigos_referido WHERE usuario_id = ?')
      .bind(usuarioId)
      .first<{ codigo: string }>();
    if (otra) return otra.codigo;
  }
  throw new ErrorDatos('No pudimos crear tu código. Intenta de nuevo.', undefined, 503);
}

/** C-REFERIDOS-EQUIPOS: el programa de la ciudad del cliente, si está encendido. */
async function programaDelCliente(db: D1Database, usuarioId: string) {
  const { programaVigente, zonaDeUsuario } = await import('./programaReferidos');
  const zona = await zonaDeUsuario(db, usuarioId);
  const p = await programaVigente(db, 'cliente', zona);
  return p?.activo ? { programa: p, zona } : null;
}

referidos.get('/referidos', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const viejo = await leerReferidos(db);
  // El programa de la ciudad manda sobre el «Invita a un amigo» viejo (EE. UU., saldo de regalo).
  const nuevo = await programaDelCliente(db, u.id);
  const reglas = nuevo?.programa.reglas as
    | { regaloInvitado: number; premioInvitador: number; operaciones: number; gastoMinimo: number }
    | undefined;
  const a = reglas
    ? { activos: true, paraAmigo: reglas.regaloInvitado, paraQuienInvita: reglas.premioInvitador }
    : viejo;
  const { results } = await db
    .prepare('SELECT estado FROM referidos WHERE invitador_id = ?')
    .bind(u.id)
    .all<{ estado: string }>();
  const usado = await db
    .prepare('SELECT 1 FROM referidos WHERE invitado_id = ?')
    .bind(u.id)
    .first();
  return c.json({
    activos: a.activos,
    paraAmigo: a.paraAmigo,
    paraQuienInvita: a.paraQuienInvita,
    codigo: a.activos ? await miCodigo(db, u.id, u.nombre) : null,
    invitados: results.length,
    premiados: results.filter((r) => r.estado === 'premiado').length,
    yaUsoUnCodigo: Boolean(usado),
    // C-REFERIDOS-EQUIPOS: cuándo gana quien invita (con el programa de su ciudad).
    operaciones: reglas?.operaciones ?? 1,
    gastoMinimo: reglas?.gastoMinimo ?? 0,
  });
});

/** El amigo escribe el código antes de su primer pedido: recibe su crédito al momento. */
referidos.post('/referidos/canjear', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c, 'cliente');
  const d = await leerCuerpo(c, z.object({ codigo: z.string().trim().min(4).max(20) }));
  const db = base(c);
  // C-REFERIDOS-EQUIPOS: con el programa de la ciudad (del cliente o, si es nuevo, de quien invita).
  const { programaVigente, resolverCodigo, vincularCliente, zonaDeUsuario } =
    await import('./programaReferidos');
  const resuelto = await resolverCodigo(db, d.codigo);
  const zona = (await zonaDeUsuario(db, u.id)) ?? resuelto?.zonaId ?? null;
  // C-REFERIDOS-CLIENTES-CONDUCTOR: el código personal de un conductor une al cliente con él.
  if (
    (resuelto?.rol === 'repartidor' && !resuelto.equipoId) ||
    (await programaVigente(db, 'cliente', zona))?.activo
  ) {
    const r = await vincularCliente(db, u.id, d.codigo, zona);
    // C-GERENTE-POR-CIUDAD: un código de Gerente no da nada ni pide nada.
    return c.json({ ok: true, credito: 'regalo' in r ? r.regalo : 0 }, 201);
  }
  const a = await leerReferidos(db);
  if (!a.activos) throw new ErrorDatos('Las invitaciones no están activas.', undefined, 409);
  const dueno = await db
    .prepare(
      'SELECT c.usuario_id, u.rol FROM codigos_referido c JOIN usuarios u ON u.id = c.usuario_id WHERE c.codigo = ?',
    )
    .bind(d.codigo.toUpperCase())
    .first<{ usuario_id: string; rol: string }>();
  if (!dueno) throw new ErrorDatos('Ese código no existe.', 'codigo', 404);
  // C-REFERIDOS-SIN-TRAMPA: el código personal de un conductor no sirve para un cliente.
  if (dueno.rol !== 'cliente')
    throw new ErrorDatos(
      'Ese código es para conductores. Pídele su código a un amigo que ya use Divoox.',
      'codigo',
      409,
    );
  if (dueno.usuario_id === u.id)
    throw new ErrorDatos('No puedes usar tu propio código.', 'codigo', 409);
  const yaPidio = await db
    .prepare("SELECT 1 FROM pedidos WHERE cliente_id = ? AND estado <> 'cancelado' LIMIT 1")
    .bind(u.id)
    .first();
  if (yaPidio) throw new ErrorDatos('El código es solo para tu primer pedido.', 'codigo', 409);
  const id = nuevoId();
  const r = await db
    .prepare(
      "INSERT OR IGNORE INTO referidos (id, invitado_id, invitador_id, estado, para_amigo, para_quien_invita) VALUES (?, ?, ?, 'pendiente', ?, ?)",
    )
    .bind(id, u.id, dueno.usuario_id, a.paraAmigo, a.paraQuienInvita)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Ya usaste un código de invitación.', 'codigo', 409);
  if (a.paraAmigo > 0)
    await db
      .prepare(
        "INSERT OR IGNORE INTO creditos_regalo (id, usuario_id, centavos, motivo, referencia) VALUES (?, ?, ?, 'referido_amigo', ?)",
      )
      .bind(nuevoId(), u.id, a.paraAmigo, `referido-amigo:${id}`)
      .run();
  return c.json({ ok: true, credito: a.paraAmigo }, 201);
});

/**
 * Al entregarse un pedido: si es el primero de un amigo invitado, quien invitó recibe su crédito.
 * Una sola vez (la referencia del crédito es única y el estado pasa a «premiado»).
 */
export async function premiarReferido(db: D1Database, clienteId: string): Promise<boolean> {
  const r = await db
    .prepare(
      // Solo las invitaciones del «Invita a un amigo» viejo (con su monto); las del programa las cierra
      // revisarReferidos (C-REFERIDOS-EQUIPOS).
      "UPDATE referidos SET estado = 'premiado', premiado_en = datetime('now') WHERE invitado_id = ? AND estado = 'pendiente' AND para_quien_invita > 0 RETURNING id, invitador_id, para_quien_invita",
    )
    .bind(clienteId)
    .first<{ id: string; invitador_id: string; para_quien_invita: number }>();
  if (!r) return false;
  if (Number(r.para_quien_invita) > 0)
    await db
      .prepare(
        "INSERT OR IGNORE INTO creditos_regalo (id, usuario_id, centavos, motivo, referencia) VALUES (?, ?, ?, 'referido_invita', ?)",
      )
      .bind(nuevoId(), r.invitador_id, Number(r.para_quien_invita), `referido-invita:${r.id}`)
      .run();
  return true;
}

const esquemaAjustes = z
  .object({
    activos: z.boolean(),
    paraAmigo: z.number().int().min(0).max(10_000),
    paraQuienInvita: z.number().int().min(0).max(10_000),
  })
  .refine((a) => !a.activos || a.paraAmigo > 0 || a.paraQuienInvita > 0, {
    message: 'Para encender las invitaciones, fija al menos un monto.',
    path: ['paraAmigo'],
  });

referidos.get('/admin/referidos', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const totales = await db
    .prepare("SELECT COUNT(*) AS invitados, SUM(estado = 'premiado') AS premiados FROM referidos")
    .first<{ invitados: number; premiados: number | null }>();
  return c.json({
    ...(await leerReferidos(db)),
    invitados: Number(totales?.invitados ?? 0),
    premiados: Number(totales?.premiados ?? 0),
  });
});

referidos.put('/admin/referidos', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaAjustes);
  const db = base(c);
  await db
    .prepare(
      "INSERT INTO config (clave, valor) VALUES ('referidos', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor",
    )
    .bind(JSON.stringify(d))
    .run();
  return c.json(d);
});

/** Lo mismo, a partir del pedido que se acaba de entregar. Nunca frena la entrega. */
export async function premiarReferidoDelPedido(db: D1Database, pedidoId: string): Promise<void> {
  const f = await db
    .prepare('SELECT cliente_id FROM pedidos WHERE id = ?')
    .bind(pedidoId)
    .first<{ cliente_id: string }>();
  if (!f) return;
  // C-REFERIDOS-EQUIPOS: el programa de la ciudad (cuenta pedidos y viajes pagados y el gasto).
  const { revisarReferidos } = await import('./programaReferidos');
  await revisarReferidos(db, f.cliente_id);
  if ((await leerReferidos(db)).activos) await premiarReferido(db, f.cliente_id);
}
