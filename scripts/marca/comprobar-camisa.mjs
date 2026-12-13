// C-CAMISA-OFICIAL (12 dic 2026): comprueba con DOS lectores (ZXing y jsQR) que cada QR del arte de la
// camisa abre el enlace exacto de su app en Google Play. Lee el PNG de la imprenta puesto sobre la tela
// negra, tarjeta por tarjeta: a tamaño de impresión y simulado ya impreso (tinta corrida sobre la
// tela, visto de lejos por un celular en pocos píxeles, y en JPEG comprimido). Y que el código impreso
// mide 5 cm o más. Si un solo caso falla, sale con error.
// Uso: node scripts/marca/comprobar-camisa.mjs [carpeta]   (sin nada: .marca-kit)
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local sobre una carpeta dada */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import jsQR from 'jsqr';
import sharp from 'sharp';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { IDIOMAS, NEGRO, PECHOS, QR_MINIMO_MM, arteFrente, nombres } from './camisa.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const carpeta = process.argv[2] ?? join(RAIZ, '.marca-kit');
const requerir = createRequire(join(RAIZ, 'package.json'));
// El motor de ZXing se carga del disco: nada sale a internet.
prepareZXingModule({
  overrides: { wasmBinary: readFileSync(requerir.resolve('zxing-wasm/reader/zxing_reader.wasm')) },
  fireImmediately: true,
});

async function leer(imagen) {
  const { data, info } = await imagen.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgba = new Uint8ClampedArray(data.buffer, data.byteOffset, data.length);
  const z = await readBarcodes(
    { data: rgba, width: info.width, height: info.height, colorSpace: 'srgb' },
    { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 1 },
  );
  const j = jsQR(rgba, info.width, info.height);
  return { zxing: z[0]?.text ?? null, jsqr: j?.data ?? null };
}

let pruebas = 0;
let fallas = 0;
// Los QR van en el frente: el arte oficial y, en su carpeta, la otra opción del pecho.
const artes = IDIOMAS.flatMap((i) => [
  { archivo: `${nombres.frente(i)}.png`, arte: arteFrente(i) },
  ...PECHOS.slice(1).map((cual) => ({
    archivo: join(nombres.carpetaOpciones, `${nombres.opcion(cual, i)}.png`),
    arte: arteFrente(i, cual),
  })),
]);
for (const { archivo, arte } of artes) {
  if (arte.medidas.codigo < QR_MINIMO_MM) {
    fallas++;
    console.error(`${archivo}: el código mide ${arte.medidas.codigo.toFixed(1)} mm`);
  }
  const sobreTela = await sharp(join(carpeta, archivo)).flatten({ background: NEGRO }).toBuffer();
  const { width } = await sharp(sobreTela).metadata();
  const px = width / arte.ancho;
  for (const c of arte.cajas) {
    const tarjeta = await sharp(sobreTela)
      .extract({
        left: Math.floor(c.x * px),
        top: Math.floor(c.y * px),
        width: Math.floor(c.ancho * px),
        height: Math.floor(c.alto * px),
      })
      .toBuffer();
    const casos = [
      ['a tamaño de impresión', sharp(tarjeta)],
      [
        'impreso, tinta corrida',
        sharp(await sharp(tarjeta).blur(2.5).toBuffer()).resize({ width: 420 }),
      ],
      ['impreso, de lejos', sharp(await sharp(tarjeta).blur(2).toBuffer()).resize({ width: 240 })],
      [
        'impreso, foto comprimida',
        sharp(
          await sharp(await sharp(tarjeta).blur(2).toBuffer())
            .resize({ width: 300 })
            .jpeg({ quality: 45 })
            .toBuffer(),
        ),
      ],
    ];
    for (const [caso, imagen] of casos) {
      const r = await leer(imagen);
      for (const lector of ['zxing', 'jsqr']) {
        pruebas++;
        if (r[lector] !== c.enlace) {
          fallas++;
          console.error(`${archivo} · ${c.nombre} · ${caso} · ${lector}: leyó ${r[lector]}`);
        }
      }
    }
  }
}
console.log(`${pruebas - fallas} de ${pruebas} lecturas dieron el enlace exacto de su app.`);
if (fallas) process.exit(1);
