/**
 * C-AVISO-CARRO-SIN-CAMIONETA (13 dic 2026): el aviso bajo «Tipo de carro» recomienda la Camioneta
 * para 6 personas solo cuando la cotización la ofrece en esa ciudad. Si no, dice solo la capacidad.
 */
export function avisoCarro(
  t: { avisoCarro: string; avisoCarroSinXl: string },
  opciones: readonly { categoria: string }[] | undefined,
): string {
  return (opciones ?? []).some((o) => o.categoria === 'xl') ? t.avisoCarro : t.avisoCarroSinXl;
}
