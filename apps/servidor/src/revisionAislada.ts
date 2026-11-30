/**
 * C-REVISION-AISLADA y C-COMERCIO-DEMO (30 nov 2026, expediente de Apple y tarea del experto en Apple):
 * los comercios de DEMOSTRACIÓN (el restaurante de revisión de las tiendas, las cocinas de prueba
 * del equipo) no se venden nunca a clientes reales.
 * - Un comercio es de demostración si tiene la marca `demostracion = 1` o la de revisión
 *   (`revision_sin_senal = 1`). La reparación de arranque marca los que ya existían.
 * - Solo los ven y les pueden pedir las cuentas de revisión de las tiendas y las cuentas de prueba
 *   del equipo (`es_prueba`). Sin cuenta, o con cualquier otra cuenta, no existen: no salen en el
 *   catálogo, el buscador, las tiendas ni el conteo de servicios, su ficha da 404 y su pedido se
 *   rechaza ANTES de crear la autorización en Stripe (ficha guardada, carrito viejo, enlace directo o
 *   «Repetir pedido»: todo pasa por `POST /datos/pedidos`).
 * Es un trato distinto por cuenta: se declara en las notas para Apple y Google.
 */
import { type Ctx, base } from './sesion';
import { esRevisor } from './rutas/operacion';
import { esCuentaPrueba } from './rutas/cuentaPrueba';

export const MENSAJE_SOLO_REVISION =
  'Este restaurante es solo para la revisión de las tiendas de apps y no recibe pedidos.';

/** ¿Es un comercio de demostración? (cualquier fila de `restaurantes`). */
export const esComercioDemo = (f: { demostracion?: unknown; revision_sin_senal?: unknown }) =>
  Number(f.demostracion ?? 0) === 1 || Number(f.revision_sin_senal ?? 0) === 1;

/** Compatibilidad con el nombre anterior. */
export const esDeRevision = esComercioDemo;

/** Condición SQL: el comercio NO es de demostración (alias opcional, p. ej. «r.»). */
export const sqlSinDemo = (alias = '') =>
  `COALESCE(${alias}demostracion, 0) = 0 AND COALESCE(${alias}revision_sin_senal, 0) = 0`;

/** ¿La persona de esta petición puede ver y pedir a los comercios de demostración? */
export async function veComerciosDemo(c: Ctx): Promise<boolean> {
  const u = c.get('usuario');
  if (!u) return false;
  return (await esRevisor(c, u.correo)) || (await esCuentaPrueba(base(c), u.id));
}

/** Nombre anterior (antes la cocina se veía sin cuenta; desde C-COMERCIO-DEMO, no). */
export const veRestauranteDeRevision = veComerciosDemo;

/** Quita los comercios de demostración de una lista, salvo para quien puede verlos. */
export async function sinDemoPara<T extends Record<string, unknown>>(c: Ctx, filas: T[]) {
  if (!filas.some(esComercioDemo)) return filas;
  return (await veComerciosDemo(c)) ? filas : filas.filter((f) => !esComercioDemo(f));
}

/** C-COMERCIO-DEMO: marca una sola vez los comercios de demostración que ya existían. */
export const CLAVE_REPARACION_DEMO = 'reparacion:comercios-demostracion:1';
export const SQL_MARCAR_DEMO = `UPDATE restaurantes SET demostracion = 1
  WHERE COALESCE(demostracion, 0) = 0 AND (
    COALESCE(revision_sin_senal, 0) = 1
    OR dueno_id IN (SELECT id FROM usuarios WHERE COALESCE(es_prueba, 0) = 1)
    OR dueno_id IN (SELECT u.id FROM usuarios u JOIN revisores v ON v.correo = u.correo))`;

/** Corre la marca una vez (la toma con INSERT OR IGNORE: dos servidores a la vez, uno solo). */
export async function marcarComerciosDemo(db: D1Database): Promise<number | null> {
  const marca = await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, 'corriendo')")
    .bind(CLAVE_REPARACION_DEMO)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) return null;
  const r = await db.prepare(SQL_MARCAR_DEMO).run();
  const n = Number(r.meta?.changes ?? 0);
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_REPARACION_DEMO, `hecha:${n}`)
    .run();
  return n;
}
