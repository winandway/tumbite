/**
 * C-GUIA-CAPTURA-CON-GUION (6 dic 2026, Gerencia) — todos los países. Toda captura que nombra una guía
 * de la ayuda interna tiene que salir de un guion del repositorio (scripts/ o e2e/). Si no, el día que
 * falta la captura nadie la puede volver a sacar y el guion que sube la ayuda se frena para todos
 * (pasó con «soporte-ticket-cuenta»: la sesión que la nombró ya no estaba).
 *
 * Un guion «saca» la captura `prefijo-resto-<es|en>.webp` si su texto nombra el archivo sin el idioma
 * (`prefijo-resto`), o arma el nombre con el prefijo y una variable (`` `prefijo-${ ``) y nombra el
 * resto como texto (`'resto'`, `"resto"` o `` `resto ``), que es como los guiones arman los nombres en
 * un bucle. Un `'resto'` suelto con el prefijo escrito en otro lado no cuenta.
 */
export function nombreSinIdioma(archivo: string): string {
  return archivo.replace(/\.webp$/, '').replace(/-(es|en)$/, '');
}

/**
 * El guion nombra `base` entero: no vale si sigue otra palabra del nombre (`agentes-super-caja` dentro
 * de `agentes-super-caja-gerente` es otra captura; pasó el 8 dic 2026). Sí vale con `-es`, `-en`,
 * `-${` o cualquier cosa que no siga el nombre.
 */
function nombraEntero(base: string, texto: string): boolean {
  for (let i = texto.indexOf(base); i >= 0; i = texto.indexOf(base, i + 1)) {
    const despues = texto.slice(i + base.length);
    const sigue = /^-([a-z0-9]+)/i.exec(despues);
    if (!sigue || sigue[1] === 'es' || sigue[1] === 'en') return true;
  }
  return false;
}

export function guionSacaCaptura(archivo: string, textoGuion: string): boolean {
  const base = nombreSinIdioma(archivo);
  if (nombraEntero(base, textoGuion)) return true;
  const partes = base.split('-');
  for (let i = 1; i < partes.length; i++) {
    const prefijo = `${partes.slice(0, i).join('-')}-`;
    const resto = partes.slice(i).join('-');
    if (
      textoGuion.includes(`\`${prefijo}\${`) &&
      (textoGuion.includes(`'${resto}'`) ||
        textoGuion.includes(`"${resto}"`) ||
        textoGuion.includes(`\`${resto}`))
    )
      return true;
  }
  return false;
}

/** Las capturas que no tienen guion, dados los textos de todos los guiones. */
export function capturasSinGuion(archivos: Iterable<string>, guiones: readonly string[]): string[] {
  return [...archivos].filter((a) => !guiones.some((g) => guionSacaCaptura(a, g))).sort();
}
