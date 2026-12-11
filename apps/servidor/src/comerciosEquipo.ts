import type { ClaveFaltaComercio } from '@tumbite/compartido';
import { datosRestaurante } from './internacional/saldoRestaurante';
import { comisionRestauranteDe, saldoRestaurante } from './internacional/pagoComida';
import { resolverCodigo } from './programaReferidos';
import { ErrorDatos } from './validar';

/**
 * C-MIS-COMERCIOS (1 dic 2026, Richard por Gerencia: «todo el que le recargue saldo, él lo tiene que
 * ver, en qué estado está, porque él necesita ir a hablar con esa persona y ayudarlo») — todos los
 * países. Los comercios (restaurante, supermercado, repuestos o lo que sea) del equipo de un Gerente
 * de Zona: entran con su código al registrarse, al instante y sin aceptar nada (C-EQUIPO-SIN-ACEPTAR),
 * o los liga el equipo de Divoox con auditoría. Una cuenta de comercio está en UN solo equipo.
 */
export type OrigenComercio = 'codigo' | 'equipo' | 'saldo';

export type ComercioEquipo = {
  usuarioId: string;
  nombre: string;
  telefono: string | null;
  telefonoVerificado: boolean;
  origen: OrigenComercio;
  desde: string;
  tienda: { id: string; nombre: string; estado: string; tipo: string } | null;
  productos: number;
  pedidos: number;
  saldo: { disponible: number; moneda: string; sinSaldo: boolean } | null;
  faltan: { clave: ClaveFaltaComercio; quien: 'comercio' | 'divoox' }[];
};

/** El código que escribe un comercio al registrarse: tiene que ser el de un EQUIPO. */
export async function codigoDeEquipoParaComercio(db: D1Database, escrito: string) {
  const c = await resolverCodigo(db, escrito);
  if (!c) throw new ErrorDatos('Ese código no existe.', 'invitacion', 404);
  if (!c.equipoId)
    throw new ErrorDatos(
      'Ese código es de una persona. Pídele a tu Gerente de Zona el código de su equipo.',
      'invitacion',
      409,
    );
  return { ...c, equipoId: c.equipoId };
}

/** Liga una cuenta de comercio a un equipo. Si ya estaba en uno, se queda en el suyo (no se roba). */
export async function ligarComercio(
  db: D1Database,
  d: { usuarioId: string; equipoId: string; origen: OrigenComercio; por: string | null },
) {
  const u = await db
    .prepare('SELECT rol FROM usuarios WHERE id = ?')
    .bind(d.usuarioId)
    .first<{ rol: string }>();
  if (!u) throw new ErrorDatos('No encontramos esa cuenta.', 'usuarioId', 404);
  if (u.rol !== 'restaurante')
    throw new ErrorDatos('Solo una cuenta de comercio entra a «Mis comercios».', 'usuarioId', 409);
  await db
    .prepare(
      `INSERT INTO comercios_equipo (usuario_id, equipo_id, origen, por) VALUES (?, ?, ?, ?)
       ON CONFLICT(usuario_id) DO NOTHING`,
    )
    .bind(d.usuarioId, d.equipoId, d.origen, d.por)
    .run();
  return db
    .prepare('SELECT equipo_id FROM comercios_equipo WHERE usuario_id = ?')
    .bind(d.usuarioId)
    .first<{ equipo_id: string }>();
}

/** Lo que le falta a un comercio, en orden: primero lo suyo, la revisión de Divoox aparte. */
export function faltasComercio(c: {
  tienda: { estado: string } | null;
  productos: number;
  pedidos: number;
  sinSaldo: boolean;
}): ComercioEquipo['faltan'] {
  if (!c.tienda) return [{ clave: 'sin_tienda', quien: 'comercio' }];
  const f: ComercioEquipo['faltan'] = [];
  if (c.tienda.estado === 'pendiente') f.push({ clave: 'en_revision', quien: 'divoox' });
  if (c.tienda.estado === 'rechazado') f.push({ clave: 'rechazado', quien: 'comercio' });
  if (c.tienda.estado === 'pausado') f.push({ clave: 'pausado', quien: 'divoox' });
  if (c.productos === 0) f.push({ clave: 'sin_productos', quien: 'comercio' });
  if (c.sinSaldo) f.push({ clave: 'sin_saldo', quien: 'comercio' });
  if (!f.length && c.pedidos === 0) f.push({ clave: 'sin_primer_pedido', quien: 'comercio' });
  return f;
}

/** Tope de comercios que se muestran de una vez (como las personas del equipo). */
export const TOPE_COMERCIOS = 200;

/** «Mis comercios» del equipo: cada comercio con su tienda, productos, pedidos, saldo y lo que falta. */
export async function comerciosDelEquipo(
  db: D1Database,
  equipoId: string,
): Promise<ComercioEquipo[]> {
  const { results } = await db
    .prepare(
      `SELECT ce.usuario_id, ce.origen, ce.desde, u.nombre, u.telefono_canonico AS tel,
         u.telefono_verificado_en AS verificado, r.id AS rid, r.nombre AS tienda, r.estado, r.tipo_comercio,
         CASE WHEN r.id IS NULL THEN 0 ELSE
           (SELECT COUNT(*) FROM platos p WHERE p.restaurante_id = r.id)
           + (SELECT COUNT(*) FROM catalogo_ofertas o WHERE o.comercio_id = r.id) END AS productos,
         CASE WHEN r.id IS NULL THEN 0 ELSE
           (SELECT COUNT(*) FROM pedidos x WHERE x.restaurante_id = r.id AND x.estado = 'entregado') END AS pedidos
         FROM comercios_equipo ce
         JOIN usuarios u ON u.id = ce.usuario_id
         LEFT JOIN restaurantes r ON r.dueno_id = ce.usuario_id
        WHERE ce.equipo_id = ?
        ORDER BY ce.desde DESC LIMIT ${TOPE_COMERCIOS}`,
    )
    .bind(equipoId)
    .all<{
      usuario_id: string;
      origen: OrigenComercio;
      desde: string;
      nombre: string;
      tel: string | null;
      verificado: string | null;
      rid: string | null;
      tienda: string | null;
      estado: string | null;
      tipo_comercio: string | null;
      productos: number;
      pedidos: number;
    }>();
  const lista: ComercioEquipo[] = [];
  for (const r of results) {
    let saldo: ComercioEquipo['saldo'] = null;
    if (r.rid) {
      const d = await datosRestaurante(db, r.rid);
      const disponible = await saldoRestaurante(db, r.rid, d.pais, d.moneda);
      const comision = await comisionRestauranteDe(db, {
        rid: r.rid,
        pais: d.pais,
        moneda: d.moneda,
        comida: 1000,
      });
      saldo = { disponible, moneda: d.moneda, sinSaldo: comision > 0 && disponible < comision };
    }
    const tel = String(r.tel ?? '').replace(/\D/g, '');
    const tienda = r.rid
      ? {
          id: r.rid,
          nombre: String(r.tienda),
          estado: String(r.estado),
          tipo: String(r.tipo_comercio ?? 'restaurante'),
        }
      : null;
    const productos = Number(r.productos);
    const pedidos = Number(r.pedidos);
    lista.push({
      usuarioId: r.usuario_id,
      nombre: tienda?.nombre ?? String(r.nombre),
      telefono: tel.length >= 8 ? `+${tel}` : null,
      telefonoVerificado: Boolean(r.verificado),
      origen: r.origen,
      desde: r.desde,
      tienda,
      productos,
      pedidos,
      saldo,
      faltan: faltasComercio({ tienda, productos, pedidos, sinSaldo: Boolean(saldo?.sinSaldo) }),
    });
  }
  return lista;
}
