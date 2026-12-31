// C-VERSION-A-LA-VISTA (Richard, 30 dic 2026): la página de Google Play en la web no enseña el número de
// versión. Por eso la primera línea de «Novedades» lo dice siempre, igual que lo lee la persona en la app.
import { readFileSync } from 'node:fs';

const APPS = new Map([
  ['com.windoce.tumbite', 'cliente'],
  ['com.windoce.tumbite.driver', 'repartidor'],
  ['com.windoce.tumbite.restaurants', 'restaurante'],
]);
/** Lo más que admite Google Play en las novedades de un idioma. */
const TOPE = 500;

/** «0.1.249»: la base de app.json con el número de la compilación, como en la app. */
export function versionDePlay(paquete, compilacion) {
  const app = APPS.get(paquete);
  if (!app) throw new Error(`${paquete}: no es una de las tres apps`);
  const { version } = JSON.parse(
    readFileSync(new URL(`../../apps/${app}/app.json`, import.meta.url), 'utf8'),
  ).expo;
  return version.replace(/\.\d+$/, `.${compilacion}`);
}

/** Las novedades de los dos idiomas, con la versión arriba. Sin texto, va solo la versión. */
export function notasConVersion(version, { es, en } = {}) {
  return [
    ['es-419', `Versión ${version}`, es],
    ['en-US', `Version ${version}`, en],
  ].map(([language, linea, texto]) => {
    const limpio = (texto ?? '').trim();
    const text = !limpio || limpio.startsWith(linea) ? limpio || linea : `${linea}\n${limpio}`;
    if (text.length > TOPE)
      throw new Error(`${language}: las novedades pasan de ${TOPE} letras (${text.length})`);
    return { language, text };
  });
}
