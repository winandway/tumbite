/**
 * C-SUPERADMIN-SIN-NO-EXISTE (30 nov 2026, Richard abrió /es/panel/agents y vio «Esta página no
 * existe») — todos los países. Las pantallas del superadmin viven bajo su dirección secreta
 * (/panel/<secreta>/agents). Si un admin con sesión abre la dirección corta de una de ellas, se le
 * lleva a la secreta. A nadie más: para ellos la dirección corta sigue sin existir.
 */
export function llevarAlSuperadmin(
  ruta: string,
  base: string | null,
  esPantallaAdmin: (sub: string) => boolean,
  esPantallaComun: (ruta: string) => boolean,
): string | null {
  if (!base || base === '/panel' || ruta.startsWith(`${base}/`) || ruta === base) return null;
  if (!ruta.startsWith('/panel/')) return null;
  if (esPantallaComun(ruta)) return null;
  const sub = ruta.slice('/panel'.length);
  return esPantallaAdmin(sub) ? `${base}${sub}` : null;
}
