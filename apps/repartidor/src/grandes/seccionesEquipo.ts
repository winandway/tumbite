/**
 * C-FICHA-FALTA (30 nov 2026, orden de Richard por Gerencia) — todos los países. Cómo se reparte la
 * gente en «Mi equipo» del Gerente de Zona: arriba «Pueden trabajar» (luz verde, el MISMO cálculo que
 * la luz del superadmin y el reparto) y abajo «Le falta a mi equipo», solo los pendientes. Quien pasa
 * a verde sale solo de la lista de pendientes y sube. Las solicitudes del modelo viejo van aparte.
 */
export function seccionesEquipo<P extends { puede: boolean; estado: 'miembro' | 'solicitud' }>(
  personas: readonly P[],
) {
  const solicitudes = personas.filter((p) => p.estado === 'solicitud');
  const miembros = personas.filter((p) => p.estado !== 'solicitud');
  return {
    solicitudes,
    pueden: miembros.filter((p) => p.puede),
    pendientes: miembros.filter((p) => !p.puede),
  };
}
