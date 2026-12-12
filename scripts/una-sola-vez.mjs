/* eslint-disable security/detect-non-literal-fs-filename -- rutas del paquete que arma este mismo guion */
// C-FUENTES-UNA-VEZ (12 dic 2026, dieta del paquete, orden de Gerencia) — todos los países.
// Las tres apps web del paquete (cliente en /app, Driver en /driver, Merchant en /restaurant) traen
// cada una su copia de las mismas fuentes e íconos de Expo: unos 4 MB repetidos que empujaban el
// paquete contra su tope de 112 MB (C-PAQUETE-TOPE, que no se sube). Aquí, todo archivo de
// <driver|restaurant>/assets/ que tenga EXACTAMENTE los mismos bytes en la misma ruta dentro de
// app/assets/ deja de viajar, y su app lo pide en /app/assets/… (las rutas van absolutas en el
// código exportado). Un archivo con otros bytes, o que solo tiene una app, no se toca.
// Uso: node scripts/una-sola-vez.mjs <carpeta del paquete>
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEXTO = /\.(js|mjs|html|json|css|map|txt|webmanifest)$/;
const posix = (r) => r.split(sep).join('/');

function archivosDe(d) {
  const salida = [];
  if (!existsSync(d)) return salida;
  const recorrer = (x) => {
    for (const n of readdirSync(x)) {
      const r = join(x, n);
      if (statSync(r).isDirectory()) recorrer(r);
      else salida.push(r);
    }
  };
  recorrer(d);
  return salida;
}

/** Deja una sola copia de lo idéntico. Devuelve cuántos archivos quitó y cuántos bytes ahorró. */
export function unaSolaVez(paquete, base = 'app', otras = ['driver', 'restaurant']) {
  let quitados = 0;
  let bytes = 0;
  for (const app of otras) {
    const raiz = join(paquete, app);
    const cambios = [];
    for (const a of archivosDe(join(raiz, 'assets'))) {
      const rel = posix(relative(raiz, a));
      const deBase = join(paquete, base, rel);
      if (!existsSync(deBase)) continue;
      const propio = readFileSync(a);
      if (!propio.equals(readFileSync(deBase))) continue;
      cambios.push([`/${app}/${rel}`, `/${base}/${rel}`, a, propio.length]);
    }
    if (!cambios.length) continue;
    // Primero las referencias (las rutas más largas antes), después se quita el archivo.
    const ordenados = [...cambios].sort((x, y) => y[0].length - x[0].length);
    for (const t of archivosDe(raiz).filter((x) => TEXTO.test(x))) {
      const antes = readFileSync(t, 'utf8');
      let ahora = antes;
      for (const [viejo, nuevo] of ordenados) ahora = ahora.replaceAll(viejo, nuevo);
      if (ahora !== antes) writeFileSync(t, ahora);
    }
    for (const [, , archivo, tam] of cambios) {
      rmSync(archivo);
      quitados += 1;
      bytes += tam;
    }
  }
  return { quitados, bytes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const paquete = process.argv[2];
  if (!paquete) {
    console.error('Uso: node scripts/una-sola-vez.mjs <carpeta del paquete>');
    process.exit(2);
  }
  const { quitados, bytes } = unaSolaVez(paquete);
  console.log(
    `una-sola-vez: ${quitados} archivos repetidos de las apps web dejan de viajar (${(bytes / 1048576).toFixed(2)} MB)`,
  );
}
