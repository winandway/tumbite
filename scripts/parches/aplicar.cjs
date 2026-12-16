#!/usr/bin/env node
// Parches propios a librerías (se corre en el postinstall de la raíz y al compilar Driver).
// C-RASTREO-NO-SE-APAGA: expo-location con el servicio de ubicación siempre en primer plano.
const path = require('node:path');
const { aplicarParche, MARCA } = require('./expoLocationRastreo.cjs');

const raiz = path.resolve(__dirname, '../..');
try {
  const tocadas = aplicarParche(raiz);
  console.log(
    tocadas.length
      ? `${MARCA}: parche aplicado en ${tocadas.map((t) => path.relative(raiz, t)).join(', ')}`
      : `${MARCA}: parche ya estaba aplicado`,
  );
} catch (e) {
  console.error(String(e instanceof Error ? e.message : e));
  process.exit(1);
}
