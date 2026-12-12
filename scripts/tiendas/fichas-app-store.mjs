// Fichas de la App Store (30 oct 2026): carga en App Store Connect, con la llave de la API guardada
// en ~/.config/tumbite/apple-asc, los textos de la app que se nombra, el subtítulo, los enlaces
// legales, la categoría, la clasificación por edad, el copyright y los datos para el revisor.
// C-IPHONE-SOLO-VIAJES (12 dic 2026): hay que nombrar la app (cliente, repartidor o restaurante);
// sin nombre no escribe nada. El cliente toma la ficha de viajes; lo demás vive en fichaApple.mjs.
// Uso: node scripts/tiendas/fichas-app-store.mjs cliente
import fs from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { asc, token } from './asc.mjs';
import {
  appsPedidasOSalir,
  fichaEscribeNotas,
  respuestasDeEdad,
  textosDeFicha,
} from './fichaApple.mjs';

const APPS = appsPedidasOSalir(process.argv.slice(2));

const FICHAS = JSON.parse(fs.readFileSync('scripts/tiendas/fichas-google-play.json', 'utf8'));
const FICHA_VIAJES = JSON.parse(
  fs.readFileSync('scripts/tiendas/ficha-apple-cliente-viajes.json', 'utf8'),
);
const REVISORES = fs
  .readFileSync(join(os.homedir(), '.config', 'tumbite', 'revisores-tiendas'), 'utf8')
  .split('\n')
  .filter((l) => l.includes('\t'))
  .map((l) => l.split('\t'));
for (const app of APPS) {
  const textos = textosDeFicha(app, FICHAS, FICHA_VIAJES);
  const [info] = (await asc('GET', `/v1/apps/${app.id}/appInfos`)).data;
  // Categoría.
  await asc('PATCH', `/v1/appInfos/${info.id}`, {
    data: {
      type: 'appInfos',
      id: info.id,
      relationships: {
        primaryCategory: { data: { type: 'appCategories', id: app.categoria } },
        secondaryCategory: { data: { type: 'appCategories', id: app.segunda } },
      },
    },
  });
  // Nombre, subtítulo y privacidad por idioma.
  const infoLocs = (await asc('GET', `/v1/appInfos/${info.id}/appInfoLocalizations`)).data;
  for (const { locale, name, subtitle } of textos) {
    const attrs = {
      name,
      subtitle,
      privacyPolicyUrl: `https://divoox.com${locale === 'en-US' ? '' : '/es'}/privacy`,
    };
    const ya = infoLocs.find((l) => l.attributes.locale === locale);
    if (ya)
      await asc('PATCH', `/v1/appInfoLocalizations/${ya.id}`, {
        data: { type: 'appInfoLocalizations', id: ya.id, attributes: attrs },
      });
    else
      await asc('POST', '/v1/appInfoLocalizations', {
        data: {
          type: 'appInfoLocalizations',
          attributes: { locale, ...attrs },
          relationships: { appInfo: { data: { type: 'appInfos', id: info.id } } },
        },
      });
  }
  // Clasificación por edad: las respuestas de cada app viven en fichaApple.mjs.
  const edad = (await asc('GET', `/v1/appInfos/${info.id}/ageRatingDeclaration`)).data;
  const respuestas = respuestasDeEdad(app, Object.keys(edad.attributes));
  await asc('PATCH', `/v1/ageRatingDeclarations/${edad.id}`, {
    data: { type: 'ageRatingDeclarations', id: edad.id, attributes: respuestas },
  });
  // Textos de la versión.
  const [version] = (await asc('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS`))
    .data;
  await asc('PATCH', `/v1/appStoreVersions/${version.id}`, {
    data: {
      type: 'appStoreVersions',
      id: version.id,
      attributes: { copyright: '2026 Windoce LLC' },
    },
  });
  const verLocs = (
    await asc('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`)
  ).data;
  for (const { locale, description, promotionalText, keywords } of textos) {
    const attrs = {
      description,
      promotionalText,
      keywords,
      supportUrl: `https://divoox.com${locale === 'en-US' ? '' : '/es'}/support`,
      // El cliente de iPhone es solo de viajes y la portada de la web presenta también comida: su ficha
      // va sin sitio web (campo opcional), para que nada de la ficha muestre lo que la app no trae.
      marketingUrl: app.nombre === 'cliente' ? null : 'https://divoox.com',
    };
    const ya = verLocs.find((l) => l.attributes.locale === locale);
    if (ya)
      await asc('PATCH', `/v1/appStoreVersionLocalizations/${ya.id}`, {
        data: { type: 'appStoreVersionLocalizations', id: ya.id, attributes: attrs },
      });
    else
      await asc('POST', '/v1/appStoreVersionLocalizations', {
        data: {
          type: 'appStoreVersionLocalizations',
          attributes: { locale, ...attrs },
          relationships: {
            appStoreVersion: { data: { type: 'appStoreVersions', id: version.id } },
          },
        },
      });
  }
  // Datos para el revisor de Apple: contacto y la cuenta de revisión de esa app.
  const revisor = REVISORES.find((r) => r[2] === app.nombre);
  const revision = {
    contactFirstName: 'Pedro',
    contactLastName: 'Llerena',
    contactEmail: 'go@windoce.com',
    contactPhone: process.env.TELEFONO_REVISION ?? '',
    demoAccountName: revisor?.[0] ?? '',
    demoAccountPassword: revisor?.[1] ?? '',
    demoAccountRequired: true,
    // Las notas del cliente las escribe solo notas-revision-apple.mjs (texto del auditor).
    ...(fichaEscribeNotas(app)
      ? {
          notes:
            'Divoox is a food delivery marketplace (customers, drivers and restaurants). Sign in with the review account above. Card payments run on Stripe; the review environment has test data. Support: go@windoce.com.',
        }
      : {}),
  };
  const det = await fetch(
    `https://api.appstoreconnect.apple.com/v1/appStoreVersions/${version.id}/appStoreReviewDetail`,
    {
      headers: { authorization: `Bearer ${token()}` },
    },
  ).then((r) => (r.status === 200 ? r.json() : null));
  if (det?.data)
    await asc('PATCH', `/v1/appStoreReviewDetails/${det.data.id}`, {
      data: { type: 'appStoreReviewDetails', id: det.data.id, attributes: revision },
    });
  else
    await asc('POST', '/v1/appStoreReviewDetails', {
      data: {
        type: 'appStoreReviewDetails',
        attributes: revision,
        relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: version.id } } },
      },
    });
  console.log(
    `${app.nombre}: ficha cargada (en-US y es-MX), categoría, edad, copyright y revisión`,
  );
}
