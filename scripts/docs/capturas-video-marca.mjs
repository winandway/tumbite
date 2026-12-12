// Capturas horizontales (1920×1080) del centro de marca para el video tutorial de marca (12 dic 2026,
// encargo de Richard por Gerencia). Salen numeradas en el orden del tutorial, en español.
// Antes: el panel corriendo (npm run dev -w @tumbite/panel). Los archivos del kit (/media/marca/) se
// leen del sitio en vivo, que es donde están; nada se copia al repositorio.
// En pantalla no va ninguna marca ajena: se esconde el renglón pequeño de la tienda en cada QR.
// Uso: node scripts/docs/capturas-video-marca.mjs [http://localhost:5173]
import { chromium } from '@playwright/test';
import { homedir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:5173';
const salida = join(
  homedir(),
  'Documents',
  'Entregas',
  'Divoox',
  'camisa-oficial',
  'capturas-para-video',
);
const KIT_EN_VIVO = 'https://divoox.com';

const navegador = await chromium.launch();
const contexto = await navegador.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  locale: 'es-US',
});
await contexto.route('**/media/marca/**', async (ruta) => {
  const direccion = new URL(ruta.request().url());
  const respuesta = await contexto.request.get(`${KIT_EN_VIVO}${direccion.pathname}`);
  await ruta.fulfill({ response: respuesta });
});
const pagina = await contexto.newPage();

let numero = 0;
async function foto(nombre) {
  numero += 1;
  const archivo = `${String(numero).padStart(2, '0')}-${nombre}.png`;
  await pagina.screenshot({ path: join(salida, archivo) });
  console.log(`  ${archivo}`);
}
const imagenesListas = () =>
  pagina.waitForFunction(() =>
    [...globalThis.document.images].every((i) => i.complete && i.naturalWidth > 0),
  );
// Deja el elemento a `margen` píxeles del borde de arriba, sin animación.
async function subir(localizador, margen = 110) {
  await localizador.evaluate((el, m) => {
    const y = el.getBoundingClientRect().top + globalThis.scrollY - m;
    globalThis.scrollTo({ top: Math.max(0, y), behavior: 'instant' });
  }, margen);
  await pagina.waitForTimeout(400);
}
const fuera = async () => {
  await pagina.mouse.move(4, 400);
  await pagina.waitForTimeout(300);
};

// 1 · Cómo se llega: la portada y el enlace del pie.
await pagina.goto(`${base}/es`);
await pagina.waitForLoadState('networkidle');
// Si la portada abre un anuncio propio encima, se cierra como lo haría la persona.
const cerrarAnuncio = pagina.locator('[data-testid="anuncio-interno-cerrar"]');
await cerrarAnuncio.waitFor({ timeout: 4000 }).then(
  () => cerrarAnuncio.click(),
  () => {},
);
await pagina.waitForTimeout(400);
await foto('portada-del-sitio');
const enlace = pagina.locator('footer a[href$="/brand"]').first();
await enlace.scrollIntoViewIfNeeded();
await pagina.evaluate(() =>
  globalThis.scrollTo({ top: globalThis.document.body.scrollHeight, behavior: 'instant' }),
);
await pagina.waitForTimeout(500);
await enlace.hover();
await pagina.waitForTimeout(300);
await foto('enlace-centro-de-marca-en-el-pie');

// 2 · Para qué sirve.
await enlace.click();
await pagina.waitForSelector('[data-testid="centro-marca"]');
await pagina.addStyleTag({
  content: '.marca-qr-paquete,[data-testid="marca-qr"]>p{visibility:hidden!important}',
});
await imagenesListas();
await pagina.evaluate(() => globalThis.scrollTo({ top: 0, behavior: 'instant' }));
await fuera();
await foto('pagina-de-marca-para-que-sirve');

// 3 · Qué partes se pueden usar.
const secciones = pagina.locator('[data-testid="centro-marca"] > section.ld-seccion');
const seccionCon = (clase) => secciones.filter({ has: pagina.locator(`ul.${clase}`) }).first();
const logos = seccionCon('marca-logo');
await subir(logos, 40);
await foto('partes-logotipo');
await subir(seccionCon('marca-isotipo'), 60);
await foto('partes-isotipo-y-emblemas-de-las-apps');

// 4 · El modelo de camisa: pecho, giro y espalda.
const camisa = pagina.locator('[data-testid="marca-camisa"]');
const escena = pagina.locator('[data-testid="camisa-escena"]');
await subir(camisa, 90);
await fuera();
await foto('camisa-pecho');
// Dos cuadros exactos del giro: la misma vuelta de la página, detenida a 55 y a 125 grados.
const cuadro = (grados) =>
  pagina.evaluate((g) => {
    const giro = globalThis.document.querySelector('.camisa-giro');
    giro.style.transition = g === null ? '' : 'none';
    giro.style.transform = g === null ? '' : `rotateY(${g}deg)`;
  }, grados);
await cuadro(55);
await foto('camisa-girando-1');
await escena.hover();
await cuadro(125);
await foto('camisa-girando-2');
await cuadro(null);
await pagina.waitForTimeout(1100);
await foto('camisa-espalda');
await fuera();
await pagina.waitForTimeout(900);

// 5 · La descarga del modelo de camisa.
await pagina.hover('[data-testid="camisa-todo"]');
await pagina.waitForTimeout(300);
await foto('camisa-boton-de-descarga');
await fuera();

// 6 y 7 · El logo en vector y en PNG.
await subir(logos, 40);
const formatos = logos.locator('.marca-formatos').first();
await formatos.locator('a', { hasText: 'SVG' }).hover();
await pagina.waitForTimeout(300);
await foto('descargar-logo-en-vector-SVG');
await formatos.locator('a', { hasText: 'PNG' }).hover();
await pagina.waitForTimeout(300);
await foto('descargar-logo-en-PNG');
await fuera();

// 8 · Los QR de las tres apps y su descarga.
const qr = pagina.locator('[data-testid="marca-qr"]');
await subir(qr, 90);
await foto('qr-de-las-tres-apps');
const paquete = qr.locator('.marca-paquetes a');
await paquete.hover();
await pagina.waitForTimeout(300);
await foto('qr-descarga');
await fuera();

// 9 · Para un diseño propio: los colores y lo que sí y lo que no.
await subir(pagina.locator('ul.marca-colores').locator('xpath=ancestor::section[1]'), 220);
await foto('diseno-propio-colores');
await subir(pagina.locator('.marca-sino').locator('xpath=ancestor::section[1]'), 50);
await foto('diseno-propio-que-si-y-que-no');

await navegador.close();
console.log(`${numero} capturas en ${salida}`);
