// C-PRE-ENTREGA (15 dic 2026): el cruce de esquema que usan la prueba permanente de la compuerta y
// `npm run pre-entrega`. Una sola pieza, para que las dos digan lo mismo.
import { columnasDelEsquema } from './generar-columnas.mjs';

/**
 * Las columnas que el cambio AGREGÓ a una tabla que ya existía en `schemaBase` (el schema.sql de
 * origin/main, o sea lo que ya corre en producción) y que no están en `migradas` (el conjunto
 * «tabla.columna» de COLUMNAS de esquema.ts). schema.sql solo hace CREATE IF NOT EXISTS: una columna
 * nueva en una tabla ya creada no llega a ninguna base si no tiene su migración, y el semáforo frena
 * TODAS las publicaciones (1 dic y 15 dic 2026: gerente_contacto.atiende_operador_id).
 * Una tabla NUEVA no cuenta: nace completa con su CREATE.
 */
export function columnasSinMigrar(schemaNuevo, schemaBase, migradas) {
  const nuevo = columnasDelEsquema(schemaNuevo);
  // Por entradas, no por índice: un nombre raro nunca llega a una propiedad heredada del objeto.
  const base = new Map(Object.entries(columnasDelEsquema(schemaBase)));
  const faltan = [];
  for (const [tabla, cols] of Object.entries(nuevo)) {
    const antes = base.get(tabla);
    if (!antes) continue;
    for (const c of cols)
      if (!antes.includes(c) && !migradas.has(`${tabla}.${c}`)) faltan.push(`${tabla}.${c}`);
  }
  return faltan;
}
