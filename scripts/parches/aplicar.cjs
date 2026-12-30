#!/usr/bin/env node
// Parches propios a librerías (se corre en el postinstall de la raíz y al compilar cada app).
// C-RASTREO-NO-SE-APAGA: expo-location con el servicio de ubicación siempre en primer plano.
// C-SERVICIO-NO-TUMBA: una negativa de Android o una carrera en Expo nunca cierran Driver (va después del de rastreo).
// C-SERVICIO-REVIVE: el servicio de ubicación muerto se levanta sin abrir la app (va después de los dos anteriores).
// C-AVISO-CON-GRUPO: expo-notifications con grupo propio en cada aviso de Android 16.
const path = require('node:path');
const { aplicarParche, MARCA } = require('./expoLocationRastreo.cjs');
const { aplicarParcheServicio, MARCA_SERVICIO } = require('./expoServicioNoTumba.cjs');
const { aplicarParcheRevive, MARCA_REVIVE } = require('./expoServicioRevive.cjs');
const { aplicarParcheGrupo, MARCA_GRUPO } = require('./expoNotificationsGrupo.cjs');

const raiz = path.resolve(__dirname, '../..');
try {
  for (const [marca, aplicar] of [
    [MARCA, aplicarParche],
    [MARCA_SERVICIO, aplicarParcheServicio],
    [MARCA_REVIVE, aplicarParcheRevive],
    [MARCA_GRUPO, aplicarParcheGrupo],
  ]) {
    const tocadas = aplicar(raiz);
    console.log(
      tocadas.length
        ? `${marca}: parche aplicado en ${tocadas.map((t) => path.relative(raiz, t)).join(', ')}`
        : `${marca}: parche ya estaba aplicado`,
    );
  }
} catch (e) {
  console.error(String(e instanceof Error ? e.message : e));
  process.exit(1);
}
