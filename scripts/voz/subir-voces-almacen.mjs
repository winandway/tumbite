// C-VOZ-BIENVENIDA (22 dic 2026): sube los audios de los nombres de pila (generados una vez por
// scripts/voz/generar-voces.mjs en ~/Divoox-privado/voz-nombres/) al almacén de los sitios de YaDominios
// Cloud, como voz-nombre/<idioma>/<clave>-<momento>.mp3. El servidor los sirve en /datos/voz/….
// Solo sube los que el sitio todavía no sirve o sirve con otro tamaño (pregunta primero).
// Uso: node scripts/voz/subir-voces-almacen.mjs [pruebas|produccion]   (sin nada: los dos)
// Las llaves salen del llavero de esta computadora (Acceso para IA de cada sitio); nunca del repo.
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local sobre una carpeta fija y dos sitios fijos */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const carpeta = join(homedir(), 'Divoox-privado', 'voz-nombres');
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
const archivos = ['es', 'en'].flatMap((idioma) =>
  readdirSync(join(carpeta, idioma))
    .filter((f) => /^[a-z]{2,20}-(saludo|despedida)\.mp3$/.test(f))
    .map((f) => ({ idioma, f })),
);
let fallas = 0;
for (const sitio of elegidos) {
  const s = SITIOS[sitio];
  if (!s) throw new Error(`Sitio desconocido: ${sitio}`);
  const k = llave(s.llave);
  let subidas = 0;
  let yaEstaban = 0;
  for (const { idioma, f } of archivos) {
    const bytes = readFileSync(join(carpeta, idioma, f));
    const visto = await fetch(`${s.web}/datos/voz/${idioma}/${f}`, { method: 'HEAD' }).catch(
      () => null,
    );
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
          clave: `voz-nombre/${idioma}/${f}`,
          tipo: 'audio/mpeg',
          contenido_base64: bytes.toString('base64'),
        }),
      }).catch(() => null);
      const d = r ? await r.json().catch(() => null) : null;
      ok = Boolean(d?.ok);
      if (d?.error === 'demasiadas_llamadas') await new Promise((x) => setTimeout(x, 61_000));
      if (!ok && intento === 4) {
        fallas++;
        console.error(
          `${sitio}: no se pudo subir ${idioma}/${f}: ${JSON.stringify(d).slice(0, 200)}`,
        );
      }
    }
    if (ok) subidas++;
    if ((subidas + yaEstaban) % 200 === 0)
      console.log(`${sitio}: ${subidas + yaEstaban} de ${archivos.length}`);
  }
  console.log(`${sitio}: ${subidas} subidas, ${yaEstaban} ya estaban, de ${archivos.length}`);
}
process.exit(fallas ? 1 : 0);
