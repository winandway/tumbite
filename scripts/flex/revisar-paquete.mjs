#!/usr/bin/env node
/**
 * C-DOMINIO-DIVISIONES (22 dic 2026, Richard por Gerencia): el panel de empresas de Divoox Flex es
 * software aparte y su paquete no lleva nada del equipo de Divoox. Después de armar, se revisa el
 * paquete: ninguna ruta del equipo (/datos/admin…, el equipo interno, la dirección del superadmin), la
 * API apunta a divoox.com y el sitio no se deja indexar. Si algo falla, el armado sale en rojo.
 *
 * Uso: node scripts/flex/revisar-paquete.mjs <carpeta del paquete> [--sin-direccion]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Marcas que solo existen en el código del equipo. */
export const MARCAS_DEL_EQUIPO = [
  /\/datos\/admin\b/,
  /\/datos\/equipo-interno\b/,
  /\/datos\/panel\/avisos\b/,
  /\/panel\/control-/,
];

function archivos(dir) {
  return readdirSync(dir).flatMap((n) => {
    const r = join(dir, n);
    return statSync(r).isDirectory() ? archivos(r) : [r];
  });
}

/** Lista lo que está mal en el paquete (vacía = todo bien). */
export function revisarPaquete(dir, { exigirDireccion = true } = {}) {
  const fallas = [];
  if (!existsSync(join(dir, 'index.html'))) return ['falta index.html'];
  const js = archivos(dir).filter((f) => f.endsWith('.js'));
  if (!js.length) fallas.push('el paquete no tiene JavaScript');
  let conDireccion = false;
  for (const f of js) {
    const texto = readFileSync(f, 'utf8');
    for (const m of MARCAS_DEL_EQUIPO)
      if (m.test(texto)) fallas.push(`${f.slice(dir.length + 1)} lleva una ruta del equipo (${m})`);
    if (texto.includes('https://divoox.com')) conDireccion = true;
  }
  if (exigirDireccion && !conDireccion)
    fallas.push('la API no apunta a https://divoox.com (falta VITE_DATOS_URL al armar)');
  // La pieza mínima del sitio aparte: está, y no toca ninguna base, almacén ni clave.
  const pieza = join(dir, '_worker.js');
  if (!existsSync(pieza)) fallas.push('falta _worker.js (las direcciones del panel darían 404)');
  else if (/env\.(DB|BUCKET)\b|\/datos\/admin/.test(readFileSync(pieza, 'utf8')))
    fallas.push('_worker.js toca la base, el almacén o la API del equipo');
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  if (!/noindex/.test(html)) fallas.push('index.html no dice noindex');
  const robots = existsSync(join(dir, 'robots.txt'))
    ? readFileSync(join(dir, 'robots.txt'), 'utf8')
    : '';
  if (!/Disallow: \/\s*$/m.test(robots)) fallas.push('robots.txt no cierra el sitio');
  return fallas;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('Uso: node scripts/flex/revisar-paquete.mjs <carpeta> [--sin-direccion]');
    process.exit(2);
  }
  const fallas = revisarPaquete(dir, {
    exigirDireccion: !process.argv.includes('--sin-direccion'),
  });
  if (fallas.length) {
    for (const f of fallas) console.error(`✖ ${f}`);
    process.exit(1);
  }
  console.log('Paquete del panel de empresas: sin piezas del equipo, apunta a divoox.com.');
}
