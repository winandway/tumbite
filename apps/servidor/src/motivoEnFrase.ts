/**
 * C-MOTIVO-SIN-DOBLE-PUNTO (23 dic 2026, Gerencia) — todos los países. El motivo que escribe una persona
 * («Revisa la referencia.») se mete dentro de una frase que sigue. Si la plantilla le suma su punto,
 * sale «Revisa la referencia..». Esta pieza le quita al motivo su punto final y le pone uno solo; si
 * ya termina en «?», «!», «…» o «...», lo deja como está y no le suma nada.
 */
export function motivoEnFrase(motivo: string): string {
  const t = motivo.trim();
  if (/(?:[?!…]|\.\.\.)$/u.test(t)) return t;
  return `${t.replace(/\.+$/u, '').trimEnd()}.`;
}
