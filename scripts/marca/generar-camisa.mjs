// C-CAMISA-OFICIAL (12 dic 2026, orden de Richard): agrega al kit del centro de marca (.marca-kit/) la
// camisa oficial (camisa.mjs), sin rehacer el resto del kit:
//   - el arte del frente (en español y en inglés) y el de la espalda, en SVG, PDF (vector) y PNG sin
//     fondo a 300 ppp;
//   - la vista de la camisa de frente y de espalda (lo que la página voltea);
//   - la hoja de medidas, posición y colores, en español y en inglés (PDF horizontal);
//   - divoox-camisa-oficial.zip con todo lo de la imprenta, y sus entradas en centroMarcaArchivos.json;
//   - en camisa-opciones/, fuera del kit público, la otra opción del pecho (logo sobre placa blanca).
// Nada de esto va en el paquete del sitio (C-PAQUETE-DIETA): se sirve del almacén, en /media/marca/.
// Después: node scripts/marca/comprobar-camisa.mjs
//          node scripts/marca/subir-centro-marca.mjs <sitio|todos> divoox-camisa-
// (generar-centro-marca.mjs, al rehacer el kit entero, también la arma.)
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local sobre carpetas fijas del repo */
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  ESPALDA,
  FRENTE,
  IDIOMAS,
  NEGRO,
  PECHOS,
  ROJO,
  arteEspalda,
  arteFrente,
  nombres,
  svgArte,
  svgVista,
} from './camisa.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const MANIFIESTO = join(RAIZ, 'apps/panel/src/sitio/centroMarcaArchivos.json');
const PPP = 300;

const cm = (mm, idioma) => {
  const v = (mm / 10).toFixed(1).replace(/\.0$/, '');
  return idioma === 'es' ? v.replace('.', ',') : v;
};
const pulgadas = (mm) => (mm / 25.4).toFixed(1);
/** «28 cm» en español; «28 cm (11.0 in)» en inglés. */
const medida = (mm, idioma) =>
  idioma === 'es' ? `${cm(mm, idioma)} cm` : `${cm(mm, idioma)} cm (${pulgadas(mm)} in)`;

const T = {
  es: {
    titulo: 'Camisa oficial Divoox',
    sub: 'Hoja de medidas, posición y colores para la imprenta',
    frente: 'Frente',
    espalda: 'Espalda',
    pieza: 'Pieza',
    mide: 'Mide',
    va: 'Dónde va',
    logo: 'Logo Divoox en blanco',
    centradoPecho: (d) => `Centrado en el pecho, ${d} debajo del cuello.`,
    frase: 'Frase',
    fraseMide: (a, l) => `${a} de ancho. Letras de ${l} de alto.`,
    fraseVa: (d) => `Centrada, ${d} debajo del logo.`,
    tresQr: 'Los tres QR de las apps',
    tresQrMide: (a, h, c, s) =>
      `Cada tarjeta, ${a} × ${h}. El código mide ${c}. Entre tarjetas, ${s}.`,
    tresQrVa: (d, t) => `Centrados, ${d} debajo de la frase. El bloque mide ${t} de ancho.`,
    web: 'divoox.com',
    webMide: (a, l) => `${a} de ancho. Letras de ${l} de alto.`,
    webVa: (d) => `Centrado, ${d} debajo de los QR.`,
    franjas: 'Tres franjas verticales',
    franjasMide: (r, b, s, t) =>
      `Roja al centro, ${r} de ancho. Una blanca a cada lado, ${b}. Entre franjas, ${s} de tela. El grupo mide ${t} de ancho.`,
    franjasVa: (d, a, b) =>
      `Centradas en la espalda. Empiezan ${d} debajo del cuello: un tramo de ${a} arriba del logo y otro de ${b} debajo.`,
    logoEspalda: 'Logo Divoox en blanco',
    logoEspaldaVa: (d) => `Centrado, cortando las franjas. Deja ${d} de tela arriba y abajo.`,
    colores: 'Colores exactos',
    color: ['Rojo Divoox', 'Negro', 'Blanco'],
    usoColor: [
      'La franja ancha de la espalda. Los dos puntos del logo. Las tarjetas de los QR.',
      'La tela de la camisa. Siempre negra.',
      'El logo, las dos franjas finas, la frase, divoox.com y la placa de cada QR.',
    ],
    prenda: 'La prenda',
    prendaTexto:
      'Camisa negra de manga larga, cuello redondo. Es una sola: no hay versión en otro color. Se hace igual en sublimación completa o estampando el arte sobre una camisa negra ya hecha.',
    reglas: 'Para que salga bien',
    regla: [
      'Usa los archivos tal cual: no estires el logo, no cambies los colores y no lo redibujes.',
      'El QR se imprime a 5 cm o más. Más pequeño, la cámara del celular no lo lee.',
      'Deja la placa blanca detrás de cada QR: sin ella, sobre la tela negra no se lee.',
      'Antes de hacer todas las camisas, imprime una y prueba los QR con un celular.',
      'Las medidas son para talla M. En otras tallas se mantienen las distancias al cuello y al ruedo.',
    ],
    archivos: 'Los archivos',
    archivo: [
      'SVG y PDF: vectores, a tamaño real. Son los que pide la imprenta.',
      'PNG: sin fondo, a 300 ppp y tamaño real, para estampar directo.',
      'El arte del frente y el de la espalda ya traen cada pieza en su lugar.',
    ],
    nota: 'Los colores van en HEX y RGB, que son los que declara el Manual de Marca de Divoox.',
    pie: 'Divoox es una marca de Windoce, LLC. divoox.com/es/brand',
    pagina: (n) => `Página ${n} de 2`,
  },
  en: {
    titulo: 'Official Divoox shirt',
    sub: 'Size, placement and color sheet for the print shop',
    frente: 'Front',
    espalda: 'Back',
    pieza: 'Piece',
    mide: 'Size',
    va: 'Placement',
    logo: 'Divoox logo in white',
    centradoPecho: (d) => `Centered on the chest, ${d} below the collar.`,
    frase: 'Tagline',
    fraseMide: (a, l) => `${a} wide. Letters ${l} tall.`,
    fraseVa: (d) => `Centered, ${d} below the logo.`,
    tresQr: 'The three app QR codes',
    tresQrMide: (a, h, c, s) =>
      `Each card: ${a} × ${h}. The code itself measures ${c}. Between cards: ${s}.`,
    tresQrVa: (d, t) => `Centered, ${d} below the tagline. The block is ${t} wide.`,
    web: 'divoox.com',
    webMide: (a, l) => `${a} wide. Letters ${l} tall.`,
    webVa: (d) => `Centered, ${d} below the QR codes.`,
    franjas: 'Three vertical stripes',
    franjasMide: (r, b, s, t) =>
      `Red in the center, ${r} wide. One white stripe on each side, ${b}. Between stripes: ${s} of fabric. The group is ${t} wide.`,
    franjasVa: (d, a, b) =>
      `Centered on the back. They start ${d} below the collar: a ${a} run above the logo and a ${b} run below it.`,
    logoEspalda: 'Divoox logo in white',
    logoEspaldaVa: (d) =>
      `Centered, cutting across the stripes. Leave ${d} of fabric above and below.`,
    colores: 'Exact colors',
    color: ['Divoox Red', 'Black', 'White'],
    usoColor: [
      'The wide stripe on the back. The two dots of the logo. The QR cards.',
      'The fabric of the shirt. Always black.',
      'The logo, the two thin stripes, the tagline, divoox.com and the plate behind each QR.',
    ],
    prenda: 'The garment',
    prendaTexto:
      'Black long-sleeve shirt, crew neck. There is only one: no version in another color. It works the same with full sublimation or by printing the artwork on a ready-made black shirt.',
    reglas: 'To get it right',
    regla: [
      'Use the files as they are: don’t stretch the logo, change its colors or redraw it.',
      'Print the QR code at 5 cm (2 in) or larger. Smaller than that, phone cameras can’t read it.',
      'Keep the white plate behind each QR code: without it, it can’t be read on black fabric.',
      'Before making every shirt, print one and test the QR codes with a phone.',
      'Sizes are for a size M. On other sizes, keep the distances to the collar and the hem.',
    ],
    archivos: 'The files',
    archivo: [
      'SVG and PDF: vectors, at real size. These are what the print shop asks for.',
      'PNG: no background, 300 dpi at real size, for direct printing.',
      'The front and back artwork already have each piece in its place.',
    ],
    nota: 'Colors are given in HEX and RGB, as declared in the Divoox Brand Manual.',
    pie: 'Divoox is a trademark of Windoce, LLC. divoox.com/brand',
    pagina: (n) => `Page ${n} of 2`,
  },
};

const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(' / ');

/** Un número dentro de un círculo rojo, sobre la vista, para atarlo a su renglón de la tabla. */
const marca = (n, x, y) =>
  `<circle cx="${x}" cy="${y}" r="21" fill="${ROJO}" stroke="#FFFFFF" stroke-width="4"/><text x="${x}" y="${y + 9}" text-anchor="middle" font-family="Poppins, sans-serif" font-weight="700" font-size="26" fill="#FFFFFF">${n}</text>`;

/** La hoja de medidas: dos páginas carta horizontales. */
function hojaMedidas(idioma) {
  const t = T[idioma];
  const f = arteFrente(idioma).medidas;
  const e = arteEspalda().medidas;
  const m = (mm) => medida(mm, idioma);
  const filas = [
    [1, t.logo, `${m(FRENTE.logo)} × ${m(f.logoAlto)}`, t.centradoPecho(m(FRENTE.bajoCuello))],
    [2, t.frase, t.fraseMide(m(FRENTE.frase), m(f.fraseLetra)), t.fraseVa(m(FRENTE.bajoLogo))],
    [
      3,
      t.tresQr,
      t.tresQrMide(m(FRENTE.tarjeta), m(f.tarjetaAlto), m(f.codigo), m(f.separacion)),
      t.tresQrVa(m(16), m(FRENTE.ancho)),
    ],
    [4, t.web, t.webMide(m(f.webAncho), m(f.webLetra)), t.webVa(m(16))],
    [
      5,
      t.franjas,
      t.franjasMide(m(ESPALDA.roja), m(ESPALDA.blanca), m(ESPALDA.separacion), m(e.franjas)),
      t.franjasVa(m(ESPALDA.bajoCuello), m(ESPALDA.arriba), m(e.abajo)),
    ],
    [6, t.logoEspalda, `${m(ESPALDA.logo)} × ${m(e.logoAlto)}`, t.logoEspaldaVa(m(ESPALDA.aire))],
  ];
  const vista = (lado, marcas) =>
    svgVista(lado, idioma, { marcas }).replace(/ width="920" height="880"/, '');
  const frente = vista(
    'frente',
    marca(1, 690, 260) + marca(2, 680, 338) + marca(3, 680, 412) + marca(4, 610, 490),
  );
  const espalda = vista('espalda', marca(5, 590, 520) + marca(6, 700, 306));
  const tabla = (desde, hasta) =>
    `<table><thead><tr><th></th><th>${t.pieza}</th><th>${t.mide}</th><th>${t.va}</th></tr></thead><tbody>${filas
      .slice(desde, hasta)
      .map(
        ([n, a, b, c]) =>
          `<tr><td><span class="n">${n}</span></td><td><b>${a}</b></td><td>${b}</td><td>${c}</td></tr>`,
      )
      .join('')}</tbody></table>`;
  const colores = [ROJO, NEGRO, '#FFFFFF']
    .map(
      (hex, i) =>
        `<li><span class="muestra" style="background:${hex}"></span><div><b>${t.color[i]}</b><code>HEX ${hex}</code><code>RGB ${rgb(hex)}</code><p>${t.usoColor[i]}</p></div></li>`,
    )
    .join('');
  const lista = (items) => `<ul class="lista">${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
  const cabeza = (n) =>
    `<header><div><h1>${t.titulo}</h1><p>${t.sub}</p></div><span>${t.pagina(n)}</span></header>`;
  return `<style>
    @page { size: 11in 8.5in; margin: 0 }
    * { box-sizing: border-box }
    body { font-family: Montserrat, sans-serif; color: ${NEGRO}; font-size: 10.5px; line-height: 1.4 }
    .hoja { width: 11in; height: 8.5in; padding: 0.42in 0.5in 0.36in; display: flex; flex-direction: column; gap: 12px; page-break-after: always; overflow: hidden }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1px solid ${NEGRO}; padding-bottom: 8px }
    header span { color: #666B73 }
    h1 { font-family: Poppins, sans-serif; font-size: 22px; margin: 0; line-height: 1.1 }
    header p { margin: 2px 0 0; color: #666B73; font-size: 11.5px }
    h2 { font-family: Poppins, sans-serif; font-size: 13px; margin: 0 0 6px }
    .dos { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; flex: 1; min-height: 0 }
    .lado { display: flex; flex-direction: column; gap: 8px; min-height: 0 }
    .dibujo { background: #ECEDEF; border: 1px solid #D9DBE0; border-radius: 10px; padding: 8px; height: 3.55in; display: flex; justify-content: center }
    .dibujo svg { height: 100%; width: auto }
    table { border-collapse: collapse; width: 100% }
    th { text-align: left; font-family: Poppins, sans-serif; font-size: 9.5px; color: #666B73; font-weight: 600; padding: 0 6px 4px 0; border-bottom: 1px solid #D9DBE0 }
    td { vertical-align: top; padding: 5px 6px 5px 0; border-bottom: 1px solid #E6E7EA }
    td:nth-child(2) { width: 21% } td:nth-child(3) { width: 36% }
    .n { display: inline-flex; width: 17px; height: 17px; border-radius: 50%; background: ${ROJO}; color: #fff; font-family: Poppins, sans-serif; font-weight: 700; font-size: 10px; align-items: center; justify-content: center }
    .tres { display: grid; grid-template-columns: 1.05fr 1fr 1fr; gap: 24px; flex: 1; min-height: 0 }
    .colores, .lista { list-style: none; margin: 0; padding: 0 }
    .colores li { display: flex; gap: 10px; padding: 8px 0; border-bottom: 1px solid #E6E7EA }
    .muestra { width: 54px; height: 54px; border-radius: 8px; border: 1px solid #C9CBD1; flex: none }
    .colores b { display: block; font-family: Poppins, sans-serif; font-size: 12px }
    code { display: block; font-family: Menlo, monospace; font-size: 10.5px }
    .colores p { margin: 3px 0 0; color: #45484E }
    .lista li { padding: 4px 0 4px 14px; position: relative }
    .lista li::before { content: ''; position: absolute; left: 0; top: 10px; width: 6px; height: 6px; border-radius: 50%; background: ${ROJO} }
    .bloque { margin-bottom: 14px }
    footer { color: #666B73; font-size: 9.5px; display: flex; justify-content: space-between }
  </style>
  <section class="hoja">${cabeza(1)}
    <div class="dos">
      <div class="lado"><h2>${t.frente}</h2><div class="dibujo">${frente}</div>${tabla(0, 4)}</div>
      <div class="lado"><h2>${t.espalda}</h2><div class="dibujo">${espalda}</div>${tabla(4, 6)}</div>
    </div>
    <footer><span>${t.pie}</span><span>${t.regla[4]}</span></footer>
  </section>
  <section class="hoja">${cabeza(2)}
    <div class="tres">
      <div><h2>${t.colores}</h2><ul class="colores">${colores}</ul><p>${t.nota}</p></div>
      <div><div class="bloque"><h2>${t.prenda}</h2><p style="margin:0">${t.prendaTexto}</p></div></div>
      <div><div class="bloque"><h2>${t.reglas}</h2>${lista(t.regla.slice(0, 4))}</div>
        <div class="bloque"><h2>${t.archivos}</h2>${lista(t.archivo)}</div></div>
    </div>
    <footer><span>${t.pie}</span></footer>
  </section>`;
}

const LEEME = `DIVOOX — CAMISA OFICIAL
(English below)

La camisa es una sola: negra, de manga larga.

Qué trae este paquete
- divoox-camisa-medidas-es.pdf: la hoja de medidas, posición y colores. Empieza por aquí.
- divoox-camisa-frente-es: el arte del frente (el logo en el pecho y, debajo, la frase, los tres QR de
  las apps y divoox.com). El archivo -en trae la frase en inglés.
- divoox-camisa-espalda: el arte de la espalda (las tres franjas y el logo).

Formatos
- .svg y .pdf: vectores a tamaño real. Son los que pide la imprenta.
- .png: sin fondo, a 300 ppp y tamaño real, para estampar directo sobre la tela negra.

Reglas
- No estires el logo, no cambies los colores y no lo redibujes.
- El QR se imprime a 5 cm o más. Deja la placa blanca detrás de cada QR.
- Debajo de las franjas de la espalda no va ningún texto.
- Imprime una camisa y prueba los QR con un celular antes de hacer todas.

Colores: rojo #F20D20 (RGB 242 13 32), negro #101010 (RGB 16 16 16), blanco #FFFFFF.

----------------------------------------------------------------------

DIVOOX — OFFICIAL SHIRT

There is only one shirt: black, long sleeve.

What is in this pack
- divoox-camisa-medidas-en.pdf: the size, placement and color sheet. Start here.
- divoox-camisa-frente-en: front artwork (the logo on the chest and, below it, the tagline, the three
  app QR codes and divoox.com). The -es file carries the tagline in Spanish.
- divoox-camisa-espalda: back artwork (the three stripes and the logo).

Formats
- .svg and .pdf: vectors at real size. These are what the print shop asks for.
- .png: no background, 300 dpi at real size, for direct printing on black fabric.

Rules
- Do not stretch the logo, change its colors or redraw it.
- Print the QR code at 5 cm (2 in) or larger. Keep the white plate behind each QR code.
- No text goes under the stripes on the back.
- Print one shirt and test the QR codes with a phone before making them all.

Colors: red #F20D20 (RGB 242 13 32), black #101010 (RGB 16 16 16), white #FFFFFF.

Divoox es una marca de Windoce, LLC. · Divoox is a trademark of Windoce, LLC. · divoox.com/brand
`;

/**
 * Escribe en `carpeta` todo lo de la camisa. Devuelve los nombres: `todos` (lo que va al almacén) e
 * `imprenta` (lo que entra al .zip).
 */
export async function escribirCamisa(carpeta, navegador) {
  const imprenta = [];
  const vistas = [];
  const pagina = await navegador.newPage();
  const html = (cuerpo) => `<!doctype html><html><head><meta charset="utf-8">
    <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600&family=Poppins:wght@600;700&display=block" rel="stylesheet">
    <style>html,body{margin:0}</style></head><body>${cuerpo}</body></html>`;

  async function arte(base, a, titulo) {
    writeFileSync(join(carpeta, `${base}.svg`), svgArte(a, titulo));
    await sharp(Buffer.from(svgArte(a, titulo, { anchoPx: Math.round((a.ancho / 25.4) * PPP) })))
      .png({ compressionLevel: 9 })
      .withMetadata({ density: PPP })
      .toFile(join(carpeta, `${base}.png`));
    // El PDF es una sola página del tamaño exacto del arte, con el vector tal cual.
    await pagina.setContent(
      html(
        `<style>@page{size:${a.ancho}mm ${a.alto}mm;margin:0}svg{display:block}</style>${svgArte(a, titulo)}`,
      ),
    );
    await pagina.pdf({
      path: join(carpeta, `${base}.pdf`),
      width: `${a.ancho}mm`,
      height: `${a.alto}mm`,
      pageRanges: '1',
    });
    imprenta.push(`${base}.svg`, `${base}.pdf`, `${base}.png`);
  }

  // Lo que quedó de una pasada anterior (otros nombres, otros colores) se quita antes de escribir.
  for (const viejo of readdirSync(carpeta))
    if (viejo.startsWith('divoox-camisa-')) rmSync(join(carpeta, viejo), { force: true });
  await arte(nombres.espalda, arteEspalda(), 'Camisa oficial Divoox · espalda');
  writeFileSync(join(carpeta, nombres.vista('espalda')), svgVista('espalda', 'es'));
  vistas.push(nombres.vista('espalda'));
  for (const idioma of IDIOMAS) {
    await arte(
      nombres.frente(idioma),
      arteFrente(idioma),
      `Camisa oficial Divoox · frente · ${idioma}`,
    );
    writeFileSync(join(carpeta, nombres.vista('frente', idioma)), svgVista('frente', idioma));
    vistas.push(nombres.vista('frente', idioma));
  }
  // La otra opción del pecho: en su carpeta, fuera del .zip y del manifiesto, hasta que Richard elija.
  const publico = imprenta.length;
  const opciones = join(carpeta, nombres.carpetaOpciones);
  rmSync(opciones, { recursive: true, force: true });
  mkdirSync(opciones);
  for (const cual of PECHOS.slice(1))
    for (const idioma of IDIOMAS) {
      const base = nombres.opcion(cual, idioma);
      await arte(
        join(nombres.carpetaOpciones, base),
        arteFrente(idioma, cual),
        `Camisa oficial Divoox · frente · opción ${cual} · ${idioma}`,
      );
      writeFileSync(join(opciones, `${base}-vista.svg`), svgVista('frente', idioma, { cual }));
    }
  imprenta.length = publico;
  for (const idioma of IDIOMAS) {
    await pagina.setContent(html(hojaMedidas(idioma)));
    await pagina.evaluate(() => globalThis.document.fonts.ready);
    await pagina.waitForTimeout(300);
    await pagina.pdf({
      path: join(carpeta, nombres.medidas(idioma)),
      width: '11in',
      height: '8.5in',
      printBackground: true,
    });
    imprenta.push(nombres.medidas(idioma));
  }
  await pagina.close();
  writeFileSync(join(carpeta, nombres.leeme), LEEME);
  imprenta.push(nombres.leeme);
  rmSync(join(carpeta, nombres.zip), { force: true });
  execFileSync('zip', ['-q', '-X', '-9', nombres.zip, ...imprenta.sort()], { cwd: carpeta });
  return { imprenta, todos: [...imprenta, ...vistas, nombres.zip].sort() };
}

if (import.meta.filename === process.argv[1]) {
  const SALIDA = join(RAIZ, '.marca-kit');
  mkdirSync(SALIDA, { recursive: true });
  const navegador = await chromium.launch();
  const { todos } = await escribirCamisa(SALIDA, navegador);
  await navegador.close();
  const actual = existsSync(MANIFIESTO) ? JSON.parse(readFileSync(MANIFIESTO, 'utf8')) : {};
  for (const clave of Object.keys(actual))
    if (clave.startsWith('divoox-camisa-')) delete actual[clave];
  for (const a of todos) actual[a] = statSync(join(SALIDA, a)).size;
  const ordenado = Object.fromEntries(
    Object.entries(actual).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  writeFileSync(MANIFIESTO, `${JSON.stringify(ordenado, null, 2)}\n`);
  console.log(`${todos.length} archivos de la camisa en .marca-kit/ y en centroMarcaArchivos.json`);
}
