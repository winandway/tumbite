// Prerrenderiza las páginas públicas a HTML estático después de `vite build`, para que Google
// (y cualquiera sin JavaScript) reciba el contenido armado: landing, legales, Docs, países,
// ciudades y comidas. La app sigue siendo la misma: al cargar, React toma el control.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { lineasEnEspanol } from './espanolEnIngles.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';
import { barraLigera } from './barraLigera.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(raiz, 'dist');
const plantilla = readFileSync(join(dist, 'index.html'), 'utf8');
if (!/<div id="raiz">[\s\S]*?<\/div>\s*<\/body>/.test(plantilla))
  throw new Error('prerender: no encuentro el #raiz seguido de </body> en dist/index.html');
const DOMINIO = 'https://divoox.com';

// Un navegador de mentira para que los módulos encuentren window, document y localStorage.
const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>', {
  url: `${DOMINIO}/`,
  pretendToBeVisual: true,
});
// Con getters: al cambiar la dirección, jsdom recrea algunas piezas y los globales deben seguirlas.
for (const k of ['window', 'document', 'navigator', 'localStorage', 'HTMLElement', 'Node']) {
  Object.defineProperty(globalThis, k, { get: () => dom.window[k], configurable: true });
}
// Español por defecto: es el idioma que Google indexa; el visitante en inglés cambia al cargar.
Object.defineProperty(dom.window.navigator, 'language', { get: () => 'es', configurable: true });

const vite = await createServer({
  root: raiz,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});
try {
  const { App } = await vite.ssrLoadModule('/src/App.tsx');
  const { DOCS } = await vite.ssrLoadModule('/src/sitio/docs/guias.ts');
  // C-FLEX-DOCS-CHINO: las guías de Divoox Flex también en chino simplificado, bajo /zh/docs.
  const { DOCS_ZH } = await vite.ssrLoadModule('/src/sitio/docs/guiasFlexZh.ts');
  const { RUTAS_DOCS_CHINO, tieneChino } = await vite.ssrLoadModule('/src/docsEnChino.ts');
  const { VIDEOS, datosDeVideo, videosDeGuia, videosEnIdioma } = await vite.ssrLoadModule(
    '/src/sitio/docs/videos.ts',
  );
  const { PAISES, CIUDADES, COCINAS } = await vite.ssrLoadModule('/src/sitio/cobertura.ts');
  // C-MARKETING-TUTORIALES: la sección de piezas publicadas y sus datos estructurados.
  const { rutasMarketing, datosMarketing } = await vite.ssrLoadModule(
    '/src/sitio/docs/datosMarketing.ts',
  );
  const { PREGUNTAS_COMO_FUNCIONA } = await vite.ssrLoadModule('/src/sitio/ComoFunciona.tsx');
  // C-ESTADO-SEO: título, descripción y datos estructurados de la página de estado.
  const { SEO_ESTADO, datosEstado } = await vite.ssrLoadModule('/src/sitio/estadoSeo.ts');
  // C-BUSCADOR-TODO-EL-SITIO: la lista única de páginas fijas y el índice del buscador de Docs.
  const { RUTAS_FIJAS, estadoEnBuscador } = await vite.ssrLoadModule(
    '/src/sitio/docs/paginasBuscador.ts',
  );
  const { extraerEntradas, rutaDelIndice } = await vite.ssrLoadModule(
    '/src/sitio/docs/indicePaginas.ts',
  );
  const indiceBuscador = { en: [], es: [] };
  const buscadorSinDecidir = new Set();
  const buscadorSinLeer = [];
  const { PAISES_ABIERTOS_PUBLICADOS, CIUDADES_ABIERTAS_PUBLICADAS, estadoDePais, estadoDeCiudad } =
    await vite.ssrLoadModule('/src/sitio/paisesAbiertos.ts');
  const { TARIFAS_PUBLICADAS } = await vite.ssrLoadModule('/src/sitio/tarifasCiudades.ts');
  const { RUTAS_TARIFAS } = await vite.ssrLoadModule('/src/sitio/CiudadPublica.tsx');
  const { preguntasPais, preguntasTarifas, paisDeCiudad } = await vite.ssrLoadModule(
    '/src/sitio/ciudadesPublicas.ts',
  );
  const { nombreGrupo } = await vite.ssrLoadModule('/src/sitio/tarifasCiudades.ts');
  // C-PAIS-ABIERTO-SIN-PRONTO: las páginas de los países abiertos (según producción al compilar).
  const paisesAbiertos = new Set(
    PAISES.filter((p) => estadoDePais(p, PAISES_ABIERTOS_PUBLICADOS).abierto).map(
      (p) => `/country/${p.slug}`,
    ),
  );
  const paginasConPronto = [];
  // C-CIUDAD-ABIERTA-SIN-PRONTO: las ciudades con clave (Venezuela) y su página de precios: ninguna
  // dice «muy pronto», y la que no tiene servicio abierto no afirma que ya funcione.
  const ciudadesConClave = new Map(
    CIUDADES.filter((c) => c.clave).map((c) => {
      const pais = paisDeCiudad(c);
      return [
        `/city/${c.slug}`,
        { c, pais, ...estadoDeCiudad(c, pais?.codigo, CIUDADES_ABIERTAS_PUBLICADAS) },
      ];
    }),
  );
  const ciudadesQueAfirman = [];
  const paginasProvisionales = [];

  // Datos estructurados (schema.org) que leen Google y los buscadores de IA.
  const ORGANIZACION = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Divoox',
    url: `${DOMINIO}/`,
    logo: `${DOMINIO}/icono-512.png`,
    email: 'soporte+divoox@windoce.com',
    description:
      'Divoox is a mobility and delivery platform: motorcycle and car rides, package delivery and food in one app, with fair commissions for businesses and 100% of the tip for the driver. It opens city by city, each with its own Zone Manager.',
    // C-CIUDAD-ABIERTA-SIN-PRONTO: los países donde hay algo abierto (según producción al publicar).
    areaServed: [
      'United States',
      ...PAISES.filter((p) => estadoDePais(p, PAISES_ABIERTOS_PUBLICADOS).abierto).map(
        (p) => p.nombre.en,
      ),
    ],
    parentOrganization: {
      '@type': 'Organization',
      name: 'Windoce, LLC',
      url: 'https://windoce.com',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Novi',
        addressRegion: 'MI',
        addressCountry: 'US',
      },
    },
  };
  const SITIO_WEB = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Divoox',
    url: `${DOMINIO}/`,
    inLanguage: ['en', 'es'],
  };
  const PROVEEDOR = { '@type': 'Organization', name: 'Divoox', url: `${DOMINIO}/` };
  const migas = (lengua, items) => ({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, ruta], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: `${DOMINIO}${lengua === 'es' ? (ruta === '/' ? '/es' : `/es${ruta}`) : ruta}`,
    })),
  });
  const preguntasLd = (xs, canonica) => ({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: xs.map(([q, a]) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a, url: canonica },
    })),
  });
  const lugarLd = (c, pais) => ({
    '@type': 'City',
    name: c.nombre.es,
    ...(c.estadoRegion
      ? {
          containedInPlace: {
            '@type': 'State',
            name: c.estadoRegion,
            ...(pais ? { containedInPlace: { '@type': 'Country', name: pais.nombre.en } } : {}),
          },
        }
      : {}),
  });
  const nombreServicio = (lista, lengua) =>
    lista.map((s) => (lengua === 'es' ? s.es : s.en)).join(', ');
  /**
   * C-CIUDAD-ABIERTA-SIN-PRONTO y C-TARIFAS-PUBLICAS: los datos estructurados de la página de un país
   * abierto (organización, servicio, preguntas y migas), de una ciudad con clave (el servicio solo si
   * está abierta) y de la página de precios (el catálogo de ofertas con el precio que paga el pasajero).
   */
  const datosVenezuela = (ruta, lengua, canonica) => {
    const idioma = lengua === 'es' ? 'es' : 'en';
    const mPais = /^\/country\/([a-z-]+)$/.exec(ruta);
    if (mPais) {
      const p = PAISES.find((x) => x.slug === mPais[1]);
      const ep = p ? estadoDePais(p, PAISES_ABIERTOS_PUBLICADOS) : null;
      if (!p || !ep?.abierto) return [];
      const abiertas = CIUDADES.filter(
        (c) =>
          c.pais === p.slug &&
          c.clave &&
          estadoDeCiudad(c, p.codigo, CIUDADES_ABIERTAS_PUBLICADAS).abierta,
      );
      return [
        {
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: idioma === 'es' ? `Divoox en ${p.nombre.es}` : `Divoox in ${p.nombre.en}`,
          serviceType: nombreServicio(ep.servicios, idioma),
          provider: PROVEEDOR,
          areaServed: abiertas.length
            ? abiertas.map((c) => lugarLd(c, p))
            : { '@type': 'Country', name: p.nombre.en },
          url: canonica,
        },
        preguntasLd(
          preguntasPais(p, idioma, {
            ciudades: CIUDADES_ABIERTAS_PUBLICADAS,
            tarifas: TARIFAS_PUBLICADAS,
          }),
          canonica,
        ),
        migas(lengua, [
          ['Divoox', '/'],
          [p.nombre[idioma], ruta],
        ]),
      ];
    }
    const mTarifas = /^\/city\/([a-z-]+)\/prices$/.exec(ruta);
    const mCiudad = /^\/city\/([a-z-]+)$/.exec(ruta);
    const c = CIUDADES.find((x) => x.slug === (mTarifas?.[1] ?? mCiudad?.[1]) && x.clave);
    if (!c) return [];
    const info = ciudadesConClave.get(`/city/${c.slug}`);
    const pais = info?.pais;
    const base = [
      ['Divoox', '/'],
      ...(pais ? [[pais.nombre[idioma], `/country/${pais.slug}`]] : []),
      [c.nombre[idioma], `/city/${c.slug}`],
    ];
    if (mCiudad)
      return [
        ...(info?.abierta
          ? [
              {
                '@context': 'https://schema.org',
                '@type': 'Service',
                name: idioma === 'es' ? `Divoox en ${c.nombre.es}` : `Divoox in ${c.nombre.en}`,
                serviceType: nombreServicio(info.servicios, idioma),
                provider: PROVEEDOR,
                areaServed: lugarLd(c, pais),
                url: canonica,
              },
            ]
          : []),
        migas(lengua, base),
      ];
    const t = c.clave ? TARIFAS_PUBLICADAS[c.clave] : null;
    if (!t) return [migas(lengua, base)];
    const dinero = (centavos) => (centavos / 100).toFixed(2);
    const desde = t.centro ?? c.nombre.es;
    const ofertas = t.grupos.flatMap((g) =>
      g.lugares
        .filter((l) => l.ida)
        .map((l) => ({
          '@type': 'Offer',
          name: `${desde} → ${l.lugar}`,
          category: nombreGrupo(g.grupo, idioma),
          price: dinero(l.ida.dia),
          priceCurrency: t.moneda,
          itemOffered: {
            '@type': 'Service',
            name:
              idioma === 'es'
                ? `Mototaxi de ${desde} a ${l.lugar}`
                : `Moto taxi from ${desde} to ${l.lugar}`,
          },
        })),
    );
    const titulo =
      idioma === 'es'
        ? `Tarifas de mototaxi en ${c.nombre.es}`
        : `Moto taxi fares in ${c.nombre.en}`;
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: titulo,
        serviceType: idioma === 'es' ? 'Mototaxi' : 'Moto taxi',
        provider: PROVEEDOR,
        areaServed: lugarLd(c, pais),
        url: canonica,
        hasOfferCatalog: { '@type': 'OfferCatalog', name: titulo, itemListElement: ofertas },
      },
      preguntasLd(preguntasTarifas(c, t, idioma), canonica),
      migas(lengua, [...base, [titulo, ruta]]),
    ];
  };
  const datosDe = (ruta, lengua) =>
    ruta === '/'
      ? [ORGANIZACION, SITIO_WEB]
      : ruta === '/how-it-works'
        ? [
            ORGANIZACION,
            {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: PREGUNTAS_COMO_FUNCIONA[lengua === 'es' ? 'es' : 'en'].map(([q, a]) => ({
                '@type': 'Question',
                name: q,
                acceptedAnswer: { '@type': 'Answer', text: a },
              })),
            },
          ]
        : [];
  /**
   * C-POSTULACION-GERENTE: la página del cargo de Gerente de Zona se presenta a Google y a los
   * buscadores de IA como una página de la organización Divoox (sin ciudades ni montos).
   */
  const datosGerentes = (ruta, lengua, canonica) =>
    ruta === '/zone-managers'
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            url: canonica,
            inLanguage: lengua,
            name: lengua === 'es' ? 'Gerente de Zona de Divoox' : 'Divoox Zone Manager',
            description:
              lengua === 'es'
                ? 'Divoox busca empresarios y comerciantes que lideren Divoox en su zona: organizan a los conductores, atienden a clientes y negocios y abren la ciudad. Postúlate en línea.'
                : 'Divoox is looking for entrepreneurs and business owners to lead Divoox in their area: they organize drivers, serve customers and businesses, and open the city. Apply online.',
            about: {
              '@type': 'Occupation',
              name: lengua === 'es' ? 'Gerente de Zona' : 'Zone Manager',
            },
            publisher: {
              '@type': 'Organization',
              name: 'Divoox',
              url: `${DOMINIO}/`,
              parentOrganization: { '@type': 'Organization', name: 'Windoce, LLC' },
            },
          },
        ]
      : [];
  /**
   * C-DOCS-AL-GRANO: cada guía de Docs lleva sus datos estructurados, para que Google y los
   * buscadores de IA la lean como un tutorial: el paso a paso (HowTo) o el artículo, y su ruta.
   */
  const datosDeGuia = (ruta, lengua, canonica) => {
    const idioma = lengua === 'es' ? 'es' : 'en';
    const chino = lengua === 'zh';
    // C-DOCS-VIDEO: la página «Videos» lleva los datos de todos sus videos.
    if (ruta === '/docs/videos')
      return videosEnIdioma(VIDEOS, idioma).map((v) =>
        datosDeVideo(v, idioma, DOMINIO, `${canonica}#${v.id}`),
      );
    const m = /^\/docs\/([a-z-]+)\/([a-z0-9-]+)$/.exec(ruta);
    if (!m) return [];
    const seccion = (chino ? DOCS_ZH : DOCS[idioma]).find((s) => s.id === m[1]);
    const guia = seccion?.guias.find((g) => g.id === m[2]);
    if (!seccion || !guia) return [];
    const pre = chino ? '/zh' : lengua === 'es' ? '/es' : '';
    const imagenes = (guia.capturas ?? []).map((c) => `${DOMINIO}${c.src}`);
    const comun = {
      '@context': 'https://schema.org',
      name: guia.titulo,
      description: guia.resumen,
      inLanguage: chino ? 'zh-CN' : lengua,
      url: canonica,
      ...(imagenes.length ? { image: imagenes } : {}),
      publisher: { '@type': 'Organization', name: 'Divoox', url: `${DOMINIO}/` },
    };
    return [
      guia.pasos.length
        ? {
            ...comun,
            '@type': 'HowTo',
            step: guia.pasos.map((p, i) => ({ '@type': 'HowToStep', position: i + 1, text: p })),
          }
        : { ...comun, '@type': 'Article', headline: guia.titulo },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: chino ? 'Divoox Flex 帮助中心' : 'Docs',
            item: `${DOMINIO}${pre}/docs`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: seccion.titulo,
            item: `${DOMINIO}${pre}/docs/${seccion.id}`,
          },
          { '@type': 'ListItem', position: 3, name: guia.titulo, item: canonica },
        ],
      },
      // C-DOCS-VIDEO: los videos de la guía, para que Google los muestre con su portada.
      ...(chino
        ? []
        : videosDeGuia(videosEnIdioma(VIDEOS, idioma), `${seccion.id}/${guia.id}`).map((v) =>
            datosDeVideo(v, idioma, DOMINIO, canonica),
          )),
      // C-DOCS-SEO: las preguntas que la guía responde, con su respuesta (el resumen y los pasos).
      ...(guia.preguntas?.length
        ? [
            {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: guia.preguntas.map((q) => ({
                '@type': 'Question',
                name: q,
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: [guia.resumen, ...guia.pasos.map((x, i) => `${i + 1}. ${x}`)].join(' '),
                  url: canonica,
                },
              })),
            },
          ]
        : []),
    ];
  };
  const paginas = [];

  const RUTAS_MARKETING = rutasMarketing();
  const rutas = [
    ...RUTAS_FIJAS,
    ...RUTAS_MARKETING,
    // C-DOCS-VIDEO: la página «Videos» solo existe (y solo entra al mapa del sitio) si hay videos.
    ...(VIDEOS.length ? ['/docs/videos'] : []),
    ...DOCS.es.flatMap((s) => [`/docs/${s.id}`, ...s.guias.map((g) => `/docs/${s.id}/${g.id}`)]),
    ...PAISES.map((p) => `/country/${p.slug}`),
    ...CIUDADES.map((c) => `/city/${c.slug}`),
    // C-TARIFAS-PUBLICAS: la página de precios de cada ciudad que los tiene publicados.
    ...RUTAS_TARIFAS(),
    ...COCINAS.map((c) => `/food/${c.slug}`),
  ];

  let n = 0;
  const espanolEnIngles = [];
  // Cada página sale dos veces: en inglés, el idioma principal (/country/brazil), y en español
  // (/es/country/brazil). Cada versión dice cuál es la otra (hreflang). Candado C-INGLES-PRINCIPAL.
  const enEspanol = (ruta) => (ruta === '/' ? '/es' : `/es${ruta}`);
  // C-FLEX-DOCS-CHINO: y las de Docs de Divoox Flex, una tercera vez, en chino (/zh/docs/...), con
  // su hreflang zh-Hans en las tres versiones.
  for (const lengua of ['en', 'es', 'zh'])
    for (const ruta of lengua === 'zh' ? RUTAS_DOCS_CHINO : rutas) {
      // C-DOCS-VIDEO: la página «Videos» de un idioma existe solo si hay videos en ese idioma.
      if (ruta === '/docs/videos' && !videosEnIdioma(VIDEOS, lengua).length) continue;
      const url = lengua === 'zh' ? `/zh${ruta}` : lengua === 'es' ? enEspanol(ruta) : ruta;
      dom.reconfigure({ url: `${DOMINIO}${url}` });
      dom.window.localStorage.clear();
      dom.window.localStorage.setItem('tumbite.idioma', lengua === 'zh' ? 'en' : lengua);
      // C-BARRA-LIGERA: la barra de Docs no repite todas las guías en cada página prearmada.
      const html = barraLigera(renderToString(React.createElement(App)));
      // Título y descripción propios de cada página (si no, Google ve 50 páginas iguales).
      const limpiar = (t) =>
        t
          .replace(/<[^>]+>/g, '')
          .replace(/&quot;/g, '"')
          .replace(/&#x27;/g, "'")
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&amp;/g, '&')
          .replace(/\s+/g, ' ')
          .trim();
      const h1 = limpiar(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '');
      // El SVG de la cabecera incluye <path>, que no es un párrafo. En índices de
      // Docs sin introducción, resumir con los primeros temas visibles de la sección.
      const temas = [...html.matchAll(/class="docs-tarjeta">[\s\S]*?<strong>(.*?)<\/strong>/g)]
        .slice(0, 2)
        .map((tema) => limpiar(tema[1]));
      const parrafo = limpiar(
        (ruta === '/'
          ? html.match(/<div class="ld-hero-texto">[\s\S]*?<p>([\s\S]*?)<\/p>/)?.[1]
          : null) ??
          html.match(
            /<p class="(?:ld-entrada|docs-resumen|docs-sub|legal-intro)"[^>]*>([\s\S]*?)<\/p>/,
          )?.[1] ??
          html
            .match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1]
            .match(/<p\b[^>]*>([\s\S]*?)<\/p>/)?.[1] ??
          '',
      );
      const seoEstado = ruta === '/status' ? SEO_ESTADO[lengua === 'es' ? 'es' : 'en'] : null;
      const corporativa = new Map([
        [
          '/register-line',
          lengua === 'es'
            ? 'Conoce cómo unirte al equipo de tu Gerente de Zona en Divoox Driver como conductor de taxi o mototaxi.'
            : 'Learn how to join your Zone Manager’s team in Divoox Driver as a taxi or motorcycle taxi driver.',
        ],
        [
          '/docs/restaurants/payout-failed',
          lengua === 'es'
            ? 'Si el banco rechaza un abono de tu comercio, revisa el aviso de Divoox y consulta los datos de la cuenta en Beneficios antes de volver a retirar.'
            : 'If your bank rejects a merchant payout, check your Divoox notification and review the bank account linked to your business before trying again.',
        ],
        [
          '/',
          limpiar(html.match(/<p class="lead">([^.!?]+[.!?])/i)?.[1] ?? '') +
            (lengua === 'es'
              ? ' Viajes, envíos y comida en una superapp.'
              : ' Rides, food and packages in one super app.'),
        ],
        [
          '/flex',
          lengua === 'es'
            ? 'Divoox Flex es software de logística puerta a puerta sin mensualidad. Organiza rutas, rastrea paquetes y verifica entregas de última milla.'
            : 'Divoox Flex is door-to-door logistics software with no monthly fee. Plan routes, track packages and verify last-mile deliveries.',
        ],
        [
          '/investor-relations',
          lengua === 'es'
            ? 'Conoce el modelo de negocio de Divoox, su etapa de validación comercial, las fases de financiación y las alianzas para abrir nuevas ciudades.'
            : 'Explore how Divoox is testing its business model, building local partnerships and planning growth. Learn about funding stages and expansion.',
        ],
      ]).get(ruta);
      const tituloDocs = new Map([
        [
          '/docs',
          lengua === 'es' ? 'Docs de Divoox | Guías y ayuda' : 'Divoox Docs | Guides and support',
        ],
        [
          '/docs/restaurants/payout-failed',
          lengua === 'es'
            ? 'Abonos rechazados para comercios | Divoox'
            : 'Failed merchant payouts | Divoox',
        ],
      ]).get(ruta);
      const titulo =
        (lengua !== 'zh' && tituloDocs) ||
        (ruta === '/flex'
          ? lengua === 'es'
            ? 'Divoox Flex | Software de logística y última milla'
            : 'Divoox Flex | Last-mile logistics software'
          : seoEstado
            ? seoEstado.titulo
            : ruta === '/'
              ? lengua === 'en'
                ? 'Divoox · Rides, delivery and food in one app'
                : 'Divoox · Viajes, envíos y comida en una sola app'
              : /divoox/i.test(h1)
                ? h1
                : `${h1} · Divoox`);
      const descripcion = (
        corporativa ||
        seoEstado?.descripcion ||
        parrafo ||
        (temas.length && [h1, ...temas].join(' · ')) ||
        (lengua === 'en' ? 'Divoox: your city, in one app.' : 'Divoox: tu ciudad, en una sola app.')
      ).trim();
      if (descripcion.includes('⌘K') || descripcion.length > 600)
        throw new Error(
          'SEO: se filtró navegación o contenido excesivo en la descripción de ' + url,
        );
      const esc = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
      // C-SEO-DESCRIPCION (18 nov 2026): cada reemplazo de la cabecera TIENE que aplicarse. Durante
      // semanas la descripción no se cambiaba (la plantilla la trae en varias líneas) y todas las
      // páginas salían con la misma descripción genérica en inglés, sin que nada avisara.
      const cabecera = (texto, patron, valor, nombre) => {
        if (!patron.test(texto))
          throw new Error(`prerender: no se pudo poner «${nombre}» en la cabecera de ${url}`);
        return texto.replace(patron, () => valor);
      };
      const canonica = `${DOMINIO}${url === '/' ? '/' : url}`;
      let pagina = plantilla;
      for (const [patron, valor, nombre] of [
        [/<title>[^<]*<\/title>/, `<title>${esc(titulo)}</title>`, 'title'],
        [
          /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
          `<meta name="description" content="${esc(descripcion)}" />`,
          'description',
        ],
        [
          /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
          `<meta property="og:title" content="${esc(titulo)}" />`,
          'og:title',
        ],
        [
          /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
          `<meta property="og:description" content="${esc(descripcion)}" />`,
          'og:description',
        ],
        [
          /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
          `<meta property="og:url" content="${canonica}" />`,
          'og:url',
        ],
        [
          /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
          `<link rel="canonical" href="${canonica}" />`,
          'canonical',
        ],
        [
          /<meta\s+property="og:type"\s+content="[^"]*"\s*\/>/,
          `<meta property="og:type" content="${/^\/docs\/[a-z-]+\/[a-z0-9-]+$/.test(ruta) ? 'article' : 'website'}" />`,
          'og:type',
        ],
        [/<html lang="[a-z]+">/, `<html lang="${lengua === 'zh' ? 'zh-CN' : lengua}">`, 'lang'],
      ])
        pagina = cabecera(pagina, patron, valor, nombre);
      pagina = pagina
        // Aunque la plantilla ya traiga contenido (corrida repetida), se reemplaza entero.
        .replace(
          /<div id="raiz">[\s\S]*?<\/div>(?=\s*<\/body>)/,
          () => `<div id="raiz">${html}</div>`,
        )
        .replace(
          '</head>',
          () =>
            // La página «Videos» solo en español no anuncia una versión en inglés que no existe.
            (ruta === '/docs/videos' && !videosEnIdioma(VIDEOS, 'en').length
              ? `<link rel="alternate" hreflang="es" href="${DOMINIO}${enEspanol(ruta)}" />`
              : `<link rel="alternate" hreflang="en" href="${DOMINIO}${ruta === '/' ? '/' : ruta}" />` +
                `<link rel="alternate" hreflang="es" href="${DOMINIO}${enEspanol(ruta)}" />` +
                (tieneChino(ruta)
                  ? `<link rel="alternate" hreflang="zh-Hans" href="${DOMINIO}/zh${ruta}" />`
                  : '') +
                `<link rel="alternate" hreflang="x-default" href="${DOMINIO}${ruta === '/' ? '/' : ruta}" />`) +
            [
              ...datosDe(ruta, lengua),
              ...datosDeGuia(ruta, lengua, canonica),
              ...datosGerentes(ruta, lengua, canonica),
              ...datosMarketing(ruta, lengua, DOMINIO),
              ...datosVenezuela(ruta, lengua, canonica),
              ...(ruta === '/status'
                ? datosEstado(lengua === 'es' ? 'es' : 'en', canonica, DOMINIO)
                : []),
            ]
              .map(
                (d) =>
                  `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, '\\u003c')}</script>`,
              )
              .join('') +
            '</head>',
        );
      // Candado C-INGLES-PRINCIPAL: una página en inglés no puede traer frases en español.
      // C-INGLES-NOMBRES-PROPIOS: los artículos en mayúscula son de un nombre propio y no cuentan.
      if (lengua === 'en')
        for (const t of lineasEnEspanol(html)) espanolEnIngles.push(`${url}: ${t.slice(0, 90)}`);
      // Candado C-PAIS-ABIERTO-SIN-PRONTO: un país abierto no puede salir con «muy pronto» en su
      // título, su descripción, su tarjeta social ni su contenido (el lema del desfile incluido).
      if (paisesAbiertos.has(ruta)) {
        const cabeza = pagina.slice(0, pagina.indexOf('</head>'));
        const metas = [...cabeza.matchAll(/<(?:title|meta)[^>]*>(?:[^<]*<\/title>)?/g)].join(' ');
        // Hasta el final del contenido: el pie lista aparte las ciudades que todavía no abren.
        const cuerpo = html.slice(0, html.indexOf('</main>'));
        if (/pronto|pr[oó]ximamente|coming soon|\bsoon\b/i.test(`${metas} ${cuerpo}`))
          paginasConPronto.push(url);
      }
      // Candado C-CIUDAD-ABIERTA-SIN-PRONTO: lo mismo para cada ciudad con clave y su página de
      // precios; y una ciudad sin servicio abierto no afirma que ya funcione.
      const ciudadRuta = ciudadesConClave.get(ruta.replace(/\/prices$/, ''));
      if (ciudadRuta) {
        const cabeza = pagina.slice(0, pagina.indexOf('</head>'));
        const metas = [...cabeza.matchAll(/<(?:title|meta)[^>]*>(?:[^<]*<\/title>)?/g)].join(' ');
        const cuerpo = html.slice(0, html.indexOf('</main>'));
        if (/pronto|pr[oó]ximamente|coming soon|\bsoon\b/i.test(`${metas} ${cuerpo}`))
          paginasConPronto.push(url);
        if (
          !ciudadRuta.abierta &&
          /ya funciona|now live|ya disponible|now available|ya estamos en|now in /i.test(
            `${metas} ${cuerpo.replace(/<p class="lugar-donde-hoy"[\s\S]*?<\/p>/, '')}`,
          )
        )
          ciudadesQueAfirman.push(url);
      }
      // Candado C-WEB-SIN-LISTA-DE-CIUDADES (30 nov 2026): NINGUNA página pública dice «muy pronto»
      // ni «coming soon» (título, descripción, tarjeta social ni contenido, pie incluido), y el pie no
      // lista ciudades ni países.
      {
        const cabeza = pagina.slice(0, pagina.indexOf('</head>'));
        if (
          /muy pronto|pr[oó]ximamente|coming soon|llega pronto|即将|敬请期待/i.test(
            `${cabeza} ${html}`,
          )
        )
          paginasProvisionales.push(url);
        const pie = html.slice(html.lastIndexOf('<footer'));
        if (/href="\/(?:es\/)?(?:city|country)\//.test(pie))
          paginasProvisionales.push(`${url} (pie)`);
      }
      // C-BUSCADOR-TODO-EL-SITIO: lo que el buscador de Docs sabe de esta página sale de su HTML real.
      // El chino no tiene índice de páginas: su buscador trabaja con las guías de Flex.
      if (lengua !== 'zh') {
        const estado = estadoEnBuscador(ruta);
        if (estado === 'sin-decidir') buscadorSinDecidir.add(ruta);
        if (estado === 'entra') {
          const { paginas: leidas, faltan } = extraerEntradas(html, ruta);
          indiceBuscador[lengua].push(...leidas);
          buscadorSinLeer.push(...faltan.map((f) => `${lengua}: ${f}`));
        }
      }
      paginas.push({ ruta: url, base: ruta, lengua, titulo, descripcion });
      // Se escribe «ruta.html» (no «ruta/index.html»): así el servidor de estáticos sirve /country/colombia
      // tal cual, sin redirigir a /country/colombia/ (una barra de más rompe la canónica y el SEO).
      const destino = url === '/' ? join(dist, 'index.html') : join(dist, `${url}.html`);
      mkdirSync(dirname(destino), { recursive: true });
      writeFileSync(destino, pagina);
      n++;
    }
  console.log(`prerender: ${n} páginas públicas escritas en dist/`);
  // C-BUSCADOR-TODO-EL-SITIO: el índice de páginas del buscador de Docs, uno por idioma.
  if (buscadorSinDecidir.size)
    throw new Error(
      `Una página pública no decidió si entra al buscador de Docs (paginasBuscador.ts):\n${[...buscadorSinDecidir].join('\n')}`,
    );
  if (buscadorSinLeer.length)
    throw new Error(
      `El buscador de Docs no pudo leer el título de una página (C-BUSCADOR-TODO-EL-SITIO):\n${buscadorSinLeer.join('\n')}`,
    );
  for (const lengua of ['en', 'es']) {
    if (!indiceBuscador[lengua].some((p) => p.ruta === '/brand'))
      throw new Error(`El índice del buscador (${lengua}) salió sin la página de marca.`);
    const destino = join(dist, rutaDelIndice(lengua));
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(destino, JSON.stringify({ paginas: indiceBuscador[lengua] }));
    console.log(
      `prerender: buscador de Docs (${lengua}) con ${indiceBuscador[lengua].length} páginas públicas`,
    );
  }
  for (const campo of ['titulo', 'descripcion']) {
    const vistos = new Map();
    for (const pagina of paginas) {
      const valor = pagina[campo].trim();
      if (!valor || vistos.has(valor))
        throw new Error(
          'SEO: ' + campo + ' vacío o repetido en ' + pagina.ruta + ' y ' + vistos.get(valor),
        );
      vistos.set(valor, pagina.ruta);
    }
  }
  if (ciudadesQueAfirman.length)
    throw new Error(
      `Una ciudad sin servicio abierto dice que ya funciona (C-CIUDAD-ABIERTA-SIN-PRONTO):\n${ciudadesQueAfirman.join('\n')}`,
    );
  if (paginasConPronto.length)
    throw new Error(
      `Un país abierto sale con «muy pronto» (C-PAIS-ABIERTO-SIN-PRONTO):\n${paginasConPronto.join('\n')}`,
    );
  if (paginasProvisionales.length)
    throw new Error(
      `Una página pública dice «muy pronto» o lista ciudades en el pie (C-WEB-SIN-LISTA-DE-CIUDADES):\n${paginasProvisionales.join('\n')}`,
    );
  if (espanolEnIngles.length) {
    throw new Error(
      `Hay texto en español en páginas en inglés (C-INGLES-PRINCIPAL):\n${espanolEnIngles.join('\n')}`,
    );
  }

  // Mapa del sitio: sale de la misma lista de páginas (nunca más a mano ni desactualizado).
  // C-SEO-COBERTURA: la fecha de compilación no representa la última edición de cada guía.
  const prioridad = (r) =>
    r === '/'
      ? '1.0'
      : r === '/how-it-works'
        ? '0.9'
        : r.startsWith('/docs')
          ? '0.7'
          : /^\/city\/[a-z-]+\/prices$/.test(r)
            ? '0.8'
            : /^\/(country|city|food)\//.test(r)
              ? '0.6'
              : '0.3';
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paginas.map((p) => `  <url><loc>${DOMINIO}${p.ruta === '/' ? '/' : p.ruta}</loc><priority>${prioridad(p.base)}</priority></url>`).join('\n')}
</urlset>
`;
  writeFileSync(join(dist, 'sitemap.xml'), sitemap);

  // llms.txt: el resumen para los buscadores y asistentes de IA (formato llmstxt.org).
  const grupo = (titulo, filtro) => {
    const xs = paginas.filter((p) => p.lengua === 'en' && filtro(p.ruta));
    return xs.length
      ? `## ${titulo}\n\n${xs.map((p) => `- [${p.titulo}](${DOMINIO}${p.ruta === '/' ? '/' : p.ruta}): ${p.descripcion}`).join('\n')}\n`
      : '';
  };
  const principales = [
    '/',
    '/how-it-works',
    '/flex',
    '/investor-relations',
    '/status',
    '/calculator',
  ];
  const llms = `# Divoox

> Divoox is a delivery platform by Windoce, LLC, a Delaware company with offices in Novi, Michigan (United States). It connects customers, local restaurants, and drivers: restaurants pay a 7.5% to 15% commission depending on their plan, with no lock-in contracts; drivers keep 100% of the tip and see what they earn before accepting; customers see the full breakdown before paying and follow their order live. Every paid order is watched by an automatic Manager that reminds the restaurant and refunds the customer if nobody confirms within 10 minutes. It opens zone by zone, in any country, each one led by a Zone Manager: a local entrepreneur who builds the driver team, organizes it, and supports it on site. The app is bilingual (English and Spanish). Contact: https://divoox.com/contact.

${(() => {
  // C-CIUDAD-ABIERTA-SIN-PRONTO: dónde funciona hoy, según producción al publicar (sin «pronto»).
  const lineas = PAISES.filter((p) => estadoDePais(p, PAISES_ABIERTOS_PUBLICADOS).abierto).map(
    (p) => {
      const cs = [...ciudadesConClave.values()].filter((x) => x.pais?.slug === p.slug && x.abierta);
      const servicios = estadoDePais(p, PAISES_ABIERTOS_PUBLICADOS)
        .servicios.map((s) => s.en)
        .join(', ');
      return `- Live today in ${p.nombre.en}${cs.length ? ` (${cs.map((x) => x.c.nombre.en).join(', ')})` : ''}: ${servicios}. ${DOMINIO}/country/${p.slug}`;
    },
  );
  return lineas.length ? `## Where Divoox is live\n\n${lineas.join('\n')}\n` : '';
})()}
${grupo('Main pages', (r) => principales.includes(r))}
${grupo('Guides (Docs)', (r) => r.startsWith('/docs'))}
${grupo('Countries', (r) => r.startsWith('/country/'))}
${grupo('Cities', (r) => /^\/city\/[a-z-]+$/.test(r))}
${grupo('Fares', (r) => /^\/city\/[a-z-]+\/prices$/.test(r))}
${grupo('Food types', (r) => r.startsWith('/food/'))}
${grupo('Legal and support', (r) => /^\/(privacy|terms|restaurant-terms|driver-terms|promo-terms|delete-account|support|sms-consent|contact)$/.test(r))}
## En español

Every page above also exists in Spanish under ${DOMINIO}/es (for example ${DOMINIO}/es/how-it-works).
${paginas
  .filter((p) => p.lengua === 'es' && principales.includes(p.base))
  .map((p) => `- [${p.titulo}](${DOMINIO}${p.ruta}): ${p.descripcion}`)
  .join('\n')}
`;
  for (const ruta of principales.slice(1)) {
    for (const prefijo of ['', '/es']) {
      const enlace = DOMINIO + prefijo + ruta;
      if (!llms.includes('](' + enlace + ')')) throw new Error('Falta en llms.txt ' + enlace);
    }
  }
  writeFileSync(join(dist, 'llms.txt'), llms);
  console.log(`prerender: sitemap.xml y llms.txt con ${paginas.length} páginas`);
} finally {
  await vite.close();
}
