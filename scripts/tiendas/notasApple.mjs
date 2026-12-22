// C-NOTAS-APPLE-SIN-CLAVES (22 dic 2026, auditor de tiendas): piezas puras de las notas para el
// revisor de Apple. Las cuentas de revisión viven en ~/.config/tumbite/revisores-tiendas (correo,
// clave y rol separados por tabulador), nunca en el repositorio. La clave va SOLO en los campos de
// acceso de Apple; el texto de las notas lleva a lo sumo el correo.

/** Lee el archivo de revisores: rol → { correo, clave }. Ignora líneas vacías y comentarios. */
export function leerCuentasRevision(texto) {
  return new Map(
    texto
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('#'))
      .map((l) => l.split('\t'))
      .map(([correo, clave, rol]) => [rol, { correo, clave }]),
  );
}

/** Roles cuya clave aparece escrita en el texto (vacío = la nota se puede mandar). */
export function clavesEnTexto(texto, cuentas) {
  return [...cuentas.entries()]
    .filter(([, c]) => c.clave && c.clave.length >= 4 && texto.includes(c.clave))
    .map(([rol]) => rol);
}
