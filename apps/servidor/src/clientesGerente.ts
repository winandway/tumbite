/**
 * C-CLIENTES-GERENTE-OFICIAL (2 dic 2026, Gerencia con Richard) — todos los países.
 *
 * En una ciudad con Gerente OFICIAL (C-GERENTE-OFICIAL, `config` `gerente_oficial:<zona>`), el CLIENTE
 * nuevo que llega SIN código queda anotado bajo ese Gerente, para que lo vea en «Mi equipo» y le ayude a
 * hacer su primer viaje. Reglas:
 * - NO entra a `miembros_equipo` (esa tabla cuenta conductores y la comisión del equipo sale de sus
 *   operaciones): vive en `clientes_de_gerente` y NO da ganancias. La comisión por clientes la decide
 *   Richard aparte; la pantalla no promete nada.
 * - Con código (invitación de un amigo o el código de un equipo en el enlace del anuncio) no se toca: lo
 *   que decidió esa persona manda.
 * - Nunca una cuenta de prueba o nuestra (Soporte, @windoce.com).
 * - Una sola escritura y solo cuando aplica (`INSERT … SELECT` que no escribe nada si no aplica). Si el
 *   cliente ya está anotado, no cambia (el primero que lo recibió se queda con él).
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
  if (!zonaId) return false;
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO clientes_de_gerente (cliente_id, gerente_id, zona_id)
       SELECT u.id, c.valor, ?2 FROM usuarios u
         JOIN config c ON c.clave = 'gerente_oficial:' || ?2 AND c.valor <> ''
        WHERE u.id = ?1 AND u.rol = 'cliente' AND u.activo = 1
          AND u.team_code IS NULL
          AND NOT EXISTS (SELECT 1 FROM referidos r WHERE r.invitado_id = u.id)
          AND u.es_prueba = 0 AND lower(u.correo) NOT LIKE '%@windoce.com'
          AND lower(u.nombre) NOT LIKE '%soporte%'
          AND u.id <> c.valor`,
    )
    .bind(clienteId, zonaId)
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
