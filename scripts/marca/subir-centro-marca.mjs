// C-CENTRO-MARCA (30 nov 2026): sube el kit del centro de marca (.marca-kit/, lo arma
// generar-centro-marca.mjs) al almacén de los sitios de YaDominios Cloud, como marca-kit/<archivo>.
// El servidor lo sirve en /media/marca/<archivo>. No va en el paquete del sitio (C-PAQUETE-DIETA).
// Sube todo cada vez (los nombres no llevan huella: así un archivo corregido reemplaza al viejo).
// Uso: node scripts/marca/subir-centro-marca.mjs [pruebas|produccion] [prefijo]   (sin nada: los dos)
// Con prefijo sube solo esos archivos (por ejemplo «divoox-qr-» para los QR de las apps).
// Las llaves salen del llavero de esta computadora (Acceso para IA de cada sitio); nunca del repo.
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local sobre una carpeta del repo y dos sitios fijos */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(import.meta.dirname, '..', '..');
const carpeta = join(raiz, '.marca-kit');
const SITIOS = {
  pruebas: { llave: 'yadominios-llave-ia-tumbite-pruebas', web: 'https://staging.tumbite.com' },
  produccion: { llave: 'yadominios-llave-ia-tumbite', web: 'https://divoox.com' },
};
const TIPOS = {
  svg: 'image/svg+xml',
  png: 'image/png',
  pdf: 'application/pdf',
  zip: 'application/zip',
  txt: 'text/plain',
};
const elegidos =
  process.argv[2] && process.argv[2] !== 'todos' ? [process.argv[2]] : Object.keys(SITIOS);

function llave(nombre) {
  for (const op of ['-s', '-a']) {
    try {
      return execFileSync('security', ['find-generic-password', op, nombre, '-w'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch {
      /* se prueba la otra forma de guardarla */
    }
  }
  throw new Error(`No está la llave «${nombre}» en el llavero.`);
}

const archivos = readdirSync(carpeta)
  .filter((a) => !process.argv[3] || a.startsWith(process.argv[3]))
  .sort();
let fallas = 0;
for (const sitio of elegidos) {
  const s = SITIOS[sitio];
  if (!s) throw new Error(`Sitio desconocido: ${sitio}`);
  const k = llave(s.llave);
  let subidas = 0;
  for (const archivo of archivos) {
    const cuerpo = {
      clave: `marca-kit/${archivo}`,
      tipo: TIPOS[archivo.slice(archivo.lastIndexOf('.') + 1)] ?? 'application/octet-stream',
      contenido_base64: readFileSync(join(carpeta, archivo)).toString('base64'),
    };
    let ok = false;
    for (let intento = 1; intento <= 4 && !ok; intento++) {
      // La API admite 120 llamadas por minuto por llave.
      await new Promise((r) => setTimeout(r, 600));
      const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/subir_archivo', {
        method: 'POST',
        headers: { authorization: `Bearer ${k}`, 'content-type': 'application/json' },
        body: JSON.stringify(cuerpo),
      }).catch(() => null);
      const d = r ? await r.json().catch(() => null) : null;
      ok = Boolean(d?.ok);
      if (d?.error === 'demasiadas_llamadas') await new Promise((r) => setTimeout(r, 61_000));
      if (!ok && intento === 4) {
        fallas++;
        console.error(`  ${sitio}: no se pudo subir ${archivo}: ${JSON.stringify(d)}`);
      }
    }
    if (ok) subidas++;
  }
  console.log(`${sitio}: ${subidas} de ${archivos.length} archivos del kit subidos`);
}
if (fallas) process.exit(1);
