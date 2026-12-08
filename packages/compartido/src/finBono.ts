/**
 * C-FIN-BONO-12DIC (6 dic 2026, orden de Richard por Gerencia: «a partir del día 12… ya nosotros no
 * vamos a regalar $5»). El regalo de bienvenida de 5 USD (clientes y conductores, por cualquier camino)
 * se acaba para las cuentas creadas desde el 12 dic 2026 a las 00:00 en hora de Venezuela (UTC-4), es
 * decir, el 12 dic a las 04:00 UTC. Una sola pieza: el servidor corta la entrega y la web, Camila y los
 * videos dejan de anunciarlo solos a esa hora. Lo ya prometido a las cuentas de antes se respeta
 * (con un plazo que decide Richard: `bono_bienvenida_gracia_hasta` en la configuración del servidor).
 *
 * 8 dic 2026 (Richard): el regalo se apagó ese día a las 20:17:16 UTC (Soporte lo dejó así en la
 * configuración de producción). La fecha de fábrica es ese corte real, para que ninguna pantalla lo
 * anuncie mientras carga o si no llega la fecha del servidor (antes era el 12 dic 04:00 UTC).
 */
export const FIN_BONO_BIENVENIDA = '2026-12-08T20:17:16Z';
/** La misma hora en el formato de la base (UTC, «AAAA-MM-DD HH:MM:SS»). */
export const FIN_BONO_BIENVENIDA_SQL = '2026-12-08 20:17:16';

/**
 * ¿Todavía se anuncia y se da el regalo de bienvenida a las cuentas nuevas? C-PROMOCIONES-PANEL: la
 * fecha que manda es la que Richard fija en el panel (la web la recibe de `/datos/publico` como
 * `bonoBienvenida.fin`, UTC «AAAA-MM-DD HH:MM:SS», o null = sin corte). Sin ella, la de fábrica.
 */
export function bonoBienvenidaVigente(
  ahora: Date = new Date(),
  fin: string | null = FIN_BONO_BIENVENIDA_SQL,
): boolean {
  if (fin === null) return true;
  return ahora.getTime() < Date.parse(`${fin.replace(' ', 'T')}Z`);
}

/** ¿Una cuenta creada en `creadoEn` (texto de la base, UTC) nació después del fin del regalo? */
export function cuentaDespuesDelFinBono(creadoEn: string | null | undefined): boolean {
  if (!creadoEn) return false;
  return creadoEn.replace('T', ' ').slice(0, 19) >= FIN_BONO_BIENVENIDA_SQL;
}
