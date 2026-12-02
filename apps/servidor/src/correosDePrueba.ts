/**
 * C-SALUD-SIN-CUENTAS-DE-EJEMPLO (2 dic 2026, Gerencia). Los correos de ejemplo y de los guiones
 * automáticos nunca son personas: la salud no los cuenta como reales (pánico sin responsable,
 * aprobados que el reparto no toma), sin tocar la cuenta, que en el sitio de pruebas tiene que
 * comportarse como real para recorrer los flujos. Una sola lista para el SQL.
 */
export const DOMINIOS_DE_PRUEBA = [
  'ejemplo.com',
  'recorrido.test',
  'aceptacion.test',
  'divoox.test',
  'prueba.invalid',
] as const;

/** Condición SQL: el correo `col` NO es de un dominio de prueba. */
export const correoNoDePruebaSql = (col: string) =>
  DOMINIOS_DE_PRUEBA.map((d) => `lower(${col}) NOT LIKE '%@${d}'`).join(' AND ');
