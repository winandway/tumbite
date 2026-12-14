// C-DIBUJO-DEL-SERVIDOR (14 dic 2026, orden de Richard por Gerencia): sube al almacén de los sitios el
// dibujo de cada servicio, el MISMO archivo que trae cada app (la lista vive en
// packages/compartido/src/dibujosServicio.ts), como servicio-dibujo/<app>-<servicio>.<ext>. El servidor
// los entrega en /datos/servicios/dibujo/<app>-<servicio>.<ext>, y las apps los usan primero: un
// servicio nuevo sale con su dibujo aunque la app sea vieja.
// Solo sube lo que el sitio todavía no sirve o sirve con otro tamaño (pregunta primero).
// Uso: node scripts/marca/subir-dibujos-servicio.mjs [pruebas|produccion]   (sin nada: los dos)
// Las llaves salen del llavero de esta computadora (Acceso para IA de cada sitio); nunca del repo.
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local sobre archivos del repo y dos sitios fijos */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(import.meta.dirname, '..', '..');
const fuente = readFileSync(join(raiz, 'packages/compartido/src/dibujosServicio.ts'), 'utf8');
// La lista se lee del archivo de compartido (una sola verdad): «servicio: 'apps/…'» dentro de cada app.
const dibujos = [];
for (const app of ['driver', 'cliente']) {
  const desde = fuente.indexOf(`\n  ${app}: {`);
  const bloque = desde < 0 ? '' : fuente.slice(desde, fuente.indexOf('\n  },', desde));
  for (const [, id, ruta] of bloque.matchAll(/\n\s+(\w+): '([^']+)'/g)) {
    const ext = ruta.endsWith('.png') ? 'png' : 'webp';
    dibujos.push({ archivo: `${app}-${id}.${ext}`, ruta, tipo: `image/${ext}` });
  }
}
if (dibujos.length < 10) throw new Error('No se pudo leer la lista de dibujos de compartido.');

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
let fallas = 0;
for (const sitio of elegidos) {
  const s = SITIOS[sitio];
  if (!s) throw new Error(`Sitio desconocido: ${sitio}`);
  const k = llave(s.llave);
  let subidas = 0;
  let yaEstaban = 0;
  for (const d of dibujos) {
    const bytes = readFileSync(join(raiz, d.ruta));
    const url = `${s.web}/datos/servicios/dibujo/${d.archivo}`;
    const visto = await fetch(url, { method: 'HEAD' }).catch(() => null);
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
          clave: `servicio-dibujo/${d.archivo}`,
          tipo: d.tipo,
          contenido_base64: bytes.toString('base64'),
        }),
      }).catch(() => null);
      const res = r ? await r.json().catch(() => null) : null;
      ok = Boolean(res?.ok);
      if (res?.error === 'demasiadas_llamadas') await new Promise((x) => setTimeout(x, 61_000));
      if (!ok && intento === 4) {
        fallas++;
        console.error(
          `${sitio}: no se pudo subir ${d.archivo}: ${JSON.stringify(res).slice(0, 200)}`,
        );
      }
    }
    if (ok) subidas++;
  }
  console.log(`${sitio}: ${subidas} subidos, ${yaEstaban} ya estaban, de ${dibujos.length}`);
}
process.exit(fallas ? 1 : 0);
