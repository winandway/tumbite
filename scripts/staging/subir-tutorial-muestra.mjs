#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion de la Mac del equipo: archivos que se pasan a mano y un solo sitio fijo */
// C-TUTORIALES-VIDEO (13 dic 2026): pone un video tutorial de MUESTRA en el sitio de pruebas, para
// probar el reproductor, el banner y Docs antes de que lleguen los videos de verdad. Solo pruebas:
// en producción los videos se suben desde el panel («Videos tutoriales»), que los revisa por dentro.
// Sube el MP4 (y la carátula) al almacén con los mismos nombres que usa el servidor y escribe su fila.
// Uso: node scripts/staging/subir-tutorial-muestra.mjs <tutorial> <es|en> <video.mp4> [portada.jpg]
// La llave sale del llavero de esta computadora (Acceso para IA del sitio de pruebas); nunca del repo.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const SITIO = { llave: 'yadominios-llave-ia-tumbite-pruebas', web: 'https://staging.tumbite.com' };
const TUTORIALES = ['request-a-moto', 'order-a-product', 'driver-first-trip'];
const [tutorial, idioma, video, portada] = process.argv.slice(2);
if (!TUTORIALES.includes(tutorial) || !['es', 'en'].includes(idioma) || !video) {
  console.error(
    `Uso: node scripts/staging/subir-tutorial-muestra.mjs <${TUTORIALES.join('|')}> <es|en> <video.mp4> [portada.jpg]`,
  );
  process.exit(2);
}

function llave() {
  for (const op of ['-s', '-a']) {
    try {
      return execFileSync('security', ['find-generic-password', op, SITIO.llave, '-w'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch {
      /* se prueba la otra forma de guardarla */
    }
  }
  throw new Error(`No está la llave «${SITIO.llave}» en el llavero.`);
}
const k = llave();
async function api(ruta, cuerpo) {
  const r = await fetch(`https://yapanel.yadominios.com/api/sitio/v1/${ruta}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${k}`, 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ok) throw new Error(`${ruta}: ${r.status} ${JSON.stringify(d).slice(0, 200)}`);
  return d;
}
const huella = (b) => createHash('sha256').update(b).digest('hex').slice(0, 8);
async function subir(nombre, bytes, tipo) {
  await api('subir_archivo', {
    clave: `tutoriales/${nombre}`,
    tipo,
    contenido_base64: bytes.toString('base64'),
  });
  const visto = await fetch(`${SITIO.web}/media/tutoriales/${nombre}`, { method: 'HEAD' });
  if (!visto.ok) throw new Error(`${nombre} no quedó en el almacén (${visto.status}).`);
}

const bytes = readFileSync(video);
if (bytes.byteLength > 8 * 1024 * 1024) throw new Error('El video pasa de 8 MB.');
const nombre = `${tutorial}-${idioma}-${huella(bytes)}.mp4`;
await subir(nombre, bytes, 'video/mp4');
let nombrePortada = null;
if (portada) {
  const b = readFileSync(portada);
  const ext = portada.endsWith('.png') ? 'png' : portada.endsWith('.webp') ? 'webp' : 'jpg';
  nombrePortada = `${tutorial}-${idioma}-${huella(b)}.${ext}`;
  await subir(nombrePortada, b, ext === 'jpg' ? 'image/jpeg' : `image/${ext}`);
}
await api('consultar_base', {
  sql: `INSERT INTO tutoriales_videos (tutorial, idioma, archivo, portada, bytes, segundos, ancho, alto, subido_por)
        VALUES (?, ?, ?, ?, ?, 30, 480, 854, 'muestra')
        ON CONFLICT (tutorial, idioma) DO UPDATE SET archivo = excluded.archivo, portada = excluded.portada,
          bytes = excluded.bytes, segundos = excluded.segundos, ancho = excluded.ancho, alto = excluded.alto,
          subido_por = excluded.subido_por, subido_en = datetime('now')`,
  params: [tutorial, idioma, nombre, nombrePortada, bytes.byteLength],
});
console.log(`Listo en pruebas: ${SITIO.web}/media/tutoriales/${nombre}`);
