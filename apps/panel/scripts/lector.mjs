// Reutilizar los paquetes fijados por el verificador. Ninguna captura se envía a un servicio de OCR.
import { copyFileSync, mkdirSync } from 'node:fs';
const destino = 'dist/lector/';
mkdirSync(destino, { recursive: true });
for (const ruta of [
  'tesseract.js/dist/tesseract.min.js',
  'tesseract.js/dist/worker.min.js',
  'tesseract.js/dist/worker.min.js.LICENSE.txt',
  'tesseract.js/dist/tesseract.min.js.LICENSE.txt',
  'tesseract.js-core/tesseract-core-lstm.wasm.js',
  '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
]) {
  copyFileSync('../../node_modules/' + ruta, destino + ruta.split('/').at(-1));
}
