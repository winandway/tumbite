// Enviar a revisión de Apple (30 oct 2026): para cada app de iPhone cuya versión ya tiene la
// compilación adjunta, crea la entrega de revisión en App Store Connect y la envía, con la llave de la
// API guardada en ~/.config/tumbite/apple-asc. Una app sin compilación se salta y se dice.
// Uso: node scripts/tiendas/enviar-revision-ios.mjs [cliente|repartidor|restaurante ...]
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { asc } from './asc.mjs';
import { numerosRevisados, puedeIrAApple } from './revisar-paquete-viajes.mjs';

// C-IOS-PRUEBAS-NO-A-REVISION (11 nov 2026): las compilaciones hechas con `compilar-ios.mjs
// --pruebas` hablan con el sitio de pruebas. Sus números quedan anotados y aquí se rechazan.
const LISTA_PRUEBAS = join(homedir(), '.config', 'tumbite', 'ios-compilaciones-de-pruebas');
const dePruebas = new Set(
  existsSync(LISTA_PRUEBAS)
    ? readFileSync(LISTA_PRUEBAS, 'utf8')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
    : [],
);

const APPS = { cliente: '6829108108', repartidor: '6829108327', restaurante: '6829108322' };
const pedidas = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(APPS);

for (const nombre of pedidas) {
  const id = new Map(Object.entries(APPS)).get(nombre);
  if (!id) {
    console.error(`App desconocida: ${nombre}`);
    process.exit(2);
  }
  const [version] = (await asc('GET', `/v1/apps/${id}/appStoreVersions?filter[platform]=IOS`)).data;
  const estado = version.attributes.appStoreState;
  if (!['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED'].includes(estado)) {
    console.log(`${nombre}: la versión ya está en «${estado}», no se envía otra vez.`);
    continue;
  }
  const build = (await asc('GET', `/v1/appStoreVersions/${version.id}/build`)).data;
  if (!build) {
    console.log(`${nombre}: todavía no tiene compilación adjunta; se salta.`);
    continue;
  }
  if (dePruebas.has(`${nombre} ${build.attributes?.version}`)) {
    console.error(
      `PARADA: ${nombre} tiene adjunta la compilación ${build.attributes.version}, que es de PRUEBAS (habla con el sitio de pruebas). No se envía a revisión. Adjunta una compilación de producción.`,
    );
    process.exit(3);
  }
  // C-IPHONE-SOLO-VIAJES: la app de clientes solo va a revisión con una compilación cuyo paquete pasó
  // la revisión de «solo viajes» (la anota compilar-ios.mjs antes de enviarla a App Store Connect).
  if (!puedeIrAApple(nombre, build.attributes?.version, numerosRevisados())) {
    console.error(
      `PARADA: ${nombre} tiene adjunta la compilación ${build.attributes?.version}, que no pasó la revisión del paquete de solo viajes. No se envía a revisión. Adjunta una compilada con compilar-ios.mjs.`,
    );
    process.exit(3);
  }
  // Una entrega abierta se reutiliza para no dejar borradores sueltos.
  const abiertas = (
    await asc(
      'GET',
      `/v1/reviewSubmissions?filter[app]=${id}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW`,
    )
  ).data;
  const entrega =
    abiertas[0] ??
    (
      await asc('POST', '/v1/reviewSubmissions', {
        data: {
          type: 'reviewSubmissions',
          attributes: { platform: 'IOS' },
          relationships: { app: { data: { type: 'apps', id } } },
        },
      })
    ).data;
  const items = (await asc('GET', `/v1/reviewSubmissions/${entrega.id}/items`)).data;
  if (!items.length)
    await asc('POST', '/v1/reviewSubmissionItems', {
      data: {
        type: 'reviewSubmissionItems',
        relationships: {
          reviewSubmission: { data: { type: 'reviewSubmissions', id: entrega.id } },
          appStoreVersion: { data: { type: 'appStoreVersions', id: version.id } },
        },
      },
    });
  await asc('PATCH', `/v1/reviewSubmissions/${entrega.id}`, {
    data: { type: 'reviewSubmissions', id: entrega.id, attributes: { submitted: true } },
  });
  console.log(
    `${nombre}: enviada a revisión de Apple (versión ${version.attributes.versionString}).`,
  );
}
