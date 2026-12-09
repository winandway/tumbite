// C-QR-APPS (8 dic 2026): comprueba con DOS lectores (ZXing y jsQR) que cada QR de las apps abre su
// enlace exacto de Google Play: el SVG, el PNG con fondo y el transparente puesto sobre una camiseta
// (clara: blanca y gris claro; oscura: negra y gris carbón). Y simula el QR impreso a 5 cm: a 300 ppp,
// con la tinta corrida sobre la tela (desenfoque), visto de lejos por un celular (pocos píxeles) y en
// JPEG comprimido. Si un solo caso no da el enlace exacto, sale con error.
// Uso: node scripts/marca/comprobar-qr-apps.mjs <carpeta con los archivos>
/* eslint-disable security/detect-non-literal-fs-filename -- guion local sobre una carpeta dada */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import jsQR from 'jsqr';
import sharp from 'sharp';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { APPS_QR, VERSIONES_QR } from './qrApps.mjs';

const carpeta = process.argv[2];
if (!carpeta) throw new Error('Falta la carpeta con los QR.');
const requerir = createRequire(join(import.meta.dirname, '..', '..', 'package.json'));
// El motor de ZXing se carga del disco: nada sale a internet.
prepareZXingModule({
  overrides: { wasmBinary: readFileSync(requerir.resolve('zxing-wasm/reader/zxing_reader.wasm')) },
  fireImmediately: true,
});

const CAMISETAS = { claro: ['#FFFFFF', '#E4E4E4'], oscuro: ['#101010', '#2E2E2E'] };

async function leer(imagen) {
  const { data, info } = await imagen
    .clone()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgba = new Uint8ClampedArray(data.buffer, data.byteOffset, data.length);
  const z = await readBarcodes(
    { data: rgba, width: info.width, height: info.height, colorSpace: 'srgb' },
    { formats: ['QRCode'], tryInvert: true, tryHarder: true, maxNumberOfSymbols: 1 },
  );
  const j = jsQR(rgba, info.width, info.height, { inversionAttempts: 'attemptBoth' });
  return { zxing: z[0]?.text ?? null, jsqr: j?.data ?? null, ancho: info.width };
}

/** El QR impreso a 5 cm de ancho (591 px a 300 ppp) y visto por el celular en `px` píxeles. */
const aCincoCm = async (png, fondo, px, tinta, jpeg) => {
  let img = sharp(png).flatten({ background: fondo }).resize({ width: 591 });
  img = sharp(await img.blur(tinta).toBuffer()).resize({ width: px });
  if (jpeg) img = sharp(await img.jpeg({ quality: jpeg }).toBuffer());
  return img;
};

let fallas = 0;
let pruebas = 0;
for (const app of APPS_QR)
  for (const v of VERSIONES_QR) {
    const base = join(carpeta, `divoox-qr-${app.id}-${v.id}`);
    const casos = [
      ['SVG', sharp(readFileSync(`${base}.svg`), { density: 300 }).resize({ width: 1200 })],
      ['PNG con fondo', sharp(`${base}.png`).resize({ width: 1200 })],
    ];
    for (const camiseta of CAMISETAS[v.id]) {
      casos.push([
        `PNG transparente sobre ${camiseta}`,
        sharp(`${base}-transparente.png`).flatten({ background: camiseta }).resize({ width: 1200 }),
      ]);
      for (const [px, tinta, jpeg] of [
        [400, 1.2, 70],
        [260, 1.5, 60],
        [200, 1, 0],
      ])
        casos.push([
          `5 cm sobre ${camiseta}, ${px} px, tinta corrida, ${jpeg ? `JPEG ${jpeg}` : 'sin JPEG'}`,
          await aCincoCm(`${base}-transparente.png`, camiseta, px, tinta, jpeg),
        ]);
    }
    for (const [nombre, imagen] of casos) {
      const r = await leer(imagen);
      pruebas++;
      const ok = r.zxing === app.enlace && r.jsqr === app.enlace;
      if (!ok) fallas++;
      console.log(
        `${ok ? 'OK   ' : 'FALLA'} ${app.id}-${v.id} · ${nombre} · ZXing ${r.zxing === app.enlace ? 'sí' : (r.zxing ?? 'nada')} · jsQR ${r.jsqr === app.enlace ? 'sí' : (r.jsqr ?? 'nada')}`,
      );
    }
  }
console.log(`${pruebas - fallas} de ${pruebas} lecturas dieron el enlace exacto.`);
if (fallas) process.exit(1);
