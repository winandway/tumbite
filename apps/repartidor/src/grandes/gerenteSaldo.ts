/**
 * C-GERENTE-SIN-SALDO-EN-EEUU (16 dic 2026, auditor de tiendas; cada país es su sistema): en Estados
 * Unidos el conductor cobra por Stripe Connect y no compra saldo prepago
 * (docs/REQUISITO-MONETIZACION-PREPAGO-MULTISERVICIO.md), así que su Gerente no «le vende saldo».
 * En los demás países sí.
 */
export function vendeSaldoEn(pais: string | null | undefined): boolean {
  return (pais ?? '').toUpperCase() !== 'US';
}
