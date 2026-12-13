// C-CENTRO-MARCA (30 nov 2026, orden de Richard por Gerencia, roadmap 0.49): arma el kit del centro de
// marca (divoox.com/brand y /es/brand) desde los vectores aprobados que ya deja
// `generar-identidad.mjs` en apps/panel/public/marca. Nada se redibuja: cada pieza es el vector tal
// cual, pintado sobre su fondo.
//
// Deja en .marca-kit/ (fuera de git):
//   - cada pieza en SVG, PNG (grande, para imprenta y redes) y PDF (vectorial);
//   - los paquetes de publicidad (cuadrado, historia y banner, en rojo y en negro, español e inglés);
//   - LEEME.txt con los colores y las tipografías;
//   - los .zip: el kit completo y un paquete de publicidad por idioma.
// Y escribe apps/panel/src/sitio/centroMarcaArchivos.json (nombre y peso de cada archivo), que lee la
// página. Los archivos viven en el ALMACÉN del sitio, nunca en el paquete (C-PAQUETE-DIETA): los sube
// `subir-centro-marca.mjs` y el servidor los sirve en /media/marca/<archivo>.
//
// Uso: node scripts/marca/generar-centro-marca.mjs
/* eslint-disable security/detect-non-literal-fs-filename -- guion local sobre carpetas fijas del repo */
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escribirCamisa } from './generar-camisa.mjs';
import { escribirQrApps } from './qrApps.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const WEB = join(RAIZ, 'apps/panel/public/marca');
const SALIDA = join(RAIZ, '.marca-kit');
const leer = (f) => readFileSync(join(WEB, f), 'utf8');

const ROJO = '#F20D20';
const NEGRO = '#101010';
const PETROLEO = '#1F4D69';

const LOGO_OSCURO = leer('divoox-logo-oscuro.svg');
/** Sobre rojo el manual no deja la X roja: el logo en una sola tinta blanca (como el arranque de la app). */
const LOGO_BLANCO = LOGO_OSCURO.replace(/fill="#[0-9A-Fa-f]{6}"/g, 'fill="#FFFFFF"');

/** Las piezas del kit. `svg` es el vector; `fondo`, el color con que se pinta su PNG y su PDF. */
const PIEZAS = [
  { id: 'divoox-logo', svg: leer('divoox-logo.svg'), ancho: 2400, alto: 600 },
  { id: 'divoox-logo-fondo-oscuro', svg: LOGO_OSCURO, ancho: 2400, alto: 600, fondo: NEGRO },
  { id: 'divoox-logo-blanco', svg: LOGO_BLANCO, ancho: 2400, alto: 600, fondo: ROJO },
  { id: 'divoox-logotipo', svg: leer('divoox-palabra.svg'), ancho: 2400, alto: 600 },
  {
    id: 'divoox-logotipo-fondo-oscuro',
    svg: leer('divoox-palabra-oscuro.svg'),
    ancho: 2400,
    alto: 600,
    fondo: NEGRO,
  },
  { id: 'divoox-isotipo', svg: leer('divoox-isotipo.svg'), ancho: 1200, alto: 1200 },
  {
    id: 'divoox-isotipo-fondo-oscuro',
    svg: leer('divoox-isotipo-oscuro.svg'),
    ancho: 1200,
    alto: 1200,
    fondo: NEGRO,
  },
  {
    id: 'divoox-isotipo-fondo-rojo',
    svg: leer('divoox-isotipo-blanco.svg'),
    ancho: 1200,
    alto: 1200,
    fondo: ROJO,
  },
];

/**
 * Los emblemas: el ícono de cada app (C-ICONOS-POR-APP, lámina aprobada por Richard el 3 nov 2026):
 * Divoox en rojo, Driver en azul petróleo y Merchant en negro, con el mismo isotipo.
 */
const ISO_OSCURO = leer('divoox-isotipo-oscuro.svg');
const ISO_SOBRE_ROJO = leer('divoox-isotipo-blanco.svg');
function emblema(fondo, iso) {
  const interior = iso
    .replace(/<\?xml[^>]*>/, '')
    .replace(/<svg\b([^>]*?) width="[^"]*" height="[^"]*"/, '<svg$1')
    .replace(/<svg\b/, '<svg x="205" y="205" width="614" height="614"');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><title>Divoox</title><rect width="1024" height="1024" rx="224" fill="${fondo}"/>${interior}</svg>\n`;
}
PIEZAS.push(
  { id: 'divoox-emblema-app', svg: emblema(ROJO, ISO_SOBRE_ROJO), ancho: 1024, alto: 1024 },
  { id: 'divoox-emblema-driver', svg: emblema(PETROLEO, ISO_OSCURO), ancho: 1024, alto: 1024 },
  { id: 'divoox-emblema-merchant', svg: emblema(NEGRO, ISO_OSCURO), ancho: 1024, alto: 1024 },
);

/** Los paquetes de publicidad: tres medidas de redes, en rojo y en negro, con el lema del día. */
const LEMA = { es: 'Viajes, envíos y comida', en: 'Rides, delivery and food' };
const MEDIDAS = [
  { id: 'cuadrado', ancho: 1080, alto: 1080 },
  { id: 'historia', ancho: 1080, alto: 1920 },
  { id: 'banner', ancho: 1200, alto: 628 },
];
const FONDOS = [
  { id: 'rojo', fondo: ROJO, logo: LOGO_BLANCO },
  { id: 'negro', fondo: NEGRO, logo: LOGO_OSCURO },
];

const datos = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

// La vista previa del logo blanco en la página (el resto de vectores ya los deja generar-identidad).
writeFileSync(join(WEB, 'divoox-logo-blanco.svg'), LOGO_BLANCO);
rmSync(SALIDA, { recursive: true, force: true });
mkdirSync(SALIDA, { recursive: true });
const navegador = await chromium.launch();

async function pintar(html, ancho, alto, ruta, { pdf = false, transparente = false } = {}) {
  const p = await navegador.newPage({ viewport: { width: ancho, height: alto } });
  await p.setContent(`<!doctype html><html><head><meta charset="utf-8">
    <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@600;700&display=block" rel="stylesheet">
    <style>html,body{margin:0;background:transparent}</style></head><body>${html}</body></html>`);
  await p.evaluate(() => globalThis.document.fonts.ready);
  await p.waitForTimeout(200);
  if (pdf)
    await p.pdf({
      path: ruta,
      width: `${ancho}px`,
      height: `${alto}px`,
      printBackground: true,
      pageRanges: '1',
    });
  else await p.screenshot({ path: ruta, omitBackground: transparente });
  await p.close();
}

const lienzo = (svg, ancho, alto, fondo, escala) =>
  `<div style="width:${ancho}px;height:${alto}px;background:${fondo ?? 'transparent'};display:flex;align-items:center;justify-content:center;overflow:hidden">
    <img src="${datos(svg)}" style="width:${Math.round(ancho * escala)}px;height:${Math.round(alto * escala)}px;object-fit:contain"></div>`;

for (const p of PIEZAS) {
  writeFileSync(join(SALIDA, `${p.id}.svg`), p.svg);
  const escala = p.id.includes('emblema') ? 1 : p.id.includes('isotipo') ? 0.62 : 0.86;
  await pintar(
    lienzo(p.svg, p.ancho, p.alto, p.fondo, escala),
    p.ancho,
    p.alto,
    join(SALIDA, `${p.id}.png`),
    {
      transparente: !p.fondo,
    },
  );
  // El PDF va a tamaño de carta horizontal y lleva el vector tal cual (se imprime nítido a cualquier tamaño).
  const ancho = 1056;
  const alto = Math.round((ancho * p.alto) / p.ancho);
  await pintar(
    lienzo(p.svg, ancho, alto, p.fondo ?? '#FFFFFF', escala),
    ancho,
    alto,
    join(SALIDA, `${p.id}.pdf`),
    {
      pdf: true,
    },
  );
}

for (const idioma of ['es', 'en'])
  for (const m of MEDIDAS)
    for (const f of FONDOS) {
      const vertical = m.alto > m.ancho;
      const logoAncho = Math.round(m.ancho * (vertical ? 0.72 : m.id === 'banner' ? 0.52 : 0.66));
      const letra = Math.round(m.ancho * (m.id === 'banner' ? 0.04 : 0.055));
      const html = `<div style="width:${m.ancho}px;height:${m.alto}px;background:${f.fondo};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${Math.round(m.alto * 0.05)}px;font-family:Poppins,sans-serif;color:#fff">
        <img src="${datos(f.logo)}" style="width:${logoAncho}px;height:auto">
        <div style="font-size:${letra}px;font-weight:600;letter-spacing:0.01em">${idioma === 'en' ? LEMA.en : LEMA.es}</div>
        <div style="font-size:${Math.round(letra * 0.72)}px;font-weight:700;opacity:0.92">divoox.com</div></div>`;
      await pintar(
        html,
        m.ancho,
        m.alto,
        join(SALIDA, `divoox-publicidad-${idioma}-${m.id}-${f.id}.png`),
      );
    }
// C-CAMISA-OFICIAL: la camisa oficial (arte, vistas, hoja de medidas y su .zip) también entra al kit.
await escribirCamisa(SALIDA, navegador);
await navegador.close();

// C-QR-APPS: los QR de las tres apps (para camisetas e impresos) entran al kit con su propio .zip.
const qrs = await escribirQrApps(SALIDA);

writeFileSync(
  join(SALIDA, 'LEEME.txt'),
  `DIVOOX — KIT DE MARCA / BRAND KIT
divoox.com/brand · divoox.com/es/brand

Colores / Colors
  Rojo Divoox / Divoox Red ........ #F20D20  (RGB 242 13 32)
  Rojo oscuro / Dark red .......... #C20A1A  (RGB 194 10 26)
  Negro / Black ................... #101010  (RGB 16 16 16)
  Blanco / White .................. #FFFFFF  (RGB 255 255 255)
  Gris / Gray ..................... #666B73  (RGB 102 107 115)
  Azul petróleo / Petrol blue ..... #1F4D69  (RGB 31 77 105)

Tipografías / Typefaces
  Poppins (títulos y botones / headlines and buttons) — https://fonts.google.com/specimen/Poppins
  Montserrat (textos / body text) — https://fonts.google.com/specimen/Montserrat

Sí / Do
  - Usa los archivos tal cual, sin redibujarlos. / Use the files as they are, without redrawing them.
  - Deja espacio libre alrededor del logo. / Leave clear space around the logo.
  - En tamaños pequeños usa el isotipo. / At small sizes, use the symbol.
  - Sobre fondo claro, la versión clara; sobre fondo oscuro, la versión para fondo oscuro.
    / On light backgrounds use the light version; on dark backgrounds, the dark-background version.
  - Sobre rojo, el logo blanco. / On red, use the white logo.

No / Don't
  - No estires, inclines ni gires el logo. / Don't stretch, slant or rotate the logo.
  - No le pongas sombras, brillos ni efectos 3D. / Don't add shadows, glows or 3D effects.
  - No cambies sus colores. / Don't change its colors.
  - No pongas el logo con la X roja sobre fondo rojo. / Don't place the logo with the red X on red.

© Windoce, LLC. Divoox es una marca de Windoce, LLC. / Divoox is a trademark of Windoce, LLC.
`,
);

// La camisa lleva su propio .zip: no se repite dentro del kit completo.
// Solo archivos: la carpeta camisa-opciones (la opción del pecho que espera a Richard) queda fuera
// del kit público y del manifiesto.
const soloArchivos = () => readdirSync(SALIDA).filter((a) => statSync(join(SALIDA, a)).isFile());
const todos = soloArchivos()
  .filter((a) => !a.startsWith('divoox-camisa-'))
  .sort();
const zip = (nombre, archivos) =>
  execFileSync('zip', ['-q', '-X', '-9', nombre, ...archivos], { cwd: SALIDA });
zip('divoox-marca.zip', todos);
zip('divoox-qr-apps.zip', qrs);
for (const idioma of ['es', 'en'])
  zip(
    `divoox-publicidad-${idioma}.zip`,
    todos.filter((a) => a.startsWith(`divoox-publicidad-${idioma}-`)).concat('LEEME.txt'),
  );

const manifiesto = Object.fromEntries(
  soloArchivos()
    .sort()
    .map((a) => [a, statSync(join(SALIDA, a)).size]),
);
writeFileSync(
  join(RAIZ, 'apps/panel/src/sitio/centroMarcaArchivos.json'),
  `${JSON.stringify(manifiesto, null, 2)}\n`,
);
console.log(`${Object.keys(manifiesto).length} archivos en .marca-kit/`);
