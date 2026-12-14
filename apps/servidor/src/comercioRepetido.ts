import { SQL_CELULARES_COMERCIO, celularesDeComercio } from './regaloComercio';

/**
 * C-COMERCIO-PARECE-REPETIDO (13 dic 2026, Gerencia tras ver «Villa Recarga» y «El Gocho» dos veces) —
 * todos los países. En la lista de comercios por aprobar, el que comparte un celular con otro negocio
 * (el del dueño o el del negocio, en su forma única) o el mismo nombre en la misma ciudad lleva el aviso
 * «parece repetido» con el otro negocio, para que el equipo lo mire antes de aprobar. Solo lee. Las
 * cuentas de prueba se comparan solo entre ellas. Nada se decide solo: el equipo aprueba o rechaza.
 */
export type Repetido = { id: string; nombre: string; motivo: 'celular' | 'nombre' };

/** El nombre comparable: sin tildes, sin mayúsculas y sin signos («VILLA RECARGA» = «Villa Recarga»). */
export function nombreComercioClave(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

type Fila = {
  id: string;
  nombre: string;
  zona_id: string | null;
  estado: string;
  prueba: number;
  rtel: string | null;
  utel: string | null;
  ucan: string | null;
  pais: string | null;
};

/**
 * Los celulares que cuentan para el aviso: los del negocio y su cuenta, nunca la persona dueña
 * (C-REGALO-COMERCIO-UNA-PERSONA solo vale para el regalo: una persona puede tener varios negocios).
 */
const celularesAviso = (f: Fila) =>
  celularesDeComercio({ ...f, persona_id: null, ptel: null, pcan: null });

/** Los parecidos de cada negocio pedido (solo los que tienen alguno). */
export function buscarRepetidos(ids: readonly string[], todos: readonly Fila[]) {
  const porId = new Map(todos.map((f) => [f.id, f]));
  const datos = todos.map((f) => ({
    f,
    celulares: celularesAviso(f),
    clave: nombreComercioClave(f.nombre),
  }));
  const res = new Map<string, Repetido[]>();
  for (const id of ids) {
    const yo = porId.get(id);
    if (!yo) continue;
    const mios = new Set(celularesAviso(yo));
    const clave = nombreComercioClave(yo.nombre);
    const lista: Repetido[] = [];
    for (const o of datos) {
      if (o.f.id === id || Number(o.f.prueba) !== Number(yo.prueba)) continue;
      if (o.celulares.some((c) => mios.has(c)))
        lista.push({ id: o.f.id, nombre: o.f.nombre, motivo: 'celular' });
      else if (clave && o.clave === clave && o.f.zona_id && o.f.zona_id === yo.zona_id)
        lista.push({ id: o.f.id, nombre: o.f.nombre, motivo: 'nombre' });
    }
    if (lista.length) res.set(id, lista.slice(0, 5));
  }
  return res;
}

/** Lee los negocios (sin los rechazados) y devuelve los parecidos de los pedidos. */
export async function repetidosDeComercios(db: D1Database, ids: readonly string[]) {
  if (!ids.length) return new Map<string, Repetido[]>();
  const { results } = await db
    .prepare(`${SQL_CELULARES_COMERCIO} WHERE r.estado != 'rechazado' LIMIT 5000`)
    .all<Fila>();
  return buscarRepetidos(ids, results);
}
