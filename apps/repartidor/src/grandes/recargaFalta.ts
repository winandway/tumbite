/**
 * C-RECARGA-MONTO-CLARO: qué le falta a la recarga antes de poder enviarla, dicho con palabras. La
 * casilla del monto queda arriba, fuera de la vista de quien toca «Enviar»: decir solo «Desde $2,00
 * hasta $100,00» no explicaba que faltaba escribirlo.
 */
export type FaltaMonto = 'vacio' | 'bajo' | 'alto' | null;

export function faltaDelMonto(
  monto: string,
  centavos: number,
  minimo: number,
  maximo: number,
): FaltaMonto {
  if (!monto.trim()) return 'vacio';
  if (!Number.isSafeInteger(centavos) || centavos < minimo) return 'bajo';
  return centavos > maximo ? 'alto' : null;
}

export function avisoDelMonto(
  falta: Exclude<FaltaMonto, null>,
  minimo: string,
  maximo: string,
  en: boolean,
): string {
  if (falta === 'vacio')
    return en
      ? `The amount is missing. Enter how many dollars you are topping up, from ${minimo} up to ${maximo}.`
      : `Falta el monto. Escribe cuántos dólares recargas, desde ${minimo} hasta ${maximo}.`;
  if (falta === 'bajo')
    return en
      ? `The minimum top-up in your city is ${minimo}. Enter the amount in dollars.`
      : `La recarga mínima en tu ciudad es de ${minimo}. Escribe el monto en dólares.`;
  return en
    ? `The most you can top up right now is ${maximo}. Enter the amount in dollars, not in bolívares.`
    : `Lo más que puedes recargar ahora es ${maximo}. Escribe el monto en dólares, no en bolívares.`;
}
