// C-FRANJA-SOLO-EN-PRUEBAS (18 y 19 nov 2026): ningún .aab sube a NINGUNA pista de Google Play
// (ni prueba interna ni producción) sin abrir antes su pantalla de entrar en el emulador. La 46 del
// cliente, la 42 de Driver y la 18 de Restaurants se publicaron pintando la franja «PRUEBAS».
// Sin salida de emergencia: si el emulador no está, se enciende; no se salta.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { DIRECCION_TIENDA, exigirDireccion } from './direccionesDelPaquete.mjs';
import { archivoSinSonidos, faltasDelPaquete } from './guardia-nube.mjs';

export const APP_DE_PAQUETE = {
  'com.windoce.tumbite': 'cliente',
  'com.windoce.tumbite.driver': 'repartidor',
  'com.windoce.tumbite.restaurants': 'restaurante',
};

/** Corta el proceso (salida 4) si el paquete no es conocido o su pantalla de entrar pinta la franja. */
export function exigirSinFranja(paquete, aab) {
  const app = new Map(Object.entries(APP_DE_PAQUETE)).get(paquete);
  if (!app) {
    console.error(`NO SE SUBE ${paquete}: no es un paquete de la tienda conocido.`);
    process.exit(4);
  }
  // C-MAPA-EN-LA-SUBIDA: sin la llave del mapa no sube, venga de donde venga la compilación.
  let manifiesto;
  try {
    manifiesto = execFileSync('unzip', ['-p', aab, 'base/manifest/AndroidManifest.xml'], {
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch {
    console.error(`NO SE SUBE ${paquete}: no se pudo leer el manifiesto de ${aab}.`);
    process.exit(4);
  }
  const faltas = faltasDelPaquete(app, manifiesto);
  if (faltas.length) {
    console.error(
      faltas.includes('livekit')
        ? `NO SE SUBE ${paquete}: Merchant trae la pieza de llamadas (LiveKit) que no usa ` +
            '(C-MERCHANT-SIN-LIVEKIT). Revisa apps/restaurante/react-native.config.js y recompila.'
        : `NO SE SUBE ${paquete}: el paquete salió sin la llave del mapa (${faltas.join(', ')}). ` +
            'Compílalo con node scripts/tiendas/compilar.mjs, que pone la llave.',
    );
    process.exit(4);
  }
  // C-SONIDOS-EN-EL-PAQUETE: ninguna app sube sin sus sonidos, venga de donde venga la compilación.
  const sinSonido = archivoSinSonidos(app, aab, join(import.meta.dirname, '../..'));
  if (sinSonido.length > 0) {
    console.error(
      `NO SE SUBE ${paquete}: el paquete no lleva estos sonidos: ${sinSonido.join(', ')}. ` +
        'Revisa que enableShrinkResourcesInReleaseBuilds esté en false y recompila.',
    );
    process.exit(4);
  }
  // C-PAQUETE-A-SU-SERVIDOR: a Google Play solo sube lo que le habla a producción, y a nada más.
  try {
    exigirDireccion(aab, DIRECCION_TIENDA);
  } catch (e) {
    console.error(`NO SE SUBE ${paquete}: ${e.message}`);
    process.exit(4);
  }
  try {
    execFileSync('bash', ['scripts/tiendas/comprobar-franja.sh', app, aab], { stdio: 'inherit' });
  } catch {
    console.error(`NO SE SUBE ${paquete}: no pasó la comprobación de la pantalla de entrar.`);
    process.exit(4);
  }
}
