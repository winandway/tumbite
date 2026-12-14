// C-CAPTURAS-ALMACEN (14 dic 2026, autorizado por Gerencia): sube las capturas de Docs que no caben
// en el paquete del sitio (docs/capturas-almacen/) al almacén de los sitios de YaDominios Cloud, como
// docs-captura/<nombre>.webp. El servidor las sirve en su dirección de siempre, /docs/<nombre>.webp.
// Solo sube las que el sitio todavía no sirve o sirve con otro tamaño (pregunta primero).
// Uso: node scripts/docs/subir-capturas-almacen.mjs [pruebas|produccion]   (sin nada: los dos)
// Las llaves salen del llavero de esta computadora (Acceso para IA de cada sitio); nunca del repo.
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local sobre una carpeta del repo y dos sitios fijos */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const carpeta = join(import.meta.dirname, '..', '..', 'docs', 'capturas-almacen');
const SITIOS = {
  pruebas: { llave: 'yadominios-llave-ia-tumbite-pruebas', web: 'https://staging.tumbite.com' },
  produccion: { llave: 'yadominios-llave-ia-tumbite', web: 'https://divoox.com' },
};
const elegidos = process.argv[2] ? [process.argv[2]] : Object.keys(SITIOS);
const llave = (nombre) => {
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
};
const archivos = readdirSync(carpeta).filter((f) => /^[a-z0-9-]+\.webp$/.test(f));
let fallas = 0;
for (const sitio of elegidos) {
  const s = SITIOS[sitio];
  if (!s) throw new Error(`Sitio desconocido: ${sitio}`);
  const k = llave(s.llave);
  let subidas = 0;
  let yaEstaban = 0;
  for (const f of archivos) {
    const bytes = readFileSync(join(carpeta, f));
    const visto = await fetch(`${s.web}/docs/${f}`, { method: 'HEAD' }).catch(() => null);
    if (visto?.ok && Number(visto.headers.get('content-length')) === bytes.length) {
      yaEstaban++;
      continue;
    }
    let ok = false;
    for (let intento = 1; intento <= 4 && !ok; intento++) {
      // La API admite 120 llamadas por minuto por llave.
      await new Promise((x) => setTimeout(x, 700));
      const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/subir_archivo', {
        method: 'POST',
        headers: { authorization: `Bearer ${k}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          clave: `docs-captura/${f}`,
          tipo: 'image/webp',
          contenido_base64: bytes.toString('base64'),
        }),
      }).catch(() => null);
      const d = r ? await r.json().catch(() => null) : null;
      ok = Boolean(d?.ok);
      if (d?.error === 'demasiadas_llamadas') await new Promise((x) => setTimeout(x, 61_000));
      if (!ok && intento === 4) {
        fallas++;
        console.error(`${sitio}: no se pudo subir ${f}: ${JSON.stringify(d).slice(0, 200)}`);
      }
    }
    if (ok) subidas++;
  }
  console.log(`${sitio}: ${subidas} subidas, ${yaEstaban} ya estaban, de ${archivos.length}`);
}
process.exit(fallas ? 1 : 0);
