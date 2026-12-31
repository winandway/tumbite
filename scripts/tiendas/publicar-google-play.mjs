// Sube un .aab y lo deja como la versión de PRODUCCIÓN que revisa Google (reemplaza la anterior
// sin aprobar), en una sola edición. Con la cuenta de servicio de la empresa (29 oct 2026).
// Uso: node scripts/tiendas/publicar-google-play.mjs <paquete> <archivo.aab> <nombre-versión>
// CAPTURAS=<carpeta>/Google Play (30 nov 2026): sube también las capturas de celular y tableta de la
// ficha EN LA MISMA edición, para que Google revise la versión y la ficha juntas (dos envíos seguidos
// cancelarían el primero, C-PLAY-NO-CANCELAR). Carpeta con English/ y Español/, cada una con
// Celular/ y Tableta/ (las que arma scripts/marca/fichas-tiendas.mjs). C-FICHA-ES-US-PROPIA: es-US
// toma «Español EE. UU.»; si falta, no se sube nada (nunca las capturas de Latinoamérica).
// FICHA_TEXTOS=1 (16 dic 2026): pone también el nombre, las descripciones y el contacto de
// fichas-google-play.json en la MISMA edición (mismo envío a revisión que la versión).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { anotarVersionSubida } from './alarma-apps-sin-subir.mjs';
import { googlePlay } from './google-play.mjs';
import { IDIOMAS_PLAY } from './idiomasPlay.mjs';
import { notasConVersion, versionDePlay } from './notas-version.mjs';
import { exigirSinFranja } from './sin-franja.mjs';

const [paquete, aab, nombre] = process.argv.slice(2);
if (!paquete || !aab || !nombre) {
  console.error(
    'Uso: node scripts/tiendas/publicar-google-play.mjs <paquete> <archivo.aab> <nombre>',
  );
  process.exit(1);
}
// C-VERSION-SOLA (22 dic 2026): en las tres apps, la versión que usan tres personas pasa a ser la
// MÍNIMA para todos. Con un lanzamiento escalonado, Google Play todavía no se la ofrece al resto y
// quedarían frente a una pantalla de actualizar sin nada que instalar. Por eso las tres van siempre
// al 100 %: FRACCION ya no se acepta.
if (process.env.FRACCION) {
  console.error(
    'FRACCION ya no se usa: la versión pasa a ser la mínima para todos y tiene que salir al 100 % (C-VERSION-SOLA).',
  );
  process.exit(2);
}
// C-PLAY-NO-CANCELAR (30 oct 2026): cada versión nueva CANCELA el envío que Google está revisando y
// la fila vuelve a empezar (las apps Divoox y Driver tenían 9 envíos cancelados así). Mientras una app
// espera su primera aprobación no se sube nada: el candado es ~/.config/tumbite/play-en-revision/<paquete>.
// Se quita a mano cuando Google la aprueba. FORZAR=1 sube igual (solo si Richard lo pide).
const candado = join(homedir(), '.config', 'tumbite', 'play-en-revision', paquete);
if (existsSync(candado) && process.env.FORZAR !== '1') {
  console.error(
    `NO SE SUBE ${paquete}: está en revisión de Google desde ${readFileSync(candado, 'utf8').trim()}. ` +
      'Subir otra versión cancelaría esa revisión. Los cambios esperan a que Google la apruebe.',
  );
  process.exit(3);
}
// C-FRANJA-SOLO-EN-PRUEBAS: nada se sube sin abrir antes la pantalla de entrar de ESTE archivo.
exigirSinFranja(paquete, aab);
// C-VERSION-A-LA-VISTA: las novedades empiezan por el número de versión. Se arman aquí primero para que
// un texto demasiado largo falle antes de subir nada (el número real tiene las mismas cifras o menos).
const textos = { es: process.env.NOTAS_ES, en: process.env.NOTAS_EN };
notasConVersion(versionDePlay(paquete, 99999), textos);
const { pedir, editar } = await googlePlay(paquete);
await editar(async (id) => {
  // YA_SUBIDA=<compilación>: el mismo archivo ya está en Play (por ejemplo en prueba interna) y solo
  // se promueve a producción; Play rechaza subir dos veces la misma compilación. La comprobación de
  // la franja de arriba corre igual sobre el archivo.
  const subido = process.env.YA_SUBIDA
    ? { versionCode: Number(process.env.YA_SUBIDA) }
    : await pedir(`/edits/${id}/bundles`, { subir: true, binario: readFileSync(aab) });
  console.log(
    `${process.env.YA_SUBIDA ? 'ya estaba subida' : 'subido'}: versión ${subido.versionCode}`,
  );
  if (process.env.FICHA_TEXTOS === '1') {
    const todas = JSON.parse(readFileSync(new URL('./fichas-google-play.json', import.meta.url)));
    const { contacto, ...porIdioma } = new Map(Object.entries(todas)).get(paquete) ?? {};
    if (!Object.keys(porIdioma).length) throw new Error(`${paquete}: sin textos de ficha`);
    if (contacto) await pedir(`/edits/${id}/details`, { metodo: 'PATCH', json: contacto });
    const hay = ((await pedir(`/edits/${id}/listings`, { metodo: 'GET' })).listings ?? []).map(
      (l) => l.language,
    );
    for (const [idioma, ficha] of Object.entries(porIdioma))
      for (const i of idioma === 'es-419'
        ? ['es-419', ...['es-ES', 'es-US'].filter((x) => hay.includes(x))]
        : [idioma]) {
        await pedir(`/edits/${id}/listings/${i}`, {
          metodo: 'PUT',
          json: { language: i, ...ficha },
        });
        console.log(`${i} textos de la ficha`);
      }
  }
  if (process.env.CAPTURAS) {
    const pngs = (dir) =>
      existsSync(dir)
        ? readdirSync(dir)
            .filter((n) => n.endsWith('.png'))
            .sort()
            .map((n) => join(dir, n))
        : [];
    const fichas = (await pedir(`/edits/${id}/listings`, { metodo: 'GET' })).listings ?? [];
    for (const { language } of fichas) {
      const idioma = IDIOMAS_PLAY.get(language)?.capturas;
      if (!idioma) continue;
      const celular = pngs(join(process.env.CAPTURAS, idioma, 'Celular'));
      const tableta = pngs(join(process.env.CAPTURAS, idioma, 'Tableta'));
      if (!celular.length) throw new Error(`${language}: no hay capturas de celular`);
      const piezas = {
        phoneScreenshots: celular,
        ...(tableta.length ? { sevenInchScreenshots: tableta, tenInchScreenshots: tableta } : {}),
      };
      for (const [tipo, archivos] of Object.entries(piezas)) {
        await pedir(`/edits/${id}/listings/${language}/${tipo}`, { metodo: 'DELETE' });
        for (const a of archivos)
          await pedir(`/edits/${id}/listings/${language}/${tipo}`, {
            subir: true,
            binario: readFileSync(a),
            tipo: 'image/png',
          });
        console.log(`${language} ${tipo}: ${archivos.length}`);
      }
    }
  }
  await pedir(`/edits/${id}/tracks/production`, {
    metodo: 'PUT',
    json: {
      track: 'production',
      releases: [
        {
          name: nombre,
          // Siempre al 100 % (C-VERSION-SOLA): la versión pasa a ser la mínima para todos.
          status: 'completed',
          versionCodes: [String(subido.versionCode)],
          // Notas de la versión (aprobadas por el auditor), si se pasan: NOTAS_ES y NOTAS_EN.
          releaseNotes: notasConVersion(versionDePlay(paquete, subido.versionCode), textos),
        },
      ],
    },
  });
});
mkdirSync(join(homedir(), '.config', 'tumbite', 'play-en-revision'), { recursive: true });
writeFileSync(candado, `${new Date().toISOString()} versión ${nombre}\n`);
// C-ALARMA-APPS-SIN-SUBIR: queda anotado qué versión y qué commit de main están en revisión.
anotarVersionSubida(paquete, nombre);
console.log(
  `listo: ${paquete} en producción (a revisión de Google); candado puesto hasta que la aprueben`,
);
