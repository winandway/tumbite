import { gerenteDeLaZona } from './ciudadDeSuGerente';

/**
 * C-CLIENTES-GERENTE-OFICIAL (2 dic 2026) y C-GERENTE-POR-CIUDAD (11 dic 2026, Richard) — todos los
 * países. El CLIENTE de una ciudad con Gerente de Zona queda anotado bajo él (el único o, si hay
 * varios, el oficial), para que lo vea en «Mi equipo» y le ayude. Reglas:
 * - NO entra a `miembros_equipo` (esa tabla cuenta conductores y la comisión del equipo sale de sus
 *   operaciones): vive en `clientes_de_gerente` y NO da ganancias; la pantalla no promete nada.
 * - Con código viejo o enlace de otro Gerente manda la ciudad. Nunca una cuenta de prueba o nuestra.
 * - Si ya está anotado no cambia (el primero que lo recibió se queda con él).
 * - El Gerente ve lo útil para ayudar: el nombre, si confirmó su celular y si ya hizo su primer viaje.
 *   Nada de dinero, ni correo, ni celular, ni direcciones.
 */

/** Cuántos clientes se muestran por pantalla. */
export const TOPE_CLIENTES_GERENTE = 200;

/**
 * Anota al cliente bajo el Gerente oficial de `zonaId`, si aplica. Devuelve true si quedó anotado ahora.
 * Corre cuando se sabe la ciudad del cliente: al registrarse, al elegir su ciudad y cuando su ciudad abre.
 */
export async function anotarClienteDeGerente(
  db: D1Database,
  clienteId: string,
  zonaId: string | null | undefined,
): Promise<boolean> {
  const g = await gerenteDeLaZona(db, zonaId);
  if (!g) return false;
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO clientes_de_gerente (cliente_id, gerente_id, zona_id)
       SELECT u.id, ?2, ?3 FROM usuarios u
        WHERE u.id = ?1 AND u.rol = 'cliente' AND u.activo = 1
          AND u.es_prueba = 0 AND lower(u.correo) NOT LIKE '%@windoce.com'
          AND lower(u.nombre) NOT LIKE '%soporte%'
          AND u.id <> ?2`,
    )
    .bind(clienteId, g.usuarioId, zonaId)
    .run();
  return Boolean(r.meta.changes);
}

export type ClienteDeGerente = {
  id: string;
  nombre: string;
  /** Confirmó su celular con el código. */
  celularConfirmado: boolean;
  /** Ya hizo su primer viaje o pedido (terminado o entregado). */
  primerViaje: boolean;
  /** Desde cuándo es su cliente (fecha de la base, UTC). */
  desde: string;
};

export type ClientesDelGerente = {
  total: number;
  confirmaron: number;
  conPrimerViaje: number;
  lista: ClienteDeGerente[];
};

/** Los clientes anotados bajo este Gerente (solo los suyos: lo decide el servidor con la sesión). */
export async function clientesDelGerente(
  db: D1Database,
  gerenteId: string,
): Promise<ClientesDelGerente> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, cg.creado_en AS desde,
         u.telefono_verificado_en IS NOT NULL AS confirmado,
         (EXISTS (SELECT 1 FROM operaciones o WHERE o.cliente_id = u.id AND o.estado_general = 'terminada')
          OR EXISTS (SELECT 1 FROM pedidos p WHERE p.cliente_id = u.id AND p.estado = 'entregado')) AS viaje
         FROM clientes_de_gerente cg JOIN usuarios u ON u.id = cg.cliente_id
        WHERE cg.gerente_id = ? AND u.activo = 1
        ORDER BY cg.creado_en DESC LIMIT ${TOPE_CLIENTES_GERENTE}`,
    )
    .bind(gerenteId)
    .all<{ id: string; nombre: string; desde: string; confirmado: number; viaje: number }>();
  const lista = results.map((r) => ({
    id: r.id,
    nombre: String(r.nombre),
    celularConfirmado: Number(r.confirmado) === 1,
    primerViaje: Number(r.viaje) === 1,
    desde: r.desde,
  }));
  return {
    total: lista.length,
    confirmaron: lista.filter((c) => c.celularConfirmado).length,
    conPrimerViaje: lista.filter((c) => c.primerViaje).length,
    lista,
  };
}
