// C-ENLACES-ABREN-APP: escribe packages/compartido/enlaces-apps.json (lo leen los app.config.js de
// las tres apps, que no pueden importar TypeScript) desde la pieza única enlacesApp.ts.
// Uso: npx tsx scripts/generar-enlaces-apps.mts
import { writeFileSync } from 'node:fs';
import { configNativaEnlaces } from '../packages/compartido/src/enlacesApp';

// Se corre desde la raíz del repositorio.
writeFileSync(
  'packages/compartido/enlaces-apps.json',
  `${JSON.stringify(configNativaEnlaces(), null, 2)}\n`,
);
console.log('packages/compartido/enlaces-apps.json al día');
