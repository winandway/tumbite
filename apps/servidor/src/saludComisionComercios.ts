import {
  COMISION_COMERCIO_POR_DEFECTO,
  comisionQueRige,
  type PoliticaFinanciera,
} from '@tumbite/compartido';
import { ahoraSql, type FilaPolitica, filaAPolitica } from './finanzas/politicas';

/**
 * C-COMISION-VE-POR-DEFECTO (11 dic 2026): pieza del canario. En los países donde Divoox cobra
 * comisión a los comercios (los que tienen comisión por defecto o alguna regla de comercios), toda
 * ciudad con comercios o abierta a registro debe cobrar algo. Si una queda en cero (una regla en 0
 * puesta sin querer, o una ciudad nueva que se escapó), la pieza pasa a rojo y el equipo recibe el
 * aviso. Las ciudades que se dejan sin comisión a propósito (Guayana) no cuentan. Solo lee.
 */
export async function saludComisionComercios(db: D1Database): Promise<'ok' | 'error'> {
  const sinComision = await ciudadesSinComision(db);
  if (!sinComision.length) return 'ok';
  console.error('salud: ciudades con comercios sin comisión', sinComision.join(', '));
  return 'error';
}

/** Las zonas (id) con comercios o abiertas a registro que hoy no cobran comisión de comercios. */
export async function ciudadesSinComision(db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT * FROM politicas_financieras
        WHERE servicio = 'food' AND tipo_cuenta = 'restaurante' AND activa = 1 LIMIT 500`,
    )
    .all<FilaPolitica>();
  const lista = results.map(filaAPolitica).filter((p): p is PoliticaFinanciera => p !== null);
  const paises = new Set([
    ...Object.keys(COMISION_COMERCIO_POR_DEFECTO),
    ...lista.filter((p) => p.pais !== '*' && p.modalidad === 'prepago').map((p) => p.pais),
  ]);
  if (!paises.size) return [];
  const { results: todas } = await db
    .prepare(
      `SELECT id, pais, moneda, activa FROM zonas WHERE pais IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify([...paises]))
    .all<{ id: string; pais: string; moneda: string; activa: number }>();
  // Una zona cerrada cuenta solo si tiene comercios: una búsqueda por el índice `restaurantes_zona_estado`,
  // de una fila como mucho por zona (en una sola consulta, SQLite recorría todos los de la zona).
  const zonas: typeof todas = [];
  for (const z of todas) {
    if (z.activa === 1) zonas.push(z);
    else if (
      await db.prepare('SELECT 1 FROM restaurantes WHERE zona_id = ? LIMIT 1').bind(z.id).first()
    )
      zonas.push(z);
  }
  const en = ahoraSql();
  const faltan: string[] = [];
  for (const z of zonas) {
    const aproposito =
      COMISION_COMERCIO_POR_DEFECTO[z.pais]?.excepto.includes(z.id.trim().toLowerCase()) ?? false;
    if (aproposito) continue;
    // La regla de la ciudad puede estar en la moneda de la zona o en dólares (Venezuela cobra en US$).
    const cobra = [z.moneda, 'USD'].some((moneda) => {
      const r = comisionQueRige(lista, {
        clave: 'comercios',
        pais: z.pais,
        ciudad: z.id,
        moneda,
        en,
      });
      return (
        r.origen === 'automatica' || (r.pb ?? 0) > 0 || (r.origen !== 'ninguna' && r.pb === null)
      );
    });
    if (!cobra) faltan.push(z.id);
  }
  return faltan;
}
