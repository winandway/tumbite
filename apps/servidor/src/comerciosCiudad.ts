import type { AlcancePermiso } from '@tumbite/compartido';
import type { QuienOpera } from './gerentesOperaciones';
import { CANAL_SIN_CARTA, PLATOS_PARA_EMPEZAR } from './comercioSinCarta';
import { zonasDeRegistros } from './registrosCiudad';
import { ZONA_REVISION_TIENDAS } from './panicoZona';

/**
 * C-COMERCIOS-DEL-GERENTE (25 dic 2026, Richard: «piden aceptar la cuenta, nosotros la aceptamos, pero
 * luego se quedan allí… es culpa de nosotros si no tenemos un sistema que ayude a armar la estructura
 * de los restaurantes») — todos los países.
 *
 * La lista de comercios de las ciudades del Gerente, con lo que le hace falta para ayudarlos a vender:
 * en qué va cada uno (en revisión, aprobado sin carta, listo para vender), cuántos productos cargó y
 * hace cuántos días lo aprobamos. Arriba van los aprobados sin carta, que son los que hay que
 * visitar. Las ciudades salen del Gerente en la base, nunca de la petición. Solo lee.
 *
 * El teléfono del comercio viaja solo si el Gerente tiene además el permiso de ver el contacto.
 */
export type PasoComercio = 'revision' | 'sin_carta' | 'pocos' | 'listo' | 'pausado';
export type ComercioCiudad = {
  id: string;
  nombre: string;
  ciudad: string;
  tipo: string;
  paso: PasoComercio;
  productos: number;
  abierto: boolean;
  registrado: string;
  aprobado: string | null;
  /** Días enteros desde que se aprobó (solo aprobados). */
  dias: number | null;
  recordatorios: number;
  telefono?: string | null;
};
export type ComerciosCiudad = {
  zonas: { id: string; nombre: string }[];
  paraEmpezar: number;
  conContacto: boolean;
  totales: Record<PasoComercio, number>;
  comercios: ComercioCiudad[];
  limitado: boolean;
};

const LIMITE = 500;
const ORDEN: PasoComercio[] = ['sin_carta', 'pocos', 'revision', 'listo', 'pausado'];

export function pasoDelComercio(estado: string, productos: number): PasoComercio {
  if (estado === 'pausado') return 'pausado';
  if (estado !== 'aprobado') return 'revision';
  if (productos === 0) return 'sin_carta';
  return productos < PLATOS_PARA_EMPEZAR ? 'pocos' : 'listo';
}

export async function leerComerciosCiudad(
  db: D1Database,
  a: Pick<QuienOpera, 'id' | 'operador'>,
  o: { alcance: AlcancePermiso; conContacto: boolean; ahora?: Date },
): Promise<ComerciosCiudad> {
  const { zonas } = await zonasDeRegistros(db, a, o.alcance);
  const totales: Record<PasoComercio, number> = {
    sin_carta: 0,
    pocos: 0,
    revision: 0,
    listo: 0,
    pausado: 0,
  };
  const vacio: ComerciosCiudad = {
    zonas,
    paraEmpezar: PLATOS_PARA_EMPEZAR,
    conContacto: o.conContacto,
    totales,
    comercios: [],
    limitado: false,
  };
  if (!zonas.length) return vacio;
  const marcas = zonas.map((_, i) => `?${i + 1}`).join(', ');
  const { results } = await db
    .prepare(
      `SELECT r.id, r.nombre, r.zona_id, r.tipo_comercio, r.estado, r.abierto, r.telefono,
              r.creado_en, r.aprobado_en,
              (SELECT COUNT(*) FROM platos p WHERE p.restaurante_id = r.id AND p.eliminado = 0)
                + (SELECT COUNT(*) FROM catalogo_ofertas ov WHERE ov.comercio_id = r.id) AS productos,
              (SELECT COUNT(*) FROM rezagados_mensajes m WHERE m.usuario_id = u.id
                  AND m.canal = '${CANAL_SIN_CARTA}' AND m.referencia = r.id) AS recordatorios
         FROM restaurantes r JOIN usuarios u ON u.id = r.dueno_id
        WHERE r.zona_id IN (${marcas}) AND r.estado IN ('pendiente', 'aprobado', 'pausado')
          AND u.activo = 1
          AND NOT (COALESCE(u.es_prueba, 0) = 1 OR lower(u.correo) LIKE '%@windoce.com' OR lower(u.nombre) LIKE '%soporte%')
          AND r.zona_id != '${ZONA_REVISION_TIENDAS}'
        ORDER BY (r.estado = 'aprobado') DESC, productos ASC, r.creado_en ASC LIMIT ${LIMITE + 1}`,
    )
    .bind(...zonas.map((z) => z.id))
    .all<{
      id: string;
      nombre: string;
      zona_id: string;
      tipo_comercio: string;
      estado: string;
      abierto: number;
      telefono: string | null;
      creado_en: string;
      aprobado_en: string | null;
      productos: number;
      recordatorios: number;
    }>();
  const nombres = new Map(zonas.map((z) => [z.id, z.nombre]));
  const ahora = (o.ahora ?? new Date()).getTime();
  const comercios = results.slice(0, LIMITE).map((f): ComercioCiudad => {
    const paso = pasoDelComercio(f.estado, Number(f.productos));
    const desde = f.estado === 'aprobado' ? (f.aprobado_en ?? f.creado_en) : null;
    const ms = desde ? Date.parse(`${desde.replace(' ', 'T')}Z`) : NaN;
    return {
      id: f.id,
      nombre: f.nombre,
      ciudad: nombres.get(f.zona_id) ?? '',
      tipo: f.tipo_comercio,
      paso,
      productos: Number(f.productos),
      abierto: f.abierto === 1,
      registrado: f.creado_en,
      aprobado: f.estado === 'aprobado' ? (f.aprobado_en ?? null) : null,
      dias: Number.isFinite(ms) ? Math.max(0, Math.floor((ahora - ms) / 86_400_000)) : null,
      recordatorios: Number(f.recordatorios),
      ...(o.conContacto ? { telefono: f.telefono || null } : {}),
    };
  });
  for (const c of comercios) totales[c.paso] += 1;
  // Primero los que hay que ayudar; dentro de cada grupo, el que lleva más días esperando.
  comercios.sort(
    (x, y) =>
      ORDEN.indexOf(x.paso) - ORDEN.indexOf(y.paso) ||
      (y.dias ?? -1) - (x.dias ?? -1) ||
      x.nombre.localeCompare(y.nombre),
  );
  return { ...vacio, comercios, limitado: results.length > LIMITE };
}
