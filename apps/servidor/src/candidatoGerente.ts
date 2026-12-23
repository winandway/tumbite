/**
 * C-GERENTE-SOLO-EN-LA-PAGINA (23 dic 2026, orden de Richard por Gerencia; todos los países). El Gerente
 * de Zona es un socio que aporta su capital: se postula solo en la página pública, a la que llega desde
 * una campaña. Ni el registro ni ninguna pantalla con sesión lo invita, y el servidor ya no recibe el
 * formulario corto de las apps. Lo que entró por ahí (origen «registro») sigue en la lista del
 * superadmin. Aquí queda «Demanda por zona».
 */

/** Lo que lee quien todavía tenga abierto el formulario en una app instalada. */
export const MENSAJE_POSTULACION_EN_LA_PAGINA =
  'Las postulaciones para Gerente de Zona se hacen en divoox.com/zone-managers.';

/** Sin el «(pruebas)» de las zonas del sitio de pruebas: así lo lee la persona. */
const nombreVisible = (n: string) => n.replace(/\s*\((pruebas|test)\)\s*/gi, ' ').trim();

/**
 * «Demanda por zona»: cuántas personas se registraron en cada ciudad sin servicio (las que esperan su
 * ciudad) y en cada zona abierta sin Gerente, con cuántos candidatos hay ahí. Solo lee; sin cuentas de
 * prueba. Para saber dónde buscar Gerente primero.
 */
export async function demandaPorZona(db: D1Database) {
  const [espera, sinGerente, candidatos] = await db.batch([
    db.prepare(
      `SELECT lugar_pais AS pais, lugar_estado AS estado, lugar_ciudad AS ciudad,
              COUNT(*) AS personas,
              SUM(rol = 'cliente') AS clientes,
              SUM(rol = 'repartidor') AS conductores,
              SUM(rol = 'restaurante') AS negocios
         FROM usuarios
        WHERE lugar_espera = 1 AND zona_id IS NULL AND activo = 1 AND es_prueba = 0
          AND lugar_ciudad IS NOT NULL
        GROUP BY lugar_pais, lugar_estado, lugar_ciudad
        ORDER BY personas DESC LIMIT 200`,
    ),
    db.prepare(
      `SELECT z.id AS zona_id, z.nombre AS ciudad, z.pais AS pais,
              COUNT(u.id) AS personas,
              SUM(u.rol = 'cliente') AS clientes,
              SUM(u.rol = 'repartidor') AS conductores,
              SUM(u.rol = 'restaurante') AS negocios
         FROM zonas z
         JOIN usuarios u ON u.zona_id = z.id AND u.activo = 1 AND u.es_prueba = 0
        WHERE NOT EXISTS (SELECT 1 FROM gerentes_zona g WHERE g.zona_id = z.id AND g.fin_en IS NULL)
          AND z.nombre NOT LIKE '%(pruebas)%'
        GROUP BY z.id
        ORDER BY personas DESC LIMIT 200`,
    ),
    db.prepare(
      `SELECT lower(trim(zona)) AS zona, COUNT(*) AS candidatos
         FROM postulaciones_gerente WHERE es_prueba = 0 AND estado != 'rechazada'
        GROUP BY 1`,
    ),
  ]);
  const porZona = new Map<string, number>();
  for (const r of (candidatos?.results ?? []) as { zona: string; candidatos: number }[])
    porZona.set(r.zona, Number(r.candidatos));
  const cand = (ciudad: string) => porZona.get(ciudad.trim().toLowerCase()) ?? 0;
  type Fila = {
    pais: string | null;
    estado?: string | null;
    ciudad: string;
    personas: number;
    clientes: number;
    conductores: number;
    negocios: number;
    zona_id?: string;
  };
  const filas = (rs: unknown[] | undefined, motivo: 'sin_servicio' | 'sin_gerente') =>
    ((rs ?? []) as Fila[]).map((r) => ({
      motivo,
      pais: r.pais ?? '',
      estado: r.estado ?? null,
      ciudad: motivo === 'sin_gerente' ? nombreVisible(r.ciudad) : r.ciudad,
      zonaId: r.zona_id ?? null,
      personas: Number(r.personas ?? 0),
      clientes: Number(r.clientes ?? 0),
      conductores: Number(r.conductores ?? 0),
      negocios: Number(r.negocios ?? 0),
      candidatos: cand(motivo === 'sin_gerente' ? nombreVisible(r.ciudad) : r.ciudad),
    }));
  return [...filas(espera?.results, 'sin_servicio'), ...filas(sinGerente?.results, 'sin_gerente')]
    .sort((a, b) => b.personas - a.personas)
    .slice(0, 300);
}
