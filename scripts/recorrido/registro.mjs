// C-RECORRIDO-TANDAS: lee las líneas que imprime Playwright (reporter «list»). Lo usan con-tiempo.mjs, en
// vivo, y medir-tandas.mjs, sobre el registro guardado en la nube. Puro.

/** «Running 88 tests using 1 worker» → 88 (o null). */
export function totalDePruebas(linea) {
  const m = /Running (\d+) tests? using/.exec(linea);
  return m ? Number(m[1]) : null;
}

/** Una prueba terminada (✓ pasó, ✘ falló, - saltada), o null si la línea es otra cosa. */
export function pruebaTerminada(linea) {
  const m = /([✓✘-])\s+\d+ e2e\/recorrido\/([\w-]+\.spec\.ts):\d+:\d+ › (.+)$/u.exec(linea);
  if (!m) return null;
  // Al final del título va lo que tardó: «(1.5s)», «(115ms)», «(5.0m)».
  return { estado: m[1], archivo: m[2], titulo: m[3].trim().replace(/ \([\d.]+m?s?\)$/, '') };
}
